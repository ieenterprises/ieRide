const axios = require("axios");
const crypto = require("crypto");
const rideModel = require("../models/ride.model");
const payoutRequestModel = require("../models/payout-request.model");
const walletService = require("./wallet.service");
const { ensureFreshRates } = require("./exchangeRate.service");
const { convertCurrency, getLiveUnitsPerUsd } = require("../lib/currency");

function sendMessageToAccount(...args) {
  // Lazy require avoids circular dependency with socket.js
  const socketModule = require("../socket");
  return socketModule.sendMessageToAccount(...args);
}

const PAYSTACK_BASE_URL = "https://api.paystack.co";
const inFlightVerifications = new Map();
let cachedNgBanks = { fetchedAt: 0, list: [] };

function getPaystackKeys() {
  const secretKey = String(process.env.PAYSTACK_SECRET_KEY || "").trim();
  const publicKey = String(process.env.PAYSTACK_PUBLIC_KEY || "").trim();
  return {
    secretKey,
    publicKey,
    configured: Boolean(secretKey && !secretKey.startsWith("<")),
  };
}

function paystackHeaders() {
  const { secretKey, configured } = getPaystackKeys();
  if (!configured) {
    throw new Error("Paystack is not configured on the server (missing PAYSTACK_SECRET_KEY)");
  }
  return {
    Authorization: `Bearer ${secretKey}`,
    "Content-Type": "application/json",
  };
}

function makeReference(prefix = "ieride") {
  const rand = crypto.randomBytes(5).toString("hex");
  return `${prefix}_${Date.now()}_${rand}`;
}

async function callPaystackInitialize({
  email,
  amountMajor,
  currency,
  reference,
  metadata,
  callbackUrl,
}) {
  const subunits = Math.max(100, Math.round(Number(amountMajor) * 100));
  const payload = {
    email,
    amount: subunits,
    currency,
    reference,
    metadata,
    ...(callbackUrl ? { callback_url: callbackUrl } : {}),
  };
  const res = await axios.post(`${PAYSTACK_BASE_URL}/transaction/initialize`, payload, {
    headers: paystackHeaders(),
    timeout: 15000,
  });
  if (!res.data?.status || !res.data?.data) {
    throw new Error(res.data?.message || "Could not initialize Paystack checkout");
  }
  return {
    ...res.data.data,
    chargedAmount: Number((subunits / 100).toFixed(2)),
    chargedCurrency: currency,
  };
}

/**
 * Initializes a Paystack transaction for ANY world currency:
 * - NGN charges directly in NGN.
 * - Non-NGN currencies try USD when currency is USD (or PAYSTACK_INTERNATIONAL_CURRENCY=USD),
 *   and automatically convert at the live USD exchange rate to NGN if USD settlement is not enabled
 *   on the merchant's Paystack account, so international Visa/Mastercard/Apple Pay cards always succeed.
 */
