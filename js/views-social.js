// Members, Friends, Groups & Chat, Reviews, Admin — LOCAL DEMO (this browser only).
import { app } from './state.js';
import * as A from './auth.js';
import { esc, modal, toast, resizeImage, confirmDialog, timeAgo } from './ui.js';

export const demoBanner = () => `<div class="banner info small">🧪 <b>Local demo mode:</b> accounts, friends, groups, and chat live only in this browser (open two tabs or create a second account to try it). A real multi-user deployment needs a free backend such as Supabase — see the README.</div>`;
const avatar = (p) => `<span class="avatar-c" style="--h:${[...p.username].reduce((a, c) => a + c.charCodeAt(0), 0) % 360}">${esc((p.displayName || p.username).charAt(0).toUpperCase())}</span>`;
const roleBadge = (p) => p.owner ? '<span class="badge owner">Owner</span>' : p.admin ? '<span class="badge admin">Admin</span>' : '';

export function profileModal(id) {
  const p = A.profileById(id); if (!p) return;
  const st = A.friendState(id); const blocked = A.blockedIds().includes(id);
  const { close } = modal({
    title: p.displayName,
    body: `<div class="profile"><div class="row gap">${avatar(p)}<div><h3>${esc(p.displayName)} ${roleBadge(p)}</h3><div class="muted">@${esc(p.username)} · joined ${new Date(p.createdAt).toLocaleDateString()}</div></div></div>
      ${p.bio ? `<p>${esc(p.bio)}</p>` : '<p class="muted small">No bio yet.</p>'}
      <p class="small muted">🔒 Email and private details are never shown on profiles.</p>
      <div class="row wrap gap">
        ${blocked ? '' : st === 'none' ? '<button class="btn primary" data-a="request">➕ Add friend</button>' : st === 'sent' ? '<button class="btn ghost" data-a="cancel">Cancel request</button>' : st === 'received' ? '<button class="btn primary" data-a="accept">Accept friend request</button><button class="btn ghost" data-a="decline">Decline</button>' : '<button class="btn ghost" data-a="remove">Unfriend</button>'}
        <button class="btn ghost" data-a="block">${blocked ? 'Unblock' : '🚫 Block'}</button>
        <button class="btn ghost danger-t" data-a="report">⚑ Report</button></div></div>`,
    onMount: (el, close) => {
      el.onclick = async (e) => {
        const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
        try {
          if (['request', 'cancel', 'accept', 'decline', 'remove'].includes(a)) { A.friendAction(id, a); toast(a === 'request' ? 'Friend request sent' : 'Updated'); }
          if (a === 'block') { if (!blocked && !(await confirmDialog(`Block @${p.username}? They won’t see you and you won’t see their messages.`, { okText: 'Block', danger: true }))) return; A.setBlock(id, !blocked); toast(blocked ? 'Unblocked' : 'Blocked'); }
          if (a === 'report') { close(); reportModal(p); return; }
          close(); app.renderMain();
        } catch (err) { toast(err.message, { type: 'error' }); }
      };
    },
  });
  return close;
}

function reportModal(p) {
  modal({ title: `Report @${p.username}`,
    body: `<form class="form" id="rf"><label>Reason<select name="reason" required><option value="">Choose a reason…</option><option>Harassment or bullying</option><option>Inappropriate content</option><option>Spam or scam</option><option>Impersonation</option><option>Cheating / academic dishonesty</option><option>Other</option></select></label>
      <label>Details <span class="muted">(optional)</span><textarea name="details" rows="3"></textarea></label>
      <label>Screenshot / photo <span class="muted">(optional)</span><input type="file" name="photo" accept="image/*"></label>
      <div class="row end"><button class="btn danger">Submit report</button></div></form>`,
    onMount: (el, close) => { el.querySelector('#rf').onsubmit = async (e) => {
      e.preventDefault(); const f = new FormData(e.target); const file = f.get('photo');
      try { const photo = file && file.size ? await resizeImage(file, 1000) : null; A.report(p.id, f.get('reason'), f.get('details'), photo); close(); toast('Report sent to the admins. Thank you.', { type: 'success' }); }
      catch (err) { toast(err.message, { type: 'error' }); }
    }; } });
}

