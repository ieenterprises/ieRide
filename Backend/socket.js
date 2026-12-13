const moment = require("moment-timezone");
const { Server } = require("socket.io");
const userModel = require("./models/user.model");
const rideModel = require("./models/ride.model");
const captainModel = require("./models/captain.model");
const frontendLogModel = require("./models/frontend-log.model");

let io;

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

async function pushNearbyPendingRidesToCaptain(captainId, ltd, lng) {
  if (!io || !captainId || ltd == null || lng == null) return;
  try {
    const captain = await captainModel.findOne({ _id: captainId });
    if (!captain || captain.suspended) return;
    const vType = String(captain?.vehicle?.type || "").toLowerCase();
    if (!vType) return;

    const pendingRides = await rideModel.find({ status: "pending" }).populate("user");
    const now = Date.now();
    for (const r of pendingRides) {
      // Only push recent pending rides (created within last 5 minutes)
      const createdMs = r?.createdAt ? new Date(r.createdAt).getTime() : now;
      if (now - createdMs > 5 * 60 * 1000) continue;
      if (String(r?.vehicle || "").toLowerCase() !== vType) continue;

      if (r.pickupLat != null && r.pickupLng != null) {
        const dist = haversineKm(Number(ltd), Number(lng), Number(r.pickupLat), Number(r.pickupLng));
        if (dist > 25) continue;
      }

      const safeRide = typeof r.toObject === "function" ? r.toObject() : { ...r };
      safeRide.otp = "";
      io.to(`captain:${captainId}`).emit("new-ride", safeRide);
    }
  } catch (err) {
    console.log("Pending ride sync skipped:", err.message);
  }
}

function initializeSocket(server) {
  io = new Server(server, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
    },
  });

  io.on("connection", (socket) => {
    console.log(`Client connected: ${socket.id}`);

    if (process.env.ENVIRONMENT == "production") {
      socket.on("log", async (log) => {
        log.formattedTimestamp = moment().tz("Asia/Kolkata").format("MMM DD hh:mm:ss A");
        try {
          await frontendLogModel.create(log);
        } catch {
          console.log("Error sending logs...");
        }
      });
    }

    socket.on("join", async (data) => {
      const { userId, userType } = data || {};
      if (!userId || !userType) return;
      console.log(userType + " connected: " + userId);
      socket.data.userId = String(userId);
      socket.data.userType = String(userType);
      socket.join(`${userType}:${userId}`);

      if (userType === "user") {
        await userModel.findByIdAndUpdate(userId, { socketId: socket.id });
      } else if (userType === "captain") {
        const updated = await captainModel.findByIdAndUpdate(userId, {
          socketId: socket.id,
          status: "active",
        });
        const coords = updated?.location?.coordinates;
        if (Array.isArray(coords) && coords.length === 2 && (coords[0] !== 0 || coords[1] !== 0)) {
          pushNearbyPendingRidesToCaptain(userId, coords[1], coords[0]);
        }
      }
    });

    socket.on("update-location-captain", async (data) => {
      const { userId, location, rideId, accuracy } = data || {};

      if (!userId || !location || location.ltd == null || location.lng == null) {
        return socket.emit("error", { message: "Invalid location data" });
      }
      socket.data.userId = String(userId);
      socket.data.userType = "captain";
      socket.join(`captain:${userId}`);

      await captainModel.findByIdAndUpdate(userId, {
        socketId: socket.id,
        status: "active",
        location: {
          type: "Point",
          coordinates: [Number(location.lng), Number(location.ltd)],
        },
      });

      if (!rideId) {
        pushNearbyPendingRidesToCaptain(userId, Number(location.ltd), Number(location.lng));
      }

      if (rideId) {
        try {
          const ride = await rideModel.findOne({ _id: rideId }).populate("user");
          const targetUserId = ride?.user?._id || ride?.user;
          if (["accepted", "ongoing"].includes(ride?.status)) {
            sendMessageToAccount("user", targetUserId, ride?.user?.socketId, {
              event: "captain-location-updated",
              data: {
                rideId: ride._id,
                ltd: location.ltd,
                lng: location.lng,
                ...(accuracy != null ? { accuracy: Number(accuracy) } : {}),
              },
            });
          }
        } catch (err) {
          console.log("Error relaying captain location:", err.message);
        }
      }
    });

    socket.on("update-location-user", async (data) => {
      const { location, rideId, accuracy } = data || {};
      if (!rideId || !location || location.ltd == null || location.lng == null) return;
      try {
        const ride = await rideModel.findOne({ _id: rideId }).populate("captain");
        const targetCaptainId = ride?.captain?._id || ride?.captain;
        if (["accepted", "ongoing"].includes(ride?.status)) {
          sendMessageToAccount("captain", targetCaptainId, ride?.captain?.socketId, {
            event: "user-location-updated",
            data: {
              rideId: ride._id,
              ltd: location.ltd,
              lng: location.lng,
              ...(accuracy != null ? { accuracy: Number(accuracy) } : {}),
            },
          });
        }
      } catch (err) {
        console.log("Error relaying user location:", err.message);
      }
    });

    socket.on("join-room", (roomId) => {
      if (!roomId) return;
      socket.join(roomId);
      console.log(`${socket.id} joined room: ${roomId}`);
    });

    socket.on("message", async ({ rideId, msg, userType, time }) => {
      const date = moment().tz("Asia/Kolkata").format("MMM DD");
      socket.to(rideId).emit("receiveMessage", { msg, by: userType, time });
      try {
        const ride = await rideModel.findOne({ _id: rideId });
        ride.messages.push({
          msg: msg,
          by: userType,
          time: time,
          date: date,
          timestamp: new Date(),
        });
        await ride.save();
      } catch (error) {
        console.log("Error saving message: ", error);
      }
    });
  });
}

function isAccountConnected(userType, userId, socketId) {
  if (!io) return Boolean(socketId);
  const room = io.sockets.adapter.rooms.get(`${userType}:${userId}`);
  if (room && room.size > 0) return true;
  if (socketId && io.sockets.sockets.has(socketId)) return true;
  return false;
}

const sendMessageToSocketId = (socketId, messageObject) => {
  if (io && socketId) {
    console.log("message sent to: ", socketId);
    io.to(socketId).emit(messageObject.event, messageObject.data);
  }
};

const sendMessageToAccount = (userType, userId, fallbackSocketId, messageObject) => {
  if (!io) {
    console.log("Socket.io not initialized.");
    return;
  }
  const roomName = userId ? `${userType}:${userId}` : null;
  const room = roomName ? io.sockets.adapter.rooms.get(roomName) : null;
  if (room && room.size > 0) {
    console.log(`message (${messageObject.event}) sent to room: ${roomName}`);
    io.to(roomName).emit(messageObject.event, messageObject.data);
  } else if (fallbackSocketId) {
    console.log(`message (${messageObject.event}) sent to socket: ${fallbackSocketId}`);
    io.to(fallbackSocketId).emit(messageObject.event, messageObject.data);
  }
};

module.exports = {
  initializeSocket,
  sendMessageToSocketId,
  sendMessageToAccount,
  isAccountConnected,
};
