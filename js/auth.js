// LOCAL DEMO auth + social "database". Everything lives in this browser's localStorage.
// A real multi-user deployment needs a backend (e.g. Supabase free tier with Postgres RLS).
import { validateUsername, validateDisplayName, containsProfanity } from './filter.js';

const CFG = () => window.DUBU_CONFIG || {};
const K = { users: 'dubu:users', session: 'dubu:session', social: 'dubu:social' };
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

export const channel = 'BroadcastChannel' in window ? new BroadcastChannel('dubu-relent') : null;
export function broadcast(type, extra = {}) { channel && channel.postMessage({ type, ...extra }); }

async function hash(password, saltHex) {
  const enc = new TextEncoder();
  const salt = saltHex ? Uint8Array.from(saltHex.match(/../g).map((h) => parseInt(h, 16))) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  return { hash: hex(bits), salt: hex(salt) };
}

const allUsers = () => read(K.users, []);
const saveUsers = (u) => { write(K.users, u); broadcast('users'); };

export function isOwner(u) {
  if (!u) return false;
  const owners = (CFG().ownerEmails || []).map((e) => e.toLowerCase().trim());
  if (owners.length) return owners.includes(u.emailLower);
  return !!(CFG().demoFirstUserIsOwner && u.demoOwner);
}
export const isAdmin = (u) => !!u && (isOwner(u) || (u.roles || []).includes('admin'));
export function activeBan(u) {
  if (!u || !u.ban || isOwner(u)) return null;
  if (u.ban.permanent || (u.ban.until && u.ban.until > Date.now())) return u.ban;
  return null;
}

export function currentUser() {
  const s = read(K.session, null);
  if (!s) return null;
  return allUsers().find((u) => u.id === s.userId) || null;
}
function requireUser() {
  const u = currentUser();
  if (!u) throw new Error('Not signed in'); // RLS: signed-out users can't read/modify anything
  return u;
}
function requireAdmin() { const u = requireUser(); if (!isAdmin(u)) throw new Error('Admins only'); return u; }

export function publicProfile(u) {
  // Never expose email, password hash, reset codes, or bans to other members.
  return { id: u.id, username: u.username, displayName: u.displayName, bio: u.bio || '', createdAt: u.createdAt, admin: isAdmin(u), owner: isOwner(u) };
}

export function checkUsername(name, exceptId) {
  return validateUsername(name, { taken: allUsers().filter((u) => u.id !== exceptId).map((u) => u.username), reserved: CFG().reservedNames || [] });
}

