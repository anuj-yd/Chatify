const User         = require("../models/User");
const Conversation = require("../models/Conversation");

const onlineUsers = new Map();

const initSocket = (io) => {
  io.on("connection", (socket) => {
    console.log(`🔌 Socket connected: ${socket.id}`);

    // FIX 2: Auto-join ALL conversation rooms on connect
    // Without this, users only receive messages for chats they manually opened
    socket.on("user:online", async (userId) => {
      onlineUsers.set(userId, socket.id);
      socket.userId = userId;

      try {
        await User.findByIdAndUpdate(userId, { isOnline: true });
        const convs = await Conversation.find({ participants: userId }, "_id").lean();
        convs.forEach((c) => socket.join(c._id.toString()));
      } catch (e) {
        console.warn("user:online error:", e.message);
      }

      io.emit("users:online", Array.from(onlineUsers.keys()));
    });

    // Profile update — broadcast to all online users who share a conversation
    socket.on("profile:updated", (data) => {
      // Broadcast to all other sockets — they filter by their conversations
      socket.broadcast.emit("profile:updated", data);
    });

    socket.on("conversation:join", (conversationId) => {
      socket.join(conversationId);
    });

    // FIX 1: Do NOT leave room — user must keep receiving messages in background
    socket.on("conversation:leave", (_conversationId) => {
      // intentionally empty
    });

    socket.on("message:send", (data) => {
      socket.to(data.conversationId).emit("message:receive", data.message);
    });

    socket.on("typing:start", (data) => {
      socket.to(data.conversationId).emit("typing:start", data);
    });

    socket.on("typing:stop", (data) => {
      socket.to(data.conversationId).emit("typing:stop", data);
    });

    socket.on("message:read", (data) => {
      socket.to(data.conversationId).emit("message:read", data);
    });

    socket.on("message:delete", (data) => {
      socket.to(data.conversationId).emit("message:delete", data);
    });

    socket.on("message:edit", (data) => {
      socket.to(data.conversationId).emit("message:edit", data);
    });

    socket.on("message:react", (data) => {
      socket.to(data.conversationId).emit("message:react", data);
    });

    socket.on("message:pin", (data) => {
      socket.to(data.conversationId).emit("message:pin", data);
    });

    socket.on("message:forward", (data) => {
      socket.to(data.conversationId).emit("message:receive", data.message);
    });

    socket.on("group:deleted", (data) => {
      socket.to(data.conversationId).emit("group:deleted", data);
    });

    // ── Status events ─────────────────────────────────────────────────────────
    socket.on("status:new", (data) => {
      io.emit("status:new", data);
    });

    socket.on("status:deleted", (data) => {
      io.emit("status:deleted", data);
    });

    socket.on("status:reaction", (data) => {
      io.emit("status:reaction", data);
    });

    socket.on("status:viewed", (data) => {
      io.emit("status:viewed", data);
    });

    socket.on("group:leave", (data) => {
      socket.to(data.conversationId).emit("group:leave", data);
    });

    socket.on("group:update", (data) => {
      socket.to(data.conversationId).emit("group:update", data);
    });

    // Notify ALL group members about admin promotion
    socket.on("group:admin_promoted", (data) => {
      // Broadcast to all members in the room (except sender)
      socket.to(data.conversationId).emit("group:admin_promoted", data);
      // Also update group state for all
      socket.to(data.conversationId).emit("group:update", { conversation: data.conversation });
    });

    socket.on("group:member_joined", async (data) => {
      socket.to(data.conversationId).emit("group:member_joined", data);
      // Auto-join the new member's socket to this room if they're online
      if (data.newUserId) {
        const sid = onlineUsers.get(data.newUserId);
        if (sid) {
          const s = io.sockets.sockets.get(sid);
          if (s) s.join(data.conversationId);
        }
      }
    });

    socket.on("conversation:new", (data) => {
      const sid = onlineUsers.get(data.userId);
      if (sid) {
        io.to(sid).emit("conversation:new", data.conversation);
        const s = io.sockets.sockets.get(sid);
        if (s && data.conversation?._id) s.join(data.conversation._id.toString());
      }
    });

    socket.on("disconnect", async () => {
      if (socket.userId) {
        onlineUsers.delete(socket.userId);
        try {
          await User.findByIdAndUpdate(socket.userId, {
            isOnline: false,
            lastSeen: Date.now(),
          });
        } catch (e) {}
        io.emit("users:online", Array.from(onlineUsers.keys()));
      }
      console.log(`🔌 Socket disconnected: ${socket.id}`);
    });
  });
};

module.exports = { initSocket, onlineUsers, getIO: () => global._io };


