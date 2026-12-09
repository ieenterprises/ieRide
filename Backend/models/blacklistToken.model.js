const { isMongoMode } = require("../lib/backend-config");
const { createAdapterModel } = require("../lib/db-adapter");

if (!isMongoMode()) {
  module.exports = createAdapterModel("blacklisted_tokens");
} else {
  const mongoose = require("mongoose");
  const blacklistTokenSchema = new mongoose.Schema({
    token: { type: String, required: true, unique: true },
    createdAt: { type: Date, default: Date.now, expires: 86400 },
  });
  module.exports = mongoose.model("BlacklistToken", blacklistTokenSchema);
}
