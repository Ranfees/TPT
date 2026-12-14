import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Pencil, Trash2, ShoppingCart } from "lucide-react";
import { apiRequest } from "../utils/api";
import { formatCurrency, formatDate, formatQty, toDateInputValue } from "../utils/format";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Modal } from "../components/Modal";
import { ConfirmDialog } from "../components/ConfirmDialog";

const emptyItem = () => ({ productId: "", quantity: "1", purchasePrice: "" });

export const PurchasesPage = () => {
  const { settings } = useAuth();
  const { showToast } = useToast();
  const sym = settings.currencySymbol || "₹";
  const tz = settings.timezone || "Asia/Kolkata";

  const [purchases, setPurchases] = useState([]);
  const [summary, setSummary] = useState({ count: 0, totalAmount: 0, totalPaid: 0, totalPending: 0 });
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    supplierName: "",
    supplierPhone: "",
    invoiceNumber: "",
    purchaseDate: toDateInputValue(new Date(), tz),
    paymentStatus: "paid",
    paymentMethod: "cash",
    paidAmount: "",
    notes: "",
    items: [emptyItem()],
    clientRequestId: "",
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadProducts = useCallback(async () => {
    try {
      const res = await apiRequest("/products");
      setProducts(res.products || []);
    } catch {
      // handled gracefully
    }
  }, []);

  const loadPurchases = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (paymentStatus !== "all") params.set("paymentStatus", paymentStatus);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      const res = await apiRequest(`/purchases?${params.toString()}`);
      setPurchases(res.purchases || []);
      setSummary(res.summary || { count: 0, totalAmount: 0, totalPaid: 0, totalPending: 0 });
    } catch (err) {
      showToast(err.message || "Failed to load purchases", "error");
    } finally {
      setLoading(false);
    }
  }, [search, paymentStatus, startDate, endDate, showToast]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    loadPurchases();
  }, [loadPurchases]);

  const computeTotal = (items) =>
    items.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.purchasePrice || 0), 0);

  const openCreate = () => {
    setEditing(null);
    setForm({
      supplierName: "",
      supplierPhone: "",
      invoiceNumber: "",
      purchaseDate: toDateInputValue(new Date(), tz),
      paymentStatus: "paid",
      paymentMethod: "cash",
      paidAmount: "",
      notes: "",
      items: [emptyItem()],
      clientRequestId: `pur-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    });
    setModalOpen(true);
  };

  const openEdit = (purchase) => {
    setEditing(purchase);
    setForm({
      supplierName: purchase.supplierName || "",
      supplierPhone: purchase.supplierPhone || "",
      invoiceNumber: purchase.invoiceNumber || "",
      purchaseDate: toDateInputValue(purchase.purchaseDate, tz),
      paymentStatus: purchase.paymentStatus || "paid",
      paymentMethod: purchase.paymentMethod || "cash",
      paidAmount: String(purchase.paidAmount ?? ""),
      notes: purchase.notes || "",
      items: (purchase.items || []).map((i) => ({
        productId: String(i.product),
        quantity: String(i.quantity),
        purchasePrice: String(i.purchasePrice),
      })),
      clientRequestId: "",
    });
    setModalOpen(true);
  };

  const updateItem = (idx, field, val) => {
    setForm((prev) => {
      const next = [...prev.items];
      next[idx] = { ...next[idx], [field]: val };
      if (field === "productId") {
        const prod = products.find((p) => p._id === val);
        if (prod && !next[idx].purchasePrice) {
          next[idx].purchasePrice = String(prod.lastPurchasePrice ?? prod.buyPrice ?? "");
        }
      }
      return { ...prev, items: next };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const validItems = form.items.filter((i) => i.productId && Number(i.quantity) > 0);
      if (validItems.length === 0) {
        showToast("Select at least one product with a valid quantity", "error");
        setSaving(false);
        return;
      }

      const payload = {
        supplierName: form.supplierName || "General Supplier",
        supplierPhone: form.supplierPhone,
        invoiceNumber: form.invoiceNumber,
        purchaseDate: form.purchaseDate,
        paymentStatus: form.paymentStatus,
        paymentMethod: form.paymentMethod,
        paidAmount: form.paidAmount !== "" ? Number(form.paidAmount) : undefined,
        notes: form.notes,
        items: validItems.map((i) => ({
          productId: i.productId,
          quantity: Number(i.quantity),
          purchasePrice: Number(i.purchasePrice || 0),
        })),
        ...(editing ? {} : { clientRequestId: form.clientRequestId }),
      };

      if (editing) {
        await apiRequest(`/purchases/${editing._id}`, { method: "PUT", body: payload });
        showToast("Purchase updated and inventory recalculated safely");
      } else {
        await apiRequest("/purchases", { method: "POST", body: payload });
        showToast("Purchase recorded and stock increased");
      }

      setModalOpen(false);
      loadPurchases();
      loadProducts();
    } catch (err) {
      showToast(err.message || "Failed to save purchase", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/purchases/${deleteTarget._id}`, { method: "DELETE" });
      showToast("Purchase deleted and stock reversed");
      setDeleteTarget(null);
      loadPurchases();
      loadProducts();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeleting(false);
    }
  };

  const modalTotal = computeTotal(form.items);

  return (
    <>
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Purchases Recorded</span>
          <div className="kpi-value">{summary.count}</div>
          <div className="kpi-meta">Matching current filters</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Purchase Value</span>
          <div className="kpi-value">{formatCurrency(summary.totalAmount, sym)}</div>
          <div className="kpi-meta">Added to inventory asset value</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Paid to Suppliers</span>
          <div className="kpi-value" style={{ color: "var(--success)" }}>{formatCurrency(summary.totalPaid, sym)}</div>
          <div className="kpi-meta">Settled payments</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Pending Balance</span>
          <div className="kpi-value" style={{ color: summary.totalPending > 0 ? "var(--danger)" : "var(--text-primary)" }}>
            {formatCurrency(summary.totalPending, sym)}
          </div>
          <div className="kpi-meta">Supplier payables</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Purchase History</h2>
            <div className="card-subtitle">Purchases automatically increase stock and update weighted-average cost</div>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Record Purchase
          </button>
        </div>

        <div className="card-body" style={{ borderBottom: "1px solid var(--border)", padding: "14px 20px" }}>
          <div className="filter-bar">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                className="input"
                placeholder="Search purchase #, supplier, invoice, or product..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select className="select" style={{ width: 145 }} value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="partial">Partial</option>
              <option value="pending">Pending</option>
            </select>

            <input type="date" className="input" style={{ width: 145 }} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <input type="date" className="input" style={{ width: 145 }} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </div>

        <div className="table-wrap">
          {loading ? (
            <div className="empty-state"><div className="spinner" /></div>
          ) : purchases.length === 0 ? (
            <div className="empty-state">
              <ShoppingCart size={32} color="var(--text-muted)" />
              <div style={{ fontWeight: 600 }}>No purchases recorded</div>
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                <Plus size={16} /> Record First Purchase
              </button>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Purchase #</th>
                  <th>Date</th>
                  <th>Supplier</th>
                  <th>Items &amp; Historical Prices</th>
                  <th className="num">Total</th>
                  <th className="num">Paid</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((p) => (
                  <tr key={p._id}>
                    <td style={{ fontWeight: 600 }}>
                      <div>{p.purchaseNumber}</div>
                      {p.invoiceNumber && <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Inv: {p.invoiceNumber}</div>}
                    </td>
                    <td>{formatDate(p.purchaseDate, tz)}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{p.supplierName}</div>
                      {p.supplierPhone && <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{p.supplierPhone}</div>}
                    </td>
                    <td>
                      {(p.items || []).map((item, idx) => (
                        <div key={idx} style={{ fontSize: 12.5 }}>
                          <strong>{item.productName}</strong> — {formatQty(item.quantity, item.unit)} @ {formatCurrency(item.purchasePrice, sym)}
                        </div>
                      ))}
                    </td>
                    <td className="num" style={{ fontWeight: 700 }}>{formatCurrency(p.totalAmount, sym)}</td>
                    <td className="num">{formatCurrency(p.paidAmount, sym)}</td>
                    <td>
                      <span
                        className={`badge ${
                          p.paymentStatus === "paid"
                            ? "badge-success"
                            : p.paymentStatus === "partial"
                              ? "badge-warning"
                              : "badge-danger"
                        }`}
                        style={{ textTransform: "capitalize" }}
                      >
                        {p.paymentStatus}
                      </span>
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <button type="button" className="btn btn-ghost btn-icon" onClick={() => openEdit(p)} title="Edit purchase">
                        <Pencil size={16} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => setDeleteTarget(p)}
                        title="Delete purchase"
                        style={{ color: "var(--danger)" }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Purchase — ${editing.purchaseNumber}` : "Record Stock Purchase"}
        subtitle="Automatically increases inventory and updates weighted-average product cost."
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="purchase-form" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving..." : editing ? "Update Purchase" : "Save Purchase"}
            </button>
          </>
        }
      >
        <form id="purchase-form" onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Supplier Name</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Calicut Wholesale Bakery Supplies"
                value={form.supplierName}
                onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">Supplier Phone (Optional)</label>
              <input
                type="text"
                className="input"
                value={form.supplierPhone}
                onChange={(e) => setForm({ ...form, supplierPhone: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">Purchase Date *</label>
              <input
                type="date"
                className="input"
                value={form.purchaseDate}
                onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">Supplier Invoice / Bill # (Optional)</label>
              <input
                type="text"
                className="input"
                value={form.invoiceNumber}
                onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
              />
            </div>
          </div>

          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <label className="form-label" style={{ margin: 0 }}>Purchased Items *</label>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setForm((prev) => ({ ...prev, items: [...prev.items, emptyItem()] }))}
              >
                <Plus size={14} /> Add Item
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {form.items.map((item, idx) => {
                const prod = products.find((p) => p._id === item.productId);
                const lineTotal = Number(item.quantity || 0) * Number(item.purchasePrice || 0);
                return (
                  <div
                    key={idx}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "2fr 1fr 1fr auto auto",
                      gap: 8,
                      alignItems: "center",
                      background: "var(--bg-canvas)",
                      padding: 10,
                      borderRadius: 8,
                      border: "1px solid var(--border)",
                    }}
                  >
                    <select
                      className="select"
                      value={item.productId}
                      onChange={(e) => updateItem(idx, "productId", e.target.value)}
                      required
                    >
                      <option value="">Select product...</option>
                      {products.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name} ({p.unit}) — Stock: {p.currentStock}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      className="input"
                      placeholder={prod ? `Qty (${prod.unit})` : "Qty"}
                      value={item.quantity}
                      onChange={(e) => updateItem(idx, "quantity", e.target.value)}
                      required
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="input"
                      placeholder={`Price (${sym})`}
                      value={item.purchasePrice}
                      onChange={(e) => updateItem(idx, "purchasePrice", e.target.value)}
                      required
                    />
                    <div className="tabular" style={{ fontWeight: 700, minWidth: 85, textAlign: "right" }}>
                      {formatCurrency(lineTotal, sym)}
                    </div>
                    {form.items.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            items: prev.items.filter((_, i) => i !== idx),
                          }))
                        }
                        style={{ color: "var(--danger)" }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Payment Status</label>
              <select
                className="select"
                value={form.paymentStatus}
                onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}
              >
                <option value="paid">Paid in Full</option>
                <option value="partial">Partial Payment</option>
                <option value="pending">Pending / Credit</option>
              </select>
            </div>

            <div className="form-field">
              <label className="form-label">Payment Method</label>
              <select
                className="select"
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank Transfer</option>
                <option value="credit">Supplier Credit</option>
                <option value="other">Other</option>
              </select>
            </div>

            {form.paymentStatus === "partial" && (
              <div className="form-field">
                <label className="form-label">Paid Amount ({sym})</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max={modalTotal}
                  className="input"
                  value={form.paidAmount}
                  onChange={(e) => setForm({ ...form, paidAmount: e.target.value })}
                />
              </div>
            )}

            <div className="form-field">
              <label className="form-label">Notes (Optional)</label>
              <input
                type="text"
                className="input"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "12px 14px",
              background: "var(--accent-soft)",
              borderRadius: 10,
              border: "1px solid var(--accent-border)",
            }}
          >
            <span style={{ fontWeight: 600 }}>Total Purchase Amount</span>
            <span className="tabular" style={{ fontSize: 18, fontWeight: 800, color: "var(--accent)" }}>
              {formatCurrency(modalTotal, sym)}
            </span>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Purchase"
        confirmLabel="Delete & Reverse Stock"
        message={`Delete purchase ${deleteTarget?.purchaseNumber}? This will safely deduct the purchased quantities back from inventory (blocked if those units were already sold).`}
      />
    </>
  );
};