async function initializePaystackCheckout({
  email,
  amount,
  currencyCode = "NGN",
  referencePrefix = "ieride",
  metadata = {},
  callbackUrl = "",
}) {
  await ensureFreshRates(false);
  const { publicKey } = getPaystackKeys();

  const origCurrency = String(currencyCode || "NGN").trim().toUpperCase();
  const origAmount = Math.round(Number(amount) * 100) / 100;
  if (!Number.isFinite(origAmount) || origAmount <= 0) {
    throw new Error("Payment amount must be greater than zero");
  }

  const safeEmail =
    String(email || "").trim() || "payments@iecloudbase.com";
  const liveOriginPerUsd = getLiveUnitsPerUsd(origCurrency);
  const liveNgnPerUsd = getLiveUnitsPerUsd("NGN");

  const preferUsd =
    origCurrency === "USD" ||
    String(process.env.PAYSTACK_INTERNATIONAL_CURRENCY || "").trim().toUpperCase() === "USD";

  // 1. Direct NGN checkout
  if (origCurrency === "NGN") {
    const reference = makeReference(referencePrefix);
    const enrichedMeta = {
      ...metadata,
      originalAmount: origAmount,
      originalCurrency: "NGN",
      chargedAmount: origAmount,
      chargedCurrency: "NGN",
      exchangeRateUsed: 1,
    };
    const initData = await callPaystackInitialize({
      email: safeEmail,
      amountMajor: origAmount,
      currency: "NGN",
      reference,
      metadata: enrichedMeta,
      callbackUrl,
    });
    return {
      authorizationUrl: initData.authorization_url,
      accessCode: initData.access_code,
      reference: initData.reference,
      publicKey,
      originalAmount: origAmount,
      originalCurrency: "NGN",
      chargedAmount: initData.chargedAmount,
      chargedCurrency: "NGN",
      exchangeRateUsed: 1,
    };
  }

  // 2. Try USD checkout if applicable, with automatic live-rate fallback to NGN
  if (preferUsd) {
    const usdAmount =
      origCurrency === "USD"
        ? origAmount
        : Math.max(1, Math.round(convertCurrency(origAmount, origCurrency, "USD") * 100) / 100);
    const usdRef = makeReference(referencePrefix);
    const usdMeta = {
      ...metadata,
      originalAmount: origAmount,
      originalCurrency: origCurrency,
      chargedAmount: usdAmount,
      chargedCurrency: "USD",
      exchangeRateUsed: Number((usdAmount / origAmount).toFixed(6)),
      liveOriginPerUsd,
    };
    try {
      const initData = await callPaystackInitialize({
        email: safeEmail,
        amountMajor: usdAmount,
        currency: "USD",
        reference: usdRef,
        metadata: usdMeta,
        callbackUrl,
      });
      return {
        authorizationUrl: initData.authorization_url,
        accessCode: initData.access_code,
        reference: initData.reference,
        publicKey,
        originalAmount: origAmount,
        originalCurrency: origCurrency,
        chargedAmount: initData.chargedAmount,
        chargedCurrency: "USD",
        exchangeRateUsed: usdMeta.exchangeRateUsed,
      };
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "";
      if (!/currency/i.test(msg)) {
        throw new Error(msg || "Paystack USD checkout failed");
      }
      // Fall through automatically to live-FX NGN checkout for international cards
    }
  }

  // 3. International card checkout in live-FX NGN equivalent
  const ngnAmount = Math.max(
    100,
    Math.round(convertCurrency(origAmount, origCurrency, "NGN") * 100) / 100
  );
  const fxRate = Number((ngnAmount / origAmount).toFixed(4));
  const ngnRef = makeReference(referencePrefix);
  const ngnMeta = {
    ...metadata,
    originalAmount: origAmount,
    originalCurrency: origCurrency,
    chargedAmount: ngnAmount,
    chargedCurrency: "NGN",
    exchangeRateUsed: fxRate,
    liveOriginPerUsd,
    liveNgnPerUsd,
  };

  const initData = await callPaystackInitialize({
    email: safeEmail,
    amountMajor: ngnAmount,
    currency: "NGN",
    reference: ngnRef,
    metadata: ngnMeta,
    callbackUrl,
  });

  return {
    authorizationUrl: initData.authorization_url,
    accessCode: initData.access_code,
    reference: initData.reference,
    publicKey,
    originalAmount: origAmount,
    originalCurrency: origCurrency,
    chargedAmount: initData.chargedAmount,
    chargedCurrency: "NGN",
    exchangeRateUsed: fxRate,
  };
}

