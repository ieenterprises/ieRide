const express = require("express");
const router = express.Router();
const adminController = require("../controllers/admin.controller");

router.get("/overview", adminController.authAdmin, adminController.getAdminOverview);
router.post("/verify-kyc", adminController.authAdmin, adminController.verifyKyc);
router.post("/suspend-account", adminController.authAdmin, adminController.suspendAccount);
router.delete("/delete-account", adminController.authAdmin, adminController.deleteAccount);
router.get("/payouts", adminController.authAdmin, adminController.listPayoutRequests);
router.post("/payouts/resolve", adminController.authAdmin, adminController.resolvePayout);
router.get("/payment-settings", adminController.authAdmin, adminController.getPaymentSettings);
router.post("/payment-settings", adminController.authAdmin, adminController.updatePaymentSettings);

module.exports = router;
