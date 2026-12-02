// Strict username / display-name filter: profanity (incl. leetspeak & spacing tricks)
// and impersonation of staff/owner/system accounts.
const LEET = { '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '+': 't', '8': 'b', '9': 'g', '6': 'g', '2': 'z', '€': 'e', '¡': 'i' };

// Matched as substrings after normalization (long/unambiguous terms).
const PROFANE_SUB = ['fuck', 'fuk', 'fck', 'phuck', 'shit', 'shyt', 'bitch', 'biatch', 'cunt', 'pussy', 'whore', 'slut', 'bastard', 'asshole', 'arsehole', 'nigger', 'nigga', 'faggot', 'fagot', 'retard', 'rapist', 'porn', 'penis', 'vagina', 'boob', 'tits', 'titties', 'dildo', 'jizz', 'cum shot', 'cumshot', 'blowjob', 'handjob', 'motherf', 'wank', 'twat', 'douche', 'chink', 'wetback', 'tranny', 'hitler', 'nazi', 'kkk', 'pedophile', 'molest', 'horny', 'sexy', 'nude', 'naked', 'orgasm', 'testicle', 'scrotum', 'killyourself', 'ashole'];
// Matched only as whole tokens (short words that appear inside innocent words, e.g. "class", "scrap").
const PROFANE_TOKEN = ['ass', 'arse', 'fag', 'cum', 'tit', 'hoe', 'hoes', 'crap', 'damn', 'piss', 'sex', 'sexx', 'xxx', 'milf', 'thot', 'coon', 'gook', 'dyke', 'homo', 'wtf', 'stfu', 'gtfo', 'lmfao', 'dick', 'dicks', 'cock', 'cocks', 'anal', 'rape', 'raped', 'prick', 'spic', 'kike', 'pedo', 'kys', 'niga'];
// Impersonation of the app, staff, or system roles.
const IMPERSONATION = ['admin', 'administrator', 'adm1n', 'owner', 'moderator', 'mod', 'mods', 'staff', 'support', 'official', 'system', 'sysop', 'root', 'superuser', 'dubu', 'duburelent', 'relent', 'helpdesk', 'security', 'verified', 'teacher', 'principal', 'google', 'classroom', 'everyone', 'here', 'null', 'undefined', 'deleted', 'anonymous'];

export function normalize(s) {
  return (s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .split('').map((c) => LEET[c] ?? c).join('');
}
const squash = (s) => s.replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
const tokens = (s) => s.split(/[^a-z]+/).filter(Boolean);

export function containsProfanity(text) {
  const n = normalize(text);
  const flat = n.replace(/[^a-z]/g, '');
  const sq = squash(n);
  for (const w of PROFANE_SUB) {
    const ww = w.replace(/\s/g, '');
    if (flat.includes(ww) || (squash(ww) === ww && sq.includes(ww))) return true;
  }
  const toks = tokens(n);
  for (const t of toks) {
    const ts = t.replace(/(.)\1+/g, '$1');
    if (PROFANE_TOKEN.includes(t) || PROFANE_TOKEN.includes(ts)) return true;
  }
  return false;
}

export function impersonates(text, extra = []) {
  const n = normalize(text);
  const flat = n.replace(/[^a-z]/g, '');
  const toks = tokens(n);
  for (const w of [...IMPERSONATION, ...extra.map((e) => normalize(e).replace(/[^a-z]/g, ''))]) {
    if (!w) continue;
    if (w.length <= 4) { if (toks.includes(w) || flat === w) return true; }
    else if (flat.includes(w)) return true;
  }
  return false;
}

/** Validate a username. Returns {ok:true} or {ok:false, reason}. */
export function validateUsername(name, { taken = [], reserved = [] } = {}) {
  const u = (name || '').trim();
  if (u.length < 3 || u.length > 20) return { ok: false, reason: 'Username must be 3–20 characters.' };
  if (!/^[A-Za-z0-9_.]+$/.test(u)) return { ok: false, reason: 'Use only letters, numbers, underscores, and dots.' };
  if (/^[._]|[._]$/.test(u) || /[._]{2,}/.test(u)) return { ok: false, reason: 'Dots/underscores can’t start, end, or repeat.' };
  if (containsProfanity(u)) return { ok: false, reason: 'That username isn’t allowed (inappropriate language).' };
  if (impersonates(u, reserved)) return { ok: false, reason: 'That username looks like staff/official impersonation.' };
  const lower = u.toLowerCase();
  if (taken.some((t) => (t || '').toLowerCase() === lower)) return { ok: false, reason: 'That username is already taken.' };
  return { ok: true };
}

export function validateDisplayName(name, { reserved = [] } = {}) {
  const d = (name || '').trim();
  if (d.length < 1 || d.length > 32) return { ok: false, reason: 'Display name must be 1–32 characters.' };
  if (/[<>]/.test(d)) return { ok: false, reason: 'Display name can’t contain < or >.' };
  if (containsProfanity(d)) return { ok: false, reason: 'That display name isn’t allowed (inappropriate language).' };
  if (impersonates(d, reserved)) return { ok: false, reason: 'That display name looks like staff/official impersonation.' };
  return { ok: true };
}
