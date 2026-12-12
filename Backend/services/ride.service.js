const userModel = require("../models/user.model");
const captainModel = require("../models/captain.model");
const rideModel = require("../models/ride.model");
const mapService = require("./map.service");
const walletService = require("./wallet.service");
const { getCurrencyForCountry } = require("../lib/currency");
const crypto = require("crypto");

const getFare = async (pickup, destination, preferredCountryCode = "") => {
  if (!pickup || !destination) {
    throw new Error("Pickup and destination are required");
  }

  const distanceTime = await mapService.getDistanceTime(pickup, destination);
  let countryCode = String(preferredCountryCode || "").trim().toUpperCase() || distanceTime.countryCode || "";
  if (!countryCode) {
    try {
      const details = await mapService.getAddressDetails(pickup);
      countryCode = details.countryCode || "";
    } catch {
      countryCode = "";
    }
  }
  const currency = getCurrencyForCountry(countryCode);
  const mult = currency.multiplier || 1;

  const baseFare = {
    auto: 2.0 * mult,
    car: 3.5 * mult,
    bike: 1.5 * mult,
    bus: 5.0 * mult,
  };

  const perKmRate = {
    auto: 0.7 * mult,
    car: 1.1 * mult,
    bike: 0.5 * mult,
    bus: 1.4 * mult,
  };

  const perMinuteRate = {
    auto: 0.15 * mult,
    car: 0.25 * mult,
    bike: 0.1 * mult,
    bus: 0.3 * mult,
  };

  const km = distanceTime.distance.value / 1000;
  const mins = distanceTime.duration.value / 60;

  const fare = {
    auto: Math.round(baseFare.auto + km * perKmRate.auto + mins * perMinuteRate.auto),
    car: Math.round(baseFare.car + km * perKmRate.car + mins * perMinuteRate.car),
    bike: Math.round(baseFare.bike + km * perKmRate.bike + mins * perMinuteRate.bike),
    bus: Math.round(baseFare.bus + km * perKmRate.bus + mins * perMinuteRate.bus),
  };

  return { fare, distanceTime, currency };
};

module.exports.getFare = getFare;

function getOtp(num) {
  function generateOtp(num) {
    const otp = crypto
      .randomInt(Math.pow(10, num - 1), Math.pow(10, num))
      .toString();
    return otp;
  }
  return generateOtp(num);
}

module.exports.createRide = async ({
  user,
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
}) => {
  if (!user || !pickup || !destination || !vehicleType) {
    throw new Error("All fields are required");
  }

  const userData = await userModel.findOne({ _id: user });
  if (userData?.suspended) {
    throw new Error("Your account is suspended. Please contact support.");
  }

  try {
    const { fare, distanceTime, currency } = await getFare(
      pickup,
      destination,
      userData?.country || ""
    );
    const finalFare =
      offeredFare && Number(offeredFare) > 0 ? Math.round(Number(offeredFare)) : fare[vehicleType];

    const ride = rideModel.create({
      user,
      pickup,
      destination,
      otp: getOtp(6),
      fare: finalFare,
      recommendedFare: fare[vehicleType],
      paymentMethod: paymentMethod || "Cash",
      pickupLat: pickupLat != null ? Number(pickupLat) : null,
      pickupLng: pickupLng != null ? Number(pickupLng) : null,
      bookingFor: bookingFor || "self",
      passengerName: passengerName || "",
      passengerPhone: passengerPhone || "",
      country: userData?.country || currency?.countryCode || "",
      currency,
      vehicle: vehicleType,
      distance: distanceTime.distance.value,
      duration: distanceTime.duration.value,
      bids: [],
    });

    return ride;
  } catch (error) {
    throw new Error("Error occured while creating ride.");
  }
};

