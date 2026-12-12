const express = require("express");
const router = express.Router();
const paymentController = require("../controllers/payment.controller");
const { authUser, authCaptain } = require("../middlewares/auth.middleware");

router.get("/config", paymentController.getPaymentConfig);
router.get("/exchange-rates", paymentController.getExchangeRates);
router.post("/webhook", paymentController.paystackWebhook);
router.post("/verify", paymentController.verifyPayment);

// Driver wallet top-up & bank payout routes
router.post("/wallet/initialize", authCaptain, paymentController.initializeWalletTopUp);
router.get("/banks", authCaptain, paymentController.getBanks);
router.get("/resolve-account", authCaptain, paymentController.resolveBankAccount);
router.post("/payout/bank-details", authCaptain, paymentController.saveDriverBankDetails);
router.post("/payout/request", authCaptain, paymentController.requestDriverPayout);

// Rider in-app online ride payment route
router.post("/ride/initialize", authUser, paymentController.initializeRidePayment);

module.exports = router;
