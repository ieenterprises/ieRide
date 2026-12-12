const rideService = require("../services/ride.service");
const { validationResult } = require("express-validator");
const mapService = require("../services/map.service");
const { sendMessageToSocketId, sendMessageToAccount } = require("../socket");
const rideModel = require("../models/ride.model");
const userModel = require("../models/user.model");
const captainModel = require("../models/captain.model");

async function resolvePickupCoordinates(pickup, pickupLat, pickupLng) {
  if (
    pickupLat != null &&
    pickupLng != null &&
    pickupLat !== "" &&
    pickupLng !== "" &&
    Number.isFinite(Number(pickupLat)) &&
    Number.isFinite(Number(pickupLng))
  ) {
    return { ltd: Number(pickupLat), lng: Number(pickupLng) };
  }
  return mapService.getAddressCoordinate(pickup);
}

module.exports.chatDetails = async (req, res) => {
  const { id } = req.params;
  try {
    const ride = await rideModel
      .findOne({ _id: id })
      .populate("user", "socketId fullname phone profileImage")
      .populate("captain", "socketId fullname phone profileImage");

    if (!ride) {
      return res.status(400).json({ message: "Ride not found" });
    }

    const response = {
      user: {
        socketId: ride.user?.socketId,
        fullname: ride.user?.fullname,
        phone: ride.user?.phone,
        profileImage: ride.user?.profileImage || "",
        _id: ride.user?._id,
      },
      captain: {
        socketId: ride.captain?.socketId,
        fullname: ride.captain?.fullname,
        phone: ride.captain?.phone,
        profileImage: ride.captain?.profileImage || "",
        _id: ride.captain?._id,
      },
      messages: ride.messages,
    };

    res.status(200).json(response);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports.createRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const {
    pickup,
    destination,
    vehicleType,
    offeredFare,
    paymentMethod,
    pickupLat,
    pickupLng,
    bookingFor,
    passengerName,
    passengerPhone,
  } = req.body;

  try {
    const ride = await rideService.createRide({
      user: req.user._id,
      pickup,
      destination,
      vehicleType,
      offeredFare,
      paymentMethod,
      pickupLat,
      pickupLng,
      bookingFor,
      passengerName,
      passengerPhone,
    });

    const user = await userModel.findOne({ _id: req.user._id });
    if (user) {
      user.rides.push(ride._id);
      await user.save();
    }

    res.status(201).json(ride);

    Promise.resolve().then(async () => {
      try {
        const pickupCoordinates = await resolvePickupCoordinates(pickup, pickupLat, pickupLng);
        console.log("Pickup Coordinates", pickupCoordinates);

        const captainsInRadius = await mapService.getCaptainsInTheRadius(
          pickupCoordinates.ltd,
          pickupCoordinates.lng,
          25,
          vehicleType
        );

        ride.otp = "";

        if (captainsInRadius.length === 0) {
          sendMessageToAccount("user", req.user._id, user?.socketId, {
            event: "no-drivers-nearby",
            data: {
              rideId: ride._id,
              message: "No nearby drivers available in your area right now.",
            },
          });
          return;
        }

        const rideWithUser = await rideModel
          .findOne({ _id: ride._id })
          .populate("user");

        captainsInRadius.forEach((captain) => {
          sendMessageToAccount("captain", captain._id, captain.socketId, {
            event: "new-ride",
            data: rideWithUser,
          });
        });
      } catch (e) {
        console.error("Background task failed:", e.message);
      }
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

module.exports.getFare = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { pickup, destination } = req.query;

  try {
    const { fare, distanceTime, currency } = await rideService.getFare(
      pickup,
      destination,
      req.user?.country || ""
    );
    return res.status(200).json({ fare, distanceTime, currency });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

module.exports.confirmRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { rideId } = req.body;

  try {
    const rideDetails = await rideModel.findOne({ _id: rideId });

    if (!rideDetails) {
      return res.status(404).json({ message: "Ride not found." });
    }

    switch (rideDetails.status) {
      case "accepted":
        return res
          .status(400)
          .json({
            message:
              "The ride is accepted by another driver before you. Better luck next time.",
          });

      case "ongoing":
        return res
          .status(400)
          .json({
            message: "The ride is currently ongoing with another driver.",
          });

      case "completed":
        return res
          .status(400)
          .json({ message: "The ride has already been completed." });

      case "cancelled":
        return res
          .status(400)
          .json({ message: "The ride has been cancelled." });

      default:
        break;
    }

    const ride = await rideService.confirmRide({
      rideId,
      captain: req.captain,
    });

    sendMessageToAccount("user", ride.user?._id || ride.user, ride.user?.socketId, {
      event: "ride-confirmed",
      data: ride,
    });

    // Notify other nearby captains so this ride is removed from their request list
    try {
      const pickupCoordinates = await resolvePickupCoordinates(
        ride.pickup,
        ride.pickupLat,
        ride.pickupLng
      );
      const captainsInRadius = await mapService.getCaptainsInTheRadius(
        pickupCoordinates.ltd,
        pickupCoordinates.lng,
        25,
        ride.vehicle
      );
      captainsInRadius
        .filter((c) => String(c._id) !== String(req.captain._id))
        .forEach((c) => {
          sendMessageToAccount("captain", c._id, c.socketId, {
            event: "ride-closed",
            data: { rideId: ride._id },
          });
        });
    } catch {
      // Non-fatal
    }

    return res.status(200).json(ride);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

module.exports.startRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { rideId, otp } = req.query;

  try {
    const ride = await rideService.startRide({
      rideId,
      otp,
      captain: req.captain,
    });

    sendMessageToAccount("user", ride.user?._id || ride.user, ride.user?.socketId, {
      event: "ride-started",
      data: ride,
    });

    return res.status(200).json(ride);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

module.exports.endRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { rideId, collectedCashInstead } = req.body;

  try {
    const ride = await rideService.endRide({
      rideId,
      captain: req.captain,
      collectedCashInstead: Boolean(collectedCashInstead),
    });

    sendMessageToAccount("user", ride.user?._id || ride.user, ride.user?.socketId, {
      event: "ride-ended",
      data: ride,
    });

    return res.status(200).json(ride);
  } catch (err) {
    if (err.code === "ONLINE_PAYMENT_REQUIRED") {
      return res.status(402).json({
        code: "ONLINE_PAYMENT_REQUIRED",
        message: err.message,
      });
    }
    return res.status(500).json({ message: err.message });
  }
};

module.exports.cancelRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { rideId } = req.query;

  try {
    const existingRide = await rideModel.findOne({ _id: rideId });
    if (!existingRide) {
      return res.status(404).json({ message: "Ride not found" });
    }
    if (existingRide.status === "ongoing" || existingRide.status === "completed") {
      return res
        .status(400)
        .json({ message: "Ride cannot be cancelled once it has started." });
    }

    const ride = await rideModel.findOneAndUpdate(
      { _id: rideId },
      {
        status: "cancelled",
      },
      { new: true }
    );

    const notifiedCaptainIds = new Set();

    // Notify the rider directly (e.g. when the driver cancels before OTP start)
    if (ride.user) {
      try {
        const rider = await userModel.findOne({ _id: ride.user });
        sendMessageToAccount("user", ride.user, rider?.socketId, {
          event: "ride-cancelled",
          data: ride,
        });
      } catch {
        // Continue to captain notifications
      }
    }

    // Always notify the assigned captain directly if the ride was already accepted
    if (ride.captain) {
      try {
        const assignedCaptain = await captainModel.findOne({ _id: ride.captain });
        notifiedCaptainIds.add(String(ride.captain));
        sendMessageToAccount("captain", ride.captain, assignedCaptain?.socketId, {
          event: "ride-cancelled",
          data: ride,
        });
      } catch {
        // Continue to radius broadcast
      }
    }

    try {
      const pickupCoordinates = await resolvePickupCoordinates(
        ride.pickup,
        ride.pickupLat,
        ride.pickupLng
      );
      const captainsInRadius = await mapService.getCaptainsInTheRadius(
        pickupCoordinates.ltd,
        pickupCoordinates.lng,
        25,
        ride.vehicle
      );

      captainsInRadius.forEach((captain) => {
        if (captain?._id && !notifiedCaptainIds.has(String(captain._id))) {
          notifiedCaptainIds.add(String(captain._id));
          sendMessageToAccount("captain", captain._id, captain.socketId, {
            event: "ride-cancelled",
            data: ride,
          });
        }
      });
    } catch {
      // Nearby broadcast optional once ride is cancelled
    }

    return res.status(200).json(ride);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

module.exports.rateRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { rideId, rating, review } = req.body;
  try {
    const ride = await rideService.rateRide({ rideId, rating, review });
    return res.status(200).json({ message: "Thank you for rating your driver!", ride });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

module.exports.updateUserBid = async (req, res) => {
  const { rideId, fare } = req.body;
  try {
    const ride = await rideService.updateUserBid({
      rideId,
      userId: req.user._id,
      fare,
    });

    const pickupCoordinates = await resolvePickupCoordinates(
      ride.pickup,
      ride.pickupLat,
      ride.pickupLng
    );
    const captainsInRadius = await mapService.getCaptainsInTheRadius(
      pickupCoordinates.ltd,
      pickupCoordinates.lng,
      25,
      ride.vehicle
    );

    const populatedRide = await rideModel
      .findOne({ _id: ride._id })
      .populate("user");

    captainsInRadius.forEach((captain) => {
      sendMessageToAccount("captain", captain._id, captain.socketId, {
        event: "ride-bid-updated",
        data: { rideId: ride._id, fare: ride.fare, ride: populatedRide || ride },
      });
    });

    return res.status(200).json(ride);
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }
};

module.exports.placeDriverBid = async (req, res) => {
  const { rideId, fare } = req.body;
  try {
    const { ride, bid } = await rideService.placeDriverBid({
      rideId,
      captain: req.captain,
      fare,
    });

    sendMessageToAccount("user", ride.user?._id || ride.user, ride.user?.socketId, {
      event: "new-driver-bid",
      data: { rideId: ride._id, bid },
    });

    return res.status(200).json({ message: "Offer sent to rider", bid });
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }
};

module.exports.acceptDriverBid = async (req, res) => {
  const { rideId, captainId } = req.body;
  try {
    const { ride } = await rideService.acceptDriverBid({
      rideId,
      userId: req.user._id,
      captainId,
    });

    sendMessageToAccount("captain", ride.captain?._id || ride.captain, ride.captain?.socketId, {
      event: "bid-accepted",
      data: ride,
    });
    sendMessageToAccount("user", ride.user?._id || ride.user, ride.user?.socketId, {
      event: "ride-confirmed",
      data: ride,
    });

    // Notify other nearby captains so this ride is removed from their request list
    try {
      const pickupCoordinates = await resolvePickupCoordinates(
        ride.pickup,
        ride.pickupLat,
        ride.pickupLng
      );
      const captainsInRadius = await mapService.getCaptainsInTheRadius(
        pickupCoordinates.ltd,
        pickupCoordinates.lng,
        25,
        ride.vehicle
      );
      captainsInRadius
        .filter((c) => String(c._id) !== String(ride.captain?._id))
        .forEach((c) => {
          sendMessageToAccount("captain", c._id, c.socketId, {
            event: "ride-closed",
            data: { rideId: ride._id },
          });
        });
    } catch {
      // Non-fatal
    }

    return res.status(200).json(ride);
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }
};
