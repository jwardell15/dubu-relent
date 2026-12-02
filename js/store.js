// Per-user data store (localStorage key per account = per-user row-level isolation).
import { uid } from './auth.js';
import { todayISO, addDaysISO } from './dates.js';

export const DATA_VERSION = 1;
export const COLLECTIONS = ['classes', 'assignments', 'tests', 'exams', 'plans', 'notes', 'routine'];
export const DEFAULT_CLASSES = [
  ['English', '#60a5fa'], ['Math', '#f472b6'], ['Science', '#34d399'],
  ['Social Studies', '#fbbf24'], ['Sex Ed', '#a78bfa'], ['Gym', '#fb7185'],
];
export const DIFFICULTY = ['Very easy', 'Easy', 'Medium', 'Hard', 'Very hard'];
export const WIDGETS = [
  { id: 'next', name: 'Next up (countdown)' }, { id: 'stats', name: 'Quick stats' }, { id: 'week', name: 'This week' },
  { id: 'missing', name: 'Missing work' }, { id: 'tests', name: 'Upcoming tests & exams' }, { id: 'routine', name: 'Routine & goals' },
];

export function defaultSettings() {
  return {
    theme: { mode: 'dark', accent: '#8b5cf6', bg: '#0d0f16', textSize: 'md' },
    confirmDelete: true, privacy: false, showRoutineTab: true, googleClientId: '', voiceLang: 'en-US',
    layout: { widgets: WIDGETS.map((w) => ({ id: w.id, visible: true })) },
  };
}
export function defaultBell() {
  const b = {};
  for (let d = 0; d < 7; d++) b[d] = { enabled: d >= 1 && d <= 5, start: '08:00', end: d === 3 ? '13:30' : '15:00' };
  return { days: b, overrides: {} };
}
export function defaultData() {
  const classes = DEFAULT_CLASSES.map(([name, color]) => ({ id: uid(), name, color, teacher: '', room: '', isDefault: true }));
  const t = todayISO();
  return {
    version: DATA_VERSION,
    classes,
    assignments: [
      { id: uid(), title: 'Welcome! Try changing my status →', classId: classes[0].id, dueDate: addDaysISO(t, 3), dueTime: '15:00', status: 'todo', difficulty: 2, notes: 'This is a sample assignment. Delete it any time — it goes to Recently Deleted.', instructions: '', attachments: [], createdAt: Date.now() },
    ],
    tests: [], exams: [], plans: [],
    notes: [{ id: uid(), title: 'How to use Dubu Relent', body: 'Paste anything into the Organizer tab (teacher emails, a syllabus, AI output) and it turns into assignments, tests, plans, and notes.\n\nUse Voice Notes to transcribe a lecture live, then ask questions about it.', section: 'notes', createdAt: Date.now(), updatedAt: Date.now() }],
    routine: [
      { id: uid(), text: 'Pack backpack the night before', kind: 'routine', doneOn: '' },
      { id: uid(), text: 'Study 30 minutes', kind: 'routine', doneOn: '' },
      { id: uid(), text: 'Raise my math grade to a B+', kind: 'goal', doneOn: '' },
    ],
    bell: defaultBell(),
    settings: defaultSettings(),
    trash: [],
  };
}

const key = (userId) => 'dubu:data:' + userId;
export function loadData(userId) {
  if (!userId) throw new Error('Not signed in');
  try {
    const raw = JSON.parse(localStorage.getItem(key(userId)));
    if (raw) return migrate(raw);
  } catch { /* fall through */ }
  const d = defaultData(); saveData(userId, d); return d;
}
export function saveData(userId, data) {
  if (!userId) throw new Error('Not signed in');
  localStorage.setItem(key(userId), JSON.stringify(data));
}

export function migrate(d) {
  const base = defaultData();
  const out = { ...base, ...d, version: DATA_VERSION };
  for (const c of [...COLLECTIONS, 'trash']) out[c] = Array.isArray(d[c]) ? d[c] : (c === 'classes' ? base.classes : []);
  out.settings = { ...base.settings, ...(d.settings || {}), theme: { ...base.settings.theme, ...(d.settings?.theme || {}) }, layout: { ...base.settings.layout, ...(d.settings?.layout || {}) } };
  const known = new Set(out.settings.layout.widgets.map((w) => w.id));
  for (const w of WIDGETS) if (!known.has(w.id)) out.settings.layout.widgets.push({ id: w.id, visible: true });
  out.bell = { days: { ...base.bell.days, ...(d.bell?.days || {}) }, overrides: { ...(d.bell?.overrides || {}) } };
  return out;
}

/** Validate an import payload. Returns {ok, data?, attachments?, error?} */
export function validateImport(obj) {
  if (!obj || typeof obj !== 'object') return { ok: false, error: 'File is not valid JSON.' };
  if (obj.app !== 'dubu-relent') return { ok: false, error: 'This is not a Dubu Relent export file.' };
  if (typeof obj.version !== 'number' || obj.version > DATA_VERSION) return { ok: false, error: `Unsupported export version ${obj.version}.` };
  const d = obj.data;
  if (!d || typeof d !== 'object') return { ok: false, error: 'Export is missing its data section.' };
  for (const c of COLLECTIONS) if (d[c] !== undefined && !Array.isArray(d[c])) return { ok: false, error: `"${c}" must be a list.` };
  for (const c of COLLECTIONS) for (const it of d[c] || []) if (!it || typeof it !== 'object' || typeof it.id !== 'string') return { ok: false, error: `An item in "${c}" is malformed.` };
  return { ok: true, data: migrate(d), attachments: obj.attachments || {} };
}
