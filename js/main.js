// Dubu Relent — app shell, router, auth screens, realtime wiring.
import * as A from './auth.js';
import { loadData } from './store.js';
import { app, persist } from './state.js';
import { esc, toast, $ } from './ui.js';
import { applyTheme } from './theme.js';
import { formatCountdown } from './dates.js';
import { dashboardView, assignmentsView, testsView, missingView, classesView } from './views-core.js';
import { calendarView } from './views-calendar.js';
import { organizerView, classroomView } from './views-organizer.js';
import { notesView, voiceView, routineView, stopVoiceIfLeaving } from './views-notes.js';
import { membersView, friendsView, groupsView, reviewsView, adminView, refreshChat, starsHTML, demoBanner } from './views-social.js';
import { settingsView, trashView } from './views-settings.js';
import { assignmentModal } from './forms.js';

const ROUTES = {
  dashboard: { t: 'Dashboard', i: '🏠', v: dashboardView, g: 'Organize' },
  assignments: { t: 'Assignments', i: '📚', v: assignmentsView, g: 'Organize' },
  calendar: { t: 'Calendar', i: '🗓', v: calendarView, g: 'Organize' },
  tests: { t: 'Tests', i: '📝', v: (r) => testsView(r, 'tests'), g: 'Organize' },
  exams: { t: 'Exams', i: '🎯', v: (r) => testsView(r, 'exams'), g: 'Organize' },
  missing: { t: 'Missing Work', i: '⚠️', v: missingView, g: 'Organize' },
  classes: { t: 'Classes', i: '🏫', v: classesView, g: 'Organize' },
  organizer: { t: 'Paste-to-Organize', i: '✨', v: organizerView, g: 'Tools' },
  classroom: { t: 'Sync Classroom', i: '🔄', v: classroomView, g: 'Tools' },
  voice: { t: 'Voice Notes', i: '🎙', v: voiceView, g: 'Tools', personal: true },
  notes: { t: 'Notes & Vault', i: '🗒', v: notesView, g: 'Tools', personal: true },
  routine: { t: 'Routine & Goals', i: '✅', v: routineView, g: 'Tools', personal: true, optional: true },
  members: { t: 'Members', i: '👥', v: membersView, g: 'Social' },
  friends: { t: 'Friends', i: '🤝', v: friendsView, g: 'Social', personal: true },
  groups: { t: 'Groups & Chat', i: '💬', v: groupsView, g: 'Social', personal: true },
  reviews: { t: 'Rate the app', i: '⭐', v: reviewsView, g: 'Social' },
  admin: { t: 'Admin', i: '🛡', v: adminView, g: 'Social', admin: true },
  trash: { t: 'Recently Deleted', i: '🗑', v: trashView, g: 'You' },
  settings: { t: 'Settings', i: '⚙️', v: settingsView, g: 'You' },
};

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [route, qs] = h.split('?');
  app.route = ROUTES[route] ? route : 'dashboard';
  app.params = Object.fromEntries(new URLSearchParams(qs || ''));
}

