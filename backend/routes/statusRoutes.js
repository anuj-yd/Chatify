const express = require("express");
const router  = express.Router();
const { protect } = require("../middleware/authMiddleware");
const {
  createStatus, getStatuses, viewStatus, deleteStatus, reactToStatus,
} = require("../controllers/statusController");

router.post  ("/",                 protect, createStatus);
router.get   ("/",                 protect, getStatuses);
router.post  ("/:statusId/view",   protect, viewStatus);
router.post  ("/:statusId/react",  protect, reactToStatus);
router.delete("/:statusId",        protect, deleteStatus);

module.exports = router;
