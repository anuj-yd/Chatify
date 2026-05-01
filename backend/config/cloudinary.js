const cloudinary = require("cloudinary").v2;

const isConfigured =
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET &&
  !process.env.CLOUDINARY_CLOUD_NAME.includes("your_cloud_name");

if (isConfigured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key:    process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

// Wrapper that gracefully skips upload if not configured
cloudinary.safeUpload = async (dataUri, options = {}) => {
  if (!isConfigured) {
    throw new Error("Cloudinary is not configured. Add CLOUDINARY credentials to .env");
  }
  return cloudinary.uploader.upload(dataUri, options);
};

module.exports = cloudinary;
