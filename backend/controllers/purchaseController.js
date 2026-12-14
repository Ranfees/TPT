const Purchase = require("../models/Purchase");
const Product = require("../models/Product");
const InventoryMovement = require("../models/InventoryMovement");
const { getOrCreateSettings } = require("../models/Settings");
const { resolveDateRange, formatDateInTZ } = require("../utils/dateRange");
const { runInTransaction, round2, round4 } = require("../utils/transaction");

const makeDocNumber = (prefix, date, timeZone) => {
  const ymd = formatDateInTZ(date || new Date(), timeZone).replace(/-/g, "");
  const rand = Date.now().toString(36).slice(-4).toUpperCase() + Math.floor(10 + Math.random() * 89);
  return `${prefix}-${ymd}-${rand}`;
};

const computePaymentStatus = (totalAmount, paidAmount, requestedStatus) => {
  if (paidAmount >= totalAmount && totalAmount >= 0) return "paid";
  if (paidAmount > 0 && paidAmount < totalAmount) return "partial";
  if (requestedStatus && ["paid", "partial", "pending"].includes(requestedStatus)) {
    return requestedStatus;
  }
  return "pending";
};

const applyPurchaseItems = async ({ items, purchaseId, purchaseDate, userId, movementType, notePrefix, session }) => {
  const opts = session ? { session } : {};
  const processedItems = [];
  let totalAmount = 0;

  for (const raw of items) {
    const qty = Number(raw.quantity);
    const price = Number(raw.purchasePrice);
    if (!raw.productId || Number.isNaN(qty) || qty <= 0 || Number.isNaN(price) || price < 0) {
      const err = new Error("Each purchase item requires a valid product, positive quantity, and non-negative price");
      err.statusCode = 400;
      throw err;
    }

    const product = await Product.findById(raw.productId).session(session);
    if (!product || !product.isActive) {
      const err = new Error("Selected product is not found or inactive");
      err.statusCode = 404;
      throw err;
    }

    const oldStock = Math.max(0, product.currentStock || 0);
    const oldAvgCost = product.buyPrice || 0;
    const newStock = round4(oldStock + qty);
    const newAvgCost =
      newStock > 0 ? round4((oldStock * oldAvgCost + qty * price) / newStock) : round4(price);
    const lineTotal = round2(qty * price);

    product.currentStock = newStock;
    product.buyPrice = newAvgCost;
    product.lastPurchasePrice = round4(price);
    await product.save({ session });

    await InventoryMovement.create(
      [
        {
          product: product._id,
          productName: product.name,
          unit: product.unit,
          type: movementType,
          quantityChange: round4(qty),
          previousStock: oldStock,
          newStock,
          unitCost: round4(price),
          totalValue: lineTotal,
          referenceType: "Purchase",
          referenceId: purchaseId,
          note: notePrefix,
          movementDate: purchaseDate,
          createdBy: userId || null,
        },
      ],
      opts
    );

    processedItems.push({
      product: product._id,
      productName: product.name,
      category: product.category,
      unit: product.unit,
      quantity: round4(qty),
      purchasePrice: round4(price),
      lineTotal,
    });
    totalAmount = round2(totalAmount + lineTotal);
  }

  return { processedItems, totalAmount };
};

const reversePurchaseItems = async ({ purchase, userId, movementType, notePrefix, session }) => {
  const opts = session ? { session } : {};
  for (const item of purchase.items) {
    const product = await Product.findById(item.product).session(session);
    if (!product) continue;

    const currentStock = product.currentStock || 0;
    if (currentStock < item.quantity) {
      const err = new Error(
        `Cannot reverse purchase for ${product.name}: current stock (${currentStock} ${product.unit}) is less than purchased quantity (${item.quantity} ${product.unit}) because some units were already sold.`
      );
      err.statusCode = 400;
      throw err;
    }

    const newStock = round4(currentStock - item.quantity);
    let newAvgCost = product.buyPrice || 0;
    if (newStock > 0) {
      const remainingCost = currentStock * (product.buyPrice || 0) - item.quantity * item.purchasePrice;
      if (remainingCost >= 0) {
        newAvgCost = round4(remainingCost / newStock);
      }
    }

    product.currentStock = newStock;
    product.buyPrice = newAvgCost;
    await product.save({ session });

    await InventoryMovement.create(
      [
        {
          product: product._id,
          productName: product.name,
          unit: product.unit,
          type: movementType,
          quantityChange: -round4(item.quantity),
          previousStock: currentStock,
          newStock,
          unitCost: item.purchasePrice,
          totalValue: item.lineTotal,
          referenceType: "Purchase",
          referenceId: purchase._id,
          note: `${notePrefix} (${purchase.purchaseNumber})`,
          movementDate: new Date(),
          createdBy: userId || null,
        },
      ],
      opts
    );
  }
};

