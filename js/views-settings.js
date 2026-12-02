// Settings (profile, theme, data export/import) and Recently Deleted (trash).
import { app, persist, commit, restore, emptyTrash, deleteForever, deleteAllToTrash, resetDefaults } from './state.js';
import { COLLECTIONS, DATA_VERSION, validateImport } from './store.js';
import * as A from './auth.js';
import { esc, toast, confirmDialog, download, fileToText, modal } from './ui.js';
import { getFile, putFile, blobToDataURL, dataURLToBlob } from './db.js';
import { applyTheme, ACCENTS, BGS } from './theme.js';
import { uid } from './auth.js';

const LABEL = { classes: 'Class', assignments: 'Assignment', tests: 'Test', exams: 'Exam', plans: 'Plan', notes: 'Note', routine: 'Routine' };
const itemTitle = (t) => t.item.title || t.item.name || t.item.text || 'Untitled';

export function confirmToggleHTML() {
  const on = app.data.settings.confirmDelete;
  return `<label class="toggle" title="Ask before deleting"><input type="checkbox" data-toggle="confirmDelete" ${on ? 'checked' : ''}><span class="track"><i></i></span><span>Confirm Delete <b>${on ? 'ON' : 'OFF'}</b></span></label>`;
}
async function doDeleteAll() {
  if (!(await confirmDialog('Move ALL classes, assignments, tests, exams, plans, notes, and routine items to Recently Deleted?', { okText: 'Delete all', danger: true }))) return;
  const n = deleteAllToTrash(); toast(`${n} items moved to Recently Deleted`); app.renderMain();
}
async function doReset() {
  if (!(await confirmDialog('Reset to defaults? Your current items go to Recently Deleted, and classes, routine, bell schedule, and theme go back to the defaults.', { okText: 'Reset default', danger: true }))) return;
  resetDefaults(); applyTheme(app.data.settings); toast('Reset to defaults — old items are in Recently Deleted'); app.renderAll();
}

export function trashView(root) {
  const tr = app.data.trash;
  root.innerHTML = `<div class="page-head"><div><h1>🗑 Recently Deleted</h1><p class="muted">Deleted items wait here until you retrieve them or empty the trash.</p></div></div>
  <div class="toolbar trash-bar">${confirmToggleHTML()}<span class="spacer"></span>
    <button class="btn ghost" data-a="deleteall">Delete All</button><button class="btn ghost" data-a="reset">Reset Default</button>
    <button class="btn danger" data-a="empty" ${tr.length ? '' : 'disabled'}>Empty Trash (${tr.length})</button></div>
  <div class="card table-wrap">${tr.length ? `<table class="atable"><thead><tr><th>Item</th><th>Type</th><th>Deleted</th><th></th></tr></thead><tbody>${tr.map((t) => `<tr><td><strong>${esc(itemTitle(t))}</strong></td><td><span class="badge">${LABEL[t.coll] || t.coll}</span></td><td class="small muted">${new Date(t.deletedAt).toLocaleString()}</td>
    <td class="row gap end"><button class="btn small primary" data-a="restore" data-id="${t.tid}">↩ Retrieve</button><button class="btn small ghost" data-a="forever" data-id="${t.tid}">Delete forever</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty"><p>Trash is empty.</p></div>'}</div>`;
  root.onchange = (e) => { if (e.target.dataset.toggle) { app.data.settings[e.target.dataset.toggle] = e.target.checked; commit(); } };
  root.onclick = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'restore') { restore(b.dataset.id); toast('Item retrieved', { type: 'success' }); app.renderMain(); }
    if (a === 'forever') { if (!app.data.settings.confirmDelete || await confirmDialog('Permanently delete this item? This can’t be undone.', { okText: 'Delete forever', danger: true })) { await deleteForever(b.dataset.id); app.renderMain(); } }
    if (a === 'empty') { if (await confirmDialog(`Permanently delete ${tr.length} item(s)? This can’t be undone.`, { okText: 'Empty Trash', danger: true })) { await emptyTrash(); toast('Trash emptied'); app.renderMain(); } }
    if (a === 'deleteall') doDeleteAll();
    if (a === 'reset') doReset();
  };
}

