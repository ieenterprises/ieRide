const captainModel = require("../models/captain.model");
const rideModel = require("../models/ride.model");
const walletTransactionModel = require("../models/wallet-transaction.model");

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

async function settleRideWallet({ ride, captain }) {
  if (!ride?._id || !captain?._id) return null;

  // Idempotent guard: prevent duplicate ledger entries for the same ride
  const existingForRide = await walletTransactionModel.find({ ride: ride._id });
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

  const currencyCode = String(
    ride?.currency?.code || captain?.walletCurrency || "NGN"
  ).toUpperCase();
  const breakdown = calculateFareBreakdown(ride.fare, currencyCode);
  const captainDoc = await captainModel.findOne({ _id: captain._id });
  const currentBalance = Number(captainDoc?.walletBalance ?? 0);
  const paymentMethod = String(ride.paymentMethod || "Cash");
  const isCardPayment = paymentMethod.toLowerCase() === "card";

  const delta = isCardPayment ? breakdown.driverNet : -breakdown.platformFee;
  const nextBalance = Math.round((currentBalance + delta) * 100) / 100;
  const txType = isCardPayment ? "ride_payout" : "commission_debit";
  const paymentStatus = isCardPayment ? "paid" : "settled_cash";

  await captainModel.findOneAndUpdate(
    { _id: captain._id },
    {
      walletBalance: nextBalance,
      walletCurrency: captainDoc?.walletCurrency || currencyCode,
    }
  );

  await rideModel.findOneAndUpdate(
    { _id: ride._id },
    {
      baseFare: breakdown.baseFare,
      bookingFee: breakdown.bookingFee,
      platformFee: breakdown.platformFee,
      driverNet: breakdown.driverNet,
      paymentStatus,
    }
  );

  const transaction = await walletTransactionModel.create({
    captain: captain._id,
    ride: ride._id,
    type: txType,
    amount: delta,
    currency: currencyCode,
    balanceAfter: nextBalance,
    description: isCardPayment
      ? `Card trip net payout (after ${Math.round(COMMISSION_RATE * 100)}% fee)`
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

async function topUpCaptainWallet({ captainId, amount, note = "Wallet top-up (Phase 1)" }) {
  const numericAmount = Math.round(Number(amount) * 100) / 100;
  if (!captainId || Number.isNaN(numericAmount) || numericAmount <= 0) {
    throw new Error("A positive top-up amount is required");
  }

  const captainDoc = await captainModel.findOne({ _id: captainId });
  if (!captainDoc) {
    throw new Error("Driver not found");
  }

  const currency = String(captainDoc.walletCurrency || "NGN").toUpperCase();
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
    description: note,
    status: "completed",
  });

  return {
    walletBalance: nextBalance,
    walletCurrency: currency,
    transaction,
    debtStatus: getDebtStatus(
      { ...captainDoc, walletBalance: nextBalance, walletCurrency: currency },
      currency
    ),
  };
}

async function getCaptainWalletSummary(captainId) {
  const captainDoc = await captainModel.findOne({ _id: captainId });
  if (!captainDoc) {
    throw new Error("Driver not found");
  }

  const status = getDebtStatus(captainDoc);
  const transactions = await walletTransactionModel.find({ captain: captainId });
  const sorted = [...(transactions || [])].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );

  return {
    walletBalance: status.balance,
    walletCurrency: status.currency,
    debtLimit: status.debtLimit,
    isBlocked: status.blocked,
    commissionRate: COMMISSION_RATE,
    transactions: sorted.slice(0, 30),
  };
}

module.exports = {
  COMMISSION_RATE,
  getDefaultDebtLimit,
  getDebtStatus,
  calculateFareBreakdown,
  settleRideWallet,
  topUpCaptainWallet,
  getCaptainWalletSummary,
};
