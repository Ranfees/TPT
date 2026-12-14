import { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { apiRequest, downloadFile } from "../utils/api";
import { formatCurrency } from "../utils/format";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

const REPORT_TYPES = [
  { id: "profit-loss", label: "Profit & Loss Report" },
  { id: "sales", label: "Sales Report" },
  { id: "purchases", label: "Purchase Report" },
  { id: "expenses", label: "Expense Report" },
  { id: "inventory", label: "Inventory Valuation Report" },
  { id: "product-performance", label: "Product Performance Report" },
];

const CURRENCY_KEYS = new Set([
  "totalAmount",
  "totalCost",
  "grossProfit",
  "paidAmount",
  "amount",
  "buyPrice",
  "sellPrice",
  "stockValue",
  "revenue",
  "cost",
  "profit",
  "sales",
  "cogs",
  "expenses",
  "netProfit",
  "purchases",
]);

export const ReportsPage = () => {
  const { settings } = useAuth();
  const { showToast } = useToast();
  const sym = settings.currencySymbol || "₹";

  const [reportType, setReportType] = useState("profit-loss");
  const [period, setPeriod] = useState("monthly");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate || endDate) {
        params.set("period", "custom");
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
      } else {
        params.set("period", period);
      }
      const res = await apiRequest(`/reports/${reportType}?${params.toString()}`);
      setReport(res);
    } catch (err) {
      showToast(err.message || "Failed to generate report", "error");
    } finally {
      setLoading(false);
    }
  }, [reportType, period, startDate, endDate, showToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExportCSV = async () => {
    try {
      const params = new URLSearchParams({ format: "csv" });
      if (startDate || endDate) {
        params.set("period", "custom");
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
      } else {
        params.set("period", period);
      }
      await downloadFile(
        `/reports/${reportType}?${params.toString()}`,
        `tpt-${reportType}-${report?.range?.startYMD || "report"}.csv`
      );
      showToast("CSV report downloaded");
    } catch (err) {
      showToast(err.message || "Export failed", "error");
    }
  };

  const columns = report?.columns || [];
  const rows = report?.rows || [];

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">Reports &amp; CSV Export</h2>
          <div className="card-subtitle">
            {report?.range ? `Showing data from ${report.range.startYMD} to ${report.range.endYMD}` : "Select report type and period"}
          </div>
        </div>
        <button type="button" className="btn btn-primary" onClick={handleExportCSV} disabled={loading}>
          <Download size={16} /> Export CSV / Excel
        </button>
      </div>

      <div className="card-body" style={{ borderBottom: "1px solid var(--border)", padding: "14px 20px" }}>
        <div className="filter-bar">
          <select className="select" style={{ width: 235 }} value={reportType} onChange={(e) => setReportType(e.target.value)}>
            {REPORT_TYPES.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>

          {reportType !== "inventory" && (
            <>
              <div className="tabs">
                {[
                  { id: "daily", label: "Daily" },
                  { id: "weekly", label: "Weekly" },
                  { id: "monthly", label: "Monthly" },
                  { id: "yearly", label: "Yearly" },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`tab-btn ${!startDate && !endDate && period === p.id ? "active" : ""}`}
                    onClick={() => {
                      setStartDate("");
                      setEndDate("");
                      setPeriod(p.id);
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <input type="date" className="input" style={{ width: 145 }} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              <input type="date" className="input" style={{ width: 145 }} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </>
          )}
        </div>
      </div>

      <div className="table-wrap">
        {loading ? (
          <div className="empty-state"><div className="spinner" /></div>
        ) : rows.length === 0 ? (
          <div className="empty-state">
            <FileSpreadsheet size={32} color="var(--text-muted)" />
            <div style={{ fontWeight: 600 }}>No report rows for this period</div>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col.key} className={CURRENCY_KEYS.has(col.key) || col.key.includes("Count") || col.key.includes("Stock") || col.key.includes("Limit") || col.key.includes("Qty") || col.key.includes("Pct") ? "num" : ""}>
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {columns.map((col) => {
                    const val = row[col.key];
                    const isCurrency = CURRENCY_KEYS.has(col.key);
                    const isNum =
                      isCurrency ||
                      col.key.includes("Count") ||
                      col.key.includes("Stock") ||
                      col.key.includes("Limit") ||
                      col.key.includes("quantity") ||
                      col.key.includes("Pct");
                    return (
                      <td key={col.key} className={isNum ? "num" : ""}>
                        {isCurrency
                          ? formatCurrency(val, sym)
                          : col.key === "marginPct"
                            ? `${val}%`
                            : val ?? "-"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