const createPurchase = async (req, res) => {
  try {
    const {
      supplierName = "General Supplier",
      supplierPhone = "",
      invoiceNumber = "",
      purchaseDate,
      items,
      paidAmount,
      paymentStatus,
      paymentMethod = "cash",
      notes = "",
      clientRequestId,
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "At least one purchase item is required" });
    }

    if (clientRequestId) {
      const existing = await Purchase.findOne({ clientRequestId });
      if (existing) {
        return res.status(200).json({
          success: true,
          message: "Purchase already recorded",
          purchase: existing,
          deduplicated: true,
        });
      }
    }

    const settings = await getOrCreateSettings();
    const effectiveDate = purchaseDate ? new Date(purchaseDate) : new Date();
    const purchaseNumber = makeDocNumber("PUR", effectiveDate, settings.timezone);

    const purchase = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const tempDoc = new Purchase({ purchaseNumber });
      const { processedItems, totalAmount } = await applyPurchaseItems({
        items,
        purchaseId: tempDoc._id,
        purchaseDate: effectiveDate,
        userId: req.user?._id,
        movementType: "purchase",
        notePrefix: `Purchase ${purchaseNumber} from ${String(supplierName || "General Supplier").trim()}`,
        session,
      });

      const resolvedPaid =
        paidAmount !== undefined && paidAmount !== ""
          ? round2(Math.min(Math.max(0, Number(paidAmount)), totalAmount))
          : paymentStatus === "pending"
            ? 0
            : totalAmount;

      const resolvedStatus = computePaymentStatus(totalAmount, resolvedPaid, paymentStatus);

      const [created] = await Purchase.create(
        [
          {
            _id: tempDoc._id,
            purchaseNumber,
            ...(clientRequestId ? { clientRequestId } : {}),
            supplierName: String(supplierName || "General Supplier").trim(),
            supplierPhone: String(supplierPhone || "").trim(),
            invoiceNumber: String(invoiceNumber || "").trim(),
            purchaseDate: effectiveDate,
            items: processedItems,
            totalAmount,
            paidAmount: resolvedPaid,
            paymentStatus: resolvedStatus,
            paymentMethod,
            notes: String(notes || "").trim(),
            createdBy: req.user?._id || null,
          },
        ],
        opts
      );

      return created;
    });

    res.status(201).json({
      success: true,
      message: "Purchase recorded and inventory updated",
      purchase,
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({
      success: false,
      message: error.message,
    });
  }
};

