const express = require("express");
const { getSettings, updateSettings } = require("../controllers/settingsController");
const { protect, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", protect, getSettings);
router.put("/", protect, requireAdmin, updateSettings);

module.exports = router;
