// utils/deadline.js - closing date rules (Africa/Kampala time = UTC+3)

// "2026-12-05" -> Date, or null if the text is not a real date
exports.parseDay = (text) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(text))) return null;
  const d = new Date(text);
  return isNaN(d) ? null : d;
};

// Applications are accepted until 23:59:59 Kampala time on the closing day
exports.deadlineOf = (day) => {
  const c = new Date(day);
  return new Date(Date.UTC(c.getUTCFullYear(), c.getUTCMonth(), c.getUTCDate(), 20, 59, 59, 999));
};
