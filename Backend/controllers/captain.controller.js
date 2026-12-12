const asyncHandler = require("express-async-handler");
const captainModel = require("../models/captain.model");
const captainService = require("../services/captain.service");
const { validationResult } = require("express-validator");
const blacklistTokenModel = require("../models/blacklistToken.model");
const walletService = require("../services/wallet.service");
const { isAdminAccount, saveBase64Upload, deleteUploadedUrl } = require("../lib/admin");
const { getCurrencyForCountry } = require("../lib/currency");
const jwt = require("jsonwebtoken");

module.exports.registerCaptain = asyncHandler(async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { fullname, email, password, phone, vehicle, country } = req.body;

  const alreadyExists = await captainModel.findOne({ email });

  if (alreadyExists) {
    return res.status(400).json({ message: "Driver already exists" });
  }

  const captain = await captainService.createCaptain(
    fullname.firstname,
    fullname.lastname,
    email,
    password,
    phone,
    vehicle.color,
    vehicle.number,
    vehicle.capacity,
    vehicle.type,
    country
  );

  const token = captain.generateAuthToken();
  res
    .status(201)
    .json({ message: "Driver registered successfully", token, captain });
});

module.exports.verifyEmail = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { token } = req.body;
    if (!token) {
      return res.status(400).json({ message: "Invalid verification link", error: "Token is required" });
    }
  
    let decodedTokenData = jwt.verify(token, process.env.JWT_SECRET);
    if (!decodedTokenData || decodedTokenData.purpose !== "email-verification") {
      return res.status(400).json({ message: "You're trying to use an invalid or expired verification link", error: "Invalid token" });
    }
  
    let captain = await captainModel.findOne({ _id: decodedTokenData.id });
  
    if (!captain) {
      return res.status(404).json({ message: "User not found. Please ask for another verification link." });
    }
  
    if (captain.emailVerified) {
      return res.status(400).json({ message: "Email already verified" });
    }
  
    captain.emailVerified = true;
    await captain.save();
  
    res.status(200).json({
      message: "Email verified successfully",
    });
});

module.exports.loginCaptain = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { email, password } = req.body;

  const captain = await captainModel.findOne({ email }).select("+password");
  if (!captain) {
    return res.status(404).json({ message: "Invalid email or password" });
  }

  const isMatch = await captain.comparePassword(password);

  if (!isMatch) {
    return res.status(404).json({ message: "Invalid email or password" });
  }

  const token = captain.generateAuthToken();
  res.cookie("token", token);
  const captainObj = typeof captain.toObject === "function" ? captain.toObject() : { ...captain };
  delete captainObj.password;
  captainObj.isAdmin = isAdminAccount(captainObj);
  res.json({ message: "Logged in successfully", token, captain: captainObj });
});

module.exports.captainProfile = asyncHandler(async (req, res) => {
  const captainObj =
    typeof req.captain.toObject === "function" ? req.captain.toObject() : { ...req.captain };
  captainObj.isAdmin = isAdminAccount(captainObj);
  res.status(200).json({ captain: captainObj });
});

