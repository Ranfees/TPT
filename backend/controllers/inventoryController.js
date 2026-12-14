const Product = require("../models/Product");
const InventoryMovement = require("../models/InventoryMovement");
const { getOrCreateSettings } = require("../models/Settings");
const { resolveDateRange } = require("../utils/dateRange");
const { runInTransaction, round2, round4 } = require("../utils/transaction");

const getStockStatus = (product) => {
  if (product.currentStock <= 0) return "out_of_stock";
  if (product.currentStock <= product.lowStockLimit) return "low_stock";
  return "in_stock";
};

const getInventoryOverview = async (req, res) => {
  try {
    const { search, category, status } = req.query;
    const query = { isActive: true };

    if (category && category !== "all") {
      query.category = category;
    }
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ name: regex }, { category: regex }, { sku: regex }];
    }

    const allProducts = await Product.find({ isActive: true }).sort({ name: 1 }).lean();
    const filteredBase = await Product.find(query).sort({ currentStock: 1, name: 1 }).lean();

    let totalCostValue = 0;
    let totalRetailValue = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    for (const p of allProducts) {
      totalCostValue += (p.currentStock || 0) * (p.buyPrice || 0);
      totalRetailValue += (p.currentStock || 0) * (p.sellPrice || 0);
      if (p.currentStock <= 0) outOfStockCount += 1;
      else if (p.currentStock <= p.lowStockLimit) lowStockCount += 1;
    }

    let items = filteredBase.map((p) => {
      const stockStatus = getStockStatus(p);
      return {
        ...p,
        stockStatus,
        stockValue: round2((p.currentStock || 0) * (p.buyPrice || 0)),
        retailValue: round2((p.currentStock || 0) * (p.sellPrice || 0)),
      };
    });

    if (status && status !== "all") {
      items = items.filter((item) => item.stockStatus === status);
    }

    res.status(200).json({
      success: true,
      summary: {
        totalProducts: allProducts.length,
        lowStockCount,
        outOfStockCount,
        inStockCount: allProducts.length - lowStockCount - outOfStockCount,
        totalCostValue: round2(totalCostValue),
        totalRetailValue: round2(totalRetailValue),
      },
      items,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const adjustStock = async (req, res) => {
  try {
    const { productId, action, quantity, newStock, unitCost, note, movementDate } = req.body;

    if (!productId) {
      return res.status(400).json({ success: false, message: "Product is required" });
    }
    if (!["stock_in", "stock_out", "adjustment"].includes(action)) {
      return res.status(400).json({ success: false, message: "Invalid stock action" });
    }

    const result = await runInTransaction(async (session) => {
      const product = await Product.findById(productId).session(session);
      if (!product || !product.isActive) {
        const err = new Error("Active product not found");
        err.statusCode = 404;
        throw err;
      }

      const previousStock = product.currentStock || 0;
      let updatedStock = previousStock;
      let quantityChange = 0;
      let effectiveUnitCost = product.buyPrice || 0;

      if (action === "stock_in") {
        const qty = Number(quantity);
        if (Number.isNaN(qty) || qty <= 0) {
          const err = new Error("Quantity must be greater than zero");
          err.statusCode = 400;
          throw err;
        }
        quantityChange = round4(qty);
        updatedStock = round4(previousStock + quantityChange);

        if (unitCost !== undefined && unitCost !== "" && unitCost !== null) {
          const cost = Number(unitCost);
          if (Number.isNaN(cost) || cost < 0) {
            const err = new Error("Unit cost cannot be negative");
            err.statusCode = 400;
            throw err;
          }
          effectiveUnitCost = cost;
          if (updatedStock > 0) {
            product.buyPrice = round4(
              (previousStock * (product.buyPrice || 0) + quantityChange * cost) / updatedStock
            );
          }
        }
      } else if (action === "stock_out") {
        const qty = Number(quantity);
        if (Number.isNaN(qty) || qty <= 0) {
          const err = new Error("Quantity must be greater than zero");
          err.statusCode = 400;
          throw err;
        }
        if (qty > previousStock) {
          const err = new Error(
            `Insufficient stock for ${product.name}. Available: ${previousStock} ${product.unit}`
          );
          err.statusCode = 400;
          throw err;
        }
        quantityChange = -round4(qty);
        updatedStock = round4(previousStock + quantityChange);
      } else if (action === "adjustment") {
        const target = Number(newStock);
        if (Number.isNaN(target) || target < 0) {
          const err = new Error("Adjusted stock level cannot be negative");
          err.statusCode = 400;
          throw err;
        }
        updatedStock = round4(target);
        quantityChange = round4(updatedStock - previousStock);
      }

      product.currentStock = updatedStock;
      await product.save({ session });

      const opts = session ? { session } : {};
      const [movement] = await InventoryMovement.create(
        [
          {
            product: product._id,
            productName: product.name,
            unit: product.unit,
            type: action,
            quantityChange,
            previousStock,
            newStock: updatedStock,
            unitCost: effectiveUnitCost,
            totalValue: round2(Math.abs(quantityChange) * effectiveUnitCost),
            referenceType: "Manual",
            note: String(note || "").trim(),
            movementDate: movementDate ? new Date(movementDate) : new Date(),
            createdBy: req.user?._id || null,
          },
        ],
        opts
      );

      return { product, movement };
    });

    res.status(200).json({
      success: true,
      message: "Stock updated successfully",
      product: result.product,
      movement: result.movement,
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({
      success: false,
      message: error.message,
    });
  }
};

const getMovements = async (req, res) => {
  try {
    const { productId, type, search, startDate, endDate, limit = 100 } = req.query;
    const settings = await getOrCreateSettings();
    const query = {};

    if (productId && productId !== "all") {
      query.product = productId;
    }
    if (type && type !== "all") {
      query.type = type;
    }
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ productName: regex }, { note: regex }];
    }
    if (startDate || endDate) {
      const range = resolveDateRange({
        startDate,
        endDate,
        timeZone: settings.timezone,
      });
      query.movementDate = { $gte: range.start, $lte: range.end };
    }

    const movements = await InventoryMovement.find(query)
      .sort({ movementDate: -1, createdAt: -1 })
      .limit(Math.min(Number(limit) || 100, 500))
      .lean();

    res.status(200).json({
      success: true,
      count: movements.length,
      movements,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getInventoryOverview,
  adjustStock,
  getMovements,
};
