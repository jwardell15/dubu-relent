// Notes + Ideas/Vault, AI Voice Note Taker (Web Speech API), Routine & Goals.
import { app, addItem, updateItem, askDelete, persist, commit } from './state.js';
import { esc, modal, toast } from './ui.js';
import { keyPoints, actionItems, answer, splitSentences } from './summarize.js';
import { todayISO, formatDate } from './dates.js';

export function promptDialog(title, value = '', label = '') {
  return new Promise((resolve) => {
    let done = false;
    modal({ title, body: `<form class="form" id="pd"><label>${esc(label)}<input name="v" value="${esc(value)}" maxlength="60" required></label><div class="row end"><button class="btn primary">OK</button></div></form>`,
      onMount: (el, close) => { el.querySelector('#pd').onsubmit = (e) => { e.preventDefault(); done = true; const v = e.target.v.value.trim(); close(); resolve(v || null); }; },
      onClose: () => { if (!done) resolve(null); } });
  });
}

const noteText = (n) => n.segments?.length ? n.segments.map((s) => s.text).join(' ') : (n.body || '');
const speakerName = (n, id) => n.speakers?.[id] || id;

function transcriptHTML(n, { editable = false } = {}) {
  if (n.segments?.length) {
    return n.segments.map((s, i) => `<div class="seg-p"><button class="spk" style="--c:${spkColor(s.speaker)}" ${editable ? `data-act="spk" data-i="${i}"` : 'disabled'} title="${editable ? 'Click to rename / reassign speaker' : ''}">${esc(speakerName(n, s.speaker))}</button><p>${esc(s.text)}</p></div>`).join('');
  }
  return (n.body || '').split(/\n{2,}/).map((p) => `<p class="prewrap">${esc(p)}</p>`).join('');
}
const SPK_COLORS = ['#8b5cf6', '#22d3ee', '#f472b6', '#fbbf24', '#34d399', '#fb7185'];
const spkColor = (id) => SPK_COLORS[(parseInt(String(id).replace(/\D/g, ''), 10) - 1 || 0) % SPK_COLORS.length];