module.exports.updateCaptainProfile = asyncHandler(async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { captainData } = req.body;
  const updateFields = { ...(captainData || {}) };

  const nextCountry = String(captainData?.country || "").trim().toUpperCase();
  const prevCountry = String(req.captain.country || "").trim().toUpperCase();
  const countryChanged = Boolean(nextCountry && nextCountry !== prevCountry);

  if (captainData?.profileImageUpload?.dataUrl) {
    const savedPic = await saveBase64Upload(captainData.profileImageUpload);
    if (savedPic) {
      if (req.captain.profileImage && req.captain.profileImage !== savedPic.url) {
        await deleteUploadedUrl(req.captain.profileImage);
      }
      updateFields.profileImage = savedPic.url;
    }
  } else if (captainData?.removeProfileImage) {
    if (req.captain.profileImage) {
      await deleteUploadedUrl(req.captain.profileImage);
    }
    updateFields.profileImage = "";
  }
  delete updateFields.profileImageUpload;
  delete updateFields.removeProfileImage;

  if (countryChanged) {
    const nextCurr = getCurrencyForCountry(nextCountry).code;
    updateFields.country = nextCountry;
    updateFields.currency = nextCurr;
    updateFields.walletCurrency = nextCurr;
    updateFields.idType = "";
    updateFields.idNumber = "";
    updateFields.idDocument = null;
    updateFields.vehicleDocuments = [];
    updateFields.kycStatus = "unverified";
    delete updateFields.idDocumentUpload;
    delete updateFields.vehicleDocumentsUpload;
    delete updateFields.existingVehicleDocuments;
  } else {
    if (nextCountry && !prevCountry) {
      const nextCurr = getCurrencyForCountry(nextCountry).code;
      updateFields.country = nextCountry;
      updateFields.currency = nextCurr;
      updateFields.walletCurrency = nextCurr;
    }

    if (captainData?.idDocumentUpload?.dataUrl) {
      const savedId = await saveBase64Upload(captainData.idDocumentUpload);
      if (savedId) updateFields.idDocument = savedId;
    }
    delete updateFields.idDocumentUpload;

    if (Array.isArray(captainData?.vehicleDocumentsUpload) && captainData.vehicleDocumentsUpload.length > 0) {
      const existingDocs = Array.isArray(captainData.existingVehicleDocuments)
        ? captainData.existingVehicleDocuments
        : Array.isArray(req.captain.vehicleDocuments)
        ? req.captain.vehicleDocuments
        : [];
      const uploadedDocs = [];
      for (const fileItem of captainData.vehicleDocumentsUpload) {
        const savedDoc = await saveBase64Upload(fileItem);
        if (savedDoc) uploadedDocs.push(savedDoc);
      }
      updateFields.vehicleDocuments = [...existingDocs, ...uploadedDocs];
    } else if (Array.isArray(captainData?.existingVehicleDocuments)) {
      updateFields.vehicleDocuments = captainData.existingVehicleDocuments;
    }
    delete updateFields.vehicleDocumentsUpload;
    delete updateFields.existingVehicleDocuments;

    if (
      (updateFields.idDocument || req.captain.idDocument || updateFields.vehicleDocuments?.length) &&
      req.captain.kycStatus !== "verified"
    ) {
      updateFields.kycStatus = "pending";
    }
  }

  const updatedCaptainData = await captainModel.findOneAndUpdate(
    { email: req.captain.email },
    updateFields,
    { new: true }
  );

  const captainObj =
    typeof updatedCaptainData?.toObject === "function"
      ? updatedCaptainData.toObject()
      : { ...updatedCaptainData };
  captainObj.isAdmin = isAdminAccount(captainObj);

  res.status(200).json({
    message: "Profile updated successfully",
    user: captainObj,
  });
});

module.exports.deleteCaptainProfileImage = asyncHandler(async (req, res) => {
  if (req.captain.profileImage) {
    await deleteUploadedUrl(req.captain.profileImage);
  }
  const updatedCaptainData = await captainModel.findOneAndUpdate(
    { _id: req.captain._id },
    { profileImage: "" },
    { new: true }
  );
  const captainObj =
    typeof updatedCaptainData?.toObject === "function"
      ? updatedCaptainData.toObject()
      : { ...updatedCaptainData };
  captainObj.isAdmin = isAdminAccount(captainObj);

  res.status(200).json({
    message: "Profile picture deleted successfully",
    user: captainObj,
    captain: captainObj,
  });
});

module.exports.logoutCaptain = asyncHandler(async (req, res) => {
  res.clearCookie("token");
  const token = req.cookies.token || req.headers.token;

  await blacklistTokenModel.create({ token });

  res.status(200).json({ message: "Logged out successfully" });
});

module.exports.resetPassword = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { token, password } = req.body;
  let payload;

  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(400).json({ message: "This password reset link has expired or is no longer valid. Please request a new one to continue" });
    } else {
      return res.status(400).json({ message: "The password reset link is invalid or has already been used. Please request a new one to proceed", error: err });
    }
  }

  const captain = await captainModel.findById(payload.id);
  if (!captain) return res.status(404).json({ message: "User not found. Please check your credentials and try again" });

  captain.password = await captainModel.hashPassword(password);
  await captain.save();

  res.status(200).json({ message: "Your password has been successfully reset. You can now log in with your new credentials" });
});

module.exports.getCaptainWallet = asyncHandler(async (req, res) => {
  const summary = await walletService.getCaptainWalletSummary(req.captain._id);
  res.status(200).json(summary);
});

module.exports.topUpCaptainWallet = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  // Free instant credit is disabled once real Paystack payments are configured (prevents unpaid wallet credits)
  const paystackKey = String(process.env.PAYSTACK_SECRET_KEY || "").trim();
  if (paystackKey && !paystackKey.startsWith("<")) {
    return res.status(400).json({
      message: "Please top up your Driver Wallet securely through Paystack.",
      code: "USE_PAYSTACK",
    });
  }

  const { amount, note } = req.body;
  const result = await walletService.topUpCaptainWallet({
    captainId: req.captain._id,
    amount,
    note: note || "Driver wallet top-up",
  });
  const summary = await walletService.getCaptainWalletSummary(req.captain._id);
  res.status(200).json({ ...result, ...summary });
});
