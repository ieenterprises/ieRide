const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { isMongoMode } = require("../lib/backend-config");
const { createAdapterModel, storeGetAll } = require("../lib/db-adapter");

if (!isMongoMode()) {
  module.exports = createAdapterModel("captains", {
    hiddenFields: ["password"],
    statics: {
      async hashPassword(password) {
        return bcrypt.hash(password, 10);
      },
    },
    attachMethods(doc) {
      doc.generateAuthToken = function () {
        return jwt.sign({ id: this._id, userType: "captain" }, process.env.JWT_SECRET, {
          expiresIn: "24h",
        });
      };
      doc.comparePassword = async function (password) {
        return bcrypt.compare(password, this.password);
      };
    },
    populateResolvers: {
      async rides(rideIds) {
        if (!Array.isArray(rideIds) || rideIds.length === 0) return [];
        const allRides = await storeGetAll("rides");
        return rideIds
          .map((id) => allRides.find((r) => String(r._id) === String(id)))
          .filter(Boolean);
      },
    },
  });
} else {
  const mongoose = require("mongoose");

  const captainSchema = new mongoose.Schema(
    {
      fullname: {
        firstname: { type: String, required: true, minlength: 3 },
        lastname: { type: String },
      },
      email: {
        type: String,
        required: true,
        unique: true,
        match: /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      },
      password: { type: String, required: true, minlength: 8, select: false },
      phone: { type: String, minlength: 10, maxlength: 10 },
      socketId: { type: String },
      rides: [{ type: mongoose.Schema.Types.ObjectId, ref: "Ride" }],
      status: { type: String, enum: ["active", "inactive"], default: "inactive" },
      vehicle: {
        color: { type: String, required: true, minlength: [3, "Color must be at least 3 characters long"] },
        number: { type: String, required: true, minlength: [3, "Plate must be at least 3 characters long"] },
        capacity: { type: Number, required: true },
        type: { type: String, required: true, enum: ["car", "bike", "auto", "bus"] },
      },
      location: {
        type: { type: String, enum: ["Point"], required: true, default: "Point" },
        coordinates: { type: [Number], required: true },
      },
      emailVerified: { type: Boolean, default: false },
      country: { type: String, default: "" },
      currency: { type: String, default: "USD" },
      walletBalance: { type: Number, default: 0 },
      walletCurrency: { type: String, default: "NGN" },
      debtLimit: { type: Number },
    },
    { timestamps: true }
  );

  captainSchema.statics.hashPassword = async function (password) {
    return await bcrypt.hash(password, 10);
  };

  captainSchema.methods.generateAuthToken = function () {
    return jwt.sign({ id: this._id, userType: "captain" }, process.env.JWT_SECRET, {
      expiresIn: "24h",
    });
  };

  captainSchema.methods.comparePassword = async function (password) {
    return await bcrypt.compare(password, this.password);
  };

  captainSchema.index({ location: "2dsphere" });
  module.exports = mongoose.model("Captain", captainSchema);
}
