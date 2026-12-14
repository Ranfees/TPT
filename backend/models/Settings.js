const mongoose = require("mongoose");

const DEFAULT_PRODUCT_CATEGORIES = [
  "Bakery",
  "Chocolate",
  "Snacks",
  "Coolbar",
  "Fruits",
  "Milk",
  "Biscuits",
  "Other",
];

const DEFAULT_EXPENSE_CATEGORIES = [
  "Salary",
  "Rent",
  "Electricity",
  "Transportation",
  "Maintenance",
  "Packaging",
  "Other",
];

const settingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      unique: true,
      default: "default",
    },
    businessName: {
      type: String,
      required: true,
      trim: true,
      default: "Thanal Bakery & Coolbar",
    },
    businessSubtitle: {
      type: String,
      trim: true,
      default: "Bakery & Coolbar • Kerala, India",
    },
    currency: {
      type: String,
      trim: true,
      default: "INR",
    },
    currencySymbol: {
      type: String,
      trim: true,
      default: "₹",
    },
    timezone: {
      type: String,
      trim: true,
      default: "Asia/Kolkata",
    },
    productCategories: {
      type: [String],
      default: DEFAULT_PRODUCT_CATEGORIES,
    },
    expenseCategories: {
      type: [String],
      default: DEFAULT_EXPENSE_CATEGORIES,
    },
    lowStockDefaultLimit: {
      type: Number,
      min: 0,
      default: 5,
    },
  },
  { timestamps: true }
);

const Settings = mongoose.model("Settings", settingsSchema);

const getOrCreateSettings = async () => {
  let settings = await Settings.findOne({ key: "default" });
  if (!settings) {
    settings = await Settings.create({ key: "default" });
  }
  return settings;
};

module.exports = {
  Settings,
  getOrCreateSettings,
  DEFAULT_PRODUCT_CATEGORIES,
  DEFAULT_EXPENSE_CATEGORIES,
};
