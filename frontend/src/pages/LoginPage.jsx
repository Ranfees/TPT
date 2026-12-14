import { useState } from "react";
import { Store, Lock, Mail, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export const LoginPage = () => {
  const { needsSetup, login, setupFirstAdmin } = useAuth();
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (needsSetup) {
        await setupFirstAdmin(name, email, password);
        showToast("Admin account created. Welcome to Thanal Profit Tracker!");
      } else {
        await login(email, password);
        showToast("Signed in successfully");
      }
    } catch (err) {
      setError(err.message || "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
          <div className="brand-badge" style={{ width: 44, height: 44, fontSize: 18 }}>
            <Store size={22} />
          </div>
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 800 }}>Thanal Profit Tracker</h1>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: 13 }}>
              Thanal Bakery &amp; Coolbar • Kerala
            </p>
          </div>
        </div>

        <h2 style={{ fontSize: 17, marginBottom: 6 }}>
          {needsSetup ? "Create First Admin Account" : "Admin Sign In"}
        </h2>
        <p style={{ margin: "0 0 18px", color: "var(--text-secondary)", fontSize: 13 }}>
          {needsSetup
            ? "Set up your primary administrator account to start tracking inventory and profit."
            : "Sign in to manage products, inventory, sales, purchases, and profit reports."}
        </p>

        {error && (
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              background: "var(--danger-soft)",
              color: "var(--danger)",
              fontSize: 13,
              marginBottom: 14,
              fontWeight: 500,
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {needsSetup && (
            <div className="form-field">
              <label className="form-label">Full Name</label>
              <div className="search-box">
                <User size={16} />
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. Ranfees"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          <div className="form-field">
            <label className="form-label">Email Address</label>
            <div className="search-box">
              <Mail size={16} />
              <input
                type="email"
                className="input"
                placeholder="admin@thanalbakery.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label">Password</label>
            <div className="search-box">
              <Lock size={16} />
              <input
                type="password"
                className="input"
                placeholder={needsSetup ? "Minimum 8 characters" : "Enter password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={needsSetup ? 8 : 1}
                required
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting} style={{ marginTop: 4, height: 42 }}>
            {submitting
              ? "Please wait..."
              : needsSetup
                ? "Create Admin & Continue"
                : "Sign In to Dashboard"}
          </button>
        </form>
      </div>
    </div>
  );
};
