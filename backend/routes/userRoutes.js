const express = require("express");
const router = express.Router();
const {
  searchUsers,
  getUserById,
  sendFriendRequest,
  respondFriendRequest,
  getFriends,
  blockUser,
  unblockUser,
  getBlockedUsers,
} = require("../controllers/userController");
const { protect } = require("../middleware/authMiddleware");

router.use(protect);

router.get("/search", searchUsers);
router.get("/friends", getFriends);
router.get("/blocked", getBlockedUsers);
router.get("/:id", getUserById);
router.post("/friend-request/:id", sendFriendRequest);
router.put("/friend-request/:requestId", respondFriendRequest);
router.post("/:id/block", blockUser);
router.delete("/:id/block", unblockUser);

module.exports = router;
