const { isMongoMode } = require("../lib/backend-config");
const { createAdapterModel } = require("../lib/db-adapter");

if (!isMongoMode()) {
  module.exports = createAdapterModel("frontend_logs");
} else {
  const mongoose = require("mongoose");
  const frontendLogSchema = new mongoose.Schema(
    {
      level: String,
      message: mongoose.Schema.Types.Mixed,
      formattedTimestamp: String,
    },
    { timestamps: true }
  );
  module.exports = mongoose.model("FrontendLog", frontendLogSchema);
}
