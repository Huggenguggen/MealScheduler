/**
 * Returns the start-of-week date (YYYY-MM-DD) for a given date.
 * firstDay: 0 = Sunday, 1 = Monday
 */
export function getWeekStart(dateInput, firstDay = 1) {
  const d = new Date(dateInput);
  // normalize to local midnight
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0 Sun .. 6 Sat
  let diff;
  if (firstDay === 1) {
    // Monday start
    diff = day === 0 ? -6 : 1 - day;
  } else {
    diff = -day;
  }
  d.setDate(d.getDate() + diff);
  return toISODate(d);
}

export function toISODate(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(isoDate, days) {
  const d = new Date(isoDate + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function isValidISODate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const d = new Date(str + 'T00:00:00');
  return !isNaN(d.getTime()) && toISODate(d) === str;
}
