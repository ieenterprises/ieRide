const { isMongoMode } = require("../lib/backend-config");
const { createAdapterModel } = require("../lib/db-adapter");

if (!isMongoMode()) {
  module.exports = createAdapterModel("app_settings");
} else {
  const mongoose = require("mongoose");

  const appSettingSchema = new mongoose.Schema(
    {
      key: { type: String, required: true, unique: true },
      paystackSecretKey: { type: String, default: "" },
      paystackPublicKey: { type: String, default: "" },
    },
    { timestamps: true }
  );

  module.exports = mongoose.model("AppSetting", appSettingSchema);
}
