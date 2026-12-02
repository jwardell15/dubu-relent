// IndexedDB storage for attachments (photos / PDFs). Records are tagged with the owner user id
// and every read checks it, mirroring per-user row-level security.
const DB_NAME = 'dubu-relent-files';
let dbp;
function open() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction('files', mode);
    const store = t.objectStore('files');
    const out = fn(store);
    t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    t.onerror = () => rej(t.error);
  });
}
export const putFile = (owner, id, blob, meta = {}) => tx('readwrite', (s) => s.put({ id, owner, blob, ...meta }));
export async function getFile(owner, id) {
  const rec = await tx('readonly', (s) => s.get(id));
  if (!rec || rec.owner !== owner) return null; // RLS: only the owner can read
  return rec;
}
export async function deleteFile(owner, id) {
  const rec = await getFile(owner, id);
  if (rec) await tx('readwrite', (s) => s.delete(id));
}
export const blobToDataURL = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
export async function dataURLToBlob(url) { return (await fetch(url)).blob(); }
