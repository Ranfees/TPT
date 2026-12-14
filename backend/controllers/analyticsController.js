const Product = require("../models/Product");
const Sale = require("../models/Sale");
const Purchase = require("../models/Purchase");
const Expense = require("../models/Expense");
const { getOrCreateSettings } = require("../models/Settings");
const {
  formatDateInTZ,
  resolveDateRange,
  getWeekKeyInTZ,
  getMonthKeyInTZ,
  getYearKeyInTZ,
} = require("../utils/dateRange");
const { round2, round4 } = require("../utils/transaction");

const buildSeries = (sales, purchases, expenses, timeZone, bucketFn) => {
  const map = new Map();

  const ensureBucket = (key) => {
    if (!map.has(key)) {
      map.set(key, {
        key,
        sales: 0,
        cogs: 0,
        grossProfit: 0,
        expenses: 0,
        netProfit: 0,
        purchases: 0,
        salesCount: 0,
      });
    }
    return map.get(key);
  };

  for (const s of sales) {
    const b = ensureBucket(bucketFn(s.saleDate, timeZone));
    b.sales = round2(b.sales + (s.totalAmount || 0));
    b.cogs = round2(b.cogs + (s.totalCost || 0));
    b.grossProfit = round2(b.sales - b.cogs);
    b.netProfit = round2(b.grossProfit - b.expenses);
    b.salesCount += 1;
  }

  for (const p of purchases) {
    const b = ensureBucket(bucketFn(p.purchaseDate, timeZone));
    b.purchases = round2(b.purchases + (p.totalAmount || 0));
  }

  for (const e of expenses) {
    const b = ensureBucket(bucketFn(e.expenseDate, timeZone));
    b.expenses = round2(b.expenses + (e.amount || 0));
    b.netProfit = round2(b.grossProfit - b.expenses);
  }

  return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
};

const summarizePeriod = (sales, purchases, expenses) => {
  const revenue = round2(sales.reduce((sum, s) => sum + (s.totalAmount || 0), 0));
  const cogs = round2(sales.reduce((sum, s) => sum + (s.totalCost || 0), 0));
  const grossProfit = round2(revenue - cogs);
  const operatingExpenses = round2(expenses.reduce((sum, e) => sum + (e.amount || 0), 0));
  const netProfit = round2(grossProfit - operatingExpenses);
  const purchasesTotal = round2(purchases.reduce((sum, p) => sum + (p.totalAmount || 0), 0));
  const grossMarginPct = revenue > 0 ? round2((grossProfit / revenue) * 100) : 0;
  const netMarginPct = revenue > 0 ? round2((netProfit / revenue) * 100) : 0;

  return {
    revenue,
    sales: revenue,
    cogs,
    grossProfit,
    operatingExpenses,
    expenses: operatingExpenses,
    netProfit,
    purchases: purchasesTotal,
    purchasesTotal,
    grossMarginPct,
    netMarginPct,
    salesCount: sales.length,
    purchasesCount: purchases.length,
    expensesCount: expenses.length,
  };
};

