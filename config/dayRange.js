/**
 * Interpret YYYY-MM-DD as a calendar day in Asia/Dhaka (UTC+6),
 * matching student/admin local dates in Bangladesh.
 */
function dayRange(dateStr) {
  const raw = String(dateStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return null;
  }

  const start = new Date(`${raw}T00:00:00+06:00`);
  const end = new Date(`${raw}T23:59:59.999+06:00`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return null;
  }

  return { start, end };
}

module.exports = { dayRange };
