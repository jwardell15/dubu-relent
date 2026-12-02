// Local-date helpers. NEVER use new Date('YYYY-MM-DD') — that parses as UTC
// and shifts the day backwards in timezones west of UTC (off-by-one bug).
export const pad = (n) => String(n).padStart(2, '0');

export function parseLocalDate(s) {
  if (!s || typeof s !== 'string') return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s.trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2] - 1, d = +m[3];
  const dt = new Date(y, mo, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d) return null;
  return dt;
}

export function toISODate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const todayISO = (now = new Date()) => toISODate(now);

export function addDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export function addDaysISO(iso, n) {
  return toISODate(addDays(parseLocalDate(iso), n));
}

// Whole calendar days from a to b (b - a), DST-safe.
export function dayDiff(aISO, bISO) {
  const a = parseLocalDate(aISO), b = parseLocalDate(bISO);
  if (!a || !b) return NaN;
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
    Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
}

export function parseTime(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || '');
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return null;
  return { h, m: mi };
}

// Due moment: date + optional time; without a time the item is due at end of day.
export function dueDateTime(date, time) {
  const d = parseLocalDate(date);
  if (!d) return null;
  const t = parseTime(time);
  if (t) d.setHours(t.h, t.m, 0, 0); else d.setHours(23, 59, 59, 999);
  return d;
}

export function dueStatus(date, time, now = new Date(), done = false) {
  if (done) return { key: 'done', label: 'Completed' };
  if (!date || !parseLocalDate(date)) return { key: 'none', label: 'No due date' };
  const due = dueDateTime(date, time);
  if (due.getTime() < now.getTime()) return { key: 'overdue', label: 'Overdue' };
  const days = dayDiff(toISODate(now), date);
  if (days <= 0) return { key: 'today', label: 'Due today' };
  if (days === 1) return { key: 'soon', label: '1 day left' };
  return { key: days <= 3 ? 'soon' : 'later', label: `${days} days left` };
}

export function formatCountdown(ms) {
  if (ms <= 0) return 'Overdue';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600),
    m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (d ? `${d}d ` : '') + `${pad(h)}:${pad(m)}:${pad(sec)}`;
}

export function formatDate(iso, opts) {
  const d = parseLocalDate(iso);
  if (!d) return '';
  return d.toLocaleDateString(undefined, opts || { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatTime(t) {
  const p = parseTime(t);
  if (!p) return '';
  const h12 = ((p.h + 11) % 12) + 1;
  return `${h12}:${pad(p.m)} ${p.h < 12 ? 'AM' : 'PM'}`;
}

// 42 ISO dates (6 weeks) for a month view starting on Sunday.
export function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const start = addDays(first, -first.getDay());
  return Array.from({ length: 42 }, (_, i) => toISODate(addDays(start, i)));
}

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
