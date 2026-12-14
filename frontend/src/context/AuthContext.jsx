import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiRequest } from "../utils/api";

const AuthContext = createContext(null);

const DEFAULT_SETTINGS = {
  businessName: "Thanal Bakery & Coolbar",
  businessSubtitle: "Bakery & Coolbar • Kerala, India",
  currency: "INR",
  currencySymbol: "₹",
  timezone: "Asia/Kolkata",
  productCategories: ["Bakery", "Chocolate", "Snacks", "Coolbar", "Fruits", "Milk", "Biscuits", "Other"],
  expenseCategories: ["Salary", "Rent", "Electricity", "Transportation", "Maintenance", "Packaging", "Other"],
  lowStockDefaultLimit: 5,
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadSettings = useCallback(async () => {
    try {
      const res = await apiRequest("/settings");
      if (res?.settings) setSettings(res.settings);
    } catch {
      // Fallback to defaults if unauthorized
    }
  }, []);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const setupRes = await apiRequest("/auth/setup-status");
      setNeedsSetup(Boolean(setupRes?.needsSetup));

      try {
        const meRes = await apiRequest("/auth/me");
        setUser(meRes.user);
        await loadSettings();
      } catch {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [loadSettings]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const login = async (email, password) => {
    const res = await apiRequest("/auth/login", {
      method: "POST",
      body: { email, password },
    });
    setUser(res.user);
    setNeedsSetup(false);
    await loadSettings();
    return res;
  };

  const setupFirstAdmin = async (name, email, password) => {
    const res = await apiRequest("/auth/setup-admin", {
      method: "POST",
      body: { name, email, password },
    });
    setUser(res.user);
    setNeedsSetup(false);
    await loadSettings();
    return res;
  };

  const logout = async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        settings,
        setSettings,
        loadSettings,
        needsSetup,
        loading,
        login,
        setupFirstAdmin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
