import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Pencil, Trash2, ReceiptIndianRupee } from "lucide-react";
import { apiRequest } from "../utils/api";
import { formatCurrency, formatDate, formatQty, toDateInputValue } from "../utils/format";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Modal } from "../components/Modal";
import { ConfirmDialog } from "../components/ConfirmDialog";

const emptySaleItem = () => ({ productId: "", quantity: "1", sellingPrice: "" });

export const SalesPage = () => {
  const { settings } = useAuth();
  const { showToast } = useToast();
  const sym = settings.currencySymbol || "₹";
  const tz = settings.timezone || "Asia/Kolkata";

  const [sales, setSales] = useState([]);
  const [summary, setSummary] = useState({ count: 0, totalRevenue: 0, totalCost: 0, totalGrossProfit: 0 });
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    saleDate: toDateInputValue(new Date(), tz),
    customerName: "Walk-in Customer",
    paymentMethod: "cash",
    discount: "0",
    notes: "",
    items: [emptySaleItem()],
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

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (paymentMethod !== "all") params.set("paymentMethod", paymentMethod);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      const res = await apiRequest(`/sales?${params.toString()}`);
      setSales(res.sales || []);
      setSummary(res.summary || { count: 0, totalRevenue: 0, totalCost: 0, totalGrossProfit: 0 });
    } catch (err) {
      showToast(err.message || "Failed to load sales", "error");
    } finally {
      setLoading(false);
    }
  }, [search, paymentMethod, startDate, endDate, showToast]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      saleDate: toDateInputValue(new Date(), tz),
      customerName: "Walk-in Customer",
      paymentMethod: "cash",
      discount: "0",
      notes: "",
      items: [emptySaleItem()],
      clientRequestId: `sal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    });
    setModalOpen(true);
  };

  const openEdit = (sale) => {
    setEditing(sale);
    setForm({
      saleDate: toDateInputValue(sale.saleDate, tz),
      customerName: sale.customerName || "Walk-in Customer",
      paymentMethod: sale.paymentMethod || "cash",
      discount: String(sale.discount ?? 0),
      notes: sale.notes || "",
      items: (sale.items || []).map((i) => ({
        productId: String(i.product),
        quantity: String(i.quantity),
        sellingPrice: String(i.sellingPrice),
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
        if (prod) {
          next[idx].sellingPrice = String(prod.sellPrice ?? "");
        }
      }
      return { ...prev, items: next };
    });
  };

  const computeTotals = () => {
    let subtotal = 0;
    let estCost = 0;
    for (const item of form.items) {
      const qty = Number(item.quantity || 0);
      const price = Number(item.sellingPrice || 0);
      const prod = products.find((p) => p._id === item.productId);
      subtotal += qty * price;
      estCost += qty * (prod?.buyPrice || 0);
    }
    const discount = Math.max(0, Number(form.discount || 0));
    const total = Math.max(0, subtotal - discount);
    const estProfit = total - estCost;
    return { subtotal, discount, total, estCost, estProfit };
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
        saleDate: form.saleDate,
        customerName: form.customerName || "Walk-in Customer",
        paymentMethod: form.paymentMethod,
        discount: Number(form.discount || 0),
        notes: form.notes,
        items: validItems.map((i) => ({
          productId: i.productId,
          quantity: Number(i.quantity),
          sellingPrice: Number(i.sellingPrice || 0),
        })),
        ...(editing ? {} : { clientRequestId: form.clientRequestId }),
      };

      if (editing) {
        await apiRequest(`/sales/${editing._id}`, { method: "PUT", body: payload });
        showToast("Sale updated and inventory adjusted");
      } else {
        await apiRequest("/sales", { method: "POST", body: payload });
        showToast("Sale recorded and inventory reduced");
      }

      setModalOpen(false);
      loadSales();
      loadProducts();
    } catch (err) {
      showToast(err.message || "Failed to save sale", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/sales/${deleteTarget._id}`, { method: "DELETE" });
      showToast("Sale deleted and stock restored");
      setDeleteTarget(null);
      loadSales();
      loadProducts();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeleting(false);
    }
  };

  const totals = computeTotals();

  return (
    <>
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Sales Count</span>
          <div className="kpi-value">{summary.count}</div>
          <div className="kpi-meta">Matching current filters</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Revenue</span>
          <div className="kpi-value">{formatCurrency(summary.totalRevenue, sym)}</div>
          <div className="kpi-meta">Total sales value</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total COGS</span>
          <div className="kpi-value">{formatCurrency(summary.totalCost, sym)}</div>
          <div className="kpi-meta">Historical cost at time of sale</div>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Gross Profit</span>
          <div className="kpi-value" style={{ color: summary.totalGrossProfit >= 0 ? "var(--success)" : "var(--danger)" }}>
            {formatCurrency(summary.totalGrossProfit, sym)}
          </div>
          <div className="kpi-meta">Revenue minus COGS</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Sales History</h2>
            <div className="card-subtitle">Simple multi-product sales recording with automatic COGS &amp; stock deduction</div>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Record Sale
          </button>
        </div>

        <div className="card-body" style={{ borderBottom: "1px solid var(--border)", padding: "14px 20px" }}>
          <div className="filter-bar">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                className="input"
                placeholder="Search sale #, customer, or product..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select className="select" style={{ width: 150 }} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
              <option value="all">All Methods</option>
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="credit">Credit</option>
              <option value="other">Other</option>
            </select>

            <input type="date" className="input" style={{ width: 145 }} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <input type="date" className="input" style={{ width: 145 }} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </div>

        <div className="table-wrap">
          {loading ? (
            <div className="empty-state"><div className="spinner" /></div>
          ) : sales.length === 0 ? (
            <div className="empty-state">
              <ReceiptIndianRupee size={32} color="var(--text-muted)" />
              <div style={{ fontWeight: 600 }}>No sales recorded yet</div>
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                <Plus size={16} /> Record First Sale
              </button>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Sale #</th>
                  <th>Date</th>
                  <th>Customer / Method</th>
                  <th>Items Sold</th>
                  <th className="num">Revenue</th>
                  <th className="num">COGS</th>
                  <th className="num">Gross Profit</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s._id}>
                    <td style={{ fontWeight: 600 }}>{s.saleNumber}</td>
                    <td>{formatDate(s.saleDate, tz)}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{s.customerName}</div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)", textTransform: "uppercase" }}>{s.paymentMethod}</div>
                    </td>
                    <td>
                      {(s.items || []).map((item, idx) => (
                        <div key={idx} style={{ fontSize: 12.5 }}>
                          <strong>{item.productName}</strong> — {formatQty(item.quantity, item.unit)} × {formatCurrency(item.sellingPrice, sym)}
                        </div>
                      ))}
                    </td>
                    <td className="num" style={{ fontWeight: 700 }}>{formatCurrency(s.totalAmount, sym)}</td>
                    <td className="num">{formatCurrency(s.totalCost, sym)}</td>
                    <td className="num" style={{ color: s.grossProfit >= 0 ? "var(--success)" : "var(--danger)", fontWeight: 700 }}>
                      {formatCurrency(s.grossProfit, sym)}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <button type="button" className="btn btn-ghost btn-icon" onClick={() => openEdit(s)} title="Edit sale">
                        <Pencil size={16} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => setDeleteTarget(s)}
                        title="Delete sale"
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
        title={editing ? `Edit Sale — ${editing.saleNumber}` : "Record Sale"}
        subtitle="Select products and quantities. Selling and cost prices are preserved historically."
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="sale-form" className="btn btn-primary" disabled={saving}>
              {saving ? "Recording..." : editing ? "Update Sale" : "Save Sale"}
            </button>
          </>
        }
      >
        <form id="sale-form" onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="form-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
            <div className="form-field">
              <label className="form-label">Sale Date *</label>
              <input
                type="date"
                className="input"
                value={form.saleDate}
                onChange={(e) => setForm({ ...form, saleDate: e.target.value })}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">Customer / Note</label>
              <input
                type="text"
                className="input"
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                placeholder="Walk-in Customer"
              />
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
                <option value="card">Card</option>
                <option value="credit">Credit</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <label className="form-label" style={{ margin: 0 }}>Products Sold *</label>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setForm((prev) => ({ ...prev, items: [...prev.items, emptySaleItem()] }))}
              >
                <Plus size={14} /> Add Product Row
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {form.items.map((item, idx) => {
                const prod = products.find((p) => p._id === item.productId);
                const lineTotal = Number(item.quantity || 0) * Number(item.sellingPrice || 0);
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
                          {p.name} ({p.unit}) — Avail: {p.currentStock}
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
                      placeholder={`Sell (${sym})`}
                      value={item.sellingPrice}
                      onChange={(e) => updateItem(idx, "sellingPrice", e.target.value)}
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
              <label className="form-label">Discount ({sym})</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="input"
                value={form.discount}
                onChange={(e) => setForm({ ...form, discount: e.target.value })}
              />
            </div>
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
              flexWrap: "wrap",
              gap: 12,
              padding: "12px 14px",
              background: "var(--bg-subtle)",
              borderRadius: 10,
              border: "1px solid var(--border)",
            }}
          >
            <div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>Est. COGS: {formatCurrency(totals.estCost, sym)}</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: totals.estProfit >= 0 ? "var(--success)" : "var(--danger)" }}>
                Est. Gross Profit: {formatCurrency(totals.estProfit, sym)}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>Total Sale Amount</div>
              <div className="tabular" style={{ fontSize: 20, fontWeight: 800, color: "var(--accent)" }}>
                {formatCurrency(totals.total, sym)}
              </div>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Sale"
        confirmLabel="Delete & Restore Stock"
        message={`Delete sale ${deleteTarget?.saleNumber}? Sold item quantities will be restored back to inventory.`}
      />
    </>
  );
};
