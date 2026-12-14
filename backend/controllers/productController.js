const Product = require("../models/Product");
const InventoryMovement = require("../models/InventoryMovement");
const { runInTransaction, round2 } = require("../utils/transaction");

const inferProductType = (unit, explicitType) => {
  if (explicitType && ["piece", "weight", "box_piece"].includes(explicitType)) {
    return explicitType;
  }
  const u = String(unit || "").toLowerCase();
  if (["kg", "gram", "g", "litre", "l", "ml"].includes(u)) {
    return "weight";
  }
  return "piece";
};

// CREATE PRODUCT
const createProduct = async (req, res) => {
  try {
    const {
      name,
      category,
      productType,
      unit,
      buyPrice,
      sellPrice,
      openingStock = 0,
      lowStockLimit = 0,
      piecesPerBox = null,
      sku = "",
      notes = "",
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: "Product name is required" });
    }
    if (!unit || !String(unit).trim()) {
      return res.status(400).json({ success: false, message: "Product unit is required" });
    }

    const numericBuy = Number(buyPrice);
    const numericSell = Number(sellPrice);
    const numericOpening = Number(openingStock || 0);
    const numericLimit = Number(lowStockLimit || 0);

    if (Number.isNaN(numericBuy) || numericBuy < 0) {
      return res.status(400).json({ success: false, message: "Valid purchase price is required" });
    }
    if (Number.isNaN(numericSell) || numericSell < 0) {
      return res.status(400).json({ success: false, message: "Valid selling price is required" });
    }
    if (Number.isNaN(numericOpening) || numericOpening < 0) {
      return res.status(400).json({ success: false, message: "Opening stock cannot be negative" });
    }
    if (Number.isNaN(numericLimit) || numericLimit < 0) {
      return res.status(400).json({ success: false, message: "Minimum stock level cannot be negative" });
    }

    const resolvedType = inferProductType(unit, productType);
    const resolvedPiecesPerBox =
      resolvedType === "box_piece" && piecesPerBox ? Number(piecesPerBox) : null;

    const product = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const [created] = await Product.create(
        [
          {
            name: String(name).trim(),
            category: String(category || "Other").trim(),
            productType: resolvedType,
            unit: String(unit).trim(),
            buyPrice: numericBuy,
            lastPurchasePrice: numericBuy,
            sellPrice: numericSell,
            openingStock: numericOpening,
            currentStock: numericOpening,
            lowStockLimit: numericLimit,
            piecesPerBox: resolvedPiecesPerBox,
            sku: String(sku || "").trim(),
            notes: String(notes || "").trim(),
          },
        ],
        opts
      );

      if (numericOpening > 0) {
        await InventoryMovement.create(
          [
            {
              product: created._id,
              productName: created.name,
              unit: created.unit,
              type: "opening",
              quantityChange: numericOpening,
              previousStock: 0,
              newStock: numericOpening,
              unitCost: numericBuy,
              totalValue: round2(numericOpening * numericBuy),
              referenceType: "Product",
              referenceId: created._id,
              note: "Opening stock on product creation",
              createdBy: req.user?._id || null,
            },
          ],
          opts
        );
      }

      return created;
    });

    res.status(201).json({
      success: true,
      message: "Product created successfully",
      product,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// GET ALL PRODUCTS (with search, category, unit, stockStatus filters)
const getProducts = async (req, res) => {
  try {
    const { search, category, unit, stockStatus, includeInactive } = req.query;
    const query = {};

    if (includeInactive !== "true") {
      query.isActive = true;
    }
    if (category && category !== "all") {
      query.category = category;
    }
    if (unit && unit !== "all") {
      query.unit = unit;
    }
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ name: regex }, { category: regex }, { sku: regex }];
    }

    let products = await Product.find(query).sort({ createdAt: -1 }).lean();

    if (stockStatus === "out") {
      products = products.filter((p) => p.currentStock <= 0);
    } else if (stockStatus === "low") {
      products = products.filter((p) => p.currentStock > 0 && p.currentStock <= p.lowStockLimit);
    } else if (stockStatus === "low_or_out") {
      products = products.filter((p) => p.currentStock <= p.lowStockLimit);
    } else if (stockStatus === "in") {
      products = products.filter((p) => p.currentStock > p.lowStockLimit);
    }

    res.status(200).json({
      success: true,
      count: products.length,
      products,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// GET SINGLE PRODUCT + recent inventory movements
const getProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id).lean();

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const movements = await InventoryMovement.find({ product: product._id })
      .sort({ movementDate: -1, createdAt: -1 })
      .limit(25)
      .lean();

    res.status(200).json({
      success: true,
      product,
      movements,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: "Invalid product ID",
    });
  }
};

// UPDATE PRODUCT (safe field whitelist; stock changes go through inventory/purchases/sales)
const updateProduct = async (req, res) => {
  try {
    const existing = await Product.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const allowedFields = [
      "name",
      "category",
      "productType",
      "unit",
      "buyPrice",
      "sellPrice",
      "lowStockLimit",
      "piecesPerBox",
      "sku",
      "notes",
      "isActive",
    ];

    const updates = {};
    for (const key of allowedFields) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    if (updates.unit !== undefined && updates.productType === undefined) {
      updates.productType = inferProductType(updates.unit, existing.productType);
    }

    if (updates.productType && updates.productType !== "box_piece") {
      updates.piecesPerBox = null;
    }

    const product = await Product.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      message: "Product updated successfully",
      product,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// DELETE PRODUCT (SOFT DELETE)
const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true }
    );

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Product deactivated successfully",
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: "Invalid product ID",
    });
  }
};

// RESTORE PRODUCT
const restoreProduct = async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { isActive: true },
      { new: true }
    );

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Product restored successfully",
      product,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: "Invalid product ID",
    });
  }
};

module.exports = {
  createProduct,
  getProducts,
  getProduct,
  updateProduct,
  deleteProduct,
  restoreProduct,
};
