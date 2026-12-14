const express = require("express");
const { getDashboardData, getProfitLoss, getReport } = require("../controllers/analyticsController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect);

router.get("/dashboard", getDashboardData);
router.get("/profit-loss", getProfitLoss);
router.get("/reports/:type", getReport);

module.exports = router;
