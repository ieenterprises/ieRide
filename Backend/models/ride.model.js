const { isMongoMode } = require("../lib/backend-config");
const { createAdapterModel, storeGetAll } = require("../lib/db-adapter");

if (!isMongoMode()) {
  module.exports = createAdapterModel("rides", {
    hiddenFields: ["otp"],
    populateResolvers: {
      async user(userId) {
        if (!userId) return null;
        const users = await storeGetAll("users");
        const found = users.find((u) => String(u._id) === String(userId));
        if (!found) return null;
        const copy = { ...found };
        delete copy.password;
        return copy;
      },
      async captain(captainId) {
        if (!captainId) return null;
        const captains = await storeGetAll("captains");
        const found = captains.find((c) => String(c._id) === String(captainId));
        if (!found) return null;
        const copy = { ...found };
        delete copy.password;
        return copy;
      },
    },
  });
} else {
  const mongoose = require("mongoose");

  const rideSchema = new mongoose.Schema(
    {
      user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
      captain: { type: mongoose.Schema.Types.ObjectId, ref: "Captain" },
      pickup: { type: String, required: true },
      destination: { type: String, required: true },
      fare: { type: Number, required: true },
      vehicle: { type: String, required: true },
      status: {
        type: String,
        enum: ["pending", "accepted", "ongoing", "completed", "cancelled"],
        default: "pending",
      },
      duration: { type: Number },
      distance: { type: Number },
      paymentID: { type: String },
      orderId: { type: String },
      signature: { type: String },
      otp: { type: String, select: false, required: true },
      messages: [
        {
          msg: String,
          by: { type: String, enum: ["user", "captain"] },
          time: String,
          date: String,
          timestamp: Date,
          _id: false,
        },
      ],
    },
    { timestamps: true }
  );

  module.exports = mongoose.model("Ride", rideSchema);
}
