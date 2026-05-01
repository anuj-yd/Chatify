const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const cloudinary = require("../config/cloudinary");

const populateConversation = (id) =>
  Conversation.findById(id)
    .populate("participants", "name email avatar bio isOnline lastSeen publicKey")
    .populate({ path: "lastMessage", populate: { path: "sender", select: "name avatar" } })
    .populate({ path: "pinnedMessages", populate: { path: "sender", select: "name" } });

// POST /api/conversations
const getOrCreateConversation = async (req, res, next) => {
  try {
    const { userId } = req.body;

    let conversation = await Conversation.findOne({
      isGroup: false,
      participants: { $all: [req.user._id, userId], $size: 2 },
    })
      .populate("participants", "name email avatar bio isOnline lastSeen publicKey")
      .populate({ path: "lastMessage", populate: { path: "sender", select: "name" } });

    if (!conversation) {
      conversation = await Conversation.create({ participants: [req.user._id, userId] });
      conversation = await populateConversation(conversation._id);
    }

    res.status(200).json({ success: true, conversation });
  } catch (error) {
    next(error);
  }
};

// GET /api/conversations
const getConversations = async (req, res, next) => {
  try {
    const conversations = await Conversation.find({ participants: req.user._id })
      .populate("participants", "name email avatar bio isOnline lastSeen publicKey")
      .populate({ path: "lastMessage", populate: { path: "sender", select: "name avatar" } })
      .sort({ lastMessageAt: -1 })
      .maxTimeMS(10000);

    res.status(200).json({ success: true, conversations });
  } catch (error) {
    next(error);
  }
};

// POST /api/conversations/group
const createGroupConversation = async (req, res, next) => {
  try {
    const { name, participants } = req.body;

    if (!name || !participants || participants.length < 1) {
      return res.status(400).json({ message: "Group name and at least 1 participant required" });
    }

    const allParticipants = [...new Set([...participants, req.user._id.toString()])];

    const conversation = await Conversation.create({
      isGroup: true,
      groupName: name,
      groupAdmin: req.user._id,
      participants: allParticipants,
    });

    const populated = await populateConversation(conversation._id);
    res.status(201).json({ success: true, conversation: populated });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/conversations/:id
const deleteConversation = async (req, res, next) => {
  try {
    await Message.deleteMany({ conversationId: req.params.id });
    await Conversation.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true, message: "Conversation deleted" });
  } catch (error) {
    next(error);
  }
};

