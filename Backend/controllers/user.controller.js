const asyncHandler = require("express-async-handler");
const userModel = require("../models/user.model");
const userService = require("../services/user.service");
const { validationResult } = require("express-validator");
const blacklistTokenModel = require("../models/blacklistToken.model");
const { isAdminAccount, saveBase64Upload, deleteUploadedUrl } = require("../lib/admin");
const { getCurrencyForCountry } = require("../lib/currency");
const jwt = require("jsonwebtoken");

module.exports.registerUser = asyncHandler(async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { fullname, email, password, phone, country } = req.body;

  const alreadyExists = await userModel.findOne({ email });

  if (alreadyExists) {
    return res.status(400).json({ message: "User already exists" });
  }

  const user = await userService.createUser(
    fullname.firstname,
    fullname.lastname,
    email,
    password,
    phone,
    country
  );

  const token = user.generateAuthToken();
  res
    .status(201)
    .json({ message: "User registered successfully", token, user });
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

  let user = await userModel.findOne({ _id: decodedTokenData.id });

  if (!user) {
    return res.status(404).json({ message: "User not found. Please ask for another verification link." });
  }

  if (user.emailVerified) {
    return res.status(400).json({ message: "Email already verified" });
  }

  user.emailVerified = true;
  await user.save();

  res.status(200).json({
    message: "Email verified successfully",
  });
});

module.exports.loginUser = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { email, password } = req.body;
  const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const isEnvAdminLogin =
    Boolean(adminEmail && adminPassword && !adminPassword.startsWith("<")) &&
    String(email || "").trim().toLowerCase() === adminEmail &&
    password === adminPassword;

  let user = await userModel.findOne({ email }).select("+password");
  if (!user && isEnvAdminLogin) {
    const hashedPassword = await userModel.hashPassword(adminPassword);
    user = await userModel.create({
      fullname: { firstname: "ieRide", lastname: "Admin" },
      email: adminEmail,
      password: hashedPassword,
      phone: "0000000000",
      emailVerified: true,
      role: "admin",
    });
  } else if (!user) {
    return res.status(404).json({ message: "Invalid email or password" });
  }

  let isMatch = await user.comparePassword(password);
  if (!isMatch && isEnvAdminLogin) {
    const hashedPassword = await userModel.hashPassword(adminPassword);
    await userModel.findOneAndUpdate(
      { _id: user._id },
      { password: hashedPassword, role: "admin", emailVerified: true }
    );
    user.role = "admin";
    user.emailVerified = true;
    isMatch = true;
  }

  if (!isMatch) {
    return res.status(404).json({ message: "Invalid email or password" });
  }

  const token = user.generateAuthToken();
  res.cookie("token", token);

  res.json({
    message: "Logged in successfully",
    token,
    user: {
      _id: user._id,
      fullname: {
        firstname: user.fullname.firstname,
        lastname: user.fullname.lastname,
      },
      email: user.email,
      phone: user.phone,
      rides: user.rides,
      socketId: user.socketId,
      emailVerified: user.emailVerified,
      country: user.country || "",
      currency: user.currency || "USD",
      profileImage: user.profileImage || "",
      idType: user.idType || "",
      idNumber: user.idNumber || "",
      idDocument: user.idDocument || null,
      kycStatus: user.kycStatus || "unverified",
      isAdmin: isAdminAccount(user),
    },
  });
});

module.exports.userProfile = asyncHandler(async (req, res) => {
  const userObj = typeof req.user.toObject === "function" ? req.user.toObject() : { ...req.user };
  userObj.isAdmin = isAdminAccount(userObj);
  res.status(200).json({ user: userObj });
});

module.exports.updateUserProfile = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const {
    fullname,
    phone,
    country,
    idType,
    idNumber,
    profileImageUpload,
    removeProfileImage,
    idDocumentUpload,
  } = req.body;
  const updateFields = {
    fullname,
    phone,
  };

  const nextCountry = String(country || "").trim().toUpperCase();
  const prevCountry = String(req.user.country || "").trim().toUpperCase();
  const countryChanged = Boolean(nextCountry && nextCountry !== prevCountry);

  if (countryChanged) {
    updateFields.country = nextCountry;
    updateFields.currency = getCurrencyForCountry(nextCountry).code;
    updateFields.idType = "";
    updateFields.idNumber = "";
    updateFields.idDocument = null;
    updateFields.kycStatus = "unverified";
  } else {
    if (nextCountry && !prevCountry) {
      updateFields.country = nextCountry;
      updateFields.currency = getCurrencyForCountry(nextCountry).code;
    }
    if (idType !== undefined) updateFields.idType = idType;
    if (idNumber !== undefined) updateFields.idNumber = idNumber;

    if (idDocumentUpload?.dataUrl) {
      const savedDoc = await saveBase64Upload(idDocumentUpload);
      if (savedDoc) {
        updateFields.idDocument = savedDoc;
        if (req.user.kycStatus !== "verified") {
          updateFields.kycStatus = "pending";
        }
      }
    } else if (idNumber && req.user.idDocument && req.user.kycStatus === "unverified") {
      updateFields.kycStatus = "pending";
    }
  }

  if (profileImageUpload?.dataUrl) {
    const savedPic = await saveBase64Upload(profileImageUpload);
    if (savedPic) {
      if (req.user.profileImage && req.user.profileImage !== savedPic.url) {
        await deleteUploadedUrl(req.user.profileImage);
      }
      updateFields.profileImage = savedPic.url;
    }
  } else if (removeProfileImage) {
    if (req.user.profileImage) {
      await deleteUploadedUrl(req.user.profileImage);
    }
    updateFields.profileImage = "";
  }

  const updatedUserData = await userModel.findOneAndUpdate(
    { _id: req.user._id },
    updateFields,
    { new: true }
  );

  const userObj =
    typeof updatedUserData?.toObject === "function"
      ? updatedUserData.toObject()
      : { ...updatedUserData };
  userObj.isAdmin = isAdminAccount(userObj);

  res
    .status(200)
    .json({ message: "Profile updated successfully", user: userObj });
});

module.exports.deleteUserProfileImage = asyncHandler(async (req, res) => {
  if (req.user.profileImage) {
    await deleteUploadedUrl(req.user.profileImage);
  }
  const updatedUserData = await userModel.findOneAndUpdate(
    { _id: req.user._id },
    { profileImage: "" },
    { new: true }
  );
  const userObj =
    typeof updatedUserData?.toObject === "function"
      ? updatedUserData.toObject()
      : { ...updatedUserData };
  userObj.isAdmin = isAdminAccount(userObj);

  res
    .status(200)
    .json({ message: "Profile picture deleted successfully", user: userObj });
});

module.exports.logoutUser = asyncHandler(async (req, res) => {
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
      return res.status(400).json({
        message:
          "This password reset link has expired or is no longer valid. Please request a new one to continue",
      });
    } else {
      return res.status(400).json({
        message:
          "The password reset link is invalid or has already been used. Please request a new one to proceed",
        error: err,
      });
    }
  }

  const user = await userModel.findById(payload.id);
  if (!user)
    return res.status(404).json({
      message: "User not found. Please check your credentials and try again",
    });

  user.password = await userModel.hashPassword(password);
  await user.save();

  res.status(200).json({
    message:
      "Your password has been successfully reset. You can now log in with your new credentials",
  });
});
