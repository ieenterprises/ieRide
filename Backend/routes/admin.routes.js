const express = require("express");
const router = express.Router();
const adminController = require("../controllers/admin.controller");

router.get("/overview", adminController.authAdmin, adminController.getAdminOverview);
router.post("/verify-kyc", adminController.authAdmin, adminController.verifyKyc);

module.exports = router;
