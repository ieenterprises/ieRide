const captainModel = require("../models/captain.model");
const rideModel = require("../models/ride.model");
const walletTransactionModel = require("../models/wallet-transaction.model");
const payoutRequestModel = require("../models/payout-request.model");
const { getLiveUnitsPerUsd } = require("../lib/currency");

const COMMISSION_RATE = Number(process.env.PLATFORM_COMMISSION_RATE ?? 0.2);

function getDefaultDebtLimit(currencyCode = "NGN") {
  if (process.env.DRIVER_DEBT_LIMIT != null && process.env.DRIVER_DEBT_LIMIT !== "") {
    return Number(process.env.DRIVER_DEBT_LIMIT);
  }
  const code = String(currencyCode || "NGN").toUpperCase();
  if (code === "NGN") return -5000;
  return -15;
}

function getDebtStatus(captain, fallbackCurrency = "NGN") {
  const currency = String(captain?.walletCurrency || fallbackCurrency || "NGN").toUpperCase();
  const balance = Number(captain?.walletBalance ?? 0);
  const debtLimit =
    captain?.debtLimit != null ? Number(captain.debtLimit) : getDefaultDebtLimit(currency);
  return {
    blocked: balance <= debtLimit,
    balance,
    debtLimit,
    currency,
  };
}

function calculateFareBreakdown(fare, currencyCode = "NGN") {
  const totalFare = Math.max(0, Math.round(Number(fare || 0)));
  const code = String(currencyCode || "NGN").toUpperCase();
  const rawBookingFee = code === "NGN" ? 100 : 1;
  const bookingFee = totalFare > rawBookingFee * 3 ? rawBookingFee : 0;
  const baseFare = Math.max(0, totalFare - bookingFee);
  const commission = Math.round(baseFare * COMMISSION_RATE);
  const platformFee = bookingFee + commission;
  const driverNet = Math.max(0, totalFare - platformFee);

  return {
    totalFare,
    baseFare,
    bookingFee,
    commission,
    platformFee,
    driverNet,
    commissionRate: COMMISSION_RATE,
  };
}

