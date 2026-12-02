// "Paste-to-Organize" assistant + Google Classroom import (OAuth, .ics, copy-paste).
import { app, addItem, updateItem, persist, classById } from './state.js';
import { parseText, normTitle, matchClass, extractDate, extractTime } from './parser.js';
import { parseICS } from './ics.js';
import { esc, toast, fileToText } from './ui.js';
import { formatDate, formatTime, todayISO, addDaysISO, toISODate, pad } from './dates.js';
import { isMissing } from './views-core.js';
import { PRESET_COLORS } from './forms.js';

const KINDS = { assignment: '📚 Assignment', test: '📝 Test/Quiz', exam: '🎯 Exam', plan: '📌 Plan', class: '🏫 Class', note: '🗒 Note', routine: '✅ Routine/Goal' };

function previewHTML(items, id) {
  return `<div class="preview" data-preview="${id}"><div class="table-wrap"><table class="ptable"><thead><tr><th><input type="checkbox" checked data-all aria-label="Select all"></th><th>Type</th><th>Title</th><th>Date</th><th>Time</th><th>Class</th></tr></thead><tbody>
  ${items.map((it, i) => `<tr data-i="${i}"><td><input type="checkbox" checked data-f="on"></td>
    <td><select data-f="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${it.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select>${it.tag === 'tutoring' ? '<div class="small">🎓 Tutoring</div>' : ''}${it.missing ? '<div class="small danger-t">Missing</div>' : ''}</td>
    <td><input data-f="title" value="${esc(it.title)}"></td><td><input type="date" data-f="date" value="${esc(it.date || '')}"></td><td><input type="time" data-f="time" value="${esc(it.time || '')}"></td>
    <td><select data-f="classId"><option value="">—</option>${app.data.classes.map((c) => `<option value="${c.id}" ${c.id === it.classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></td></tr>`).join('')}
  </tbody></table></div><div class="row end gap"><button class="btn ghost small" data-act="discard" data-pid="${id}">Discard</button><button class="btn primary small" data-act="apply" data-pid="${id}">Add ${items.length} item${items.length === 1 ? '' : 's'}</button></div></div>`;
}
function readPreview(el, items) {
  return [...el.querySelectorAll('tbody tr')].map((tr) => {
    const it = { ...items[+tr.dataset.i] };
    if (!tr.querySelector('[data-f=on]').checked) return null;
    for (const f of ['kind', 'title', 'date', 'time', 'classId']) it[f] = tr.querySelector(`[data-f=${f}]`).value;
    return it;
  }).filter(Boolean);
}

/** Create/update items. Existing items with the same title are moved (rearranged) instead of duplicated. */
export function applyItems(items, source = 'Organizer') {
  const r = { created: 0, moved: 0, classes: 0, notes: 0 };
  const d = app.data;
  const noteLines = [];
  for (const it of items) {
    const title = (it.title || '').trim(); if (!title) continue;
    const find = (coll, field = 'title') => d[coll].find((x) => (it.extId && x.extId === it.extId) || normTitle(x[field]) === normTitle(title));
    switch (it.kind) {
      case 'class': {
        if (!d.classes.some((c) => c.name.toLowerCase() === title.toLowerCase())) { addItem('classes', { name: title.slice(0, 40), color: PRESET_COLORS[d.classes.length % PRESET_COLORS.length], teacher: '', room: '' }); r.classes++; }
        break;
      }
      case 'assignment': {
        const ex = find('assignments');
        if (ex) { updateItem('assignments', ex.id, { dueDate: it.date || ex.dueDate, dueTime: it.time || ex.dueTime, classId: it.classId || ex.classId, ...(it.missing !== undefined ? { missing: it.missing } : {}), ...(it.status ? { status: it.status } : {}), ...(it.instructions ? { instructions: it.instructions } : {}) }); r.moved++; }
        else { addItem('assignments', { title, classId: it.classId || '', dueDate: it.date || '', dueTime: it.time || '', status: it.status || 'todo', difficulty: 3, notes: '', instructions: it.instructions || '', attachments: [], missing: !!it.missing, source, extId: it.extId || '' }); r.created++; }
        break;
      }
      case 'test': case 'exam': {
        const coll = it.kind === 'test' ? 'tests' : 'exams';
        const ex = find(coll);
        if (ex) { updateItem(coll, ex.id, { date: it.date || ex.date, time: it.time || ex.time }); r.moved++; }
        else { addItem(coll, { title, classId: it.classId || '', kind: it.kind === 'test' ? (it.subtype || 'test') : 'other', date: it.date || todayISO(), time: it.time || '', location: it.location || '', topics: it.topics || '', grade: '' }); r.created++; }
        break;
      }
      case 'plan': {
        const ex = find('plans');
        if (ex && ex.date !== it.date) { updateItem('plans', ex.id, { date: it.date || ex.date, time: it.time || ex.time }); r.moved++; }
        else if (!ex) { addItem('plans', { title, tag: it.tag || 'personal', date: it.date || todayISO(), time: it.time || '', endTime: '', classId: it.classId || '', notes: '' }); r.created++; }
        break;
      }
      case 'routine': {
        if (!d.routine.some((x) => normTitle(x.text) === normTitle(title))) { addItem('routine', { text: title, kind: it.goal ? 'goal' : 'routine', doneOn: '' }); r.created++; }
        break;
      }
      default: noteLines.push(title);
    }
  }
  if (noteLines.length) { addItem('notes', { title: `${source} notes — ${formatDate(todayISO())}`, body: noteLines.map((l) => `• ${l}`).join('\n'), section: 'notes', updatedAt: Date.now() }); r.notes = noteLines.length; }
  persist();
  return r;
}
const resultText = (r) => [r.created && `created ${r.created} item${r.created > 1 ? 's' : ''}`, r.moved && `rearranged/updated ${r.moved}`, r.classes && `added ${r.classes} class${r.classes > 1 ? 'es' : ''}`, r.notes && `saved ${r.notes} line${r.notes > 1 ? 's' : ''} to Notes`].filter(Boolean).join(', ') || 'nothing new to add';

// ---------------- Organizer chat ----------------
const chat = { msgs: [], previews: {} };
const SAMPLE = `Hi class! Reminder: Math worksheet 3.2 is due Friday at 3pm.
Science quiz next Tue in room 204 covers chapters 4-5.
English: final exam Dec 15
Tutoring with Ms. Lee tomorrow at 4pm
Soccer practice Thursday 5:30pm
New class: Robotics
Routine: read 20 minutes every night
Goal: get an A in Math
Note: bring a calculator to every class`;

function answerQuery(text) {
  const q = text.toLowerCase().trim();
  if (!/^(what|whats|what's|show|list|when|do i|any|how many)\b/.test(q) || q.length > 120) return null;
  const d = app.data, t = todayISO();
  const fmt = (a) => `• ${a.title}${classById(a.classId) ? ` (${classById(a.classId).name})` : ''}${a.dueDate || a.date ? ` — ${formatDate(a.dueDate || a.date)}` : ''}`;
  if (/missing|overdue|late/.test(q)) { const m = d.assignments.filter(isMissing); return m.length ? `You have ${m.length} missing item(s):\n${m.map(fmt).join('\n')}` : 'Nothing missing — nice!'; }
  if (/test|quiz|exam/.test(q)) { const m = [...d.tests, ...d.exams].filter((x) => x.date >= t).sort((a, b) => a.date.localeCompare(b.date)); return m.length ? `Upcoming tests & exams:\n${m.map(fmt).join('\n')}` : 'No upcoming tests or exams.'; }
  if (/today/.test(q)) { const m = d.assignments.filter((a) => a.dueDate === t && a.status !== 'done'); return m.length ? `Due today:\n${m.map(fmt).join('\n')}` : 'Nothing due today.'; }
  if (/due|homework|week|assignment/.test(q)) { const end = addDaysISO(t, 7); const m = d.assignments.filter((a) => a.status !== 'done' && a.dueDate && a.dueDate >= t && a.dueDate <= end).sort((a, b) => a.dueDate.localeCompare(b.dueDate)); return m.length ? `Due in the next 7 days:\n${m.map(fmt).join('\n')}` : 'Nothing due in the next 7 days.'; }
  return null;
}

export function organizerView(root) {
  if (!chat.msgs.length) chat.msgs.push({ from: 'bot', html: `Hi ${esc(app.user.displayName)}! Paste <b>anything</b> — a teacher’s message, a syllabus, a group chat, a schedule, or another AI’s output — and I’ll sort it into Assignments, Tests/Exams, Calendar plans, Classes, Notes, and Routine items. You can review everything before it’s added.<br><span class="muted small">Runs 100% in your browser with a local rule-based parser — no paid AI, nothing sent anywhere. You can also ask “what’s due this week?” or “what’s missing?”.</span>` });
  root.innerHTML = `<div class="page-head"><div><h1>✨ Paste-to-Organize</h1><p class="muted">Your built-in organizer assistant.</p></div><button class="btn ghost" data-act="sample">Try a sample</button></div>
  <section class="card chat-card"><div class="chat-log" id="clog">${chat.msgs.map((m, i) => `<div class="msg ${m.from}">${m.from === 'bot' ? '<div class="avatar">🐻</div>' : ''}<div class="bubble">${m.html}${m.pid && chat.previews[m.pid] ? previewHTML(chat.previews[m.pid], m.pid) : ''}</div></div>`).join('')}</div>
  <form class="chat-input" id="cform"><textarea id="ctext" rows="3" placeholder="Paste text here… (Ctrl/⌘+Enter to organize)"></textarea><button class="btn primary">Organize</button></form></section>`;
  const log = root.querySelector('#clog'); log.scrollTop = log.scrollHeight;
  const ta = root.querySelector('#ctext');
  const submit = () => {
    const text = ta.value.trim(); if (!text) return;
    chat.msgs.push({ from: 'user', html: `<div class="prewrap">${esc(text)}</div>` });
    const ans = answerQuery(text);
    if (ans) chat.msgs.push({ from: 'bot', html: `<div class="prewrap">${esc(ans)}</div>` });
    else {
      const items = parseText(text, { classes: app.data.classes });
      if (!items.length) chat.msgs.push({ from: 'bot', html: 'I couldn’t find anything to organize in that. Try including dates like “Friday”, “12/5”, or “tomorrow at 3pm”.' });
      else {
        const pid = 'p' + Date.now(); chat.previews[pid] = items;
        const counts = {}; items.forEach((i) => { counts[i.kind] = (counts[i.kind] || 0) + 1; });
        chat.msgs.push({ from: 'bot', pid, html: `I found <b>${items.length}</b> item${items.length > 1 ? 's' : ''}: ${Object.entries(counts).map(([k, n]) => `${n} ${KINDS[k].split(' ').slice(1).join(' ').toLowerCase()}`).join(', ')}. Review and edit below, then add them:` });
      }
    }
    ta.value = ''; app.renderMain();
  };
  root.querySelector('#cform').onsubmit = (e) => { e.preventDefault(); submit(); };
  ta.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); } };
  root.onchange = (e) => { if (e.target.matches('[data-all]')) e.target.closest('table').querySelectorAll('[data-f=on]').forEach((c) => { c.checked = e.target.checked; }); };
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'sample') { ta.value = SAMPLE; ta.focus(); }
    if (b.dataset.act === 'discard') { delete chat.previews[b.dataset.pid]; chat.msgs.push({ from: 'bot', html: 'Okay, discarded.' }); app.renderMain(); }
    if (b.dataset.act === 'apply') {
      const pid = b.dataset.pid; const el = root.querySelector(`[data-preview="${pid}"]`);
      const r = applyItems(readPreview(el, chat.previews[pid]));
      delete chat.previews[pid];
      chat.msgs.push({ from: 'bot', html: `Done! I ${resultText(r)}. See <a href="#/assignments">Assignments</a>, <a href="#/calendar">Calendar</a>, <a href="#/tests">Tests</a>, or <a href="#/notes">Notes</a>.` });
      toast(`Organized: ${resultText(r)}`, { type: 'success' }); app.renderMain();
    }
  };
}

// ---------------- Google Classroom import ----------------
const imp = { items: null, label: '' };

/** Parse text copied from Classroom's To-do / Missing pages (title, class, "Due …" lines). */
export function parseClassroomPaste(text, classes, now = new Date()) {
  const lines = text.replace(/\r/g, '').split('\n').map((s) => s.trim()).filter(Boolean);
  const items = []; let cur = null;
  const push = () => { if (cur && cur.title) items.push(cur); cur = null; };
  for (const line of lines) {
    if (/^(to-?do|missing|assigned|done|turned in|review|all classes|no due date|this week|next week|later|earlier)(\s*\(\d+\))?$/i.test(line) && !cur) { continue; }
    if (cur && /^missing$/i.test(line)) { cur.missing = true; continue; }
    if (cur && /^(turned in|done|handed in|graded|\d+\/\d+)$/i.test(line)) { cur.status = 'done'; continue; }
    if (cur && /^(assigned|no due date|posted .*|\d+ points?)$/i.test(line)) continue;
    if (cur && /^due\b/i.test(line)) { const d = extractDate(line, now); const t = extractTime(line); if (d) cur.date = d.date; if (t) cur.time = t.time; continue; }
    const c = matchClass(line, classes);
    if (cur && !cur.classId && c && line.length <= c.name.length + 25) { cur.classId = c.id; continue; }
    push(); cur = { kind: 'assignment', title: line.replace(/^(assignment|material|question)\s*:\s*/i, ''), date: '', time: '', classId: '', source: 'Classroom paste' };
  }
  push();
  return items.filter((i) => i.date || i.classId || i.missing);
}

export function icsToItems(text, classes) {
  return parseICS(text).map((ev) => {
    const hay = `${ev.summary} ${ev.description || ''} ${ev.categories || ''}`;
    const c = matchClass(hay, classes);
    const kind = /\b(exam|final|midterm)\b/i.test(ev.summary) ? 'exam' : /\b(quiz|test)\b/i.test(ev.summary) ? 'test' : /\b(assignment|homework|due|worksheet|essay|project|lab)\b/i.test(hay) || c ? 'assignment' : 'plan';
    return { kind, title: ev.summary.replace(/^(assignment|due)\s*:\s*/i, ''), date: ev.date, time: ev.allDay ? '' : ev.time, classId: c ? c.id : '', extId: ev.uid ? 'ics:' + ev.uid : '', instructions: ev.description || '', location: ev.location || '', source: 'iCal' };
  });
}

function loadGIS() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = res; s.onerror = () => rej(new Error('Could not load Google sign-in (blocked network or extension?)')); document.head.appendChild(s); });
}
async function gfetch(token, url) {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error?.message || `Google API error ${r.status}`); }
  return r.json();
}
async function gAll(token, url, key) {
  let out = [], page = '';
  do { const j = await gfetch(token, url + (url.includes('?') ? '&' : '?') + (page ? `pageToken=${page}` : '')); out = out.concat(j[key] || []); page = j.nextPageToken || ''; } while (page && out.length < 1000);
  return out;
}
const SCOPES = 'https://www.googleapis.com/auth/classroom.courses.readonly https://www.googleapis.com/auth/classroom.coursework.me.readonly';

async function syncClassroom(clientId, status) {
  await loadGIS();
  const token = await new Promise((res, rej) => {
    const tc = window.google.accounts.oauth2.initTokenClient({ client_id: clientId, scope: SCOPES, callback: (r) => (r.error ? rej(new Error(r.error_description || r.error)) : res(r.access_token)), error_callback: (e) => rej(new Error(e.message || e.type || 'Sign-in cancelled')) });
    tc.requestAccessToken();
  });
  status('Fetching your courses…');
  const courses = await gAll(token, 'https://classroom.googleapis.com/v1/courses?studentId=me&courseStates=ACTIVE&pageSize=50', 'courses');
  const items = [];
  for (const c of courses) {
    status(`Reading ${c.name}…`);
    items.push({ kind: 'class', title: c.name });
    let work = [], subs = [];
    try { work = await gAll(token, `https://classroom.googleapis.com/v1/courses/${c.id}/courseWork?pageSize=100`, 'courseWork'); } catch (e) { console.warn(e); }
    try { subs = await gAll(token, `https://classroom.googleapis.com/v1/courses/${c.id}/courseWork/-/studentSubmissions?userId=me&pageSize=100`, 'studentSubmissions'); } catch (e) { console.warn(e); }
    for (const w of work) {
      let date = '', time = '';
      if (w.dueDate) { // Classroom due dates are in UTC → convert to local
        const dt = new Date(Date.UTC(w.dueDate.year, w.dueDate.month - 1, w.dueDate.day, w.dueTime?.hours ?? 23, w.dueTime?.minutes ?? 59));
        date = toISODate(dt); time = `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
      }
      const sub = subs.find((s) => s.courseWorkId === w.id);
      const done = sub && ['TURNED_IN', 'RETURNED'].includes(sub.state);
      items.push({ kind: /quiz|test/i.test(w.title) ? 'test' : 'assignment', title: w.title, date, time, className: c.name, extId: `gc:${c.id}:${w.id}`, status: done ? 'done' : undefined, missing: !done && (sub?.late || (date && date < todayISO())), instructions: [w.description, w.alternateLink].filter(Boolean).join('\n\n'), source: 'Google Classroom' });
    }
  }
  try { window.google.accounts.oauth2.revoke(token, () => {}); } catch { /* ignore */ }
  return items;
}

export function classroomView(root) {
  const clientId = app.data.settings.googleClientId || window.DUBU_CONFIG?.googleClientId || '';
  root.innerHTML = `<div class="page-head"><div><h1>🔄 Sync Google Classroom</h1><p class="muted">Pull classwork, due dates, and missing assignments in. Three ways, depending on what your school allows.</p></div></div>
  <div class="import-grid">
    <section class="card"><h3>1 · Sign in with Google</h3>
      <p class="small muted">Uses Google’s official Classroom API (read-only) directly from your browser. Requires a free Google OAuth Client ID ${clientId ? '<span class="tag tag-later">configured</span>' : '<span class="tag tag-soon">not set</span>'} — set it in <a href="#/settings">Settings</a>. Many school domains block third-party apps; if so, use option 2 or 3.</p>
      <button class="btn primary" data-act="oauth" ${clientId ? '' : 'disabled'}>Sync Google Classroom</button><div class="small muted" id="gstatus"></div>
      <details class="small"><summary>How to get a Client ID (free)</summary><ol><li>Open console.cloud.google.com → create a project.</li><li>Enable the <b>Google Classroom API</b>.</li><li>Configure the OAuth consent screen (External, add yourself as a test user).</li><li>Credentials → Create OAuth client ID → <b>Web application</b>; add <code>${esc(location.origin)}</code> as an Authorized JavaScript origin.</li><li>Paste the Client ID into Settings.</li></ol></details></section>
    <section class="card"><h3>2 · iCal / .ics calendar</h3>
      <p class="small muted">In Google Calendar, open your class calendar’s settings → “Secret address in iCal format”. Paste the link (works if the server allows browser access) or download the .ics and upload it.</p>
      <div class="row gap"><input id="icsurl" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"><button class="btn" data-act="icsurl">Fetch</button></div>
      <label class="btn ghost file-btn">📁 Upload .ics file<input type="file" id="icsfile" accept=".ics,text/calendar" hidden></label>
      <details class="small"><summary>…or paste raw .ics text</summary><textarea id="icstext" rows="4" placeholder="BEGIN:VCALENDAR…"></textarea><button class="btn small" data-act="icstext">Parse</button></details></section>
    <section class="card"><h3>3 · Copy &amp; paste</h3>
      <p class="small muted">Open Classroom → <b>To-do</b> (or <b>Missing</b>), select all (Ctrl/⌘+A), copy, and paste here. Works even when third-party logins are blocked.</p>
      <textarea id="cpaste" rows="6" placeholder="Worksheet 3.2&#10;Math&#10;Due Friday, 11:59 PM&#10;&#10;Lab report&#10;Science&#10;Missing"></textarea>
      <button class="btn" data-act="paste">Import pasted text</button></section>
  </div>
  ${imp.items ? `<section class="card"><h3>Preview — ${esc(imp.label)}</h3>${imp.items.length ? previewHTML(imp.items, 'imp') : '<p class="muted">No items found.</p>'}</section>` : ''}`;
  const show = (items, label) => {
    // Map class names from Classroom to local classes (create missing ones on import).
    for (const it of items) if (it.className && !it.classId) { const c = app.data.classes.find((x) => x.name.toLowerCase() === it.className.toLowerCase()) || matchClass(it.className, app.data.classes); if (c) it.classId = c.id; }
    imp.items = items; imp.label = label; app.renderMain();
    setTimeout(() => root.querySelector('.preview')?.scrollIntoView({ behavior: 'smooth' }), 50);
  };
  root.onchange = async (e) => {
    if (e.target.id === 'icsfile' && e.target.files[0]) show(icsToItems(await fileToText(e.target.files[0]), app.data.classes), e.target.files[0].name);
    if (e.target.matches('[data-all]')) e.target.closest('table').querySelectorAll('[data-f=on]').forEach((c) => { c.checked = e.target.checked; });
  };
  root.onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'oauth') {
      const st = root.querySelector('#gstatus'); b.disabled = true;
      try { const items = await syncClassroom(clientId, (m) => { st.textContent = m; }); show(items, `Google Classroom (${items.filter((i) => i.kind !== 'class').length} items)`); }
      catch (err) { st.textContent = ''; toast(`Classroom sync failed: ${err.message}. Try the .ics or copy-paste importer.`, { type: 'error', timeout: 8000 }); b.disabled = false; }
    }
    if (act === 'icsurl') {
      const url = root.querySelector('#icsurl').value.trim().replace(/^webcal:/, 'https:'); if (!url) return;
      try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); show(icsToItems(await r.text(), app.data.classes), 'iCal link'); }
      catch { toast('That calendar server blocks browser access (CORS). Download the .ics file and upload it instead.', { type: 'error', timeout: 8000 }); }
    }
    if (act === 'icstext') show(icsToItems(root.querySelector('#icstext').value, app.data.classes), 'pasted .ics');
    if (act === 'paste') {
      const text = root.querySelector('#cpaste').value;
      let items = parseClassroomPaste(text, app.data.classes);
      if (!items.length) items = parseText(text, { classes: app.data.classes });
      show(items, 'pasted Classroom text');
    }
    if (act === 'discard') { imp.items = null; app.renderMain(); }
    if (act === 'apply') {
      const chosen = readPreview(root.querySelector('[data-preview="imp"]'), imp.items);
      // ensure classes exist first so assignments can link to them
      applyItems(chosen.filter((i) => i.kind === 'class'), 'Classroom');
      for (const it of chosen) if (it.className && !it.classId) it.classId = app.data.classes.find((x) => x.name.toLowerCase() === it.className.toLowerCase())?.id || '';
      const r = applyItems(chosen.filter((i) => i.kind !== 'class'), 'Classroom');
      imp.items = null; toast(`Imported: ${resultText(r)}`, { type: 'success' }); app.renderMain();
    }
  };
}
