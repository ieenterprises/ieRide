const { isMongoMode } = require("../lib/backend-config");
const { createAdapterModel } = require("../lib/db-adapter");

if (!isMongoMode()) {
  module.exports = createAdapterModel("backend_logs");
} else {
  const mongoose = require("mongoose");
  const backendLogSchema = new mongoose.Schema(
    {
      method: String,
      url: String,
      path: String,
      status: Number,
      responseTime: Number,
      contentLength: String,
      formattedTimestamp: String,
    },
    { timestamps: true }
  );
  module.exports = mongoose.model("BackendLog", backendLogSchema);
}