// POST /api/conversations/:id/pin/:messageId
const togglePinMessage = async (req, res, next) => {
  try {
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) return res.status(404).json({ message: "Conversation not found" });

    const messageId = req.params.messageId;
    const isPinned = conversation.pinnedMessages.some((m) => m.toString() === messageId);

    if (isPinned) {
      conversation.pinnedMessages = conversation.pinnedMessages.filter(
        (m) => m.toString() !== messageId
      );
    } else {
      conversation.pinnedMessages.push(messageId);
    }

    await conversation.save();
    const populated = await populateConversation(conversation._id);
    res.status(200).json({
      success: true,
      pinnedMessages: populated.pinnedMessages,
      isPinned: !isPinned,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/conversations/:id/leave
const leaveGroup = async (req, res, next) => {
  try {
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) return res.status(404).json({ message: "Conversation not found" });
    if (!conversation.isGroup) return res.status(400).json({ message: "Not a group conversation" });

    const userId = req.user._id.toString();

    // Remove leaving user from participants and groupAdmins
    conversation.participants = conversation.participants.filter(
      (p) => p.toString() !== userId
    );
    conversation.groupAdmins = (conversation.groupAdmins || []).filter(
      (id) => id.toString() !== userId
    );

    // If no members left — delete the group entirely
    if (conversation.participants.length === 0) {
      await Message.deleteMany({ conversationId: conversation._id });
      await Conversation.findByIdAndDelete(conversation._id);
      return res.status(200).json({ success: true, message: "Left the group", groupDeleted: true });
    }

    // If leaving user was admin — auto-transfer admin to a random remaining member
    const wasAdmin =
      conversation.groupAdmin?.toString() === userId;

    if (wasAdmin) {
      // Pick a random remaining member
      const remaining = conversation.participants;
      const randomIndex = Math.floor(Math.random() * remaining.length);
      const newAdminId = remaining[randomIndex];

      conversation.groupAdmin = newAdminId;

      // Add them to groupAdmins array if not already there
      if (!conversation.groupAdmins) conversation.groupAdmins = [];
      const alreadyInAdmins = conversation.groupAdmins.some(
        (id) => id.toString() === newAdminId.toString()
      );
      if (!alreadyInAdmins) conversation.groupAdmins.push(newAdminId);

      await conversation.save();

      // System message: "X left the group. Y is now admin."
      const User = require("../models/User");
      const newAdmin = await User.findById(newAdminId).select("name").lean();
      await Message.create({
        conversationId: conversation._id,
        sender: req.user._id,
        text: `${req.user.name} left the group. ${newAdmin?.name || "A member"} is now the admin.`,
        isSystem: true,
        readBy: [req.user._id],
      });

      const populated = await populateConversation(conversation._id);
      return res.status(200).json({
        success: true,
        message: "Left the group",
        groupDeleted: false,
        newAdminId: newAdminId.toString(),
        conversation: populated,
      });
    }

    await conversation.save();

    // System message: "X left the group"
    await Message.create({
      conversationId: conversation._id,
      sender: req.user._id,
      text: `${req.user.name} left the group`,
      isSystem: true,
      readBy: [req.user._id],
    });

    const populated = await populateConversation(conversation._id);
    res.status(200).json({
      success: true,
      message: "Left the group",
      groupDeleted: false,
      conversation: populated,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/conversations/:id
const updateGroup = async (req, res, next) => {
  try {
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) return res.status(404).json({ message: "Conversation not found" });
    if (!conversation.isGroup) return res.status(400).json({ message: "Not a group" });
    const isUpdateAdmin =
      conversation.groupAdmin?.toString() === req.user._id.toString() ||
      (conversation.groupAdmins || []).some((id) => id.toString() === req.user._id.toString());
    if (!isUpdateAdmin) {
      return res.status(403).json({ message: "Only admin can update group" });
    }

    const { groupName, groupAvatar } = req.body;

    if (groupName) conversation.groupName = groupName;

    if (groupAvatar && groupAvatar.startsWith("data:image")) {
      try {
        const uploaded = await cloudinary.safeUpload(groupAvatar, { folder: "chatify/groups" });
        conversation.groupAvatar = uploaded.secure_url;
      } catch (e) {
        // Fallback: store base64 directly if Cloudinary not configured
        conversation.groupAvatar = groupAvatar;
      }
    }

    await conversation.save();
    const populated = await populateConversation(conversation._id);
    res.status(200).json({ success: true, conversation: populated });
  } catch (error) {
    next(error);
  }
};

// POST /api/conversations/:id/participants
const addParticipant = async (req, res, next) => {
  try {
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) return res.status(404).json({ message: "Conversation not found" });
    const isAddAdmin =
      conversation.groupAdmin?.toString() === req.user._id.toString() ||
      (conversation.groupAdmins || []).some((id) => id.toString() === req.user._id.toString());
    if (!isAddAdmin) {
      return res.status(403).json({ message: "Only admin can add members" });
    }

    const { userId } = req.body;
    if (!conversation.participants.includes(userId)) {
      conversation.participants.push(userId);
      await conversation.save();

      // Save system message "Admin added X to the group"
      const User = require("../models/User");
      const addedUser = await User.findById(userId).select("name").lean();
      if (addedUser) {
        await Message.create({
          conversationId: conversation._id,
          sender: req.user._id,
          text: `${req.user.name} added ${addedUser.name} to the group`,
          isSystem: true,
          readBy: [req.user._id],
        });
      }
    }

    const populated = await populateConversation(conversation._id);
    res.status(200).json({ success: true, conversation: populated });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/conversations/:id/participants/:userId
const removeParticipant = async (req, res, next) => {
  try {
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) return res.status(404).json({ message: "Conversation not found" });
    const isRemoveAdmin =
      conversation.groupAdmin?.toString() === req.user._id.toString() ||
      (conversation.groupAdmins || []).some((id) => id.toString() === req.user._id.toString());
    if (!isRemoveAdmin) {
      return res.status(403).json({ message: "Only admin can remove members" });
    }

    conversation.participants = conversation.participants.filter(
      (p) => p.toString() !== req.params.userId
    );
    await conversation.save();

    const populated = await populateConversation(conversation._id);
    res.status(200).json({ success: true, conversation: populated });
  } catch (error) {
    next(error);
  }
};

// POST /api/conversations/:id/promote/:userId
const promoteToAdmin = async (req, res, next) => {
  try {
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) return res.status(404).json({ message: "Conversation not found" });

    // Check if requester is current admin or in groupAdmins
    const isAdmin =
      conversation.groupAdmin?.toString() === req.user._id.toString() ||
      (conversation.groupAdmins || []).some((id) => id.toString() === req.user._id.toString());
    if (!isAdmin) return res.status(403).json({ message: "Only admin can promote members" });

    const targetId = req.params.userId;

    // Add to groupAdmins if not already there
    if (!conversation.groupAdmins) conversation.groupAdmins = [];
    const alreadyAdmin = conversation.groupAdmins.some((id) => id.toString() === targetId);
    if (!alreadyAdmin) conversation.groupAdmins.push(targetId);

    // Also update groupAdmin to new person (primary admin)
    // Keep original in groupAdmins for WhatsApp-style multi-admin
    conversation.groupAdmin = targetId;

    await conversation.save();

    // Save system message in DB so it persists
    const promotedUser = await require("../models/User").findById(targetId).select("name").lean();
    if (promotedUser) {
      await Message.create({
        conversationId: conversation._id,
        sender: req.user._id,
        text: `${req.user.name} made ${promotedUser.name} an admin`,
        isSystem: true,
        readBy: [req.user._id],
      });
    }

    const populated = await populateConversation(conversation._id);
    res.status(200).json({
      success: true,
      conversation: populated,
      promotedUserId: targetId,
      promotedBy: req.user.name || "Admin",
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/conversations/:id/clear
const clearChat = async (req, res, next) => {
  try {
    // Mark all messages as deleted for this user only
    await Message.updateMany(
      { conversationId: req.params.id, deletedFor: { $ne: req.user._id } },
      { $push: { deletedFor: req.user._id } }
    );
    res.status(200).json({ success: true, message: "Chat cleared" });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getOrCreateConversation,
  getConversations,
  createGroupConversation,
  deleteConversation,
  togglePinMessage,
  leaveGroup,
  updateGroup,
  addParticipant,
  removeParticipant,
  promoteToAdmin,
  clearChat,
};
