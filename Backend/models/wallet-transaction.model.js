const { isMongoMode } = require("../lib/backend-config");
const { createAdapterModel } = require("../lib/db-adapter");

if (!isMongoMode()) {
  module.exports = createAdapterModel("walletTransactions");
} else {
  const mongoose = require("mongoose");

  const walletTransactionSchema = new mongoose.Schema(
    {
      captain: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Captain",
        required: true,
      },
      ride: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Ride",
      },
      type: {
        type: String,
        enum: ["commission_debit", "ride_payout", "topup", "cashout", "payout_request", "payout_refund"],
        required: true,
      },
      amount: { type: Number, required: true },
      currency: { type: String, default: "NGN" },
      balanceAfter: { type: Number, required: true },
      description: { type: String, default: "" },
      gatewayRef: { type: String, default: "" },
      status: {
        type: String,
        enum: ["completed", "pending", "failed"],
        default: "completed",
      },
    },
    { timestamps: true }
  );

  module.exports = mongoose.model("WalletTransaction", walletTransactionSchema);
}