async function settleRideWallet({ ride, captain, forceCashSettlement = false }) {
  if (!ride?._id || !captain?._id) return null;

  // Reload latest ride record so verified online Paystack payments are always reflected
  const freshRide = (await rideModel.findOne({ _id: ride._id })) || ride;

  // Idempotent guard: prevent duplicate ledger entries for the same ride
  const existingForRide = await walletTransactionModel.find({ ride: freshRide._id });
  const existingTx = (existingForRide || []).find(
    (tx) => tx.type === "commission_debit" || tx.type === "ride_payout"
  );
  if (existingTx) {
    return {
      alreadySettled: true,
      transaction: existingTx,
      walletBalance: existingTx.balanceAfter,
    };
  }

  const paymentMethod = forceCashSettlement
    ? "Cash"
    : String(freshRide.paymentMethod || "Cash");
  const isVerifiedOnlinePayment =
    !forceCashSettlement &&
    (freshRide.paymentStatus === "paid_online" || freshRide.paymentStatus === "paid") &&
    Boolean(freshRide.paymentID);

  if (!forceCashSettlement && paymentMethod.toLowerCase() === "card" && !isVerifiedOnlinePayment) {
    const err = new Error(
      "Rider has not completed the online Paystack card payment yet. Ask the rider to tap 'Pay Online Now', or choose 'Collected Cash Instead' if paid directly."
    );
    err.code = "ONLINE_PAYMENT_REQUIRED";
    throw err;
  }

  const currencyCode = String(
    freshRide?.currency?.code || captain?.walletCurrency || "NGN"
  ).toUpperCase();
  const breakdown = calculateFareBreakdown(freshRide.fare, currencyCode);
  const captainDoc = await captainModel.findOne({ _id: captain._id });
  const currentBalance = Number(captainDoc?.walletBalance ?? 0);

  // Automatic 80%/20% split & debt-offsetting:
  // - Verified online Paystack payment: company holds 100% of fare, keeps platformFee, and credits +driverNet to Driver Wallet (automatically offsetting any negative cash debt!)
  // - Cash / Direct Transfer: driver collected 100% of fare directly, so platform deducts -platformFee from Driver Wallet
  const delta = isVerifiedOnlinePayment ? breakdown.driverNet : -breakdown.platformFee;
  const nextBalance = Math.round((currentBalance + delta) * 100) / 100;
  const txType = isVerifiedOnlinePayment ? "ride_payout" : "commission_debit";
  const paymentStatus = isVerifiedOnlinePayment ? "paid_online" : "settled_cash";

  await captainModel.findOneAndUpdate(
    { _id: captain._id },
    {
      walletBalance: nextBalance,
      walletCurrency: captainDoc?.walletCurrency || currencyCode,
    }
  );

  await rideModel.findOneAndUpdate(
    { _id: freshRide._id },
    {
      ...(forceCashSettlement ? { paymentMethod: "Cash" } : {}),
      baseFare: breakdown.baseFare,
      bookingFee: breakdown.bookingFee,
      platformFee: breakdown.platformFee,
      driverNet: breakdown.driverNet,
      paymentStatus,
    }
  );

  const hadNegativeDebt = currentBalance < 0 && isVerifiedOnlinePayment;
  const transaction = await walletTransactionModel.create({
    captain: captain._id,
    ride: freshRide._id,
    type: txType,
    amount: delta,
    currency: currencyCode,
    balanceAfter: nextBalance,
    gatewayRef: isVerifiedOnlinePayment ? freshRide.paymentID || "" : "",
    description: isVerifiedOnlinePayment
      ? hadNegativeDebt
        ? `Paystack trip payout (+${breakdown.driverNet}, auto-offset prior debt)`
        : `Paystack trip net payout (after ${Math.round(COMMISSION_RATE * 100)}% fee)`
      : `Platform fee & ${Math.round(COMMISSION_RATE * 100)}% commission (${paymentMethod} trip)`,
    status: "completed",
  });

  return {
    alreadySettled: false,
    transaction,
    breakdown,
    walletBalance: nextBalance,
    debtStatus: getDebtStatus(
      { ...captainDoc, walletBalance: nextBalance, walletCurrency: currencyCode },
      currencyCode
    ),
  };
}

async function creditVerifiedTopUp({
  captainId,
  amount,
  currencyCode,
  gatewayRef,
  note = "Paystack Wallet Top-Up",
}) {
  const numericAmount = Math.round(Number(amount) * 100) / 100;
  if (!captainId || Number.isNaN(numericAmount) || numericAmount <= 0) {
    throw new Error("A positive top-up amount is required");
  }

  if (gatewayRef) {
    const existingList = await walletTransactionModel.find({ captain: captainId });
    const existing = (existingList || []).find(
      (tx) => tx.type === "topup" && tx.gatewayRef && String(tx.gatewayRef) === String(gatewayRef)
    );
    if (existing) {
      const captainDoc = await captainModel.findOne({ _id: captainId });
      const currency = String(captainDoc?.walletCurrency || currencyCode || "NGN").toUpperCase();
      return {
        alreadyCredited: true,
        walletBalance: Number(captainDoc?.walletBalance ?? existing.balanceAfter),
        walletCurrency: currency,
        transaction: existing,
        debtStatus: getDebtStatus(captainDoc, currency),
      };
    }
  }

  const captainDoc = await captainModel.findOne({ _id: captainId });
  if (!captainDoc) {
    throw new Error("Driver not found");
  }

  const currency = String(captainDoc.walletCurrency || currencyCode || "NGN").toUpperCase();
  const currentBalance = Number(captainDoc.walletBalance ?? 0);
  const nextBalance = Math.round((currentBalance + numericAmount) * 100) / 100;

  await captainModel.findOneAndUpdate(
    { _id: captainId },
    {
      walletBalance: nextBalance,
      walletCurrency: currency,
    }
  );

  const transaction = await walletTransactionModel.create({
    captain: captainId,
    type: "topup",
    amount: numericAmount,
    currency,
    balanceAfter: nextBalance,
    gatewayRef: gatewayRef || "",
    description: note,
    status: "completed",
  });

  return {
    alreadyCredited: false,
    walletBalance: nextBalance,
    walletCurrency: currency,
    transaction,
    debtStatus: getDebtStatus(
      { ...captainDoc, walletBalance: nextBalance, walletCurrency: currency },
      currency
    ),
  };
}