const getPurchases = async (req, res) => {
  try {
    const { search, paymentStatus, startDate, endDate, productId } = req.query;
    const settings = await getOrCreateSettings();
    const query = {};

    if (paymentStatus && paymentStatus !== "all") {
      query.paymentStatus = paymentStatus;
    }
    if (productId && productId !== "all") {
      query["items.product"] = productId;
    }
    if (startDate || endDate) {
      const range = resolveDateRange({ startDate, endDate, timeZone: settings.timezone });
      query.purchaseDate = { $gte: range.start, $lte: range.end };
    }
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [
        { purchaseNumber: regex },
        { supplierName: regex },
        { invoiceNumber: regex },
        { "items.productName": regex },
      ];
    }

    const purchases = await Purchase.find(query).sort({ purchaseDate: -1, createdAt: -1 }).lean();

    const summary = purchases.reduce(
      (acc, p) => {
        acc.totalAmount = round2(acc.totalAmount + (p.totalAmount || 0));
        acc.totalPaid = round2(acc.totalPaid + (p.paidAmount || 0));
        acc.totalPending = round2(acc.totalPending + Math.max(0, (p.totalAmount || 0) - (p.paidAmount || 0)));
        return acc;
      },
      { count: purchases.length, totalAmount: 0, totalPaid: 0, totalPending: 0 }
    );

    res.status(200).json({
      success: true,
      summary,
      purchases,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getPurchase = async (req, res) => {
  try {
    const purchase = await Purchase.findById(req.params.id).lean();
    if (!purchase) {
      return res.status(404).json({ success: false, message: "Purchase not found" });
    }
    res.status(200).json({ success: true, purchase });
  } catch {
    res.status(400).json({ success: false, message: "Invalid purchase ID" });
  }
};

const updatePurchase = async (req, res) => {
  try {
    const {
      supplierName,
      supplierPhone,
      invoiceNumber,
      purchaseDate,
      items,
      paidAmount,
      paymentStatus,
      paymentMethod,
      notes,
    } = req.body;

    const updated = await runInTransaction(async (session) => {
      const purchase = await Purchase.findById(req.params.id).session(session);
      if (!purchase) {
        const err = new Error("Purchase not found");
        err.statusCode = 404;
        throw err;
      }

      if (Array.isArray(items) && items.length > 0) {
        await reversePurchaseItems({
          purchase,
          userId: req.user?._id,
          movementType: "purchase_edit",
          notePrefix: "Reversed for purchase edit",
          session,
        });

        const effectiveDate = purchaseDate ? new Date(purchaseDate) : purchase.purchaseDate;
        const { processedItems, totalAmount } = await applyPurchaseItems({
          items,
          purchaseId: purchase._id,
          purchaseDate: effectiveDate,
          userId: req.user?._id,
          movementType: "purchase_edit",
          notePrefix: `Updated purchase ${purchase.purchaseNumber}`,
          session,
        });

        purchase.items = processedItems;
        purchase.totalAmount = totalAmount;
      }

      if (supplierName !== undefined) purchase.supplierName = String(supplierName).trim() || "General Supplier";
      if (supplierPhone !== undefined) purchase.supplierPhone = String(supplierPhone).trim();
      if (invoiceNumber !== undefined) purchase.invoiceNumber = String(invoiceNumber).trim();
      if (purchaseDate !== undefined) purchase.purchaseDate = new Date(purchaseDate);
      if (paymentMethod !== undefined) purchase.paymentMethod = paymentMethod;
      if (notes !== undefined) purchase.notes = String(notes).trim();

      const nextPaid =
        paidAmount !== undefined && paidAmount !== ""
          ? round2(Math.min(Math.max(0, Number(paidAmount)), purchase.totalAmount))
          : paymentStatus === "paid"
            ? purchase.totalAmount
            : paymentStatus === "pending"
              ? 0
              : Math.min(purchase.paidAmount, purchase.totalAmount);

      purchase.paidAmount = nextPaid;
      purchase.paymentStatus = computePaymentStatus(purchase.totalAmount, nextPaid, paymentStatus);

      await purchase.save({ session });
      return purchase;
    });

    res.status(200).json({
      success: true,
      message: "Purchase updated safely",
      purchase: updated,
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({
      success: false,
      message: error.message,
    });
  }
};

const deletePurchase = async (req, res) => {
  try {
    await runInTransaction(async (session) => {
      const purchase = await Purchase.findById(req.params.id).session(session);
      if (!purchase) {
        const err = new Error("Purchase not found");
        err.statusCode = 404;
        throw err;
      }

      await reversePurchaseItems({
        purchase,
        userId: req.user?._id,
        movementType: "purchase_delete",
        notePrefix: "Deleted purchase",
        session,
      });

      await Purchase.deleteOne({ _id: purchase._id }).session(session);
    });

    res.status(200).json({
      success: true,
      message: "Purchase deleted and stock reversed safely",
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  createPurchase,
  getPurchases,
  getPurchase,
  updatePurchase,
  deletePurchase,
};
