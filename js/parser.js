// Local, rule-based "Paste-to-Organize" parser. No network, no paid AI.
import { toISODate, addDays, parseLocalDate, dayDiff } from './dates.js';

const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const WD_RE = '(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:s|nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)';
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const NUMWORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

export const CLASS_ALIASES = {
  english: ['english', 'ela', 'language arts', 'lit', 'literature', 'writing'],
  math: ['math', 'maths', 'algebra', 'geometry', 'calculus', 'calc', 'precalc', 'pre-calc', 'trig', 'trigonometry', 'statistics', 'stats'],
  science: ['science', 'bio', 'biology', 'chem', 'chemistry', 'physics', 'earth science', 'lab science'],
  'social studies': ['social studies', 'history', 'world history', 'us history', 'civics', 'government', 'gov', 'geography', 'econ', 'economics'],
  'sex ed': ['sex ed', 'sex education', 'health', 'health class'],
  gym: ['gym', 'pe', 'p.e.', 'phys ed', 'physical education'],
};

function inferYear(mo, d, now) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let dt = new Date(now.getFullYear(), mo, d);
  if ((today - dt) / 86400000 > 30) dt = new Date(now.getFullYear() + 1, mo, d);
  return dt;
}
function valid(dt, mo, d) { return dt && dt.getMonth() === mo && dt.getDate() === d; }

function nextWeekday(now, wd, mode) {
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let delta = (wd - base.getDay() + 7) % 7; // 0 = today
  if (mode === 'next') {
    if (delta === 0) delta = 7;
    // "next Tue" said early in the week means the Tuesday of NEXT week.
    if (base.getDay() + delta <= 6) delta += 7;
  } else if (mode === 'this') {
    // keep: soonest (today counts)
  }
  return addDays(base, delta);
}

