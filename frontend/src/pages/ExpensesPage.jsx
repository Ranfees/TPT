import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Pencil, Trash2, Wallet } from "lucide-react";
import { apiRequest } from "../utils/api";
import { formatCurrency, formatDate, toDateInputValue } from "../utils/format";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Modal } from "../components/Modal";
import { ConfirmDialog } from "../components/ConfirmDialog";

export const ExpensesPage = () => {
  const { settings } = useAuth();
  const { showToast } = useToast();
  const sym = settings.currencySymbol || "₹";
  const tz = settings.timezone || "Asia/Kolkata";
  const categories = settings.expenseCategories || [
    "Salary",
    "Rent",
    "Electricity",
    "Transportation",
    "Maintenance",
    "Packaging",
    "Other",
  ];

  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState({ count: 0, totalAmount: 0 });
  const [monthlySummary, setMonthlySummary] = useState([]);
  const [categorySummary, setCategorySummary] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    title: "",
    category: categories[0] || "Other",
    amount: "",
    expenseDate: toDateInputValue(new Date(), tz),
    paymentMethod: "cash",
    paidTo: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (category !== "all") params.set("category", category);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      const res = await apiRequest(`/expenses?${params.toString()}`);
      setExpenses(res.expenses || []);
      setSummary(res.summary || { count: 0, totalAmount: 0 });
      setMonthlySummary(res.monthlySummary || []);
      setCategorySummary(res.categorySummary || []);
    } catch (err) {
      showToast(err.message || "Failed to load expenses", "error");
    } finally {
      setLoading(false);
    }
  }, [search, category, startDate, endDate, showToast]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: "",
      category: categories[0] || "Other",
      amount: "",
      expenseDate: toDateInputValue(new Date(), tz),
      paymentMethod: "cash",
      paidTo: "",
      notes: "",
    });
    setModalOpen(true);
  };

  const openEdit = (exp) => {
    setEditing(exp);
    setForm({
      title: exp.title || "",
      category: exp.category || categories[0],
      amount: String(exp.amount ?? ""),
      expenseDate: toDateInputValue(exp.expenseDate, tz),
      paymentMethod: exp.paymentMethod || "cash",
      paidTo: exp.paidTo || "",
      notes: exp.notes || "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        amount: Number(form.amount),
      };
      if (editing) {
        await apiRequest(`/expenses/${editing._id}`, { method: "PUT", body: payload });
        showToast("Expense updated successfully");
      } else {
        await apiRequest("/expenses", { method: "POST", body: payload });
        showToast("Expense recorded successfully");
      }
      setModalOpen(false);
      loadExpenses();
    } catch (err) {
      showToast(err.message || "Failed to save expense", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/expenses/${deleteTarget._id}`, { method: "DELETE" });
      showToast("Expense deleted");
      setDeleteTarget(null);
      loadExpenses();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <div className="grid-3">
        <div className="kpi-card">
          <span className="kpi-label">Total Operating Expenses</span>
          <div className="kpi-value" style={{ color: "var(--danger)" }}>{formatCurrency(summary.totalAmount, sym)}</div>
          <div className="kpi-meta">{summary.count} expense entries</div>
        </div>

        <div className="card" style={{ padding: "14px 18px" }}>
          <div className="kpi-label" style={{ marginBottom: 8 }}>Monthly Summary</div>
          {monthlySummary.length === 0 ? (
            <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>No data</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {monthlySummary.slice(0, 3).map((m) => (
                <div key={m.month} style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                  <span style={{ color: "var(--text-secondary)" }}>{m.month}</span>
                  <span className="tabular" style={{ fontWeight: 700 }}>{formatCurrency(m.total, sym)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ padding: "14px 18px" }}>
          <div className="kpi-label" style={{ marginBottom: 8 }}>Top Expense Categories</div>
          {categorySummary.length === 0 ? (
            <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>No data</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {categorySummary.slice(0, 3).map((c) => (
                <div key={c.category} style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                  <span style={{ color: "var(--text-secondary)" }}>{c.category}</span>
                  <span className="tabular" style={{ fontWeight: 700 }}>{formatCurrency(c.total, sym)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Operating Expense Ledger</h2>
            <div className="card-subtitle">Track rent, salary, electricity, packaging, maintenance &amp; delivery costs</div>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Add Expense
          </button>
        </div>

        <div className="card-body" style={{ borderBottom: "1px solid var(--border)", padding: "14px 20px" }}>
          <div className="filter-bar">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                className="input"
                placeholder="Search expense title, payee, or notes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select className="select" style={{ width: 165 }} value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <input type="date" className="input" style={{ width: 145 }} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <input type="date" className="input" style={{ width: 145 }} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </div>

        <div className="table-wrap">
          {loading ? (
            <div className="empty-state"><div className="spinner" /></div>
          ) : expenses.length === 0 ? (
            <div className="empty-state">
              <Wallet size={32} color="var(--text-muted)" />
              <div style={{ fontWeight: 600 }}>No expenses found</div>
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                <Plus size={16} /> Add Expense
              </button>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Paid To</th>
                  <th>Method</th>
                  <th className="num">Amount</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((exp) => (
                  <tr key={exp._id}>
                    <td>{formatDate(exp.expenseDate, tz)}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{exp.title}</div>
                      {exp.notes && <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{exp.notes}</div>}
                    </td>
                    <td><span className="badge badge-neutral">{exp.category}</span></td>
                    <td>{exp.paidTo || "-"}</td>
                    <td style={{ textTransform: "uppercase", fontSize: 12 }}>{exp.paymentMethod}</td>
                    <td className="num" style={{ fontWeight: 700, color: "var(--danger)" }}>
                      {formatCurrency(exp.amount, sym)}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <button type="button" className="btn btn-ghost btn-icon" onClick={() => openEdit(exp)} title="Edit expense">
                        <Pencil size={16} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => setDeleteTarget(exp)}
                        title="Delete expense"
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
        title={editing ? "Edit Expense" : "Record Operating Expense"}
        subtitle="All expense amounts and details remain fully editable."
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="expense-form" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving..." : editing ? "Save Changes" : "Add Expense"}
            </button>
          </>
        }
      >
        <form id="expense-form" onSubmit={handleSave} className="form-grid">
          <div className="form-field full">
            <label className="form-label">Expense Title *</label>
            <input
              type="text"
              className="input"
              placeholder="e.g. Monthly Shop Rent, KSEB Electricity Bill, Bakery Boxes"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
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
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Amount ({sym}) *</label>
            <input
              type="number"
              step="0.01"
              min="0"
              className="input"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-label">Date *</label>
            <input
              type="date"
              className="input"
              value={form.expenseDate}
              onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
              required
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
              <option value="bank">Bank Transfer</option>
              <option value="card">Card</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="form-field full">
            <label className="form-label">Paid To (Optional)</label>
            <input
              type="text"
              className="input"
              value={form.paidTo}
              onChange={(e) => setForm({ ...form, paidTo: e.target.value })}
              placeholder="Recipient / Vendor name"
            />
          </div>

          <div className="form-field full">
            <label className="form-label">Notes (Optional)</label>
            <textarea
              rows={2}
              className="textarea"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Expense"
        confirmLabel="Delete Expense"
        message={`Permanently delete "${deleteTarget?.title}" (${formatCurrency(deleteTarget?.amount, sym)})? This will update Profit & Loss calculations immediately.`}
      />
    </>
  );
};