async function topUpCaptainWallet({ captainId, amount, gatewayRef = "", note = "Wallet top-up" }) {
  return creditVerifiedTopUp({
    captainId,
    amount,
    gatewayRef,
    note,
  });
}

async function saveCaptainBankDetails(captainId, bankDetails) {
  if (!captainId) throw new Error("Driver ID is required");
  const cleaned = {
    bankName: String(bankDetails?.bankName || "").trim(),
    bankCode: String(bankDetails?.bankCode || "").trim(),
    accountNumber: String(bankDetails?.accountNumber || "").trim(),
    accountName: String(bankDetails?.accountName || "").trim(),
    swiftCode: String(bankDetails?.swiftCode || "").trim(),
    country: String(bankDetails?.country || "").trim().toUpperCase(),
  };
  if (!cleaned.bankName || !cleaned.accountNumber || !cleaned.accountName) {
    throw new Error("Bank name, account number, and account holder name are required");
  }
  await captainModel.findOneAndUpdate({ _id: captainId }, { bankDetails: cleaned });
  return cleaned;
}

async function requestCaptainPayout({ captainId, amount, bankDetails, note = "" }) {
  const numericAmount = Math.round(Number(amount) * 100) / 100;
  if (!captainId || Number.isNaN(numericAmount) || numericAmount <= 0) {
    throw new Error("Enter a valid positive withdrawal amount");
  }

  const captainDoc = await captainModel.findOne({ _id: captainId });
  if (!captainDoc) {
    throw new Error("Driver not found");
  }

  const currency = String(captainDoc.walletCurrency || captainDoc.currency || "NGN").toUpperCase();
  const currentBalance = Number(captainDoc.walletBalance ?? 0);
  if (currentBalance <= 0 || numericAmount > currentBalance) {
    throw new Error(
      `Insufficient available wallet balance (${currency} ${currentBalance.toLocaleString()})`
    );
  }

  const resolvedBank = bankDetails?.accountNumber
    ? await saveCaptainBankDetails(captainId, {
        ...bankDetails,
        country: bankDetails.country || captainDoc.country || "",
      })
    : captainDoc.bankDetails;

  if (!resolvedBank?.bankName || !resolvedBank?.accountNumber || !resolvedBank?.accountName) {
    throw new Error("Please enter your bank account details before requesting a payout");
  }

  const nextBalance = Math.round((currentBalance - numericAmount) * 100) / 100;
  await captainModel.findOneAndUpdate(
    { _id: captainId },
    { walletBalance: nextBalance, walletCurrency: currency }
  );

  const tx = await walletTransactionModel.create({
    captain: captainId,
    type: "payout_request",
    amount: -numericAmount,
    currency,
    balanceAfter: nextBalance,
    description: `Bank payout request · ${resolvedBank.bankName} (${resolvedBank.accountNumber})`,
    status: "pending",
  });

  const payout = await payoutRequestModel.create({
    captain: captainId,
    amount: numericAmount,
    currency,
    bankDetails: resolvedBank,
    status: "pending",
    walletTxId: String(tx._id),
    note: String(note || "").trim(),
  });

  return {
    payout,
    transaction: tx,
    walletBalance: nextBalance,
  };
}

