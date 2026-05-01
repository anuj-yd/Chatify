const express = require("express");
const router  = express.Router();
const {
  register, verifyEmail, resendVerificationOtp,
  login, verify2FA, toggle2FA,
  logout, getMe, updateProfile, savePublicKey,
} = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");

router.post("/register",           register);
router.post("/verify-email",       verifyEmail);
router.post("/resend-otp",         resendVerificationOtp);
router.post("/login",              login);
router.post("/verify-2fa",         verify2FA);
router.post("/logout",   protect,  logout);
router.get ("/me",       protect,  getMe);
router.put ("/update-profile", protect, updateProfile);
router.put ("/public-key",     protect, savePublicKey);
router.post("/toggle-2fa",     protect, toggle2FA);

module.exports = router;
