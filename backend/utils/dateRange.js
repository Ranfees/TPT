const DEFAULT_TZ = "Asia/Kolkata";

const pad2 = (n) => String(n).padStart(2, "0");

/**
 * Formats a Date into YYYY-MM-DD in the target IANA timezone.
 */
const formatDateInTZ = (date, timeZone = DEFAULT_TZ) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(date));

  const map = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
};

/**
 * Computes the UTC offset in minutes for a given IANA timezone at a reference date.
 */
const getTimezoneOffsetMinutes = (timeZone = DEFAULT_TZ, refDate = new Date()) => {
  const utcStr = refDate.toLocaleString("en-US", { timeZone: "UTC" });
  const tzStr = refDate.toLocaleString("en-US", { timeZone });
  const utcTime = new Date(utcStr).getTime();
  const tzTime = new Date(tzStr).getTime();
  return Math.round((tzTime - utcTime) / 60000);
};

/**
 * Converts a YYYY-MM-DD local date in `timeZone` to UTC start/end Date objects.
 */
const getDayBoundsUTC = (ymd, timeZone = DEFAULT_TZ) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const approxUTC = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  const offsetMin = getTimezoneOffsetMinutes(timeZone, approxUTC);
  const start = new Date(approxUTC.getTime() - offsetMin * 60000);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000 - 1);
  return { start, end };
};

/**
 * Builds start and end UTC Dates for a preset or custom date range in `timeZone`.
 * Presets: today, yesterday, week, month, year, last30, all, custom
 */
const resolveDateRange = ({ preset = "month", startDate, endDate, timeZone = DEFAULT_TZ }) => {
  const now = new Date();
  const todayYMD = formatDateInTZ(now, timeZone);
  const [ty, tm, td] = todayYMD.split("-").map(Number);

  if (startDate || endDate) {
    const startYMD = startDate ? startDate.slice(0, 10) : "2000-01-01";
    const endYMD = endDate ? endDate.slice(0, 10) : todayYMD;
    return {
      start: getDayBoundsUTC(startYMD, timeZone).start,
      end: getDayBoundsUTC(endYMD, timeZone).end,
      startYMD,
      endYMD,
    };
  }

  let startYMD = todayYMD;
  let endYMD = todayYMD;

  if (preset === "today") {
    startYMD = todayYMD;
  } else if (preset === "yesterday") {
    const dt = new Date(Date.UTC(ty, tm - 1, td - 1));
    startYMD = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
    endYMD = startYMD;
  } else if (preset === "week") {
    // Last 7 days including today (or start of week Mon-Sun; let's support ISO week start Monday)
    const dt = new Date(Date.UTC(ty, tm - 1, td));
    const dayOfWeek = dt.getUTCDay(); // 0=Sun..6=Sat
    const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    dt.setUTCDate(dt.getUTCDate() - diffToMon);
    startYMD = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  } else if (preset === "last7") {
    const dt = new Date(Date.UTC(ty, tm - 1, td - 6));
    startYMD = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  } else if (preset === "last30") {
    const dt = new Date(Date.UTC(ty, tm - 1, td - 29));
    startYMD = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  } else if (preset === "month") {
    startYMD = `${ty}-${pad2(tm)}-01`;
  } else if (preset === "year") {
    startYMD = `${ty}-01-01`;
  } else if (preset === "all") {
    startYMD = "2000-01-01";
  }

  return {
    start: getDayBoundsUTC(startYMD, timeZone).start,
    end: getDayBoundsUTC(endYMD, timeZone).end,
    startYMD,
    endYMD,
  };
};

const getMonthKeyInTZ = (date, timeZone = DEFAULT_TZ) => {
  return formatDateInTZ(date, timeZone).slice(0, 7); // YYYY-MM
};

const getYearKeyInTZ = (date, timeZone = DEFAULT_TZ) => {
  return formatDateInTZ(date, timeZone).slice(0, 4); // YYYY
};

const getWeekKeyInTZ = (date, timeZone = DEFAULT_TZ) => {
  const ymd = formatDateInTZ(date, timeZone);
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = dt.getUTCDay();
  const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  dt.setUTCDate(dt.getUTCDate() - diffToMon);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
};

module.exports = {
  DEFAULT_TZ,
  formatDateInTZ,
  getDayBoundsUTC,
  resolveDateRange,
  getMonthKeyInTZ,
  getYearKeyInTZ,
  getWeekKeyInTZ,
};
