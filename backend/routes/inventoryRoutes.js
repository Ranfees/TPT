const express = require("express");
const {
  getInventoryOverview,
  adjustStock,
  getMovements,
} = require("../controllers/inventoryController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect);

router.get("/", getInventoryOverview);
router.post("/adjust", adjustStock);
router.get("/movements", getMovements);

module.exports = router;
