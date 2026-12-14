const Sale = require("../models/Sale");
const Product = require("../models/Product");
const InventoryMovement = require("../models/InventoryMovement");
const { getOrCreateSettings } = require("../models/Settings");
const { resolveDateRange, formatDateInTZ } = require("../utils/dateRange");
const { runInTransaction, round2, round4 } = require("../utils/transaction");

const makeSaleNumber = (date, timeZone) => {
  const ymd = formatDateInTZ(date || new Date(), timeZone).replace(/-/g, "");
  const rand = Date.now().toString(36).slice(-4).toUpperCase() + Math.floor(10 + Math.random() * 89);
  return `SAL-${ymd}-${rand}`;
};

const applySaleItems = async ({ items, saleId, saleDate, discount = 0, userId, movementType, notePrefix, session }) => {
  const opts = session ? { session } : {};
  const processedItems = [];
  let subtotal = 0;
  let totalCost = 0;

  for (const raw of items) {
    const qty = Number(raw.quantity);
    if (!raw.productId || Number.isNaN(qty) || qty <= 0) {
      const err = new Error("Each sale item must have a valid product and positive quantity");
      err.statusCode = 400;
      throw err;
    }

    const product = await Product.findById(raw.productId).session(session);
    if (!product || !product.isActive) {
      const err = new Error("Selected product is not found or inactive");
      err.statusCode = 404;
      throw err;
    }

    const previousStock = product.currentStock || 0;
    if (previousStock < qty) {
      const err = new Error(
        `Insufficient stock for ${product.name}. Available: ${previousStock} ${product.unit}, Requested: ${qty} ${product.unit}`
      );
      err.statusCode = 400;
      throw err;
    }

    const newStock = round4(previousStock - qty);
    const updatedProduct = await Product.findOneAndUpdate(
      { _id: product._id, currentStock: previousStock },
      { $set: { currentStock: newStock } },
      { new: true, session }
    );

    if (!updatedProduct) {
      const err = new Error(`Stock changed concurrently for ${product.name}. Please try again.`);
      err.statusCode = 409;
      throw err;
    }

    const sellingPrice =
      raw.sellingPrice !== undefined && raw.sellingPrice !== ""
        ? round4(Number(raw.sellingPrice))
        : round4(product.sellPrice);

    if (Number.isNaN(sellingPrice) || sellingPrice < 0) {
      const err = new Error(`Invalid selling price for ${product.name}`);
      err.statusCode = 400;
      throw err;
    }

    const costPrice = round4(product.buyPrice || 0);
    const lineTotal = round2(qty * sellingPrice);
    const lineCost = round2(qty * costPrice);
    const lineProfit = round2(lineTotal - lineCost);

    await InventoryMovement.create(
      [
        {
          product: product._id,
          productName: product.name,
          unit: product.unit,
          type: movementType,
          quantityChange: -round4(qty),
          previousStock,
          newStock,
          unitCost: costPrice,
          totalValue: lineCost,
          referenceType: "Sale",
          referenceId: saleId,
          note: notePrefix,
          movementDate: saleDate,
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
      sellingPrice,
      costPrice,
      lineTotal,
      lineCost,
      lineProfit,
    });

    subtotal = round2(subtotal + lineTotal);
    totalCost = round2(totalCost + lineCost);
  }

  const numericDiscount = Math.max(0, round2(Number(discount || 0)));
  if (numericDiscount > subtotal) {
    const err = new Error("Discount cannot exceed subtotal");
    err.statusCode = 400;
    throw err;
  }

  const totalAmount = round2(subtotal - numericDiscount);
  const grossProfit = round2(totalAmount - totalCost);

  return {
    processedItems,
    subtotal,
    discount: numericDiscount,
    totalAmount,
    totalCost,
    grossProfit,
  };
};

const restoreSaleItems = async ({ sale, userId, movementType, notePrefix, session }) => {
  const opts = session ? { session } : {};
  for (const item of sale.items) {
    const product = await Product.findById(item.product).session(session);
    if (!product) continue;

    const previousStock = product.currentStock || 0;
    const newStock = round4(previousStock + item.quantity);
    product.currentStock = newStock;
    await product.save({ session });

    await InventoryMovement.create(
      [
        {
          product: product._id,
          productName: product.name,
          unit: product.unit,
          type: movementType,
          quantityChange: round4(item.quantity),
          previousStock,
          newStock,
          unitCost: item.costPrice,
          totalValue: item.lineCost,
          referenceType: "Sale",
          referenceId: sale._id,
          note: `${notePrefix} (${sale.saleNumber})`,
          movementDate: new Date(),
          createdBy: userId || null,
        },
      ],
      opts
    );
  }
};

const createSale = async (req, res) => {
  try {
    const {
      saleDate,
      customerName = "Walk-in Customer",
      paymentMethod = "cash",
      discount = 0,
      items,
      notes = "",
      clientRequestId,
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "At least one product is required in a sale" });
    }

    if (clientRequestId) {
      const existing = await Sale.findOne({ clientRequestId });
      if (existing) {
        return res.status(200).json({
          success: true,
          message: "Sale already recorded",
          sale: existing,
          deduplicated: true,
        });
      }
    }

    const settings = await getOrCreateSettings();
    const effectiveDate = saleDate ? new Date(saleDate) : new Date();
    const saleNumber = makeSaleNumber(effectiveDate, settings.timezone);

    const sale = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const tempDoc = new Sale({ saleNumber });

      const calculated = await applySaleItems({
        items,
        saleId: tempDoc._id,
        saleDate: effectiveDate,
        discount,
        userId: req.user?._id,
        movementType: "sale",
        notePrefix: `Sale ${saleNumber}`,
        session,
      });

      const [created] = await Sale.create(
        [
          {
            _id: tempDoc._id,
            saleNumber,
            ...(clientRequestId ? { clientRequestId } : {}),
            saleDate: effectiveDate,
            customerName: String(customerName || "Walk-in Customer").trim(),
            paymentMethod,
            items: calculated.processedItems,
            subtotal: calculated.subtotal,
            discount: calculated.discount,
            totalAmount: calculated.totalAmount,
            totalCost: calculated.totalCost,
            grossProfit: calculated.grossProfit,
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
      message: "Sale recorded and inventory updated",
      sale,
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({
      success: false,
      message: error.message,
    });
  }
};

const getSales = async (req, res) => {
  try {
    const { search, paymentMethod, startDate, endDate, productId } = req.query;
    const settings = await getOrCreateSettings();
    const query = {};

    if (paymentMethod && paymentMethod !== "all") {
      query.paymentMethod = paymentMethod;
    }
    if (productId && productId !== "all") {
      query["items.product"] = productId;
    }
    if (startDate || endDate) {
      const range = resolveDateRange({ startDate, endDate, timeZone: settings.timezone });
      query.saleDate = { $gte: range.start, $lte: range.end };
    }
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [
        { saleNumber: regex },
        { customerName: regex },
        { "items.productName": regex },
      ];
    }

    const sales = await Sale.find(query).sort({ saleDate: -1, createdAt: -1 }).lean();

    const summary = sales.reduce(
      (acc, s) => {
        acc.totalRevenue = round2(acc.totalRevenue + (s.totalAmount || 0));
        acc.totalCost = round2(acc.totalCost + (s.totalCost || 0));
        acc.totalGrossProfit = round2(acc.totalGrossProfit + (s.grossProfit || 0));
        return acc;
      },
      { count: sales.length, totalRevenue: 0, totalCost: 0, totalGrossProfit: 0 }
    );

    res.status(200).json({
      success: true,
      summary,
      sales,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getSale = async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.id).lean();
    if (!sale) {
      return res.status(404).json({ success: false, message: "Sale not found" });
    }
    res.status(200).json({ success: true, sale });
  } catch {
    res.status(400).json({ success: false, message: "Invalid sale ID" });
  }
};

const updateSale = async (req, res) => {
  try {
    const { saleDate, customerName, paymentMethod, discount, items, notes } = req.body;

    const updated = await runInTransaction(async (session) => {
      const sale = await Sale.findById(req.params.id).session(session);
      if (!sale) {
        const err = new Error("Sale not found");
        err.statusCode = 404;
        throw err;
      }

      if (Array.isArray(items) && items.length > 0) {
        await restoreSaleItems({
          sale,
          userId: req.user?._id,
          movementType: "sale_edit",
          notePrefix: "Restored for sale edit",
          session,
        });

        const effectiveDate = saleDate ? new Date(saleDate) : sale.saleDate;
        const calculated = await applySaleItems({
          items,
          saleId: sale._id,
          saleDate: effectiveDate,
          discount: discount !== undefined ? discount : sale.discount,
          userId: req.user?._id,
          movementType: "sale_edit",
          notePrefix: `Updated sale ${sale.saleNumber}`,
          session,
        });

        sale.items = calculated.processedItems;
        sale.subtotal = calculated.subtotal;
        sale.discount = calculated.discount;
        sale.totalAmount = calculated.totalAmount;
        sale.totalCost = calculated.totalCost;
        sale.grossProfit = calculated.grossProfit;
      } else if (discount !== undefined) {
        const numericDiscount = Math.max(0, round2(Number(discount)));
        if (numericDiscount > sale.subtotal) {
          const err = new Error("Discount cannot exceed subtotal");
          err.statusCode = 400;
          throw err;
        }
        sale.discount = numericDiscount;
        sale.totalAmount = round2(sale.subtotal - numericDiscount);
        sale.grossProfit = round2(sale.totalAmount - sale.totalCost);
      }

      if (saleDate !== undefined) sale.saleDate = new Date(saleDate);
      if (customerName !== undefined) sale.customerName = String(customerName).trim() || "Walk-in Customer";
      if (paymentMethod !== undefined) sale.paymentMethod = paymentMethod;
      if (notes !== undefined) sale.notes = String(notes).trim();

      await sale.save({ session });
      return sale;
    });

    res.status(200).json({
      success: true,
      message: "Sale updated safely",
      sale: updated,
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({
      success: false,
      message: error.message,
    });
  }
};

const deleteSale = async (req, res) => {
  try {
    await runInTransaction(async (session) => {
      const sale = await Sale.findById(req.params.id).session(session);
      if (!sale) {
        const err = new Error("Sale not found");
        err.statusCode = 404;
        throw err;
      }

      await restoreSaleItems({
        sale,
        userId: req.user?._id,
        movementType: "sale_delete",
        notePrefix: "Deleted sale",
        session,
      });

      await Sale.deleteOne({ _id: sale._id }).session(session);
    });

    res.status(200).json({
      success: true,
      message: "Sale deleted and stock restored safely",
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  createSale,
  getSales,
  getSale,
  updateSale,
  deleteSale,
};