/** Full-screen note viewer with key points, action items, and Q&A. */
export function noteViewer(n) {
  const draw = (el, editing) => {
    const text = noteText(n);
    const kp = keyPoints(text, 6), ai = actionItems(text);
    el.querySelector('.modal-body').innerHTML = `<div class="nv">
      <div class="nv-main">${editing ? `<form id="ne" class="form"><input name="title" value="${esc(n.title)}" class="title-input"><textarea name="body" rows="18">${esc(n.segments?.length ? n.segments.map((s) => `${speakerName(n, s.speaker)}: ${s.text}`).join('\n\n') : n.body)}</textarea><div class="row end"><button type="button" class="btn ghost" data-act="cancel">Cancel</button><button class="btn primary">Save</button></div></form>`
        : `<div class="row between wrap"><div class="muted small">${n.source === 'voice' ? '🎙 Voice note · ' : ''}${n.section === 'vault' ? '🔒 Vault · ' : ''}${new Date(n.updatedAt || n.createdAt).toLocaleString()}</div><div class="row gap"><button class="btn small ghost" data-act="edit">✏️ Edit</button><button class="btn small ghost" data-act="move">${n.section === 'vault' ? 'Move to Notes' : 'Move to Vault'}</button><button class="btn small ghost" data-act="del">🗑 Delete</button></div></div>
          <article class="transcript big">${transcriptHTML(n, { editable: true }) || '<p class="muted">Empty note.</p>'}</article>`}</div>
      <aside class="nv-side"><div class="card"><h4>✨ Key points</h4>${kp.length ? `<ul>${kp.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : '<p class="muted small">Add more text to get a summary.</p>'}</div>
        ${ai.length ? `<div class="card"><h4>📌 Action items</h4><ul>${ai.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>` : ''}
        <div class="card"><h4>💬 Ask about this note</h4><form id="nq" class="row gap"><input name="q" placeholder="e.g. When is the test?"><button class="btn small">Ask</button></form><div id="nqa" class="qa-out"></div></div></aside></div>`;
  };
  modal({
    title: n.title || 'Note', full: true, className: 'note-modal',
    body: '',
    onMount: (el, close) => {
      draw(el, false);
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'edit') draw(el, true);
        if (b.dataset.act === 'cancel') draw(el, false);
        if (b.dataset.act === 'move') { updateItem('notes', n.id, { section: n.section === 'vault' ? 'notes' : 'vault' }); draw(el, false); app.renderMain(); toast('Moved'); }
        if (b.dataset.act === 'del') { if (await askDelete('notes', n.id, n.title)) close(); }
        if (b.dataset.act === 'spk') {
          const seg = n.segments[+b.dataset.i];
          const ids = Object.keys(n.speakers || {});
          const name = await promptDialog('Rename or reassign speaker', speakerName(n, seg.speaker), `Type a new name for "${speakerName(n, seg.speaker)}", or an existing name (${ids.map((i) => speakerName(n, i)).join(', ')}) to move this paragraph to them.`);
          if (!name) return;
          const existing = ids.find((i) => speakerName(n, i).toLowerCase() === name.toLowerCase());
          if (existing) seg.speaker = existing; else n.speakers[seg.speaker] = name;
          updateItem('notes', n.id, { segments: n.segments, speakers: n.speakers }); draw(el, false);
        }
      });
      el.addEventListener('submit', (e) => {
        e.preventDefault();
        if (e.target.id === 'ne') {
          const f = new FormData(e.target);
          updateItem('notes', n.id, { title: f.get('title') || 'Untitled', body: f.get('body'), segments: [] });
          el.querySelector('.modal-head h2').textContent = n.title; draw(el, false); app.renderMain(); toast('Note saved', { type: 'success' });
        }
        if (e.target.id === 'nq') {
          const q = new FormData(e.target).get('q'); const r = answer(q, [{ id: n.id, title: n.title, text: noteText(n) }]);
          el.querySelector('#nqa').innerHTML = `<p><b>Q:</b> ${esc(q)}</p><p><b>A:</b> ${esc(r.answer)}</p>`;
        }
      });
    },
  });
}

function noteEditor(defaults = {}) {
  modal({ title: 'New note', wide: true,
    body: `<form class="form" id="nf"><label>Title<input name="title" required maxlength="120"></label><label>Section<div class="seg"><label><input type="radio" name="section" value="notes" ${defaults.section !== 'vault' ? 'checked' : ''}><span>🗒 Notes</span></label><label><input type="radio" name="section" value="vault" ${defaults.section === 'vault' ? 'checked' : ''}><span>💡 Ideas / Vault</span></label></div></label>
      <label>Note<textarea name="body" rows="12" placeholder="Write naturally — paragraphs are kept as you type them."></textarea></label><div class="row end"><button class="btn primary">Save note</button></div></form>`,
    onMount: (el, close) => { el.querySelector('#nf').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); addItem('notes', { title: f.get('title'), body: f.get('body'), section: f.get('section'), updatedAt: Date.now() }); close(); toast('Note saved', { type: 'success' }); app.renderMain(); }; } });
}

const nf = { section: 'notes', q: '' };
export function notesView(root) {
  if (app.params.section) { nf.section = app.params.section; app.params.section = null; }
  const list = app.data.notes.filter((n) => (n.section || 'notes') === nf.section && (!nf.q || (n.title + ' ' + noteText(n)).toLowerCase().includes(nf.q.toLowerCase()))).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
  root.innerHTML = `<div class="page-head"><div><h1>Notes</h1><p class="muted">Class notes, voice notes, and a separate Ideas / Vault for personal & creative projects.</p></div><div class="row gap"><a class="btn ghost" href="#/voice">🎙 Voice note</a><button class="btn primary" data-act="new">+ New note</button></div></div>
  <div class="toolbar"><div class="seg"><button class="${nf.section === 'notes' ? 'on' : ''}" data-act="sec" data-v="notes">🗒 Notes</button><button class="${nf.section === 'vault' ? 'on' : ''}" data-act="sec" data-v="vault">💡 Ideas / Vault</button></div><input type="search" id="nq" placeholder="Search notes…" value="${esc(nf.q)}"></div>
  <div class="${nf.section === 'vault' ? 'personal-zone vault-zone' : 'personal-zone'}"><div class="note-grid">${list.map((n) => `<article class="card note-card" data-act="open" data-id="${n.id}" tabindex="0">
    <div class="row between"><h3>${esc(n.title || 'Untitled')}</h3>${n.source === 'voice' ? '<span class="badge">🎙</span>' : ''}</div>
    <div class="note-preview">${esc(noteText(n).slice(0, 420))}${noteText(n).length > 420 ? '…' : ''}</div>
    <div class="small muted">${new Date(n.updatedAt || n.createdAt).toLocaleDateString()}</div></article>`).join('') || `<div class="empty"><p>${nf.section === 'vault' ? 'Your vault is empty. Save ideas, stories, and side projects here.' : 'No notes yet.'}</p></div>`}</div></div>`;
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'sec') { nf.section = b.dataset.v; app.renderMain(); }
    if (b.dataset.act === 'new') noteEditor({ section: nf.section });
    if (b.dataset.act === 'open') noteViewer(app.data.notes.find((n) => n.id === b.dataset.id));
  };
  root.onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('.note-card')) e.target.click(); };
  root.oninput = (e) => { if (e.target.id === 'nq') { nf.q = e.target.value; const p = e.target.selectionStart; app.renderMain(); const i = root.querySelector('#nq'); i.focus(); i.setSelectionRange(p, p); } };
}

// ---------------- Voice notes ----------------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const V = { rec: null, recording: false, segments: [], speakers: { S1: 'Speaker 1' }, cur: 'S1', interim: '', lastHeard: 0, pendingGap: 0, autoSpeaker: true, gapMs: 3000, title: '', qa: [], kpTimer: 0, startedAt: 0 };

function tidy(t) {
  t = t.trim().replace(/\s+/g, ' ');
  if (!t) return t;
  t = t.charAt(0).toUpperCase() + t.slice(1);
  t = t.replace(/\bi\b/g, 'I');
  if (!/[.!?]$/.test(t)) t += /^(who|what|when|where|why|how|is|are|do|does|can|could|will|would|should)\b/i.test(t) ? '?' : '.';
  return t;
}
function addFinal(raw) {
  const text = tidy(raw); if (!text) return;
  const gap = V.pendingGap; V.pendingGap = 0;
  if (V.autoSpeaker && V.segments.length && gap > V.gapMs) {
    const ids = Object.keys(V.speakers);
    if (ids.length < 2) V.speakers.S2 = 'Speaker 2';
    const all = Object.keys(V.speakers); V.cur = all[(all.indexOf(V.cur) + 1) % Math.min(all.length, 2)] || 'S1';
  }
  if (/^(okay|ok|alright|all right),? (class|everyone|guys|students)\b|^(for homework|turn to page|open your books)/i.test(text)) {
    let tid = Object.keys(V.speakers).find((k) => V.speakers[k] === 'Teacher');
    if (!tid) { tid = 'S' + (Object.keys(V.speakers).length + 1); V.speakers[tid] = 'Teacher'; }
    V.cur = tid;
  }
  const last = V.segments[V.segments.length - 1];
  if (last && last.speaker === V.cur && gap < 1500 && last.text.length < 450) last.text += ' ' + text;
  else V.segments.push({ speaker: V.cur, text, t: Date.now() - V.startedAt });
}
function liveDoc() { return V.segments.map((s) => s.text).join(' '); }

function drawLive(root) {
  const tr = root.querySelector('#live'); if (!tr) return;
  const n = { segments: V.segments, speakers: V.speakers };
  tr.innerHTML = (V.segments.length ? transcriptHTML(n, { editable: true }) : '') + (V.interim ? `<p class="interim">${esc(V.interim)}</p>` : '') || `<p class="muted">${V.recording ? 'Listening… start talking.' : 'Press Start and talk — your words appear here live.'}</p>`;
  tr.scrollTop = tr.scrollHeight;
  clearTimeout(V.kpTimer);
  V.kpTimer = setTimeout(() => { const kp = root.querySelector('#kp'); if (kp) { const pts = keyPoints(liveDoc(), 5); kp.innerHTML = pts.length ? pts.map((s) => `<li>${esc(s)}</li>`).join('') : '<li class="muted">Key points appear as you talk.</li>'; } }, 600);
}

function startRec(root) {
  if (!SR) return;
  V.rec = new SR(); V.rec.continuous = true; V.rec.interimResults = true; V.rec.maxAlternatives = 1; V.rec.lang = app.data.settings.voiceLang || 'en-US';
  V.rec.onresult = (e) => {
    const now = Date.now();
    if (V.lastHeard && now - V.lastHeard > 1200 && !V.interim) V.pendingGap = now - V.lastHeard;
    V.lastHeard = now;
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) addFinal(r[0].transcript); else interim += r[0].transcript; }
    V.interim = interim; drawLive(root);
  };
  V.rec.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { V.recording = false; toast('Microphone permission was denied. Allow mic access in your browser settings.', { type: 'error', timeout: 7000 }); app.renderMain(); }
    else if (e.error === 'network') toast('Speech service unreachable (needs internet in Chrome).', { type: 'error' });
  };
  V.rec.onend = () => { if (V.recording) setTimeout(() => { try { V.rec.start(); } catch { /* already started */ } }, 120); }; // auto-restart keeps long lectures going
  try { V.rec.start(); V.recording = true; if (!V.startedAt) V.startedAt = Date.now(); } catch (err) { toast('Could not start recording: ' + err.message, { type: 'error' }); }
}
function stopRec() { V.recording = false; if (V.interim) { addFinal(V.interim); V.interim = ''; } try { V.rec && V.rec.stop(); } catch { /* ignore */ } }

export function stopVoiceIfLeaving() { if (V.recording) stopRec(); }

export function voiceView(root) {
  const saved = app.data.notes.filter((n) => n.source === 'voice').sort((a, b) => b.createdAt - a.createdAt);
  root.innerHTML = `<div class="page-head"><div><h1>🎙 AI Voice Note Taker</h1><p class="muted">Live transcription with the free browser Web Speech API, auto key points, speaker detection, and Q&A.</p></div></div>
  ${SR ? '' : `<div class="banner warn">Live transcription isn’t supported in this browser. Use <b>Chrome</b>, <b>Edge</b>, or <b>Safari</b>. You can still paste or type a transcript below to get key points and Q&A.</div>`}
  <div class="voice-layout">
    <section class="card voice-main">
      <div class="voice-controls">
        <input id="vtitle" placeholder="Note title (e.g. Bio — Photosynthesis)" value="${esc(V.title)}">
        ${SR ? `<button class="btn ${V.recording ? 'danger' : 'primary'} rec-btn" data-act="toggle">${V.recording ? '⏸ Pause' : V.segments.length ? '▶ Resume' : '● Start'}</button>` : ''}
        <button class="btn ghost" data-act="newspk" title="Next words belong to a new speaker">👤 New speaker</button>
        <button class="btn" data-act="save" ${V.segments.length ? '' : 'disabled'}>💾 Save note</button>
        <button class="btn ghost" data-act="clear" ${V.segments.length ? '' : 'disabled'}>Clear</button>
      </div>
      <div class="voice-opts small"><label class="switch-label"><input type="checkbox" id="autospk" ${V.autoSpeaker ? 'checked' : ''}><span>Auto speaker detection (pauses &gt; <select id="gap">${[2000, 3000, 4000, 6000].map((g) => `<option value="${g}" ${V.gapMs === g ? 'selected' : ''}>${g / 1000}s</option>`).join('')}</select> switch speaker)</span></label>
        <label>Language <select id="vlang">${[['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['es-ES', 'Español'], ['fr-FR', 'Français'], ['de-DE', 'Deutsch'], ['pt-BR', 'Português'], ['zh-CN', '中文'], ['ko-KR', '한국어'], ['ja-JP', '日本語'], ['hi-IN', 'हिन्दी']].map(([v, l]) => `<option value="${v}" ${app.data.settings.voiceLang === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        ${V.recording ? '<span class="rec-dot">● REC</span>' : ''}</div>
      <article id="live" class="transcript live"></article>
      ${SR ? '' : '<textarea id="manual" rows="6" placeholder="Paste or type a transcript…"></textarea><button class="btn" data-act="manual">Add text</button>'}
    </section>
    <aside class="voice-side">
      <div class="card"><h4>✨ Key points (live)</h4><ul id="kp"></ul></div>
      <div class="card"><h4>💬 Ask your notes</h4><p class="small muted">Searches this live note and all saved notes.</p>
        <div class="qa-log">${V.qa.map((x) => `<p><b>Q:</b> ${esc(x.q)}</p><p class="qa-a"><b>A:</b> ${esc(x.a)}${x.src ? `<br><span class="small muted">From: ${esc(x.src)}</span>` : ''}</p>`).join('')}</div>
        <form id="vq" class="row gap"><input name="q" placeholder="What did the teacher say about…?" required><button class="btn small">Ask</button></form></div>
    </aside>
  </div>
  <h2 class="sec-title">Saved voice notes <span class="count">${saved.length}</span></h2>
  <div class="note-grid personal-zone">${saved.map((n) => `<article class="card note-card" data-act="open" data-id="${n.id}" tabindex="0"><h3>${esc(n.title)}</h3><div class="note-preview">${esc(noteText(n).slice(0, 300))}</div><div class="small muted">${new Date(n.createdAt).toLocaleString()} · ${Object.keys(n.speakers || {}).length} speaker(s)</div></article>`).join('') || '<p class="muted">No saved voice notes yet.</p>'}</div>`;
  drawLive(root);
  root.onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'toggle') { if (V.recording) stopRec(); else startRec(root); app.renderMain(); }
    if (act === 'newspk') { const id = 'S' + (Object.keys(V.speakers).length + 1); V.speakers[id] = `Speaker ${Object.keys(V.speakers).length + 1}`; V.cur = id; V.pendingGap = 0; toast(`Now writing as ${V.speakers[id]}`); }
    if (act === 'clear') { stopRec(); Object.assign(V, { segments: [], speakers: { S1: 'Speaker 1' }, cur: 'S1', interim: '', startedAt: 0, lastHeard: 0 }); app.renderMain(); }
    if (act === 'manual') { const t = root.querySelector('#manual').value; splitSentences(t).forEach((s) => addFinal(s)); root.querySelector('#manual').value = ''; app.renderMain(); }
    if (act === 'save') {
      stopRec();
      const title = root.querySelector('#vtitle').value.trim() || `Voice note — ${formatDate(todayISO())}`;
      const body = V.segments.map((s) => `${V.speakers[s.speaker]}: ${s.text}`).join('\n\n');
      const n = addItem('notes', { title, body, segments: V.segments, speakers: V.speakers, source: 'voice', section: 'notes', summary: keyPoints(liveDoc(), 5), updatedAt: Date.now() });
      Object.assign(V, { segments: [], speakers: { S1: 'Speaker 1' }, cur: 'S1', interim: '', title: '', startedAt: 0, lastHeard: 0 });
      toast('Voice note saved', { type: 'success' }); app.renderMain(); noteViewer(n);
    }
    if (act === 'spk') {
      const seg = V.segments[+b.dataset.i];
      const name = await promptDialog('Rename or reassign speaker', V.speakers[seg.speaker], 'New name, or an existing speaker’s name to move this paragraph:');
      if (!name) return;
      const ex = Object.keys(V.speakers).find((k) => V.speakers[k].toLowerCase() === name.toLowerCase());
      if (ex) seg.speaker = ex; else V.speakers[seg.speaker] = name;
      drawLive(root);
    }
    if (act === 'open') noteViewer(app.data.notes.find((n) => n.id === b.dataset.id));
  };
  root.oninput = (e) => { if (e.target.id === 'vtitle') V.title = e.target.value; };
  root.onchange = (e) => {
    if (e.target.id === 'autospk') V.autoSpeaker = e.target.checked;
    if (e.target.id === 'gap') V.gapMs = +e.target.value;
    if (e.target.id === 'vlang') { app.data.settings.voiceLang = e.target.value; persist(); if (V.recording) { stopRec(); startRec(root); } }
  };
  root.onsubmit = (e) => {
    if (e.target.id !== 'vq') return; e.preventDefault();
    const q = new FormData(e.target).get('q');
    const docs = [{ id: 'live', title: 'Live note', text: liveDoc() }, ...app.data.notes.map((n) => ({ id: n.id, title: n.title, text: noteText(n) }))];
    const r = answer(q, docs);
    V.qa.push({ q, a: r.answer, src: [...new Set(r.sources.map((s) => s.title))].join(', ') });
    app.renderMain();
  };
}

// ---------------- Routine & Goals ----------------
export function routineView(root) {
  const t = todayISO();
  const routine = app.data.routine.filter((r) => r.kind !== 'goal'), goals = app.data.routine.filter((r) => r.kind === 'goal');
  const doneToday = routine.filter((r) => r.doneOn === t).length;
  const pct = routine.length ? Math.round((doneToday / routine.length) * 100) : 0;
  const row = (r) => `<li class="check-row big ${(r.kind === 'goal' ? r.doneOn === 'done' : r.doneOn === t) ? 'checked' : ''}"><input type="checkbox" data-act="check" data-id="${r.id}" ${(r.kind === 'goal' ? r.doneOn === 'done' : r.doneOn === t) ? 'checked' : ''} aria-label="Done">
    <input class="inline-edit" data-act="text" data-id="${r.id}" value="${esc(r.text)}"><button class="icon-btn" data-act="up" data-id="${r.id}" aria-label="Move up">↑</button><button class="icon-btn" data-act="del" data-id="${r.id}" aria-label="Delete">🗑</button></li>`;
  root.innerHTML = `<div class="page-head"><div><h1>Routine & Goals</h1><p class="muted">A daily checklist that resets every morning, plus longer-term goals.</p></div></div>
  <div class="routine-grid personal-zone">
    <section class="card"><div class="row between"><h3>☀️ Daily routine</h3><span class="muted">${doneToday}/${routine.length} today</span></div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <ul class="check-list">${routine.map(row).join('') || '<li class="muted">No routine items.</li>'}</ul>
      <form class="row gap add-inline" data-kind="routine"><input name="text" placeholder="Add a routine item…" required><button class="btn small">Add</button></form></section>
    <section class="card"><h3>🎯 Goals</h3>
      <ul class="check-list">${goals.map(row).join('') || '<li class="muted">No goals yet.</li>'}</ul>
      <form class="row gap add-inline" data-kind="goal"><input name="text" placeholder="Add a goal…" required><button class="btn small">Add</button></form></section>
  </div>`;
  root.onsubmit = (e) => { e.preventDefault(); const text = e.target.text.value.trim(); if (!text) return; addItem('routine', { text, kind: e.target.dataset.kind, doneOn: '' }); app.renderMain(); };
  root.onchange = (e) => {
    const r = app.data.routine.find((x) => x.id === e.target.dataset.id); if (!r) return;
    if (e.target.dataset.act === 'check') { r.doneOn = e.target.checked ? (r.kind === 'goal' ? 'done' : t) : ''; commit(); if (e.target.checked && r.kind !== 'goal' && app.data.routine.filter((x) => x.kind !== 'goal').every((x) => x.doneOn === t)) toast('Routine complete for today! 🌟', { type: 'success' }); }
    if (e.target.dataset.act === 'text') { r.text = e.target.value.trim() || r.text; persist(); }
  };
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const list = app.data.routine; const i = list.findIndex((x) => x.id === b.dataset.id);
    if (b.dataset.act === 'del') askDelete('routine', b.dataset.id, list[i].text);
    if (b.dataset.act === 'up') { let j = i - 1; while (j >= 0 && (list[j].kind === 'goal') !== (list[i].kind === 'goal')) j--; if (j >= 0) { [list[i], list[j]] = [list[j], list[i]]; commit(); } }
  };
}