const aggregateProductAndCategory = (sales) => {
  const productMap = new Map();
  const categoryMap = new Map();

  for (const sale of sales) {
    for (const item of sale.items || []) {
      const pid = String(item.product);
      if (!productMap.has(pid)) {
        productMap.set(pid, {
          productId: pid,
          name: item.productName,
          category: item.category || "Other",
          unit: item.unit,
          quantitySold: 0,
          revenue: 0,
          cost: 0,
          profit: 0,
        });
      }
      const pEntry = productMap.get(pid);
      pEntry.quantitySold = round4(pEntry.quantitySold + (item.quantity || 0));
      pEntry.revenue = round2(pEntry.revenue + (item.lineTotal || 0));
      pEntry.cost = round2(pEntry.cost + (item.lineCost || 0));
      pEntry.profit = round2(pEntry.revenue - pEntry.cost);

      const cat = item.category || "Other";
      if (!categoryMap.has(cat)) {
        categoryMap.set(cat, {
          category: cat,
          revenue: 0,
          cost: 0,
          profit: 0,
          unitsSold: 0,
        });
      }
      const cEntry = categoryMap.get(cat);
      cEntry.revenue = round2(cEntry.revenue + (item.lineTotal || 0));
      cEntry.cost = round2(cEntry.cost + (item.lineCost || 0));
      cEntry.profit = round2(cEntry.revenue - cEntry.cost);
      cEntry.unitsSold = round4(cEntry.unitsSold + (item.quantity || 0));
    }
  }

  const productPerformance = Array.from(productMap.values())
    .map((p) => ({
      ...p,
      marginPct: p.revenue > 0 ? round2((p.profit / p.revenue) * 100) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const categorySales = Array.from(categoryMap.values())
    .map((c) => ({
      ...c,
      marginPct: c.revenue > 0 ? round2((c.profit / c.revenue) * 100) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  return { productPerformance, categorySales };
};

const getDashboardData = async (req, res) => {
  try {
    const { preset = "month", startDate, endDate } = req.query;
    const settings = await getOrCreateSettings();
    const tz = settings.timezone || "Asia/Kolkata";

    const todayRange = resolveDateRange({ preset: "today", timeZone: tz });
    const periodRange = resolveDateRange({ preset, startDate, endDate, timeZone: tz });
    // Trend window for daily/weekly/monthly charts (at least last 30 days for trends if preset is today/yesterday)
    const trendRange =
      preset === "today" || preset === "yesterday"
        ? resolveDateRange({ preset: "last30", timeZone: tz })
        : periodRange;
    const yearlyTrendRange = resolveDateRange({ preset: "year", timeZone: tz });

    const [
      todaySales,
      todayPurchases,
      todayExpenses,
      periodSales,
      periodPurchases,
      periodExpenses,
      trendSales,
      trendPurchases,
      trendExpenses,
      yearSales,
      yearPurchases,
      yearExpenses,
      activeProducts,
      recentSales,
      recentPurchases,
      recentExpenses,
    ] = await Promise.all([
      Sale.find({ saleDate: { $gte: todayRange.start, $lte: todayRange.end } }).lean(),
      Purchase.find({ purchaseDate: { $gte: todayRange.start, $lte: todayRange.end } }).lean(),
      Expense.find({ expenseDate: { $gte: todayRange.start, $lte: todayRange.end } }).lean(),
      Sale.find({ saleDate: { $gte: periodRange.start, $lte: periodRange.end } }).lean(),
      Purchase.find({ purchaseDate: { $gte: periodRange.start, $lte: periodRange.end } }).lean(),
      Expense.find({ expenseDate: { $gte: periodRange.start, $lte: periodRange.end } }).lean(),
      Sale.find({ saleDate: { $gte: trendRange.start, $lte: trendRange.end } }).lean(),
      Purchase.find({ purchaseDate: { $gte: trendRange.start, $lte: trendRange.end } }).lean(),
      Expense.find({ expenseDate: { $gte: trendRange.start, $lte: trendRange.end } }).lean(),
      Sale.find({ saleDate: { $gte: yearlyTrendRange.start, $lte: yearlyTrendRange.end } }).lean(),
      Purchase.find({ purchaseDate: { $gte: yearlyTrendRange.start, $lte: yearlyTrendRange.end } }).lean(),
      Expense.find({ expenseDate: { $gte: yearlyTrendRange.start, $lte: yearlyTrendRange.end } }).lean(),
      Product.find({ isActive: true }).lean(),
      Sale.find().sort({ saleDate: -1, createdAt: -1 }).limit(8).lean(),
      Purchase.find().sort({ purchaseDate: -1, createdAt: -1 }).limit(8).lean(),
      Expense.find().sort({ expenseDate: -1, createdAt: -1 }).limit(8).lean(),
    ]);

    const todaySummary = summarizePeriod(todaySales, todayPurchases, todayExpenses);
    const periodSummary = summarizePeriod(periodSales, periodPurchases, periodExpenses);

    let inventoryValue = 0;
    let retailValue = 0;
    const lowStockProducts = [];
    let outOfStockCount = 0;
    let lowStockCount = 0;

    for (const p of activeProducts) {
      inventoryValue += (p.currentStock || 0) * (p.buyPrice || 0);
      retailValue += (p.currentStock || 0) * (p.sellPrice || 0);
      if (p.currentStock <= 0) {
        outOfStockCount += 1;
        lowStockProducts.push({ ...p, stockStatus: "out_of_stock" });
      } else if (p.currentStock <= p.lowStockLimit) {
        lowStockCount += 1;
        lowStockProducts.push({ ...p, stockStatus: "low_stock" });
      }
    }

    lowStockProducts.sort((a, b) => a.currentStock - b.currentStock);

    const { productPerformance, categorySales } = aggregateProductAndCategory(periodSales);

    const recentTransactions = [
      ...recentSales.map((s) => ({
        id: s._id,
        type: "sale",
        reference: s.saleNumber,
        title: `Sale to ${s.customerName || "Walk-in Customer"}`,
        subtitle: `${(s.items || []).length} item(s) • ${s.paymentMethod.toUpperCase()}`,
        amount: s.totalAmount,
        profit: s.grossProfit,
        date: s.saleDate,
      })),
      ...recentPurchases.map((p) => ({
        id: p._id,
        type: "purchase",
        reference: p.purchaseNumber,
        title: `Purchase from ${p.supplierName || "Supplier"}`,
        subtitle: `${(p.items || []).length} item(s) • ${p.paymentStatus}`,
        amount: p.totalAmount,
        date: p.purchaseDate,
      })),
      ...recentExpenses.map((e) => ({
        id: e._id,
        type: "expense",
        reference: e.category,
        title: e.title,
        subtitle: e.paidTo ? `Paid to ${e.paidTo}` : e.paymentMethod.toUpperCase(),
        amount: e.amount,
        date: e.expenseDate,
      })),
    ]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 12);

    const dailySeries = buildSeries(trendSales, trendPurchases, trendExpenses, tz, formatDateInTZ);
    const weeklySeries = buildSeries(yearSales, yearPurchases, yearExpenses, tz, getWeekKeyInTZ).slice(-12);
    const monthlySeries = buildSeries(yearSales, yearPurchases, yearExpenses, tz, getMonthKeyInTZ);

    res.status(200).json({
      success: true,
      range: {
        preset,
        startYMD: periodRange.startYMD,
        endYMD: periodRange.endYMD,
        timezone: tz,
      },
      today: todaySummary,
      period: periodSummary,
      inventory: {
        totalProducts: activeProducts.length,
        inventoryValue: round2(inventoryValue),
        retailValue: round2(retailValue),
        lowStockCount,
        outOfStockCount,
        lowStockProducts: lowStockProducts.slice(0, 10),
      },
      topSellingProducts: productPerformance.slice(0, 8),
      recentTransactions,
      charts: {
        dailySeries,
        weeklySeries,
        monthlySeries,
        categorySales,
        productPerformance: productPerformance.slice(0, 10),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getProfitLoss = async (req, res) => {
  try {
    const { granularity = "monthly", preset = "year", startDate, endDate } = req.query;
    const settings = await getOrCreateSettings();
    const tz = settings.timezone || "Asia/Kolkata";
    const range = resolveDateRange({ preset, startDate, endDate, timeZone: tz });

    const [sales, purchases, expenses, activeProducts] = await Promise.all([
      Sale.find({ saleDate: { $gte: range.start, $lte: range.end } }).lean(),
      Purchase.find({ purchaseDate: { $gte: range.start, $lte: range.end } }).lean(),
      Expense.find({ expenseDate: { $gte: range.start, $lte: range.end } }).lean(),
      Product.find({ isActive: true }).lean(),
    ]);

    const summary = summarizePeriod(sales, purchases, expenses);
    const inventoryValuation = round2(
      activeProducts.reduce((sum, p) => sum + (p.currentStock || 0) * (p.buyPrice || 0), 0)
    );

    const bucketFn =
      granularity === "daily"
        ? formatDateInTZ
        : granularity === "weekly"
          ? getWeekKeyInTZ
          : granularity === "yearly"
            ? getYearKeyInTZ
            : getMonthKeyInTZ;

    const periods = buildSeries(sales, purchases, expenses, tz, bucketFn).map((row) => ({
      ...row,
      revenue: row.sales,
      operatingExpenses: row.expenses,
      purchasesTotal: row.purchases,
      grossMarginPct: row.sales > 0 ? round2((row.grossProfit / row.sales) * 100) : 0,
      netMarginPct: row.sales > 0 ? round2((row.netProfit / row.sales) * 100) : 0,
    }));

    const expenseMap = new Map();
    for (const exp of expenses) {
      expenseMap.set(exp.category, round2((expenseMap.get(exp.category) || 0) + (exp.amount || 0)));
    }
    const expenseBreakdown = Array.from(expenseMap.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        sharePct: summary.operatingExpenses > 0 ? round2((amount / summary.operatingExpenses) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    const { categorySales } = aggregateProductAndCategory(sales);

    res.status(200).json({
      success: true,
      granularity,
      range: { startYMD: range.startYMD, endYMD: range.endYMD, timezone: tz },
      summary: {
        ...summary,
        inventoryValuation,
      },
      periods,
      expenseBreakdown,
      categoryProfitability: categorySales,
      accountingRules: {
        method: "Weighted-Average Cost (COGS snapshotted at sale time)",
        formula: "Revenue - COGS = Gross Profit; Gross Profit - Operating Expenses = Net Profit",
        note: "Inventory purchases increase asset inventory value and update weighted-average unit cost. They are recognized as COGS only when products are sold, preventing double counting.",
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const toCSV = (headers, rows) => {
  const escape = (val) => {
    const str = val === null || val === undefined ? "" : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map((h) => escape(h.label)).join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escape(row[h.key])).join(","));
  }
  return lines.join("\r\n");
};

const getReport = async (req, res) => {
  try {
    const { type } = req.params;
    const { period = "month", startDate, endDate, format = "json" } = req.query;
    const settings = await getOrCreateSettings();
    const tz = settings.timezone || "Asia/Kolkata";

    const presetMap = {
      daily: "today",
      weekly: "week",
      monthly: "month",
      yearly: "year",
    };
    const preset = presetMap[period] || period || "month";
    const range = resolveDateRange({ preset, startDate, endDate, timeZone: tz });

    let columns = [];
    let rows = [];
    let summary = {};

    if (type === "sales") {
      const sales = await Sale.find({ saleDate: { $gte: range.start, $lte: range.end } })
        .sort({ saleDate: -1 })
        .lean();
      columns = [
        { key: "saleNumber", label: "Sale #" },
        { key: "date", label: "Date" },
        { key: "customerName", label: "Customer" },
        { key: "itemsSummary", label: "Items" },
        { key: "paymentMethod", label: "Payment" },
        { key: "totalAmount", label: "Revenue" },
        { key: "totalCost", label: "COGS" },
        { key: "grossProfit", label: "Gross Profit" },
      ];
      rows = sales.map((s) => ({
        saleNumber: s.saleNumber,
        date: formatDateInTZ(s.saleDate, tz),
        customerName: s.customerName,
        itemsSummary: (s.items || []).map((i) => `${i.productName} (${i.quantity} ${i.unit})`).join("; "),
        paymentMethod: s.paymentMethod,
        totalAmount: s.totalAmount,
        totalCost: s.totalCost,
        grossProfit: s.grossProfit,
      }));
      summary = summarizePeriod(sales, [], []);
    } else if (type === "purchases") {
      const purchases = await Purchase.find({ purchaseDate: { $gte: range.start, $lte: range.end } })
        .sort({ purchaseDate: -1 })
        .lean();
      columns = [
        { key: "purchaseNumber", label: "Purchase #" },
        { key: "date", label: "Date" },
        { key: "supplierName", label: "Supplier" },
        { key: "itemsSummary", label: "Items" },
        { key: "paymentStatus", label: "Status" },
        { key: "totalAmount", label: "Total Amount" },
        { key: "paidAmount", label: "Paid Amount" },
      ];
      rows = purchases.map((p) => ({
        purchaseNumber: p.purchaseNumber,
        date: formatDateInTZ(p.purchaseDate, tz),
        supplierName: p.supplierName,
        itemsSummary: (p.items || []).map((i) => `${i.productName} (${i.quantity} ${i.unit} @ ${i.purchasePrice})`).join("; "),
        paymentStatus: p.paymentStatus,
        totalAmount: p.totalAmount,
        paidAmount: p.paidAmount,
      }));
      summary = {
        count: purchases.length,
        totalAmount: round2(purchases.reduce((s, p) => s + (p.totalAmount || 0), 0)),
        paidAmount: round2(purchases.reduce((s, p) => s + (p.paidAmount || 0), 0)),
      };
    } else if (type === "expenses") {
      const expenses = await Expense.find({ expenseDate: { $gte: range.start, $lte: range.end } })
        .sort({ expenseDate: -1 })
        .lean();
      columns = [
        { key: "date", label: "Date" },
        { key: "title", label: "Title" },
        { key: "category", label: "Category" },
        { key: "paidTo", label: "Paid To" },
        { key: "paymentMethod", label: "Method" },
        { key: "amount", label: "Amount" },
      ];
      rows = expenses.map((e) => ({
        date: formatDateInTZ(e.expenseDate, tz),
        title: e.title,
        category: e.category,
        paidTo: e.paidTo || "-",
        paymentMethod: e.paymentMethod,
        amount: e.amount,
      }));
      summary = {
        count: expenses.length,
        totalAmount: round2(expenses.reduce((s, e) => s + (e.amount || 0), 0)),
      };
    } else if (type === "inventory") {
      const products = await Product.find({ isActive: true }).sort({ category: 1, name: 1 }).lean();
      columns = [
        { key: "name", label: "Product" },
        { key: "category", label: "Category" },
        { key: "unit", label: "Unit" },
        { key: "currentStock", label: "Current Stock" },
        { key: "lowStockLimit", label: "Min Stock" },
        { key: "buyPrice", label: "Avg Cost" },
        { key: "sellPrice", label: "Sell Price" },
        { key: "stockValue", label: "Stock Value" },
        { key: "status", label: "Status" },
      ];
      rows = products.map((p) => ({
        name: p.name,
        category: p.category,
        unit: p.unit,
        currentStock: p.currentStock,
        lowStockLimit: p.lowStockLimit,
        buyPrice: p.buyPrice,
        sellPrice: p.sellPrice,
        stockValue: round2((p.currentStock || 0) * (p.buyPrice || 0)),
        status: p.currentStock <= 0 ? "Out of Stock" : p.currentStock <= p.lowStockLimit ? "Low Stock" : "In Stock",
      }));
      summary = {
        totalProducts: products.length,
        totalStockValue: round2(rows.reduce((s, r) => s + r.stockValue, 0)),
        lowStockCount: rows.filter((r) => r.status === "Low Stock").length,
        outOfStockCount: rows.filter((r) => r.status === "Out of Stock").length,
      };
    } else if (type === "product-performance") {
      const sales = await Sale.find({ saleDate: { $gte: range.start, $lte: range.end } }).lean();
      const { productPerformance } = aggregateProductAndCategory(sales);
      columns = [
        { key: "name", label: "Product" },
        { key: "category", label: "Category" },
        { key: "unit", label: "Unit" },
        { key: "quantitySold", label: "Qty Sold" },
        { key: "revenue", label: "Revenue" },
        { key: "cost", label: "COGS" },
        { key: "profit", label: "Gross Profit" },
        { key: "marginPct", label: "Margin %" },
      ];
      rows = productPerformance;
      summary = summarizePeriod(sales, [], []);
    } else if (type === "profit-loss" || type === "summary") {
      const [sales, purchases, expenses] = await Promise.all([
        Sale.find({ saleDate: { $gte: range.start, $lte: range.end } }).lean(),
        Purchase.find({ purchaseDate: { $gte: range.start, $lte: range.end } }).lean(),
        Expense.find({ expenseDate: { $gte: range.start, $lte: range.end } }).lean(),
      ]);
      const bucketFn =
        period === "yearly" ? getMonthKeyInTZ : period === "weekly" || period === "daily" ? formatDateInTZ : formatDateInTZ;
      const series = buildSeries(sales, purchases, expenses, tz, bucketFn);
      columns = [
        { key: "key", label: "Period" },
        { key: "salesCount", label: "Sales Count" },
        { key: "sales", label: "Revenue" },
        { key: "cogs", label: "COGS" },
        { key: "grossProfit", label: "Gross Profit" },
        { key: "expenses", label: "Operating Expenses" },
        { key: "netProfit", label: "Net Profit" },
        { key: "purchases", label: "Stock Purchases" },
      ];
      rows = series;
      summary = summarizePeriod(sales, purchases, expenses);
    } else {
      return res.status(400).json({ success: false, message: "Unknown report type" });
    }

    if (format === "csv") {
      const csv = toCSV(columns, rows);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="tpt-${type}-${range.startYMD}-to-${range.endYMD}.csv"`);
      return res.status(200).send(csv);
    }

    res.status(200).json({
      success: true,
      type,
      range: { startYMD: range.startYMD, endYMD: range.endYMD, timezone: tz },
      summary,
      columns,
      rows,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getDashboardData,
  getProfitLoss,
  getReport,
};