let mq = '';
export function membersView(root) {
  const list = A.members().filter((m) => !mq || (m.username + ' ' + m.displayName).toLowerCase().includes(mq.toLowerCase()));
  root.innerHTML = `<div class="page-head"><div><h1>Members</h1><p class="muted">Public profiles — emails stay private.</p></div></div>${demoBanner()}
  <div class="toolbar"><input type="search" id="mq" placeholder="Search members…" value="${esc(mq)}"></div>
  <div class="member-grid">${list.map((m) => `<button class="card member" data-id="${m.id}">${avatar(m)}<div><strong>${esc(m.displayName)}</strong> ${roleBadge(m)}<div class="muted small">@${esc(m.username)}</div>${m.blocked ? '<span class="tag tag-overdue">Blocked</span>' : `<span class="small muted">${({ friends: '✓ Friends', sent: 'Request sent', received: 'Wants to be friends', none: '' })[A.friendState(m.id)]}</span>`}</div></button>`).join('') || '<div class="empty"><p>No other members yet. Sign out and create a second account (or use another browser profile) to try friends and chat.</p></div>'}</div>`;
  root.onclick = (e) => { const b = e.target.closest('.member'); if (b) profileModal(b.dataset.id); };
  root.oninput = (e) => { if (e.target.id === 'mq') { mq = e.target.value; const p = e.target.selectionStart; app.renderMain(); const i = root.querySelector('#mq'); i.focus(); i.setSelectionRange(p, p); } };
}

export function friendsView(root) {
  const fl = A.friendsList();
  const sec = (title, items, actions) => `<section class="card"><h3>${title} <span class="count">${items.length}</span></h3>${items.map((f) => `<div class="mini-row">${avatar(f)}<span class="grow"><strong data-open="${f.id}" class="link">${esc(f.displayName)}</strong> <span class="muted small">@${esc(f.username)}</span></span>${actions(f)}</div>`).join('') || '<p class="muted small">None.</p>'}</section>`;
  root.innerHTML = `<div class="page-head"><div><h1>Friends</h1></div><a class="btn ghost" href="#/members">Find members</a></div>${demoBanner()}
  <div class="friends-grid personal-zone">
    ${sec('Requests for you', fl.filter((f) => f.state === 'received'), (f) => `<button class="btn small primary" data-a="accept" data-id="${f.id}">Accept</button><button class="btn small ghost" data-a="decline" data-id="${f.id}">Decline</button>`)}
    ${sec('Friends', fl.filter((f) => f.state === 'friends'), (f) => `<button class="btn small ghost" data-a="remove" data-id="${f.id}">Unfriend</button>`)}
    ${sec('Sent requests', fl.filter((f) => f.state === 'sent'), (f) => `<button class="btn small ghost" data-a="cancel" data-id="${f.id}">Cancel</button>`)}
  </div>`;
  root.onclick = (e) => {
    const o = e.target.closest('[data-open]'); if (o) return profileModal(o.dataset.open);
    const b = e.target.closest('[data-a]'); if (!b) return;
    A.friendAction(b.dataset.id, b.dataset.a); app.renderMain();
  };
}

