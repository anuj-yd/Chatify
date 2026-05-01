const express = require("express");
const router = express.Router();
const {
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
} = require("../controllers/conversationController");
const { protect } = require("../middleware/authMiddleware");

router.use(protect);

router.get("/", getConversations);
router.post("/", getOrCreateConversation);
router.post("/group", createGroupConversation);
router.put("/:id", updateGroup);
router.delete("/:id", deleteConversation);
router.post("/:id/pin/:messageId", togglePinMessage);
router.delete("/:id/leave", leaveGroup);
router.post("/:id/participants", addParticipant);
router.delete("/:id/participants/:userId", removeParticipant);
router.post("/:id/promote/:userId", promoteToAdmin);
router.delete("/:id/clear", clearChat);

module.exports = router;
