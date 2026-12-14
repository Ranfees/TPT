const Expense = require("../models/Expense");
const { getOrCreateSettings } = require("../models/Settings");
const { resolveDateRange, getMonthKeyInTZ } = require("../utils/dateRange");
const { round2 } = require("../utils/transaction");

const createExpense = async (req, res) => {
  try {
    const { title, category, amount, expenseDate, paymentMethod = "cash", paidTo = "", notes = "" } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: "Expense title is required" });
    }
    if (!category || !String(category).trim()) {
      return res.status(400).json({ success: false, message: "Expense category is required" });
    }
    const numericAmount = Number(amount);
    if (Number.isNaN(numericAmount) || numericAmount < 0) {
      return res.status(400).json({ success: false, message: "Valid non-negative amount is required" });
    }

    const expense = await Expense.create({
      title: String(title).trim(),
      category: String(category).trim(),
      amount: round2(numericAmount),
      expenseDate: expenseDate ? new Date(expenseDate) : new Date(),
      paymentMethod,
      paidTo: String(paidTo || "").trim(),
      notes: String(notes || "").trim(),
      createdBy: req.user?._id || null,
    });

    res.status(201).json({
      success: true,
      message: "Expense recorded successfully",
      expense,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

const getExpenses = async (req, res) => {
  try {
    const { search, category, startDate, endDate } = req.query;
    const settings = await getOrCreateSettings();
    const query = {};

    if (category && category !== "all") {
      query.category = category;
    }
    if (startDate || endDate) {
      const range = resolveDateRange({ startDate, endDate, timeZone: settings.timezone });
      query.expenseDate = { $gte: range.start, $lte: range.end };
    }
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ title: regex }, { category: regex }, { paidTo: regex }, { notes: regex }];
    }

    const expenses = await Expense.find(query).sort({ expenseDate: -1, createdAt: -1 }).lean();

    let totalAmount = 0;
    const byCategoryMap = new Map();
    const byMonthMap = new Map();

    for (const exp of expenses) {
      const amt = Number(exp.amount || 0);
      totalAmount = round2(totalAmount + amt);
      byCategoryMap.set(exp.category, round2((byCategoryMap.get(exp.category) || 0) + amt));
      const mKey = getMonthKeyInTZ(exp.expenseDate, settings.timezone);
      byMonthMap.set(mKey, round2((byMonthMap.get(mKey) || 0) + amt));
    }

    const categorySummary = Array.from(byCategoryMap.entries())
      .map(([name, total]) => ({ category: name, total }))
      .sort((a, b) => b.total - a.total);

    const monthlySummary = Array.from(byMonthMap.entries())
      .map(([month, total]) => ({ month, total }))
      .sort((a, b) => b.month.localeCompare(a.month));

    res.status(200).json({
      success: true,
      summary: {
        count: expenses.length,
        totalAmount,
      },
      categorySummary,
      monthlySummary,
      expenses,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const updateExpense = async (req, res) => {
  try {
    const { title, category, amount, expenseDate, paymentMethod, paidTo, notes } = req.body;
    const updates = {};

    if (title !== undefined) {
      if (!String(title).trim()) {
        return res.status(400).json({ success: false, message: "Expense title cannot be empty" });
      }
      updates.title = String(title).trim();
    }
    if (category !== undefined) {
      updates.category = String(category).trim();
    }
    if (amount !== undefined) {
      const numericAmount = Number(amount);
      if (Number.isNaN(numericAmount) || numericAmount < 0) {
        return res.status(400).json({ success: false, message: "Valid non-negative amount is required" });
      }
      updates.amount = round2(numericAmount);
    }
    if (expenseDate !== undefined) {
      updates.expenseDate = new Date(expenseDate);
    }
    if (paymentMethod !== undefined) {
      updates.paymentMethod = paymentMethod;
    }
    if (paidTo !== undefined) {
      updates.paidTo = String(paidTo).trim();
    }
    if (notes !== undefined) {
      updates.notes = String(notes).trim();
    }

    const expense = await Expense.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!expense) {
      return res.status(404).json({ success: false, message: "Expense not found" });
    }

    res.status(200).json({
      success: true,
      message: "Expense updated successfully",
      expense,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

const deleteExpense = async (req, res) => {
  try {
    const expense = await Expense.findByIdAndDelete(req.params.id);
    if (!expense) {
      return res.status(404).json({ success: false, message: "Expense not found" });
    }
    res.status(200).json({
      success: true,
      message: "Expense deleted successfully",
    });
  } catch {
    res.status(400).json({ success: false, message: "Invalid expense ID" });
  }
};

module.exports = {
  createExpense,
  getExpenses,
  updateExpense,
  deleteExpense,
};