/** Find a date phrase. Returns {date: 'YYYY-MM-DD', match} or null. */
export function extractDate(text, now = new Date()) {
  const t = text.toLowerCase();
  let m;
  if ((m = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(t))) {
    const dt = parseLocalDate(`${m[1]}-${m[2]}-${m[3]}`);
    if (dt) return { date: toISODate(dt), match: m[0] };
  }
  if ((m = new RegExp(`\\b(?:${WD_RE},?\\s+)?${MON_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s*(\\d{4}))?`).exec(t))) {
    const mo = MON.indexOf(m[2].slice(0, 3)), d = +m[3];
    const dt = m[4] ? new Date(+m[4], mo, d) : inferYear(mo, d, now);
    if (valid(dt, mo, d)) return { date: toISODate(dt), match: m[0] };
  }
  if ((m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON_RE}\\b(?:,?\\s*(\\d{4}))?`).exec(t))) {
    const mo = MON.indexOf(m[2].slice(0, 3)), d = +m[1];
    const dt = m[3] ? new Date(+m[3], mo, d) : inferYear(mo, d, now);
    if (valid(dt, mo, d)) return { date: toISODate(dt), match: m[0] };
  }
  if ((m = /(?:^|[^\d/])((\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?)(?![\d/])/.exec(t))) {
    const mo = +m[2] - 1, d = +m[3];
    let dt;
    if (m[4]) { let y = +m[4]; if (y < 100) y += 2000; dt = new Date(y, mo, d); } else dt = inferYear(mo, d, now);
    if (mo >= 0 && mo < 12 && valid(dt, mo, d)) return { date: toISODate(dt), match: m[1] };
  }
  if ((m = /\b(today|tonight|this (?:morning|afternoon|evening))\b/.exec(t))) return { date: toISODate(now), match: m[0] };
  if ((m = /\b(tomorrow|tmrw|tmr|tomorow)\b/.exec(t))) return { date: toISODate(addDays(now, 1)), match: m[0] };
  if ((m = /\bday after tomorrow\b/.exec(t))) return { date: toISODate(addDays(now, 2)), match: m[0] };
  if ((m = /\bin (\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten) (day|days|week|weeks)\b/.exec(t))) {
    const n = NUMWORDS[m[1]] ?? +m[1];
    return { date: toISODate(addDays(now, m[2].startsWith('week') ? n * 7 : n)), match: m[0] };
  }
  if ((m = /\b(?:by |at )?(?:the )?end of (?:the )?week\b/.exec(t))) return { date: toISODate(nextWeekday(now, 5, 'this')), match: m[0] };
  if ((m = new RegExp(`\\b(next|this|on|by|due)?\\s*${WD_RE}\\b`).exec(t))) {
    const wd = WD.indexOf(m[2].slice(0, 3));
    const mode = m[1] === 'next' ? 'next' : 'this';
    const match = m[1] === 'next' || m[1] === 'this' ? m[0].trim() : m[0].replace(/^(on|by|due)\s*/, '').trim();
    return { date: toISODate(nextWeekday(now, wd, mode)), match };
  }
  if ((m = /\bnext week\b/.exec(t))) return { date: toISODate(addDays(now, 7)), match: m[0] };
  return null;
}

/** Find a time phrase. Returns {time:'HH:MM', match} or null. */
export function extractTime(text) {
  const t = text.toLowerCase();
  let m;
  if ((m = /\b(?:at |by )?noon\b/.exec(t))) return { time: '12:00', match: m[0] };
  if ((m = /\b(?:at |by )?midnight\b/.exec(t))) return { time: '23:59', match: m[0] };
  if ((m = /\b(?:at |by |@ ?)?(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?=\W|$)/.exec(t))) {
    let h = +m[1]; const mi = +(m[2] || 0);
    if (h >= 1 && h <= 12 && mi < 60) {
      const pm = m[3].startsWith('p');
      if (pm && h !== 12) h += 12; if (!pm && h === 12) h = 0;
      return { time: `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`, match: m[0] };
    }
  }
  if ((m = /\b(?:at |by |@ ?)?([01]?\d|2[0-3]):([0-5]\d)\b/.exec(t))) {
    let h = +m[1];
    if (h >= 1 && h <= 6) h += 12; // school context: "3:30" means afternoon
    return { time: `${String(h).padStart(2, '0')}:${m[2]}`, match: m[0] };
  }
  if ((m = /\b(?:at|by|@)\s?(\d{1,2})\b(?![\/:\d])/.exec(t))) {
    let h = +m[1];
    if (h >= 1 && h <= 12) { if (h <= 7) h += 12; return { time: `${String(h).padStart(2, '0')}:00`, match: m[0] }; }
  }
  return null;
}

export function matchClass(text, classes = []) {
  const t = ' ' + text.toLowerCase().replace(/[*_#`]/g, ' ') + ' ';
  let best = null, bestLen = 0;
  for (const c of classes) {
    const name = (c.name || '').toLowerCase().trim();
    if (!name) continue;
    const terms = new Set([name, ...(CLASS_ALIASES[name] || [])]);
    for (const term of terms) {
      const re = new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`);
      if (re.test(t) && term.length > bestLen) { best = c; bestLen = term.length; }
    }
  }
  return best;
}

const RX = {
  className: /^\s*(?:new|add(?: a)?)\s+class\s*[:\-]?\s*(.+)$|^\s*class\s*:\s*(.+)$/i,
  exam: /\b(final exams?|finals|midterms?|exams?|ap exam|state test|eoc)\b/i,
  test: /\b(pop quiz|quiz(?:zes)?|unit test|practice test|tests?|check-?in)\b/i,
  goal: /^\s*goals?\s*[:\-]|\bmy goal\b|\bgoal is\b/i,
  routine: /\b(every ?day|daily|each (?:morning|night|day|evening)|every (?:morning|night|evening|weekday|week)|routine|habit|nightly|weekly)\b|^\s*routine\s*[:\-]/i,
  tutoring: /\b(tutoring|tutor|study session|study group|office hours|study hall)\b/i,
  assignment: /\b(due|homework|hw|assignments?|worksheets?|essays?|projects?|lab reports?|labs?|reading|read|chapters?|ch\.|problems|pages?|pg\.?|write|finish|complete|submit|turn in|packet|presentation|report|draft|outline|poster|slides|study guide|vocab|journal)\b/i,
  plan: /\b(practice|meet(?:ing)?|appointment|game|party|club|rehearsal|doctor|dentist|hang ?out|plan|event|concert|trip|recital|tryouts?|work shift|shift|birthday|dinner|lunch with)\b|^\s*plan\s*[:\-]/i,
  note: /^\s*(notes?|remember|fyi|reminder|idea)\s*[:\-]/i,
};

function testSubtype(line) {
  const l = line.toLowerCase();
  if (/practice test/.test(l)) return 'practice';
  if (/unit test/.test(l)) return 'unit';
  if (/quiz/.test(l)) return 'quiz';
  return 'test';
}

function cleanTitle(s, removals, cls) {
  let t = s;
  for (const r of removals) if (r) t = t.replace(new RegExp(r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ');
  t = t.replace(/[*_`#>]+/g, ' ')
    .replace(/^\s*(?:[-•▪◦·*]|\d+[.)]|\[[ x]?\])\s*/i, '')
    .replace(/^\s*(?:notes?|remember|fyi|reminder|idea|routine|goals?|plan|todo|to-do)\s*[:\-]\s*/i, '')
    .replace(/\b(is|are)?\s*due\b(\s+(on|by|at))?/gi, ' ')
    .replace(/\s+(on|by|at|for)\s*([,.;:!]|$)/gi, ' ')
    .replace(/\s+[-–—,:;]\s*$/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/^[,.;:\-–—\s]+|[,;:\-–—\s]+$/g, '');
  t = t.replace(/\s+[.!?]+$/, '');
  if (/[.!?]$/.test(t) && !ABBR.test(t)) t = t.replace(/[.!?]+$/, '');
  if (cls) {
    const re = new RegExp(`^${cls.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[:\\-–—]\\s*`, 'i');
    t = t.replace(re, '');
  }
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

function extractLocation(line) {
  const m = /\b(?:in|at|location:?)\s+((?:room|rm\.?)\s*[\w-]+|the (?:gym|library|cafeteria|auditorium|lab)|(?:gym|library|cafeteria|auditorium))\b/i.exec(line);
  return m ? m[1] : '';
}
function extractTopics(line) {
  const m = /\b(?:covers?|covering|topics?:?|on chapters?|on ch\.?|on units?|over)\s+(.+?)(?:\s+(?:on|due|at|by)\s|[.;]|$)/i.exec(line);
  return m ? m[1].trim() : '';
}

/** Split raw pasted text into candidate lines (keeps dates with commas intact). */
const ABBR = /\b(mr|mrs|ms|dr|prof|st|ch|pg|pp|no|vs|etc|e\.g|i\.e|approx|dept|rm|sr|jr|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\.$/i;
const GREETING = /^(hey|hi|hello|yo|sup|thanks|thank you|thx|ok|okay|cool|good (morning|afternoon|evening)|dear [\w .]+|hi (all|everyone|class|guys)|hello (all|everyone|class))[!,.\s]*$/i;

/** Split raw pasted text into candidate lines (keeps dates with commas and "Ms." intact). */
export function splitLines(text) {
  const out = [];
  for (const chunk of text.replace(/\r/g, '').split(/\n|;|•/)) {
    const parts = chunk.split(/(?<=[.!?])\s+(?=[A-Z0-9])/);
    let buf = '';
    for (const p of parts) {
      buf = buf ? `${buf} ${p}` : p;
      if (!ABBR.test(buf.trim())) { out.push(buf); buf = ''; }
    }
    if (buf) out.push(buf);
  }
  return out.map((s) => s.trim()).filter((s) => s && !/^[-=*_]{3,}$/.test(s) && !GREETING.test(s));
}

/**
 * Parse pasted text into organizer items.
 * kinds: assignment | test | exam | plan | class | note | routine
 */
export function parseText(text, { classes = [], now = new Date() } = {}) {
  const items = [];
  let contextClass = null;
  for (const raw of splitLines(text)) {
    const line = raw.replace(/\*\*/g, '');
    // Header lines like "Math:" or "## Science" set the class context.
    const header = /^\s*#*\s*([A-Za-z .&'-]{2,40}?)\s*:?\s*$/.exec(line);
    if (header) {
      const hc = matchClass(header[1], classes);
      if (hc && header[1].trim().length <= hc.name.length + 12) { contextClass = hc; continue; }
    }
    const cm = RX.className.exec(line);
    if (cm) {
      const name = cleanTitle((cm[1] || cm[2]).replace(/\s*\(.*\)\s*$/, ''), [], null);
      if (name) items.push({ kind: 'class', title: name.slice(0, 40), source: raw });
      continue;
    }
    const d = extractDate(line, now);
    const tm = extractTime(line);
    const cls = matchClass(line, classes) || contextClass;
    let kind;
    if (RX.note.test(line)) kind = 'note';
    else if (RX.exam.test(line)) kind = 'exam';
    else if (RX.test.test(line)) kind = 'test';
    else if (RX.goal.test(line)) kind = 'routine';
    else if (RX.routine.test(line)) kind = 'routine';
    else if (RX.tutoring.test(line)) kind = 'plan';
    else if (RX.assignment.test(line)) kind = 'assignment';
    else if (RX.plan.test(line)) kind = 'plan';
    else if (d) kind = cls ? 'assignment' : 'plan';
    else kind = 'note';

    const loc = extractLocation(line), topics = extractTopics(line);
    const isTest = kind === 'test' || kind === 'exam';
    const removals = [d && d.match, tm && tm.match];
    if (isTest && loc) removals.push(line.match(new RegExp(`\\b(?:in|at|location:?)\\s+${loc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'))?.[0]);
    if (isTest && topics) removals.push(line.match(new RegExp(`\\b(?:covers?|covering|topics?:?|on|over)\\s+${topics.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'))?.[0]);
    const title = cleanTitle(line, removals, cls) || raw.slice(0, 80);
    const item = { kind, title, date: d ? d.date : '', time: tm ? tm.time : '', classId: cls ? cls.id : '', source: raw };
    if (kind === 'test') item.subtype = testSubtype(line);
    if (isTest) { item.location = loc; item.topics = topics; }
    if (kind === 'plan') item.tag = RX.tutoring.test(line) ? 'tutoring' : 'personal';
    if (kind === 'routine') item.goal = RX.goal.test(line);
    if (kind === 'note') item.title = cleanTitle(line, [], null) || raw;
    items.push(item);
  }
  return items;
}

export const normTitle = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export { dayDiff };