export async function exportJSON(includeFiles = true) {
  const data = JSON.parse(JSON.stringify(app.data));
  delete data.trash;
  const attachments = {};
  if (includeFiles) for (const a of data.assignments) for (const m of a.attachments || []) { const rec = await getFile(app.user.id, m.id); if (rec) attachments[m.id] = await blobToDataURL(rec.blob); }
  const payload = { app: 'dubu-relent', version: DATA_VERSION, exportedAt: new Date().toISOString(), data, attachments };
  download(`dubu-relent-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2));
  toast('Export downloaded', { type: 'success' });
}
async function importJSON(file, mode) {
  let obj; try { obj = JSON.parse(await fileToText(file)); } catch { return toast('That file isn’t valid JSON.', { type: 'error' }); }
  const v = validateImport(obj); if (!v.ok) return toast(v.error, { type: 'error', timeout: 7000 });
  for (const [id, url] of Object.entries(v.attachments)) { try { await putFile(app.user.id, id, await dataURLToBlob(url), {}); } catch { /* skip */ } }
  if (mode === 'replace') {
    deleteAllToTrash();
    for (const c of COLLECTIONS) app.data[c] = v.data[c];
    app.data.bell = v.data.bell; app.data.settings = v.data.settings;
  } else {
    for (const c of COLLECTIONS) for (const it of v.data[c]) {
      if (c === 'classes' && app.data.classes.some((x) => x.name.toLowerCase() === it.name.toLowerCase())) continue;
      app.data[c].push(app.data[c].some((x) => x.id === it.id) ? { ...it, id: uid() } : it);
    }
  }
  persist(); applyTheme(app.data.settings);
  toast(mode === 'replace' ? 'Imported! Previous items were moved to Recently Deleted.' : 'Imported and merged!', { type: 'success' }); app.renderAll();
}

export function settingsView(root) {
  const s = app.data.settings, th = s.theme, u = app.user;
  root.innerHTML = `<div class="page-head"><div><h1>Settings</h1><p class="muted">Saved to your account on this device.</p></div></div>
  <div class="settings">
  <section class="card"><h3>👤 Profile</h3><form id="pf" class="form">
    <div class="grid2"><label>Display name<input name="displayName" value="${esc(u.displayName)}" maxlength="32" required></label><label>Username <span class="muted">(unique)</span><input name="username" value="${esc(u.username)}" maxlength="20" required><small id="uhint" class="hint"></small></label></div>
    <label>Bio<textarea name="bio" rows="2" maxlength="200">${esc(u.bio || '')}</textarea></label>
    <p class="small muted">Email: ${esc(u.email)} (private — never shown to other members)</p><div class="row end"><button class="btn primary">Save profile</button></div></form>
    <details><summary>Change password</summary><form id="pw" class="form"><div class="grid2"><label>Current password<input type="password" name="old" required autocomplete="current-password"></label><label>New password<input type="password" name="new" minlength="8" required autocomplete="new-password"></label></div><div class="row end"><button class="btn">Update password</button></div></form></details></section>

  <section class="card"><h3>🎨 Appearance</h3>
    <label>Mode</label><div class="seg">${[['dark', '🌙 Dark'], ['midnight', '🌌 Midnight'], ['light', '☀️ Light']].map(([k, l]) => `<button class="${th.mode === k ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}</div>
    <label>Accent color</label><div class="swatches">${ACCENTS.map((c) => `<button class="swatch ${th.accent === c ? 'on' : ''}" style="--c:${c}" data-accent="${c}" aria-label="Accent ${c}"></button>`).join('')}<label class="wheel big" title="Custom color wheel"><input type="color" id="accent" value="${esc(th.accent)}"></label></div>
    <label>Background</label><div class="swatches">${BGS.map((c) => `<button class="swatch ${th.bg === c ? 'on' : ''}" style="--c:${c}" data-bg="${c}" aria-label="Background ${c}"></button>`).join('')}<label class="wheel big" title="Custom background"><input type="color" id="bg" value="${esc(th.bg)}"></label></div>
    <label>Text size</label><div class="seg">${[['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large'], ['xl', 'Extra large']].map(([k, l]) => `<button class="${th.textSize === k ? 'on' : ''}" data-size="${k}">${l}</button>`).join('')}</div>
    <div class="row gap"><button class="btn small ghost" data-a="toastdemo">Test a notification</button></div></section>

  <section class="card"><h3>⚙️ Behavior</h3>
    <div class="stack">${confirmToggleHTML()}
    <label class="toggle"><input type="checkbox" data-toggle="showRoutineTab" ${s.showRoutineTab ? 'checked' : ''}><span class="track"><i></i></span><span>Show “Routine & Goals” tab</span></label>
    <label class="toggle"><input type="checkbox" data-toggle="privacy" ${s.privacy ? 'checked' : ''}><span class="track"><i></i></span><span>Privacy mode (blur personal tabs)</span></label></div></section>

  <section class="card"><h3>🔄 Google Classroom</h3><form id="gc" class="form"><label>OAuth Client ID <span class="muted">(optional, free — see Classroom tab)</span><input name="cid" value="${esc(s.googleClientId)}" placeholder="1234-abc.apps.googleusercontent.com"></label><div class="row end"><button class="btn">Save</button></div></form></section>

  <section class="card"><h3>💾 Data — export / import</h3>
    <p class="small muted">Moves classes, assignments, notes, tests, exams, plans, routine, bell schedules, theme colors/background, and dashboard layout between accounts or devices.</p>
    <label class="check-row"><input type="checkbox" id="incfiles" checked><span>Include attachments (photos/PDFs)</span></label>
    <div class="row wrap gap"><button class="btn primary" data-a="export">⬇ Export JSON</button>
      <label class="btn ghost file-btn">⬆ Import (merge)<input type="file" accept="application/json,.json" hidden data-import="merge"></label>
      <label class="btn ghost file-btn">⬆ Import (replace)<input type="file" accept="application/json,.json" hidden data-import="replace"></label></div>
    <hr><div class="row wrap gap"><button class="btn ghost" data-a="deleteall">Delete All</button><button class="btn ghost" data-a="reset">Reset Default</button><a class="btn ghost" href="#/trash">Recently Deleted (${app.data.trash.length})</a></div></section>

  <section class="card"><h3>🔐 Account</h3><p class="small muted">Local demo mode: your account and data are stored only in this browser. Clearing site data erases them — export regularly.</p>
    <div class="row gap"><button class="btn ghost" data-a="signout">Sign out</button><button class="btn danger" data-a="delacct">Delete account</button></div></section>
  </div>`;
  const setTheme = (patch) => { Object.assign(th, patch); persist(); applyTheme(s); app.renderMain(); };
  root.oninput = (e) => {
    if (e.target.id === 'accent') { th.accent = e.target.value; applyTheme(s); }
    if (e.target.id === 'bg') { th.bg = e.target.value; applyTheme(s); }
    if (e.target.name === 'username') { const r = A.checkUsername(e.target.value, u.id); const h = root.querySelector('#uhint'); h.textContent = e.target.value === u.username ? '' : r.ok ? '✓ Available' : r.reason; h.className = 'hint ' + (r.ok ? 'ok' : 'bad'); }
  };
  root.onchange = async (e) => {
    if (e.target.id === 'accent' || e.target.id === 'bg') { persist(); app.renderMain(); }
    if (e.target.dataset.toggle) { s[e.target.dataset.toggle] = e.target.checked; persist(); app.renderAll(); }
    if (e.target.dataset.import && e.target.files[0]) { await importJSON(e.target.files[0], e.target.dataset.import); e.target.value = ''; }
  };
  root.onclick = async (e) => {
    const t = e.target.closest('[data-mode],[data-accent],[data-bg],[data-size],[data-a]'); if (!t) return;
    if (t.dataset.mode) setTheme({ mode: t.dataset.mode, ...(t.dataset.mode === 'light' ? { bg: '#f6f7fb' } : t.dataset.mode === 'midnight' ? { bg: '#05060a' } : { bg: '#0d0f16' }) });
    if (t.dataset.accent) setTheme({ accent: t.dataset.accent });
    if (t.dataset.bg) setTheme({ bg: t.dataset.bg, mode: isLight(t.dataset.bg) ? 'light' : th.mode === 'light' ? 'dark' : th.mode });
    if (t.dataset.size) setTheme({ textSize: t.dataset.size });
    const a = t.dataset.a;
    if (a === 'toastdemo') toast('This notification closes by itself — or press ×', { type: 'success' });
    if (a === 'export') exportJSON(root.querySelector('#incfiles').checked);
    if (a === 'deleteall') doDeleteAll();
    if (a === 'reset') doReset();
    if (a === 'signout') { A.signOut(); app.signedOut(); }
    if (a === 'delacct') { if (await confirmDialog('Permanently delete your account and all its data from this browser?', { okText: 'Delete account', danger: true })) { A.deleteAccount(); app.signedOut(); toast('Account deleted'); } }
  };
  root.onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    try {
      if (e.target.id === 'pf') { app.user = A.updateProfile({ displayName: f.get('displayName'), username: f.get('username'), bio: f.get('bio') }); toast('Profile saved', { type: 'success' }); app.renderAll(); }
      if (e.target.id === 'pw') { await A.changePassword(f.get('old'), f.get('new')); e.target.reset(); toast('Password updated', { type: 'success' }); }
      if (e.target.id === 'gc') { s.googleClientId = f.get('cid').trim(); persist(); toast('Client ID saved', { type: 'success' }); }
    } catch (err) { toast(err.message, { type: 'error' }); }
  };
}
function isLight(hex) { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150; }
export { modal };
