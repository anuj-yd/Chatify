const express = require("express");
const router = express.Router();
const {
  getMessages,
  sendMessage,
  sendVoiceMessage,
  deleteMessage,
  editMessage,
  reactToMessage,
  forwardMessage,
} = require("../controllers/messageController");
const { protect } = require("../middleware/authMiddleware");

router.use(protect);

router.get("/:conversationId", getMessages);
router.post("/", sendMessage);
router.post("/voice", sendVoiceMessage);
router.put("/:id", editMessage);
router.delete("/:id", deleteMessage);
router.post("/:id/react", reactToMessage);
router.post("/:id/forward", forwardMessage);

module.exports = router;
