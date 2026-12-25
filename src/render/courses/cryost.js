// GALACTIC RUSH V17 — Cryost, the ice world. The course leaves Frostgate Station on the ice shelf, skims the frozen sea
// between icebergs locked in the ice, enters the glacier through a cave in its calving front and climbs through a
// tunnel of blue ice under it, comes out on the floor of a giant crevasse, climbs out up the icefall between seracs onto
// the high ice plateau, crosses it in a blizzard, drops past a frozen waterfall and runs down a glacier valley and the
// ice shelf back to the station. Every solid thing inside the racing corridor is drawn exactly where it collides (the
// course data's obstacles, src/sim/tracks-v17.js); the ice panes across the course are drawn until a ship breaks them,
// then freeze over again (src/sim/cryo.js). The land (cryokit.js shaders) is one heightfield round the course and a
// far field to 13 km, the sea ice a plane at sea level; the station and the works are built in cryostation.js.
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo } from '../geo.js';
import { Chunks, ribbon, fq, P, hexField, gates, pickups, routeGuides, planetItems, v3 } from './common.js';
import { Frustum } from '../lod.js';
import { ensurePrograms, Clearance, domeGeo, fbm2, ridged2 } from './v9kit.js';
import { ensureV10Programs } from './v10kit.js';
import { release } from './v11kit.js';
import { ensureEdenPrograms, rockTube } from './edenkit.js';
import { ensureCryoPrograms, iceWall, iceFace } from './cryokit.js';
import { buildCryoStation } from './cryostation.js';
import { windAt, paneIntact, CRYO } from '../../sim/cryo.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const rect = (x, z, x0, x1, z0, z1, e) => smooth(x0 - e, x0, x) * (1 - smooth(x1, x1 + e, x)) * smooth(z0 - e, z0, z) * (1 - smooth(z1, z1 + e, z));

// ---------------------------------------------------------------- the lie of the land (a function of the plan alone)
// the sea lies west of the coast and south of the shelf; the glacier fills the north from its calving front (x ~ 260)
// up to the icefall; the plateau the east; hills the middle; mountains all round beyond
export const CRY = {
  front: z => 255 + 9 * Math.sin(z / 47) + 6 * Math.sin(z / 13 + 2), // the glacier's calving front (x), z 1500..2240
  glacier: x => 48 + 0.08 * clamp(x - 260, 0, 1140), // its surface along its length, before the icefall
};
export function coastX(z) { // the west coast (sea to the west of it)
  if (z < 430) return -230 + 25 * Math.sin(z / 140);
  if (z < 620) return -230 + 25 * Math.sin(430 / 140) + (190 - (-230 + 25 * Math.sin(430 / 140))) * smooth(430, 620, z);
  if (z < 1500) return 190 + 30 * Math.sin(z / 170) + 18 * Math.sin(z / 61 + 1);
  return CRY.front(z);
}
export const southZ = x => -770 + 40 * Math.sin(x / 210) + 20 * Math.sin(x / 67);
const seaD = (x, z) => Math.min(x - coastX(z), z - southZ(x)); // distance inland from the nearest coast (negative: sea)
export function naturalBase(x, z) {
  const d = seaD(x, z);
  let h = 5 + Math.min(Math.max(d, 0), 600) * 0.012 + 3 * (fbm2(x / 260, z / 260, 5, 3) - 0.5);
  // hills in the middle, between the sea and the plateau
  const hm = rect(x, z, 380, 1560, -160, 1380, 260);
  if (hm > 0) h += hm * (30 + 230 * ridged2(x / 520 + 3, z / 520 - 1, 9, 4) * (0.5 + 0.6 * fbm2(x / 1400, z / 1400, 13, 2)));
  // the glacier: its surface rising inland from the front, a broad dome across it; the icefall up to the plateau
  const gm = rect(x, z, 240, 1460, 1500, 2190, 90);
  if (gm > 0) { const gz = CRY.glacier(x) + 7 * Math.sin((z - 1500) / 690 * Math.PI) + 4 * (fbm2(x / 180, z / 180, 7, 3) - 0.5); h = h * (1 - gm) + gz * gm; }
  const pm = rect(x, z, 1500, 2700, 520 + 40 * Math.sin(x / 90), 2250, 140);
  if (pm > 0) { const icef = smooth(1380, 1720, x + 0.4 * (z - 1700)), pz = 150 + (188 - 150) * icef + 6 * (fbm2(x / 300, z / 300, 11, 3) - 0.5) + (1 - icef) * smooth(0.2, 0.8, x / 1720) * 0; h = Math.max(h * (1 - pm), pz * pm + h * (1 - pm)); }
  // mountains: a ridge north of the glacier, nunataks on the plateau, the ranges beyond
  const nr = smooth(2250, 3000, z) * rect(x, z, -600, 3400, 2200, 7000, 300);
  if (nr > 0) h = Math.max(h, 110 + nr * (180 + 820 * Math.pow(ridged2(x / 900, z / 900, 21, 5), 1.4)));
  { const ax = x - 1877, az = z - 556, al = ax * -0.779 + az * -0.628, dl = ax * -0.628 + az * 0.779, L = 403;
    const fm = smooth(30, 95, dl) * (1 - smooth(650, 900, dl)) * smooth(-260, -60, al) * (1 - smooth(L + 120, L + 340, al)); if (fm > 0) h = Math.max(h, h * (1 - fm) + (196 + 8 * (fbm2(x / 200, z / 200, 17, 3) - 0.5)) * fm); }
  const nun = rect(x, z, 2100, 3000, 300, 2300, 200); if (nun > 0) h = Math.max(h, 190 + nun * 520 * Math.pow(ridged2(x / 420 + 7, z / 420, 23, 4), 2.2));
  const dc = Math.hypot(x - 900, z - 700); if (dc > 3400) h = Math.max(h, 200 + 2400 * smooth(3400, 9500, dc) * (0.35 + 0.75 * ridged2(x / 1500 + 9, z / 1500, 51, 5)));
  return h;
}
// the sea: below sea level wherever it is (the shelf and the glacier end in cliffs, cryokit's iceWall)
export function natural(x, z) { const d = seaD(x, z), h = naturalBase(x, z); if (d < 0) return Math.min(-4 + d * 0.02, h); return h * smooth(0, 10, d) + (-4) * (1 - smooth(0, 10, d)); }

