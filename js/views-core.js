// Dashboard, Assignments, Tests, Exams, Missing Work, Classes views.
import { app, updateItem, askDelete, commit, persist, classById } from './state.js';
import { WIDGETS, DIFFICULTY } from './store.js';
import { esc, toast } from './ui.js';
import { dueStatus, dueDateTime, formatDate, formatTime, todayISO, addDaysISO, dayDiff, formatCountdown } from './dates.js';
import { assignmentModal, testModal, classModal, assignmentViewer, renderAttachmentPreviews, STATUS, TEST_KINDS, EXAM_KINDS, diffBadge, classChip } from './forms.js';

const isDone = (a) => a.status === 'done';
export const isMissing = (a) => !isDone(a) && (a.missing || dueStatus(a.dueDate, a.dueTime).key === 'overdue');

export function countdownHTML(date, time) {
  const due = dueDateTime(date, time);
  if (!due) return '';
  return `<span class="countdown" data-due="${due.getTime()}">${formatCountdown(due - Date.now())}</span>`;
}
export function statusTag(date, time, done) {
  const s = dueStatus(date, time, new Date(), done);
  return s.key === 'none' ? '' : `<span class="tag tag-${s.key}">${s.label}</span>`;
}
function statusSeg(a) {
  return `<div class="seg mini" role="group" aria-label="Status">${Object.entries(STATUS).map(([k, v]) =>
    `<button class="${a.status === k ? 'on' : ''} st-${k}" data-act="status" data-id="${a.id}" data-status="${k}">${v}</button>`).join('')}</div>`;
}

export function assignmentCard(a, { showInstructions = false } = {}) {
  const c = classById(a.classId);
  return `<article class="card item ${isDone(a) ? 'is-done' : ''}" style="--c:${esc(c?.color || 'var(--border)')}">
    <div class="item-top">${classChip(a.classId)} ${diffBadge(a.difficulty)} ${a.missing ? '<span class="tag tag-overdue">Missing</span>' : ''} ${statusTag(a.dueDate, a.dueTime, isDone(a))}</div>
    <h3 class="item-title" data-act="view" data-id="${a.id}" tabindex="0">${esc(a.title)}</h3>
    <div class="meta">${a.dueDate ? `📅 ${formatDate(a.dueDate)}${a.dueTime ? ` · ${formatTime(a.dueTime)}` : ''}` : 'No due date'}
      ${!isDone(a) && a.dueDate ? ` · ⏱ ${countdownHTML(a.dueDate, a.dueTime)}` : ''}
      ${(a.attachments || []).length ? ` · 📎 ${a.attachments.length}` : ''}${a.instructions ? ' · 📝 rubric' : ''}${a.source ? ` · <span class="muted">${esc(a.source)}</span>` : ''}</div>
    ${showInstructions && a.instructions ? `<div class="instructions clamp prewrap">${esc(a.instructions)}</div>` : ''}
    ${showInstructions ? `<div class="att-grid small" data-prev="${a.id}"></div>` : ''}
    <div class="item-actions">${statusSeg(a)}<span class="spacer"></span>
      <button class="icon-btn" data-act="view" data-id="${a.id}" title="Preview">👁</button>
      <button class="icon-btn" data-act="edit" data-id="${a.id}" title="Edit">✏️</button>
      <button class="icon-btn" data-act="del" data-id="${a.id}" title="Delete">🗑</button></div>
  </article>`;
}

function bindAssignmentActions(root, extra = () => false) {
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (extra(b, e)) return;
    const a = app.data.assignments.find((x) => x.id === b.dataset.id);
    switch (b.dataset.act) {
      case 'add': assignmentModal(null, b.dataset.date ? { dueDate: b.dataset.date } : {}); break;
      case 'status': updateItem('assignments', a.id, { status: b.dataset.status, ...(b.dataset.status === 'done' ? { missing: false, completedAt: Date.now() } : {}) }); if (b.dataset.status === 'done') toast('Nice work! Marked completed 🎉', { type: 'success' }); app.renderMain(); break;
      case 'view': assignmentViewer(a); break;
      case 'edit': assignmentModal(a); break;
      case 'del': askDelete('assignments', a.id, a.title); break;
      default: break;
    }
  };
  root.onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('.item-title')) e.target.click(); };
}

