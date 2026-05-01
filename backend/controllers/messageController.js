const Message = require("../models/Message");
const Conversation = require("../models/Conversation");
const cloudinary = require("../config/cloudinary");

const populateMessage = (id) =>
  Message.findById(id)
    .populate("sender", "name avatar")
    .populate({ path: "replyTo", populate: { path: "sender", select: "name" } })
    .populate("reactions.user", "name avatar");

// GET /api/messages/:conversationId
const getMessages = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const { page = 1, limit = 50 } = req.query;

    const messages = await Message.find({
      conversationId,
      deletedFor: { $ne: req.user._id },
    })
      .populate("sender", "name avatar")
      .populate({ path: "replyTo", populate: { path: "sender", select: "name" } })
      .populate("reactions.user", "name avatar")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    await Message.updateMany(
      { conversationId, sender: { $ne: req.user._id }, readBy: { $ne: req.user._id } },
      { $push: { readBy: req.user._id } }
    );

    res.status(200).json({ success: true, messages: messages.reverse() });
  } catch (error) {
    next(error);
  }
};

// POST /api/messages
const sendMessage = async (req, res, next) => {
  try {
    const { conversationId, text, image, replyToId, gifUrl, statusReply } = req.body;
    const { file, fileName: origName, fileSize: origSize, fileType: origType } = req.body;

    if (!text && !image && !file && !gifUrl) {
      return res.status(400).json({ message: "Message cannot be empty" });
    }

    // Check if any participant has blocked the sender
    const conversation = await Conversation.findById(conversationId).populate("participants", "blockedUsers");
    if (conversation) {
      for (const participant of conversation.participants) {
        if (participant._id.toString() !== req.user._id.toString()) {
          const isBlocked = (participant.blockedUsers || []).some(
            (id) => id.toString() === req.user._id.toString()
          );
          if (isBlocked) {
            return res.status(403).json({ message: "You cannot send messages to this user" });
          }
        }
      }
    }

    let imageUrl = "";
    if (image && image.startsWith("data:image")) {
      try {
        const uploaded = await cloudinary.safeUpload(image, { folder: "chatify/messages" });
        imageUrl = uploaded.secure_url;
      } catch (e) {
        console.warn("Cloudinary unavailable for image, using base64:", e.message);
        imageUrl = image; // store base64 directly
      }
    }

    // Handle file attachments (PDF, docs, etc.)
    let fileUrl = "", fileName = "", fileSize = 0, fileType = "";
    if (file && file.startsWith("data:")) {
      try {
        // Try Cloudinary first
        const uploaded = await cloudinary.safeUpload(file, {
          folder: "chatify/files",
          resource_type: "auto",
        });
        fileUrl = uploaded.secure_url;
      } catch (e) {
        // Fallback: store as base64 data URL directly (works without Cloudinary)
        console.warn("Cloudinary unavailable, using base64 fallback:", e.message);
        fileUrl = file; // store base64 directly
      }
      fileName = origName || "file";
      fileSize = origSize || 0;
      fileType = origType || "";
    }

    // E2E encryption fields
    const { encrypted, encryptedKeys } = req.body;

    const message = await Message.create({
      conversationId,
      sender: req.user._id,
      text: text || "",
      image: imageUrl,
      file: fileUrl,
      fileName,
      fileSize,
      fileType,
      readBy: [req.user._id],
      replyTo: replyToId || null,
      encrypted: encrypted || false,
      encryptedKeys: encryptedKeys || {},
      gifUrl: gifUrl || "",
      statusReply: statusReply || undefined,
    });

    await Conversation.findByIdAndUpdate(conversationId, {
      lastMessage: message._id,
      lastMessageAt: Date.now(),
    });

    const populated = await populateMessage(message._id);
    res.status(201).json({ success: true, message: populated });
  } catch (error) {
    next(error);
  }
};

