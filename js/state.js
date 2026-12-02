// App state + item actions (CRUD, trash, delete-all, reset).
import { saveData, defaultData, COLLECTIONS } from './store.js';
import { uid } from './auth.js';
import { deleteFile } from './db.js';
import { toast, confirmDialog } from './ui.js';

export const app = { user: null, data: null, route: 'dashboard', params: {}, renderMain: () => {}, renderAll: () => {} };

export function persist() { if (!app.user) throw new Error('Not signed in'); saveData(app.user.id, app.data); }
export function commit() { persist(); app.renderMain(); }
export const classById = (id) => app.data.classes.find((c) => c.id === id);
export const className = (id) => classById(id)?.name || '';
export const classColor = (id) => classById(id)?.color || 'var(--muted)';

export function addItem(coll, item) {
  const it = { id: uid(), createdAt: Date.now(), ...item };
  app.data[coll].push(it); persist(); return it;
}
export function updateItem(coll, id, patch) {
  const it = app.data[coll].find((x) => x.id === id);
  if (it) { Object.assign(it, patch, { updatedAt: Date.now() }); persist(); }
  return it;
}
export function trashItem(coll, id) {
  const i = app.data[coll].findIndex((x) => x.id === id);
  if (i < 0) return null;
  const [item] = app.data[coll].splice(i, 1);
  const entry = { tid: uid(), coll, item, deletedAt: Date.now() };
  app.data.trash.unshift(entry); persist();
  return entry;
}
export function restore(tid) {
  const i = app.data.trash.findIndex((t) => t.tid === tid);
  if (i < 0) return;
  const [t] = app.data.trash.splice(i, 1);
  if (!app.data[t.coll]) app.data[t.coll] = [];
  if (!app.data[t.coll].some((x) => x.id === t.item.id)) app.data[t.coll].push(t.item);
  persist();
}

/** Delete with optional confirmation (Confirm Delete ON/OFF) — always goes to Recently Deleted. */
export async function askDelete(coll, id, label = 'this item') {
  if (app.data.settings.confirmDelete) {
    const ok = await confirmDialog(`Move "${label}" to Recently Deleted? You can retrieve it later.`, { okText: 'Delete', danger: true });
    if (!ok) return false;
  }
  const entry = trashItem(coll, id);
  app.renderMain();
  if (entry) toast(`Moved "${label}" to Recently Deleted`, { action: { label: 'Undo', onClick: () => { restore(entry.tid); app.renderMain(); } } });
  return true;
}

async function purgeFiles(entries) {
  for (const t of entries) for (const a of t.item?.attachments || []) { try { await deleteFile(app.user.id, a.id); } catch { /* ignore */ } }
}
export async function emptyTrash() {
  await purgeFiles(app.data.trash);
  app.data.trash = []; persist();
}
export async function deleteForever(tid) {
  const t = app.data.trash.find((x) => x.tid === tid);
  if (t) await purgeFiles([t]);
  app.data.trash = app.data.trash.filter((x) => x.tid !== tid); persist();
}
export function deleteAllToTrash() {
  let n = 0;
  for (const c of COLLECTIONS) {
    for (const item of app.data[c]) { app.data.trash.unshift({ tid: uid(), coll: c, item, deletedAt: Date.now() }); n++; }
    app.data[c] = [];
  }
  persist(); return n;
}
export function resetDefaults() {
  deleteAllToTrash();
  const d = defaultData();
  app.data.classes = d.classes; app.data.routine = d.routine;
  app.data.bell = d.bell; app.data.settings = d.settings;
  persist();
}
