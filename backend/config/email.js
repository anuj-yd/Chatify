const nodemailer = require("nodemailer");

const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

const getEmailHtml = (otp, isVerify) => `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"/></head>
<body style="margin:0;padding:0;background:#0e1621;font-family:Inter,-apple-system,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:40px 20px;">
      <table width="420" style="background:#17212b;border-radius:16px;overflow:hidden;">
        <tr><td style="background:linear-gradient(135deg,#5b5bd6,#7b7ff5);padding:28px 36px;text-align:center;">
          <span style="font-size:32px;">💬</span>
          <h1 style="color:white;margin:8px 0 0;font-size:22px;font-weight:800;">Chatify</h1>
        </td></tr>
        <tr><td style="padding:36px;">
          <h2 style="color:#e8f1f8;font-size:18px;font-weight:700;margin:0 0 12px;">
            ${isVerify ? "Verify your email address" : "Two-Factor Authentication"}
          </h2>
          <p style="color:#8babc7;font-size:14px;line-height:1.6;margin:0 0 28px;">
            ${isVerify
              ? "Enter this code to verify your Chatify account. Expires in <strong style='color:#e8f1f8'>10 minutes</strong>."
              : "Enter this code to complete your login. Expires in <strong style='color:#e8f1f8'>5 minutes</strong>."}
          </p>
          <div style="background:#0e1621;border-radius:12px;padding:24px;text-align:center;margin-bottom:28px;border:1px solid #253545;">
            <span style="font-size:36px;font-weight:800;letter-spacing:10px;color:#7b7ff5;font-family:monospace;">${otp}</span>
          </div>
          <p style="color:#4d6478;font-size:12px;margin:0;">Never share this code with anyone.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

const sendOTPEmail = async (to, otp, type = "verify") => {
  const isVerify = type === "verify";
  const subject  = isVerify ? "Verify your Chatify account" : "Your Chatify login code";
  const html     = getEmailHtml(otp, isVerify);

  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.warn("⚠️ No email configured. OTP:", otp);
    return { skipped: true, otp };
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });

  await transporter.sendMail({
    from: `"Chatify" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    html,
  });

  console.log("✅ OTP email sent to:", to);
  return { sent: true };
};

module.exports = { generateOTP, sendOTPEmail };
