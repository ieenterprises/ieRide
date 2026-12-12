const asyncHandler = require("express-async-handler");
const rideModel = require("../models/ride.model");
const paystackService = require("../services/paystack.service");
const walletService = require("../services/wallet.service");
const {
  ensureFreshRates,
  getExchangeRatesSnapshot,
} = require("../services/exchangeRate.service");

module.exports.getPaymentConfig = asyncHandler(async (_req, res) => {
  const { publicKey, configured } = paystackService.getPaystackKeys();
  res.status(200).json({
    gateway: "paystack",
    configured,
    publicKey,
  });
});

module.exports.getExchangeRates = asyncHandler(async (req, res) => {
  if (req.query.refresh === "1" || req.query.refresh === "true") {
    await ensureFreshRates(true);
  }
  const snapshot = await getExchangeRatesSnapshot({
    from: req.query.from,
    to: req.query.to,
    amount: req.query.amount,
  });
  res.status(200).json(snapshot);
});

module.exports.initializeWalletTopUp = asyncHandler(async (req, res) => {
  const amount = Number(req.body?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ message: "Enter a valid positive top-up amount" });
  }
  const currencyCode = String(
    req.captain?.walletCurrency || req.captain?.currency || "NGN"
  ).toUpperCase();
  const callbackUrl = req.body?.callbackUrl || "";

  try {
    const checkout = await paystackService.initializePaystackCheckout({
      email: req.captain.email,
      amount,
      currencyCode,
      referencePrefix: "ieride_topup",
      callbackUrl,
      metadata: {
        purpose: "wallet_topup",
        captainId: String(req.captain._id),
        captainName: `${req.captain.fullname?.firstname || ""} ${
          req.captain.fullname?.lastname || ""
        }`.trim(),
      },
    });
    res.status(200).json(checkout);
  } catch (err) {
    const msg = err.response?.data?.message || err.message || "Could not start Paystack top-up";
    res.status(400).json({ message: msg });
  }
});

module.exports.initializeRidePayment = asyncHandler(async (req, res) => {
  const { rideId, callbackUrl = "" } = req.body || {};
  if (!rideId) {
    return res.status(400).json({ message: "rideId is required" });
  }

  const ride = await rideModel.findOne({ _id: rideId });
  if (!ride) {
    return res.status(404).json({ message: "Ride not found" });
  }
  if (String(ride.user) !== String(req.user._id)) {
    return res.status(403).json({ message: "Not authorized to pay for this ride" });
  }
  if (ride.status === "cancelled") {
    return res.status(400).json({ message: "Cannot pay for a cancelled ride" });
  }
  if (ride.paymentStatus === "paid_online" && ride.paymentID) {
    return res.status(200).json({
      alreadyPaid: true,
      reference: ride.paymentID,
      message: "Ride is already paid online",
    });
  }

  const currencyCode = String(
    ride.currency?.code || req.user?.currency || "NGN"
  ).toUpperCase();

  try {
    const checkout = await paystackService.initializePaystackCheckout({
      email: req.user.email,
      amount: Number(ride.fare),
      currencyCode,
      referencePrefix: "ieride_trip",
      callbackUrl,
      metadata: {
        purpose: "ride_payment",
        rideId: String(ride._id),
        userId: String(req.user._id),
        captainId: ride.captain ? String(ride.captain) : "",
      },
    });
    res.status(200).json(checkout);
  } catch (err) {
    const msg = err.response?.data?.message || err.message || "Could not start Paystack payment";
    res.status(400).json({ message: msg });
  }
});

module.exports.verifyPayment = asyncHandler(async (req, res) => {
  const reference = req.body?.reference || req.query?.reference;
  if (!reference) {
    return res.status(400).json({ message: "Payment reference is required" });
  }
  try {
    const result = await paystackService.verifyAndApplyPaystackReference(reference);
    res.status(200).json(result);
  } catch (err) {
    const msg = err.response?.data?.message || err.message || "Payment verification failed";
    res.status(400).json({ message: msg });
  }
});

module.exports.paystackWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers["x-paystack-signature"];
  const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), "utf8");
  const valid = paystackService.verifyWebhookSignature(rawBody, signature);
  if (!valid) {
    return res.status(401).json({ message: "Invalid Paystack webhook signature" });
  }
  try {
    await paystackService.handlePaystackWebhookEvent(req.body);
  } catch (err) {
    console.error("Paystack webhook processing error:", err.message);
  }
  res.status(200).json({ received: true });
});

module.exports.getBanks = asyncHandler(async (_req, res) => {
  try {
    const banks = await paystackService.listPaystackBanks();
    res.status(200).json({ banks });
  } catch (err) {
    res.status(200).json({ banks: [], warning: err.message });
  }
});

module.exports.resolveBankAccount = asyncHandler(async (req, res) => {
  const { accountNumber, bankCode } = req.query;
  if (!accountNumber || !bankCode) {
    return res.status(400).json({ message: "accountNumber and bankCode are required" });
  }
  try {
    const resolved = await paystackService.resolvePaystackBankAccount({
      accountNumber,
      bankCode,
    });
    res.status(200).json(resolved);
  } catch (err) {
    const msg =
      err.response?.data?.message || err.message || "Could not verify bank account details";
    res.status(400).json({ message: msg });
  }
});

module.exports.saveDriverBankDetails = asyncHandler(async (req, res) => {
  try {
    const saved = await walletService.saveCaptainBankDetails(req.captain._id, req.body);
    const summary = await walletService.getCaptainWalletSummary(req.captain._id);
    res.status(200).json({
      message: "Bank account details saved",
      bankDetails: saved,
      ...summary,
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports.requestDriverPayout = asyncHandler(async (req, res) => {
  try {
    const { amount, bankDetails, note } = req.body || {};
    const result = await walletService.requestCaptainPayout({
      captainId: req.captain._id,
      amount,
      bankDetails,
      note,
    });
    const summary = await walletService.getCaptainWalletSummary(req.captain._id);
    res.status(200).json({
      message: "Payout request submitted successfully",
      payout: result.payout,
      ...summary,
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});
