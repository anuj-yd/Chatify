const mongoose = require("mongoose");

const statusSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    media:     { type: String, default: "" },
    mediaType: { type: String, enum: ["image", "video", "text"], default: "text" },
    caption:   { type: String, default: "", maxlength: 300 },
    textContent: { type: String, default: "" },
    bgColor:     { type: String, default: "#7b7ff5" },
    songUrl:     { type: String, default: "" },
    songTitle:   { type: String, default: "" },
    views: [
      {
        user:     { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        viewedAt: { type: Date, default: Date.now },
      },
    ],
    reactions: [
      {
        user:  { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        emoji: { type: String, default: "" },
      },
    ],
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

statusSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("Status", statusSchema);
