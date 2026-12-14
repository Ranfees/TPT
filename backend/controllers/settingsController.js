const { getOrCreateSettings } = require("../models/Settings");

const getSettings = async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    res.status(200).json({
      success: true,
      settings,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const updateSettings = async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    const {
      businessName,
      businessSubtitle,
      currency,
      currencySymbol,
      timezone,
      productCategories,
      expenseCategories,
      lowStockDefaultLimit,
    } = req.body;

    if (businessName !== undefined) {
      if (!String(businessName).trim()) {
        return res.status(400).json({ success: false, message: "Business name cannot be empty" });
      }
      settings.businessName = String(businessName).trim();
    }

    if (businessSubtitle !== undefined) {
      settings.businessSubtitle = String(businessSubtitle).trim();
    }

    if (currency !== undefined) {
      settings.currency = String(currency).trim() || "INR";
    }

    if (currencySymbol !== undefined) {
      settings.currencySymbol = String(currencySymbol).trim() || "₹";
    }

    if (timezone !== undefined) {
      try {
        Intl.DateTimeFormat(undefined, { timeZone: timezone });
        settings.timezone = timezone;
      } catch {
        return res.status(400).json({ success: false, message: "Invalid timezone identifier" });
      }
    }

    if (Array.isArray(productCategories)) {
      const cleaned = [...new Set(productCategories.map((c) => String(c).trim()).filter(Boolean))];
      if (cleaned.length === 0) {
        return res.status(400).json({ success: false, message: "At least one product category is required" });
      }
      settings.productCategories = cleaned;
    }

    if (Array.isArray(expenseCategories)) {
      const cleaned = [...new Set(expenseCategories.map((c) => String(c).trim()).filter(Boolean))];
      if (cleaned.length === 0) {
        return res.status(400).json({ success: false, message: "At least one expense category is required" });
      }
      settings.expenseCategories = cleaned;
    }

    if (lowStockDefaultLimit !== undefined) {
      const limitNum = Number(lowStockDefaultLimit);
      if (Number.isNaN(limitNum) || limitNum < 0) {
        return res.status(400).json({ success: false, message: "Invalid low stock default limit" });
      }
      settings.lowStockDefaultLimit = limitNum;
    }

    await settings.save();

    res.status(200).json({
      success: true,
      message: "Settings updated successfully",
      settings,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  getSettings,
  updateSettings,
};
