const mongoose = require("mongoose");

const conversationSchema = new mongoose.Schema(
  {
    participants: [{ type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }],
    isGroup:      { type: Boolean, default: false },
    groupName:    { type: String,  default: "" },
    groupAvatar:  { type: String,  default: "" },
    // Single original creator
    groupAdmin:   { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    // All admins (including promoted ones) — WhatsApp style
    groupAdmins:  [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    lastMessage:  { type: mongoose.Schema.Types.ObjectId, ref: "Message" },
    lastMessageAt: { type: Date, default: Date.now },
    pinnedMessages: [{ type: mongoose.Schema.Types.ObjectId, ref: "Message" }],
  },
  { timestamps: true }
);

module.exports = mongoose.model("Conversation", conversationSchema);
