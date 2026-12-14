const express = require("express");
const {
  createSale,
  getSales,
  getSale,
  updateSale,
  deleteSale,
} = require("../controllers/saleController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect);

router.post("/", createSale);
router.get("/", getSales);
router.get("/:id", getSale);
router.put("/:id", updateSale);
router.delete("/:id", deleteSale);

module.exports = router;
