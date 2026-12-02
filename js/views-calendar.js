// Interactive month calendar with day panel and bell schedules. All dates are local ISO strings.
import { app, commit, classById, askDelete } from './state.js';
import { esc, modal, toast } from './ui.js';
import { monthGrid, todayISO, parseLocalDate, formatDate, formatTime, WEEKDAY_NAMES } from './dates.js';
import { assignmentModal, testModal, planModal, assignmentViewer, classChip } from './forms.js';
import { statusTag } from './views-core.js';

let viewYM = null;

function itemsOn(day) {
  const d = app.data;
  return [
    ...d.assignments.filter((a) => a.dueDate === day).map((a) => ({ type: 'assignment', icon: a.status === 'done' ? '✅' : '📚', label: 'Assignment', it: a, time: a.dueTime })),
    ...d.tests.filter((x) => x.date === day).map((x) => ({ type: 'tests', icon: '📝', label: 'Test', it: x, time: x.time })),
    ...d.exams.filter((x) => x.date === day).map((x) => ({ type: 'exams', icon: '🎯', label: 'Exam', it: x, time: x.time })),
    ...d.plans.filter((p) => p.date === day).map((p) => ({ type: 'plans', icon: p.tag === 'tutoring' ? '🎓' : '📌', label: p.tag === 'tutoring' ? 'Tutoring / Study Session' : 'Plan', it: p, time: p.time })),
  ].sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
}
export const bellFor = (day) => app.data.bell.overrides[day] || app.data.bell.days[parseLocalDate(day).getDay()];

export function calendarView(root) {
  const sel = app.params.d && parseLocalDate(app.params.d) ? app.params.d : todayISO();
  if (!viewYM || app.params.d) { const d = parseLocalDate(sel); viewYM = { y: d.getFullYear(), m: d.getMonth() }; app.params.d = null; app._calSel = sel; }
  const selected = app._calSel || sel;
  const grid = monthGrid(viewYM.y, viewYM.m);
  const t = todayISO();
  const monthName = new Date(viewYM.y, viewYM.m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const items = itemsOn(selected);
  const bell = bellFor(selected);
  const isOverride = !!app.data.bell.overrides[selected];
  root.innerHTML = `<div class="page-head"><div><h1>Calendar</h1><p class="muted">Click any day to see or add assignments, tests, exams, and plans.</p></div><button class="btn ghost" data-act="bell">🔔 Bell schedule</button></div>
  <div class="cal-layout">
    <section class="card cal">
      <div class="cal-head"><button class="icon-btn" data-act="prev" aria-label="Previous month">‹</button><h2>${monthName}</h2><button class="icon-btn" data-act="next" aria-label="Next month">›</button><button class="btn small ghost" data-act="today">Today</button></div>
      <div class="cal-grid">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => `<div class="cal-dow">${d}</div>`).join('')}
      ${grid.map((day) => {
        const its = itemsOn(day); const inMonth = +day.slice(5, 7) - 1 === viewYM.m;
        const b = bellFor(day);
        return `<button class="cal-day ${inMonth ? '' : 'out'} ${day === t ? 'today' : ''} ${day === selected ? 'sel' : ''} ${b && b.enabled === false ? 'noschool' : ''}" data-act="day" data-day="${day}" aria-label="${formatDate(day, { weekday: 'long', month: 'long', day: 'numeric' })}, ${its.length} items">
          <span class="dn">${+day.slice(8)}</span>
          <span class="cal-items">${its.slice(0, 3).map((i) => `<span class="cal-pill" style="--c:${esc(classById(i.it.classId)?.color || (i.type === 'plans' ? 'var(--accent)' : 'var(--muted)'))}">${i.icon} <span class="pill-t">${esc(i.it.title)}</span></span>`).join('')}${its.length > 3 ? `<span class="more">+${its.length - 3}</span>` : ''}</span>
          ${its.length ? `<span class="dots">${its.slice(0, 4).map((i) => `<i style="background:${esc(classById(i.it.classId)?.color || 'var(--accent)')}"></i>`).join('')}</span>` : ''}
        </button>`; }).join('')}</div>
    </section>
    <aside class="card day-panel">
      <h2>${formatDate(selected, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</h2>
      <div class="bell-line">${bell && bell.enabled !== false ? `🔔 School ${formatTime(bell.start)} – ${formatTime(bell.end)}` : '🏖 No school'}${isOverride ? ' <span class="badge">Special schedule</span>' : ''}${bell?.note ? ` <span class="muted">· ${esc(bell.note)}</span>` : ''}
        <button class="btn small ghost" data-act="override">${isOverride ? 'Edit' : 'Change this day'}</button></div>
      <div class="add-row">
        <button class="btn small" data-act="add-assignment">+ Assignment</button><button class="btn small" data-act="add-test">+ Test</button>
        <button class="btn small" data-act="add-exam">+ Exam</button><button class="btn small" data-act="add-plan">+ Plan</button>
        <button class="btn small accent-soft" data-act="add-tutoring">🎓 Tutoring / Study</button></div>
      <div class="day-items">${items.map((i) => `<div class="day-item" style="--c:${esc(classById(i.it.classId)?.color || 'var(--accent)')}">
        <div class="di-main" data-act="open" data-type="${i.type}" data-id="${i.it.id}"><div class="small muted">${i.icon} ${i.label}${i.time ? ' · ' + formatTime(i.time) : ''}${i.it.endTime ? '–' + formatTime(i.it.endTime) : ''}</div>
        <strong>${esc(i.it.title)}</strong><div class="row wrap gap">${classChip(i.it.classId)} ${i.type === 'assignment' ? statusTag(i.it.dueDate, i.it.dueTime, i.it.status === 'done') : ''}${i.it.location ? `<span class="small muted">📍 ${esc(i.it.location)}</span>` : ''}</div></div>
        <button class="icon-btn" data-act="del" data-type="${i.type}" data-id="${i.it.id}" aria-label="Delete">🗑</button></div>`).join('') || '<p class="muted">Nothing on this day yet.</p>'}</div>
    </aside>
  </div>`;
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'prev' || act === 'next') { const d = new Date(viewYM.y, viewYM.m + (act === 'prev' ? -1 : 1), 1); viewYM = { y: d.getFullYear(), m: d.getMonth() }; app.renderMain(); }
    if (act === 'today') { const d = new Date(); viewYM = { y: d.getFullYear(), m: d.getMonth() }; app._calSel = todayISO(); app.renderMain(); }
    if (act === 'day') { app._calSel = b.dataset.day; const d = parseLocalDate(b.dataset.day); if (d.getMonth() !== viewYM.m) viewYM = { y: d.getFullYear(), m: d.getMonth() }; app.renderMain(); if (innerWidth < 900) root.querySelector('.day-panel')?.scrollIntoView({ behavior: 'smooth' }); }
    if (act === 'add-assignment') assignmentModal(null, { dueDate: selected });
    if (act === 'add-test') testModal('tests', null, { date: selected });
    if (act === 'add-exam') testModal('exams', null, { date: selected });
    if (act === 'add-plan') planModal(null, { date: selected, tag: 'personal' });
    if (act === 'add-tutoring') planModal(null, { date: selected, tag: 'tutoring', title: 'Tutoring / Study Session' });
    if (act === 'bell') bellModal();
    if (act === 'override') overrideModal(selected);
    if (act === 'open' || act === 'del') {
      const coll = b.dataset.type === 'assignment' ? 'assignments' : b.dataset.type;
      const it = app.data[coll].find((x) => x.id === b.dataset.id);
      if (act === 'del') return askDelete(coll, it.id, it.title);
      if (coll === 'assignments') assignmentViewer(it); else if (coll === 'plans') planModal(it); else testModal(coll, it);
    }
  };
}

