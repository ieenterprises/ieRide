const { isMongoMode } = require("../lib/backend-config");
const { createAdapterModel } = require("../lib/db-adapter");

if (!isMongoMode()) {
  module.exports = createAdapterModel("payoutRequests");
} else {
  const mongoose = require("mongoose");

  const payoutRequestSchema = new mongoose.Schema(
    {
      captain: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Captain",
        required: true,
      },
      amount: { type: Number, required: true },
      currency: { type: String, default: "NGN" },
      bankDetails: { type: Object, default: {} },
      status: {
        type: String,
        enum: ["pending", "processing", "completed", "rejected"],
        default: "pending",
      },
      gatewayRef: { type: String, default: "" },
      walletTxId: { type: String, default: "" },
      note: { type: String, default: "" },
    },
    { timestamps: true }
  );

  module.exports = mongoose.model("PayoutRequest", payoutRequestSchema);
}