async function processVerifiedTransaction(txData) {
  const reference = String(txData.reference || "");
  if (txData.status !== "success") {
    throw new Error(`Payment is not completed yet (status: ${txData.status || "unknown"})`);
  }

  let meta = txData.metadata || {};
  if (typeof meta === "string") {
    try {
      meta = JSON.parse(meta);
    } catch {
      meta = {};
    }
  }

  const purpose = meta.purpose;
  const paidMajor = Number(txData.amount || 0) / 100;
  const paidCurrency = String(txData.currency || "NGN").toUpperCase();
  const originalAmount = Number(meta.originalAmount || paidMajor);
  const originalCurrency = String(meta.originalCurrency || paidCurrency).toUpperCase();

  if (purpose === "wallet_topup") {
    const captainId = meta.captainId;
    if (!captainId) {
      throw new Error("Missing driver account metadata on wallet top-up transaction");
    }
    const conversionNote =
      originalCurrency !== paidCurrency
        ? ` (paid ${paidCurrency} ${paidMajor.toLocaleString()} @ live FX)`
        : "";
    const creditResult = await walletService.creditVerifiedTopUp({
      captainId,
      amount: originalAmount,
      currencyCode: originalCurrency,
      gatewayRef: reference,
      note: `Paystack Wallet Top-Up${conversionNote}`,
    });
    const summary = await walletService.getCaptainWalletSummary(captainId);
    return {
      purpose: "wallet_topup",
      reference,
      ...creditResult,
      wallet: summary,
    };
  }

  if (purpose === "ride_payment") {
    const rideId = meta.rideId;
    if (!rideId) {
      throw new Error("Missing ride metadata on ride payment transaction");
    }
    const existingRide = await rideModel.findOne({ _id: rideId });
    if (!existingRide) {
      throw new Error("Ride not found for verified payment");
    }

    const alreadyPaid =
      existingRide.paymentStatus === "paid_online" &&
      String(existingRide.paymentID) === reference;

    if (!alreadyPaid) {
      await rideModel.findOneAndUpdate(
        { _id: rideId },
        {
          paymentMethod: "Card",
          paymentStatus: "paid_online",
          paymentID: reference,
        }
      );
    }

    const populatedRide = await rideModel
      .findOne({ _id: rideId })
      .populate("user")
      .populate("captain")
      .select("+otp");

    // If the ride was already marked completed before webhook arrived, ensure wallet is settled
    if (populatedRide?.status === "completed" && populatedRide?.captain?._id) {
      await walletService.settleRideWallet({
        ride: populatedRide,
        captain: populatedRide.captain,
      });
    }

    // Notify both Rider and Driver live over Socket.IO
    const payload = {
      rideId: String(rideId),
      paymentStatus: "paid_online",
      paymentMethod: "Card",
      paymentID: reference,
      ride: populatedRide,
    };
    if (populatedRide?.user?._id) {
      sendMessageToAccount("user", populatedRide.user._id, populatedRide.user.socketId, {
        event: "ride-payment-updated",
        data: payload,
      });
    }
    if (populatedRide?.captain?._id) {
      sendMessageToAccount("captain", populatedRide.captain._id, populatedRide.captain.socketId, {
        event: "ride-payment-updated",
        data: payload,
      });
    }

    return {
      purpose: "ride_payment",
      reference,
      alreadyPaid,
      ride: populatedRide,
    };
  }

  return {
    purpose: purpose || "unknown",
    reference,
    amount: paidMajor,
    currency: paidCurrency,
  };
}

async function verifyAndApplyPaystackReference(reference) {
  const cleanRef = String(reference || "").trim();
  if (!cleanRef) {
    throw new Error("Payment reference is required");
  }

  if (inFlightVerifications.has(cleanRef)) {
    return inFlightVerifications.get(cleanRef);
  }

  const task = (async () => {
    const res = await axios.get(
      `${PAYSTACK_BASE_URL}/transaction/verify/${encodeURIComponent(cleanRef)}`,
      {
        headers: paystackHeaders(),
        timeout: 15000,
      }
    );
    if (!res.data?.status || !res.data?.data) {
      throw new Error(res.data?.message || "Could not verify transaction with Paystack");
    }
    return processVerifiedTransaction(res.data.data);
  })().finally(() => {
    inFlightVerifications.delete(cleanRef);
  });

  inFlightVerifications.set(cleanRef, task);
  return task;
}

function verifyWebhookSignature(rawBodyBuffer, signatureHeader) {
  const { secretKey, configured } = getPaystackKeys();
  if (!configured || !rawBodyBuffer || !signatureHeader) return false;
  const expected = crypto
    .createHmac("sha512", secretKey)
    .update(rawBodyBuffer)
    .digest("hex");
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, "utf8"),
      Buffer.from(String(signatureHeader), "utf8")
    );
  } catch {
    return false;
  }
}

async function handlePaystackWebhookEvent(eventPayload) {
  const event = String(eventPayload?.event || "");
  const data = eventPayload?.data || {};

  if (event === "charge.success" && data.reference) {
    return verifyAndApplyPaystackReference(data.reference);
  }

  if (
    (event === "transfer.success" ||
      event === "transfer.failed" ||
      event === "transfer.reversed") &&
    (data.reference || data.transfer_code)
  ) {
    const allPayouts = await payoutRequestModel.find({});
    const match = (allPayouts || []).find(
      (p) =>
        (data.reference && String(p.gatewayRef) === String(data.reference)) ||
        (data.transfer_code && String(p.gatewayRef) === String(data.transfer_code))
    );
    if (match && match.status !== "completed" && match.status !== "rejected") {
      if (event === "transfer.success") {
        await walletService.resolvePayoutRequest({
          payoutId: match._id,
          action: "complete",
          gatewayRef: data.reference || data.transfer_code,
          note: "Paystack transfer completed",
        });
      } else {
        await walletService.resolvePayoutRequest({
          payoutId: match._id,
          action: "reject",
          gatewayRef: data.reference || data.transfer_code,
          note: `Paystack ${event} — refunded to driver wallet`,
        });
      }
    }
  }

  return { handled: true, event };
}