// ---------------- Signed-out landing page ----------------
let authTab = 'signup';
function landing() {
  applyTheme(null);
  const reviews = A.publicReviews();
  document.getElementById('app').innerHTML = `<div class="landing">
  <header class="land-nav"><div class="logo">🐻 <span>Dubu Relent</span></div><a href="#auth" class="btn small primary">Get started — free</a></header>
  <section class="hero"><div class="hero-text"><span class="pill">100% free · no paywalls · works offline</span>
    <h1>Your whole school life, <span class="grad">finally organized.</span></h1>
    <p class="lead">Assignments with live countdowns, a click-any-day calendar, tests &amp; exams, missing-work previews, Google Classroom import, a paste-anything organizer, and live voice notes — all in one calm, dark-mode app.</p>
    <div class="row gap wrap"><a href="#auth" class="btn primary big">Create your free account</a><a href="#features" class="btn ghost big">See features</a></div></div>
    <div class="hero-card card" id="auth">${authCard()}</div></section>
  <section id="features" class="features">${[
    ['📚', 'Assignments & status', 'To Do → In Progress → Completed, difficulty ratings, Overdue / “3 days left” tags, and a live ticking countdown.'],
    ['🗓', 'Interactive calendar', 'Click any day to add homework, tests, exams, plans, and 🎓 tutoring sessions. Per-day bell schedules.'],
    ['⚠️', 'Missing work preview', 'Attach a photo of the worksheet, the PDF, or the rubric so you can see the work without digging through your backpack.'],
    ['🔄', 'Google Classroom import', 'Sign in with Google, or use the .ics / copy-paste importer when your school blocks third-party logins.'],
    ['✨', 'Paste-to-Organize', 'Paste a teacher’s message, a syllabus, or another AI’s output — it becomes assignments, tests, plans, and notes.'],
    ['🎙', 'Voice note taker', 'Live transcription, key-point summaries, speaker detection, and Q&A over your notes. Free, in your browser.'],
    ['👥', 'Friends & groups', 'Profiles, friends, project groups with real-time chat, block & report.'],
    ['🎨', 'Make it yours', 'Dark mode, color-wheel accents, text size, privacy blur, trash with undo, and full JSON export.'],
  ].map(([i, t, d]) => `<div class="card feature"><div class="f-ico">${i}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}</section>
  <section class="land-reviews"><h2>What students say</h2><div class="review-grid" id="land-reviews">${reviewCards(reviews)}</div></section>
  <footer class="land-foot"><p>${demoBanner()}</p><p class="small muted">Dubu Relent is open source and free forever. No ads, no paid APIs.</p></footer></div>`;
  bindAuth();
}
const reviewCards = (rs) => rs.slice(0, 9).map((r) => `<div class="card review">${starsHTML(r.stars)}<p>${esc(r.text || 'Loved it!')}</p><div class="small muted">— ${esc(r.name)}</div></div>`).join('') || '<p class="muted center">Be the first to leave a review after you sign up!</p>';

function authCard() {
  return `<div class="seg full">${[['signup', 'Sign up'], ['signin', 'Sign in'], ['reset', 'Forgot password']].map(([k, l]) => `<button class="${authTab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
  ${authTab === 'signup' ? `<form id="auth-form" class="form" data-kind="signup"><label>Email<input type="email" name="email" required autocomplete="email"></label>
    <label>Username<input name="username" required minlength="3" maxlength="20" autocomplete="username" placeholder="letters, numbers, _ ."><small class="hint" id="uhint"></small></label>
    <label>Display name<input name="displayName" maxlength="32" placeholder="What friends see"></label>
    <label>Password<input type="password" name="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters"></label>
    <button class="btn primary full">Create free account</button></form>`
  : authTab === 'signin' ? `<form id="auth-form" class="form" data-kind="signin"><label>Email or username<input name="id" required autocomplete="username"></label>
    <label>Password<input type="password" name="password" required autocomplete="current-password"></label><button class="btn primary full">Sign in</button></form>`
  : `<form id="auth-form" class="form" data-kind="reset"><label>Email<input type="email" name="email" required></label>
    <div class="grid2"><label>Reset code<input name="code" inputmode="numeric" placeholder="6 digits"></label><label>New password<input type="password" name="password" minlength="8" autocomplete="new-password"></label></div>
    <div class="row gap"><button type="button" class="btn ghost" data-a="sendcode">Send reset code</button><button class="btn primary">Reset password</button></div>
    <p class="small muted">Demo mode has no email server, so the code is shown on screen. A real deployment would email it (e.g. Supabase Auth).</p></form>`}
  <p class="small muted center">🔒 Passwords are hashed (PBKDF2) before they’re stored. Local demo: accounts live in this browser.</p>`;
}
function bindAuth() {
  const card = document.getElementById('auth');
  card.onclick = async (e) => {
    const t = e.target.closest('[data-tab]'); if (t) { authTab = t.dataset.tab; card.innerHTML = authCard(); return; }
    if (e.target.closest('[data-a=sendcode]')) {
      const email = card.querySelector('[name=email]').value;
      const code = A.requestReset(email);
      toast(code ? `Demo reset code: ${code} (valid 15 min)` : 'If that email has an account, a reset code was sent.', { timeout: 15000 });
    }
  };
  card.oninput = (e) => { if (e.target.name === 'username' && authTab === 'signup') { const r = A.checkUsername(e.target.value); const h = card.querySelector('#uhint'); h.textContent = !e.target.value ? '' : r.ok ? '✓ Available' : r.reason; h.className = 'hint ' + (r.ok ? 'ok' : 'bad'); } };
  card.onsubmit = async (e) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const btn = e.target.querySelector('button.primary'); btn.disabled = true;
    try {
      if (e.target.dataset.kind === 'signup') { await A.signUp(f); toast('Welcome to Dubu Relent! 🎉', { type: 'success' }); }
      else if (e.target.dataset.kind === 'signin') await A.signIn(f.id, f.password);
      else { await A.completeReset(f.email, f.code, f.password); toast('Password reset — sign in with your new password.', { type: 'success' }); authTab = 'signin'; card.innerHTML = authCard(); return; }
      boot();
    } catch (err) { toast(err.message, { type: 'error' }); } finally { btn.disabled = false; }
  };
}