export async function signUp({ email, username, displayName, password }) {
  email = (email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email.');
  if ((password || '').length < 8) throw new Error('Password must be at least 8 characters.');
  const users = allUsers();
  if (users.some((u) => u.emailLower === email.toLowerCase())) throw new Error('An account with that email already exists.');
  const uc = checkUsername(username); if (!uc.ok) throw new Error(uc.reason);
  const dn = displayName?.trim() || username;
  const dc = validateDisplayName(dn, { reserved: CFG().reservedNames || [] }); if (!dc.ok) throw new Error(dc.reason);
  const h = await hash(password);
  const u = { id: uid(), email, emailLower: email.toLowerCase(), username: username.trim(), usernameLower: username.trim().toLowerCase(), displayName: dn, passHash: h.hash, salt: h.salt, roles: [], createdAt: Date.now(), demoOwner: users.length === 0, bio: '' };
  users.push(u); saveUsers(users);
  write(K.session, { userId: u.id, ts: Date.now() });
  return u;
}

export async function signIn(identifier, password) {
  const id = (identifier || '').trim().toLowerCase();
  const u = allUsers().find((x) => x.emailLower === id || x.usernameLower === id);
  if (!u) throw new Error('No account found with that email or username.');
  const h = await hash(password, u.salt);
  if (h.hash !== u.passHash) throw new Error('Incorrect password.');
  write(K.session, { userId: u.id, ts: Date.now() });
  return u;
}
export function signOut() { localStorage.removeItem(K.session); }

// Password reset (demo): a 6-digit code is generated; production would email it.
export function requestReset(email) {
  const users = allUsers();
  const u = users.find((x) => x.emailLower === (email || '').trim().toLowerCase());
  if (!u) return null; // don't reveal whether the account exists
  u.reset = { code: String(Math.floor(100000 + Math.random() * 900000)), exp: Date.now() + 15 * 60000 };
  saveUsers(users);
  return u.reset.code;
}
export async function completeReset(email, code, newPassword) {
  const users = allUsers();
  const u = users.find((x) => x.emailLower === (email || '').trim().toLowerCase());
  if (!u || !u.reset || u.reset.code !== String(code).trim() || u.reset.exp < Date.now()) throw new Error('Invalid or expired reset code.');
  if ((newPassword || '').length < 8) throw new Error('Password must be at least 8 characters.');
  const h = await hash(newPassword); u.passHash = h.hash; u.salt = h.salt; delete u.reset;
  saveUsers(users);
}

export function updateProfile(patch) {
  const me = requireUser();
  const users = allUsers(); const u = users.find((x) => x.id === me.id);
  if (patch.displayName !== undefined) {
    const dc = validateDisplayName(patch.displayName, { reserved: CFG().reservedNames || [] }); if (!dc.ok) throw new Error(dc.reason);
    u.displayName = patch.displayName.trim();
  }
  if (patch.username !== undefined && patch.username !== u.username) {
    const uc = checkUsername(patch.username, u.id); if (!uc.ok) throw new Error(uc.reason);
    u.username = patch.username.trim(); u.usernameLower = u.username.toLowerCase();
  }
  if (patch.bio !== undefined) {
    if (containsProfanity(patch.bio)) throw new Error('Bio contains inappropriate language.');
    u.bio = patch.bio.slice(0, 200);
  }
  saveUsers(users); return u;
}
export async function changePassword(oldPw, newPw) {
  const me = requireUser();
  if ((await hash(oldPw, me.salt)).hash !== me.passHash) throw new Error('Current password is incorrect.');
  if ((newPw || '').length < 8) throw new Error('Password must be at least 8 characters.');
  const users = allUsers(); const u = users.find((x) => x.id === me.id);
  const h = await hash(newPw); u.passHash = h.hash; u.salt = h.salt; saveUsers(users);
}

// ---------- Social (shared local DB) ----------
const emptySocial = () => ({ friends: [], blocks: [], reports: [], groups: [], messages: [], reviews: [] });
const social = () => ({ ...emptySocial(), ...read(K.social, {}) });
const saveSocial = (s, what = 'social') => { write(K.social, s); broadcast(what); };

export function members() {
  const me = requireUser(); const s = social();
  const blocked = new Set(s.blocks.filter((b) => b.by === me.id).map((b) => b.target));
  const blockedMe = new Set(s.blocks.filter((b) => b.target === me.id).map((b) => b.by));
  return allUsers().filter((u) => u.id !== me.id && !blockedMe.has(u.id)).map((u) => ({ ...publicProfile(u), blocked: blocked.has(u.id) }));
}
export function profileById(id) { requireUser(); const u = allUsers().find((x) => x.id === id); return u ? publicProfile(u) : null; }

export function friendState(otherId) {
  const me = requireUser(); const s = social();
  const f = s.friends.find((x) => (x.a === me.id && x.b === otherId) || (x.b === me.id && x.a === otherId));
  if (!f) return 'none';
  if (f.status === 'accepted') return 'friends';
  return f.a === me.id ? 'sent' : 'received';
}
export function friendAction(otherId, action) {
  const me = requireUser(); const s = social();
  const idx = s.friends.findIndex((x) => (x.a === me.id && x.b === otherId) || (x.b === me.id && x.a === otherId));
  if (action === 'request' && idx < 0) {
    if (s.blocks.some((b) => (b.by === otherId && b.target === me.id) || (b.by === me.id && b.target === otherId))) throw new Error('Can’t friend a blocked user.');
    s.friends.push({ a: me.id, b: otherId, status: 'pending', ts: Date.now() });
  } else if (action === 'accept' && idx >= 0 && s.friends[idx].b === me.id) s.friends[idx].status = 'accepted';
  else if ((action === 'remove' || action === 'decline' || action === 'cancel') && idx >= 0) s.friends.splice(idx, 1);
  saveSocial(s);
}
export function friendsList() {
  const me = requireUser(); const s = social(); const users = allUsers();
  return s.friends.filter((f) => f.a === me.id || f.b === me.id).map((f) => {
    const other = users.find((u) => u.id === (f.a === me.id ? f.b : f.a));
    return other ? { ...publicProfile(other), state: f.status === 'accepted' ? 'friends' : f.a === me.id ? 'sent' : 'received' } : null;
  }).filter(Boolean);
}
export function setBlock(otherId, on) {
  const me = requireUser(); const s = social();
  s.blocks = s.blocks.filter((b) => !(b.by === me.id && b.target === otherId));
  if (on) { s.blocks.push({ by: me.id, target: otherId, ts: Date.now() }); s.friends = s.friends.filter((f) => !((f.a === me.id && f.b === otherId) || (f.b === me.id && f.a === otherId))); }
  saveSocial(s);
}
export const blockedIds = () => { const me = requireUser(); return social().blocks.filter((b) => b.by === me.id).map((b) => b.target); };

export function report(targetId, reason, details, photo) {
  const me = requireUser(); const s = social();
  if (!reason) throw new Error('Pick a reason.');
  s.reports.push({ id: uid(), by: me.id, target: targetId, reason, details: (details || '').slice(0, 1000), photo: photo || null, status: 'open', ts: Date.now() });
  saveSocial(s);
}

// Groups & chat (cross-tab realtime via BroadcastChannel + storage events)
export function myGroups() { const me = requireUser(); return social().groups.filter((g) => g.members.includes(me.id)); }
export function createGroup(name, memberIds) {
  const me = requireUser(); const s = social();
  const n = (name || '').trim(); if (!n) throw new Error('Name your group.');
  if (containsProfanity(n)) throw new Error('Group name contains inappropriate language.');
  const g = { id: uid(), name: n.slice(0, 60), owner: me.id, members: [...new Set([me.id, ...memberIds])], ts: Date.now() };
  s.groups.push(g); saveSocial(s, 'chat'); return g;
}
export function addGroupMember(groupId, userId) {
  const me = requireUser(); const s = social(); const g = s.groups.find((x) => x.id === groupId);
  if (!g || !g.members.includes(me.id)) throw new Error('Not a member.');
  if (!g.members.includes(userId)) g.members.push(userId); saveSocial(s, 'chat');
}
export function leaveGroup(groupId) {
  const me = requireUser(); const s = social(); const g = s.groups.find((x) => x.id === groupId);
  if (!g) return; g.members = g.members.filter((m) => m !== me.id);
  if (!g.members.length) { s.groups = s.groups.filter((x) => x.id !== groupId); s.messages = s.messages.filter((m) => m.groupId !== groupId); }
  saveSocial(s, 'chat');
}
export function groupMessages(groupId) {
  const me = requireUser(); const s = social(); const g = s.groups.find((x) => x.id === groupId);
  if (!g || !g.members.includes(me.id)) return []; // RLS: members only
  const blocked = new Set(s.blocks.filter((b) => b.by === me.id).map((b) => b.target));
  return s.messages.filter((m) => m.groupId === groupId && !blocked.has(m.from));
}
export function sendMessage(groupId, text) {
  const me = requireUser(); const s = social(); const g = s.groups.find((x) => x.id === groupId);
  if (!g || !g.members.includes(me.id)) throw new Error('Not a member.');
  const t = (text || '').trim(); if (!t) return;
  s.messages.push({ id: uid(), groupId, from: me.id, text: t.slice(0, 2000), ts: Date.now() });
  saveSocial(s, 'chat');
}
export function deleteMessage(id) {
  const me = requireUser(); const s = social(); const m = s.messages.find((x) => x.id === id);
  if (!m || m.from !== me.id) throw new Error('You can only delete your own messages.');
  s.messages = s.messages.filter((x) => x.id !== id); saveSocial(s, 'chat');
}

// Reviews: anyone can read 4–5★ (landing page); only signed-in users can write.
export function publicReviews() {
  const users = allUsers();
  return social().reviews.filter((r) => r.stars >= 4).sort((a, b) => b.ts - a.ts).map((r) => {
    const u = users.find((x) => x.id === r.userId);
    return { stars: r.stars, text: r.text, ts: r.ts, name: u ? u.displayName : 'Former member' };
  });
}
export function myReview() { const me = requireUser(); return social().reviews.find((r) => r.userId === me.id) || null; }
export function submitReview(stars, text) {
  const me = requireUser(); const s = social();
  stars = Math.max(1, Math.min(5, +stars || 0));
  if (containsProfanity(text || '')) throw new Error('Please keep reviews clean.');
  s.reviews = s.reviews.filter((r) => r.userId !== me.id);
  s.reviews.push({ id: uid(), userId: me.id, stars, text: (text || '').slice(0, 500), ts: Date.now() });
  saveSocial(s, 'reviews');
}

// ---------- Admin ----------
export function adminUsers() { requireAdmin(); return allUsers().map((u) => ({ ...publicProfile(u), email: u.email, ban: activeBan(u), roles: u.roles || [] })); }
export function setAdmin(userId, on) {
  const me = requireUser(); if (!isOwner(me)) throw new Error('Only Owners can grant or revoke admin.');
  const users = allUsers(); const u = users.find((x) => x.id === userId); if (!u) return;
  u.roles = (u.roles || []).filter((r) => r !== 'admin'); if (on) u.roles.push('admin');
  saveUsers(users);
}
export function banUser(userId, { hours, permanent, reason }) {
  const me = requireAdmin(); const users = allUsers(); const u = users.find((x) => x.id === userId);
  if (!u) return; if (isOwner(u)) throw new Error('Owners can’t be banned.');
  if (u.id === me.id) throw new Error('You can’t ban yourself.');
  if (isAdmin(u) && !isOwner(me)) throw new Error('Only Owners can ban admins.');
  if (!reason?.trim()) throw new Error('A ban reason is required.');
  u.ban = { permanent: !!permanent, until: permanent ? null : Date.now() + hours * 3600000, reason: reason.trim(), by: me.username, ts: Date.now() };
  saveUsers(users);
}
export function unbanUser(userId) { requireAdmin(); const users = allUsers(); const u = users.find((x) => x.id === userId); if (u) { delete u.ban; saveUsers(users); } }
export function allReports() {
  requireAdmin(); const users = allUsers(); const name = (id) => users.find((u) => u.id === id)?.username || '(deleted)';
  return social().reports.map((r) => ({ ...r, byName: name(r.by), targetName: name(r.target) })).sort((a, b) => b.ts - a.ts);
}
export function setReportStatus(id, status) { requireAdmin(); const s = social(); const r = s.reports.find((x) => x.id === id); if (r) { r.status = status; saveSocial(s); } }
export function deleteAccount() {
  const me = requireUser();
  saveUsers(allUsers().filter((u) => u.id !== me.id));
  const s = social();
  s.friends = s.friends.filter((f) => f.a !== me.id && f.b !== me.id);
  s.messages = s.messages.filter((m) => m.from !== me.id);
  s.reviews = s.reviews.filter((r) => r.userId !== me.id);
  s.groups.forEach((g) => { g.members = g.members.filter((m) => m !== me.id); });
  saveSocial(s);
  localStorage.removeItem('dubu:data:' + me.id);
  signOut();
}
