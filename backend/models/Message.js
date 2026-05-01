const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    text: {
      type: String,
      default: "",
    },
    image: {
      type: String,
      default: "",
    },
    readBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    deletedFor: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    edited: {
      type: Boolean,
      default: false,
    },
    // Reply
    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },
    // Reactions: array of { user, emoji }
    reactions: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        emoji: { type: String },
      },
    ],
    // Voice messages
    isVoice: { type: Boolean, default: false },
    voiceUrl: { type: String, default: "" },
    voiceDuration: { type: Number, default: 0 },
    // Forwarded
    isForwarded: { type: Boolean, default: false },
    // E2E Encryption
    encrypted: { type: Boolean, default: false },
    // For group chats: one encrypted copy per recipient { userId: encryptedAESKey }
    encryptedKeys: { type: Object, default: {} },
    // File attachments (PDF, docs, etc.)
    file: { type: String, default: "" },       // Cloudinary URL
    fileName: { type: String, default: "" },
    fileSize: { type: Number, default: 0 },
    fileType: { type: String, default: "" },
    gifUrl: { type: String, default: "" },     // Tenor GIF URL
    isDeletedForEveryone: { type: Boolean, default: false },
    isSystem: { type: Boolean, default: false },
    deletedForEveryoneBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    // Status reply — stores the status snapshot when replying to a status
    statusReply: {
      mediaType: { type: String, default: "" },   // text | image | video
      media:     { type: String, default: "" },   // image/video url
      textContent: { type: String, default: "" }, // for text statuses
      bgColor:   { type: String, default: "" },   // for text statuses
      userName:  { type: String, default: "" },   // whose status was replied to
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Message", messageSchema);
