// GALACTIC RUSH V16 — Eden Prime, the garden world. The course leaves Aurelia, a city of pale marble, gold domes and
// gardens on the shore of a lake; skims the lake past the pillars of a drowned temple; climbs a river valley between
// wooded hills and rock spires, under a natural arch; crosses a side gorge on a stone viaduct; climbs a ledge round the
// plunge pool of the Great Falls and flies through a second waterfall pouring over the tunnel's mouth; bores through the mountain in a lit
// tunnel; sweeps over the highland meadows past standing stones with snowy peaks beyond; winds down terraced gardens
// and vineyards past a hill town; crosses the plain under an aqueduct and returns to the city over its river through
// the city gate. Every solid thing inside the racing corridor is drawn exactly where it collides (the course data's
// obstacles, src/sim/tracks-v16.js); the falling water across the course is soft and only bursts into spray.
// The land (src/render/courses/edenkit.js shaders) is one heightfield round the course and a far field to 13 km; the
// city and the works of the countryside are built in edencity.js, the woods, orchards and gardens in edenflora.js.
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo, QX, QY } from '../geo.js';
import { Chunks, ribbon, fq, P, hexField, gates, pickups, routeGuides, planetItems, v3 } from './common.js';
import { Frustum } from '../lod.js';
import { ensurePrograms, Clearance, domeGeo, fbm2, ridged2 } from './v9kit.js';
import { ensureV10Programs } from './v10kit.js';
import { release } from './v11kit.js';
import { ensureEdenPrograms, ensureFall21, rockTube } from './edenkit.js';
import { buildEdenWorks } from './edencity.js';
import { buildEdenFlora } from './edenflora.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (e0, e1, x) => { const u = clamp((x - e0) / (e1 - e0), 0, 1); return u * u * (3 - 2 * u); };
const rect = (x, z, x0, x1, z0, z1, e) => smooth(x0 - e, x0 + e, x) * smooth(x1 + e, x1 - e, x) * smooth(z0 - e, z0 + e, z) * smooth(z1 + e, z1 - e, z);
const ridge = (x, z, ax, az, bx, bz, w) => { const ux = bx - ax, uz = bz - az, s = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz), 0, 1), d = Math.hypot(x - ax - ux * s, z - az - uz * s); return Math.exp(-(d / w) * (d / w)); };
const cone = (x, z, px, pz, r) => { const d = Math.hypot(x - px, z - pz) / r; return d < 1 ? (1 - d * d) * (1 - d * d) : 0; };

// ---------------------------------------------------------------- the lie of the land (a function of the plan alone,
// shared by the near and the far field): plains round the city and down the plain to the south-east, wooded hills, the
// highland plateau, the mountain over the tunnel with its north cliff (the Great Falls), the ranges to the north and
// east and the great snowy ranges on the horizon, the lake's bowl
export const EDEN = {
  pool: { x: 1250, z: 1962, r: 64, y: 30.6 },
  lip: { x: 1255, z: 1874 },
  // rivers: plan points [x, z, surface height, half-width]; the main river from the Great Falls' pool down the valley
  // to the lake, the gorge stream under the viaduct, and the Aurel from the lake round the city and away to the east
  rivers: [
    { id: 'main', bank: 0.3, pts: [[1212, 1958, 30.2, 14], [1150, 1938, 29.4, 15], [1080, 1926, 28.6, 16], [1012, 1915, 27.6, 18], [950, 1872, 26, 18], [890, 1790, 24, 19], [838, 1700, 21.5, 20], [790, 1610, 18.5, 20], [730, 1520, 14.5, 21], [668, 1440, 10, 22], [612, 1368, 5.5, 23], [566, 1312, 2, 26], [522, 1262, 0.15, 30], [470, 1220, 0, 34]] },
    { id: 'gorge', bank: 0.95, pts: [[1092, 2700, 150, 6], [1084, 2560, 112, 6], [1076, 2440, 84, 7], [1062, 2320, 62, 8], [1051, 2205, 44, 9], [1043, 2098, 32, 10], [1030, 2000, 29, 11], [1015, 1925, 27.8, 12]] },
    { id: 'aurel', bank: 0.2, quay: true, pts: [[-300, 860, 0, 24], [-345, 760, -0.05, 22], [-398, 560, -0.1, 22], [-420, 330, -0.15, 22], [-405, 100, -0.2, 22], [-362, -120, -0.25, 22], [-262, -300, -0.3, 22], [-122, -372, -0.35, 22], [0, -378, -0.4, 22], [150, -398, -0.45, 22], [300, -432, -0.5, 22], [470, -505, -0.6, 22], [640, -580, -0.7, 22], [900, -662, -0.9, 24], [1300, -762, -1.2, 26], [1800, -880, -1.6, 28], [2500, -1010, -2.2, 30], [3400, -1150, -3, 32]] },
  ],
};
export const cityM = (x, z) => rect(x, z, -560, 600, -590, 640, 130);
const cliffZ = x => 1878 + 22 * Math.sin(x / 47) + 14 * Math.sin(x / 19 + 1) + 18 * (ridged2(x / 60, 3.7, 7, 3) - 0.5) - 26 * Math.exp(-(((x - 1255) / 34) ** 2)); // a notch where the Great Falls pour
export const inMassif = (x, z) => x > 1120 && x < 1530 && z < cliffZ(x) + 6; // south of the Great Falls' cliff line: no basin or river cuts into it
// the lake: an oval with a long bay to the north-west and a smaller one to the west, its shore wandering
export const lakeE = (x, z) => { const e = (Math.hypot((x - 30) / 500, (z - 1135) / 445) - 1) * 445, b1 = (Math.hypot((x + 330) / 300, (z - 1560) / 170) - 1) * 170, b2 = (Math.hypot((x + 470) / 170, (z - 1010) / 120) - 1) * 120;
  const k = 60, m = Math.min(e, b1, b2), sm = -k * Math.log(Math.exp(-(e - m) / k) + Math.exp(-(b1 - m) / k) + Math.exp(-(b2 - m) / k)) + m; return sm + 46 * (fbm2(x / 240 + 7, z / 240 - 3, 41, 3) - 0.5) + 18 * (fbm2(x / 70, z / 70, 47, 2) - 0.5); };
// the lake's bowl: its bed, a gentle shore rising faster further out (a quay of 6 m in the city)
const lakeCap = (le, cm) => le < 0 ? -(2 + Math.min(24, -le * 0.085)) : cm > 0.5 ? 0.5 + Math.min(le * 3, 6) + Math.max(0, le - 2) * 0.075 : 0.5 + le * 0.075 + Math.max(0, le - 150) ** 2 * 0.0016;
export function naturalBase(x, z) {
  const hw = 1 - Math.max(cityM(x, z), rect(x, z, 160, 1300, -1050, 120, 260) * 0.92, rect(x, z, -300, 420, -1200, -560, 200) * 0.8); // hilliness: none on the plains
  let h = 7 + 9 * fbm2(x / 650 + 3, z / 650 - 2, 3, 4);
  h += hw * (26 + 150 * fbm2(x / 760 + 11, z / 760 + 5, 7, 5) * (0.6 + 0.6 * fbm2(x / 2400, z / 2400, 13, 2)));
  h += 34 * smooth(250, 1300, x) * rect(x, z, 150, 1500, -1050, 160, 220); // the plain rises gently toward the terraced hills
  // the highland plateau, its south-west edge the terraced slope
  const pl = rect(x, z, 1440, 2800, 330, 1540, 240); h = h * (1 - pl) + (192 + 14 * fbm2(x / 300 + 5, z / 300, 17, 3)) * pl;
  // the mountain over the tunnel: a peak, its shoulders, cut off on the north by the cliff the Great Falls pour over
  const nz = cliffZ(x), cw2 = 18 + 75 * (1 - Math.exp(-(((x - 1255) / 70) ** 2))), cx2 = smooth(1060, 1170, x) * smooth(1590, 1480, x), cut = 1 - cx2 * (1 - smooth(nz + cw2, nz - cw2, z)); // sheer where the falls pour, a steep slope elsewhere; fading out at both ends
  const mA = (430 * cone(x, z, 1400, 1680, 560) + 210 * ridge(x, z, 1170, 1880, 1760, 1430, 190) + 120 * cone(x, z, 1560, 1450, 300)) * (0.78 + 0.42 * ridged2(x / 360, z / 360, 21, 5));
  // behind the cliff a shelf at about 330 m (the stream runs across it to the falls' lip), the peak rising beyond it
  const shelf = 330 + 18 * (fbm2(x / 120, z / 120, 11, 3) - 0.5) + Math.max(0, nz - z - 130) * 1.5, mA2 = cx2 > 0 ? mA * (1 - cx2) + Math.min(mA + 175, shelf) * cx2 - 175 * cx2 : mA;
  if (mA2 > 1) h = Math.max(h, (175 + mA2 + 30 * (ridged2(x / 45, z / 45, 9, 3) - 0.5) * (1 - cut) * 4 * cut) * cut + h * (1 - cut)); // the face: ledges and gullies
  // a spur east of the climb to the tunnel (it carries the fall across the course), and the ranges north and east
  h = Math.max(h, 150 + 260 * ridge(x, z, 1475, 1890, 1600, 2260, 75) * (0.85 + 0.3 * ridged2(x / 160, z / 160, 3, 4)));
  const rB = ridge(x, z, -900, 2750, 2700, 2950, 430), rC = ridge(x, z, 2520, -500, 2850, 2500, 380);
  if (rB > 0.02) h = Math.max(h, 170 + 900 * rB * (0.55 + 0.6 * ridged2(x / 520 + 3, z / 520, 31, 5)));
  if (rC > 0.02) h = Math.max(h, 190 + 1250 * rC * (0.55 + 0.6 * ridged2(x / 560, z / 560 + 7, 33, 5)));
  // the great ranges on the horizon (beyond the near field)
  const dc = Math.hypot(x - 850, z - 700); if (dc > 3600) h = Math.max(h, 200 + 2200 * smooth(3600, 9500, dc) * (0.35 + 0.75 * ridged2(x / 1400 + 9, z / 1400, 51, 5)));
  return h;
}
// the pool basin below the falls, the city's level ground, the lake's bowl (exact at every point: the quays are sharp)
export function finishLand(h, x, z, le) {
  { const d = Math.hypot(x - EDEN.pool.x, z - EDEN.pool.z); if (d < 420 && !inMassif(x, z)) h = Math.min(h, 31 + Math.max(0, d - 58) * 0.55 + Math.max(0, d - 300) * 2); }
  const cm = cityM(x, z); if (cm > 0) h = h * (1 - cm) + (6 + 1.2 * (0.5 + 0.3 * Math.sin(x / 61) * Math.sin(z / 47))) * cm;
  if (le < 1400) h = Math.min(h, lakeCap(le, cm));
  return h;
}
export const natural = (x, z) => finishLand(naturalBase(x, z), x, z, lakeE(x, z));