// when ride request is accepted by captain
module.exports.confirmRide = async ({ rideId, captain }) => {
  if (!rideId) {
    throw new Error("Ride id is required");
  }

  const captainData = await captainModel.findOne({ _id: captain._id });
  if (captainData?.suspended) {
    throw new Error("Your driver account is suspended. Please contact support.");
  }
  const debtStatus = walletService.getDebtStatus(captainData);
  if (debtStatus.blocked) {
    throw new Error(
      `Wallet debt limit reached (${debtStatus.currency} ${debtStatus.balance}). Please top up your Driver Wallet to accept rides.`
    );
  }

  try {
    await rideModel.findOneAndUpdate(
      {
        _id: rideId,
      },
      {
        status: "accepted",
        captain: captain._id,
      }
    );

    captainData.rides.push(rideId);

    await captainData.save();

    const ride = await rideModel
      .findOne({
        _id: rideId,
      })
      .populate("user")
      .populate("captain")
      .select("+otp");

    if (!ride) {
      throw new Error("Ride not found");
    }

    return ride;
  } catch (error) {
    console.log(error)
    throw new Error(error.message || "Error occured while confirming ride.");
  }
};

module.exports.startRide = async ({ rideId, otp, captain }) => {
  if (!rideId || !otp) {
    throw new Error("Ride id and OTP are required");
  }

  const ride = await rideModel
    .findOne({
      _id: rideId,
    })
    .populate("user")
    .populate("captain")
    .select("+otp");

  if (!ride) {
    throw new Error("Ride not found");
  }

  if (ride.status !== "accepted") {
    throw new Error("Ride not accepted");
  }

  if (ride.otp !== otp) {
    throw new Error("Invalid OTP");
  }

  await rideModel.findOneAndUpdate(
    {
      _id: rideId,
    },
    {
      status: "ongoing",
    }
  );

  return ride;
};

module.exports.endRide = async ({ rideId, captain, collectedCashInstead = false }) => {
  if (!rideId) {
    throw new Error("Ride id is required");
  }

  const ride = await rideModel
    .findOne({
      _id: rideId,
      captain: captain._id,
    })
    .populate("user")
    .populate("captain")
    .select("+otp");

  if (!ride) {
    throw new Error("Ride not found");
  }

  if (ride.status !== "ongoing") {
    throw new Error("Ride not ongoing");
  }

  // Settle wallet FIRST so unpaid online Card rides cannot be marked completed without verified payment or cash confirmation
  const walletSettlement = await walletService.settleRideWallet({
    ride,
    captain,
    forceCashSettlement: Boolean(collectedCashInstead),
  });

  await rideModel.findOneAndUpdate(
    {
      _id: rideId,
    },
    {
      status: "completed",
    }
  );

  const rideObj = typeof ride.toObject === "function" ? ride.toObject() : { ...ride };
  if (collectedCashInstead) {
    rideObj.paymentMethod = "Cash";
  }
  rideObj.walletSettlement = walletSettlement;
  return rideObj;
};

module.exports.rateRide = async ({ rideId, rating, review }) => {
  const numericRating = Number(rating);
  if (!rideId || Number.isNaN(numericRating) || numericRating < 1 || numericRating > 5) {
    throw new Error("Valid rideId and rating (1-5) are required");
  }

  const ride = await rideModel.findOneAndUpdate(
    { _id: rideId },
    { rating: numericRating, review: review || "" },
    { new: true }
  );

  if (!ride) {
    throw new Error("Ride not found");
  }

  if (ride.captain) {
    const captain = await captainModel.findOne({ _id: ride.captain });
    if (captain) {
      const prevCount = captain.ratingCount || 0;
      const prevAvg = captain.ratingAvg || 5;
      const newCount = prevCount + 1;
      const newAvg = Number(((prevAvg * prevCount + numericRating) / newCount).toFixed(2));
      await captainModel.findOneAndUpdate(
        { _id: captain._id },
        { ratingAvg: newAvg, ratingCount: newCount }
      );
    }
  }

  return ride;
};

