import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Eye, Pencil, Trash2, RotateCcw, Package } from "lucide-react";
import { apiRequest } from "../utils/api";
import { formatCurrency, formatDateTime, formatQty, PRODUCT_UNITS } from "../utils/format";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Modal } from "../components/Modal";
import { ConfirmDialog } from "../components/ConfirmDialog";

const emptyForm = (defaultCat = "Bakery", defaultLimit = 5) => ({
  name: "",
  category: defaultCat,
  unit: "piece",
  productType: "piece",
  piecesPerBox: "",
  buyPrice: "",
  sellPrice: "",
  openingStock: "0",
  lowStockLimit: String(defaultLimit),
  sku: "",
  notes: "",
});

export const ProductsPage = () => {
  const { settings } = useAuth();
  const { showToast } = useToast();
  const sym = settings.currencySymbol || "₹";
  const tz = settings.timezone || "Asia/Kolkata";
  const categories = settings.productCategories || ["Bakery", "Chocolate", "Snacks", "Coolbar", "Fruits", "Milk", "Biscuits", "Other"];

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [unitFilter, setUnitFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
  const [showInactive, setShowInactive] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(() => emptyForm(categories[0], settings.lowStockDefaultLimit));
  const [saving, setSaving] = useState(false);

  const [detailModal, setDetailModal] = useState({ open: false, product: null, movements: [], loading: false });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (categoryFilter !== "all") params.set("category", categoryFilter);
      if (unitFilter !== "all") params.set("unit", unitFilter);
      if (stockFilter !== "all") params.set("stockStatus", stockFilter);
      if (showInactive) params.set("includeInactive", "true");
      const res = await apiRequest(`/products?${params.toString()}`);
      setProducts(res.products || []);
    } catch (err) {
      showToast(err.message || "Failed to load products", "error");
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, unitFilter, stockFilter, showInactive, showToast]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm(emptyForm(categories[0], settings.lowStockDefaultLimit ?? 5));
    setFormOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setForm({
      name: product.name || "",
      category: product.category || categories[0],
      unit: product.unit || "piece",
      productType: product.productType || "piece",
      piecesPerBox: product.piecesPerBox ? String(product.piecesPerBox) : "",
      buyPrice: String(product.buyPrice ?? ""),
      sellPrice: String(product.sellPrice ?? ""),
      openingStock: String(product.openingStock ?? 0),
      lowStockLimit: String(product.lowStockLimit ?? 0),
      sku: product.sku || "",
      notes: product.notes || "",
    });
    setFormOpen(true);
  };

  const openDetails = async (product) => {
    setDetailModal({ open: true, product, movements: [], loading: true });
    try {
      const res = await apiRequest(`/products/${product._id}`);
      setDetailModal({ open: true, product: res.product, movements: res.movements || [], loading: false });
    } catch (err) {
      showToast(err.message, "error");
      setDetailModal({ open: false, product: null, movements: [], loading: false });
    }
  };

  const handleUnitChange = (unit) => {
    const found = PRODUCT_UNITS.find((u) => u.value === unit);
    setForm((prev) => ({
      ...prev,
      unit,
      productType: prev.productType === "box_piece" ? "box_piece" : found?.productType || "piece",
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        category: form.category,
        unit: form.unit,
        productType: form.productType,
        piecesPerBox: form.productType === "box_piece" && form.piecesPerBox ? Number(form.piecesPerBox) : null,
        buyPrice: Number(form.buyPrice),
        sellPrice: Number(form.sellPrice),
        lowStockLimit: Number(form.lowStockLimit || 0),
        sku: form.sku,
        notes: form.notes,
      };

      if (!editingProduct) {
        payload.openingStock = Number(form.openingStock || 0);
        await apiRequest("/products", { method: "POST", body: payload });
        showToast("Product added successfully");
      } else {
        await apiRequest(`/products/${editingProduct._id}`, { method: "PUT", body: payload });
        showToast("Product updated successfully");
      }

      setFormOpen(false);
      loadProducts();
    } catch (err) {
      showToast(err.message || "Failed to save product", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/products/${deleteTarget._id}`, { method: "DELETE" });
      showToast("Product deactivated safely");
      setDeleteTarget(null);
      loadProducts();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleRestore = async (product) => {
    try {
      await apiRequest(`/products/${product._id}/restore`, { method: "PATCH" });
      showToast(`${product.name} restored`);
      loadProducts();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Products ({products.length})</h2>
            <div className="card-subtitle">Manage bakery, coolbar, snack, and grocery items across all units</div>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} /> Add Product
          </button>
        </div>

        <div className="card-body" style={{ borderBottom: "1px solid var(--border)", padding: "14px 20px" }}>
          <div className="filter-bar">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                className="input"
                placeholder="Search by product name, category, or SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select className="select" style={{ width: 155 }} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>

            <select className="select" style={{ width: 140 }} value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)}>
              <option value="all">All Units</option>
              {PRODUCT_UNITS.map((u) => (
                <option key={u.value} value={u.value}>{u.value}</option>
              ))}
            </select>

            <select className="select" style={{ width: 150 }} value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}>
              <option value="all">All Stock Levels</option>
              <option value="in">In Stock</option>
              <option value="low">Low Stock</option>
              <option value="out">Out of Stock</option>
            </select>

            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-secondary)", cursor: "pointer" }}>
              <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
              Show inactive
            </label>
          </div>
        </div>

        <div className="table-wrap">
          {loading ? (
            <div className="empty-state">
              <div className="spinner" />
              <div>Loading products...</div>
            </div>
          ) : products.length === 0 ? (
            <div className="empty-state">
              <Package size={32} color="var(--text-muted)" />
              <div style={{ fontWeight: 600 }}>No products found</div>
              <div style={{ fontSize: 13 }}>Add your bakery and coolbar products to start tracking stock and profit.</div>
              <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                <Plus size={16} /> Add First Product
              </button>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Unit</th>
                  <th className="num">Avg Cost</th>
                  <th className="num">Selling Price</th>
                  <th className="num">Current Stock</th>
                  <th className="num">Min Level</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const margin = p.sellPrice > 0 ? (((p.sellPrice - p.buyPrice) / p.sellPrice) * 100).toFixed(1) : "0.0";
                  return (
                    <tr key={p._id} style={{ opacity: p.isActive ? 1 : 0.6 }}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{p.name}</div>
                        {p.sku && <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>SKU: {p.sku}</div>}
                      </td>
                      <td><span className="badge badge-neutral">{p.category}</span></td>
                      <td style={{ textTransform: "capitalize" }}>{p.unit}</td>
                      <td className="num">{formatCurrency(p.buyPrice, sym)}</td>
                      <td className="num">
                        <div>{formatCurrency(p.sellPrice, sym)}</div>
                        <div style={{ fontSize: 11, color: "var(--success)" }}>{margin}% margin</div>
                      </td>
                      <td className="num" style={{ fontWeight: 700 }}>{formatQty(p.currentStock, p.unit)}</td>
                      <td className="num">{formatQty(p.lowStockLimit, p.unit)}</td>
                      <td>
                        {!p.isActive ? (
                          <span className="badge badge-neutral">Inactive</span>
                        ) : p.currentStock <= 0 ? (
                          <span className="badge badge-danger">Out of Stock</span>
                        ) : p.currentStock <= p.lowStockLimit ? (
                          <span className="badge badge-warning">Low Stock</span>
                        ) : (
                          <span className="badge badge-success">In Stock</span>
                        )}
                      </td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <button type="button" className="btn btn-ghost btn-icon" onClick={() => openDetails(p)} title="View details">
                          <Eye size={16} />
                        </button>
                        <button type="button" className="btn btn-ghost btn-icon" onClick={() => openEditModal(p)} title="Edit product">
                          <Pencil size={16} />
                        </button>
                        {p.isActive ? (
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            onClick={() => setDeleteTarget(p)}
                            title="Deactivate product"
                            style={{ color: "var(--danger)" }}
                          >
                            <Trash2 size={16} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            onClick={() => handleRestore(p)}
                            title="Restore product"
                            style={{ color: "var(--success)" }}
                          >
                            <RotateCcw size={16} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingProduct ? `Edit Product — ${editingProduct.name}` : "Add New Product"}
        subtitle={
          editingProduct
            ? "Stock changes should be done via Purchases, Sales, or Inventory Adjustments to preserve audit trails."
            : "Configure pricing, unit of measurement, and opening stock."
        }
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="product-form" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving..." : editingProduct ? "Save Changes" : "Create Product"}
            </button>
          </>
        }
      >
        <form id="product-form" onSubmit={handleSave} className="form-grid">
          <div className="form-field full">
            <label className="form-label">Product Name *</label>
            <input
              type="text"
              className="input"
              placeholder="e.g. Chicken Puff, Fresh Mango Juice, Dairy Milk"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-label">Category *</label>
            <select
              className="select"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Unit *</label>
            <select className="select" value={form.unit} onChange={(e) => handleUnitChange(e.target.value)}>
              {PRODUCT_UNITS.map((u) => (
                <option key={u.value} value={u.value}>{u.label}</option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Product Type</label>
            <select
              className="select"
              value={form.productType}
              onChange={(e) => setForm({ ...form, productType: e.target.value })}
            >
              <option value="piece">Piece / Packet</option>
              <option value="weight">Weight / Volume (kg, g, L, ml)</option>
              <option value="box_piece">Box + Pieces</option>
            </select>
          </div>

          {form.productType === "box_piece" ? (
            <div className="form-field">
              <label className="form-label">Pieces per Box</label>
              <input
                type="number"
                min="1"
                className="input"
                value={form.piecesPerBox}
                onChange={(e) => setForm({ ...form, piecesPerBox: e.target.value })}
                placeholder="e.g. 24"
              />
            </div>
          ) : (
            <div className="form-field">
              <label className="form-label">SKU / Code (Optional)</label>
              <input
                type="text"
                className="input"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="Optional short code"
              />
            </div>
          )}

          <div className="form-field">
            <label className="form-label">Purchase Price / Avg Cost ({sym} per {form.unit}) *</label>
            <input
              type="number"
              step="0.01"
              min="0"
              className="input"
              value={form.buyPrice}
              onChange={(e) => setForm({ ...form, buyPrice: e.target.value })}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-label">Selling Price ({sym} per {form.unit}) *</label>
            <input
              type="number"
              step="0.01"
              min="0"
              className="input"
              value={form.sellPrice}
              onChange={(e) => setForm({ ...form, sellPrice: e.target.value })}
              required
            />
          </div>

          {!editingProduct && (
            <div className="form-field">
              <label className="form-label">Opening Stock ({form.unit})</label>
              <input
                type="number"
                step="0.001"
                min="0"
                className="input"
                value={form.openingStock}
                onChange={(e) => setForm({ ...form, openingStock: e.target.value })}
              />
            </div>
          )}

          <div className="form-field">
            <label className="form-label">Minimum Stock Alert Level ({form.unit})</label>
            <input
              type="number"
              step="0.001"
              min="0"
              className="input"
              value={form.lowStockLimit}
              onChange={(e) => setForm({ ...form, lowStockLimit: e.target.value })}
            />
          </div>

          <div className="form-field full">
            <label className="form-label">Notes (Optional)</label>
            <textarea
              rows={2}
              className="textarea"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Supplier or storage notes..."
            />
          </div>
        </form>
      </Modal>

      {/* Product Details Modal */}
      <Modal
        open={detailModal.open}
        onClose={() => setDetailModal({ open: false, product: null, movements: [], loading: false })}
        title={detailModal.product?.name || "Product Details"}
        subtitle={detailModal.product ? `${detailModal.product.category} • Unit: ${detailModal.product.unit}` : ""}
        size="lg"
      >
        {detailModal.loading ? (
          <div className="empty-state"><div className="spinner" /></div>
        ) : detailModal.product ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
              <div className="kpi-card">
                <span className="kpi-label">Current Stock</span>
                <div className="kpi-value" style={{ fontSize: 19 }}>
                  {formatQty(detailModal.product.currentStock, detailModal.product.unit)}
                </div>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Weighted Avg Cost</span>
                <div className="kpi-value" style={{ fontSize: 19 }}>
                  {formatCurrency(detailModal.product.buyPrice, sym)}
                </div>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Selling Price</span>
                <div className="kpi-value" style={{ fontSize: 19 }}>
                  {formatCurrency(detailModal.product.sellPrice, sym)}
                </div>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Last Purchase Price</span>
                <div className="kpi-value" style={{ fontSize: 19 }}>
                  {formatCurrency(detailModal.product.lastPurchasePrice ?? detailModal.product.buyPrice, sym)}
                </div>
              </div>
            </div>

            <div>
              <h4 style={{ fontSize: 14, marginBottom: 8 }}>Recent Stock Movement History</h4>
              {detailModal.movements.length === 0 ? (
                <div style={{ color: "var(--text-muted)", fontSize: 13 }}>No stock movements recorded yet.</div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th className="num">Change</th>
                        <th className="num">After</th>
                        <th>Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailModal.movements.map((m) => (
                        <tr key={m._id}>
                          <td>{formatDateTime(m.movementDate, tz)}</td>
                          <td style={{ textTransform: "capitalize" }}>{m.type.replace(/_/g, " ")}</td>
                          <td className="num" style={{ color: m.quantityChange >= 0 ? "var(--success)" : "var(--danger)", fontWeight: 600 }}>
                            {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange} {m.unit}
                          </td>
                          <td className="num">{formatQty(m.newStock, m.unit)}</td>
                          <td>{m.note || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Deactivate Product"
        confirmLabel="Deactivate"
        message={`Deactivate "${deleteTarget?.name}"? Historical sales and purchases will remain completely intact, and you can restore it anytime.`}
      />
    </>
  );
};
