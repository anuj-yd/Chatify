const Status     = require("../models/Status");
const mongoose   = require("mongoose");

// ── CREATE STATUS ─────────────────────────────────────────────────────────────
const createStatus = async (req, res, next) => {
  try {
    const { media, mediaType, caption, textContent, bgColor, songUrl, songTitle } = req.body;
    const userId = req.user._id;

    let mediaUrl = media || "";

    if (media && media.startsWith("data:") && mediaType !== "text") {
      try {
        const cloudinary = require("../config/cloudinary");
        const uploaded = await cloudinary.safeUpload(media, {
          folder: "chatify/status",
          resource_type: mediaType === "video" ? "video" : "image",
        });
        mediaUrl = uploaded.secure_url;
      } catch {
        mediaUrl = media;
      }
    }

    const status = await Status.create({
      user: userId,
      media: mediaUrl,
      mediaType: mediaType || "text",
      caption: caption || "",
      textContent: textContent || "",
      bgColor: bgColor || "#7b7ff5",
      songUrl: songUrl || "",
      songTitle: songTitle || "",
    });

    await status.populate("user", "name avatar");

    try {
      const { getIO } = require("../socket/socketHandler");
      getIO().emit("status:new", { userId: userId.toString() });
    } catch (e) {}

    res.status(201).json({ success: true, status });
  } catch (err) { next(err); }
};

// ── GET ALL STATUSES ──────────────────────────────────────────────────────────
const getStatuses = async (req, res, next) => {
  try {
    const userId = req.user._id;

    // Run conversation fetch and status fetch in parallel for speed
    const Conversation = require("../models/Conversation");
    const conversations = await Conversation.find(
      { participants: userId },
      "participants"
    ).lean().maxTimeMS(5000);

    const contactIds = new Set();
    conversations.forEach((c) => {
      c.participants.forEach((p) => {
        const pid = p.toString();
        if (pid !== userId.toString()) contactIds.add(pid);
      });
    });

    const allowedUsers = [
      userId,
      ...Array.from(contactIds).map((id) => new mongoose.Types.ObjectId(id)),
    ];

    const now = new Date();
    const statuses = await Status.find({
      user: { $in: allowedUsers },
      expiresAt: { $gt: now },
    })
      .populate("user", "name avatar")
      .populate("views.user", "name avatar")
      .populate("reactions.user", "name avatar")
      .sort({ createdAt: -1 })
      .maxTimeMS(8000)
      .lean();

    const grouped = {};
    statuses.forEach((s) => {
      const uid = (s.user?._id || s.user)?.toString();
      if (!uid) return;
      if (!grouped[uid]) {
        grouped[uid] = { user: s.user, statuses: [], hasUnviewed: false };
      }
      grouped[uid].statuses.push(s);
      const viewed = (s.views || []).some(
        (v) => (v.user?._id || v.user)?.toString() === userId.toString()
      );
      if (!viewed) grouped[uid].hasUnviewed = true;
    });

    const result = Object.values(grouped).sort((a, b) => {
      if (a.user._id.toString() === userId.toString()) return -1;
      if (b.user._id.toString() === userId.toString()) return 1;
      return new Date(b.statuses[0].createdAt) - new Date(a.statuses[0].createdAt);
    });

    res.status(200).json({ success: true, statuses: result });
  } catch (err) { next(err); }
};

// ── VIEW STATUS ───────────────────────────────────────────────────────────────
const viewStatus = async (req, res, next) => {
  try {
    const { statusId } = req.params;
    const userId = req.user._id;

    const status = await Status.findById(statusId);
    if (!status) return res.status(404).json({ message: "Status not found" });

    if (status.user.toString() === userId.toString())
      return res.status(200).json({ success: true });

    const alreadyViewed = status.views.some(
      (v) => v.user?.toString() === userId.toString()
    );
    if (!alreadyViewed) {
      status.views.push({ user: userId, viewedAt: new Date() });
      await status.save();

      // Notify owner so green dot updates live
      try {
        const { getIO } = require("../socket/socketHandler");
        getIO().emit("status:viewed", {
          statusId,
          statusOwnerId: status.user.toString(),
          viewerId: userId.toString(),
        });
      } catch (e) {}
    }

    res.status(200).json({ success: true });
  } catch (err) { next(err); }
};

// ── REACT TO STATUS ───────────────────────────────────────────────────────────
const reactToStatus = async (req, res, next) => {
  try {
    const { statusId } = req.params;
    const { emoji }    = req.body;
    const userId       = req.user._id;

    const status = await Status.findById(statusId).populate("user", "name avatar _id");
    if (!status) return res.status(404).json({ message: "Status not found" });

    // Upsert: one reaction per user, update if already reacted
    const existing = status.reactions.find(
      (r) => r.user?.toString() === userId.toString()
    );
    if (existing) {
      existing.emoji = emoji;
    } else {
      status.reactions.push({ user: userId, emoji });
    }
    await status.save();
    await status.populate("reactions.user", "name avatar");

    // Notify status owner via socket
    try {
      const { getIO } = require("../socket/socketHandler");
      getIO().emit("status:reaction", {
        statusId,
        statusOwnerId: status.user._id.toString(),
        reactor: { _id: req.user._id, name: req.user.name, avatar: req.user.avatar },
        emoji,
        statusPreview: {
          mediaType:   status.mediaType,
          media:       status.media || "",
          bgColor:     status.bgColor || "#7b7ff5",
          textContent: status.textContent || "",
        },
      });
    } catch (e) {}

    res.status(200).json({ success: true, reactions: status.reactions });
  } catch (err) { next(err); }
};

// ── DELETE STATUS ─────────────────────────────────────────────────────────────
const deleteStatus = async (req, res, next) => {
  try {
    const { statusId } = req.params;
    const userId = req.user._id;

    const status = await Status.findById(statusId);
    if (!status) return res.status(404).json({ message: "Status not found" });
    if (status.user.toString() !== userId.toString())
      return res.status(403).json({ message: "Not authorized" });

    await status.deleteOne();

    try {
      const { getIO } = require("../socket/socketHandler");
      getIO().emit("status:deleted", { statusId });
    } catch (e) {}

    res.status(200).json({ success: true });
  } catch (err) { next(err); }
};

module.exports = { createStatus, getStatuses, viewStatus, deleteStatus, reactToStatus };