const sortByDue = (a, b) => (a.dueDate || '9999') .localeCompare(b.dueDate || '9999') || (a.dueTime || '99').localeCompare(b.dueTime || '99');

// ---------------- Assignments ----------------
const af = { status: 'active', classId: '', sort: 'due', q: '' };
export function assignmentsView(root) {
  let list = app.data.assignments.filter((a) =>
    (af.status === 'all' || (af.status === 'active' ? !isDone(a) : a.status === af.status)) &&
    (!af.classId || a.classId === af.classId) && (!af.q || a.title.toLowerCase().includes(af.q.toLowerCase())));
  list.sort(af.sort === 'difficulty' ? (a, b) => (b.difficulty || 0) - (a.difficulty || 0) || sortByDue(a, b) : af.sort === 'class' ? (a, b) => (classById(a.classId)?.name || '~').localeCompare(classById(b.classId)?.name || '~') || sortByDue(a, b) : sortByDue);
  const counts = { todo: 0, progress: 0, done: 0 };
  app.data.assignments.forEach((a) => counts[a.status]++);
  root.innerHTML = `<div class="page-head"><div><h1>Assignments</h1><p class="muted">${counts.todo} to do · ${counts.progress} in progress · ${counts.done} completed</p></div>
    <button class="btn primary" data-act="add">+ New assignment</button></div>
    <div class="toolbar">
      <div class="seg">${[['active', 'Active'], ['todo', 'To Do'], ['progress', 'In Progress'], ['done', 'Completed'], ['all', 'All']].map(([k, v]) => `<button class="${af.status === k ? 'on' : ''}" data-act="filter" data-v="${k}">${v}</button>`).join('')}</div>
      <select id="fclass" aria-label="Filter by class"><option value="">All classes</option>${app.data.classes.map((c) => `<option value="${c.id}" ${af.classId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <select id="fsort" aria-label="Sort"><option value="due" ${af.sort === 'due' ? 'selected' : ''}>Sort: due date</option><option value="difficulty" ${af.sort === 'difficulty' ? 'selected' : ''}>Sort: hardest first</option><option value="class" ${af.sort === 'class' ? 'selected' : ''}>Sort: class</option></select>
      <input id="fq" type="search" placeholder="Search…" value="${esc(af.q)}">
    </div>
    <div class="cards">${list.map((a) => assignmentCard(a)).join('') || `<div class="empty"><p>No assignments here.</p><button class="btn" data-act="add">Add one</button></div>`}</div>`;
  bindAssignmentActions(root, (b) => { if (b.dataset.act === 'filter') { af.status = b.dataset.v; app.renderMain(); return true; } return false; });
  root.onchange = (e) => { if (e.target.id === 'fclass') af.classId = e.target.value; if (e.target.id === 'fsort') af.sort = e.target.value; app.renderMain(); };
  root.oninput = (e) => { if (e.target.id === 'fq') { af.q = e.target.value; const pos = e.target.selectionStart; app.renderMain(); const q = root.querySelector('#fq'); q.focus(); q.setSelectionRange(pos, pos); } };
}

// ---------------- Missing work ----------------
export function missingView(root) {
  const missing = app.data.assignments.filter(isMissing).sort(sortByDue);
  const incomplete = app.data.assignments.filter((a) => !isDone(a) && !isMissing(a)).sort(sortByDue);
  root.innerHTML = `<div class="page-head"><div><h1>Missing Work</h1><p class="muted">Overdue and incomplete work, with the worksheet, PDF, or rubric right here.</p></div><button class="btn primary" data-act="add">+ Add work</button></div>
    <section><h2 class="sec-title danger-t">⚠️ Overdue / missing <span class="count">${missing.length}</span></h2>
    <div class="cards wide">${missing.map((a) => assignmentCard(a, { showInstructions: true })).join('') || '<div class="empty ok"><p>🎉 Nothing missing. You’re caught up!</p></div>'}</div></section>
    <section><h2 class="sec-title">🕒 Still incomplete <span class="count">${incomplete.length}</span></h2>
    <div class="cards wide">${incomplete.map((a) => assignmentCard(a, { showInstructions: true })).join('') || '<p class="muted">No other incomplete work.</p>'}</div></section>`;
  bindAssignmentActions(root);
  root.querySelectorAll('[data-prev]').forEach((el) => {
    const a = app.data.assignments.find((x) => x.id === el.dataset.prev);
    if (a && (a.attachments || []).length) renderAttachmentPreviews(el, a);
  });
}

// ---------------- Tests / Exams ----------------
export function testsView(root, coll) {
  const isTest = coll === 'tests';
  const kinds = isTest ? TEST_KINDS : EXAM_KINDS;
  const t = todayISO();
  const items = [...app.data[coll]].sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.time || '').localeCompare(b.time || ''));
  const upcoming = items.filter((x) => !x.date || x.date >= t), past = items.filter((x) => x.date && x.date < t).reverse();
  const card = (x) => {
    const c = classById(x.classId);
    const topics = (x.topics || '').split(/\n|,(?![^(]*\))/).map((s) => s.trim()).filter(Boolean);
    return `<article class="card item" style="--c:${esc(c?.color || 'var(--border)')}">
      <div class="item-top">${classChip(x.classId)} <span class="badge">${esc(kinds[x.kind] || (isTest ? 'Test' : 'Exam'))}</span> ${x.date >= t ? statusTag(x.date, x.time) : ''} ${x.grade ? `<span class="badge grade">Grade: ${esc(x.grade)}</span>` : ''}</div>
      <h3 class="item-title" data-act="edit" data-id="${x.id}">${esc(x.title)}</h3>
      <div class="meta">📅 ${formatDate(x.date)}${x.time ? ` · ${formatTime(x.time)}` : ''}${x.location ? ` · 📍 ${esc(x.location)}` : ''}${x.date >= t ? ` · ⏱ ${countdownHTML(x.date, x.time || '08:00')}` : ''}</div>
      ${topics.length ? `<div class="topics"><strong>Study topics</strong><ul>${topics.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>` : ''}
      <div class="item-actions"><span class="spacer"></span>${x.date < t && !x.grade ? `<button class="btn small ghost" data-act="grade" data-id="${x.id}">Add grade</button>` : ''}
        <button class="icon-btn" data-act="edit" data-id="${x.id}" title="Edit">✏️</button><button class="icon-btn" data-act="del" data-id="${x.id}" title="Delete">🗑</button></div></article>`;
  };
  root.innerHTML = `<div class="page-head"><div><h1>${isTest ? 'Tests & Quizzes' : 'Exams'}</h1><p class="muted">${isTest ? 'Quizzes, unit tests, and practice tests' : 'Midterms, finals, and big exams'} — with study topics, locations, and grades.</p></div>
    <button class="btn primary" data-act="add">+ New ${isTest ? 'test' : 'exam'}</button></div>
    <h2 class="sec-title">Upcoming <span class="count">${upcoming.length}</span></h2><div class="cards">${upcoming.map(card).join('') || `<div class="empty"><p>No upcoming ${isTest ? 'tests' : 'exams'}.</p></div>`}</div>
    ${past.length ? `<h2 class="sec-title">Past <span class="count">${past.length}</span></h2><div class="cards">${past.map(card).join('')}</div>` : ''}`;
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const x = app.data[coll].find((i) => i.id === b.dataset.id);
    if (b.dataset.act === 'add') testModal(coll);
    if (b.dataset.act === 'edit' || b.dataset.act === 'grade') testModal(coll, x);
    if (b.dataset.act === 'del') askDelete(coll, x.id, x.title);
  };
}

// ---------------- Classes ----------------
export function classesView(root) {
  root.innerHTML = `<div class="page-head"><div><h1>Classes</h1><p class="muted">Color-code your classes. Defaults can be edited or deleted too.</p></div><button class="btn primary" data-act="add">+ New class</button></div>
  <div class="class-grid">${app.data.classes.map((c) => {
    const as = app.data.assignments.filter((a) => a.classId === c.id);
    const open = as.filter((a) => !isDone(a)).length, miss = as.filter(isMissing).length;
    const avg = as.length ? as.reduce((s, a) => s + (a.difficulty || 3), 0) / as.length : 0;
    const tests = app.data.tests.filter((x) => x.classId === c.id && x.date >= todayISO()).length + app.data.exams.filter((x) => x.classId === c.id && x.date >= todayISO()).length;
    return `<article class="card class-card" style="--c:${esc(c.color)}"><div class="class-band"></div>
      <h3>${esc(c.name)}</h3><p class="muted small">${[c.teacher, c.room].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</p>
      <div class="class-stats"><span><b>${open}</b> open</span><span class="${miss ? 'danger-t' : ''}"><b>${miss}</b> missing</span><span><b>${tests}</b> tests</span></div>
      ${avg ? `<p class="small muted">Avg difficulty: ${DIFFICULTY[Math.round(avg) - 1]}</p>` : ''}
      <div class="item-actions"><button class="btn small ghost" data-act="addwork" data-id="${c.id}">+ Assignment</button><span class="spacer"></span><button class="icon-btn" data-act="edit" data-id="${c.id}" title="Edit">✏️</button><button class="icon-btn" data-act="del" data-id="${c.id}" title="Delete">🗑</button></div></article>`;
  }).join('')}<button class="card class-card add-card" data-act="add">+ Add class</button></div>`;
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const c = app.data.classes.find((x) => x.id === b.dataset.id);
    if (b.dataset.act === 'add') classModal();
    if (b.dataset.act === 'edit') classModal(c);
    if (b.dataset.act === 'addwork') assignmentModal(null, { classId: c.id });
    if (b.dataset.act === 'del') askDelete('classes', c.id, c.name);
  };
}

// ---------------- Dashboard ----------------
let customizing = false;
export function dashboardView(root) {
  const d = app.data, t = todayISO();
  const open = d.assignments.filter((a) => !isDone(a));
  const upcomingTE = [...d.tests.map((x) => ({ ...x, _c: 'Test' })), ...d.exams.map((x) => ({ ...x, _c: 'Exam' }))].filter((x) => x.date >= t).sort((a, b) => a.date.localeCompare(b.date));
  const nextItems = [...open.filter((a) => a.dueDate && !isMissing(a)).map((a) => ({ title: a.title, date: a.dueDate, time: a.dueTime, classId: a.classId, kind: 'Assignment' })),
    ...upcomingTE.map((x) => ({ title: x.title, date: x.date, time: x.time || '08:00', classId: x.classId, kind: x._c }))]
    .sort((a, b) => dueDateTime(a.date, a.time) - dueDateTime(b.date, b.time)).slice(0, 3);
  const widgets = {
    next: () => `<h3>⏱ Next up</h3>${nextItems.map((n) => `<div class="next-row" style="--c:${esc(classById(n.classId)?.color || 'var(--accent)')}"><div><div class="small muted">${n.kind} · ${formatDate(n.date)}${n.time ? ' ' + formatTime(n.time) : ''}</div><strong>${esc(n.title)}</strong></div><div class="big-count">${countdownHTML(n.date, n.time)}</div></div>`).join('') || '<p class="muted">Nothing coming up. Enjoy it!</p>'}`,
    stats: () => { const c = { todo: 0, progress: 0, done: 0 }; d.assignments.forEach((a) => c[a.status]++); const miss = d.assignments.filter(isMissing).length;
      return `<h3>📊 Quick stats</h3><div class="stats"><a href="#/assignments" class="stat"><b>${c.todo}</b><span>To Do</span></a><a href="#/assignments" class="stat"><b>${c.progress}</b><span>In Progress</span></a><a href="#/assignments" class="stat ok"><b>${c.done}</b><span>Completed</span></a><a href="#/missing" class="stat ${miss ? 'bad' : ''}"><b>${miss}</b><span>Missing</span></a></div>`; },
    week: () => { const days = Array.from({ length: 7 }, (_, i) => addDaysISO(t, i));
      return `<h3>🗓 This week</h3><div class="week">${days.map((day) => { const items = [...d.assignments.filter((a) => a.dueDate === day && !isDone(a)).map((a) => ({ t: a.title, c: a.classId })), ...d.tests.filter((x) => x.date === day).map((x) => ({ t: '📝 ' + x.title, c: x.classId })), ...d.exams.filter((x) => x.date === day).map((x) => ({ t: '🎯 ' + x.title, c: x.classId })), ...d.plans.filter((p) => p.date === day).map((p) => ({ t: (p.tag === 'tutoring' ? '🎓 ' : '📌 ') + p.title, c: p.classId }))];
        return `<a class="week-day ${day === t ? 'today' : ''}" href="#/calendar?d=${day}"><div class="wd">${formatDate(day, { weekday: 'short' })}<span>${+day.slice(8)}</span></div><div class="wd-items">${items.slice(0, 4).map((i) => `<div class="wd-item" style="--c:${esc(classById(i.c)?.color || 'var(--accent)')}">${esc(i.t)}</div>`).join('')}${items.length > 4 ? `<div class="small muted">+${items.length - 4} more</div>` : ''}</div></a>`; }).join('')}</div>`; },
    missing: () => { const m = d.assignments.filter(isMissing).sort(sortByDue); return `<h3>⚠️ Missing work <a class="small" href="#/missing">View all →</a></h3>${m.slice(0, 4).map((a) => `<div class="mini-row">${classChip(a.classId)} <span>${esc(a.title)}</span><span class="tag tag-overdue">${a.dueDate ? `${-dayDiff(t, a.dueDate)}d late` : 'Missing'}</span></div>`).join('') || '<p class="muted">🎉 No missing work.</p>'}`; },
    tests: () => `<h3>📝 Tests & exams <a class="small" href="#/tests">View →</a></h3>${upcomingTE.slice(0, 4).map((x) => `<div class="mini-row">${classChip(x.classId)} <span>${esc(x.title)}</span><span class="muted small">${x._c} · ${formatDate(x.date)}</span></div>`).join('') || '<p class="muted">No tests scheduled.</p>'}`,
    routine: () => `<h3>✅ Routine & goals <a class="small" href="#/routine">Edit →</a></h3>${d.routine.slice(0, 6).map((r) => `<label class="check-row personal"><input type="checkbox" data-act="routine" data-id="${r.id}" ${r.doneOn === t ? 'checked' : ''}><span>${r.kind === 'goal' ? '🎯 ' : ''}${esc(r.text)}</span></label>`).join('') || '<p class="muted">Add routine items in the Routine tab.</p>'}`,
  };
  const layout = d.settings.layout.widgets;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const bell = d.bell.overrides[t] || d.bell.days[new Date().getDay()];
  root.innerHTML = `<div class="page-head"><div><h1>${greet}, ${esc(app.user.displayName)} 👋</h1><p class="muted">${formatDate(t, { weekday: 'long', month: 'long', day: 'numeric' })}${bell?.enabled !== false && bell?.start ? ` · School ${formatTime(bell.start)} – ${formatTime(bell.end)}` : ' · No school today'}</p></div>
    <div class="row gap"><a class="btn ghost" href="#/organizer">✨ Paste to organize</a><button class="btn ${customizing ? 'primary' : 'ghost'}" data-act="customize">${customizing ? 'Done' : '⚙ Customize'}</button></div></div>
    <div class="dash">${layout.map((w, i) => (w.visible || customizing) && widgets[w.id] ? `<section class="card widget w-${w.id} ${w.visible ? '' : 'hidden-w'} ${w.id === 'routine' ? 'personal-zone' : ''}">
      ${customizing ? `<div class="w-ctrl"><button class="icon-btn" data-act="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button><button class="icon-btn" data-act="down" data-i="${i}" ${i === layout.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button><button class="btn small ghost" data-act="vis" data-i="${i}">${w.visible ? 'Hide' : 'Show'}</button></div>` : ''}
      ${widgets[w.id]()}</section>` : '').join('')}</div>`;
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const i = +b.dataset.i;
    if (b.dataset.act === 'customize') { customizing = !customizing; app.renderMain(); }
    if (b.dataset.act === 'up' || b.dataset.act === 'down') { const j = b.dataset.act === 'up' ? i - 1 : i + 1; [layout[i], layout[j]] = [layout[j], layout[i]]; commit(); }
    if (b.dataset.act === 'vis') { layout[i].visible = !layout[i].visible; commit(); }
  };
  root.onchange = (e) => {
    if (e.target.dataset.act === 'routine') { const r = d.routine.find((x) => x.id === e.target.dataset.id); r.doneOn = e.target.checked ? t : ''; persist(); }
  };
}
export { WIDGETS };