function suspended(ban) {
  document.getElementById('app').innerHTML = `<div class="suspended"><div class="card"><div class="big-ico">⛔</div><h1>Account suspended</h1>
    <p>Your account has been ${ban.permanent ? '<b>permanently banned</b>' : `suspended until <b>${new Date(ban.until).toLocaleString()}</b>`}.</p>
    <div class="ban-reason"><span class="muted small">Reason</span><p>${esc(ban.reason)}</p></div>
    <button class="btn" id="so">Sign out</button></div></div>`;
  $('#so').onclick = () => { A.signOut(); app.signedOut(); };
}

// ---------------- Signed-in shell ----------------
function shell() {
  const s = app.data.settings;
  const groups = {};
  for (const [k, r] of Object.entries(ROUTES)) {
    if (r.admin && !A.isAdmin(app.user)) continue;
    if (r.optional && !s.showRoutineTab) continue;
    (groups[r.g] ||= []).push([k, r]);
  }
  const missing = app.data.assignments.filter((a) => a.status !== 'done' && (a.missing || (a.dueDate && Date.now() > new Date(+a.dueDate.slice(0, 4), +a.dueDate.slice(5, 7) - 1, +a.dueDate.slice(8, 10), ...(a.dueTime ? a.dueTime.split(':').map(Number) : [23, 59, 59]))))).length;
  document.getElementById('app').innerHTML = `<div class="shell">
  <aside class="sidebar" id="sidebar"><div class="logo">🐻 <span>Dubu Relent</span></div>
    <nav>${Object.entries(groups).map(([g, items]) => `<div class="nav-group"><div class="nav-label">${g}</div>${items.map(([k, r]) => `<a href="#/${k}" class="nav-item ${app.route === k ? 'on' : ''} ${r.personal ? 'personal' : ''}" data-route="${k}"><span class="ni">${r.i}</span><span class="nt">${r.t}</span>${k === 'missing' && missing ? `<span class="count bad">${missing}</span>` : ''}${k === 'trash' && app.data.trash.length ? `<span class="count">${app.data.trash.length}</span>` : ''}</a>`).join('')}</div>`).join('')}</nav>
    <div class="side-foot small muted">Local demo · data stays in this browser</div></aside>
  <div class="scrim" id="scrim"></div>
  <div class="main-col">
    <header class="topbar"><button class="icon-btn menu-btn" id="menu" aria-label="Menu">☰</button><h2 class="top-title">${ROUTES[app.route].i} ${ROUTES[app.route].t}</h2><span class="spacer"></span>
      <button class="btn small primary quick-add" id="quick" title="New assignment">+ <span>Assignment</span></button>
      <label class="toggle privacy-toggle" title="Privacy: blur personal tabs"><input type="checkbox" id="privacy" ${s.privacy ? 'checked' : ''}><span class="track"><i></i></span><span class="pt-label">${s.privacy ? '🙈' : '👁'} Privacy</span></label>
      <a href="#/settings" class="user-chip" title="Settings"><span class="avatar-c sm" style="--h:${[...app.user.username].reduce((a, c) => a + c.charCodeAt(0), 0) % 360}">${esc(app.user.displayName.charAt(0).toUpperCase())}</span><span class="uc-name">${esc(app.user.displayName)}</span>${A.isOwner(app.user) ? '<span class="badge owner">Owner</span>' : A.isAdmin(app.user) ? '<span class="badge admin">Admin</span>' : ''}</a></header>
    <main id="view" class="view" tabindex="-1"></main>
  </div></div>`;
  const sb = $('#sidebar'), scrim = $('#scrim');
  const closeNav = () => { sb.classList.remove('open'); scrim.classList.remove('on'); };
  $('#menu').onclick = () => { sb.classList.toggle('open'); scrim.classList.toggle('on'); };
  scrim.onclick = closeNav; sb.onclick = (e) => { if (e.target.closest('a')) closeNav(); };
  $('#quick').onclick = () => assignmentModal();
  $('#privacy').onchange = (e) => { s.privacy = e.target.checked; persist(); applyTheme(s); app.renderAll(); toast(s.privacy ? 'Privacy mode on — personal tabs are blurred' : 'Privacy mode off'); };
  renderMain();
}

