const express = require("express");
const router = express.Router();
const adminController = require("../controllers/admin.controller");

router.get("/overview", adminController.authAdmin, adminController.getAdminOverview);
router.post("/verify-kyc", adminController.authAdmin, adminController.verifyKyc);
router.post("/suspend-account", adminController.authAdmin, adminController.suspendAccount);
router.delete("/delete-account", adminController.authAdmin, adminController.deleteAccount);

module.exports = router;