let activeGroup = null;
export function groupsView(root) {
  const groups = A.myGroups();
  if (activeGroup && !groups.some((g) => g.id === activeGroup)) activeGroup = null;
  if (!activeGroup && groups.length && innerWidth > 800) activeGroup = groups[0].id;
  const g = groups.find((x) => x.id === activeGroup);
  const users = Object.fromEntries([...A.members(), A.publicProfile(app.user)].map((u) => [u.id, u]));
  root.innerHTML = `<div class="page-head"><div><h1>Groups & Chat</h1><p class="muted">Project groups with real-time chat.</p></div><button class="btn primary" data-a="new">+ New group</button></div>${demoBanner()}
  <div class="chat-layout personal-zone ${g ? 'has-active' : ''}">
    <aside class="card group-list">${groups.map((x) => `<button class="group-item ${x.id === activeGroup ? 'on' : ''}" data-g="${x.id}"><strong>${esc(x.name)}</strong><span class="small muted">${x.members.length} member${x.members.length > 1 ? 's' : ''}</span></button>`).join('') || '<p class="muted small">No groups yet. Create one for a class project!</p>'}</aside>
    <section class="card chat-pane">${g ? `<div class="chat-head"><button class="icon-btn back-btn" data-a="back" aria-label="Back">‹</button><div class="grow"><strong>${esc(g.name)}</strong><div class="small muted">${g.members.map((m) => esc(users[m]?.displayName || 'member')).join(', ')}</div></div><button class="btn small ghost" data-a="addm">+ Add</button><button class="btn small ghost" data-a="leave">Leave</button></div>
      <div class="chat-log" id="glog">${chatHTML(g, users)}</div>
      <form class="chat-input" id="gform"><input id="gmsg" placeholder="Message ${esc(g.name)}…" autocomplete="off" maxlength="2000"><button class="btn primary">Send</button></form>` : '<div class="empty"><p>Select or create a group.</p></div>'}</section>
  </div>`;
  const log = root.querySelector('#glog'); if (log) log.scrollTop = log.scrollHeight;
  root.onclick = async (e) => {
    const gb = e.target.closest('[data-g]'); if (gb) { activeGroup = gb.dataset.g; app.renderMain(); return; }
    const b = e.target.closest('[data-a]'); if (!b) return;
    try {
      if (b.dataset.a === 'new') newGroupModal();
      if (b.dataset.a === 'back') { activeGroup = null; app.renderMain(); }
      if (b.dataset.a === 'leave' && await confirmDialog(`Leave "${g.name}"?`, { okText: 'Leave', danger: true })) { A.leaveGroup(g.id); activeGroup = null; app.renderMain(); }
      if (b.dataset.a === 'addm') addMemberModal(g);
      if (b.dataset.a === 'delmsg') { if (!app.data.settings.confirmDelete || await confirmDialog('Delete this message for everyone?', { okText: 'Delete', danger: true })) { A.deleteMessage(b.dataset.id); refreshChat(root); } }
    } catch (err) { toast(err.message, { type: 'error' }); }
  };
  root.onsubmit = (e) => { if (e.target.id !== 'gform') return; e.preventDefault(); const i = root.querySelector('#gmsg'); try { A.sendMessage(g.id, i.value); i.value = ''; refreshChat(root); } catch (err) { toast(err.message, { type: 'error' }); } };
}
function chatHTML(g, users) {
  const msgs = A.groupMessages(g.id);
  return msgs.map((m) => { const mine = m.from === app.user.id; const u = users[m.from];
    return `<div class="msg ${mine ? 'me' : 'them'}"><div class="bubble"><div class="small muted">${mine ? 'You' : esc(u?.displayName || 'Member')} · ${timeAgo(m.ts)}${mine ? ` <button class="link-btn" data-a="delmsg" data-id="${m.id}" aria-label="Delete message">Delete</button>` : ''}</div><div class="prewrap">${esc(m.text)}</div></div></div>`; }).join('') || '<p class="muted center">No messages yet — say hi 👋</p>';
}
/** Called on BroadcastChannel/storage events so chat updates live without losing your draft. */
export function refreshChat(root = document.getElementById('view')) {
  const log = root?.querySelector('#glog'); if (!log || !activeGroup) return false;
  const g = A.myGroups().find((x) => x.id === activeGroup); if (!g) return false;
  const users = Object.fromEntries([...A.members(), A.publicProfile(app.user)].map((u) => [u.id, u]));
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  log.innerHTML = chatHTML(g, users); if (atBottom) log.scrollTop = log.scrollHeight;
  return true;
}
function newGroupModal() {
  const friends = A.friendsList().filter((f) => f.state === 'friends');
  modal({ title: 'New project group',
    body: `<form class="form" id="ng"><label>Group name<input name="name" required maxlength="60" placeholder="e.g. Bio lab partners"></label>
      <fieldset><legend>Add friends</legend>${friends.map((f) => `<label class="check-row"><input type="checkbox" name="m" value="${f.id}"><span>${esc(f.displayName)} <span class="muted">@${esc(f.username)}</span></span></label>`).join('') || '<p class="muted small">Add friends first (Members tab) — or create the group now and add people later.</p>'}</fieldset>
      <div class="row end"><button class="btn primary">Create</button></div></form>`,
    onMount: (el, close) => { el.querySelector('#ng').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); try { const g = A.createGroup(f.get('name'), f.getAll('m')); activeGroup = g.id; close(); app.renderMain(); } catch (err) { toast(err.message, { type: 'error' }); } }; } });
}
function addMemberModal(g) {
  const cands = A.friendsList().filter((f) => f.state === 'friends' && !g.members.includes(f.id));
  modal({ title: 'Add to group', body: cands.map((f) => `<div class="mini-row"><span class="grow">${esc(f.displayName)}</span><button class="btn small" data-id="${f.id}">Add</button></div>`).join('') || '<p class="muted">All your friends are already here.</p>',
    onMount: (el, close) => { el.onclick = (e) => { const b = e.target.closest('[data-id]'); if (!b) return; A.addGroupMember(g.id, b.dataset.id); close(); app.renderMain(); }; } });
}

