const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { isMongoMode } = require("../lib/backend-config");
const { createAdapterModel, storeGetAll } = require("../lib/db-adapter");

if (!isMongoMode()) {
  module.exports = createAdapterModel("users", {
    hiddenFields: ["password"],
    statics: {
      async hashPassword(password) {
        return bcrypt.hash(password, 10);
      },
    },
    attachMethods(doc) {
      doc.generateAuthToken = function () {
        return jwt.sign({ id: this._id, userType: "user" }, process.env.JWT_SECRET, {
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

  const userSchema = new mongoose.Schema(
    {
      fullname: {
        firstname: { type: String, required: true, minlength: 3 },
        lastname: { type: String, minlength: 3 },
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
      emailVerified: { type: Boolean, default: false },
      country: { type: String, default: "" },
      currency: { type: String, default: "USD" },
      rides: [{ type: mongoose.Schema.Types.ObjectId, ref: "Ride" }],
    },
    { timestamps: true }
  );

  userSchema.statics.hashPassword = async function (password) {
    return await bcrypt.hash(password, 10);
  };

  userSchema.methods.generateAuthToken = function () {
    return jwt.sign({ id: this._id, userType: "user" }, process.env.JWT_SECRET, {
      expiresIn: "24h",
    });
  };

  userSchema.methods.comparePassword = async function (password) {
    return await bcrypt.compare(password, this.password);
  };

  module.exports = mongoose.model("User", userSchema);
}