async function resolvePayoutRequest({ payoutId, action, gatewayRef = "", note = "" }) {
  const payout = await payoutRequestModel.findOne({ _id: payoutId });
  if (!payout) throw new Error("Payout request not found");
  if (payout.status === "completed" || payout.status === "rejected") {
    throw new Error(`Payout request is already ${payout.status}`);
  }

  if (action === "complete" || action === "approve") {
    const updatedPayout = await payoutRequestModel.findOneAndUpdate(
      { _id: payoutId },
      {
        status: "completed",
        gatewayRef: gatewayRef || payout.gatewayRef || "",
        note: note || payout.note || "Paid",
      },
      { new: true }
    );
    if (payout.walletTxId) {
      await walletTransactionModel.findOneAndUpdate(
        { _id: payout.walletTxId },
        {
          status: "completed",
          gatewayRef: gatewayRef || payout.gatewayRef || "",
          description: `Bank payout paid · ${payout.bankDetails?.bankName || "Bank"} (${
            payout.bankDetails?.accountNumber || ""
          })`,
        }
      );
    }
    return updatedPayout;
  }

  if (action === "reject") {
    const captainDoc = await captainModel.findOne({ _id: payout.captain });
    const refundAmount = Number(payout.amount || 0);
    if (captainDoc && refundAmount > 0) {
      const nextBalance =
        Math.round((Number(captainDoc.walletBalance ?? 0) + refundAmount) * 100) / 100;
      await captainModel.findOneAndUpdate(
        { _id: captainDoc._id },
        { walletBalance: nextBalance }
      );
      await walletTransactionModel.create({
        captain: captainDoc._id,
        type: "payout_refund",
        amount: refundAmount,
        currency: payout.currency || captainDoc.walletCurrency || "NGN",
        balanceAfter: nextBalance,
        description: `Payout refunded${note ? `: ${note}` : ""}`,
        status: "completed",
      });
    }
    if (payout.walletTxId) {
      await walletTransactionModel.findOneAndUpdate(
        { _id: payout.walletTxId },
        { status: "failed" }
      );
    }
    const updatedPayout = await payoutRequestModel.findOneAndUpdate(
      { _id: payoutId },
      { status: "rejected", note: note || "Rejected & refunded to wallet" },
      { new: true }
    );
    return updatedPayout;
  }

  throw new Error("Unsupported payout action");
}

async function getCaptainWalletSummary(captainId) {
  const captainDoc = await captainModel.findOne({ _id: captainId });
  if (!captainDoc) {
    throw new Error("Driver not found");
  }

  const status = getDebtStatus(captainDoc);
  const [transactions, payouts] = await Promise.all([
    walletTransactionModel.find({ captain: captainId }),
    payoutRequestModel.find({ captain: captainId }),
  ]);
  const sortedTx = [...(transactions || [])].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );
  const sortedPayouts = [...(payouts || [])].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );

  return {
    walletBalance: status.balance,
    walletCurrency: status.currency,
    debtLimit: status.debtLimit,
    isBlocked: status.blocked,
    commissionRate: COMMISSION_RATE,
    bankDetails: captainDoc.bankDetails || null,
    country: captainDoc.country || "NG",
    liveUnitsPerUsd: Number(getLiveUnitsPerUsd(status.currency).toFixed(4)),
    ngnPerUsd: Number(getLiveUnitsPerUsd("NGN").toFixed(2)),
    transactions: sortedTx.slice(0, 30),
    payoutRequests: sortedPayouts.slice(0, 20),
  };
}

module.exports = {
  COMMISSION_RATE,
  getDefaultDebtLimit,
  getDebtStatus,
  calculateFareBreakdown,
  settleRideWallet,
  creditVerifiedTopUp,
  topUpCaptainWallet,
  saveCaptainBankDetails,
  requestCaptainPayout,
  resolvePayoutRequest,
  getCaptainWalletSummary,
};
