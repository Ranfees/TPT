import { useEffect, useState } from "react";
import { Plus, X, Save, Lock, Store } from "lucide-react";
import { apiRequest } from "../utils/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

const TIMEZONE_OPTIONS = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "UTC",
];

export const SettingsPage = () => {
  const { user, setUser, settings, setSettings } = useAuth();
  const { showToast } = useToast();

  const [bizForm, setBizForm] = useState({
    businessName: settings.businessName || "Thanal Bakery & Coolbar",
    businessSubtitle: settings.businessSubtitle || "",
    currency: settings.currency || "INR",
    currencySymbol: settings.currencySymbol || "₹",
    timezone: settings.timezone || "Asia/Kolkata",
    lowStockDefaultLimit: String(settings.lowStockDefaultLimit ?? 5),
    productCategories: settings.productCategories || [],
    expenseCategories: settings.expenseCategories || [],
  });

  const [newProdCat, setNewProdCat] = useState("");
  const [newExpCat, setNewExpCat] = useState("");
  const [savingBiz, setSavingBiz] = useState(false);

  const [profileForm, setProfileForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwForm, setPwForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    setBizForm({
      businessName: settings.businessName || "Thanal Bakery & Coolbar",
      businessSubtitle: settings.businessSubtitle || "",
      currency: settings.currency || "INR",
      currencySymbol: settings.currencySymbol || "₹",
      timezone: settings.timezone || "Asia/Kolkata",
      lowStockDefaultLimit: String(settings.lowStockDefaultLimit ?? 5),
      productCategories: settings.productCategories || [],
      expenseCategories: settings.expenseCategories || [],
    });
  }, [settings]);

  const handleSaveBusiness = async (e) => {
    e.preventDefault();
    setSavingBiz(true);
    try {
      const res = await apiRequest("/settings", {
        method: "PUT",
        body: {
          ...bizForm,
          lowStockDefaultLimit: Number(bizForm.lowStockDefaultLimit || 0),
        },
      });
      setSettings(res.settings);
      showToast("Business settings saved");
    } catch (err) {
      showToast(err.message || "Failed to save settings", "error");
    } finally {
      setSavingBiz(false);
    }
  };

  const addCategory = (field, value, setter) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (bizForm[field].includes(trimmed)) {
      setter("");
      return;
    }
    setBizForm((prev) => ({ ...prev, [field]: [...prev[field], trimmed] }));
    setter("");
  };

  const removeCategory = (field, value) => {
    if (bizForm[field].length <= 1) {
      showToast("At least one category must remain", "error");
      return;
    }
    setBizForm((prev) => ({ ...prev, [field]: prev[field].filter((c) => c !== value) }));
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest("/auth/profile", {
        method: "PUT",
        body: profileForm,
      });
      setUser(res.user);
      showToast("Account profile updated");
    } catch (err) {
      showToast(err.message || "Failed to update profile", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      showToast("New passwords do not match", "error");
      return;
    }
    setSavingPw(true);
    try {
      await apiRequest("/auth/password", {
        method: "PUT",
        body: {
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
        },
      });
      setPwForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      showToast("Password updated successfully");
    } catch (err) {
      showToast(err.message || "Failed to update password", "error");
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <form onSubmit={handleSaveBusiness} className="card">
        <div className="card-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Store size={18} color="var(--accent)" />
            <div>
              <h2 className="card-title">Business &amp; Category Settings</h2>
              <div className="card-subtitle">Configure business identity, currency, timezone, and categories</div>
            </div>
          </div>
          <button type="submit" className="btn btn-primary" disabled={savingBiz}>
            <Save size={15} /> {savingBiz ? "Saving..." : "Save Settings"}
          </button>
        </div>

        <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Business Name</label>
              <input
                type="text"
                className="input"
                value={bizForm.businessName}
                onChange={(e) => setBizForm({ ...bizForm, businessName: e.target.value })}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label">Business Subtitle / Location</label>
              <input
                type="text"
                className="input"
                value={bizForm.businessSubtitle}
                onChange={(e) => setBizForm({ ...bizForm, businessSubtitle: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label className="form-label">Currency Code</label>
              <input
                type="text"
                className="input"
                value={bizForm.currency}
                onChange={(e) => setBizForm({ ...bizForm, currency: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label className="form-label">Currency Symbol</label>
              <input
                type="text"
                className="input"
                value={bizForm.currencySymbol}
                onChange={(e) => setBizForm({ ...bizForm, currencySymbol: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label className="form-label">Timezone</label>
              <select
                className="select"
                value={bizForm.timezone}
                onChange={(e) => setBizForm({ ...bizForm, timezone: e.target.value })}
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz} value={tz}>{tz}</option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label className="form-label">Default Low-Stock Alert Threshold</label>
              <input
                type="number"
                min="0"
                className="input"
                value={bizForm.lowStockDefaultLimit}
                onChange={(e) => setBizForm({ ...bizForm, lowStockDefaultLimit: e.target.value })}
              />
            </div>
          </div>

          <div className="grid-2">
            <div style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 14 }}>
              <div className="form-label" style={{ marginBottom: 8 }}>Product Categories</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                {bizForm.productCategories.map((cat) => (
                  <span key={cat} className="badge badge-neutral" style={{ padding: "5px 10px" }}>
                    {cat}
                    <button
                      type="button"
                      onClick={() => removeCategory("productCategories", cat)}
                      style={{ border: "none", background: "transparent", cursor: "pointer", padding: 0, display: "grid", placeItems: "center" }}
                      aria-label={`Remove ${cat}`}
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  type="text"
                  className="input"
                  placeholder="Add product category..."
                  value={newProdCat}
                  onChange={(e) => setNewProdCat(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => addCategory("productCategories", newProdCat, setNewProdCat)}
                >
                  <Plus size={15} /> Add
                </button>
              </div>
            </div>

            <div style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 14 }}>
              <div className="form-label" style={{ marginBottom: 8 }}>Expense Categories</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                {bizForm.expenseCategories.map((cat) => (
                  <span key={cat} className="badge badge-neutral" style={{ padding: "5px 10px" }}>
                    {cat}
                    <button
                      type="button"
                      onClick={() => removeCategory("expenseCategories", cat)}
                      style={{ border: "none", background: "transparent", cursor: "pointer", padding: 0, display: "grid", placeItems: "center" }}
                      aria-label={`Remove ${cat}`}
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  type="text"
                  className="input"
                  placeholder="Add expense category..."
                  value={newExpCat}
                  onChange={(e) => setNewExpCat(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => addCategory("expenseCategories", newExpCat, setNewExpCat)}
                >
                  <Plus size={15} /> Add
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>

      <div className="grid-2">
        <form onSubmit={handleSaveProfile} className="card">
          <div className="card-header">
            <h3 className="card-title">Account Profile</h3>
          </div>
          <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="form-field">
              <label className="form-label">Full Name</label>
              <input
                type="text"
                className="input"
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">Email Address</label>
              <input
                type="email"
                className="input"
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                required
              />
            </div>
            <div>
              <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                {savingProfile ? "Saving..." : "Update Profile"}
              </button>
            </div>
          </div>
        </form>

        <form onSubmit={handleChangePassword} className="card">
          <div className="card-header">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Lock size={16} color="var(--accent)" />
              <h3 className="card-title">Change Password</h3>
            </div>
          </div>
          <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="form-field">
              <label className="form-label">Current Password</label>
              <input
                type="password"
                className="input"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">New Password (min 8 characters)</label>
              <input
                type="password"
                className="input"
                minLength={8}
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">Confirm New Password</label>
              <input
                type="password"
                className="input"
                minLength={8}
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                required
              />
            </div>
            <div>
              <button type="submit" className="btn btn-secondary" disabled={savingPw}>
                {savingPw ? "Updating..." : "Change Password"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
