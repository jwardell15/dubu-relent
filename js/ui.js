// UI helpers: escaping, toasts, modals, confirm dialogs, file helpers.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function toast(message, { type = 'info', timeout = 4000, action } = {}) {
  let wrap = document.getElementById('toasts');
  if (!wrap) { wrap = document.createElement('div'); wrap.id = 'toasts'; wrap.setAttribute('aria-live', 'polite'); document.body.appendChild(wrap); }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `<span class="toast-msg">${esc(message)}</span>${action ? `<button class="toast-action">${esc(action.label)}</button>` : ''}<button class="toast-x" aria-label="Dismiss notification">×</button><i class="toast-bar" style="animation-duration:${timeout}ms"></i>`;
  wrap.appendChild(el);
  let timer, remaining = timeout, started = Date.now();
  const close = () => { clearTimeout(timer); el.classList.add('out'); setTimeout(() => el.remove(), 200); };
  const start = () => { started = Date.now(); timer = setTimeout(close, remaining); };
  el.addEventListener('mouseenter', () => { clearTimeout(timer); remaining -= Date.now() - started; el.classList.add('paused'); });
  el.addEventListener('mouseleave', () => { el.classList.remove('paused'); start(); });
  el.querySelector('.toast-x').addEventListener('click', close);
  if (action) el.querySelector('.toast-action').addEventListener('click', () => { action.onClick(); close(); });
  start();
  return close;
}

export function modal({ title, body, wide = false, full = false, onMount, onClose, className = '' }) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${wide ? 'wide' : ''} ${full ? 'full' : ''} ${className}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn modal-x" aria-label="Close">×</button></div>
    <div class="modal-body">${body}</div></div>`;
  document.body.appendChild(back);
  document.body.classList.add('modal-open');
  const el = back.querySelector('.modal');
  const close = () => { back.remove(); if (!document.querySelector('.modal-back')) document.body.classList.remove('modal-open'); document.removeEventListener('keydown', onKey); onClose && onClose(); };
  const onKey = (e) => { if (e.key === 'Escape' && back === [...document.querySelectorAll('.modal-back')].pop()) close(); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  el.querySelector('.modal-x').addEventListener('click', close);
  onMount && onMount(el, close);
  const first = el.querySelector('input:not([type=hidden]):not([type=checkbox]), textarea, select');
  if (first && !full) setTimeout(() => first.focus(), 30);
  return { el, close };
}

export function confirmDialog(message, { okText = 'Confirm', danger = false, title = 'Are you sure?' } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    modal({
      title,
      body: `<p class="confirm-msg">${esc(message)}</p><div class="row end"><button class="btn ghost" data-no>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${esc(okText)}</button></div>`,
      onMount: (el, close) => {
        el.querySelector('[data-no]').onclick = () => { answered = true; close(); resolve(false); };
        el.querySelector('[data-yes]').onclick = () => { answered = true; close(); resolve(true); };
        setTimeout(() => el.querySelector('[data-yes]').focus(), 30);
      },
      onClose: () => { if (!answered) resolve(false); },
    });
  });
}

export const fileToDataURL = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
export const fileToText = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(file); });

export async function resizeImage(file, max = 900, quality = 0.82) {
  const url = await fileToDataURL(file);
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', quality);
}

export function download(filename, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

export const fmtBytes = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
export const timeAgo = (ts) => { const s = (Date.now() - ts) / 1000; if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)}m ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ago`; return new Date(ts).toLocaleDateString(); };
