const jwt = require("jsonwebtoken");
const userModel = require("../models/user.model");
const captainModel = require("../models/captain.model");
const rideModel = require("../models/ride.model");
const walletTransactionModel = require("../models/wallet-transaction.model");
const blacklistTokenModel = require("../models/blacklistToken.model");
const walletService = require("../services/wallet.service");
const { isAdminAccount } = require("../lib/admin");

async function authAdmin(req, res, next) {
  const token = req.cookies?.token || req.headers?.token;
  if (!token) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  const blacklisted = await blacklistTokenModel.findOne({ token });
  if (blacklisted) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    let account = null;
    if (decoded.userType === "captain") {
      account = await captainModel.findById(decoded.id);
    } else {
      account = await userModel.findById(decoded.id);
      if (!account) {
        account = await captainModel.findById(decoded.id);
      }
    }
    if (!account || !isAdminAccount(account)) {
      return res.status(403).json({ message: "Admin access required" });
    }
    req.admin = account;
    return next();
  } catch {
    return res.status(401).json({ message: "Unauthorized" });
  }
}

async function getAdminOverview(req, res) {
  try {
    const [users, captains, rides, walletTx] = await Promise.all([
      userModel.find({}),
      captainModel.find({}),
      rideModel.find({}),
      walletTransactionModel.find({}),
    ]);

    const completedRides = rides.filter((r) => r.status === "completed");
    let totalGrossRevenue = 0;
    let totalPlatformRevenue = 0;
    let totalDriverNet = 0;

    for (const r of completedRides) {
      const fare = Number(r.fare || 0);
      totalGrossRevenue += fare;
      if (r.platformFee != null && r.driverNet != null) {
        totalPlatformRevenue += Number(r.platformFee);
        totalDriverNet += Number(r.driverNet);
      } else {
        const bd = walletService.calculateFareBreakdown(fare, r.currency?.code || "NGN");
        totalPlatformRevenue += bd.platformFee;
        totalDriverNet += bd.driverNet;
      }
    }

    const totalTopUps = walletTx
      .filter((t) => t.type === "topup")
      .reduce((acc, t) => acc + Number(t.amount || 0), 0);

    const totalWalletBalances = captains.reduce(
      (acc, c) => acc + Number(c.walletBalance || 0),
      0
    );

    const userRecords = users.map((u) => {
      const uRides = rides
        .filter((r) => String(r.user) === String(u._id))
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      const uCompleted = uRides.filter((r) => r.status === "completed");
      const totalSpent = uCompleted.reduce((acc, r) => acc + Number(r.fare || 0), 0);
      return {
        _id: u._id,
        fullname: u.fullname,
        email: u.email,
        phone: u.phone,
        emailVerified: Boolean(u.emailVerified),
        profileImage: u.profileImage || "",
        idType: u.idType || "",
        idNumber: u.idNumber || "",
        idDocument: u.idDocument || null,
        kycStatus: u.kycStatus || "unverified",
        suspended: Boolean(u.suspended),
        suspensionInfo: u.suspensionInfo || null,
        tripsCount: uRides.length,
        completedTrips: uCompleted.length,
        totalSpent,
        recentTrips: uRides.slice(0, 10),
        createdAt: u.createdAt,
      };
    });

    const captainRecords = captains.map((c) => {
      const cRides = rides
        .filter((r) => String(r.captain) === String(c._id))
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      const cCompleted = cRides.filter((r) => r.status === "completed");
      let totalEarned = 0;
      let commissionPaid = 0;
      for (const r of cCompleted) {
        if (r.driverNet != null && r.platformFee != null) {
          totalEarned += Number(r.driverNet);
          commissionPaid += Number(r.platformFee);
        } else {
          const bd = walletService.calculateFareBreakdown(r.fare || 0, r.currency?.code || "NGN");
          totalEarned += bd.driverNet;
          commissionPaid += bd.platformFee;
        }
      }
      return {
        _id: c._id,
        fullname: c.fullname,
        email: c.email,
        phone: c.phone,
        status: c.status,
        vehicle: c.vehicle,
        emailVerified: Boolean(c.emailVerified),
        profileImage: c.profileImage || "",
        idType: c.idType || "",
        idNumber: c.idNumber || "",
        idDocument: c.idDocument || null,
        vehicleDocuments: Array.isArray(c.vehicleDocuments) ? c.vehicleDocuments : [],
        kycStatus: c.kycStatus || "unverified",
        suspended: Boolean(c.suspended),
        suspensionInfo: c.suspensionInfo || null,
        ratingAvg: Number(c.ratingAvg ?? 5),
        ratingCount: Number(c.ratingCount ?? 0),
        walletBalance: Number(c.walletBalance ?? 0),
        walletCurrency: c.walletCurrency || "NGN",
        tripsCount: cRides.length,
        completedTrips: cCompleted.length,
        totalEarned,
        commissionPaid,
        recentTrips: cRides.slice(0, 10),
        createdAt: c.createdAt,
      };
    });

    return res.status(200).json({
      revenue: {
        totalGrossRevenue,
        totalPlatformRevenue,
        totalDriverNet,
        totalTopUps,
        totalWalletBalances,
        commissionRate: walletService.COMMISSION_RATE,
      },
      rideCounts: {
        total: rides.length,
        completed: completedRides.length,
        ongoing: rides.filter((r) => r.status === "ongoing").length,
        cancelled: rides.filter((r) => r.status === "cancelled").length,
        pending: rides.filter((r) => r.status === "pending").length,
      },
      users: userRecords,
      drivers: captainRecords,
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
}

async function verifyKyc(req, res) {
  const { accountType, accountId, status } = req.body;
  if (!["user", "captain"].includes(accountType) || !accountId || !["verified", "rejected", "pending"].includes(status)) {
    return res.status(400).json({ message: "Valid accountType, accountId, and status are required" });
  }
  try {
    const model = accountType === "captain" ? captainModel : userModel;
    const updated = await model.findOneAndUpdate(
      { _id: accountId },
      { kycStatus: status },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ message: "Account not found" });
    }
    return res.status(200).json({ message: `KYC marked as ${status}`, kycStatus: status });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
}

async function suspendAccount(req, res) {
  const { accountType, accountId, suspended, message, contactEmail, contactPhone } = req.body;
  if (!["user", "captain"].includes(accountType) || !accountId) {
    return res.status(400).json({ message: "Valid accountType and accountId are required" });
  }
  const shouldSuspend = Boolean(suspended);
  if (shouldSuspend && (!message?.trim() || !contactEmail?.trim() || !contactPhone?.trim())) {
    return res.status(400).json({
      message: "Suspension message, contact email, and contact phone number are required",
    });
  }
  try {
    const model = accountType === "captain" ? captainModel : userModel;
    const target = await model.findOne({ _id: accountId });
    if (!target) {
      return res.status(404).json({ message: "Account not found" });
    }
    if (shouldSuspend && isAdminAccount(target)) {
      return res.status(400).json({ message: "Admin account cannot be suspended" });
    }
    const suspensionInfo = shouldSuspend
      ? {
          message: message.trim(),
          contactEmail: contactEmail.trim(),
          contactPhone: contactPhone.trim(),
          suspendedAt: new Date().toISOString(),
        }
      : null;

    await model.findOneAndUpdate(
      { _id: accountId },
      { suspended: shouldSuspend, suspensionInfo }
    );

    return res.status(200).json({
      message: shouldSuspend ? "Account suspended" : "Account unsuspended",
      suspended: shouldSuspend,
      suspensionInfo,
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
}

async function deleteAccount(req, res) {
  const accountType = req.body?.accountType || req.query?.accountType;
  const accountId = req.body?.accountId || req.query?.accountId;
  if (!["user", "captain"].includes(accountType) || !accountId) {
    return res.status(400).json({ message: "Valid accountType and accountId are required" });
  }
  try {
    const model = accountType === "captain" ? captainModel : userModel;
    const target = await model.findOne({ _id: accountId });
    if (!target) {
      return res.status(404).json({ message: "Account not found" });
    }
    if (isAdminAccount(target)) {
      return res.status(400).json({ message: "Admin account cannot be deleted" });
    }

    if (accountType === "captain") {
      await rideModel.deleteMany({ captain: accountId });
      await walletTransactionModel.deleteMany({ captain: accountId });
    } else {
      await rideModel.deleteMany({ user: accountId });
    }
    await model.deleteMany({ _id: accountId });

    return res.status(200).json({ message: "Account and all associated records deleted" });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
}

module.exports = {
  authAdmin,
  getAdminOverview,
  verifyKyc,
  suspendAccount,
  deleteAccount,
};
