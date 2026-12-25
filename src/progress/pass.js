// GALACTICUS V26 — the season pass. Races pay Season Points (SP) instead of Credits; points move the player along the
// current pass, whose tiers hold boxes (Credits or Style Tokens, the amount drawn when the box is created) and, as the
// last reward, a spacecraft. Everything a pass is lives in the PASSES table, so a later version adds a pass by adding
// an entry and pointing CURRENT_PASS at it (nothing changes by itself: the pass only changes with a new version).
// When a version with a newer pass loads a career, the old pass is closed: what was claimed stays (Credits, Style
// Tokens, the ship), what was earned but not claimed is gone, and the new pass starts at zero points.
//
// Box contents are drawn from the career's own creation time, the pass and the tier, never from Math.random: the game
// and the account server (which runs this same code on its copy of an account's career) always open the same box to
// the same contents, and nothing can be re-rolled.

export const SEASON_POINTS = { id: 'SP', name: 'Season Points', short: 'SP' };
export const PASS_ID = /^S[1-9][0-9]{0,2}$/;
export const seasonNo = id => (typeof id === 'string' && PASS_ID.test(id) ? +id.slice(1) : 0);

// box kinds: a box holds Credits or (with chance st) Style Tokens; the amount lies between lo and hi, low amounts
// more likely than high ones (lo + (hi - lo) * u², Credits in steps of 10)
export const BOXES = {
  small: { id: 'small', name: 'Supply box', st: 0.3, CR: [350, 1050], ST: [1, 3] },
  medium: { id: 'medium', name: 'Cargo box', st: 0.3, CR: [800, 2000], ST: [2, 5] },
  large: { id: 'large', name: 'Vault box', st: 0.3, CR: [1600, 4000], ST: [4, 9] },
};

// Season 1: 25 tiers 1,000 SP apart. Tiers 1-24 each hold a box (a Supply box on odd tiers, a Cargo box on every second
// tier, a Vault box on every fourth); tier 25 is the SOLSTICE. After tier 25 every further 1,000 SP is a bonus Cargo box.
const s1Tiers = Array.from({ length: 24 }, (_, k) => ({ tier: k + 1, box: (k + 1) % 4 === 0 ? 'large' : (k + 1) % 2 === 0 ? 'medium' : 'small' }));
s1Tiers.push({ tier: 25, ship: 'solstice' });
export const PASSES = [
  { id: 'S1', season: 1, name: 'Season 1', league: 'Galactic Rush', per: 1000, tiers: s1Tiers, bonus: { per: 1000, box: 'medium' } },
];
// the pass this version runs (a newer version changes this, and adds its pass above)
export const CURRENT_PASS = 'S1';
export const passDef = id => PASSES.find(p => p.id === id) || null;
export const currentPass = () => passDef(CURRENT_PASS);
export const LIMITS_PASS = { log: 60, points: 99999999, bonus: 99999 };

export const freshPass = (id = CURRENT_PASS, now = Date.now()) => ({ id, points: 0, claimed: [], bonus: 0, started: now });
export const finalTier = def => def.tiers.length;
export const pointsFor = (def, tier) => tier * def.per;
// tiers reached with these points (0 = none yet), at most the last tier
export const tierAt = (def, points) => Math.max(0, Math.min(def.tiers.length, Math.floor(points / def.per)));
// bonus boxes earned after the last tier, and the points the next one needs
export function bonusEarned(def, points) { const over = points - pointsFor(def, finalTier(def)); return def.bonus && over >= 0 ? Math.min(LIMITS_PASS.bonus, Math.floor(over / def.bonus.per)) : 0; }