export function bellModal() {
  const days = app.data.bell.days;
  modal({
    title: 'Daily bell schedule', wide: true,
    body: `<p class="muted">Set different start and dismissal times for each day (e.g. late start Mondays, early release Wednesdays).</p>
    <form id="bf" class="bell-table">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<div class="bell-row"><label class="switch-label"><input type="checkbox" name="en${d}" ${days[d].enabled !== false ? 'checked' : ''}><span>${WEEKDAY_NAMES[d]}</span></label>
      <label>Start <input type="time" name="s${d}" value="${esc(days[d].start)}"></label><label>Dismissal <input type="time" name="e${d}" value="${esc(days[d].end)}"></label></div>`).join('')}
      <div class="row end"><button type="button" class="btn ghost" data-cancel>Cancel</button><button class="btn primary">Save schedule</button></div></form>`,
    onMount: (el, close) => {
      el.querySelector('[data-cancel]').onclick = close;
      el.querySelector('#bf').onsubmit = (e) => {
        e.preventDefault(); const f = new FormData(e.target);
        for (let d = 0; d < 7; d++) days[d] = { enabled: f.get('en' + d) === 'on', start: f.get('s' + d) || '08:00', end: f.get('e' + d) || '15:00' };
        commit(); close(); toast('Bell schedule saved', { type: 'success' });
      };
    },
  });
}

function overrideModal(day) {
  const cur = app.data.bell.overrides[day] || { ...bellFor(day), note: '' };
  modal({
    title: `Schedule for ${formatDate(day)}`,
    body: `<form id="of" class="form"><label class="switch-label"><input type="checkbox" name="en" ${cur.enabled !== false ? 'checked' : ''}><span>School day</span></label>
      <div class="grid2"><label>Start<input type="time" name="s" value="${esc(cur.start)}"></label><label>Dismissal<input type="time" name="e" value="${esc(cur.end)}"></label></div>
      <label>Note<input name="note" value="${esc(cur.note || '')}" placeholder="Early release, assembly, holiday…"></label>
      <div class="row between">${app.data.bell.overrides[day] ? '<button type="button" class="btn ghost" data-clear>Use normal schedule</button>' : '<span></span>'}<button class="btn primary">Save</button></div></form>`,
    onMount: (el, close) => {
      el.querySelector('[data-clear]')?.addEventListener('click', () => { delete app.data.bell.overrides[day]; commit(); close(); });
      el.querySelector('#of').onsubmit = (e) => {
        e.preventDefault(); const f = new FormData(e.target);
        app.data.bell.overrides[day] = { enabled: f.get('en') === 'on', start: f.get('s'), end: f.get('e'), note: f.get('note') };
        commit(); close(); toast('Special schedule saved', { type: 'success' });
      };
    },
  });
}
