import { useCallback, useEffect, useState } from "react";
import { Search, ArrowDownToLine, ArrowUpFromLine, SlidersHorizontal, History, AlertTriangle } from "lucide-react";
import { apiRequest } from "../utils/api";
import { formatCurrency, formatDateTime, formatQty, toDateInputValue } from "../utils/format";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Modal } from "../components/Modal";

export const InventoryPage = () => {
  const { settings } = useAuth();
  const { showToast } = useToast();
  const sym = settings.currencySymbol || "₹";
  const tz = settings.timezone || "Asia/Kolkata";
  const categories = settings.productCategories || [];

  const [tab, setTab] = useState("stock");
  const [overview, setOverview] = useState({ summary: {}, items: [] });
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [movementType, setMovementType] = useState("all");

  const [adjustModal, setAdjustModal] = useState({
    open: false,
    product: null,
    action: "stock_in",
    quantity: "",
    newStock: "",
    unitCost: "",
    note: "",
    movementDate: toDateInputValue(new Date(), tz),
  });
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const invParams = new URLSearchParams();
      if (search) invParams.set("search", search);
      if (category !== "all") invParams.set("category", category);
      if (status !== "all") invParams.set("status", status);

      const movParams = new URLSearchParams();
      if (search) movParams.set("search", search);
      if (movementType !== "all") movParams.set("type", movementType);

      const [invRes, movRes] = await Promise.all([
        apiRequest(`/inventory?${invParams.toString()}`),
        apiRequest(`/inventory/movements?${movParams.toString()}`),
      ]);
      setOverview({ summary: invRes.summary || {}, items: invRes.items || [] });
      setMovements(movRes.movements || []);
    } catch (err) {
      showToast(err.message || "Failed to load inventory", "error");
    } finally {
      setLoading(false);
    }
  }, [search, category, status, movementType, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAdjust = (product, action) => {
    setAdjustModal({
      open: true,
      product,
      action,
      quantity: "",
      newStock: String(product?.currentStock ?? 0),
      unitCost: String(product?.buyPrice ?? ""),
      note: "",
      movementDate: toDateInputValue(new Date(), tz),
    });
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustModal.product) return;
    setSubmitting(true);
    try {
      await apiRequest("/inventory/adjust", {
        method: "POST",
        body: {
          productId: adjustModal.product._id,
          action: adjustModal.action,
          quantity: adjustModal.action === "adjustment" ? undefined : Number(adjustModal.quantity),
          newStock: adjustModal.action === "adjustment" ? Number(adjustModal.newStock) : undefined,
          unitCost: adjustModal.action === "stock_in" && adjustModal.unitCost !== "" ? Number(adjustModal.unitCost) : undefined,
          note: adjustModal.note,
          movementDate: adjustModal.movementDate,
        },
      });
      showToast("Inventory updated successfully");
      setAdjustModal((prev) => ({ ...prev, open: false }));
      loadData();
    } catch (err) {
      showToast(err.message || "Failed to update stock", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const s = overview.summary || {};

  return (
    <>
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Active Products</span>
          <div className="kpi-value">{s.totalProducts || 0}</div>
          <div className="kpi-meta">{s.inStockCount || 0} healthy stock</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Inventory Cost Value</span>
          <div className="kpi-value">{formatCurrency(s.totalCostValue, sym)}</div>
          <div className="kpi-meta">Weighted-average valuation</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Retail Stock Value</span>
          <div className="kpi-value">{formatCurrency(s.totalRetailValue, sym)}</div>
          <div className="kpi-meta">At current selling prices</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Low-Stock Alerts</span>
          <div className="kpi-value" style={{ color: (s.lowStockCount || 0) > 0 ? "var(--warning)" : "var(--success)" }}>
            {s.lowStockCount || 0}
          </div>
          <div className="kpi-meta">At or below minimum threshold</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Out of Stock</span>
          <div className="kpi-value" style={{ color: (s.outOfStockCount || 0) > 0 ? "var(--danger)" : "var(--success)" }}>
            {s.outOfStockCount || 0}
          </div>
          <div className="kpi-meta">Requires restocking</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="tabs">
            <button type="button" className={`tab-btn ${tab === "stock" ? "active" : ""}`} onClick={() => setTab("stock")}>
              Current Stock
            </button>
            <button type="button" className={`tab-btn ${tab === "movements" ? "active" : ""}`} onClick={() => setTab("movements")}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <History size={14} /> Movement History ({movements.length})
              </span>
            </button>
          </div>
        </div>

        <div className="card-body" style={{ borderBottom: "1px solid var(--border)", padding: "14px 20px" }}>
          <div className="filter-bar">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                className="input"
                placeholder={tab === "stock" ? "Search products..." : "Search movements by product or note..."}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {tab === "stock" ? (
              <>
                <select className="select" style={{ width: 155 }} value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select className="select" style={{ width: 155 }} value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="all">All Statuses</option>
                  <option value="low_stock">Low Stock</option>
                  <option value="out_of_stock">Out of Stock</option>
                  <option value="in_stock">In Stock</option>
                </select>
              </>
            ) : (
              <select className="select" style={{ width: 175 }} value={movementType} onChange={(e) => setMovementType(e.target.value)}>
                <option value="all">All Movement Types</option>
                <option value="purchase">Purchase</option>
                <option value="sale">Sale</option>
                <option value="stock_in">Manual Stock-In</option>
                <option value="stock_out">Manual Stock-Out</option>
                <option value="adjustment">Stock Adjustment</option>
                <option value="opening">Opening Stock</option>
              </select>
            )}
          </div>
        </div>

        <div className="table-wrap">
          {loading ? (
            <div className="empty-state"><div className="spinner" /></div>
          ) : tab === "stock" ? (
            overview.items.length === 0 ? (
              <div className="empty-state">No products match your filters.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th className="num">Current Stock</th>
                    <th className="num">Min Stock</th>
                    <th className="num">Avg Cost</th>
                    <th className="num">Stock Value</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Quick Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.items.map((item) => (
                    <tr key={item._id}>
                      <td style={{ fontWeight: 600 }}>{item.name}</td>
                      <td><span className="badge badge-neutral">{item.category}</span></td>
                      <td className="num" style={{ fontWeight: 700 }}>{formatQty(item.currentStock, item.unit)}</td>
                      <td className="num">{formatQty(item.lowStockLimit, item.unit)}</td>
                      <td className="num">{formatCurrency(item.buyPrice, sym)}</td>
                      <td className="num">{formatCurrency(item.stockValue, sym)}</td>
                      <td>
                        {item.stockStatus === "out_of_stock" ? (
                          <span className="badge badge-danger"><AlertTriangle size={12} /> Out of Stock</span>
                        ) : item.stockStatus === "low_stock" ? (
                          <span className="badge badge-warning">Low Stock</span>
                        ) : (
                          <span className="badge badge-success">In Stock</span>
                        )}
                      </td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openAdjust(item, "stock_in")} style={{ marginRight: 6 }}>
                          <ArrowDownToLine size={13} /> Stock In
                        </button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openAdjust(item, "stock_out")} style={{ marginRight: 6 }}>
                          <ArrowUpFromLine size={13} /> Stock Out
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openAdjust(item, "adjustment")}>
                          <SlidersHorizontal size={13} /> Adjust
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : movements.length === 0 ? (
            <div className="empty-state">No inventory movements recorded yet.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Movement Type</th>
                  <th className="num">Change</th>
                  <th className="num">Before → After</th>
                  <th className="num">Unit Cost</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m._id}>
                    <td>{formatDateTime(m.movementDate, tz)}</td>
                    <td style={{ fontWeight: 600 }}>{m.productName}</td>
                    <td>
                      <span className={`badge ${m.quantityChange >= 0 ? "badge-success" : "badge-warning"}`} style={{ textTransform: "capitalize" }}>
                        {m.type.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="num" style={{ color: m.quantityChange >= 0 ? "var(--success)" : "var(--danger)", fontWeight: 700 }}>
                      {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange} {m.unit}
                    </td>
                    <td className="num">
                      {formatQty(m.previousStock, "")} → {formatQty(m.newStock, m.unit)}
                    </td>
                    <td className="num">{formatCurrency(m.unitCost, sym)}</td>
                    <td>{m.note || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Modal
        open={adjustModal.open}
        onClose={() => setAdjustModal((prev) => ({ ...prev, open: false }))}
        title={
          adjustModal.action === "stock_in"
            ? `Stock In — ${adjustModal.product?.name}`
            : adjustModal.action === "stock_out"
              ? `Stock Out / Wastage — ${adjustModal.product?.name}`
              : `Stock Adjustment — ${adjustModal.product?.name}`
        }
        subtitle={
          adjustModal.product
            ? `Current stock: ${formatQty(adjustModal.product.currentStock, adjustModal.product.unit)}`
            : ""
        }
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAdjustModal((prev) => ({ ...prev, open: false }))}>
              Cancel
            </button>
            <button type="submit" form="adjust-form" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Updating..." : "Confirm Stock Update"}
            </button>
          </>
        }
      >
        <form id="adjust-form" onSubmit={handleAdjustSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {adjustModal.action === "adjustment" ? (
            <div className="form-field">
              <label className="form-label">New Exact Stock Count ({adjustModal.product?.unit}) *</label>
              <input
                type="number"
                step="0.001"
                min="0"
                className="input"
                value={adjustModal.newStock}
                onChange={(e) => setAdjustModal({ ...adjustModal, newStock: e.target.value })}
                required
              />
            </div>
          ) : (
            <div className="form-field">
              <label className="form-label">Quantity ({adjustModal.product?.unit}) *</label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                className="input"
                value={adjustModal.quantity}
                onChange={(e) => setAdjustModal({ ...adjustModal, quantity: e.target.value })}
                required
              />
            </div>
          )}

          {adjustModal.action === "stock_in" && (
            <div className="form-field">
              <label className="form-label">Unit Cost ({sym}) — Optional (updates weighted avg)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="input"
                value={adjustModal.unitCost}
                onChange={(e) => setAdjustModal({ ...adjustModal, unitCost: e.target.value })}
              />
            </div>
          )}

          <div className="form-field">
            <label className="form-label">Date</label>
            <input
              type="date"
              className="input"
              value={adjustModal.movementDate}
              onChange={(e) => setAdjustModal({ ...adjustModal, movementDate: e.target.value })}
            />
          </div>

          <div className="form-field">
            <label className="form-label">Reason / Note</label>
            <input
              type="text"
              className="input"
              placeholder={adjustModal.action === "stock_out" ? "e.g. Expired, damaged, internal use" : "e.g. Physical count correction"}
              value={adjustModal.note}
              onChange={(e) => setAdjustModal({ ...adjustModal, note: e.target.value })}
            />
          </div>
        </form>
      </Modal>
    </>
  );
};