// a small hash and generator (FNV-1a, mulberry32): the same inputs always give the same box
function hash32(text) { let h = 2166136261 >>> 0; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// what a box holds: slot is the tier number, or 'b<k>' for the k-th bonus box; seed is the career's creation time
export function boxContent(seed, passId, slot, kind) {
  const b = BOXES[kind]; if (!b) return null;
  const r = rng(hash32(`${Math.round(+seed || 0)}|${passId}|${slot}|${kind}`)); r(); // the first draw is dropped (it varies least with the seed)
  const st = r() < b.st, u = r(), [lo, hi] = st ? b.ST : b.CR, raw = lo + (hi - lo) * u * u;
  return st ? { cur: 'ST', amt: Math.max(lo, Math.min(hi, Math.round(raw))) } : { cur: 'CR', amt: Math.max(lo, Math.min(hi, Math.round(raw / 10) * 10)) };
}
// the average a box pays (for the README and tests): Credits and Style Tokens per box of this kind
export function boxAverage(kind) { const b = BOXES[kind], m = ([lo, hi]) => lo + (hi - lo) / 3; return { CR: (1 - b.st) * m(b.CR), ST: b.st * m(b.ST) }; }

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const int = (v, lo, hi, d = lo) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };
// a stored pass record, checked: claimed tiers must exist and be reached; a pass this version does not know (a newer
// version's) is kept as it is, checked only for its shape
export function sanitizePass(raw, issues = [], now = Date.now()) {
  if (!isObj(raw) || !PASS_ID.test(raw.id)) { if (raw !== undefined) issues.push('pass: not a pass record, started fresh'); return null; }
  const def = passDef(raw.id), out = { id: raw.id, points: int(raw.points, 0, LIMITS_PASS.points, 0), claimed: [], bonus: int(raw.bonus, 0, LIMITS_PASS.bonus, 0), started: int(raw.started, 0, 9e15, now) };
  const reached = def ? tierAt(def, out.points) : 999;
  for (const t of Array.isArray(raw.claimed) ? raw.claimed : []) {
    if (!Number.isInteger(t) || t < 1 || t > (def ? def.tiers.length : 999) || out.claimed.includes(t)) { issues.push(`pass ${raw.id}: bad claimed tier ${String(t).slice(0, 8)}, dropped`); continue; }
    if (t > reached) { issues.push(`pass ${raw.id}: tier ${t} claimed but not reached, dropped`); continue; }
    out.claimed.push(t);
  }
  out.claimed.sort((a, b) => a - b);
  if (def && out.bonus > bonusEarned(def, out.points)) { issues.push(`pass ${raw.id}: more bonus boxes opened than earned, clamped`); out.bonus = bonusEarned(def, out.points); }
  return out;
}
export function sanitizePassLog(raw, issues = []) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const e of raw) { const p = sanitizePass(e, issues); if (!p || out.some(x => x.id === p.id)) continue; out.push({ ...p, ended: int(e.ended, 0, 9e15, 0) }); }
  return out.sort((a, b) => seasonNo(a.id) - seasonNo(b.id)).slice(-LIMITS_PASS.log);
}
// closes an older pass when this version runs a newer one: { pass, log, closed } (closed: the record that was closed)
// (current: the pass this version runs; a parameter only so tests can play a later version)
export function rollPass(pass, log, now = Date.now(), current = CURRENT_PASS) {
  if (!pass) return { pass: freshPass(current, now), log, closed: null };
  if (seasonNo(pass.id) >= seasonNo(current)) return { pass, log, closed: null }; // the current pass, or a newer version's: unchanged
  const closed = { ...pass, ended: now };
  return { pass: freshPass(current, now), log: [...log.filter(e => e.id !== pass.id), closed].slice(-LIMITS_PASS.log), closed };
}
// the reward a tier holds
export const tierReward = (def, tier) => (def && Number.isInteger(tier) && tier >= 1 && tier <= def.tiers.length ? def.tiers[tier - 1] : null);
// which pass gave a reward ship, and whether a career's pass records show it claimed
export const shipPass = shipId => PASSES.find(p => p.tiers.some(t => t.ship === shipId)) || null;
export function shipClaimed(shipId, pass, log) {
  return [pass, ...(log || [])].some(r => { const def = r && passDef(r.id); return def && def.tiers.some(t => t.ship === shipId && r.claimed.includes(t.tier)); });
}