export function buildCryost(gfx, t) {
  ensurePrograms(gfx); ensureV10Programs(gfx); ensureEdenPrograms(gfx); ensureCryoPrograms(gfx);
  const rng = makeRng(t.def.seed * 37 + 11), R = () => rng(), items = [], late = [], N = t.N, clear = new Clearance(t);
  const at = tag => t.tags.get(tag) || [], tagAt = i => t.def.path.segs[t.segIdx[i]].tag || '';
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9; for (const p of t.pos) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const okS = (p, r, m = 4) => clear.sphere(p, r, m);
  const okCol = (x, z, y0, y1, r, m = 3) => { for (let y = y0 + r; y < y1 + r; y += Math.max(2, r)) if (!clear.sphere(v3(x, Math.min(y, y1), z), r, m)) return false; return true; };
  const WIND = v3(-0.94, 0, -0.34).normalize(); // the storm's wind blows to the south-west (sastrugi and drifts follow it)

  // the slot: the crevasse, and the icefall's first part while the corridor is still below the glacier's surface
  const slot = new Uint8Array(N); for (let i = 0; i < N; i++) { const g = tagAt(i); if (g === 'crevasse') slot[i] = 1; else if (g === 'icefall') { const p = t.pos[i]; if (p.y - t.h[i] < naturalBase(p.x, p.z) - 4) slot[i] = 1; } }
  const SLOT = []; for (let i = 0; i < N; i++) if (slot[i]) SLOT.push(i);
  const TUN = at('tunnel');

  // ---------------------------------------------------------------- the land near the course: a heightfield, 12 m cells
  const SP = 12, X0 = Math.floor((minX - 1150) / SP) * SP, X1 = Math.ceil((maxX + 1150) / SP) * SP, Z0 = Math.floor((minZ - 1150) / SP) * SP, Z1 = Math.ceil((maxZ + 1150) / SP) * SP;
  const NX = (X1 - X0) / SP + 1, NZ = (Z1 - Z0) / SP + 1, H = new Float32Array(NX * NZ);
  const C24 = 24, cX0 = X0 - C24, cZ0 = Z0 - C24, cn = Math.ceil((X1 - X0) / C24) + 3, cm2 = Math.ceil((Z1 - Z0) / C24) + 3;
  const field = fn => { const A = new Float32Array(cn * cm2); for (let j = 0; j < cm2; j++) for (let i = 0; i < cn; i++) A[j * cn + i] = fn(cX0 + i * C24, cZ0 + j * C24); return A; };
  const cached = (A, fn) => (x, z) => { const fi = (x - cX0) / C24, fj = (z - cZ0) / C24; if (fi < 0 || fj < 0 || fi >= cn - 1 || fj >= cm2 - 1) return fn(x, z); const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j, k = j * cn + i; return A[k] * (1 - u) * (1 - v) + A[k + 1] * u * (1 - v) + A[k + cn] * (1 - u) * v + A[k + cn + 1] * u * v; };
  const nBase = cached(field(naturalBase), naturalBase);
  const fA = (x, z) => fbm2(x / 160, z / 160, 31, 3), fB = (x, z) => fbm2(x / 420, z / 420, 41, 3); const nA = cached(field(fA), fA), nB = cached(field(fB), fB);
  for (let j = 0; j < NZ; j++) for (let k = 0; k < NX; k++) { const x = X0 + k * SP, z = Z0 + j * SP, d = seaD(x, z), h = nBase(x, z);
    H[j * NX + k] = d < 0 ? Math.min(-4 + d * 0.02, h) : h * smooth(0, 10, d) + (-4) * (1 - smooth(0, 10, d)); }
  // the station's ground: the shelf levelled round it
  for (let j = 0; j < NZ; j++) for (let k = 0; k < NX; k++) { const x = X0 + k * SP, z = Z0 + j * SP, m = j * NX + k, st = rect(x, z, -200, 230, -560, 470, 110); if (st > 0 && seaD(x, z) > 0) H[m] = H[m] * (1 - st) + (4.2 + 0.8 * (fA(x, z) - 0.5)) * st; }
  // the corridor holds the ground down (except in the tunnel and the crevasse): each course sample lowers the cells in
  // its own slab to below the corridor's lowest corner, the ground rising with distance (steeply where it drops off the
  // plateau, gently on the shelf, the sea ice and the plateau)
  const KS = { start: 0.3, station: 0.3, frozen: 0.25, snout: 0.5, icefall: 0.9, storm: 0.22, falls: 1.6, descent: 0.5, final: 0.3 };
  const limAt = (low, d, w, k) => d < w + 14 ? low : low + Math.min(d - w - 14, 60) * k + Math.max(0, d - w - 74) * Math.min(k, 0.9);
  const lowOf = i => t.pos[i].y - t.h[i] * Math.cos(t.bank[i]) - t.w[i] * Math.abs(Math.sin(t.bank[i])) - 5;
  const open = i => !t.tunnel[i] && !slot[i];
  const CG = 48, cnx = Math.ceil((X1 - X0) / CG) + 1, cnz = Math.ceil((Z1 - Z0) / CG) + 1, CAP = new Float32Array(cnx * cnz).fill(1e9), CDc = new Float32Array(cnx * cnz).fill(1e9), CDt = new Float32Array(cnx * cnz).fill(1e9);
  for (let i = 0; i < N; i += 4) { const p = t.pos[i];
    if (!open(i)) { const r = 600, a0 = Math.max(0, Math.floor((p.x - r - X0) / CG)), a1 = Math.min(cnx - 1, Math.ceil((p.x + r - X0) / CG)), b0 = Math.max(0, Math.floor((p.z - r - Z0) / CG)), b1 = Math.min(cnz - 1, Math.ceil((p.z + r - Z0) / CG));
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const d = Math.hypot(X0 + a * CG - p.x, Z0 + b * CG - p.z), m = b * cnx + a; if (d < CDt[m]) CDt[m] = d; } continue; }
    const w = t.w[i], k = KS[tagAt(i)] ?? 0.5, low = lowOf(i), r = Math.min(1900, (1500 - low) / Math.min(k, 0.9) + w + 14);
    const a0 = Math.max(0, Math.floor((p.x - r - X0) / CG)), a1 = Math.min(cnx - 1, Math.ceil((p.x + r - X0) / CG)), b0 = Math.max(0, Math.floor((p.z - r - Z0) / CG)), b1 = Math.min(cnz - 1, Math.ceil((p.z + r - Z0) / CG));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const d = Math.hypot(X0 + a * CG - p.x, Z0 + b * CG - p.z), m = b * cnx + a, lim = limAt(low, d, w, k); if (lim < CAP[m]) CAP[m] = lim; if (d < CDc[m]) CDc[m] = d; } }
  const coarse = (A, x, z) => { const fi = clamp((x - X0) / CG, 0, cnx - 1.001), fj = clamp((z - Z0) / CG, 0, cnz - 1.001), i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j; return A[j * cnx + i] * (1 - u) * (1 - v) + A[j * cnx + i + 1] * u * (1 - v) + A[(j + 1) * cnx + i] * (1 - u) * v + A[(j + 1) * cnx + i + 1] * u * v; };
  for (let j = 0; j < NZ; j++) for (let k = 0; k < NX; k++) { const x = X0 + k * SP, z = Z0 + j * SP, dc = coarse(CDc, x, z); if (dc < 90) continue; const dt = coarse(CDt, x, z); if (dt < dc - 60) continue; const m = j * NX + k, c = coarse(CAP, x, z) + Math.max(0, 160 - dc) * 3 + (1 - smooth(-60, 60, dt - dc)) * 800; if (c < H[m]) H[m] = c; }
  for (let i = 0; i < N; i++) { if (!open(i)) continue;
    const p = t.pos[i], T = t.tan[i], th = Math.hypot(T.x, T.z) || 1, tx = T.x / th, tz = T.z / th, w = t.w[i], k = KS[tagAt(i)] ?? 0.5, low = lowOf(i), reach = w + 14 + 150;
    const i0 = Math.max(0, Math.floor((p.x - reach - X0) / SP)), i1 = Math.min(NX - 1, Math.ceil((p.x + reach - X0) / SP)), j0 = Math.max(0, Math.floor((p.z - reach - Z0) / SP)), j1 = Math.min(NZ - 1, Math.ceil((p.z + reach - Z0) / SP));
    for (let jj = j0; jj <= j1; jj++) for (let ii = i0; ii <= i1; ii++) { const dx = X0 + ii * SP - p.x, dz = Z0 + jj * SP - p.z, al = dx * tx + dz * tz; if (al > SP || al < -SP) continue;
      const dl = Math.abs(dx * tz - dz * tx); if (dl > reach) continue; const lim = limAt(low, dl, w, k), m = jj * NX + ii; if (lim < H[m]) H[m] = lim; } }
  // over the tunnel the glacier stays above the bore (raised where it would come within 14 m of the roof)
  for (let n = 0; n < TUN.length; n++) { const i = TUN[n], p = t.pos[i], T = t.tan[i], th = Math.hypot(T.x, T.z), tx = T.x / th, tz = T.z / th, w = t.w[i], roof = p.y + t.h[i], r = w + 90;
    const i0 = Math.max(0, Math.floor((p.x - r - X0) / SP)), i1 = Math.min(NX - 1, Math.ceil((p.x + r - X0) / SP)), j0 = Math.max(0, Math.floor((p.z - r - Z0) / SP)), j1 = Math.min(NZ - 1, Math.ceil((p.z + r - Z0) / SP));
    for (let jj = j0; jj <= j1; jj++) for (let ii = i0; ii <= i1; ii++) { const x = X0 + ii * SP, z = Z0 + jj * SP, dx = x - p.x, dz = z - p.z, al = dx * tx + dz * tz; if (al > SP || al < -SP) continue; if (x < CRY.front(z) - 2) continue;
      const dl = Math.abs(dx * tz - dz * tx), lim = roof + 14 - Math.max(0, dl - w - 12) * 0.5, m = jj * NX + ii; if (lim > H[m]) H[m] = lim; } }
  // holes in the land's mesh, covered by drawn ice: the crevasse between its walls, the cave mouth in the calving front
  // and the face above the tunnel's end
  const DROP = new Uint8Array(NX * NZ);
  const dropAlong = (ids, extra, alongPad) => { for (const i of ids) { const p = t.pos[i], T = t.tan[i], th = Math.hypot(T.x, T.z), tx = T.x / th, tz = T.z / th, w = t.w[i] + extra;
    const i0 = Math.max(0, Math.floor((p.x - w - SP - X0) / SP)), i1 = Math.min(NX - 1, Math.ceil((p.x + w + SP - X0) / SP)), j0 = Math.max(0, Math.floor((p.z - w - SP - Z0) / SP)), j1 = Math.min(NZ - 1, Math.ceil((p.z + w + SP - Z0) / SP));
    for (let jj = j0; jj <= j1; jj++) for (let ii = i0; ii <= i1; ii++) { const dx = X0 + ii * SP - p.x, dz = Z0 + jj * SP - p.z, al = dx * tx + dz * tz; if (Math.abs(al) > t.D + alongPad) continue; if (Math.abs(dx * tz - dz * tx) < w) DROP[jj * NX + ii] = 1; } } };
  dropAlong(SLOT, 16, SP);
  // the cave mouth: where the course crosses the calving front
  let mouthI = TUN[0]; for (const i of [...at('snout'), ...TUN]) { const p = t.pos[i]; if (p.x >= CRY.front(p.z)) { mouthI = i; break; } }
  { const ids = []; for (let k = -4; k <= 4; k++) ids.push(t.wrapIdx(mouthI + k)); dropAlong(ids, 12, 4); }
  { const ids = []; const e = TUN[TUN.length - 1]; for (let k = -3; k <= 2; k++) ids.push(t.wrapIdx(e + k)); dropAlong(ids, 16, 4); }
  const hAt = (x, z) => { const fi = (x - X0) / SP, fj = (z - Z0) / SP; if (fi < 0 || fj < 0 || fi >= NX - 1 || fj >= NZ - 1) return natural(x, z); const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j, A = H[j * NX + i], B = H[j * NX + i + 1], C = H[(j + 1) * NX + i], D = H[(j + 1) * NX + i + 1]; return A + (B - A) * u + (C - A) * v + (A - B - C + D) * u * v; };
  const W = { hAt, natural, naturalBase, clear, okS, t, rng: R, at, tagAt, minX, maxX, minZ, maxZ, cx, cz, CRY, coastX, southZ, seaD, slot, SLOT, mouthI, TUN, WIND };

  // distance to the descent's course (its valley is a glacier: crevasse lines in the snow)
  const CDv = new Float32Array(cnx * cnz).fill(1e9); for (const i of at('descent')) { if (i % 4) continue; const p = t.pos[i], r = 400, a0 = Math.max(0, Math.floor((p.x - r - X0) / CG)), a1 = Math.min(cnx - 1, Math.ceil((p.x + r - X0) / CG)), b0 = Math.max(0, Math.floor((p.z - r - Z0) / CG)), b1 = Math.min(cnz - 1, Math.ceil((p.z + r - Z0) / CG));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const d = Math.hypot(X0 + a * CG - p.x, Z0 + b * CG - p.z), m = b * cnx + a; if (d < CDv[m]) CDv[m] = d; } }
  // ---------------------------------------------------------------- the land's mesh: chunks of 36 x 36 cells
  const vattr = (x, z, y, ny) => { const slope = 1 - ny, a = nA(x, z), b = nB(x, z);
    const gl = rect(x, z, 240, 1500, 1500, 2190, 80), pl = rect(x, z, 1500, 2700, 560, 2250, 120);
    const dv = coarse(CDv, x, z), glacierIce = clamp(gl * smooth(0.45, 0.7, a) + pl * 0.25 * smooth(0.55, 0.8, b) + (1 - smooth(60, 260, dv)) * 0.8 * smooth(0.35, 0.6, a), 0, 1);
    const rock = smooth(260, 520, y) * 0.6 + smooth(0.5, 0.75, b) * 0.15;
    const glaze = clamp(pl * 0.8 + smooth(150, 200, y) * 0.4, 0, 1);
    const mor = clamp(rect(x, z, 260, 1500, 1440, 1560, 40) + rect(x, z, 260, 1500, 2130, 2230, 40) * 0.8, 0, 1) * smooth(0.4, 0.6, a);
    const tint = [0.98 + 0.03 * b, 0.99 + 0.01 * a, 1.0]; return { c: [...tint, 1], m: [glacierIce, rock, glaze, mor] }; };
  const CS = 36, landItems = [], LANDU = { uWindDir: [WIND.x, 0, WIND.z] };
  for (let cj = 0; cj < NZ - 1; cj += CS) for (let ci = 0; ci < NX - 1; ci += CS) {
    const ni = Math.min(CS, NX - 1 - ci) + 1, nj = Math.min(CS, NZ - 1 - cj) + 1, n = ni * nj, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 4), mat = new Float32Array(n * 4), idx = [];
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], v = 0, wet = 0;
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++, v++) { const gi = ci + i, gj = cj + j, k = gj * NX + gi, x = X0 + gi * SP, z = Z0 + gj * SP, y = H[k];
      const hx = H[gj * NX + Math.min(NX - 1, gi + 1)] - H[gj * NX + Math.max(0, gi - 1)], hz = H[Math.min(NZ - 1, gj + 1) * NX + gi] - H[Math.max(0, gj - 1) * NX + gi], nl = Math.hypot(hx, 2 * SP, hz);
      const a = vattr(x, z, y, 2 * SP / nl);
      pos.set([x, y, z], v * 3); nor.set([-hx / nl, 2 * SP / nl, -hz / nl], v * 3); col.set(a.c, v * 4); mat.set(a.m, v * 4);
      lo = [Math.min(lo[0], x), Math.min(lo[1], y), Math.min(lo[2], z)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y), Math.max(hi[2], z)]; }
    for (let j = 0; j < nj - 1; j++) for (let i = 0; i < ni - 1; i++) { const a = j * ni + i, b = a + 1, c = a + ni, d = c + 1, g0 = (cj + j) * NX + ci + i;
      if (DROP[g0] || DROP[g0 + 1] || DROP[g0 + NX] || DROP[g0 + NX + 1]) continue;
      if (Math.max(H[g0], H[g0 + 1], H[g0 + NX], H[g0 + NX + 1]) < -0.5) { wet++; continue; } // all under the sea ice
      idx.push(a, c, d, a, d, b); }
    if (!idx.length) continue;
    const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], r = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
    landItems.push({ mesh: gfx.mesh({ pos, nor, col, mat, idx: new Uint32Array(idx) }), prog: 'c17snow', uniforms: LANDU, visible: true, cast: true, bs: { x: c[0], y: c[1], z: c[2], r }, tag: 'land' }); void wet;
  }
  // the far field: the same land to 13 km, coarse, dropped below the near field where they overlap
  { const FS = 150, RR = 13000, n = Math.floor(2 * RR / FS) + 1, x0 = cx - RR, z0 = cz - RR, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), col = new Float32Array(n * n * 4), mat = new Float32Array(n * n * 4), Hf = new Float32Array(n * n), idx = [];
    const inNear = (x, z) => x > X0 + SP && x < X1 - SP && z > Z0 + SP && z < Z1 - SP;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i * FS, z = z0 + j * FS, h = natural(x, z); Hf[j * n + i] = inNear(x, z) ? Math.min(h, hAt(x, z)) - 30 : h; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i * FS, z = z0 + j * FS, k = j * n + i, y = Hf[k], hx = Hf[j * n + Math.min(n - 1, i + 1)] - Hf[j * n + Math.max(0, i - 1)], hz = Hf[Math.min(n - 1, j + 1) * n + i] - Hf[Math.max(0, j - 1) * n + i], nl = Math.hypot(hx, 2 * FS, hz);
      const a = vattr(x, z, y, 2 * FS / nl); pos.set([x, y, z], k * 3); nor.set([-hx / nl, 2 * FS / nl, -hz / nl], k * 3); col.set(a.c, k * 4); mat.set(a.m, k * 4); }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const xm = x0 + (i + 0.5) * FS, zm = z0 + (j + 0.5) * FS; if (xm > X0 + FS && xm < X1 - FS && zm > Z0 + FS && zm < Z1 - FS) continue; const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      if (Math.max(Hf[a], Hf[b], Hf[c], Hf[d]) < -0.5) continue; idx.push(a, c, d, a, d, b); }
    late.push({ mesh: gfx.mesh({ pos, nor, col, mat, idx: new Uint32Array(idx) }), prog: 'c17snow', uniforms: LANDU, visible: true, tag: 'far land' }); }
  items.push(...landItems);

  // ---------------------------------------------------------------- the sea ice: one plane at sea level to the horizon
  const SEAU = { uWindDir: [WIND.x, 0, WIND.z], uCk0: [0, 0, -99, 0], uCk1: [0, 0, -99, 0], uCk2: [0, 0, -99, 0], uCk3: [0, 0, -99, 0], uCk4: [0, 0, -99, 0], uCk5: [0, 0, -99, 0] };
  { const g = new Geo(), RR = 14000, n = 48; const rows = [];
    for (let j = 0; j <= n; j++) { const row = []; for (let i = 0; i <= n; i++) { const x = cx - RR + 2 * RR * i / n, z = cz - RR + 2 * RR * j / n; g.M = [0, 0, 0, 0]; row.push(g.raw(v3(x, 0, z), v3(0, 1, 0), [1, 1, 1, 1])); } rows.push(row); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g.quad(rows[j][i], rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1]);
    items.push({ mesh: gfx.mesh(g.build()), prog: 'c17sea', uniforms: SEAU, visible: true, tag: 'sea ice' }); }

  const ch = new Chunks(t, 64);
  // ---------------------------------------------------------------- ice cliffs: the calving front, the shelf's edge
  const ice = new Geo(), ICE = [0.16, 0.44, 0.68, 0.5], ICED = [0.1, 0.36, 0.62, 0.7];
  const clearRun = (pts, r) => { const runs = []; let cur = []; for (const p of pts) { const y = hAt(p[0], p[1]); if (okS(v3(p[0], y * 0.5, p[1]), Math.max(r, Math.abs(y) * 0.5 + 6), 6)) cur.push(p); else { if (cur.length > 1) runs.push(cur); cur = []; } } if (cur.length > 1) runs.push(cur); return runs; };
  { // the calving front, walked south so that its face looks west over the sea; a gap for the cave
    const pts = []; for (let z = 2240; z >= 1500; z -= 9) pts.push([CRY.front(z) - 1, z]);
    const top = (x, z) => Math.max(8, hAt(x + 14, z) + 0.5), bot = () => -6;
    for (const run of clearRun(pts, 10)) iceFace(ice, run, top, bot, ICE, 3, { amp: 4, min: 4, lean: -0.03, step: 4, deep: 0.15, ao: 0.3, ledge: 8, band: 5.5, lip: 18 }); }
  { // the shelf's edge: low cliffs along the west and south coasts, away from where the course leaves the shelf
    const west = []; for (let z = 1500; z >= -700; z -= 10) west.push([coastX(z) - 0.5, z]);
    const top = (x, z) => Math.max(2.5, hAt(x + 12, z) + 0.4), bot = () => -5;
    for (const run of clearRun(west, 8)) iceWall(ice, run, top, bot, ICE, 5, { col: 16, band: 2.5, lip: 14, notch: 2, snow: 1, out: 1.1, strip: 6, deep: 0.1 });
    const south = []; for (let x = -1200; x <= 1600; x += 10) south.push([x, southZ(x) - 0.5]);
    const topS = (x, z) => Math.max(2.5, hAt(x, z + 12) + 0.4);
    for (const run of clearRun(south, 8)) iceWall(ice, run, topS, bot, ICE, 7, { col: 16, band: 2.5, lip: 14, notch: 2, snow: 1, out: 1.1, strip: 6, deep: 0.1 }); }

  // ---------------------------------------------------------------- the crevasse: walls of blue ice along the slot, from
  // below its floor up to the glacier's surface, broken into slabs; the face above the tunnel's end
  for (const s of [-1, 1]) { const pts = [];
    for (let n = 0; n < SLOT.length; n += 2) { const i = SLOT[n], p = P(t, i, s * (t.w[i] + 5 + t.h[i] * Math.abs(Math.sin(t.bank[i])) + 1.5 * Math.sin(i * 0.7)), 0); pts.push([p.x, p.z]); }
    if (s < 0) pts.reverse(); // walk so that the face looks into the slot (a face looks to the left of its walk)
    const floor = (x, z) => { let best = 1e9, y = 0; for (let n = 0; n < SLOT.length; n += 3) { const q = t.pos[SLOT[n]], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < best) { best = d; y = q.y - t.h[SLOT[n]] - 8; } } return y; };
    const top = (x, z) => { const y = natural(x, z); return y; };
    iceFace(ice, pts, top, floor, ICED, s > 0 ? 11 : 13, { amp: 2.6, min: 2.4, lean: 0.12, step: 2.5, deep: 0.25, ao: 0.6, ledge: 5, band: 3.2, lip: 22 }); }
  { // its floor: old snow fallen in from the lips, wall to wall, a little below the corridor's floor
    const g = ch.get(0, 'slotFloor'); g.M = [1, 0, 0, 0.3]; const inSlot = i => !!slot[i] || !!slot[t.wrapIdx(i - 1)] || !!slot[t.wrapIdx(i + 1)];
    ribbon(g, t, i => [t.w[i] + 12, -t.h[i] - 1.5], i => [-(t.w[i] + 12), -t.h[i] - 1.5], [0.2, 0.46, 0.68, 0.2], SLOT[0] - 2, SLOT[SLOT.length - 1] + 3, 1, inSlot); }
  { const e = TUN[TUN.length - 1], w = t.w[e], h = t.h[e], q = fq(t, e), p = P(t, e, 0, h); const surf = natural(p.x, p.z) + 1;
    if (surf > p.y + 1) { ice.M = [0.6, 3, 0.4, 0]; const T = t.tan[e], g = ice; const a = P(t, e, -w - 8, h), b = P(t, e, w + 8, h), c2 = b.clone(), d = a.clone(); c2.y = surf; d.y = surf; const nn = T.clone().scale(-1);
      g.quad(g.raw(a, nn, ICED), g.raw(b, nn, ICED), g.raw(c2, nn, ICED), g.raw(d, nn, ICED)); void q; } }

  // ---------------------------------------------------------------- the glacier tunnel: a bore of blue ice exactly on
  // the corridor's walls, scalloped by meltwater, glowing with the light that comes through the ice; a frozen stream on
  // its floor; the cave mouth's arch of ice blocks
  const tunLit = [];
  { const tun = i => !!t.tunnel[i], BORE = [0.05, 0.27, 0.56, 1.0], FLOOR = [0.18, 0.42, 0.62, 0.35];
    for (let c = 0; c < N; c += 64) { const i1 = Math.min(N, c + 64), g = ch.get(c, 'bore'); g.M = [0.2, 0, 1, 0];
      ribbon(g, t, i => [t.w[i], -t.h[i]], i => [-t.w[i], -t.h[i]], FLOOR, c, i1, 1, tun);
      g.M = [0, 2.6, 1, 0.8]; ribbon(g, t, i => [-t.w[i], t.h[i]], i => [t.w[i], t.h[i]], BORE, c, i1, 1, tun);
      ribbon(g, t, i => [-t.w[i], -t.h[i]], i => [-t.w[i], t.h[i]], BORE, c, i1, 1, tun); ribbon(g, t, i => [t.w[i], t.h[i]], i => [t.w[i], -t.h[i]], BORE, c, i1, 1, tun); }
    for (let n = 0; n < TUN.length; n += 14) tunLit.push(P(t, TUN[n], 0, t.h[TUN[n]] * 0.5));
    items.push(...ch.items(gfx, 'bore', { prog: 'c17ice', cast: false, tag: 'tunnel' }), ...ch.items(gfx, 'slotFloor', { prog: 'c17ice', cast: false, tag: 'crevasse floor' }));
    // V27: the bore begins at the cave mouth. It used to begin 20 m inside it (where the tunnel's course section starts), so
    // between the mouth's face and the bore the corridor had no walls and the snow outside showed through its sides and
    // roof for a moment. The same ice, drawn the same way, now lines that stretch too.
    const m0 = t.wrapIdx(mouthI - 1), inMouth = i => { const d = ((i - m0) % N + N) % N; return d <= ((TUN[0] - m0) % N + N) % N; }, g = ch.get(m0, 'mouthBore'); g.M = [0.2, 0, 1, 0];
    ribbon(g, t, i => [t.w[i], -t.h[i]], i => [-t.w[i], -t.h[i]], FLOOR, m0, m0 + ((TUN[0] - m0) % N + N) % N, 1, inMouth);
    g.M = [0, 2.6, 1, 0.8]; ribbon(g, t, i => [-t.w[i], t.h[i]], i => [t.w[i], t.h[i]], BORE, m0, m0 + ((TUN[0] - m0) % N + N) % N, 1, inMouth);
    ribbon(g, t, i => [-t.w[i], -t.h[i]], i => [-t.w[i], t.h[i]], BORE, m0, m0 + ((TUN[0] - m0) % N + N) % N, 1, inMouth); ribbon(g, t, i => [t.w[i], t.h[i]], i => [t.w[i], -t.h[i]], BORE, m0, m0 + ((TUN[0] - m0) % N + N) % N, 1, inMouth);
    items.push(...ch.items(gfx, 'mouthBore', { prog: 'c17ice', cast: false, tag: 'tunnel mouth' })); }
  { // the cave mouth: a face of ice across the course where it meets the calving front, the bore's opening cut in it
    // (a little wider than the corridor), its columns and ledges set back from the approach; the side walls of the mouth
    const i = t.wrapIdx(mouthI - 1), w = t.w[i], h = t.h[i], T = t.tan[i], top = Math.max(natural(t.pos[i].x + 30, t.pos[i].z), t.pos[i].y + h + 20), y0 = -6 - t.pos[i].y;
    const g = ice, M = [0.9, 5, 0, 0.35], nn = T.clone().scale(-1), ext = w + 46, hw = w + 0.8, hh = h + 0.8, yTop = top - t.pos[i].y;
    const xs = [], ys = []; for (let k = 0; k <= 12; k++) xs.push(-ext + (ext - hw) * k / 12); for (let k = 1; k < 8; k++) xs.push(-hw + 2 * hw * k / 8); for (let k = 0; k <= 12; k++) xs.push(hw + (ext - hw) * k / 12);
    for (let k = 0; k <= 4; k++) ys.push(y0 + (-hh - y0) * k / 4); for (let k = 1; k < 6; k++) ys.push(-hh + 2 * hh * k / 6); for (let k = 0; k <= 8; k++) ys.push(hh + (yTop - hh) * k / 8);
    const grid = ys.map((yr, b) => xs.map((x, a) => { const edge = Math.abs(x) <= hw + 0.01 && yr >= -hh - 0.01 && yr <= hh + 0.01, back = edge ? 0 : 2.5 + 2.5 * Math.sin(a * 1.7 + b * 0.9) + 2 * Math.sin(a * 0.43);
      g.M = M; return { v: g.raw(P(t, i, x, yr).addScaled(T, back), nn, ICE), x, y: yr }; }));
    for (let b = 0; b < ys.length - 1; b++) for (let a = 0; a < xs.length - 1; a++) { const xm = (xs[a] + xs[a + 1]) / 2, ym = (ys[b] + ys[b + 1]) / 2; if (Math.abs(xm) < hw && ym > -hh && ym < hh) continue;
      g.quad(grid[b][a].v, grid[b][a + 1].v, grid[b + 1][a + 1].v, grid[b + 1][a].v); }
    // the opening's own lining from the face back to the bore (so that no gap shows between them)
    for (const [xa, ya, xb, yb] of [[-w - 0.8, -h - 0.8, -w - 0.8, h + 0.8], [w + 0.8, h + 0.8, w + 0.8, -h - 0.8], [-w - 0.8, h + 0.8, w + 0.8, h + 0.8]]) {
      const a = P(t, i, xa, ya), b = P(t, i, xb, yb), a2 = P(t, i + 3, xa, ya), b2 = P(t, i + 3, xb, yb); g.M = [0.2, 3, 0, 0.6]; const nm = new Vec3().crossVectors(new Vec3().subVectors(b, a), T).normalize();
      g.quad(g.raw(a, nm, ICE), g.raw(b, nm, ICE), g.raw(b2, nm, ICE), g.raw(a2, nm, ICE)); } }

  // ---------------------------------------------------------------- the course's obstacles, drawn where they collide:
  // berg spires, icicles, the ice column, the snow bridges, seracs, wind-carved pillars, the frozen waterfall's column,
  // the ice arch (the station's gantry, mast and radar are built in cryostation.js)
  const obs = new Geo();
  const upright = (o, top, flare, sides, col, jit = 0.035) => { // a column along the corridor's up axis, its radius within 4 % of the collision radius in the corridor
    const i = o.i, up = t.nrm[i].clone(), base = P(t, i, o.x, 0), h = t.h[i], ground = hAt(base.x, base.z), s0 = Math.min((ground - base.y) / up.y - 4, -h - 3), s1 = h + top, pts = [], rad = [], jt = [];
    for (let s = s0; s <= s1 + 0.01; s += 2.5) { const inC = s > -h - 1.5 && s < h + 1.5; pts.push(base.clone().addScaled(up, Math.min(s, s1)));
      rad.push(inC ? o.r * 0.99 : s < -h ? o.r * (1 + Math.min(flare, (-h - 1.5 - s) * 0.12)) : o.r * (1 - 0.5 * Math.max(0, (s - h - 1.5) / Math.max(1, top)) ** 1.4)); jt.push(inC ? jit : 0.12); }
    rockTube(obs, pts, rad, jt, sides, i, col); return pts[pts.length - 1]; };
  const beacons = [];
  for (const o of t.obstacles) {
    if (o.kind === 'berg') { obs.M = [0.9, 4, 0, 0]; upright(o, 14 + R() * 8, 3.5, 8, [0.12, 0.42, 0.64, 0.6]); }
    else if (o.kind === 'serac') { obs.M = [0.8, 2.5, 0, 0]; upright(o, 10 + R() * 9, 2.2, 5, [0.1, 0.38, 0.6, 0.55]); }
    else if (o.kind === 'pillar') { obs.M = [0.5, 1.6, 0, 0]; const top = upright(o, 7, 1.5, 9, [0.14, 0.42, 0.62, 0.4]); beacons.push(top.clone().add(v3(0, 1.2, 0))); }
    else if (o.kind === 'icecolumn' || o.kind === 'icefall') { obs.M = [0.4, 0, 0.6, 0]; upright(o, o.kind === 'icefall' ? 30 : 2, 1.6, 10, [0.18, 0.5, 0.72, 0.9], 0.03); }
    else if (o.kind === 'snowbridge' || o.kind === 'icearch') { // straight across the corridor along its lateral axis (radius within 4 %), thickening into the walls or into legs
      const i = o.i, w = t.w[i], pts = [], rad = [], jt = [], legs = o.kind === 'icearch';
      const foot = s => { const p = P(t, i, s * (w + 26), 0); p.y = hAt(p.x, p.z) - 6; return p; };
      if (legs) { pts.push(foot(-1)); rad.push(9); jt.push(0.15); for (const [x, y] of [[-(w + 16), o.y + 2], [-(w + 8), o.y + 2.5]]) { pts.push(P(t, i, x, y)); rad.push(5); jt.push(0.15); } }
      else for (const x of [-(w + 14), -(w + 8)]) { pts.push(P(t, i, x, o.y + 1.5)); rad.push(6); jt.push(0.18); }
      for (let x = -w - 2; x <= w + 2.01; x += 3) { pts.push(P(t, i, x, o.y)); rad.push(o.r * 0.99); jt.push(0.035); }
      if (legs) { for (const [x, y] of [[w + 8, o.y + 2.5], [w + 16, o.y + 2]]) { pts.push(P(t, i, x, y)); rad.push(5); jt.push(0.15); } pts.push(foot(1)); rad.push(9); jt.push(0.15); }
      else for (const x of [w + 8, w + 14]) { pts.push(P(t, i, x, o.y + 1.5)); rad.push(6); jt.push(0.18); }
      obs.M = [1, 0, 0, 0]; rockTube(obs, pts, rad, jt, 10, i, [0.14, 0.44, 0.66, 0.4]); }
  }
  { // icicles: chains of spheres down from the roof, drawn as one tapering cone through them (inside their union)
    const groups = new Map(); for (const o of t.obstacles) if (o.kind === 'icicle') { const k = o.i + ':' + o.x.toFixed(2); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); }
    obs.M = [0, 0, 0.3, 0];
    for (const g of groups.values()) { g.sort((a, b) => b.y - a.y); const i = g[0].i, up = t.nrm[i];
      const pts = [P(t, i, g[0].x, t.h[i] + 3)], rad = [g[0].r * 1.15], jt = [0.1]; for (const o of g) { pts.push(o.base.clone()); rad.push(o.r * 0.93); jt.push(0.02); }
      const last = g[g.length - 1]; pts.push(last.base.clone().addScaled(up, -last.r * 0.85)); rad.push(0.05); jt.push(0);
      rockTube(obs, pts, rad, jt, 10, i, [0.3, 0.6, 0.8, 1]); } }
  items.push({ mesh: gfx.mesh(obs.build()), prog: 'c17ice', visible: true, cast: true, tag: 'obstacles' });

  // ---------------------------------------------------------------- the ice of the world: icebergs frozen into the sea,
  // seracs on the icefall, the frozen waterfall, the snow bridge over the ice curtain in the crevasse
  const bergs = [];
  for (let n = 0, tries = 0; n < 46 && tries < 900; tries++) { const x = cx - 3400 + R() * 3400, z = cz - 2600 + R() * 6200; if (seaD(x, z) > -60) continue;
    const r = 18 + R() * R() * 90, hh = 8 + R() * (r < 50 ? 40 : 26); if (!okS(v3(x, hh / 2, z), Math.max(r, hh) + 6, 8)) continue; if (bergs.some(b => Math.hypot(b.x - x, b.z - z) < b.r + r + 30)) continue;
    bergs.push({ x, z, r, hh }); n++;
    const tab = R() < 0.55, pts = [], rad = [], jt = [], sides = tab ? 11 : 8;
    if (tab) { for (const [y, f] of [[-3, 1.04], [hh * 0.5, 1], [hh, 0.97]]) { pts.push(v3(x, y, z)); rad.push(r * f); jt.push(0.22); } }
    else { for (let k = 0; k <= 6; k++) { const u = k / 6; pts.push(v3(x + Math.sin(u * 4 + n) * r * 0.15, -3 + (hh * 1.8 + 3) * u, z + Math.cos(u * 3 + n) * r * 0.12)); rad.push(r * (1 - 0.82 * u ** 1.2)); jt.push(0.3); } }
    ice.M = [1, tab ? 3.5 : 0, 0, 0]; rockTube(ice, pts, rad, jt, sides, 500 + n, [0.12, 0.42, 0.64, 0.5]); }
  W.bergs = bergs;
  { // seracs: blocky towers of ice on the icefall and at the crevasse's lips
    const IF = [...at('icefall'), ...at('crevasse')];
    for (let n = 0, tries = 0; n < 70 && tries < 1200; tries++) { const i = IF[Math.floor(R() * IF.length)], s = R() < 0.5 ? -1 : 1, d = t.w[i] + 22 + R() * 220, B = t.bin[i], p = t.pos[i], x = p.x + B.x * s * d, z = p.z + B.z * s * d, y = hAt(x, z);
      const r = 5 + R() * 9, hh = 10 + R() * 26; if (y < 40 || !okS(v3(x, y + hh / 2, z), Math.max(r * 1.4, hh / 2), 5)) continue; n++;
      const pts = [], rad = [], jt = []; for (let k = 0; k <= 3; k++) { const u = k / 3; pts.push(v3(x + (R() - 0.5) * 2, y - 5 + (hh + 5) * u, z + (R() - 0.5) * 2)); rad.push(r * (1.15 - 0.35 * u)); jt.push(0.28); }
      ice.M = [1, 2.2, 0, 0]; rockTube(ice, pts, rad, jt, 4 + Math.floor(R() * 2), 900 + n, [0.1, 0.38, 0.6, 0.55]); } }
  // ---------------------------------------------------------------- rock: basalt organ pipes along the falls' cut, rock
  // peaks standing out of the plateau's ice and along the valley (snow on whatever faces up: the land's own shader)
  const rock = new Geo(), RK = [1, 1, 1, 1];
  { const FL = at('falls'); W.fallCliff = [];
    for (let n = Math.floor(FL.length * 0.08); n < FL.length * 0.96; n += 1) { const i = FL[n], w = t.w[i];
      for (let row = 0; row < 3; row++) { const off = -(w + 21 + row * 5.2 + 3 * Math.sin(n * 0.9 + row)), p = P(t, i, off + (R() - 0.5) * 1.5, 0), y0 = hAt(p.x, p.z) - 6, far = P(t, i, off - 70, 0);
        const yt = Math.max(y0 + 18, Math.min(natural(far.x, far.z) + 14, t.pos[i].y + 75) - row * 3 - R() * 10), r = 2.8 + R() * 1.0; if (!okCol(p.x, p.z, y0, yt, r, 2)) continue;
        rock.M = [0, 1, 0, 0]; rockTube(rock, [v3(p.x, y0, p.z), v3(p.x, yt, p.z)], [r, r * 0.97], [0.06, 0.06], 6, 2000 + n * 3 + row, RK); if (row === 0) W.fallCliff.push({ i, p: v3(p.x, yt, p.z), y0 }); } } }
  { // the frozen waterfall: down the middle of the cliff, columns of ice in front of the rock, a frozen pool at its foot
    const FC = W.fallCliff, mid = FC.slice(Math.floor(FC.length * 0.42), Math.floor(FC.length * 0.62));
    mid.forEach((c, k) => { const i = c.i, B = t.bin[i], toward = v3(B.x, 0, B.z).normalize(), x0 = c.p.x + toward.x * 2.5, z0 = c.p.z + toward.z * 2.5, hh = c.p.y - c.y0 - 4;
      for (let m = 0; m < 2; m++) { const xx = x0 + (R() - 0.5) * 3 + toward.x * m * 1.6, zz = z0 + (R() - 0.5) * 3 + toward.z * m * 1.6, pts = [], rad = [], jt = [];
        for (let q = 0; q <= 9; q++) { const u = q / 9; pts.push(v3(xx + toward.x * u * u * 4, c.p.y + 1 - hh * u, zz + toward.z * u * u * 4)); rad.push((1.6 + 1.2 * Math.sin(u * 11 + k + m)) * (0.5 + 0.8 * u) * (q === 0 ? 1.4 : 1)); jt.push(0.22); }
        if (!okS(pts[5], 6, 2)) continue; ice.M = [0.2, 0, 0.5, 0.2]; rockTube(ice, pts, rad, jt, 8, 1300 + k * 2 + m, [0.3, 0.58, 0.78, 0.9]); } });
    if (mid.length) { const c = mid[Math.floor(mid.length / 2)], B = t.bin[c.i]; W.frozenFall = { base: v3(c.p.x + B.x * 6, c.y0 + 6, c.p.z + B.z * 6), topY: c.p.y }; } }
  { // rock peaks: on the plateau round the blizzard's course, along the valley, at the glacier's sides
    const zones = [['storm', 140, 700, 16], ['descent', 150, 520, 12], ['icefall', 260, 700, 6], ['tunnel', 260, 600, 5], ['frozen', 420, 900, 4]];
    let id = 0; for (const [tag, d0, d1, n0] of zones) { const ids = at(tag);
      for (let n = 0, tries = 0; n < n0 && tries < 200; tries++) { const i = ids[Math.floor(R() * ids.length)], sd = R() < 0.5 ? -1 : 1, d = t.w[i] + d0 + R() * (d1 - d0), B = t.bin[i], q = t.pos[i], x = q.x + B.x * sd * d, z = q.z + B.z * sd * d;
        if (seaD(x, z) < 40) continue; const y = hAt(x, z), r = 14 + R() * 34, hh = 25 + R() * 90; if (!okS(v3(x, y + hh / 2, z), Math.max(r * 1.3, hh / 2), 10)) continue; n++; id++;
        const pts = [], rad = [], jt = []; for (let k = 0; k <= 7; k++) { const u = k / 7; pts.push(v3(x + Math.sin(u * 3 + id) * r * 0.2, y - 8 + (hh + 8) * u, z + Math.cos(u * 2 + id) * r * 0.2)); rad.push(r * (1.5 - 1.3 * u ** 0.8) * (k === 7 ? 0.25 : 1)); jt.push(0.24); }
        rock.M = [0, 0.8, 0, 0]; rockTube(rock, pts, rad, jt, 9, 3000 + id, RK); } } }
  items.push({ mesh: gfx.mesh(rock.build()), prog: 'c17snow', uniforms: LANDU, visible: true, cast: true, tag: 'rock' });
  { // serac clusters on the glacier valley of the descent, blocks of ice tumbling down its sides
    const DS = at('descent'); for (let n = 0, tries = 0; n < 40 && tries < 700; tries++) { const i = DS[Math.floor(R() * DS.length)], sd = R() < 0.5 ? -1 : 1, d = t.w[i] + 24 + R() * 160, B = t.bin[i], q = t.pos[i], x = q.x + B.x * sd * d, z = q.z + B.z * sd * d, y = hAt(x, z);
      const r = 4 + R() * 7, hh = 8 + R() * 18; if (!okS(v3(x, y + hh / 2, z), Math.max(r * 1.4, hh / 2), 5)) continue; n++;
      const pts = [], rad = [], jt = []; for (let k = 0; k <= 3; k++) { const u = k / 3; pts.push(v3(x + (R() - 0.5) * 2, y - 5 + (hh + 5) * u, z + (R() - 0.5) * 2)); rad.push(r * (1.15 - 0.35 * u)); jt.push(0.3); }
      ice.M = [1, 2.2, 0, 0.3]; rockTube(ice, pts, rad, jt, 4 + Math.floor(R() * 2), 1900 + n, [0.14, 0.42, 0.66, 0.5]); } }
  items.push({ mesh: gfx.mesh(ice.build()), prog: 'c17ice', visible: true, cast: true, tag: 'ice' });

  // ---------------------------------------------------------------- the panes of thin ice across the course
  const PANEKIND = { membrane: 0, ridge: 1, curtain: 2, icebridge: 3, spray: 4 };
  const panes = t.cryo.panes.map((pn, k) => { const i = pn.i, w = t.w[i], h = t.h[i], g = new Geo(), nx = 12, ny = 8, rows = [], jag = pn.kind === 'ridge' || pn.kind === 'curtain';
    for (let b = 0; b <= ny; b++) { const row = []; for (let a = 0; a <= nx; a++) { const fx2 = a / nx, fy = b / ny; let x = (pn.x0 + (pn.x1 - pn.x0) * fx2) * w, y = (pn.y0 + (pn.y1 - pn.y0) * fy) * h;
      if (jag && pn.kind === 'ridge' && b === ny) y -= 0.8 * (0.5 + 0.5 * Math.sin(a * 2.3 + k)); if (jag && pn.kind === 'curtain' && b === 0) y += 1.2 * (0.5 + 0.5 * Math.sin(a * 1.9 + k));
      const rim = pn.kind === 'spray' || pn.kind === 'icebridge' || pn.kind === 'ridge' ? 1 : Math.min(fx2, 1 - fx2, fy, 1 - fy) * 2.2; g.M = [PANEKIND[pn.kind] ?? 0, 0, 0, 0]; row.push(g.raw(P(t, i, x, y), t.tan[i], [1, 1, 1, clamp(rim, 0, 1)])); } rows.push(row); }
    for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) g.quad(rows[b][a], rows[b][a + 1], rows[b + 1][a + 1], rows[b + 1][a]);
    const it = { mesh: gfx.mesh(g.build()), prog: 'c17pane', blend: 'normal', layer: 2, uniforms: { uPaneA: 1 }, visible: true, tag: 'ice pane' }; items.push(it);
    const reg = pn.kind === 'spray' ? [-(w + 46), w + 46, -h - 30, h + 26] : pn.kind === 'icebridge' ? [-(w + 4.4), w + 4.4, pn.y0 * h, h + 9] : null;
    if (pn.kind === 'ridge') for (let q = 0; q < 26; q++) { const sd = q % 2 ? -1 : 1, r2 = 1.6 + R() * 2.2, x = sd * (w + r2 + 1.5 + Math.floor(q / 2) * 3.2 + R() * 2), base = P(t, i + Math.round((R() - 0.5) * 2), x, 0); base.y = 0; const hh = 2 + R() * (t.pos[i].y + pn.y1 * h - 1) * (1 - Math.floor(q / 2) / 16);
      const tilt = v3((R() - 0.5) * 0.8, 1, (R() - 0.5) * 0.8).normalize(); if (!okS(base.clone().addScaled(tilt, hh * 0.5), Math.max(r2, hh * 0.5), 0.5)) continue; ice.M = [0.8, 0, 0, 0.25]; rockTube(ice, [base.clone().addScaled(tilt, -1), base.clone().addScaled(tilt, hh)], [r2, r2 * 0.8], [0.3, 0.3], 4, 4600 + q + k * 50, [0.2, 0.5, 0.72, 0.5]); }
    if (reg) { const go = new Geo(), under = (x, y) => { const q = P(t, i, x, y); return q.y < hAt(q.x, q.z) - 1.5; };
      const ax = (lo, hi, a, b, n) => { const out = []; for (let k2 = 0; k2 <= n; k2++) { const v = lo + (hi - lo) * k2 / n; if (v > a && v < b) continue; out.push(v); } if (a > lo && a < hi) out.push(a); if (b > lo && b < hi) out.push(b); return [...new Set(out)].sort((u, v) => u - v); };
      const xs = ax(reg[0], reg[1], -w, w, 18), ys = ax(reg[2], reg[3], -h, h, 10), G = ys.map((y, b) => xs.map((x, a2) => { const ed = clamp(Math.min(a2 / (xs.length - 1), 1 - a2 / (xs.length - 1), b / (ys.length - 1), 1 - b / (ys.length - 1)) * 3 - 0.35 + 0.5 * Math.sin(a2 * 2.1 + b * 1.3), 0, 1);
        const inside = Math.abs(x) <= w + 1e-6 && y >= -h - 1e-6 && y <= h + 1e-6; go.M = [PANEKIND[pn.kind] ?? 0, 1, 0, 0]; return go.raw(P(t, i, x, y).addScaled(t.tan[i], inside ? 0 : 0.5 * Math.sin(a2 * 1.3 + b)), t.tan[i], [1, 1, 1, ed]); }));
      for (let b = 0; b < ys.length - 1; b++) for (let a2 = 0; a2 < xs.length - 1; a2++) { const xm = (xs[a2] + xs[a2 + 1]) / 2, ym = (ys[b] + ys[b + 1]) / 2; if (Math.abs(xm) < w && ym > -h && ym < h) continue; if (under(xm, ym)) continue; go.quad(G[b][a2], G[b][a2 + 1], G[b + 1][a2 + 1], G[b + 1][a2]); }
      items.push({ mesh: gfx.mesh(go.build()), prog: 'c17pane', blend: 'normal', layer: 2, uniforms: { uPaneA: 1 }, visible: true, tag: 'ice sheet' });
      if (pn.kind === 'icebridge') { ice.M = [1, 0, 0, 0.2]; const bp = []; for (let x = -(w + 14); x <= w + 14.01; x += 4) bp.push(P(t, i, x, h + 11)); rockTube(ice, bp, bp.map((_, q) => q === 0 || q === bp.length - 1 ? 4 : 2.6), bp.map(() => 0.12), 8, 4400 + k, [0.18, 0.48, 0.7, 0.3]); } }
    return { pn, it, last: -Infinity, c: P(t, i, (pn.x0 + pn.x1) / 2 * w, (pn.y0 + pn.y1) / 2 * h) }; });

  // ---------------------------------------------------------------- the station and the course's man-made obstacles
  const works = buildCryoStation(gfx, W, items);

  // ---------------------------------------------------------------- the course kit
  const mouthRun = ((TUN[0] - (mouthI - 1)) % N + N) % N, enclosed = i => !!t.tunnel[i] || ((i - (mouthI - 1)) % N + N) % N < mouthRun; // V27: from the cave mouth on, the ice is the corridor's wall (no energy field drawn over it)
  const hex = hexField(gfx, t, i => !enclosed(i), [0.5, 0.9, 1]);
  const gt = gates(gfx, t), pk = pickups(gfx, t), rg = routeGuides(gfx, t, { colL: [1, 0.62, 0.25], colR: [0.45, 0.85, 1], corners: i => enclosed(i) ? [] : [0, 1, 2, 3], open: i => !enclosed(i) });
  items.push(...hex.items, ...gt.items, ...pk.items, ...rg.items);

  // ---------------------------------------------------------------- the sky: a low sun in a deep blue polar sky, high
  // thin cloud, a ringed giant over the mountains; the whiteout's veil
  const U = { uCloud: [2600, 0.00022, 0.34, 0.0], uWind: [-0.0014, -0.0005, 0], uFlash: [0, 0, 0, 1], uCloudLo: [0.7, 0.75, 0.84], uCloudHi: [1.7, 1.6, 1.5], uGlow: [0.02, 0.02, 0.03], uCloud2: [1300, 0.0004, 0.12, 0], uWind2: [0, 0, 0], uScud: [0, 0, 0] };
  const domeIt = { mesh: gfx.mesh(domeGeo(64, 18).build()), prog: 'v9cloud', pos: new Vec3(), quat: new Quat(), scale: 26000, uniforms: U, blend: 'normal', layer: -1, visible: true }; items.push(domeIt);
  const VEIL = { uVeil: 0, uVeilCol: [0.8, 0.84, 0.9] };
  const veilIt = { mesh: gfx.mesh(domeGeo(32, 12).build()), prog: 'c17veil', pos: new Vec3(), quat: new Quat(), scale: 9000, uniforms: VEIL, blend: 'normal', layer: -1, visible: true }; items.push(veilIt);
  const BASE = { fog: 0.00012, fogCol: [0.6, 0.7, 0.84], sunCol: [3.0, 2.7, 2.3] };
  const env = { sunDir: v3(0.52, 0.33, -0.79).normalize(), sunCol: BASE.sunCol.slice(), fogCol: BASE.fogCol.slice(), fog: BASE.fog, fogH: [-40, 1100], sky: 'atmo', zen: [0.03, 0.11, 0.42], hor: [0.5, 0.64, 0.84],
    dirt: 0.2, streak: 0.35, flare: 0.7, envInt: 1.0, expo: 0.82, shafts: 0.35, reverb: 'open', nebA: [0.3, 0.4, 0.6], nebB: [0.4, 0.5, 0.7], nebC: [0.9, 0.95, 1], base: [0.02, 0.03, 0.05], neb: 0, seed: 7.3, sat: 1.04, lift: [0.004, 0.006, 0.012], gain: [0.98, 1.0, 1.03],
    planet: { dir: v3(-0.62, 0.26, 0.74), dist: 34000, r: 2600, type: 2, tilt: 18, bright: 0.65, a: [0.84, 0.86, 0.9], b: [0.6, 0.64, 0.7], c: [0.96, 0.97, 0.99], atmo: [0.7, 0.8, 1] } };
  items.push(...planetItems(gfx, env, t.def.seed));
  items.push(...late);

  // ---------------------------------------------------------------- the course's parts, named on the first lap
  const notes = [['station', 'Frostgate Station'], ['frozen', 'The Frozen Sea'], ['snout', 'The Calving Front'], ['tunnel', 'Under the Glacier'], ['crevasse', 'The Great Crevasse'], ['icefall', 'The Icefall'], ['storm', 'Whiteout · crosswinds'], ['falls', 'The Frozen Falls'], ['descent', 'The Glacier Valley']].map(([tag, text]) => ({ i: at(tag)[0], text }));
  let lastTi = -1; const notice = me => { if (!me || me.wrecked || me.lap > 1) return null; const ti = me.ti, prev = lastTi; lastTi = ti; if (prev < 0 || ti === prev) return null;
    for (const n of notes) if (n.i > prev && n.i <= ti && ti - prev < 40) return { text: n.text, style: '', dur: 1.8 }; return null; };

  // ---------------------------------------------------------------- per frame: the weather where the camera is (fog,
  // the sun dimmed, the veil, blowing snow), the panes, the cracks in the sea ice, the tunnel's glow, beacons
  const fr = new Frustum(); let camI = 0, camD = 0, lastCamI = -1, veilK = 0;
  const flakes = []; for (let k = 0; k < 520; k++) flakes.push({ o: v3(R() * 160, R() * 70, R() * 160), s: 0.06 + R() * 0.1 });
  const cracks = []; const crackKeys = ['uCk0', 'uCk1', 'uCk2', 'uCk3', 'uCk4', 'uCk5']; const lastCrack = new Map();
  release(ch, ice, obs, rock);
  return { items, env, notice,
    cull(cam) { fr.set(cam, gfx); works.cull(fr); },
    hexState: me => { hex.state.ship.copy(me ? me.ship.pos : v3(0, 0, 0)); return hex.state; }, hexHit: (p, time) => hex.hit(p, time),
    // the wind across the course where the player is, for the HUD: signed speed (+: toward the ship's right), 0..1 strength
    wind(me, race) { if (!me || !race) return null; const w = windAt(t, me.ti, race.time), mx = t.cryo.speed[me.ti]; return mx > 0.5 ? { w, k: Math.min(1, Math.abs(w) / 48) } : null; }, // V20: the gauge's full scale at the plateau's new peak
    light(me) { if (!me || !enclosed(me.ti ?? 0)) return null; const i = me.ti, p = P(t, i, 0, t.h[i] * 0.4); return { pos: p, col: [0.7, 1.3, 2.0], range: 60 }; },
    update(dt, time, race, fx, cam, me) {
      gt.update(race, time); pk.update(dt, time, fx); rg.update(fx, cam, race, time); works.update(dt, time, fx, cam, race);
      const c = cam.pos; domeIt.pos.set(c.x, 0, c.z); veilIt.pos.copy(c);
      // the weather at the camera's place on the course
      { // the course sample nearest the camera: near the last one, else searched along the whole course (a cut, a respawn)
        let best = camI, bd = Infinity; const near = i => { const q = t.pos[t.wrapIdx(i)], d = (q.x - c.x) ** 2 + (q.y - c.y) ** 2 + (q.z - c.z) ** 2; if (d < bd) { bd = d; best = t.wrapIdx(i); } };
        for (let o = -30; o <= 30; o++) near(camI + o); if (bd > 150 * 150) { for (let i = 0; i < N; i += 4) near(i); for (let o = -4; o <= 4; o++) near(best + o); } camI = best; camD = Math.sqrt(bd); }
      const vis = camD < 450 ? t.cryo.vis[camI] : 0; if (lastCamI < 0 || Math.abs(t.deltaS(camI * t.D, lastCamI * t.D)) > 160) veilK = vis; else veilK += (vis - veilK) * Math.min(1, dt * 1.5); lastCamI = camI;
      const k = veilK, kk = Math.pow(k, 1.3);
      env.fog = BASE.fog + (0.0062 - BASE.fog) * kk;
      for (let a = 0; a < 3; a++) { env.fogCol[a] = BASE.fogCol[a] + ([0.74, 0.78, 0.84][a] - BASE.fogCol[a]) * k; env.sunCol[a] = BASE.sunCol[a] * (1 - 0.55 * k); }
      VEIL.uVeil = 0.97 * k; VEIL.uVeilCol = env.fogCol;
      // blowing snow: flakes fixed in the moving air, wrapping round the camera; denser in the storm, a few in any wind
      const wind = t.cryo.speed[camI] * 0.8, wx = t.cryo.dirX[camI] * wind, wz = t.cryo.dirZ[camI] * wind, dens = Math.max(k, Math.min(0.25, wind / 40));
      if (dens > 0.02) { const n = Math.round(flakes.length * dens), sv = me ? me.ship.vel : v3(0, 0, 0), rx = wx - sv.x, ry = -2 - sv.y, rz = wz - sv.z, rl = Math.hypot(rx, ry, rz) || 1, len = Math.min(3.2, rl * 0.02);
        for (let m = 0; m < n; m++) { const f = flakes[m], px = ((f.o.x + wx * time - c.x) % 160 + 240) % 160 - 80, py = ((f.o.y - 2 * time - c.y) % 70 + 105) % 70 - 35, pz = ((f.o.z + wz * time - c.z) % 160 + 240) % 160 - 80;
          fx.bbNorm.add(c.x + px, c.y + py, c.z + pz, f.s, 1.6, 1.65, 1.75, 0.55 * Math.min(1, Math.hypot(px, pz) / 6), rx / rl, ry / rl, rz / rl, len); } }
      // the panes: drawn while intact, gone when broken (shards fly), fading in as they freeze over again
      if (race && race.cryo) for (let k2 = 0; k2 < panes.length; k2++) { const p = panes[k2], br = race.cryo.broken[k2], age = race.time - br;
        if (br !== p.last) { p.last = br; if (br > -1e9 && p.c.dist(c) < 900) { const B2 = t.bin[p.pn.i], N2 = t.nrm[p.pn.i], w = t.w[p.pn.i], h = t.h[p.pn.i];
          for (let q = 0; q < 70; q++) { const lx = (p.pn.x0 + (p.pn.x1 - p.pn.x0) * Math.random()) * w, ly = (p.pn.y0 + (p.pn.y1 - p.pn.y0) * Math.random()) * h, sp = P(t, p.pn.i, lx, ly), T2 = t.tan[p.pn.i];
            fx.spawn(sp.x, sp.y, sp.z, T2.x * 40 + (Math.random() - 0.5) * 24 + B2.x * 0, T2.y * 40 + (Math.random() - 0.5) * 18, T2.z * 40 + (Math.random() - 0.5) * 24, 1.4 + Math.random(), 0.35 + Math.random() * 0.5, 0.1, 1.5, 1.7, 1.9, 0.9, false, 0.8, 0, 12); void N2; }
          fx.ring(p.c, 1, 30, 0.45, [1.2, 1.6, 2.0, 0.6]); } }
        const intact = paneIntact(race, k2); p.it.visible = intact || age > CRYO.refreeze - 2; p.it.uniforms.uPaneA = intact ? 1 : clamp((age - (CRYO.refreeze - 2)) / 2, 0, 1) * 0.7; }
      // fresh cracks in the sea ice where ships skim it low
      if (race) for (const r of race.racers) { if (r.wrecked || r.ly > -t.h[r.ti] * 0.45 || tagAt(r.ti) !== 'frozen') continue; const last = lastCrack.get(r.id) ?? -99; if (time - last < 0.9) continue; lastCrack.set(r.id, time);
        cracks.push([r.ship.pos.x, r.ship.pos.z, time, 0.7 + 0.3 * Math.random()]); if (cracks.length > 6) cracks.shift(); }
      for (let q = 0; q < 6; q++) SEAU[crackKeys[q]] = cracks[q] || [0, 0, -99, 0];
      for (const l of tunLit) if (l.dist(c) < 500) fx.bbAdd.add(l.x, l.y, l.z, 9, 0.12, 0.35, 0.6, 0.35);
      for (const b of beacons) { const on = 0.5 + 0.5 * Math.sin(time * 5); fx.bbAdd.add(b.x, b.y, b.z, 2.4 + 2 * k, 3, 0.25, 0.1, 0.5 + 0.5 * on); }
    } };
}
