const jwt  = require("jsonwebtoken");
const User = require("../models/User");
const { generateOTP, sendOTPEmail } = require("../config/email");

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE });

const setCookie = (res, token) =>
  res.cookie("token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

const sanitize = (user) => ({
  _id: user._id, name: user.name, email: user.email,
  avatar: user.avatar, bio: user.bio, isOnline: user.isOnline,
  isEmailVerified: user.isEmailVerified,
  twoFactorEnabled: user.twoFactorEnabled,
});

// ── REGISTER — creates account and logs in directly (no OTP) ────────────────
const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password)
      return res.status(400).json({ message: "All fields are required" });
    if (await User.findOne({ email }))
      return res.status(400).json({ message: "Email already registered" });

    const user = await User.create({
      name, email, password,
      isEmailVerified: true,
    });

    const token = generateToken(user._id);
    setCookie(res, token);

    res.status(201).json({
      success: true,
      user: sanitize(user),
      token,
    });
  } catch (error) { next(error); }
};

// ── VERIFY EMAIL OTP ─────────────────────────────────────────────────────────
const verifyEmail = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.isEmailVerified)
      return res.status(400).json({ message: "Email already verified" });
    if (user.emailOtp !== otp)
      return res.status(400).json({ message: "Incorrect OTP" });
    if (new Date() > user.emailOtpExpiry)
      return res.status(400).json({ message: "OTP expired. Please request a new one." });

    user.isEmailVerified = true;
    user.emailOtp = ""; user.emailOtpExpiry = null;
    user.isOnline = true;
    await user.save();

    const token = generateToken(user._id);
    setCookie(res, token);
    res.status(200).json({ success: true, user: sanitize(user), token });
  } catch (error) { next(error); }
};

// ── RESEND VERIFICATION OTP ──────────────────────────────────────────────────
const resendVerificationOtp = async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.isEmailVerified)
      return res.status(400).json({ message: "Email already verified" });

    const otp    = generateOTP();
    const expiry = new Date(Date.now() + 10 * 60 * 1000);
    user.emailOtp = otp; user.emailOtpExpiry = expiry;
    await user.save();

    const result = await sendOTPEmail(email, otp, "verify");
    res.status(200).json({
      success: true, message: "OTP resent",
      ...(result.skipped ? { devOtp: otp } : {}),
    });
  } catch (error) { next(error); }
};

// ── LOGIN — checks 2FA ───────────────────────────────────────────────────────
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ message: "Email and password are required" });

    const user = await User.findOne({ email }).select("+password");
    if (!user || !(await user.comparePassword(password)))
      return res.status(401).json({ message: "Invalid email or password" });

    // 2FA enabled → send OTP instead of logging in
    if (user.twoFactorEnabled) {
      const otp    = generateOTP();
      const expiry = new Date(Date.now() + 5 * 60 * 1000); // 5 min
      user.twoFactorOtp = otp; user.twoFactorOtpExpiry = expiry;
      await user.save();
      const result = await sendOTPEmail(email, otp, "2fa");
      return res.status(200).json({
        success: true, requires2FA: true, email,
        ...(result.skipped ? { devOtp: otp } : {}),
      });
    }

    // Normal login (2FA disabled by user)
    user.isOnline = true; await user.save();
    const token = generateToken(user._id);
    setCookie(res, token);
    res.status(200).json({ success: true, user: sanitize(user), token });
  } catch (error) { next(error); }
};

// ── VERIFY 2FA OTP ───────────────────────────────────────────────────────────
const verify2FA = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.twoFactorOtp !== otp)
      return res.status(400).json({ message: "Incorrect code" });
    if (new Date() > user.twoFactorOtpExpiry)
      return res.status(400).json({ message: "Code expired. Please login again." });

    user.twoFactorOtp = ""; user.twoFactorOtpExpiry = null;
    user.isOnline = true;
    await user.save();

    const token = generateToken(user._id);
    setCookie(res, token);
    res.status(200).json({ success: true, user: sanitize(user), token });
  } catch (error) { next(error); }
};

// ── TOGGLE 2FA ───────────────────────────────────────────────────────────────
const toggle2FA = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    user.twoFactorEnabled = !user.twoFactorEnabled;
    await user.save();
    res.status(200).json({
      success: true,
      twoFactorEnabled: user.twoFactorEnabled,
      message: user.twoFactorEnabled ? "2FA enabled" : "2FA disabled",
    });
  } catch (error) { next(error); }
};

// ── LOGOUT ───────────────────────────────────────────────────────────────────
const logout = async (req, res, next) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { isOnline: false, lastSeen: Date.now() });
    res.cookie("token", "", { maxAge: 0 });
    res.status(200).json({ success: true });
  } catch (error) { next(error); }
};

// ── GET ME ───────────────────────────────────────────────────────────────────
const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    res.status(200).json({ success: true, user });
  } catch (error) { next(error); }
};

// ── UPDATE PROFILE ───────────────────────────────────────────────────────────
const updateProfile = async (req, res, next) => {
  try {
    const { name, bio, currentPassword, newPassword, privacy } = req.body;
    let avatar = req.user.avatar;

    if (currentPassword && newPassword) {
      const userWithPw = await User.findById(req.user._id).select("+password");
      if (!(await userWithPw.comparePassword(currentPassword)))
        return res.status(400).json({ message: "Current password is incorrect" });
      userWithPw.password = newPassword;
      await userWithPw.save();
    }

    if (req.body.avatar && req.body.avatar.startsWith("data:")) {
      const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
      if (cloudName && cloudName !== "your_cloud_name") {
        try {
          const cloudinary = require("../config/cloudinary");
          const uploaded = await cloudinary.safeUpload(req.body.avatar, {
            folder: "chatify/avatars", width: 300, crop: "scale",
          });
          avatar = uploaded.secure_url;
        } catch { avatar = req.body.avatar; }
      } else {
        avatar = req.body.avatar;
      }
    }

    const updateData = { name, bio, avatar };
    if (privacy) updateData.privacy = privacy;

    const user = await User.findByIdAndUpdate(req.user._id, updateData, { new: true, runValidators: true });
    res.status(200).json({ success: true, user });
  } catch (error) { next(error); }
};

// ── SAVE PUBLIC KEY ──────────────────────────────────────────────────────────
const savePublicKey = async (req, res, next) => {
  try {
    const { publicKey } = req.body;
    if (!publicKey) return res.status(400).json({ message: "Public key required" });
    await User.findByIdAndUpdate(req.user._id, { publicKey });
    res.status(200).json({ success: true });
  } catch (error) { next(error); }
};

module.exports = {
  register, verifyEmail, resendVerificationOtp,
  login, verify2FA, toggle2FA,
  logout, getMe, updateProfile, savePublicKey,
};