export function starsHTML(n) { return `<span class="stars" aria-label="${n} stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>`; }
export function reviewsView(root) {
  const mine = A.myReview();
  root.innerHTML = `<div class="page-head"><div><h1>Rate Dubu Relent</h1><p class="muted">4★ and 5★ reviews appear live on the landing page.</p></div></div>
  <section class="card narrow"><form id="rv" class="form"><label>Your rating<div class="star-pick">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" id="s${n}" name="stars" value="${n}" ${mine?.stars === n ? 'checked' : ''} required><label for="s${n}" title="${n} stars">★</label>`).join('')}</div></label>
    <label>Review<textarea name="text" rows="4" maxlength="500" placeholder="What do you like? What should we improve?">${esc(mine?.text || '')}</textarea></label>
    <div class="row end"><button class="btn primary">${mine ? 'Update review' : 'Submit review'}</button></div></form></section>
  <h2 class="sec-title">Public reviews</h2><div class="review-grid">${A.publicReviews().map((r) => `<div class="card review">${starsHTML(r.stars)}<p>${esc(r.text)}</p><div class="small muted">— ${esc(r.name)}</div></div>`).join('') || '<p class="muted">No 4–5★ reviews yet.</p>'}</div>`;
  root.onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); try { A.submitReview(f.get('stars'), f.get('text')); toast(+f.get('stars') >= 4 ? 'Thanks! Your review is live on the landing page.' : 'Thanks for the feedback!', { type: 'success' }); app.renderMain(); } catch (err) { toast(err.message, { type: 'error' }); } };
}

let adminTab = 'users';
export function adminView(root) {
  if (!A.isAdmin(app.user)) { root.innerHTML = '<div class="empty"><p>Admins only.</p></div>'; return; }
  const owner = A.isOwner(app.user);
  const users = A.adminUsers(); const reports = A.allReports();
  const open = reports.filter((r) => r.status === 'open').length;
  root.innerHTML = `<div class="page-head"><div><h1>🛡 Admin</h1><p class="muted">${owner ? 'You are an <b>Owner</b> (from config.js ownerEmails' + ((window.DUBU_CONFIG?.ownerEmails || []).length ? '' : ' — demo: first account') + ').' : 'You are an Admin.'}</p></div></div>${demoBanner()}
  <div class="seg"><button class="${adminTab === 'users' ? 'on' : ''}" data-tab="users">Users (${users.length})</button><button class="${adminTab === 'reports' ? 'on' : ''}" data-tab="reports">Reports ${open ? `<span class="count bad">${open}</span>` : ''}</button></div>
  ${adminTab === 'users' ? `<div class="table-wrap card"><table class="atable"><thead><tr><th>User</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>${users.map((u) => `<tr>
    <td><strong>${esc(u.displayName)}</strong><div class="small muted">@${esc(u.username)}</div></td><td class="small">${esc(u.email)}</td>
    <td>${u.owner ? '<span class="badge owner">Owner</span>' : u.admin ? '<span class="badge admin">Admin</span>' : 'Member'}</td>
    <td>${u.ban ? `<span class="tag tag-overdue">Banned ${u.ban.permanent ? 'permanently' : 'until ' + new Date(u.ban.until).toLocaleString()}</span><div class="small muted">${esc(u.ban.reason)}</div>` : '<span class="tag tag-later">Active</span>'}</td>
    <td class="row wrap gap">${u.owner || u.id === app.user.id ? '<span class="muted small">—</span>' : `${owner ? `<button class="btn small ghost" data-a="${u.admin ? 'revoke' : 'grant'}" data-id="${u.id}">${u.admin ? 'Revoke admin' : 'Make admin'}</button>` : ''}${u.ban ? `<button class="btn small" data-a="unban" data-id="${u.id}">Unban</button>` : `<button class="btn small danger" data-a="ban" data-id="${u.id}">Ban</button>`}`}</td></tr>`).join('')}</tbody></table></div>`
  : `<div class="cards">${reports.map((r) => `<article class="card"><div class="row between"><strong>${esc(r.reason)}</strong><span class="tag ${r.status === 'open' ? 'tag-soon' : 'tag-later'}">${r.status}</span></div>
    <div class="small muted">@${esc(r.byName)} reported @${esc(r.targetName)} · ${new Date(r.ts).toLocaleString()}</div>${r.details ? `<p class="prewrap">${esc(r.details)}</p>` : ''}${r.photo ? `<img class="report-photo" src="${r.photo}" alt="Report attachment">` : ''}
    <div class="row gap end">${r.status === 'open' ? `<button class="btn small" data-a="resolve" data-id="${r.id}">Mark resolved</button><button class="btn small ghost" data-a="dismiss" data-id="${r.id}">Dismiss</button>` : `<button class="btn small ghost" data-a="reopen" data-id="${r.id}">Reopen</button>`}<button class="btn small danger" data-a="ban" data-id="${r.target}">Ban user</button></div></article>`).join('') || '<div class="empty"><p>No reports. 🎉</p></div>'}</div>`}`;
  root.onclick = (e) => {
    const t = e.target.closest('[data-tab]'); if (t) { adminTab = t.dataset.tab; app.renderMain(); return; }
    const b = e.target.closest('[data-a]'); if (!b) return;
    try {
      const id = b.dataset.id;
      if (b.dataset.a === 'grant' || b.dataset.a === 'revoke') { A.setAdmin(id, b.dataset.a === 'grant'); toast('Role updated'); }
      if (b.dataset.a === 'unban') { A.unbanUser(id); toast('User unbanned'); }
      if (b.dataset.a === 'ban') return banModal(id);
      if (['resolve', 'dismiss', 'reopen'].includes(b.dataset.a)) A.setReportStatus(id, b.dataset.a === 'reopen' ? 'open' : b.dataset.a === 'resolve' ? 'resolved' : 'dismissed');
      app.renderMain();
    } catch (err) { toast(err.message, { type: 'error' }); }
  };
}
function banModal(userId) {
  const u = A.adminUsers().find((x) => x.id === userId);
  modal({ title: `Ban @${u?.username}`,
    body: `<form class="form" id="bn"><label>Duration<select name="dur"><option value="1">1 hour</option><option value="24">1 day</option><option value="168" selected>7 days</option><option value="720">30 days</option><option value="perm">Permanent</option></select></label>
      <label>Reason (shown to the user)<textarea name="reason" rows="3" required></textarea></label><div class="row end"><button class="btn danger">Ban user</button></div></form>`,
    onMount: (el, close) => { el.querySelector('#bn').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target);
      try { A.banUser(userId, { permanent: f.get('dur') === 'perm', hours: +f.get('dur'), reason: f.get('reason') }); close(); toast('User banned'); app.renderMain(); } catch (err) { toast(err.message, { type: 'error' }); } }; } });
}