// POST /api/messages/voice
const sendVoiceMessage = async (req, res, next) => {
  try {
    const { conversationId, audioData, duration } = req.body;
    if (!audioData) return res.status(400).json({ message: "Audio data is required" });

    // For Cloudinary: strip codec param from MIME header (it confuses the uploader)
    // "data:audio/webm;codecs=opus;base64,..." → "data:audio/webm;base64,..."
    // The actual audio binary data is untouched — codec info lives in the binary
    const audioForCloudinary = audioData.replace(
      /^(data:audio\/[a-zA-Z0-9]+)[^;]*;base64,/,
      "$1;base64,"
    );

    let voiceUrl = "";
    try {
      const uploaded = await cloudinary.safeUpload(audioForCloudinary, {
        folder: "chatify/voice",
        resource_type: "auto",
      });
      voiceUrl = uploaded.secure_url;
    } catch (uploadErr) {
      console.warn("Cloudinary voice upload failed, using base64 fallback:", uploadErr.message);
      // Fallback: store original audioData (WITH codec param) so browser plays at correct speed
      voiceUrl = audioData;
    }

    const message = await Message.create({
      conversationId,
      sender: req.user._id,
      text: "",
      isVoice: true,
      voiceUrl,
      voiceDuration: duration || 0,
      readBy: [req.user._id],
    });

    await Conversation.findByIdAndUpdate(conversationId, {
      lastMessage: message._id,
      lastMessageAt: Date.now(),
    });

    const populated = await populateMessage(message._id);
    res.status(201).json({ success: true, message: populated });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/messages/:id
const deleteMessage = async (req, res, next) => {
  try {
    const message = await Message.findById(req.params.id);
    if (!message) return res.status(404).json({ message: "Message not found" });

    const conversationId = message.conversationId;
    const { deleteForEveryone } = req.body;
    const isSender = message.sender.toString() === req.user._id.toString();

    if (deleteForEveryone && isSender) {
      // Delete for everyone — mark message but keep it visible as "deleted"
      message.isDeletedForEveryone = true;
      message.deletedForEveryoneBy = req.user._id;
      message.text = "";
      message.image = "";
      message.file = "";
      message.gifUrl = "";
      message.voiceUrl = "";
      await message.save();
    } else {
      // Delete for me only
      if (!message.deletedFor.includes(req.user._id)) {
        message.deletedFor.push(req.user._id);
        await message.save();
      }
    }

    // Update conversation's lastMessage to the most recent remaining message
    const lastMsg = await Message.findOne({ conversationId })
      .sort({ createdAt: -1 })
      .select("_id createdAt");

    await Conversation.findByIdAndUpdate(conversationId, {
      lastMessage: lastMsg ? lastMsg._id : null,
      lastMessageAt: lastMsg ? lastMsg.createdAt : null,
    });

    res.status(200).json({ 
      success: true, 
      messageId: req.params.id,
      isDeletedForEveryone: !!(req.body.deleteForEveryone && message.sender?.toString() === req.user._id.toString()),
      message: "Message deleted" 
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/messages/:id
const editMessage = async (req, res, next) => {
  try {
    const { text } = req.body;
    const message = await Message.findById(req.params.id);
    if (!message) return res.status(404).json({ message: "Message not found" });
    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not authorized" });
    }
    message.text = text;
    message.edited = true;
    await message.save();
    const populated = await populateMessage(message._id);
    res.status(200).json({ success: true, message: populated });
  } catch (error) {
    next(error);
  }
};

// POST /api/messages/:id/react
const reactToMessage = async (req, res, next) => {
  try {
    const { emoji } = req.body;
    const message = await Message.findById(req.params.id);
    if (!message) return res.status(404).json({ message: "Message not found" });

    const userId = req.user._id.toString();
    const existingIdx = message.reactions.findIndex(
      (r) => r.user.toString() === userId && r.emoji === emoji
    );

    if (existingIdx >= 0) {
      message.reactions.splice(existingIdx, 1);
    } else {
      message.reactions = message.reactions.filter((r) => r.user.toString() !== userId);
      message.reactions.push({ user: req.user._id, emoji });
    }

    await message.save();
    await message.populate("reactions.user", "name avatar");
    res.status(200).json({ success: true, reactions: message.reactions, messageId: message._id });
  } catch (error) {
    next(error);
  }
};

// POST /api/messages/:id/forward
const forwardMessage = async (req, res, next) => {
  try {
    const { conversationId } = req.body;
    const original = await Message.findById(req.params.id);
    if (!original) return res.status(404).json({ message: "Message not found" });

    const message = await Message.create({
      conversationId,
      sender: req.user._id,
      text: original.text,
      image: original.image,
      isForwarded: true,
      readBy: [req.user._id],
    });

    await Conversation.findByIdAndUpdate(conversationId, {
      lastMessage: message._id,
      lastMessageAt: Date.now(),
    });

    const populated = await populateMessage(message._id);
    res.status(201).json({ success: true, message: populated });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMessages,
  sendMessage,
  sendVoiceMessage,
  deleteMessage,
  editMessage,
  reactToMessage,
  forwardMessage,
};
