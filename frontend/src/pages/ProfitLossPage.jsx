import { useCallback, useEffect, useState } from "react";
import { Info, TrendingUp, Download } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { apiRequest, downloadFile } from "../utils/api";
import { formatCurrency } from "../utils/format";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export const ProfitLossPage = () => {
  const { settings } = useAuth();
  const { showToast } = useToast();
  const sym = settings.currencySymbol || "₹";

  const [granularity, setGranularity] = useState("monthly");
  const [preset, setPreset] = useState("year");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadPL = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ granularity });
      if (startDate || endDate) {
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
      } else {
        params.set("preset", preset);
      }
      const res = await apiRequest(`/profit-loss?${params.toString()}`);
      setData(res);
    } catch (err) {
      showToast(err.message || "Failed to load Profit & Loss", "error");
    } finally {
      setLoading(false);
    }
  }, [granularity, preset, startDate, endDate, showToast]);

  useEffect(() => {
    loadPL();
  }, [loadPL]);

  const handleExportCSV = async () => {
    try {
      const params = new URLSearchParams({ format: "csv" });
      if (startDate || endDate) {
        params.set("period", "custom");
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
      } else {
        params.set("period", preset);
      }
      await downloadFile(`/reports/profit-loss?${params.toString()}`, "tpt-profit-loss.csv");
      showToast("Profit & Loss CSV exported");
    } catch (err) {
      showToast(err.message || "Export failed", "error");
    }
  };

  const s = data?.summary || {};
  const periods = data?.periods || [];
  const expenseBreakdown = data?.expenseBreakdown || [];
  const categoryProfitability = data?.categoryProfitability || [];

  return (
    <>
      <div className="card">
        <div className="card-body" style={{ padding: "14px 20px" }}>
          <div className="filter-bar" style={{ justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)" }}>Breakdown:</span>
              <div className="tabs">
                {["daily", "weekly", "monthly", "yearly"].map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={`tab-btn ${granularity === g ? "active" : ""}`}
                    onClick={() => setGranularity(g)}
                    style={{ textTransform: "capitalize" }}
                  >
                    {g}
                  </button>
                ))}
              </div>

              <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginLeft: 6 }}>Range:</span>
              <select
                className="select"
                style={{ width: 145 }}
                value={startDate || endDate ? "custom" : preset}
                onChange={(e) => {
                  setStartDate("");
                  setEndDate("");
                  setPreset(e.target.value);
                }}
              >
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="year">This Year</option>
                <option value="all">All Time</option>
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <input type="date" className="input" style={{ width: 145 }} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              <input type="date" className="input" style={{ width: 145 }} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCSV}>
                <Download size={14} /> Export CSV
              </button>
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="empty-state"><div className="spinner" /></div>
      ) : (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">Revenue (Total Sales)</span>
              <div className="kpi-value">{formatCurrency(s.revenue, sym)}</div>
              <div className="kpi-meta">{s.salesCount || 0} completed sales</div>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">COGS (Cost of Goods Sold)</span>
              <div className="kpi-value">{formatCurrency(s.cogs, sym)}</div>
              <div className="kpi-meta">Weighted-average historical cost</div>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">Gross Profit</span>
              <div className="kpi-value" style={{ color: (s.grossProfit || 0) >= 0 ? "var(--success)" : "var(--danger)" }}>
                {formatCurrency(s.grossProfit, sym)}
              </div>
              <div className="kpi-meta">Gross Margin: {s.grossMarginPct || 0}%</div>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">Operating Expenses</span>
              <div className="kpi-value" style={{ color: "var(--danger)" }}>
                {formatCurrency(s.operatingExpenses, sym)}
              </div>
              <div className="kpi-meta">{s.expensesCount || 0} expense records</div>
            </div>

            <div className="kpi-card" style={{ borderColor: (s.netProfit || 0) >= 0 ? "#86efac" : "#fca5a5" }}>
              <span className="kpi-label">Net Profit</span>
              <div className="kpi-value" style={{ color: (s.netProfit || 0) >= 0 ? "var(--success)" : "var(--danger)" }}>
                {formatCurrency(s.netProfit, sym)}
              </div>
              <div className="kpi-meta">Net Margin: {s.netMarginPct || 0}%</div>
            </div>
          </div>

          {/* Accounting Explanation Banner */}
          <div
            className="card"
            style={{ background: "#fffbeb", borderColor: "#fde68a", padding: "14px 18px", display: "flex", gap: 12, alignItems: "flex-start" }}
          >
            <Info size={18} color="#b45309" style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: 13, color: "#78350f", lineHeight: 1.55 }}>
              <strong>Accounting Accuracy ({data?.accountingRules?.method}):</strong> {data?.accountingRules?.note}{" "}
              Stock purchases in this period totaled{" "}
              <strong>{formatCurrency(s.purchasesTotal, sym)}</strong> (tracked as inventory asset replenishment; remaining stock on hand is valued at{" "}
              <strong>{formatCurrency(s.inventoryValuation, sym)}</strong>).
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Profit &amp; Loss Trend ({granularity})</h3>
                <div className="card-subtitle">Revenue, COGS, Expenses, and Net Profit across periods</div>
              </div>
            </div>
            <div className="card-body" style={{ height: 320 }}>
              {periods.length === 0 ? (
                <div className="empty-state">No financial activity in this range yet.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={periods}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eee6dc" />
                    <XAxis dataKey="key" tick={{ fontSize: 11, fill: "#685c54" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#685c54" }} />
                    <Tooltip formatter={(val) => formatCurrency(val, sym)} />
                    <Legend />
                    <Bar dataKey="revenue" name="Revenue" fill="#b45309" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="cogs" name="COGS" fill="#64748b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="operatingExpenses" name="Expenses" fill="#dc2626" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="netProfit" name="Net Profit" fill="#166534" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Period-by-Period P&amp;L Statement</h3>
                <div className="card-subtitle">
                  Range: {data?.range?.startYMD} to {data?.range?.endYMD}
                </div>
              </div>
            </div>
            <div className="table-wrap">
              {periods.length === 0 ? (
                <div className="empty-state">No records for selected period.</div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Period</th>
                      <th className="num">Sales #</th>
                      <th className="num">Revenue</th>
                      <th className="num">COGS</th>
                      <th className="num">Gross Profit</th>
                      <th className="num">Op. Expenses</th>
                      <th className="num">Net Profit</th>
                      <th className="num">Net Margin</th>
                      <th className="num">Stock Purchases (Info)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {periods.map((row) => (
                      <tr key={row.key}>
                        <td style={{ fontWeight: 600 }}>{row.key}</td>
                        <td className="num">{row.salesCount}</td>
                        <td className="num">{formatCurrency(row.revenue, sym)}</td>
                        <td className="num">{formatCurrency(row.cogs, sym)}</td>
                        <td className="num" style={{ fontWeight: 600, color: row.grossProfit >= 0 ? "var(--success)" : "var(--danger)" }}>
                          {formatCurrency(row.grossProfit, sym)}
                        </td>
                        <td className="num" style={{ color: "var(--danger)" }}>{formatCurrency(row.operatingExpenses, sym)}</td>
                        <td className="num" style={{ fontWeight: 800, color: row.netProfit >= 0 ? "var(--success)" : "var(--danger)" }}>
                          {formatCurrency(row.netProfit, sym)}
                        </td>
                        <td className="num">{row.netMarginPct}%</td>
                        <td className="num" style={{ color: "var(--text-secondary)" }}>{formatCurrency(row.purchasesTotal, sym)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Category Profitability</h3>
              </div>
              <div className="table-wrap">
                {categoryProfitability.length === 0 ? (
                  <div className="empty-state">No sales recorded.</div>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th className="num">Revenue</th>
                        <th className="num">COGS</th>
                        <th className="num">Gross Profit</th>
                        <th className="num">Margin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categoryProfitability.map((c) => (
                        <tr key={c.category}>
                          <td style={{ fontWeight: 600 }}>{c.category}</td>
                          <td className="num">{formatCurrency(c.revenue, sym)}</td>
                          <td className="num">{formatCurrency(c.cost, sym)}</td>
                          <td className="num" style={{ fontWeight: 700, color: c.profit >= 0 ? "var(--success)" : "var(--danger)" }}>
                            {formatCurrency(c.profit, sym)}
                          </td>
                          <td className="num">{c.marginPct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Operating Expense Breakdown</h3>
              </div>
              <div className="table-wrap">
                {expenseBreakdown.length === 0 ? (
                  <div className="empty-state">No expenses recorded.</div>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th className="num">Amount</th>
                        <th className="num">Share %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expenseBreakdown.map((e) => (
                        <tr key={e.category}>
                          <td style={{ fontWeight: 600 }}>{e.category}</td>
                          <td className="num" style={{ fontWeight: 700 }}>{formatCurrency(e.amount, sym)}</td>
                          <td className="num">{e.sharePct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
};