module.exports.updateUserBid = async ({ rideId, userId, fare }) => {
  const amount = Math.round(Number(fare));
  if (!rideId || Number.isNaN(amount) || amount <= 0) {
    throw new Error("Valid rideId and fare are required");
  }
  const ride = await rideModel.findOne({ _id: rideId });
  if (!ride) throw new Error("Ride not found");
  if (String(ride.user) !== String(userId)) throw new Error("Unauthorized");
  if (ride.status !== "pending") throw new Error("Ride is no longer open for bidding");

  const updated = await rideModel.findOneAndUpdate(
    { _id: rideId },
    { fare: amount },
    { new: true }
  );
  return updated;
};

module.exports.placeDriverBid = async ({ rideId, captain, fare }) => {
  const captainDoc = (await captainModel.findOne({ _id: captain._id })) || captain;
  const debtStatus = walletService.getDebtStatus(captainDoc);
  if (debtStatus.blocked) {
    throw new Error(
      `Wallet debt limit reached (${debtStatus.currency} ${debtStatus.balance}). Please top up your Driver Wallet before bidding.`
    );
  }
  const amount = Math.round(Number(fare));
  if (!rideId || Number.isNaN(amount) || amount <= 0) {
    throw new Error("Valid rideId and bid fare are required");
  }
  const ride = await rideModel.findOne({ _id: rideId }).populate("user");
  if (!ride) throw new Error("Ride not found");
  if (ride.status !== "pending") throw new Error("Ride is no longer open for bidding");

  const bids = Array.isArray(ride.bids) ? [...ride.bids] : [];
  const bid = {
    captainId: String(captain._id),
    captainName: `${captainDoc.fullname?.firstname || captain.fullname?.firstname || ""} ${
      captainDoc.fullname?.lastname || captain.fullname?.lastname || ""
    }`.trim(),
    profileImage: captainDoc.profileImage || captain.profileImage || "",
    ratingAvg: captainDoc.ratingAvg ?? captain.ratingAvg ?? 5.0,
    ratingCount: captainDoc.ratingCount ?? captain.ratingCount ?? 0,
    vehicle: captainDoc.vehicle || captain.vehicle,
    phone: captainDoc.phone || captain.phone,
    socketId: captainDoc.socketId || captain.socketId,
    fare: amount,
    createdAt: new Date().toISOString(),
  };

  const existingIdx = bids.findIndex((b) => String(b.captainId) === String(captain._id));
  if (existingIdx >= 0) {
    bids[existingIdx] = bid;
  } else {
    bids.push(bid);
  }

  await rideModel.findOneAndUpdate({ _id: rideId }, { bids });
  return { ride, bid };
};

module.exports.acceptDriverBid = async ({ rideId, userId, captainId }) => {
  if (!rideId || !captainId) {
    throw new Error("rideId and captainId are required");
  }
  const ride = await rideModel.findOne({ _id: rideId });
  if (!ride) throw new Error("Ride not found");
  if (String(ride.user) !== String(userId)) throw new Error("Unauthorized");
  if (ride.status !== "pending") throw new Error("Ride is already accepted or closed");

  const bids = Array.isArray(ride.bids) ? ride.bids : [];
  const chosenBid = bids.find((b) => String(b.captainId) === String(captainId));
  if (!chosenBid) throw new Error("Driver bid not found");

  await rideModel.findOneAndUpdate(
    { _id: rideId },
    {
      status: "accepted",
      captain: captainId,
      fare: chosenBid.fare,
    }
  );

  const captainData = await captainModel.findOne({ _id: captainId });
  if (captainData) {
    captainData.rides = Array.isArray(captainData.rides) ? captainData.rides : [];
    captainData.rides.push(rideId);
    await captainData.save();
  }

  const populatedRide = await rideModel
    .findOne({ _id: rideId })
    .populate("user")
    .populate("captain")
    .select("+otp");

  return { ride: populatedRide, chosenBid };
};