export function buildEden(gfx, t) {
  ensurePrograms(gfx); ensureV10Programs(gfx); ensureEdenPrograms(gfx);
  const rng = makeRng(t.def.seed * 37 + 11), R = () => rng(), items = [], late = [], N = t.N, clear = new Clearance(t);
  const at = tag => t.tags.get(tag) || [], tagAt = i => t.def.path.segs[t.segIdx[i]].tag || '';
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9; for (const p of t.pos) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const okS = (p, r, m = 4) => clear.sphere(p, r, m);
  const nearI = p => { let b = 0, bd = 1e18; for (let i = 0; i < N; i += 2) { const q = t.pos[i], d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };

  // ---------------------------------------------------------------- water: rivers as polylines, the lake, the pool
  const rivers = EDEN.rivers.map(r => ({ ...r, P: r.pts.map(([x, z, y, w]) => ({ x, z, y, w })) }));
  // nearest river to a plan point: distance beyond its half-width, surface height, half-width, flow direction, bank slope
  const SEGS = []; for (const Rv of rivers) for (let k = 0; k < Rv.P.length - 1; k++) { const a = Rv.P[k], b = Rv.P[k + 1], m = Math.max(a.w, b.w); SEGS.push({ Rv, a, b, x0: Math.min(a.x, b.x) - m, x1: Math.max(a.x, b.x) + m, z0: Math.min(a.z, b.z) - m, z1: Math.max(a.z, b.z) + m }); }
  const riverAt = (x, z) => { let best = 1e9, y = 0, w = 0, dx = 1, dz = 0, bank = 0.3, id = '';
    for (const S of SEGS) { if (x < S.x0 - best || x > S.x1 + best || z < S.z0 - best || z > S.z1 + best) continue; const Rv = S.Rv, a = S.a, b = S.b, ux = b.x - a.x, uz = b.z - a.z, L2 = ux * ux + uz * uz, s = clamp(((x - a.x) * ux + (z - a.z) * uz) / L2, 0, 1);
      const ww = a.w + (b.w - a.w) * s, d = Math.hypot(x - a.x - ux * s, z - a.z - uz * s) - ww; if (d < best) { best = d; y = a.y + (b.y - a.y) * s; w = ww; const L = Math.sqrt(L2); dx = ux / L; dz = uz / L; bank = Rv.bank; id = Rv.id; } }
    return { d: best, y, w, dx, dz, bank, id }; };
  // the lake: its bowl, widened along the course so that the corridor runs over open water past the temple
  const STRIP = []; for (let i = at('lake')[0] + 6; i < at('lake')[at('lake').length - 1] - 8; i += 2) STRIP.push(i);

  // ---------------------------------------------------------------- the land near the course: a heightfield, 12 m cells
  const SP = 12, X0 = Math.floor((minX - 1150) / SP) * SP, X1 = Math.ceil((maxX + 1150) / SP) * SP, Z0 = Math.floor((minZ - 1150) / SP) * SP, Z1 = Math.ceil((maxZ + 1150) / SP) * SP;
  const NX = (X1 - X0) / SP + 1, NZ = (Z1 - Z0) / SP + 1, H = new Float32Array(NX * NZ), LK = new Float32Array(NX * NZ).fill(1e9), RV = new Float32Array(NX * NZ), RVY = new Float32Array(NX * NZ);
  // smooth fields cached on a 24 m grid over the near field (the land's base relief, the lake's outline, the noise that
  // decides woods, fields, gardens, snow and grass tint, the terraces' zone); exact beyond it
  const C24 = 24, cX0 = X0 - C24, cZ0 = Z0 - C24, cn = Math.ceil((X1 - X0) / C24) + 3, cm2 = Math.ceil((Z1 - Z0) / C24) + 3;
  const field = fn => { const A = new Float32Array(cn * cm2); for (let j = 0; j < cm2; j++) for (let i = 0; i < cn; i++) A[j * cn + i] = fn(cX0 + i * C24, cZ0 + j * C24); return A; };
  const cached = (A, fn) => (x, z) => { const fi = (x - cX0) / C24, fj = (z - cZ0) / C24; if (fi < 0 || fj < 0 || fi >= cn - 1 || fj >= cm2 - 1) return fn(x, z); const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j, k = j * cn + i; return A[k] * (1 - u) * (1 - v) + A[k + 1] * u * (1 - v) + A[k + cn] * (1 - u) * v + A[k + cn + 1] * u * v; };
  const nBase = cached(field(naturalBase), naturalBase), nLE = cached(field(lakeE), lakeE);
  const fForest = (x, z) => fbm2(x / 420 + 4, z / 420 - 8, 71, 4), fFields = (x, z) => fbm2(x / 260 + 2, z / 260, 61, 3), fPark = (x, z) => fbm2(x / 140 + 1, z / 140, 93, 3), fSnow = (x, z) => fbm2(x / 180, z / 180, 81, 3), fTint = (x, z) => fbm2(x / 90, z / 90, 91, 3);
  const nForest = cached(field(fForest), fForest), nFields = cached(field(fFields), fFields), nPark = cached(field(fPark), fPark), nSnow = cached(field(fSnow), fSnow), nTint = cached(field(fTint), fTint);
  const TERS = at('terraces').filter((_, k) => k % 4 === 0).map(i => t.pos[i]), terExact = (x, z) => { let d = 1e9; for (const p of TERS) d = Math.min(d, Math.hypot(x - p.x, z - p.z)); return 1 - smooth(260, 420, d); };
  const terZone = cached(field(terExact), terExact);
  // the lake strip: distance from the corridor's centre line over the water section, per cell
  for (const i of STRIP) { const p = t.pos[i], r = 130, i0 = Math.max(0, Math.floor((p.x - r - X0) / SP)), i1 = Math.min(NX - 1, Math.ceil((p.x + r - X0) / SP)), j0 = Math.max(0, Math.floor((p.z - r - Z0) / SP)), j1 = Math.min(NZ - 1, Math.ceil((p.z + r - Z0) / SP));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const d = Math.hypot(X0 + k * SP - p.x, Z0 + j * SP - p.z) - t.w[i] - 34, m = j * NX + k; if (d < LK[m]) LK[m] = d; } }
  for (let j = 0; j < NZ; j++) for (let k = 0; k < NX; k++) { const x = X0 + k * SP, z = Z0 + j * SP, m = j * NX + k, ls = LK[m] + 22 * (fbm2(x / 160, z / 160, 43, 3) - 0.5), le = lakeE(x, z), lk = Math.min(le, ls);
    const le2 = nLE(x, z), lk2 = Math.min(le2, ls); let h = finishLand(nBase(x, z), x, z, le2); if (ls < 260) h = Math.min(h, lakeCap(lk2, cityM(x, z))); LK[m] = lk2;
    // rivers: a bed below the surface, banks rising at the river's own slope
    const rv = riverAt(x, z); RV[m] = rv.d; RVY[m] = rv.y;
    if (rv.d < 1400 && !inMassif(x, z)) h = Math.min(h, rv.d < 0 ? rv.y - 1.2 - 2.2 * Math.min(1, -rv.d / Math.max(4, rv.w * 0.5)) : rv.y + 0.6 + (rv.id === 'aurel' ? Math.min(rv.d * 3, 6.5) + Math.max(0, rv.d - 3) * rv.bank : rv.d * rv.bank) + Math.max(0, rv.d - 220) ** 2 * 0.0018);
    H[m] = h; }
  // the corridor holds the ground down (except in the tunnel): each course sample lowers the cells in its own slab to
  // below the corridor's lowest corner, the ground rising with distance (steeply on the climb to the falls and at the
  // portal, gently in the open)
  const KS = { start: 0.4, city: 0.4, final: 0.4, lake: 0.35, valley: 0.6, bridge: 0.55, falls: 2.4, portal: 2.2, highlands: 0.35, terraces: 0.35, descent: 0.45 };
  // the ground's limit at distance d from the corridor's centre line: steep sections rise steeply for 60 m (a ledge, a cut), then at most 0.9
  const limAt = (low, d, w, k) => d < w + 14 ? low : low + Math.min(d - w - 14, 60) * k + Math.max(0, d - w - 74) * Math.min(k, 0.9);
  const lowOf = i => t.pos[i].y - t.h[i] * Math.cos(t.bank[i]) - t.w[i] * Math.abs(Math.sin(t.bank[i])) - 7;
  // far from the corridor: the same rule on a 48 m grid out to 2.4 km (the lowest over the samples), faded in from 100 m
  const CG = 48, cnx = Math.ceil((X1 - X0) / CG) + 1, cnz = Math.ceil((Z1 - Z0) / CG) + 1, CAP = new Float32Array(cnx * cnz).fill(1e9), CDc = new Float32Array(cnx * cnz).fill(1e9);
  for (let i = 0; i < N; i += 4) { if (t.tunnel[i]) continue; const p = t.pos[i], w = t.w[i], k = KS[tagAt(i)] ?? 0.5, low = lowOf(i), r = Math.min(1900, (1500 - low) / Math.min(k, 0.9) + w + 14);
    const a0 = Math.max(0, Math.floor((p.x - r - X0) / CG)), a1 = Math.min(cnx - 1, Math.ceil((p.x + r - X0) / CG)), b0 = Math.max(0, Math.floor((p.z - r - Z0) / CG)), b1 = Math.min(cnz - 1, Math.ceil((p.z + r - Z0) / CG));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const d = Math.hypot(X0 + a * CG - p.x, Z0 + b * CG - p.z), m = b * cnx + a, lim = limAt(low, d, w, k); if (lim < CAP[m]) CAP[m] = lim; if (d < CDc[m]) CDc[m] = d; } }
  const CDt = new Float32Array(cnx * cnz).fill(1e9); // distance to the tunnel: over the mountain the cap gives way to the mountain itself
  for (let i = 0; i < N; i += 4) { if (!t.tunnel[i]) continue; const p = t.pos[i], r = 900, a0 = Math.max(0, Math.floor((p.x - r - X0) / CG)), a1 = Math.min(cnx - 1, Math.ceil((p.x + r - X0) / CG)), b0 = Math.max(0, Math.floor((p.z - r - Z0) / CG)), b1 = Math.min(cnz - 1, Math.ceil((p.z + r - Z0) / CG));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const d = Math.hypot(X0 + a * CG - p.x, Z0 + b * CG - p.z), m = b * cnx + a; if (d < CDt[m]) CDt[m] = d; } }
  const coarse = (A, x, z) => { const fi = clamp((x - X0) / CG, 0, cnx - 1.001), fj = clamp((z - Z0) / CG, 0, cnz - 1.001), i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j; return A[j * cnx + i] * (1 - u) * (1 - v) + A[j * cnx + i + 1] * u * (1 - v) + A[(j + 1) * cnx + i] * (1 - u) * v + A[(j + 1) * cnx + i + 1] * u * v; };
  for (let j = 0; j < NZ; j++) for (let k = 0; k < NX; k++) { const x = X0 + k * SP, z = Z0 + j * SP, dc = coarse(CDc, x, z); if (dc < 90) continue; const dt = coarse(CDt, x, z); if (dt < dc - 60) continue; const m = j * NX + k, c = coarse(CAP, x, z) + Math.max(0, 160 - dc) * 3 + (1 - smooth(-60, 60, dt - dc)) * 800; if (c < H[m]) H[m] = c; }
  // near the corridor, exactly: each course sample lowers the cells in its own slab to below the corridor's lowest
  // corner, the ground rising with distance (steeply on the climb to the falls and at the portal, gently in the open)
  for (let i = 0; i < N; i++) { if (t.tunnel[i]) continue;
    const p = t.pos[i], T = t.tan[i], th = Math.hypot(T.x, T.z) || 1, tx = T.x / th, tz = T.z / th, w = t.w[i], k = KS[tagAt(i)] ?? 0.5, low = lowOf(i), reach = w + 14 + 150;
    const i0 = Math.max(0, Math.floor((p.x - reach - X0) / SP)), i1 = Math.min(NX - 1, Math.ceil((p.x + reach - X0) / SP)), j0 = Math.max(0, Math.floor((p.z - reach - Z0) / SP)), j1 = Math.min(NZ - 1, Math.ceil((p.z + reach - Z0) / SP));
    for (let jj = j0; jj <= j1; jj++) for (let ii = i0; ii <= i1; ii++) { const dx = X0 + ii * SP - p.x, dz = Z0 + jj * SP - p.z, al = dx * tx + dz * tz; if (al > SP || al < -SP) continue;
      const dl = Math.abs(dx * tz - dz * tx); if (dl > reach) continue; const lim = limAt(low, dl, w, k), m = jj * NX + ii; if (lim < H[m]) H[m] = lim; } }
  // the terraced slope: flats with risers between them, 6 m apart, where the plateau falls toward the plain (after the
  // corridor's own rule, so they run right up to it; a step only ever lowers the ground)
  for (let j = 0; j < NZ; j++) for (let k = 0; k < NX; k++) { const x = X0 + k * SP, z = Z0 + j * SP; if (x < 1050 || x > 1900 || z < -250 || z > 650) continue; const m = j * NX + k, h = H[m];
    if (h < 55 || h > 205) continue; const tz = terZone(x, z); if (tz <= 0) continue; const st = 8, f = h / st, q = st * Math.floor(f) + st * Math.min(f - Math.floor(f), smooth(0.78, 1, f - Math.floor(f))); H[m] = h + (q - h) * tz; }
  // over the tunnel the mountain stays above the bore (raised where it would come within 16 m of the roof)
  const TUN = at('tunnel'), mouths = [{ i: TUN[0], dir: 1 }, { i: TUN[TUN.length - 1], dir: -1 }];
  for (let n = 7; n < TUN.length - 7; n++) { const i = TUN[n], p = t.pos[i], T = t.tan[i], th = Math.hypot(T.x, T.z), tx = T.x / th, tz = T.z / th, w = t.w[i], roof = p.y + t.h[i], r = w + 90;
    const i0 = Math.max(0, Math.floor((p.x - r - X0) / SP)), i1 = Math.min(NX - 1, Math.ceil((p.x + r - X0) / SP)), j0 = Math.max(0, Math.floor((p.z - r - Z0) / SP)), j1 = Math.min(NZ - 1, Math.ceil((p.z + r - Z0) / SP));
    for (let jj = j0; jj <= j1; jj++) for (let ii = i0; ii <= i1; ii++) { const dx = X0 + ii * SP - p.x, dz = Z0 + jj * SP - p.z, al = dx * tx + dz * tz; if (al > SP || al < -SP) continue;
      const dl = Math.abs(dx * tz - dz * tx), lim = roof + 16 + (n < 14 || n > TUN.length - 15 ? 10 : 0) - Math.max(0, dl - w - 12) * 0.55, m = jj * NX + ii; if (lim > H[m]) H[m] = lim; } }
  // at each mouth the portal's stone block (edencity.js) stands where the ground turns from below the corridor to over
  // it: the cells under the block drop into a pit the block hides
  const mouthFrame = mo => { const i = mo.i, T = t.tan[i], th = Math.hypot(T.x, T.z); return { i, p: t.pos[i], tx: T.x / th * mo.dir, tz: T.z / th * mo.dir, w: t.w[i], h: t.h[i] }; };
  const MOUTHS = mouths.map(mouthFrame);
  for (const M of MOUTHS) { const top = M.p.y + M.h + 22; for (let jj = 0; jj < NZ; jj++) for (let ii = 0; ii < NX; ii++) { const dx = X0 + ii * SP - M.p.x, dz = Z0 + jj * SP - M.p.z; if (Math.abs(dx) > 200 || Math.abs(dz) > 200) continue;
    const al = dx * M.tx + dz * M.tz, dl = Math.abs(dx * M.tz - dz * M.tx); if (al < -6 || al > 110 || dl < M.w + 20 || dl > M.w + 110) continue; const lim = top - Math.max(0, dl - M.w - 46) * 1.3 - Math.max(0, al - 58) * 1.3, m = jj * NX + ii; if (lim > H[m]) H[m] = lim; } }
  // the land's mesh leaves a hole under each portal block (its triangles with a corner in the band are not drawn): the
  // ground there turns from below the corridor to over the bore, and only the block may stand where it does
  const DROP = new Uint8Array(NX * NZ);
  for (const M of MOUTHS) for (let jj = 0; jj < NZ; jj++) for (let ii = 0; ii < NX; ii++) { const dx = X0 + ii * SP - M.p.x, dz = Z0 + jj * SP - M.p.z; if (Math.abs(dx) > 160 || Math.abs(dz) > 160) continue;
    const al = dx * M.tx + dz * M.tz, dl = Math.abs(dx * M.tz - dz * M.tx); if (al > 10 && al < 38 && dl < M.w + 22) DROP[jj * NX + ii] = 1; }
  // steep faces away from the corridor and the tunnel: gullies and buttresses (the ground only ever drops)
  { const G2 = new Float32Array(H.length); for (let j = 1; j < NZ - 1; j++) for (let k = 1; k < NX - 1; k++) { const m = j * NX + k; G2[m] = Math.hypot(H[m + 1] - H[m - 1], H[m + NX] - H[m - NX]) / (2 * SP); }
    for (let j = 1; j < NZ - 1; j++) for (let k = 1; k < NX - 1; k++) { const m = j * NX + k, g = G2[m]; if (g < 0.8) continue; const x = X0 + k * SP, z = Z0 + j * SP, dc = coarse(CDc, x, z), dt = coarse(CDt, x, z); if (dc < 70 || dt < 70) continue;
      H[m] -= 16 * ridged2(x / 34, z / 34, 19, 3) * smooth(0.8, 1.8, g) * smooth(70, 130, Math.min(dc, dt)); } }
  const hAt = (x, z) => { const fi = (x - X0) / SP, fj = (z - Z0) / SP; if (fi < 0 || fj < 0 || fi >= NX - 1 || fj >= NZ - 1) return natural(x, z); const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j, A = H[j * NX + i], B = H[j * NX + i + 1], C = H[(j + 1) * NX + i], D = H[(j + 1) * NX + i + 1]; return A + (B - A) * u + (C - A) * v + (A - B - C + D) * u * v; };
  // V22: the waterfall over the tunnel's mouth (built with the other falls below). Its lip is the top of the cliff above
  // the mouth; its arc is set so that the water crosses the corridor's centre line at the soft zone the simulation has
  // (tracks-v16.js). Where the land stands above the water's arc (the slope beside the lip, a buttress of the face), it
  // is cut back at least 5 m behind the water: the fall pours from a notch in the cliff top and clears the face all the way down.
  const FALL22 = (() => { const s = t.soft.find(z => z.kind === 'spray'); if (!s) return null; const i = s.i, c = t.pos[i], T = t.tan[i], out = v3(-T.x, 0, -T.z).normalize(), side = v3(-out.z, 0, out.x);
    let lip = null; for (let d = 2; d < 120; d += 1) { const x = c.x - out.x * d, z = c.z - out.z * d, y = hAt(x, z); if (y > c.y + 60) { const y2 = hAt(x - out.x * 4, z - out.z * 4); if (y2 - y < 6) { lip = v3(x, y + 1.2, z); break; } } }
    if (!lip) lip = c.clone().addScaled(out, -24).add(v3(0, 80, 0));
    const toC = Math.hypot(c.x - lip.x, c.z - lip.z), v0 = toC / Math.sqrt(2 * Math.max(1, lip.y - c.y) / 9.8), w = t.w[i], w0 = 2 * w + 26, w1 = 2 * w + 52;
    const ground = hAt(lip.x + out.x * (v0 * 5.5), lip.z + out.z * (v0 * 5.5)), drop = lip.y - ground - 0.5, tf = Math.sqrt(2 * drop / 9.8);
    for (let j = 0; j < NZ; j++) for (let k = 0; k < NX; k++) { const x = X0 + k * SP, z = Z0 + j * SP, dx = x - lip.x, dz = z - lip.z; if (Math.abs(dx) > 160 || Math.abs(dz) > 160) continue;
      const d = dx * out.x + dz * out.z, sl = Math.abs(dx * side.x + dz * side.z); if (d < -3 || d > v0 * tf + 6) continue;
      const tt = Math.max(0, d) / v0, u = Math.min(1, tt / tf), t5 = (Math.max(0, d) + 5) / v0, ys = lip.y - 4.9 * t5 * t5, half = (w0 + (w1 - w0) * Math.pow(u, 0.7)) * 1.16 / 2 + 6; // ys: the water 5 m further out (its inner layer runs 2 m nearer the cliff)
      if (sl > half || ys < lip.y - drop + 12) continue; const lim = d < 0 ? lip.y - 2.5 : ys - 1, m = j * NX + k; if (H[m] > lim) H[m] = lim; }
    return { i, lip, out, v0, w, w0, w1, drop }; })();
  const lakeAt = (x, z) => { const fi = clamp((x - X0) / SP, 0, NX - 1), fj = clamp((z - Z0) / SP, 0, NZ - 1); return LK[Math.round(fj) * NX + Math.round(fi)]; };
  const waterAt = (x, z) => { const fi = (x - X0) / SP, fj = (z - Z0) / SP, pd = Math.hypot(x - EDEN.pool.x, z - EDEN.pool.z) - EDEN.pool.r; // nearest open water: distance (negative over it) and its surface
    if (fi >= 0 && fj >= 0 && fi <= NX - 1 && fj <= NZ - 1) { const m = Math.round(fj) * NX + Math.round(fi), lk = LK[m], rd = RV[m]; if (pd < lk && pd < rd) return { d: pd, y: EDEN.pool.y }; return lk < rd ? { d: lk, y: 0 } : { d: rd, y: RVY[m] }; }
    const lk = lakeAt(x, z), rv = riverAt(x, z);
    if (pd < lk && pd < rv.d) return { d: pd, y: EDEN.pool.y }; return lk < rv.d ? { d: lk, y: 0 } : { d: rv.d, y: rv.y }; };

  // ---------------------------------------------------------------- what grows where (shared with edenflora.js): woods in
  // patches on the hills, thinning on the plains and gone from the city, the fields and the high mountains
  const W = { hAt, natural, riverAt, lakeAt, waterAt, cityM, terZone, clear, okS, nearI, t, rng: R, at, tagAt, minX, maxX, minZ, maxZ, cx, cz, MOUTHS, EDEN };
  const fields = (x, z) => rect(x, z, 160, 1320, -1000, 120, 120) * (1 - cityM(x, z)) * smooth(0.45, 0.6, nFields(x, z) + 0.25);
  W.park = (x, z) => nPark(x, z) > 0.55;
  W.fields = fields;
  W.forest = (x, z, h, slope) => { if (h < 1.5 || h > 760 || slope > 0.72) return 0; const c = cityM(x, z); if (c > 0.6) return 0;
    const f = smooth(0.42, 0.6, nForest(x, z) + 0.18 * (1 - rect(x, z, 160, 1320, -1000, 120, 260)) - 0.25 * fields(x, z)) * (1 - smooth(640, 760, h)) * (1 - c);
    return f * (1 - terZone(x, z) * 0.85); };

  // ---------------------------------------------------------------- the land's mesh: chunks of 36 x 36 cells
  const snowAt = (x, z, y) => smooth(470, 610, y + 70 * (nSnow(x, z) - 0.5));
  const vattr = (x, z, y, nx, ny, nz) => { const slope = 1 - ny, wa = waterAt(x, z), cm = cityM(x, z), fo = W.forest(x, z, y, slope), tz = terZone(x, z), fl = fields(x, z);
    const hi = smooth(150, 200, y), alp = smooth(330, 520, y), g0 = nTint(x, z);
    let c = [0.17 + 0.05 * g0, 0.33 + 0.04 * g0, 0.07 + 0.02 * g0]; // lowland grass
    c = c.map((v, k) => v + ([0.1, 0.04, 0.03][k] - [0, 0, 0][k]) * hi * 0.9); c = c.map((v, k) => v * (1 - alp) + [0.24, 0.29, 0.13][k] * alp);
    c = c.map((v, k) => v * (1 - fo * 0.55) + [0.09, 0.17, 0.05][k] * fo * 0.55);
    let lu = 0; if (cm > 0.55) lu = W.park(x, z) || Math.abs(x) < 34 ? 0.75 : 1; else if (tz > 0.5 && y > 60 && y < 205) lu = 0.25; else if (fl > 0.5) lu = 0.5;
    const shore = wa.d < 30 ? (1 - smooth(0.6, 3.4, y - wa.y)) * (1 - smooth(10, 30, wa.d)) : 0;
    const rock = clamp(smooth(240, 460, y) * 0.5 + (W.mountain ? 0 : 0), 0, 1);
    return { c: [...c, 1], m: [snowAt(x, z, y), shore, lu, rock] }; };
  W.vattr = vattr;
  const CS = 36, landItems = [];
  for (let cj = 0; cj < NZ - 1; cj += CS) for (let ci = 0; ci < NX - 1; ci += CS) {
    const ni = Math.min(CS, NX - 1 - ci) + 1, nj = Math.min(CS, NZ - 1 - cj) + 1, n = ni * nj, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 4), mat = new Float32Array(n * 4), idx = [];
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], v = 0;
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++, v++) { const gi = ci + i, gj = cj + j, k = gj * NX + gi, x = X0 + gi * SP, z = Z0 + gj * SP, y = H[k];
      const hx = H[gj * NX + Math.min(NX - 1, gi + 1)] - H[gj * NX + Math.max(0, gi - 1)], hz = H[Math.min(NZ - 1, gj + 1) * NX + gi] - H[Math.max(0, gj - 1) * NX + gi], nl = Math.hypot(hx, 2 * SP, hz);
      const a = vattr(x, z, y, -hx / nl, 2 * SP / nl, -hz / nl);
      pos.set([x, y, z], v * 3); nor.set([-hx / nl, 2 * SP / nl, -hz / nl], v * 3); col.set(a.c, v * 4); mat.set(a.m, v * 4);
      lo = [Math.min(lo[0], x), Math.min(lo[1], y), Math.min(lo[2], z)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y), Math.max(hi[2], z)]; }
    for (let j = 0; j < nj - 1; j++) for (let i = 0; i < ni - 1; i++) { const a = j * ni + i, b = a + 1, c = a + ni, d = c + 1, g0 = (cj + j) * NX + ci + i; if (DROP[g0] || DROP[g0 + 1] || DROP[g0 + NX] || DROP[g0 + NX + 1]) continue; idx.push(a, c, d, a, d, b); }
    const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], r = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
    landItems.push({ mesh: gfx.mesh({ pos, nor, col, mat, idx: new Uint32Array(idx) }), prog: 'e16ground', visible: true, cast: true, bs: { x: c[0], y: c[1], z: c[2], r }, tag: 'land' });
  }
  // the far field: the same land to 13 km, coarse, dropped below the near field where they overlap
  { const FS = 150, RR = 13000, n = Math.floor(2 * RR / FS) + 1, x0 = cx - RR, z0 = cz - RR, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), col = new Float32Array(n * n * 4), mat = new Float32Array(n * n * 4), Hf = new Float32Array(n * n), idx = [];
    const inNear = (x, z) => x > X0 + SP && x < X1 - SP && z > Z0 + SP && z < Z1 - SP;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i * FS, z = z0 + j * FS, h = natural(x, z); Hf[j * n + i] = inNear(x, z) ? Math.min(h, hAt(x, z)) - 30 : h; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i * FS, z = z0 + j * FS, k = j * n + i, y = Hf[k], hx = Hf[j * n + Math.min(n - 1, i + 1)] - Hf[j * n + Math.max(0, i - 1)], hz = Hf[Math.min(n - 1, j + 1) * n + i] - Hf[Math.max(0, j - 1) * n + i], nl = Math.hypot(hx, 2 * FS, hz);
      const a = vattr(x, z, y, -hx / nl, 2 * FS / nl, -hz / nl); pos.set([x, y, z], k * 3); nor.set([-hx / nl, 2 * FS / nl, -hz / nl], k * 3); col.set(a.c, k * 4); a.m[2] = a.m[2] === 1 ? 0.75 : a.m[2]; mat.set(a.m, k * 4); }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const xm = x0 + (i + 0.5) * FS, zm = z0 + (j + 0.5) * FS; if (xm > X0 + FS && xm < X1 - FS && zm > Z0 + FS && zm < Z1 - FS) continue; const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, d, a, d, b); }
    late.push({ mesh: gfx.mesh({ pos, nor, col, mat, idx: new Uint32Array(idx) }), prog: 'e16ground', visible: true, tag: 'far land' });
    // the far field's lowlands sit at the lake's level beyond the hills: a sheet of water there
  }
  items.push(...landItems);

  // ---------------------------------------------------------------- water surfaces
  const water = new Geo(); water.M = [0, 0, 0, 0];
  const WCOL = [0.07, 0.22, 0.2];
  { // the lake: a grid at the water line wherever the bed is under it
    const L = 6, nx = Math.ceil((X1 - X0) / (SP * L)), nz = Math.ceil((Z1 - Z0) / (SP * L)); void nx; void nz;
    const S2 = SP * 2, ix0 = Math.floor((-700 - X0) / S2), ix1 = Math.ceil((800 - X0) / S2), jz0 = Math.floor((560 - Z0) / S2), jz1 = Math.ceil((1720 - Z0) / S2), id = new Map();
    const vert = (a, b) => { const k = a + ',' + b; if (id.has(k)) return id.get(k); const x = X0 + a * S2, z = Z0 + b * S2, d = Math.max(0, -hAt(x, z)), lk = lakeAt(x, z);
      water.M = [0, 0.3, 0.2, 1 - smooth(-160, -4, lk)]; const v = water.raw(v3(x, 0, z), v3(0, 1, 0), [...WCOL, Math.min(1, d / 20)]); id.set(k, v); return v; };
    for (let b = jz0; b < jz1; b++) for (let a = ix0; a < ix1; a++) { const xs = [X0 + a * S2, X0 + (a + 1) * S2], zs = [Z0 + b * S2, Z0 + (b + 1) * S2];
      let wet = false; for (const x of xs) for (const z of zs) if (hAt(x, z) < 0.3 && lakeAt(x, z) < 40) wet = true; if (!wet) continue;
      water.quad(vert(a, b), vert(a, b + 1), vert(a + 1, b + 1), vert(a + 1, b)); } }
  // rivers: ribbons at their surface, the flow carried in the material
  for (const Rv of rivers) { const pts = []; for (let k = 0; k < Rv.P.length - 1; k++) { const a = Rv.P[k], b = Rv.P[k + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 10)); for (let s = 0; s < n; s++) { const u = s / n; pts.push({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: a.y + (b.y - a.y) * u, w: a.w + (b.w - a.w) * u }); } }
    pts.push(Rv.P[Rv.P.length - 1]); let prev = null;
    for (let k = 0; k < pts.length; k++) { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, p = pts[k], drop = Math.max(0, a.y - b.y) / L;
      const sp = Rv.id === 'aurel' ? 0.6 : 1.2 + Math.min(14, drop * 220), nxp = -dz / L, nzp = dx / L, ww = p.w + 3; water.M = [sp, dx / L, dz / L, 1];
      const y = p.y + (Rv.id === 'main' && p.y < 0.2 ? 0.02 : 0);
      const i0 = water.raw(v3(p.x + nxp * ww, y, p.z + nzp * ww), v3(0, 1, 0), [...WCOL, 0.12]), i1 = water.raw(v3(p.x - nxp * ww, y, p.z - nzp * ww), v3(0, 1, 0), [...WCOL, 0.12]);
      if (prev) water.quad(prev[0], i0, i1, prev[1]); prev = [i0, i1]; } }
  { // the pool under the falls, churned by them
    const Pl = EDEN.pool, rows = []; for (let j = 0; j <= 6; j++) { const rr = (Pl.r + 10) * j / 6, row = []; for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI * 2, x = Pl.x + Math.cos(a) * rr, z = Pl.z + Math.sin(a) * rr, dl = Math.hypot(x - EDEN.lip.x, z - (EDEN.lip.z + 40));
      water.M = [Math.max(0.3, 4 - dl * 0.12), Math.cos(a), Math.sin(a), 0.8]; row.push(water.raw(v3(x, Pl.y, z), v3(0, 1, 0), [...WCOL, 0.6 - j * 0.07])); } rows.push(row); }
    for (let j = 0; j < 6; j++) for (let k = 0; k < 40; k++) water.quad(rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]); }
  const WU = { uBank: [0.07, 0.15, 0.05], uDeepW: [0.015, 0.06, 0.09] };
  { const b = water.bounds(); items.push({ mesh: gfx.mesh(water.build()), prog: 'e16water', visible: true, uniforms: WU, bs: { x: b.c.x, y: b.c.y, z: b.c.z, r: b.r }, tag: 'water' }); }

  // ---------------------------------------------------------------- waterfalls: the Great Falls, the fall across the
  // course, and cascades on the gorge stream
  const falls = new Geo(), mists = [], sprays = [];
  // a sheet from a lip falling in a parabola: top centre, outward direction (plan), width at the top and bottom,
  // height, outward speed; several layers for depth
  const sheet = (top, out, w0, w1, drop, v0, layers = 2, thick = 0.6, seedK = 0, rowStep = 9, cols = 8) => { const o = new Vec3(out.x, 0, out.z).normalize(), side = v3(-o.z, 0, o.x), n = Math.max(8, Math.ceil(drop / rowStep)), tf = Math.sqrt(2 * drop / 9.8);
    // the water clears the face by at least 5 m: where the face leans out further than its arc, it slides down the face
    const face = y => { let d = 0; for (; d < 220; d += 2) { const p = top.clone().addScaled(o, d); if (hAt(p.x, p.z) < y - 1) break; } return d; };
    for (let L = 0; L < layers; L++) { const off = (L - (layers - 1) / 2) * 1.6, rows = [], wv = 1 + L * 0.08;
      for (let s = 0; s <= n; s++) { const u = s / n, tt = u * tf, dy = 0.5 * 9.8 * tt * tt, ox = Math.max(v0 * tt, face(top.y - dy) + 5) + off * (0.3 + u), w = (w0 + (w1 - w0) * Math.pow(u, 0.7)) * wv, row = [], c = top.clone().addScaled(o, ox); c.y -= dy;
        const vel = new Vec3(o.x * v0, -9.8 * tt, o.z * v0).normalize(), nn = new Vec3().crossVectors(side, vel).normalize();
        for (let m = 0; m <= cols; m++) { const f = m / cols, e = Math.sin(Math.PI * f), bul = e * w * 0.05 * (1 + u); falls.M = [f, dy, 14 + u * 22 + L * 3, thick * (1 - L * 0.4)];
          const pp = c.clone().addScaled(side, (f - 0.5) * w).addScaled(o, bul * (L % 2 ? -1 : 1)); row.push(falls.raw(pp, nn, [1, w, 1, Math.pow(e, 0.6) * (0.9 - L * 0.15)])); }
        rows.push(row); }
      for (let s = 0; s < n; s++) for (let m = 0; m < cols; m++) falls.quad(rows[s][m], rows[s][m + 1], rows[s + 1][m + 1], rows[s + 1][m]); } };
  { // the Great Falls: over the mountain's north cliff into the pool, nearly 300 m
    const lx = EDEN.lip.x, lz = EDEN.lip.z; let top = null; for (let z = lz - 30; z < lz + 40; z += 2) { const y = hAt(lx, z); if (y > 250) top = v3(lx, y + 1.5, z); } if (!top) top = v3(lx, 300, lz);
    W.fallTop = top.clone(); const drop = top.y - EDEN.pool.y; sheet(top, v3(0.05, 0, 1), 46, 84, drop, 6.5, 3, 0.9);
    const base = v3(lx + 2, EDEN.pool.y, top.z + Math.max(6.5 * Math.sqrt(2 * drop / 9.8), 30)); W.fallBase = base; mists.push({ p: base, s: 1, big: true });
    // the stream that feeds it across the mountain top
    const pts = []; for (let k = 0; k <= 14; k++) { const z = top.z - 6 - k * 28, x = lx + 40 * Math.sin(k * 0.45) * (k / 14); pts.push(v3(x, hAt(x, z) + 0.8, z)); }
    let prev = null; for (let k = 0; k < pts.length; k++) { const p = pts[k], a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], dx = a.x - b.x, dz = a.z - b.z, L = Math.hypot(dx, dz) || 1; water.M = [6, dx / L, dz / L, 1];
      const ww = 9 - k * 0.3, i0 = water.raw(v3(p.x - dz / L * ww, p.y, p.z + dx / L * ww), v3(0, 1, 0), [...WCOL, 0.08]), i1 = water.raw(v3(p.x + dz / L * ww, p.y, p.z - dx / L * ww), v3(0, 1, 0), [...WCOL, 0.08]); if (prev) water.quad(prev[0], i0, i1, prev[1]); prev = [i0, i1]; }
    void prev; }
  // V22: the fall across the course is a real waterfall: a mountain stream pours over the cliff above the tunnel's
  // mouth and falls 150 m to the valley floor; the course flies through its sheet just before the tunnel. Its arc is
  // set so that the water crosses the corridor's centre line exactly at the soft zone the simulation has (tracks-v16.js)
  const softFx = [];
  for (const s of t.soft) { const { i, lip, out, v0, w, w0, w1, drop } = FALL22; // the lip, its arc and its width: worked out with the land, above
    sheet(lip, out, w0, w1, drop, v0, 3, 0.9, 0, 2.5, 28); // finely divided: the course flies right through it
    const tB = Math.sqrt(2 * drop / 9.8), base = v3(lip.x + out.x * v0 * tB, lip.y - drop - 0.5, lip.z + out.z * v0 * tB);
    W.archAt = { i, top: lip.clone(), base, v0 }; mists.push({ p: base, s: 0.9 }); softFx.push({ s, done: new Set() });
    // the stream that feeds it, down the mountain's slope to the lip
    const pts = []; for (let k = 0; k <= 10; k++) { const d = k * 14, x = lip.x - out.x * d + Math.sin(k * 0.7) * 6 * (k / 10), z = lip.z - out.z * d; pts.push(v3(x, (k ? hAt(x, z) : lip.y - 1.2) + 0.7, z)); }
    let prev = null; for (let k = 0; k < pts.length; k++) { const p = pts[k], a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], dx = a.x - b.x, dz = a.z - b.z, L = Math.hypot(dx, dz) || 1; water.M = [8, dx / L, dz / L, 1];
      const ww = w + 13 - k * 1.6, i0 = water.raw(v3(p.x - dz / L * ww, p.y, p.z + dx / L * ww), v3(0, 1, 0), [...WCOL, 0.1]), i1 = water.raw(v3(p.x + dz / L * ww, p.y, p.z - dx / L * ww), v3(0, 1, 0), [...WCOL, 0.1]); if (prev) water.quad(prev[0], i0, i1, prev[1]); prev = [i0, i1]; } }
  // cascades on the gorge stream where it steps down
  { const G = rivers.find(r => r.id === 'gorge').P; for (let k = 0; k < 4; k++) { const a = G[k], b = G[k + 1], d = a.y - b.y; if (d < 18) continue; const top = v3((a.x + b.x) / 2, (a.y + b.y) / 2 + d * 0.22, (a.z + b.z) / 2);
      sheet(top, v3(b.x - a.x, 0, b.z - a.z), a.w * 1.4, a.w * 2, d * 0.44, 2.5, 1, 0.5); mists.push({ p: v3(top.x, top.y - d * 0.44, top.z), s: 0.35 }); } }
  ensureFall21(gfx); items.push({ mesh: gfx.mesh(falls.build()), prog: 'e21fall', blend: 'normal', layer: 2, visible: true, tag: 'falls' }); // V21: falling water (edenkit.js)
  // a rainbow in the spray of the Great Falls, seen from the viaduct and the climb
  { const g = new Geo(), c = W.fallBase.clone().add(v3(-40, -20, 70)), fwd = v3(-0.62, 0, 0.78).normalize(), sd = v3(-fwd.z, 0, fwd.x), RB = 150, rows = [];
    for (const [r, al] of [[RB, 0], [RB * 1.09, 1]]) { const row = []; for (let k = 0; k <= 40; k++) { const a = 0.15 + k / 40 * (Math.PI - 0.3), p = c.clone().addScaled(sd, Math.cos(a) * r); p.y += Math.sin(a) * r; g.M = [Math.min(1, Math.sin(a) * 2.2) * 0.9, 0, 0, 0]; row.push(g.raw(p, fwd, [1, 1, 1, al])); } rows.push(row); }
    for (let k = 0; k < 40; k++) g.quad(rows[0][k], rows[1][k], rows[1][k + 1], rows[0][k + 1]);
    items.push({ mesh: gfx.mesh(g.build()), prog: 'e16bow', blend: 'add', layer: 3, visible: true, uniforms: { uBowI: 0.22 }, tag: 'rainbow' }); }

  // ---------------------------------------------------------------- the tunnel: a bore lined with pale stone panels
  // exactly on the corridor's walls, a band of light along each wall and lamps in the vault
  const ch = new Chunks(t, 64), tunLit = [];
  { const tun = i => !!t.tunnel[i] || (MOUTHS.some(M => { const d = t.deltaS(M.i * t.D, i * t.D) * (M.i === TUN[0] ? -1 : 1); return d > 0 && d < 12; }));
    const PAN = [0.8, 0.8, 0.78, 0], FLOOR = [0.26, 0.27, 0.29, 0];
    for (let c = 0; c < N; c += 64) { const i1 = Math.min(N, c + 64), g = ch.get(c, 'bore'); g.M = [0, 0.6, 0.1, 0];
      ribbon(g, t, i => [t.w[i], -t.h[i]], i => [-t.w[i], -t.h[i]], FLOOR, c, i1, 1, tun);
      g.M = [0, 0.6, 1.901, 0]; ribbon(g, t, i => [-t.w[i], t.h[i]], i => [t.w[i], t.h[i]], PAN, c, i1, 1, tun);
      ribbon(g, t, i => [-t.w[i], -t.h[i]], i => [-t.w[i], t.h[i]], PAN, c, i1, 1, tun); ribbon(g, t, i => [t.w[i], t.h[i]], i => [t.w[i], -t.h[i]], PAN, c, i1, 1, tun); }
    for (let i = 0; i < N; i++) { if (!tun(i)) continue; const q = fq(t, i), w = t.w[i], h = t.h[i], gl = ch.get(i, 'boreLit'), i2 = t.wrapIdx(i + 1); gl.M = [0, 0.4, 5.1, 0];
      for (const s of [-1, 1]) { const a = P(t, i, s * (w + 0.06), h * 0.45), b = P(t, i2, s * (w + 0.06), h * 0.45), m = new Vec3().lerpVectors(a, b, 0.5); gl.at(m.x, m.y, m.z, q).box(0.12, 0.5, a.dist(b) + 0.05, [0.75, 0.9, 1, 1]); }
      if (i % 4 === 0) { for (const s of [-0.55, 0.55]) { const lp = P(t, i, s * w, h + 0.08); gl.at(lp.x, lp.y, lp.z, q).box(1.6, 0.12, 3.2, [1, 0.94, 0.82, 1]); } if (i % 16 === 0) tunLit.push(P(t, i, 0, h - 1)); }
    }
    items.push(...ch.items(gfx, 'bore', { prog: 'e16stone', cast: false, tag: 'tunnel' }), ...ch.items(gfx, 'boreLit', { prog: 'e16stone', tag: 'tunnel lights' })); }

  // ---------------------------------------------------------------- the course's obstacles, drawn where they collide
  // (columns and pillars of stone, rock spires and standing stones, the rock arch, the viaduct's lintels, the tunnel's
  // ribs, the sky bridge, the statue column and the aqueduct pier are built with the works in edencity.js; rock here)
  const rocks = new Geo(); rocks.M = [0, 0.9, 1, 14]; // layered rock (the base PBR program's rock formation family)
  const rockCol = (seed, k) => { const v = 0.82 + 0.3 * ((Math.sin(seed * 7.1 + k * 1.93) * 43758.5) % 1 + 1) % 1; return [0.46 * v, 0.43 * v, 0.38 * v, 0]; };
  for (const o of t.obstacles) {
    if (o.kind === 'spire' || o.kind === 'menhir') { // a column of rock along the corridor's up axis (the vbeam's line), its radius within 4 % of the collision radius in the corridor
      const i = o.i, up = t.nrm[i].clone(), base = P(t, i, o.x, 0), h = t.h[i], s0 = (Math.min(hAt(base.x, base.z), base.y - h) - base.y) / up.y - 5, s1 = h + (o.kind === 'spire' ? 12 + R() * 8 : 7 + R() * 4), pts = [], rad = [], jit = [];
      for (let s = s0; s <= s1 + 0.01; s += 3) { const inC = s > -h - 1.5 && s < h + 1.5, u = (s - s0) / (s1 - s0); pts.push(base.clone().addScaled(up, Math.min(s, s1)));
        rad.push(inC ? o.r * 0.99 : s < -h ? o.r * (1 + Math.min(o.kind === 'spire' ? 2.4 : 0.9, (-h - 1.5 - s) * (o.kind === 'spire' ? 0.16 : 0.06))) : o.r * (1 - 0.45 * Math.max(0, (s - h - 1.5) / (s1 - h)) ** 1.5));
        jit.push(inC ? 0.035 : 0.12); void u; }
      rockTube(rocks, pts, rad, jit, o.kind === 'spire' ? 11 : 9, i, j => rockCol(i, j >> 1));
      if (o.kind === 'spire') { const top = pts[pts.length - 1]; rockTube(rocks, [top.clone(), top.clone().add(v3(0, 2.5, 0))], [o.r * 0.7, 0.4], [0.2, 0.1], 7, i + 5, [0.28, 0.33, 0.18, 0]); } }
    else if (o.kind === 'rockarch') { // a natural stone bridge: straight along the obstacle's line through the corridor (radius within 4 %), curving down outside it into two massive legs
      const i = o.i, w = t.w[i], pts = [], rad = [], jit = [];
      const foot = s => { const p = P(t, i, s * (w + 24), 0); p.y = hAt(p.x, p.z) - 6; return p; };
      const path = [[-1, 'foot'], [-(w + 17), o.y + 2], [-(w + 9), o.y + 3], [-(w + 2), o.y]]; for (let x = -w + 2; x <= w - 2; x += 4) path.push([x, o.y]); path.push([w + 2, o.y], [w + 9, o.y + 3], [w + 17, o.y + 2], [1, 'foot']);
      for (const [x, y] of path) { if (y === 'foot') { pts.push(foot(x)); rad.push(10); jit.push(0.15); continue; } pts.push(P(t, i, x, y)); const inC = Math.abs(x) <= w + 2.5; rad.push(inC ? o.r * 0.99 : 5 + (Math.abs(x) - w) * 0.25); jit.push(inC ? 0.035 : 0.14); }
      rockTube(rocks, pts, rad, jit, 14, i, j => rockCol(i, j)); }
  }
  for (const o of t.obstacles.filter(o => o.kind === 'spire')) for (let k = 0; k < 4; k++) { const sd = Math.sign(o.x), p = P(t, o.i + Math.round((k - 1.5) * 5), o.x + sd * (14 + k * 7 + R() * 5), 0), y = hAt(p.x, p.z), r = 3 + R() * 4, hh = 16 + R() * 26; if (!okS(v3(p.x, y + hh / 2, p.z), Math.max(r * 1.6, hh / 2), 3)) continue;
    const pts = [], rad = [], jit = []; for (let m = 0; m <= 7; m++) { const u = m / 7; pts.push(v3(p.x, y - 5 + (hh + 5) * u, p.z)); rad.push(r * (1.8 - 1.2 * u)); jit.push(0.2); } rockTube(rocks, pts, rad, jit, 9, o.i * 7 + k, j => rockCol(o.i + k, j)); }
  // buttresses and fallen blocks of rock along the foot of the Great Falls' cliff, breaking up its face
  for (let n = 0; n < 26; n++) { const x = 1130 + R() * 380, nzx = 1878 + 22 * Math.sin(x / 47) + 14 * Math.sin(x / 19 + 1), z = nzx + 10 + R() * 40, y = hAt(x, z), r = 10 + R() * 18, hh = 40 + R() * 150 * Math.exp(-(((x - 1255) / 160) ** 2));
    if (Math.abs(x - EDEN.lip.x) < 40 || Math.hypot(x - EDEN.pool.x, z - EDEN.pool.z) < EDEN.pool.r + r || !okS(v3(x, y + hh / 2, z), Math.max(r, hh / 2), 6)) continue; const pts = [], rad = [], jit = [];
    for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push(v3(x + Math.sin(u * 2 + n) * r * 0.2, y - 8 + (hh + 8) * u, z - u * r * 0.6)); rad.push(r * (1.3 - 0.7 * u)); jit.push(0.22); }
    rockTube(rocks, pts, rad, jit, 11, 700 + n, j => rockCol(700 + n, j)); }
  // a few crags and spires in the valley beyond the corridor
  { const VAL = at('valley'); for (let n = 0; n < 14; n++) { const i = VAL[Math.floor(R() * VAL.length)], s = R() < 0.5 ? -1 : 1, d = t.w[i] + 70 + R() * 240, B = t.bin[i], p = t.pos[i], x = p.x + B.x * s * d, z = p.z + B.z * s * d, y = hAt(x, z), r = 7 + R() * 8, hh = 22 + R() * 40;
      if (waterAt(x, z).d < r + 6 || !okS(v3(x, y + hh / 2, z), Math.max(r * 1.6, hh / 2), 4)) continue; const pts = [], rad = [], jit = [];
      for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push(v3(x + Math.sin(u * 3 + n) * r * 0.15, y - 6 + (hh + 6) * u, z + Math.cos(u * 2 + n) * r * 0.15)); rad.push(r * (1.5 - 0.9 * u) * (u > 0.95 ? 0.6 : 1)); jit.push(0.18); }
      rockTube(rocks, pts, rad, jit, 10, 900 + n, j => rockCol(900 + n, j)); } }
  items.push({ mesh: gfx.mesh(rocks.build()), prog: 'pbrRock', visible: true, cast: true, tag: 'rocks' });

  // ---------------------------------------------------------------- the city, the works of the countryside, the woods
  const works = buildEdenWorks(gfx, W, items);
  const flora = buildEdenFlora(gfx, W, items);

  // ---------------------------------------------------------------- the course kit
  const enclosed = i => !!t.tunnel[i] || MOUTHS.some(M => { const d = t.deltaS(M.i * t.D, i * t.D) * (M.i === TUN[0] ? -1 : 1); return d > -1 && d < 13; });
  const hex = hexField(gfx, t, i => !enclosed(i), [0.4, 0.95, 1]);
  const gt = gates(gfx, t), pk = pickups(gfx, t), rg = routeGuides(gfx, t, { colL: [1, 0.85, 0.42], colR: [0.55, 1, 0.82], corners: i => enclosed(i) ? [] : [0, 1, 2, 3], open: i => !enclosed(i) });
  items.push(...hex.items, ...gt.items, ...pk.items, ...rg.items);

  // ---------------------------------------------------------------- the sky: fair-weather cumulus over a bright blue sky,
  // a ringed giant low in the north
  const U = { uCloud: [2400, 0.00028, 0.56, 0.08], uWind: [0.0016, 0.0008, 0], uFlash: [0, 0, 0, 1], uCloudLo: [0.55, 0.6, 0.7], uCloudHi: [1.6, 1.58, 1.52], uGlow: [0.03, 0.03, 0.035], uCloud2: [1200, 0.0004, 0.2, 0], uWind2: [0, 0, 0], uScud: [0, 0, 0] };
  const domeIt = { mesh: gfx.mesh(domeGeo(64, 18).build()), prog: 'v9cloud', pos: new Vec3(), quat: new Quat(), scale: 26000, uniforms: U, blend: 'normal', layer: -1, visible: true }; items.push(domeIt);
  const env = { sunDir: v3(-0.68, 0.6, -0.3).normalize(), sunCol: [2.7, 2.58, 2.32], fogCol: [0.42, 0.52, 0.66], fog: 0.00015, fogH: [-40, 900], sky: 'atmo', zen: [0.09, 0.25, 0.58], hor: [0.6, 0.72, 0.86],
    dirt: 0.25, streak: 0.35, flare: 0.6, envInt: 1.0, expo: 1.0, shafts: 0.45, reverb: 'open', nebA: [0.3, 0.4, 0.6], nebB: [0.4, 0.5, 0.7], nebC: [0.9, 0.95, 1], base: [0.02, 0.03, 0.05], neb: 0, seed: 6.1, sat: 1.08, lift: [0.004, 0.006, 0.01], gain: [1.0, 1.0, 0.98],
    planet: { dir: v3(0.16, 0.36, 0.92), dist: 34000, r: 2300, type: 2, tilt: 22, bright: 0.6, a: [0.86, 0.86, 0.84], b: [0.62, 0.64, 0.66], c: [0.97, 0.97, 0.98], atmo: [0.7, 0.8, 1] } };
  items.push(...planetItems(gfx, env, t.def.seed));
  items.push(...late);

  // ---------------------------------------------------------------- the course's parts, named on the first lap
  const notes = [['city', 'The City of Aurelia'], ['lake', 'Mirror Lake'], ['valley', 'The Green Valley'], ['bridge', 'The Gorge Viaduct'], ['falls', 'The Great Falls'], ['tunnel', 'The Mountain Tunnel'], ['highlands', 'The Highland Meadows'], ['terraces', 'The Terraced Gardens'], ['descent', 'The Aqueduct Plain']].map(([tag, text]) => ({ i: at(tag)[0], text }));
  let lastTi = -1; const notice = me => { if (!me || me.wrecked || me.lap > 1) return null; const ti = me.ti, prev = lastTi; lastTi = ti; if (prev < 0 || ti === prev) return null;
    for (const n of notes) if (n.i > prev && n.i <= ti && ti - prev < 40) return { text: n.text, style: '', dur: 1.8 }; return null; };

  // ---------------------------------------------------------------- per frame: mist and spray at the falls, the curtain
  // bursting round ships that fly through it, pollen and petals in the air, the tunnel's lamps
  // V21: how loud the falling water is at a point (0..1): the Great Falls' column from its lip to its pool (heard far), the
  // fall over the tunnel's mouth, from its lip to its foot (heard close)
  const segD = (p, a, b) => { const ab = b.clone().sub(a), u = clamp(p.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lenSq()), 0, 1); return p.dist(a.clone().addScaled(ab, u)); };
  const curtainA = W.archAt ? W.archAt.top.clone() : null, curtainB = W.archAt ? W.archAt.base.clone() : null; // V22: the fall over the tunnel's mouth, lip to foot
  const roar = p => { let k = 0; if (W.fallTop && W.fallBase) k = Math.max(k, 1 - segD(p, W.fallTop, W.fallBase) / 900); if (curtainA) k = Math.max(k, 1 - segD(p, curtainA, curtainB) / 380); return clamp(k, 0, 1); };
  const fr = new Frustum(); let sprayT = 0;
  const motes = []; for (let k = 0; k < 140; k++) motes.push({ o: v3((R() - 0.5) * 150, (R() - 0.5) * 60, (R() - 0.5) * 150), ph: R() * 6.28, c: R() < 0.25 ? [1.5, 1.1, 1.3] : [1.4, 1.35, 0.9] });
  const haze = []; { for (const m of mists) { const n = m.big ? 24 : Math.round(8 * m.s); /* V21: a heavier cloud of mist at the Great Falls' foot */ for (let k = 0; k < n; k++) { const a = R() * 6.283, d = R() * (m.big ? 60 : 25), p = v3(m.p.x + Math.cos(a) * d, m.p.y + 4 + R() * (m.big ? 50 : 20), m.p.z + Math.sin(a) * d);
      if (okS(p, 6, 0)) haze.push({ p, s: (m.big ? 34 : 18) + R() * (m.big ? 40 : 16), rot: R() * 9, sd: [R() * 9, R() * 9, R()], k: m.big ? 0.26 : 0.2 }); } }
    for (let k = 0; k < 90; k++) { const x = minX - 1300 + R() * (maxX - minX + 2600), z = minZ - 1300 + R() * (maxZ - minZ + 2600), wa = waterAt(x, z); if (wa.d > 60) continue; const p = v3(x, wa.y + 8 + R() * 30, z), s = 90 + R() * 120; if (okS(p, s * 0.3, 0)) haze.push({ p, s, rot: R() * 9, sd: [R() * 9, R() * 9, R()], k: 0.12 }); } }
  release(ch, water, falls, rocks);
  return { items, env, notice, roar, W, // V21: the falls heard (racefx.js); the world for the tests
    cull(cam) { fr.set(cam, gfx); flora.cull(fr); works.cull(fr); },
    hexState: me => { hex.state.ship.copy(me ? me.ship.pos : v3(0, 0, 0)); return hex.state; }, hexHit: (p, time) => hex.hit(p, time),
    // in the tunnel the lining's light falls on the ship and the walls round it
    light(me) { if (!me || !enclosed(me.ti ?? 0)) return null; const i = me.ti, p = P(t, i, 0, t.h[i] * 0.6); return { pos: p, col: [2.2, 2.25, 2.4], range: 70 }; },
    update(dt, time, race, fx, cam) {
      gt.update(race, time); pk.update(dt, time, fx); rg.update(fx, cam, race, time); works.update(dt, time, fx, cam);
      const c = cam.pos; domeIt.pos.set(c.x, 0, c.z);
      { const Rr = 2600 * (gfx.cfg.hazeDist ?? 1), hcap = gfx.cfg.hazeCap ?? 120; let nh = 0;
        for (const m of haze) { const d = m.p.dist(c); if (d > Rr || nh >= hcap) continue; const a = m.k * Math.min(1, (Rr - d) / (Rr * 0.3)) * Math.min(1, d / (m.s * 0.6)); if (a < 0.01) continue; nh++;
          fx.bbHaze.add(m.p.x, m.p.y, m.p.z, m.s, 0.62, 0.68, 0.74, a, m.rot + time * 0.03, m.sd[0], m.sd[1], m.sd[2]); } }
      for (const s of motes) { const p = v3(c.x + ((s.o.x + time * 1.6 + 75) % 150 + 150) % 150 - 75, c.y + s.o.y + Math.sin(time * 0.8 + s.ph) * 2, c.z + ((s.o.z + time * 1.1 + 75) % 150 + 150) % 150 - 75);
        fx.bbAdd.add(p.x, p.y, p.z, 0.28, s.c[0], s.c[1], s.c[2], 0.45 + 0.4 * Math.sin(time * 2.4 + s.ph)); }
      if ((sprayT -= dt) < 0) { sprayT = 0.06; for (const m of mists) { const d = m.p.dist(c); if (d > 2200) continue; const k = m.big ? 5 : 2;
          for (let n = 0; n < k; n++) fx.spawn(m.p.x + (Math.random() - 0.5) * 30 * m.s, m.p.y + 2, m.p.z + (Math.random() - 0.5) * 30 * m.s, (Math.random() - 0.5) * 10, 9 + Math.random() * 12, (Math.random() - 0.5) * 10, 2.6, 7 * m.s + 2, 34 * m.s + 6, 0.82, 0.86, 0.9, 0.32, false, 0.35); } }
      for (const l of tunLit) if (l.dist(c) < 700) fx.bbAdd.add(l.x, l.y, l.z, 3, 1.2, 1.1, 0.95, 0.6);
      if (race) for (const sf of softFx) { const s = sf.s; for (const r of race.racers) { if (r.wrecked || Math.abs(t.deltaS(r.s, s.i * t.D)) > 4) continue; const key = r.id * 1000 + (r.lap || 0); if (sf.done.has(key)) continue; sf.done.add(key);
        const p = r.ship.pos, vv = r.ship.vel; if (p.dist(c) > 500) continue; for (let k = 0; k < 40; k++) fx.spawn(p.x, p.y, p.z, vv.x * 0.2 + (Math.random() - 0.5) * 34, vv.y * 0.2 + (Math.random() - 0.5) * 22, vv.z * 0.2 + (Math.random() - 0.5) * 34, 1.6, 1.2, 4, 0.85, 0.9, 0.95, 0.55, false, 0.5); } }
    } };
}