function renderMain() {
  const root = document.getElementById('view'); if (!root) return;
  root.onclick = root.onchange = root.oninput = root.onsubmit = root.onkeydown = null;
  const r = ROUTES[app.route];
  root.classList.toggle('personal-view', !!r.personal);
  try { r.v(root); } catch (err) { console.error(err); root.innerHTML = `<div class="empty"><p>Something went wrong showing this page.</p><pre class="small">${esc(err.message)}</pre></div>`; }
  if (r.personal && app.data.settings.privacy) {
    const o = document.createElement('div'); o.className = 'privacy-overlay';
    o.innerHTML = '<div class="card"><div class="big-ico">🙈</div><h3>Privacy mode is on</h3><p class="muted">This personal tab is hidden.</p><button class="btn primary">Reveal for now</button></div>';
    o.querySelector('button').onclick = () => { root.classList.add('revealed'); o.remove(); };
    root.classList.remove('revealed'); root.appendChild(o);
  } else root.classList.remove('revealed');
}

function boot() {
  const u = A.currentUser();
  if (!u) { app.user = null; app.data = null; landing(); return; }
  app.user = u;
  const ban = A.activeBan(u);
  if (ban) { suspended(ban); return; }
  app.data = loadData(u.id);
  applyTheme(app.data.settings);
  parseHash(); shell();
}

app.renderMain = renderMain;
app.renderAll = () => { if (!app.user) return boot(); app.user = A.currentUser() || app.user; shell(); };
app.signedOut = () => { stopVoiceIfLeaving(); app.user = null; app.data = null; location.hash = ''; boot(); };

let lastRoute = null;
window.addEventListener('hashchange', () => {
  if (location.hash === '#auth' || location.hash === '#features') return;
  if (!app.user) return;
  parseHash();
  if (lastRoute === 'voice' && app.route !== 'voice') stopVoiceIfLeaving();
  lastRoute = app.route;
  shell(); document.getElementById('view')?.focus({ preventScroll: true }); window.scrollTo(0, 0);
});

// Live countdown ticker (updates text only — no re-render).
setInterval(() => {
  const now = Date.now();
  document.querySelectorAll('.countdown[data-due]').forEach((el) => { const ms = +el.dataset.due - now; el.textContent = formatCountdown(ms); el.classList.toggle('late', ms <= 0); el.classList.toggle('urgent', ms > 0 && ms < 86400000); });
}, 1000);

// Realtime across tabs: BroadcastChannel + storage events.
function onRemoteChange(type) {
  if (!app.user) { if (type === 'reviews' || type === 'social') { const el = document.getElementById('land-reviews'); if (el) el.innerHTML = reviewCards(A.publicReviews()); } return; }
  const me = A.currentUser();
  if (!me) return app.signedOut();
  const wasAdmin = A.isAdmin(app.user);
  app.user = me;
  if (A.activeBan(me)) return suspended(A.activeBan(me));
  if (type === 'chat' && app.route === 'groups' && refreshChat()) return;
  const busy = document.activeElement && document.getElementById('view')?.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (wasAdmin !== A.isAdmin(me)) return shell();
  if (['members', 'friends', 'groups', 'admin', 'reviews'].includes(app.route) && !busy && !document.querySelector('.modal-back')) renderMain();
}
if (A.channel) A.channel.onmessage = (e) => onRemoteChange(e.data?.type);
window.addEventListener('storage', (e) => {
  if (!e.key) return;
  if (e.key === 'dubu:session') return boot();
  if (app.user && e.key === 'dubu:data:' + app.user.id && !document.querySelector('.modal-back')) { app.data = loadData(app.user.id); applyTheme(app.data.settings); shell(); return; }
  if (e.key === 'dubu:social') onRemoteChange('social');
  if (e.key === 'dubu:users') onRemoteChange('users');
});
// Re-check timed bans expiring / starting.
setInterval(() => { if (app.user) { const me = A.currentUser(); if (me && !!A.activeBan(me) !== !!document.querySelector('.suspended')) boot(); } }, 15000);

boot();
