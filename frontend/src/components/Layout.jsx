import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  Boxes,
  ShoppingCart,
  ReceiptIndianRupee,
  Wallet,
  TrendingUp,
  FileBarChart2,
  Settings,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV_ITEMS = [
  { section: "Overview", items: [{ to: "/", label: "Dashboard", icon: LayoutDashboard }] },
  {
    section: "Operations",
    items: [
      { to: "/sales", label: "Sales", icon: ReceiptIndianRupee },
      { to: "/purchases", label: "Purchases", icon: ShoppingCart },
      { to: "/expenses", label: "Expenses", icon: Wallet },
      { to: "/products", label: "Products", icon: Package },
      { to: "/inventory", label: "Inventory", icon: Boxes },
    ],
  },
  {
    section: "Financials",
    items: [
      { to: "/profit-loss", label: "Profit & Loss", icon: TrendingUp },
      { to: "/reports", label: "Reports & Export", icon: FileBarChart2 },
      { to: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

const ROUTE_TITLES = {
  "/": "Dashboard",
  "/products": "Product Catalog",
  "/inventory": "Inventory & Stock Control",
  "/purchases": "Purchase Management",
  "/sales": "Sales Recording",
  "/expenses": "Operating Expenses",
  "/profit-loss": "Profit & Loss Statement",
  "/reports": "Reports & Analytics",
  "/settings": "Business & Account Settings",
};

export const Layout = () => {
  const { user, settings, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const pageTitle = ROUTE_TITLES[location.pathname] || "Thanal Profit Tracker";
  const initials = (user?.name || "A")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      <div
        className={`sidebar-overlay ${mobileOpen ? "open" : ""}`}
        onClick={() => setMobileOpen(false)}
      />

      <aside className={`sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
        <div className="sidebar-header">
          <div className="brand-mark">
            <div className="brand-badge">T</div>
            <div className="brand-text">
              <div className="brand-title">{settings.businessName || "Thanal Bakery & Coolbar"}</div>
              <div className="brand-sub">Profit Tracker</div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-icon desktop-collapse-btn"
            onClick={() => setCollapsed((c) => !c)}
            style={{ color: "#e7ddd4" }}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>

          {mobileOpen && (
            <button
              type="button"
              className="btn btn-ghost btn-icon mobile-menu-btn"
              onClick={() => setMobileOpen(false)}
              style={{ color: "#e7ddd4" }}
            >
              <X size={18} />
            </button>
          )}
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((group) => (
            <div key={group.section}>
              <div className="nav-section-label">{group.section}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === "/"}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                    title={collapsed ? item.label : undefined}
                  >
                    <Icon size={18} style={{ flexShrink: 0 }} />
                    <span className="nav-label">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="avatar-circle">{initials}</div>
            <div className="sidebar-user-meta" style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#fffaf3", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {user?.name}
              </div>
              <div style={{ fontSize: 11, color: "var(--text-sidebar-muted)", textTransform: "capitalize" }}>
                {user?.role}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="nav-item"
            onClick={logout}
            style={{ border: "none", background: "transparent", cursor: "pointer", width: "100%", textAlign: "left" }}
            title={collapsed ? "Sign out" : undefined}
          >
            <LogOut size={18} style={{ flexShrink: 0 }} />
            <span className="nav-label">Sign Out</span>
          </button>
        </div>
      </aside>

      <div className={`main-area ${collapsed ? "collapsed" : ""}`}>
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-secondary btn-icon mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <div>
              <h1 className="topbar-title">{pageTitle}</h1>
            </div>
          </div>

          <div className="topbar-right">
            <span className="badge badge-neutral">
              {settings.currencySymbol} {settings.currency} • {settings.timezone}
            </span>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
