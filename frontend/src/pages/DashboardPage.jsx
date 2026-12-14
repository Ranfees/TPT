import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  IndianRupee,
  ShoppingBag,
  Wallet,
  TrendingUp,
  Package,
  AlertTriangle,
  Boxes,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from "recharts";
import { apiRequest } from "../utils/api";
import { formatCurrency, formatDate, formatQty } from "../utils/format";
import { useAuth } from "../context/AuthContext";

const CATEGORY_COLORS = ["#b45309", "#166534", "#1d4ed8", "#9333ea", "#0d9488", "#d97706", "#be123c", "#64748b"];

export const DashboardPage = () => {
  const { settings } = useAuth();
  const sym = settings.currencySymbol || "₹";
  const tz = settings.timezone || "Asia/Kolkata";

  const [preset, setPreset] = useState("month");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [chartView, setChartView] = useState("daily");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (startDate || endDate) {
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
      } else {
        params.set("preset", preset);
      }
      const res = await apiRequest(`/dashboard?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err.message || "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [preset, startDate, endDate]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handlePresetChange = (nextPreset) => {
    setStartDate("");
    setEndDate("");
    setPreset(nextPreset);
  };

  if (loading && !data) {
    return (
      <div className="empty-state">
        <div className="spinner" />
        <div>Loading live business analytics...</div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="card">
        <div className="card-body empty-state">
          <AlertTriangle size={28} color="#b91c1c" />
          <div style={{ fontWeight: 600 }}>{error}</div>
          <button type="button" className="btn btn-primary" onClick={fetchDashboard}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  const today = data?.today || {};
  const period = data?.period || {};
  const inventory = data?.inventory || {};
  const charts = data?.charts || {};

  const activeSeries =
    chartView === "weekly"
      ? charts.weeklySeries || []
      : chartView === "monthly"
        ? charts.monthlySeries || []
        : charts.dailySeries || [];

  return (
    <>
      {/* Filter Bar */}
      <div className="card">
        <div className="card-body" style={{ padding: "14px 18px" }}>
          <div className="filter-bar" style={{ justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)" }}>Period:</span>
              <div className="tabs">
                {[
                  { id: "today", label: "Today" },
                  { id: "week", label: "This Week" },
                  { id: "month", label: "This Month" },
                  { id: "year", label: "This Year" },
                  { id: "all", label: "All Time" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`tab-btn ${!startDate && !endDate && preset === tab.id ? "active" : ""}`}
                    onClick={() => handlePresetChange(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <input
                type="date"
                className="input"
                style={{ width: 145, padding: "6px 10px" }}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                aria-label="Start date"
              />
              <span style={{ color: "var(--text-muted)" }}>to</span>
              <input
                type="date"
                className="input"
                style={{ width: 145, padding: "6px 10px" }}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="End date"
              />
              {(startDate || endDate) && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setStartDate("");
                    setEndDate("");
                  }}
                >
                  Clear
                </button>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={fetchDashboard} title="Refresh">
                <RefreshCw size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Today's Live Snapshot */}
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <h2 style={{ fontSize: 15, fontWeight: 700 }}>Today&apos;s Snapshot</h2>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
            Timezone: {data?.range?.timezone || tz}
          </span>
        </div>
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Today&apos;s Sales</span>
              <div className="kpi-icon" style={{ background: "var(--success-soft)", color: "var(--success)" }}>
                <IndianRupee size={17} />
              </div>
            </div>
            <div className="kpi-value">{formatCurrency(today.sales, sym)}</div>
            <div className="kpi-meta">{today.salesCount || 0} sale(s) recorded today</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Today&apos;s Purchases</span>
              <div className="kpi-icon" style={{ background: "var(--info-soft)", color: "var(--info)" }}>
                <ShoppingBag size={17} />
              </div>
            </div>
            <div className="kpi-value">{formatCurrency(today.purchases, sym)}</div>
            <div className="kpi-meta">{today.purchasesCount || 0} stock purchase(s)</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Today&apos;s Expenses</span>
              <div className="kpi-icon" style={{ background: "var(--warning-soft)", color: "var(--warning)" }}>
                <Wallet size={17} />
              </div>
            </div>
            <div className="kpi-value">{formatCurrency(today.expenses, sym)}</div>
            <div className="kpi-meta">{today.expensesCount || 0} operating expense(s)</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Today&apos;s Gross Profit</span>
              <div className="kpi-icon" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                <TrendingUp size={17} />
              </div>
            </div>
            <div className="kpi-value" style={{ color: (today.grossProfit || 0) >= 0 ? "var(--success)" : "var(--danger)" }}>
              {formatCurrency(today.grossProfit, sym)}
            </div>
            <div className="kpi-meta">COGS: {formatCurrency(today.cogs, sym)}</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Today&apos;s Net Profit</span>
              <div className="kpi-icon" style={{ background: (today.netProfit || 0) >= 0 ? "var(--success-soft)" : "var(--danger-soft)", color: (today.netProfit || 0) >= 0 ? "var(--success)" : "var(--danger)" }}>
                {(today.netProfit || 0) >= 0 ? <ArrowUpRight size={17} /> : <ArrowDownRight size={17} />}
              </div>
            </div>
            <div className="kpi-value" style={{ color: (today.netProfit || 0) >= 0 ? "var(--success)" : "var(--danger)" }}>
              {formatCurrency(today.netProfit, sym)}
            </div>
            <div className="kpi-meta">After operating expenses</div>
          </div>
        </div>
      </div>

      {/* Period Performance & Inventory Overview */}
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <h2 style={{ fontSize: 15, fontWeight: 700 }}>
            Selected Period Performance ({data?.range?.startYMD} to {data?.range?.endYMD})
          </h2>
          <Link to="/profit-loss" style={{ fontSize: 13, color: "var(--accent)", fontWeight: 600, textDecoration: "none" }}>
            View full P&amp;L →
          </Link>
        </div>
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Period Revenue</span>
              <div className="kpi-icon" style={{ background: "var(--bg-subtle)", color: "var(--text-primary)" }}>
                <IndianRupee size={17} />
              </div>
            </div>
            <div className="kpi-value">{formatCurrency(period.sales, sym)}</div>
            <div className="kpi-meta">Gross Margin: {period.grossMarginPct || 0}%</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Period Net Profit</span>
              <div className="kpi-icon" style={{ background: (period.netProfit || 0) >= 0 ? "var(--success-soft)" : "var(--danger-soft)", color: (period.netProfit || 0) >= 0 ? "var(--success)" : "var(--danger)" }}>
                <TrendingUp size={17} />
              </div>
            </div>
            <div className="kpi-value" style={{ color: (period.netProfit || 0) >= 0 ? "var(--success)" : "var(--danger)" }}>
              {formatCurrency(period.netProfit, sym)}
            </div>
            <div className="kpi-meta">
              Gross: {formatCurrency(period.grossProfit, sym)} • Net Margin: {period.netMarginPct || 0}%
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Total Products</span>
              <div className="kpi-icon" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                <Package size={17} />
              </div>
            </div>
            <div className="kpi-value">{inventory.totalProducts || 0}</div>
            <div className="kpi-meta">Active catalog items</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Inventory Value</span>
              <div className="kpi-icon" style={{ background: "var(--info-soft)", color: "var(--info)" }}>
                <Boxes size={17} />
              </div>
            </div>
            <div className="kpi-value">{formatCurrency(inventory.inventoryValue, sym)}</div>
            <div className="kpi-meta">Retail value: {formatCurrency(inventory.retailValue, sym)}</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Low / Out of Stock</span>
              <div className="kpi-icon" style={{ background: (inventory.lowStockCount + inventory.outOfStockCount) > 0 ? "var(--danger-soft)" : "var(--success-soft)", color: (inventory.lowStockCount + inventory.outOfStockCount) > 0 ? "var(--danger)" : "var(--success)" }}>
                <AlertTriangle size={17} />
              </div>
            </div>
            <div className="kpi-value">
              {(inventory.lowStockCount || 0) + (inventory.outOfStockCount || 0)}
            </div>
            <div className="kpi-meta">
              {inventory.outOfStockCount || 0} out of stock • {inventory.lowStockCount || 0} low stock
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row 1: Sales & Profit/Loss Trends */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Sales &amp; Purchase Trend</h3>
              <div className="card-subtitle">Revenue vs. stock replenishment over time</div>
            </div>
            <div className="tabs">
              {["daily", "weekly", "monthly"].map((v) => (
                <button
                  key={v}
                  type="button"
                  className={`tab-btn ${chartView === v ? "active" : ""}`}
                  onClick={() => setChartView(v)}
                  style={{ textTransform: "capitalize" }}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <div className="card-body" style={{ height: 300 }}>
            {activeSeries.length === 0 ? (
              <div className="empty-state">No sales or purchase data in this period yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={activeSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee6dc" />
                  <XAxis dataKey="key" tick={{ fontSize: 11, fill: "#685c54" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#685c54" }} />
                  <Tooltip formatter={(val) => formatCurrency(val, sym)} />
                  <Legend />
                  <Area type="monotone" dataKey="sales" name="Sales" stroke="#b45309" fill="#fde68a" fillOpacity={0.55} strokeWidth={2} />
                  <Area type="monotone" dataKey="purchases" name="Purchases" stroke="#1d4ed8" fill="#bfdbfe" fillOpacity={0.35} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Profit &amp; Loss Overview</h3>
              <div className="card-subtitle">Gross profit, expenses, and net profit ({chartView})</div>
            </div>
          </div>
          <div className="card-body" style={{ height: 300 }}>
            {activeSeries.length === 0 ? (
              <div className="empty-state">Record sales and expenses to visualize Profit &amp; Loss.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activeSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee6dc" />
                  <XAxis dataKey="key" tick={{ fontSize: 11, fill: "#685c54" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#685c54" }} />
                  <Tooltip formatter={(val) => formatCurrency(val, sym)} />
                  <Legend />
                  <Bar dataKey="grossProfit" name="Gross Profit" fill="#b45309" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#dc2626" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="netProfit" name="Net Profit" fill="#166534" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 2: Category Sales & Product Performance */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Category-Wise Sales</h3>
              <div className="card-subtitle">Revenue contribution across Bakery, Coolbar &amp; store categories</div>
            </div>
          </div>
          <div className="card-body" style={{ height: 290 }}>
            {(charts.categorySales || []).length === 0 ? (
              <div className="empty-state">No category sales recorded in this period.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.categorySales} layout="vertical" margin={{ left: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee6dc" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: "#685c54" }} />
                  <YAxis type="category" dataKey="category" width={90} tick={{ fontSize: 12, fill: "#221a15" }} />
                  <Tooltip formatter={(val) => formatCurrency(val, sym)} />
                  <Bar dataKey="revenue" name="Revenue" radius={[0, 4, 4, 0]}>
                    {(charts.categorySales || []).map((_, idx) => (
                      <Cell key={idx} fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Product Performance</h3>
              <div className="card-subtitle">Top products: revenue vs. gross profit</div>
            </div>
          </div>
          <div className="card-body" style={{ height: 290 }}>
            {(charts.productPerformance || []).length === 0 ? (
              <div className="empty-state">No product sales recorded in this period.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={(charts.productPerformance || []).slice(0, 6)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee6dc" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#685c54" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#685c54" }} />
                  <Tooltip formatter={(val) => formatCurrency(val, sym)} />
                  <Legend />
                  <Bar dataKey="revenue" name="Revenue" fill="#b45309" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="profit" name="Gross Profit" fill="#166534" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Tables: Top Selling, Low Stock Alerts, Recent Transactions */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Top-Selling Products</h3>
              <div className="card-subtitle">Ranked by revenue in selected period</div>
            </div>
            <Link to="/reports" className="btn btn-secondary btn-sm">
              Full Report
            </Link>
          </div>
          <div className="table-wrap">
            {(data?.topSellingProducts || []).length === 0 ? (
              <div className="empty-state">No sales recorded in this period.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="num">Qty Sold</th>
                    <th className="num">Revenue</th>
                    <th className="num">Gross Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topSellingProducts.map((item) => (
                    <tr key={item.productId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.name}</div>
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{item.category}</div>
                      </td>
                      <td className="num">{formatQty(item.quantitySold, item.unit)}</td>
                      <td className="num">{formatCurrency(item.revenue, sym)}</td>
                      <td className="num" style={{ color: item.profit >= 0 ? "var(--success)" : "var(--danger)", fontWeight: 600 }}>
                        {formatCurrency(item.profit, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Low-Stock &amp; Out-of-Stock Alerts</h3>
              <div className="card-subtitle">Items at or below minimum stock level</div>
            </div>
            <Link to="/inventory" className="btn btn-secondary btn-sm">
              Manage Stock
            </Link>
          </div>
          <div className="table-wrap">
            {(inventory.lowStockProducts || []).length === 0 ? (
              <div className="empty-state">All active products are well stocked.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="num">Current</th>
                    <th className="num">Min</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {inventory.lowStockProducts.map((p) => (
                    <tr key={p._id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{p.name}</div>
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{p.category}</div>
                      </td>
                      <td className="num">{formatQty(p.currentStock, p.unit)}</td>
                      <td className="num">{formatQty(p.lowStockLimit, p.unit)}</td>
                      <td>
                        {p.stockStatus === "out_of_stock" ? (
                          <span className="badge badge-danger">Out of Stock</span>
                        ) : (
                          <span className="badge badge-warning">Low Stock</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Recent Transactions</h3>
            <div className="card-subtitle">Latest sales, stock purchases, and operating expenses</div>
          </div>
        </div>
        <div className="table-wrap">
          {(data?.recentTransactions || []).length === 0 ? (
            <div className="empty-state">No transactions recorded yet. Start by adding products and recording a purchase or sale.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Reference</th>
                  <th>Details</th>
                  <th>Date</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.recentTransactions.map((tx) => (
                  <tr key={`${tx.type}-${tx.id}`}>
                    <td>
                      <span
                        className={`badge ${
                          tx.type === "sale"
                            ? "badge-success"
                            : tx.type === "purchase"
                              ? "badge-info"
                              : "badge-warning"
                        }`}
                        style={{ textTransform: "capitalize" }}
                      >
                        {tx.type}
                      </span>
                    </td>
                    <td style={{ fontWeight: 600 }}>{tx.reference}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{tx.title}</div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{tx.subtitle}</div>
                    </td>
                    <td>{formatDate(tx.date, tz)}</td>
                    <td className="num" style={{ fontWeight: 700 }}>
                      {formatCurrency(tx.amount, sym)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
};