async function listPaystackBanks() {
  const now = Date.now();
  if (cachedNgBanks.list.length > 0 && now - cachedNgBanks.fetchedAt < 6 * 60 * 60 * 1000) {
    return cachedNgBanks.list;
  }
  const res = await axios.get(`${PAYSTACK_BASE_URL}/bank?country=nigeria&perPage=100`, {
    headers: paystackHeaders(),
    timeout: 12000,
  });
  const banks = Array.isArray(res.data?.data)
    ? res.data.data.map((b) => ({ name: b.name, code: b.code }))
    : [];
  if (banks.length > 0) {
    cachedNgBanks = { fetchedAt: now, list: banks };
  }
  return banks;
}

async function resolvePaystackBankAccount({ accountNumber, bankCode }) {
  const res = await axios.get(
    `${PAYSTACK_BASE_URL}/bank/resolve?account_number=${encodeURIComponent(
      accountNumber
    )}&bank_code=${encodeURIComponent(bankCode)}`,
    {
      headers: paystackHeaders(),
      timeout: 12000,
    }
  );
  if (!res.data?.status || !res.data?.data) {
    throw new Error(res.data?.message || "Could not verify bank account");
  }
  return {
    accountName: res.data.data.account_name,
    accountNumber: res.data.data.account_number,
  };
}

async function initiatePaystackTransfer(payout) {
  if (!payout) throw new Error("Payout request is required");
  if (String(payout.currency || "").toUpperCase() !== "NGN") {
    throw new Error(
      "Automated Paystack bank transfers only apply to NGN bank accounts. Settle international payouts manually and click 'Mark Paid'."
    );
  }
  const bankCode = payout.bankDetails?.bankCode;
  const accountNumber = payout.bankDetails?.accountNumber;
  const accountName = payout.bankDetails?.accountName;
  if (!bankCode || !accountNumber) {
    throw new Error(
      "Bank code and account number are required for automated Paystack transfer. Use 'Mark Paid' after manual transfer."
    );
  }

  const recipientRes = await axios.post(
    `${PAYSTACK_BASE_URL}/transferrecipient`,
    {
      type: "nuban",
      name: accountName || "ieRide Driver",
      account_number: accountNumber,
      bank_code: bankCode,
      currency: "NGN",
    },
    { headers: paystackHeaders(), timeout: 15000 }
  );
  const recipientCode = recipientRes.data?.data?.recipient_code;
  if (!recipientCode) {
    throw new Error("Could not create Paystack transfer recipient");
  }

  const reference = makeReference("ieride_payout");
  const transferRes = await axios.post(
    `${PAYSTACK_BASE_URL}/transfer`,
    {
      source: "balance",
      amount: Math.round(Number(payout.amount) * 100),
      recipient: recipientCode,
      reference,
      reason: `ieRide Driver Payout (${payout._id})`,
    },
    { headers: paystackHeaders(), timeout: 15000 }
  );

  const transferData = transferRes.data?.data || {};
  const transferStatus = String(transferData.status || "");

  if (transferStatus === "success") {
    return walletService.resolvePayoutRequest({
      payoutId: payout._id,
      action: "complete",
      gatewayRef: reference,
      note: "Paid via Paystack Transfer",
    });
  }

  // Pending / OTP required -> keep processing reference attached so webhook or Mark Paid completes it
  return payoutRequestModel.findOneAndUpdate(
    { _id: payout._id },
    {
      status: "processing",
      gatewayRef: reference,
      note: `Paystack transfer initiated (${transferStatus || "processing"})`,
    },
    { new: true }
  );
}

module.exports = {
  getPaystackKeys,
  initializePaystackCheckout,
  verifyAndApplyPaystackReference,
  verifyWebhookSignature,
  handlePaystackWebhookEvent,
  listPaystackBanks,
  resolvePaystackBankAccount,
  initiatePaystackTransfer,
};
