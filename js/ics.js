// Minimal iCalendar (.ics) parser for Google Classroom / school calendar feeds.
import { toISODate, pad } from './dates.js';

const unescape = (v) => v.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');

export function parseICSDate(value, params = '') {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec((value || '').trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (h === undefined || /VALUE=DATE(?!-)/i.test(params) && h === undefined) {
    return { date: `${y}-${mo}-${d}`, time: '', allDay: true };
  }
  if (z) {
    const dt = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s || 0)));
    return { date: toISODate(dt), time: `${pad(dt.getHours())}:${pad(dt.getMinutes())}`, allDay: false };
  }
  // Floating or TZID time: treat as local wall-clock time.
  return { date: `${y}-${mo}-${d}`, time: `${h}:${mi}`, allDay: false };
}

export function parseICS(text) {
  const lines = (text || '').replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out = [];
  let cur = null;
  for (const line of lines) {
    if (/^BEGIN:(VEVENT|VTODO)/i.test(line)) { cur = { type: line.split(':')[1].toUpperCase() }; continue; }
    if (/^END:(VEVENT|VTODO)/i.test(line)) { if (cur && cur.summary) out.push(cur); cur = null; continue; }
    if (!cur) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const left = line.slice(0, idx), value = line.slice(idx + 1);
    const [name, ...rest] = left.split(';');
    const params = rest.join(';');
    switch (name.toUpperCase()) {
      case 'UID': cur.uid = value; break;
      case 'SUMMARY': cur.summary = unescape(value).trim(); break;
      case 'DESCRIPTION': cur.description = unescape(value).trim(); break;
      case 'URL': cur.url = value.trim(); break;
      case 'LOCATION': cur.location = unescape(value).trim(); break;
      case 'CATEGORIES': cur.categories = unescape(value); break;
      case 'DTSTART': case 'DUE': {
        const p = parseICSDate(value, params);
        if (p && (name.toUpperCase() === 'DUE' || !cur.date)) Object.assign(cur, p);
        break;
      }
      default: break;
    }
  }
  return out;
}
