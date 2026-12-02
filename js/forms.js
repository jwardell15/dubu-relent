// Shared editor modals and attachment previews.
import { app, addItem, updateItem, persist, classColor, className } from './state.js';
import { DIFFICULTY } from './store.js';
import { esc, modal, toast, fmtBytes } from './ui.js';
import { putFile, getFile, deleteFile } from './db.js';
import { uid } from './auth.js';
import { todayISO, formatDate, formatTime } from './dates.js';

export const STATUS = { todo: 'To Do', progress: 'In Progress', done: 'Completed' };
export const TEST_KINDS = { quiz: 'Quiz', unit: 'Unit test', practice: 'Practice test', test: 'Test' };
export const EXAM_KINDS = { midterm: 'Midterm', final: 'Final', ap: 'AP / Standardized', other: 'Exam' };
const MAX_FILE = 15 * 1024 * 1024;

export function classOptions(selected) {
  return `<option value="">— No class —</option>` + app.data.classes.map((c) => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
}
export function difficultyPicker(value = 3, name = 'difficulty') {
  return `<div class="diff-picker" role="radiogroup" aria-label="Difficulty (easiest to hardest)">${DIFFICULTY.map((d, i) =>
    `<label class="diff d${i + 1}"><input type="radio" name="${name}" value="${i + 1}" ${+value === i + 1 ? 'checked' : ''}><span>${i + 1}</span><small>${d}</small></label>`).join('')}</div>`;
}
export const diffBadge = (n) => n ? `<span class="badge diff-b d${n}" title="Difficulty: ${DIFFICULTY[n - 1]}">${'●'.repeat(n)}${'○'.repeat(5 - n)}</span>` : '';
export const classChip = (id) => id ? `<span class="class-chip" style="--c:${esc(classColor(id))}">${esc(className(id))}</span>` : '';

function fd(form) { return Object.fromEntries(new FormData(form).entries()); }

export function assignmentModal(existing, defaults = {}) {
  const a = existing || { title: '', classId: '', dueDate: todayISO(), dueTime: '', status: 'todo', difficulty: 3, notes: '', instructions: '', attachments: [], ...defaults };
  let pending = []; let removed = [];
  modal({
    title: existing ? 'Edit assignment' : 'New assignment', wide: true,
    body: `<form class="form" id="af">
      <label>Title<input name="title" required maxlength="140" value="${esc(a.title)}" placeholder="e.g. Worksheet 3.2"></label>
      <div class="grid3">
        <label>Class<select name="classId">${classOptions(a.classId)}</select></label>
        <label>Due date<input type="date" name="dueDate" value="${esc(a.dueDate)}"></label>
        <label>Due time <span class="muted">(optional)</span><input type="time" name="dueTime" value="${esc(a.dueTime)}"></label>
      </div>
      <label>Status<div class="seg">${Object.entries(STATUS).map(([k, v]) => `<label><input type="radio" name="status" value="${k}" ${a.status === k ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div></label>
      <label>Difficulty <span class="muted">(easiest → hardest)</span>${difficultyPicker(a.difficulty)}</label>
      <label>Notes<textarea name="notes" rows="2">${esc(a.notes)}</textarea></label>
      <label>Full instructions / rubric<textarea name="instructions" rows="4" placeholder="Paste the instructions or rubric so you can see the work without digging through your backpack">${esc(a.instructions)}</textarea></label>
      <div class="attach-box"><div class="row between"><strong>Attachments</strong><label class="btn small ghost">📎 Add photo / PDF<input type="file" accept="image/*,application/pdf" multiple hidden id="afile"></label></div>
      <div id="alist" class="attach-list"></div></div>
      <div class="row end"><button type="button" class="btn ghost" data-cancel>Cancel</button><button class="btn primary">${existing ? 'Save' : 'Add assignment'}</button></div>
    </form>`,
    onMount: (el, close) => {
      const list = el.querySelector('#alist');
      const draw = () => {
        const cur = [...(a.attachments || []).filter((x) => !removed.includes(x.id)), ...pending.map((p) => p.meta)];
        list.innerHTML = cur.length ? cur.map((m) => `<div class="attach-item">${m.type.startsWith('image') ? '🖼️' : '📄'} <span>${esc(m.name)}</span> <small class="muted">${fmtBytes(m.size)}</small><button type="button" class="icon-btn" data-rm="${m.id}" aria-label="Remove">×</button></div>`).join('') : '<p class="muted small">No attachments yet.</p>';
      };
      draw();
      el.querySelector('#afile').onchange = (e) => {
        for (const f of e.target.files) {
          if (f.size > MAX_FILE) { toast(`${f.name} is larger than 15 MB`, { type: 'error' }); continue; }
          if (!/^image\/|application\/pdf/.test(f.type)) { toast(`${f.name}: only images and PDFs`, { type: 'error' }); continue; }
          pending.push({ file: f, meta: { id: uid(), name: f.name, type: f.type, size: f.size } });
        }
        e.target.value = ''; draw();
      };
      list.onclick = (e) => { const id = e.target.closest('[data-rm]')?.dataset.rm; if (!id) return; if (pending.some((p) => p.meta.id === id)) pending = pending.filter((p) => p.meta.id !== id); else removed.push(id); draw(); };
      el.querySelector('[data-cancel]').onclick = close;
      el.querySelector('#af').onsubmit = async (e) => {
        e.preventDefault();
        const v = fd(e.target);
        for (const p of pending) await putFile(app.user.id, p.meta.id, p.file, { name: p.meta.name, type: p.meta.type });
        for (const id of removed) await deleteFile(app.user.id, id);
        const attachments = [...(a.attachments || []).filter((x) => !removed.includes(x.id)), ...pending.map((p) => p.meta)];
        const patch = { title: v.title.trim(), classId: v.classId, dueDate: v.dueDate, dueTime: v.dueTime, status: v.status || 'todo', difficulty: +v.difficulty || 3, notes: v.notes, instructions: v.instructions, attachments };
        if (existing) updateItem('assignments', existing.id, patch); else addItem('assignments', patch);
        close(); toast(existing ? 'Assignment saved' : 'Assignment added', { type: 'success' }); app.renderMain();
      };
    },
  });
}

export function testModal(coll, existing, defaults = {}) {
  const isTest = coll === 'tests';
  const kinds = isTest ? TEST_KINDS : EXAM_KINDS;
  const t = existing || { title: '', classId: '', kind: isTest ? 'quiz' : 'final', date: todayISO(), time: '', location: '', topics: '', grade: '', ...defaults };
  modal({
    title: `${existing ? 'Edit' : 'New'} ${isTest ? 'test / quiz' : 'exam'}`, wide: true,
    body: `<form class="form" id="tf">
      <label>Title<input name="title" required maxlength="140" value="${esc(t.title)}" placeholder="${isTest ? 'e.g. Chapter 4 quiz' : 'e.g. Biology final'}"></label>
      <div class="grid3">
        <label>Type<select name="kind">${Object.entries(kinds).map(([k, v]) => `<option value="${k}" ${t.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Class<select name="classId">${classOptions(t.classId)}</select></label>
        <label>Location<input name="location" value="${esc(t.location)}" placeholder="Room 204"></label>
      </div>
      <div class="grid3">
        <label>Date<input type="date" name="date" value="${esc(t.date)}" required></label>
        <label>Time <span class="muted">(optional)</span><input type="time" name="time" value="${esc(t.time)}"></label>
        <label>Grade <span class="muted">(after)</span><input name="grade" value="${esc(t.grade)}" placeholder="92% or A-"></label>
      </div>
      <label>Study topics<textarea name="topics" rows="4" placeholder="One topic per line">${esc(t.topics)}</textarea></label>
      <div class="row end"><button type="button" class="btn ghost" data-cancel>Cancel</button><button class="btn primary">Save</button></div>
    </form>`,
    onMount: (el, close) => {
      el.querySelector('[data-cancel]').onclick = close;
      el.querySelector('#tf').onsubmit = (e) => {
        e.preventDefault(); const v = fd(e.target);
        const patch = { title: v.title.trim(), kind: v.kind, classId: v.classId, location: v.location, date: v.date, time: v.time, grade: v.grade, topics: v.topics };
        if (existing) updateItem(coll, existing.id, patch); else addItem(coll, patch);
        close(); toast('Saved', { type: 'success' }); app.renderMain();
      };
    },
  });
}

export function planModal(existing, defaults = {}) {
  const p = existing || { title: '', date: todayISO(), time: '', endTime: '', tag: 'personal', notes: '', classId: '', ...defaults };
  modal({
    title: existing ? 'Edit plan' : 'New plan',
    body: `<form class="form" id="pf">
      <label>Title<input name="title" required maxlength="140" value="${esc(p.title)}" placeholder="e.g. Study session with Sam"></label>
      <label>Tag<div class="seg"><label><input type="radio" name="tag" value="personal" ${p.tag !== 'tutoring' ? 'checked' : ''}><span>Personal plan</span></label><label><input type="radio" name="tag" value="tutoring" ${p.tag === 'tutoring' ? 'checked' : ''}><span>🎓 Tutoring / Study Session</span></label></div></label>
      <div class="grid3"><label>Date<input type="date" name="date" required value="${esc(p.date)}"></label><label>Start<input type="time" name="time" value="${esc(p.time)}"></label><label>End<input type="time" name="endTime" value="${esc(p.endTime)}"></label></div>
      <label>Class <span class="muted">(optional)</span><select name="classId">${classOptions(p.classId)}</select></label>
      <label>Notes<textarea name="notes" rows="2">${esc(p.notes)}</textarea></label>
      <div class="row end"><button type="button" class="btn ghost" data-cancel>Cancel</button><button class="btn primary">Save</button></div>
    </form>`,
    onMount: (el, close) => {
      el.querySelector('[data-cancel]').onclick = close;
      el.querySelector('#pf').onsubmit = (e) => {
        e.preventDefault(); const v = fd(e.target);
        const patch = { title: v.title.trim(), tag: v.tag, date: v.date, time: v.time, endTime: v.endTime, classId: v.classId, notes: v.notes };
        if (existing) updateItem('plans', existing.id, patch); else addItem('plans', patch);
        close(); toast('Plan saved', { type: 'success' }); app.renderMain();
      };
    },
  });
}

export const PRESET_COLORS = ['#60a5fa', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#fb7185', '#22d3ee', '#f97316', '#84cc16', '#e879f9', '#94a3b8', '#facc15'];
export function classModal(existing) {
  const c = existing || { name: '', color: PRESET_COLORS[Math.floor(Math.random() * PRESET_COLORS.length)], teacher: '', room: '' };
  modal({
    title: existing ? 'Edit class' : 'New class',
    body: `<form class="form" id="cf">
      <label>Class name<input name="name" required maxlength="40" value="${esc(c.name)}" placeholder="e.g. Robotics"></label>
      <div class="grid2"><label>Teacher<input name="teacher" value="${esc(c.teacher)}"></label><label>Room<input name="room" value="${esc(c.room)}"></label></div>
      <label>Color</label>
      <div class="swatches">${PRESET_COLORS.map((x) => `<button type="button" class="swatch ${x === c.color ? 'on' : ''}" style="--c:${x}" data-color="${x}" aria-label="${x}"></button>`).join('')}
        <label class="wheel" title="Custom color"><input type="color" name="color" value="${esc(c.color)}"></label></div>
      <div class="row end"><button type="button" class="btn ghost" data-cancel>Cancel</button><button class="btn primary">Save</button></div>
    </form>`,
    onMount: (el, close) => {
      const color = el.querySelector('[name=color]');
      el.querySelector('.swatches').onclick = (e) => { const b = e.target.closest('[data-color]'); if (!b) return; color.value = b.dataset.color; el.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('on', s === b)); };
      el.querySelector('[data-cancel]').onclick = close;
      el.querySelector('#cf').onsubmit = (e) => {
        e.preventDefault(); const v = fd(e.target);
        const name = v.name.trim();
        if (app.data.classes.some((x) => x.name.toLowerCase() === name.toLowerCase() && x.id !== existing?.id)) { toast('A class with that name already exists', { type: 'error' }); return; }
        const patch = { name, teacher: v.teacher, room: v.room, color: v.color };
        if (existing) updateItem('classes', existing.id, patch); else addItem('classes', patch);
        close(); toast('Class saved', { type: 'success' }); app.renderMain();
      };
    },
  });
}

/** Render attachment previews (images inline, PDFs embedded) into a container. */
export async function renderAttachmentPreviews(container, item) {
  const urls = [];
  const parts = [];
  for (const m of item.attachments || []) {
    const rec = await getFile(app.user.id, m.id);
    if (!rec) { parts.push(`<div class="muted small">Missing file: ${esc(m.name)}</div>`); continue; }
    const url = URL.createObjectURL(rec.blob); urls.push(url);
    if (m.type.startsWith('image')) parts.push(`<figure class="att-prev"><a href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="${esc(m.name)}"></a><figcaption>${esc(m.name)}</figcaption></figure>`);
    else parts.push(`<figure class="att-prev pdf"><object data="${url}" type="application/pdf"><a href="${url}" target="_blank" rel="noopener">Open ${esc(m.name)}</a></object><figcaption><a href="${url}" target="_blank" rel="noopener">${esc(m.name)} ↗</a></figcaption></figure>`);
  }
  container.innerHTML = parts.join('') || '';
  return () => urls.forEach((u) => URL.revokeObjectURL(u));
}

export function assignmentViewer(a) {
  let cleanup = () => {};
  modal({
    title: a.title, wide: true,
    body: `<div class="viewer">
      <div class="row wrap gap">${classChip(a.classId)} ${diffBadge(a.difficulty)} <span class="badge">${STATUS[a.status]}</span> ${a.dueDate ? `<span class="muted">Due ${formatDate(a.dueDate)}${a.dueTime ? ' at ' + formatTime(a.dueTime) : ''}</span>` : ''}</div>
      ${a.notes ? `<h4>Notes</h4><p class="prewrap">${esc(a.notes)}</p>` : ''}
      ${a.instructions ? `<h4>Instructions / rubric</h4><div class="instructions prewrap">${esc(a.instructions)}</div>` : ''}
      <h4>Attachments</h4><div class="att-grid" id="vprev"><p class="muted">${(a.attachments || []).length ? 'Loading…' : 'No photos or PDFs attached. Edit the assignment to add one.'}</p></div>
      <div class="row end"><button class="btn" data-edit>Edit</button></div></div>`,
    onMount: async (el, close) => {
      el.querySelector('[data-edit]').onclick = () => { close(); assignmentModal(a); };
      if ((a.attachments || []).length) cleanup = await renderAttachmentPreviews(el.querySelector('#vprev'), a);
    },
    onClose: () => cleanup(),
  });
}
export { persist };
