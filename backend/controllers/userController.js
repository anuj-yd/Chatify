const User = require("../models/User");

// @desc    Search users
// @route   GET /api/users/search?q=name
const searchUsers = async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q) return res.status(200).json({ success: true, users: [] });

    const users = await User.find({
      _id: { $ne: req.user._id },
      $or: [
        { name: { $regex: q, $options: "i" } },
        { email: { $regex: q, $options: "i" } },
      ],
    }).select("name email avatar isOnline lastSeen bio publicKey").limit(20);

    res.status(200).json({ success: true, users });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user by ID
// @route   GET /api/users/:id
const getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select(
      "name email avatar isOnline lastSeen bio friends privacy publicKey"
    );
    if (user && user.privacy?.lastSeen === "nobody") {
      user.lastSeen = undefined; // hide from response
    }
    if (!user) return res.status(404).json({ message: "User not found" });
    res.status(200).json({ success: true, user });
  } catch (error) {
    next(error);
  }
};

// @desc    Send friend request
// @route   POST /api/users/friend-request/:id
const sendFriendRequest = async (req, res, next) => {
  try {
    const toUser = await User.findById(req.params.id);
    if (!toUser) return res.status(404).json({ message: "User not found" });

    const alreadySent = toUser.friendRequests.some(
      (r) => r.from.toString() === req.user._id.toString()
    );
    if (alreadySent) {
      return res.status(400).json({ message: "Friend request already sent" });
    }

    toUser.friendRequests.push({ from: req.user._id });
    await toUser.save();

    res.status(200).json({ success: true, message: "Friend request sent" });
  } catch (error) {
    next(error);
  }
};

// @desc    Accept / reject friend request
// @route   PUT /api/users/friend-request/:requestId
const respondFriendRequest = async (req, res, next) => {
  try {
    const { status } = req.body; // "accepted" or "rejected"
    const user = await User.findById(req.user._id);

    const request = user.friendRequests.id(req.params.requestId);
    if (!request) return res.status(404).json({ message: "Request not found" });

    request.status = status;

    if (status === "accepted") {
      user.friends.push(request.from);
      await User.findByIdAndUpdate(request.from, {
        $push: { friends: req.user._id },
      });
    }

    await user.save();
    res.status(200).json({ success: true, message: `Request ${status}` });
  } catch (error) {
    next(error);
  }
};

// @desc    Get friends list
// @route   GET /api/users/friends
const getFriends = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).populate(
      "friends",
      "name email avatar isOnline lastSeen bio"
    );
    res.status(200).json({ success: true, friends: user.friends });
  } catch (error) {
    next(error);
  }
};

// @desc    Block a user
// @route   POST /api/users/:id/block
const blockUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user.blockedUsers.includes(req.params.id)) {
      user.blockedUsers.push(req.params.id);
      await user.save();
    }
    res.status(200).json({ success: true, message: "User blocked" });
  } catch (error) {
    next(error);
  }
};

// @desc    Unblock a user
// @route   DELETE /api/users/:id/block
const unblockUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    user.blockedUsers = user.blockedUsers.filter((id) => id.toString() !== req.params.id);
    await user.save();
    res.status(200).json({ success: true, message: "User unblocked" });
  } catch (error) {
    next(error);
  }
};

// @desc    Get blocked users
// @route   GET /api/users/blocked
const getBlockedUsers = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).populate(
      "blockedUsers",
      "name email avatar"
    );
    res.status(200).json({ success: true, blockedUsers: user.blockedUsers });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  searchUsers,
  getUserById,
  sendFriendRequest,
  respondFriendRequest,
  getFriends,
  blockUser,
  unblockUser,
  getBlockedUsers,
};
