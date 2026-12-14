export const formatCurrency = (value, symbol = "₹") => {
  const num = Number(value || 0);
  const absFormatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(num));
  return `${num < 0 ? "-" : ""}${symbol}${absFormatted}`;
};

export const formatQty = (value, unit = "") => {
  const num = Number(value || 0);
  const formatted = Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, "");
  return unit ? `${formatted} ${unit}` : formatted;
};

export const formatDate = (dateValue, timeZone = "Asia/Kolkata") => {
  if (!dateValue) return "-";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone,
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(dateValue));
  } catch {
    return new Date(dateValue).toLocaleDateString();
  }
};

export const formatDateTime = (dateValue, timeZone = "Asia/Kolkata") => {
  if (!dateValue) return "-";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone,
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(dateValue));
  } catch {
    return new Date(dateValue).toLocaleString();
  }
};

export const toDateInputValue = (dateValue = new Date(), timeZone = "Asia/Kolkata") => {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(dateValue));
    const map = {};
    for (const p of parts) {
      if (p.type !== "literal") map[p.type] = p.value;
    }
    return `${map.year}-${map.month}-${map.day}`;
  } catch {
    return new Date(dateValue).toISOString().slice(0, 10);
  }
};

export const PRODUCT_UNITS = [
  { value: "piece", label: "Piece (pcs)", productType: "piece" },
  { value: "packet", label: "Packet (pkt)", productType: "piece" },
  { value: "kg", label: "Kilogram (kg)", productType: "weight" },
  { value: "gram", label: "Gram (g)", productType: "weight" },
  { value: "litre", label: "Litre (L)", productType: "weight" },
  { value: "ml", label: "Millilitre (ml)", productType: "weight" },
];
