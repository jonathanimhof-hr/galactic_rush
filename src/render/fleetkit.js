// GALACTIC RUSH V23 — realistic capital ships for Halo of Vashti (src/render/courses/vashti.js), built from smooth hulls
// instead of stacked boxes:
//   loft(): a hull lofted through key sections (superellipse sections with their own top and bottom heights, a dorsal
//     ridge, a keel), resampled every few metres along smooth curves, with smooth normals and plate-by-plate colour
//     variation; the capital-ship plating shader (gfx.js M_CAPITAL) adds seams, grime and rows of lit windows;
//   plates(): armour plates raised off the hull with their edges; trench(): grooves pressed into it with a lit line;
//   greebles(): thousands of small oriented machinery blocks, vents, tanks and antennas over the hull, densest where
//     a real ship carries its machinery; engines with bells and glowing throats, turrets with barrels, running lights;
//   five original classes: the carrier with a hangar the course flies through, the halo-class flagship with its ring,
//   the drydock tender, the enemy raider, and a raider broken in two for the graveyard.
// Each ship comes at two levels of detail (full and lite) that cross-fade by projected size (fleetShip()).
import { Vec3, Quat, makeRng } from '../math.js';
import { Geo, DET, Q } from './geo.js';
import { projPx } from './lod.js';

const TAU = Math.PI * 2;
const smooth = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
// Catmull-Rom through the key values of one field
const cr = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
const FIELDS = ['w', 'ht', 'hb', 'x', 'y', 'ridge', 'keel', 'p'];
function resample(keys, step) {
  const K = keys.map(k => ({ x: 0, y: 0, ridge: 0, keel: 0, p: 3, ht: k.h, hb: k.h, ...k })), out = [];
  for (let s = 0; s < K.length - 1; s++) { const a = K[Math.max(0, s - 1)], b = K[s], c = K[s + 1], d = K[Math.min(K.length - 1, s + 2)], n = Math.max(1, Math.ceil((c.z - b.z) / step));
    for (let k = 0; k < n; k++) { const t = k / n, r = { z: lerp(b.z, c.z, t) }; for (const f of FIELDS) r[f] = f === 'p' ? lerp(b.p, c.p, smooth(t)) : Math.max(f === 'w' || f === 'ht' || f === 'hb' ? 0.2 : -1e9, cr(a[f], b[f], c[f], d[f], t)); out.push(r); } }
  const l = K[K.length - 1]; out.push({ ...l }); return out;
}
// a point of a section at angle a (0: starboard, PI/2: top)
export function secPoint(r, a) {
  const c = Math.cos(a), s = Math.sin(a), e = 2 / r.p, x = r.w * Math.sign(c) * Math.pow(Math.abs(c), e);
  let y = (s >= 0 ? r.ht : r.hb) * Math.sign(s) * Math.pow(Math.abs(s), e); const f = Math.max(0, 1 - Math.abs(x) / Math.max(1e-3, r.w));
  if (s > 0) y += r.ridge * f * f; else y -= r.keel * f * f;
  return [x + r.x, y + r.y, r.z];
}
// basis from a normal and a rough forward direction
const basis = (n, f) => { const t = new Vec3(f.x, f.y, f.z).addScaled(n, -(f.x * n.x + f.y * n.y + f.z * n.z)); if (t.len() < 1e-4) t.set(1, 0, 0); t.normalize(); const b = new Vec3().crossVectors(n, t); return [b, n, t]; };
// an oriented box: centre c, unit axes (x, y, z) and full sizes
export function obox(g, c, ax, ay, az, sx, sy, sz, col) {
  const hx = sx / 2, hy = sy / 2, hz = sz / 2, P = (i, j, k) => new Vec3(c.x + ax.x * i * hx + ay.x * j * hy + az.x * k * hz, c.y + ax.y * i * hx + ay.y * j * hy + az.y * k * hz, c.z + ax.z * i * hx + ay.z * j * hy + az.z * k * hz);
  for (const [n, s, q] of [[ax, 1, [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]], [ax, -1, [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]], [ay, 1, [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]],
    [ay, -1, [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]], [az, 1, [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]], [az, -1, [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]]]) {
    const nn = new Vec3(n.x * s, n.y * s, n.z * s), ids = q.map(([i, j, k]) => g.raw(P(i, j, k), nn, col)); g.quad(ids[0], ids[1], ids[2], ids[3]); }
}
// a tapered block (wider at the bottom), flat-shaded: superstructure decks, towers
export function taper(g, c, ax, ay, az, w0, d0, w1, d1, h, col) {
  const P = (sx, sy, top) => { const w = top ? w1 : w0, d = top ? d1 : d0, y = top ? h : 0; return new Vec3(c.x + ax.x * sx * w / 2 + ay.x * y + az.x * sy * d / 2, c.y + ax.y * sx * w / 2 + ay.y * y + az.y * sy * d / 2, c.z + ax.z * sx * w / 2 + ay.z * y + az.z * sy * d / 2); };
  const face = (a, b, cc, d) => { const n = new Vec3().crossVectors(new Vec3().subVectors(b, a), new Vec3().subVectors(d, a)).normalize(); const ids = [a, b, cc, d].map(p => g.raw(p, n, col)); g.quad(ids[0], ids[1], ids[2], ids[3]); };
  const b00 = P(-1, -1, 0), b10 = P(1, -1, 0), b11 = P(1, 1, 0), b01 = P(-1, 1, 0), t00 = P(-1, -1, 1), t10 = P(1, -1, 1), t11 = P(1, 1, 1), t01 = P(-1, 1, 1);
  face(t00, t01, t11, t10); face(b00, b10, t10, t00); face(b10, b11, t11, t10); face(b11, b01, t01, t11); face(b01, b00, t00, t01);
}

// ---------------------------------------------------------------- the hull
// keys: [{ z, w, h | ht, hb, p, ridge, keel, x, y }] from stern to bow; o.seg: points round a section; o.step: metres
// between sections; o.col(i, j, P, n): colour; o.press(i, j, r, a): an inward offset in metres (trenches)
export function loft(g, keys, o = {}) {
  const seg = o.seg || 40, R = resample(keys, o.step || 8), N = R.length, P = [];
  for (let i = 0; i < N; i++) { const row = []; for (let j = 0; j <= seg; j++) { const a = -Math.PI / 2 + j / seg * TAU; let p = secPoint(R[i], a);
      if (o.press) { const d = o.press(i, j, R[i], a); if (d) { const cx = R[i].x, cy = R[i].y, dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1; p = [p[0] - dx / l * d, p[1] - dy / l * d, p[2]]; } }
      row.push(new Vec3(p[0], p[1], p[2])); } P.push(row); }
  const NR = P.map((row, i) => row.map((p, j) => { const a = P[Math.max(0, i - 1)][j], b = P[Math.min(N - 1, i + 1)][j], l = row[(j - 1 + seg) % seg], r = row[(j + 1) % seg];
    const t1 = new Vec3().subVectors(r, l), t2 = new Vec3().subVectors(b, a); if (t2.len() < 1e-6) t2.set(0, 0, 1); const n = new Vec3().crossVectors(t1, t2).normalize();
    const out = new Vec3(p.x - R[i].x, p.y - R[i].y, 0); if (n.dot(out) < 0 && out.len() > 1e-3) n.scale(-1); return n; }));
  if (o.inner) for (const row of NR) for (const n of row) n.scale(-1);
  const ids = P.map((row, i) => row.map((p, j) => g.raw(p, NR[i][j], o.col ? o.col(i, j, p, NR[i][j]) : [0.45, 0.46, 0.48, 0])));
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < seg; j++) { if (o.clip && (o.clip(P[i][j], j) || o.clip(P[i + 1][j], j) || o.clip(P[i + 1][j + 1], j + 1) || o.clip(P[i][j + 1], j + 1))) continue; g.quad(ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1]); }
  // caps: a fan to the centre, or round a rectangular opening (hole: { x, y, w, h })
  const cap = (i, s, hole, col) => { const ring = P[i], c = new Vec3(R[i].x, R[i].y, R[i].z), n = new Vec3(0, 0, s);
    if (!hole) { const ci = g.raw(c, n, col); const rr = ring.map(p => g.raw(p, n, col)); for (let j = 0; j < seg; j++) s > 0 ? g.tri(ci, rr[j], rr[j + 1]) : g.tri(ci, rr[j + 1], rr[j]); return; }
    const hp = j => { const a = -Math.PI / 2 + j / seg * TAU, ca = Math.cos(a), sa = Math.sin(a), k = Math.min(hole.w / Math.max(1e-6, Math.abs(ca)), hole.h / Math.max(1e-6, Math.abs(sa))); return new Vec3(hole.x + ca * k, hole.y + sa * k, R[i].z); };
    const rr = ring.map(p => g.raw(p, n, col)), hh = ring.map((_, j) => g.raw(hp(j), n, col));
    for (let j = 0; j < seg; j++) s > 0 ? g.quad(rr[j], rr[j + 1], hh[j + 1], hh[j]) : g.quad(rr[j + 1], rr[j], hh[j], hh[j + 1]); };
  if (o.capBack !== false) cap(0, -1, o.holeBack, o.capCol || [0.3, 0.3, 0.32, 0]);
  if (o.capFront !== false) cap(N - 1, 1, o.holeFront, o.capCol || [0.3, 0.3, 0.32, 0]);
  return { P, NR, R, seg, N };
}
// armour plates raised off the hull: list of { i0, i1, j0, j1, off }
export function plates(g, L, list, colFn) {
  for (const pl of list) { const { i0, i1, j0, j1, off } = pl, col = colFn ? colFn(pl) : [0.5, 0.5, 0.52, 0], top = [], wall = [];
    for (let i = i0; i <= i1; i++) { const row = []; for (let j = j0; j <= j1; j++) { const p = L.P[i][j % L.seg], n = L.NR[i][j % L.seg]; row.push(g.raw(p.clone().addScaled(n, off), n, col)); } top.push(row); }
    for (let i = 0; i < top.length - 1; i++) for (let j = 0; j < top[0].length - 1; j++) g.quad(top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1]);
    // the plate's edges: walls down to the hull
    const edge = (pts, nrm) => { for (let k = 0; k < pts.length - 1; k++) { const [a, b] = [pts[k], pts[k + 1]], na = nrm; const A = g.raw(a.p, na, col), B = g.raw(b.p, na, col), A2 = g.raw(a.p.clone().addScaled(a.n, off), na, col), B2 = g.raw(b.p.clone().addScaled(b.n, off), na, col); g.quad(A, B, B2, A2); } };
    const at = (i, j) => ({ p: L.P[i][j % L.seg], n: L.NR[i][j % L.seg] }), fz = new Vec3(0, 0, 1);
    edge(Array.from({ length: j1 - j0 + 1 }, (_, k) => at(i0, j0 + k)).reverse(), fz.clone().scale(-1)); edge(Array.from({ length: j1 - j0 + 1 }, (_, k) => at(i1, j0 + k)), fz);
    const side = j => { const p = L.P[i0][j % L.seg], q = L.P[Math.min(L.N - 1, i0 + 1)][j % L.seg], n = L.NR[i0][j % L.seg]; return new Vec3().crossVectors(new Vec3().subVectors(q, p), n).normalize(); };
    edge(Array.from({ length: i1 - i0 + 1 }, (_, k) => at(i0 + k, j0)), side(j0)); edge(Array.from({ length: i1 - i0 + 1 }, (_, k) => at(i0 + k, j1)).reverse(), side(j1).scale(-1)); void wall; }
}
// machinery over the hull: count blocks placed by weight(i, j) (0..1), sizes in metres
export function greebles(g, L, rng, { count, weight = () => 1, size = 1, lit = 0.05, col = [0.36, 0.37, 0.39, 0], dark = [0.17, 0.175, 0.19, 0], avoid = null }) {
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 6; tries++) {
    const i = 1 + Math.floor(rng() * (L.N - 2)), j = Math.floor(rng() * L.seg); if (rng() > weight(i, j)) continue;
    const p = L.P[i][j], n = L.NR[i][j]; if (avoid && avoid(p)) continue;
    const [bx, by, bz] = basis(n, new Vec3(0, 0, 1)), k = rng(), s = size * (0.35 + Math.pow(rng(), 2) * 1.3);
    const w = s * (1.5 + rng() * 6), d = s * (1.5 + rng() * 7), h = s * (0.3 + rng() * 1.4), c = p.clone().addScaled(n, h / 2 - 0.25), tone = rng() < 0.45 ? dark : col;
    obox(g, c, bx, by, bz, w, h, d, tone); placed++;
    if (k < 0.4) { const c2 = c.clone().addScaled(n, h / 2 + s * 0.35).addScaled(bx, (rng() - 0.5) * w * 0.5).addScaled(bz, (rng() - 0.5) * d * 0.5); obox(g, c2, bx, by, bz, w * (0.25 + rng() * 0.4), s * (0.4 + rng() * 0.6), d * (0.25 + rng() * 0.4), rng() < 0.5 ? col : dark); }
    else if (k < 0.55) { for (let r = 0; r < 3; r++) obox(g, c.clone().addScaled(n, h / 2 + 0.2).addScaled(bz, (r - 1) * d * 0.3), bx, by, bz, w * 0.8, 0.4, d * 0.12, dark); } // vents
    if (k > 0.93) { const c3 = c.clone().addScaled(n, h / 2 + s * 2.5); obox(g, c3, bx, by, bz, s * 0.25, s * 5, s * 0.25, dark); } // a mast
    if (rng() < lit) { const c4 = c.clone().addScaled(n, h / 2 + 0.2).addScaled(bz, d * 0.4); obox(g, c4, bx, by, bz, w * 0.6, 0.3, 0.5, [1, 0.84, 0.6, 1]); }
  }
  return placed;
}
// a grid of plates over a region of the hull (rings i0..i1, around j0..j1), each a few rings long and a few points wide
export function plating(g, L, rng, { i0 = 2, i1, j0 = 0, j1, count, len = [2, 6], wid = [1, 3], off = [0.5, 1.3], col }) {
  const list = []; i1 = i1 ?? L.N - 3; j1 = j1 ?? L.seg;
  for (let k = 0; k < count; k++) { const a = i0 + Math.floor(rng() * Math.max(1, i1 - i0 - len[1])), l = len[0] + Math.floor(rng() * (len[1] - len[0] + 1)), b = j0 + Math.floor(rng() * Math.max(1, j1 - j0)), w = wid[0] + Math.floor(rng() * (wid[1] - wid[0] + 1));
    list.push({ i0: a, i1: Math.min(L.N - 2, a + l), j0: b, j1: b + w, off: off[0] + rng() * (off[1] - off[0]) }); }
  plates(g, L, list, col);
}
// an engine: a nozzle flaring out of the stern face at c (a collar at the face, the bell reaching len/2 behind it, its dark
// inside, the glowing throat deep in it, petals round the bell); axis -z (exhaust backwards)
export function engine(g, c, r, len, glow = [0.55, 0.75, 1.6, 1]) {
  const m = g.M; g.at(c.x, c.y, c.z + 2).cyl(r * 1.16, r * 1.12, 6, 32, [0.2, 0.2, 0.21, 0]);
  g.at(c.x, c.y, c.z).lathe([[r * 1.02, -len * 0.5], [r * 0.95, -len * 0.38], [r * 0.82, -len * 0.18], [r * 0.7, -len * 0.02], [r * 0.66, len * 0.02]], 32, [0.32, 0.31, 0.3, 0]);
  g.at(c.x, c.y, c.z).lathe([[r * 0.6, len * 0.02], [r * 0.64, -len * 0.16], [r * 0.86, -len * 0.36], [r * 0.95, -len * 0.48]], 32, [0.08, 0.08, 0.085, 0]);
  g.M = [0, 0.3, 2.2, 0]; g.at(c.x, c.y, c.z + len * 0.01).cyl(r * 0.58, r * 0.58, 0.3, 32, glow); g.M = m;
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, rr = r * 0.9; g.at(c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr, c.z - len * 0.22, Q(-Math.sin(a), Math.cos(a), 0, -10)).box(r * 0.1, r * 0.1, len * 0.42, [0.26, 0.25, 0.25, 0]); }
}
// a twin-barrelled turret on a mount (local up y, barrels along z)
export function turret(g, c, ax, ay, az, s, col = [0.3, 0.31, 0.33, 0]) {
  taper(g, c, ax, ay, az, s * 2.2, s * 2.6, s * 1.6, s * 1.9, s * 0.9, col);
  for (const sx of [-0.45, 0.45]) { const b = c.clone().addScaled(ay, s * 0.55).addScaled(ax, sx * s).addScaled(az, s * 2.2); obox(g, b, ax, ay, az, s * 0.26, s * 0.26, s * 3.2, [0.16, 0.16, 0.17, 0]); }
}
// hull paint: base colour with plate-to-plate tone; bands: [{ lo, hi, col }] by the section's sine (where round the hull)
const hullCol = (base, rng0 = 0, bands = []) => (i, j, p, n) => { const an = Math.atan2(p.y, p.x), plate = Math.floor(p.z / 30) * 31 + Math.floor((an + Math.PI) / 0.26), v = 0.9 + 0.2 * ((Math.sin(plate * 12.9898 + rng0 * 78.233) * 43758.5453) % 1 + 1) % 1;
  const sn = Math.sin(an); for (const bd of bands) if (sn > bd.lo && sn < bd.hi && (bd.z0 === undefined || (p.z > bd.z0 && p.z < bd.z1))) return [bd.col[0] * v, bd.col[1] * v, bd.col[2] * v, 0];
  return [base[0] * v, base[1] * v, base[2] * v, 0]; };
const LIT = [1, 0.84, 0.58, 1], RED = [1, 0.12, 0.06, 1], GREEN = [0.2, 1, 0.45, 1], CYAN = [0.45, 0.85, 1.4, 1];

// ---------------------------------------------------------------- the carrier, with the hangar the course flies through
// local frame: +z the bow, +y up; the hangar's axis at (0, HY), from the stern face (z = -420) to the bow mouth (z = 270)
export const CARRIER = Object.freeze({ HW: 48, HH: 26, HY: -30, Z0: -420, Z1: 270, len: 900 });
export function buildCarrier23(level = 0) {
  const g = new Geo(), full = level === 0, rng = makeRng(23011), C = CARRIER, seg = full ? 56 : 24, lights = [], X = new Vec3(1, 0, 0), Y = new Vec3(0, 1, 0), Z = new Vec3(0, 0, 1);
  const PAINT = [0.55, 0.56, 0.58], BANDS = [{ lo: -0.25, hi: 0.04, col: [0.3, 0.31, 0.33] }, { lo: 0.3, hi: 0.4, col: [0.17, 0.25, 0.42] }, { lo: -1.1, hi: -0.82, col: [0.24, 0.24, 0.25] }];
  g.mat(0.62, 0.5, 1, DET.fleet);
  // the lower hull, round the hangar: chamfered sections, widest amidships, a wedge toward the bow
  const keys = [{ z: C.Z0, w: 150, ht: 56, hb: 70, p: 3.4 }, { z: -395, w: 164, ht: 60, hb: 76, p: 3.2 }, { z: -220, w: 178, ht: 62, hb: 78, p: 3.1 }, { z: 0, w: 182, ht: 62, hb: 78, p: 3 },
    { z: 170, w: 160, ht: 58, hb: 72, p: 2.9 }, { z: C.Z1, w: 120, ht: 48, hb: 62, p: 2.7 }];
  const hole = { x: 0, y: C.HY, w: C.HW, h: C.HH };
  const L = loft(g, keys, { seg, step: full ? 6 : 20, col: hullCol(PAINT, 1, BANDS), holeBack: hole, holeFront: hole,
    press: full ? (i, j, r, a) => { const s = Math.sin(a); return Math.abs(s - 0.06) < 0.025 ? 2.4 : Math.abs(s + 0.5) < 0.02 ? 1.6 : Math.abs(s - 0.62) < 0.018 ? 1.2 : 0; } : null });
  // the flight deck's hull on top (its top the deck), a dorsal spine forward of it, a keel under the hull
  const DECK = [{ z: -340, w: 96, ht: 18, hb: 12, y: 74, p: 4 }, { z: -320, w: 124, ht: 32, hb: 14, y: 60, p: 5 }, { z: 120, w: 124, ht: 32, hb: 14, y: 60, p: 5 }, { z: 160, w: 100, ht: 22, hb: 12, y: 62, p: 4.5 }, { z: 200, w: 40, ht: 8, hb: 8, y: 60, p: 3 }];
  const LD = loft(g, DECK, { seg: full ? 44 : 18, step: full ? 6 : 20, col: hullCol([0.5, 0.51, 0.53], 2, [{ lo: 0.86, hi: 1.1, col: [0.27, 0.28, 0.29] }, { lo: -0.2, hi: 0.2, col: [0.4, 0.41, 0.43] }]) });
  loft(g, [{ z: 120, w: 10, ht: 6, hb: 6, y: 58, p: 2.4 }, { z: 170, w: 28, ht: 18, hb: 10, y: 58, p: 2.6 }, { z: 260, w: 34, ht: 20, hb: 10, y: 52, p: 2.6, ridge: 6 }, { z: 300, w: 20, ht: 12, hb: 8, y: 44, p: 2.4 }], { seg: full ? 28 : 12, step: full ? 6 : 20, col: hullCol(PAINT, 4, [{ lo: 0.3, hi: 0.5, col: [0.17, 0.25, 0.42] }]) });
  loft(g, [{ z: -400, w: 20, ht: 8, hb: 6, y: -72, p: 2.6 }, { z: -330, w: 46, ht: 10, hb: 20, y: -74, p: 2.8 }, { z: 120, w: 46, ht: 10, hb: 20, y: -72, p: 2.8 }, { z: 230, w: 16, ht: 6, hb: 6, y: -64, p: 2.4 }], { seg: full ? 28 : 12, step: full ? 8 : 24, col: hullCol([0.3, 0.31, 0.33], 5) });
  // the prow over the hangar's mouth: a long overhanging beak with a chin
  loft(g, [{ z: 180, w: 118, ht: 34, hb: 14, y: 30, p: 3 }, { z: 300, w: 96, ht: 28, hb: 12, y: 26, p: 2.8, ridge: 6 }, { z: 420, w: 54, ht: 18, hb: 10, y: 20, p: 2.5, ridge: 5, keel: 4 }, { z: 482, w: 14, ht: 7, hb: 5, y: 16, p: 2.2 }, { z: 496, w: 2, ht: 2, hb: 2, y: 15, p: 2 }],
    { seg: full ? 44 : 16, step: full ? 5 : 18, col: hullCol(PAINT, 3, [{ lo: 0.3, hi: 0.42, col: [0.17, 0.25, 0.42] }, { lo: -1.1, hi: -0.5, col: [0.3, 0.31, 0.33] }]), capBack: false });
  // layered armour over the hull: long plates along the flanks, smaller ones everywhere
  if (full) { const tone = () => { const v = 0.86 + rng() * 0.22; return [PAINT[0] * v, PAINT[1] * v, PAINT[2] * v, 0]; };
    plating(g, L, rng, { count: 70, len: [4, 14], wid: [2, 4], off: [0.8, 1.6], col: tone }); plating(g, L, rng, { count: 160, len: [1, 4], wid: [1, 2], off: [0.4, 0.9], col: tone });
    plating(g, LD, rng, { count: 50, len: [2, 6], wid: [1, 3], off: [0.4, 0.9], j0: 0, j1: Math.round(LD.seg * 0.45), col: tone }); }
  // the flight deck: runway lights, its centre line, deck markings
  const deckY = 92, DZ0 = -320, DZ1 = 120;
  g.mat(0, 0.4, 4, 0); for (const x of [-40, 40]) for (let z = DZ0 + 14; z < DZ1; z += 18) g.at(x, deckY + 0.3, z).box(1.4, 0.4, 7, Math.round((z - DZ0) / 18) % 2 ? [1, 0.55, 0.2, 1] : [0.8, 0.9, 1, 1]);
  for (let z = DZ0 + 14; z < DZ1; z += 40) g.at(0, deckY + 0.25, z).box(1, 0.3, 22, [0.9, 0.9, 0.95, 1]);
  g.mat(0.3, 0.7, 1, 0); for (const z of [-250, -60, 80]) { g.at(0, deckY + 0.15, z).box(70, 0.2, 2, [0.75, 0.62, 0.15, 0]); g.at(0, deckY + 0.15, z + 8).box(70, 0.2, 2, [0.75, 0.62, 0.15, 0]); }
  // the island: a stepped command tower to starboard, aft, with its bridge, masts and a dish
  g.mat(0.6, 0.5, 1, DET.fleet);
  taper(g, new Vec3(96, deckY - 6, -220), X, Y, Z, 40, 120, 34, 100, 34, [0.5, 0.51, 0.53, 0]); taper(g, new Vec3(96, deckY + 28, -226), X, Y, Z, 32, 86, 26, 66, 22, [0.52, 0.53, 0.55, 0]);
  taper(g, new Vec3(96, deckY + 50, -232), X, Y, Z, 26, 56, 20, 40, 14, [0.54, 0.55, 0.57, 0]);
  g.mat(0.9, 0.1, 2, 0); g.at(96, deckY + 44, -183.5).box(24, 5, 1, [0.6, 0.8, 1, 0.6]); g.at(96, deckY + 58, -212.5).box(18, 3, 1, [0.6, 0.8, 1, 0.6]);
  g.mat(0.6, 0.5, 1, 0); for (const [x, h] of [[90, 46], [102, 34], [96, 62]]) g.at(x, deckY + 64 + h / 2, -236).box(1.3, h, 1.3, [0.22, 0.22, 0.23, 0]);
  g.at(96, deckY + 70, -220, Q(1, 0, 0, -30)).cyl(9, 1, 2.5, 24, [0.6, 0.6, 0.62, 0]);
  lights.push([96, deckY + 126, -236, 'red'], [-185, 0, 0, 'red'], [185, 0, 0, 'green'], [0, 16, 496, 'white'], [96, deckY + 98, -236, 'white']);
  // sponsons: gun galleries along both flanks, turrets on them
  g.mat(0.6, 0.5, 1, DET.fleet);
  for (const sx of [-1, 1]) { const LS = loft(g, [{ z: -330, w: 14, ht: 10, hb: 14, x: sx * 176, y: 8, p: 3 }, { z: -290, w: 24, ht: 15, hb: 22, x: sx * 186, y: 6, p: 3 }, { z: 80, w: 24, ht: 15, hb: 22, x: sx * 186, y: 6, p: 3 }, { z: 130, w: 12, ht: 9, hb: 13, x: sx * 178, y: 8, p: 3 }],
      { seg: full ? 24 : 12, step: full ? 8 : 30, col: hullCol([0.46, 0.47, 0.49], sx + 7, [{ lo: -0.3, hi: 0.1, col: [0.17, 0.25, 0.42] }]) });
    for (let z = -260; z <= 60; z += 46) turret(g, new Vec3(sx * 186, 22, z), X, Y, new Vec3(sx * 0.35, 0, 1).normalize(), 5.5);
    if (full) greebles(g, LS, rng, { count: 260, size: 0.7, weight: (i, j) => j > LS.seg * 0.5 ? 1 : 0.3 }); }
  for (const z of [-160, -40, 60]) for (const sx of [-1, 1]) turret(g, new Vec3(sx * 80, deckY - 1, z), X, Y, new Vec3(0, 0, 1), 6.5);
  // engines round the hangar's stern opening: a row of five above it, two banks of four beside it
  const eng = []; for (let k = -2; k <= 2; k++) eng.push([k * 40, 28, 19]); for (const sx of [-1, 1]) for (const [x, y] of [[70, -36], [102, -36], [70, -4], [102, -4]]) eng.push([sx * x, y, 14]);
  for (const [x, y, r] of eng) engine(g, new Vec3(x, y, C.Z0), r, 34);
  // the hangar: its walls lit by its own lights (no sun reaches in, little of the sky: the baked-interior material, more
  // of both near the openings), ribs and deck lights, galleries, gantries under the roof, signs at the openings
  const HW = C.HW, HH = C.HH, HY = C.HY, z0 = C.Z0 + 1, z1 = C.Z1 - 1, PAN = 12, np = Math.round((z1 - z0) / PAN), pz = z0 + 0; void pz;
  const openK = z => Math.max(0, 1 - Math.min(z - z0, z1 - z) / 90), poolK = z => { const u = ((z - C.Z0 - 12) / 24) % 1; return Math.exp(-Math.pow((u < 0.5 ? u : 1 - u) * 24 / 7, 2)); };
  const walls = [[0, HY - HH, 0, 1, 2 * HW, [0.24, 0.245, 0.26]], [0, HY + HH, 0, -1, 2 * HW, [0.2, 0.205, 0.22]], [-HW, HY, 1, 0, 2 * HH, [0.27, 0.275, 0.29]], [HW, HY, -1, 0, 2 * HH, [0.27, 0.275, 0.29]]];
  for (const [cx, cy, nx, ny, span, col] of walls) { const n = new Vec3(nx, ny, 0), tdir = new Vec3(ny ? 1 : 0, nx ? 1 : 0, 0), cols = 6;
    for (let k = 0; k < np; k++) { const za = z0 + (z1 - z0) * k / np, zb = z0 + (z1 - z0) * (k + 1) / np;
      for (let c = 0; c < cols; c++) { const u0 = -span / 2 + span * c / cols, u1 = u0 + span / cols, ids = [];
        for (const [u, z] of [[u0, za], [u1, za], [u1, zb], [u0, zb]]) { const occ = Math.min(0.95, 0.1 + 0.85 * openK(z)), lit = 0.04 + 0.5 * poolK(z) * (ny < 0 ? 0.4 : 1) * (1 - Math.pow(Math.abs(u) / (span / 2), 2) * 0.5);
          g.mat(0.55, 0.62, 1.6, 25 + occ * 4); ids.push(g.raw(new Vec3(cx + tdir.x * u, cy + tdir.y * u, z), n, [col[0], col[1], col[2], lit])); }
        if (nx + ny > 0) g.quad(ids[0], ids[1], ids[2], ids[3]); else g.quad(ids[0], ids[3], ids[2], ids[1]); } } }
  const IN = (z) => 25 + Math.min(0.95, 0.1 + 0.85 * openK(z)) * 4; // the baked-interior material of a part at z
  for (let z = C.Z0 + 12; z < C.Z1 - 6; z += 24) { g.mat(0.6, 0.55, 1, IN(z));
    for (const sx of [-1, 1]) g.at(sx * (HW - 0.7), HY, z).box(1.4, 2 * HH, 3, [0.16, 0.165, 0.18, 0]);
    g.at(0, HY + HH - 0.7, z).box(2 * HW, 1.4, 3, [0.16, 0.165, 0.18, 0]); g.at(0, HY - HH + 0.3, z).box(2 * HW, 0.6, 2, [0.18, 0.18, 0.19, 0]);
    g.mat(0, 0.4, 5, 0); for (const sx of [-1, 1]) g.at(sx * (HW - 1.6), HY + HH - 4, z).box(0.6, 0.6, 9, [1, 0.88, 0.7, 1]);
    g.at(0, HY + HH - 1.6, z + 12).box(16, 0.5, 2.4, [0.85, 0.92, 1, 1]); for (const sx of [-1, 1]) g.at(sx * 24, HY + HH - 1.6, z + 12).box(5, 0.5, 2.4, [0.85, 0.92, 1, 1]); }
  // deck guide lights (orange) in two lines, the deck's centre line
  g.mat(0, 0.4, 3, 0); for (let z = C.Z0 + 6; z < C.Z1; z += 12) { for (const sx of [-1, 1]) g.at(sx * 30, HY - HH + 0.25, z).box(0.8, 0.3, 5, [1, 0.6, 0.15, 1]); g.at(0, HY - HH + 0.2, z).box(0.6, 0.2, 7, [0.9, 0.9, 0.95, 1]); }
  // galleries along both walls under the roof: a band of windows set into the wall, lit from inside
  g.mat(0.9, 0.1, 1.6, 0); for (let z = C.Z0 + 30; z < C.Z1 - 20; z += 46) for (const sx of [-1, 1]) g.at(sx * (HW - 0.3), HY + HH - 8, z).box(0.6, 3.4, 32, [0.75, 0.88, 1, 0.6]);
  // gantries across the roof (their undersides 6 m below it, 4 m above the corridor's top), a crane on one
  for (const z of [-300, -120, 60, 200]) { g.mat(0.6, 0.55, 1, IN(z)); g.at(0, HY + HH - 3.5, z).box(2 * HW - 3, 3, 4, [0.42, 0.34, 0.1, 0]); g.at(0, HY + HH - 1.2, z).box(2 * HW - 3, 1.6, 6, [0.2, 0.2, 0.21, 0]);
    g.mat(0, 0.4, 4, 0); for (let x = -HW + 6; x < HW - 4; x += 10) g.at(x, HY + HH - 5.2, z).box(1.2, 0.4, 1.2, [1, 0.85, 0.6, 1]); }
  // hazard stripes and lights round both openings, on the hull's faces
  for (const [z, s] of [[C.Z0 - 0.3, -1], [C.Z1 + 0.3, 1]]) { for (let k = 0; k < 28; k++) { const u = k / 28, x = -HW - 4 + u * (2 * HW + 8);
      g.mat(0.4, 0.6, 1, 0); g.at(x, HY + HH + 2.5, z).box((2 * HW + 8) / 28, 3, 0.6, k % 2 ? [0.85, 0.62, 0.08, 0] : [0.08, 0.08, 0.08, 0]); g.at(x, HY - HH - 2.5, z).box((2 * HW + 8) / 28, 3, 0.6, k % 2 ? [0.85, 0.62, 0.08, 0] : [0.08, 0.08, 0.08, 0]); }
    g.mat(0, 0.4, 5, 0); for (let k = 0; k <= 10; k++) for (const sx of [-1, 1]) g.at(sx * (HW + 2.5), HY - HH + k * 2 * HH / 10, z).box(1, 1.2, 0.8, s > 0 ? [0.3, 1, 0.45, 1] : [1, 0.25, 0.15, 1]); }
  // greebles over the hull, densest on the deck edges, the stern and the flanks' trenches
  if (full) { greebles(g, L, rng, { count: 3600, size: 0.8, weight: (i, j) => { const a = -Math.PI / 2 + j / seg * TAU, sn = Math.sin(a); return 0.3 + 0.5 * (sn > 0.45 ? 1 : 0) + (i < 10 ? 0.5 : 0) + (Math.abs(sn + 0.5) < 0.12 ? 0.4 : 0); },
      avoid: p => (Math.abs(p.x) < HW + 8 && Math.abs(p.y - HY) < HH + 8 && (p.z < C.Z0 + 4 || p.z > C.Z1 - 4)) || (p.y > 40 && Math.abs(p.x) < 128 && p.z > DZ0 - 24 && p.z < DZ1 + 44) });
    greebles(g, LD, rng, { count: 650, size: 0.6, weight: (i, j) => { const a = -Math.PI / 2 + j / LD.seg * TAU, sn = Math.sin(a); return sn < 0.8 ? 1 : 0; } }); }
  return { geo: g.build(), lights, engines: eng.map(([x, y, r]) => [x, y, C.Z0 - 22, r]) };
}

// ---------------------------------------------------------------- the halo-class flagship
// its halo ring round the waist (inner radius RI, outer RO, from ZR0 to ZR1), held by four pylons (starboard, top,
// port, keel); the course passes between the hull and the ring in the lower-port... quadrant at 225 degrees
export const FLAGSHIP = Object.freeze({ RI: 250, RO: 292, ZR0: -150, ZR1: 30, len: 1480 });
export function buildFlagship23(level = 0) {
  const g = new Geo(), full = level === 0, rng = makeRng(23021), F = FLAGSHIP, seg = full ? 64 : 24, lights = [], X = new Vec3(1, 0, 0), Y = new Vec3(0, 1, 0), Z = new Vec3(0, 0, 1);
  const PAINT = [0.57, 0.565, 0.55], BANDS = [{ lo: 0.2, hi: 0.27, col: [0.5, 0.12, 0.1] }, { lo: -0.45, hi: -0.1, col: [0.34, 0.34, 0.35] }, { lo: -1.1, hi: -0.8, col: [0.26, 0.26, 0.27] }];
  g.mat(0.65, 0.45, 1, DET.fleet);
  const keys = [{ z: -720, w: 104, ht: 86, hb: 78, p: 3.2 }, { z: -650, w: 132, ht: 104, hb: 94, p: 3.1 }, { z: -300, w: 142, ht: 110, hb: 96, p: 3, ridge: 22, keel: 8 }, { z: 150, w: 132, ht: 104, hb: 90, p: 2.9, ridge: 26, keel: 12 },
    { z: 420, w: 96, ht: 80, hb: 66, p: 2.7, ridge: 22, keel: 10 }, { z: 600, w: 52, ht: 46, hb: 38, p: 2.5, ridge: 14, keel: 6 }, { z: 700, w: 14, ht: 14, hb: 10, p: 2.2, ridge: 4 }, { z: 730, w: 2, ht: 2, hb: 2, p: 2 }];
  const L = loft(g, keys, { seg, step: full ? 6 : 22, col: hullCol(PAINT, 5, BANDS),
    press: full ? (i, j, r, a) => { const s = Math.sin(a), c = Math.cos(a); return Math.abs(s - 0.16) < 0.02 || Math.abs(s + 0.32) < 0.018 ? 2.6 : (Math.abs(c) < 0.05 && s > 0 ? 1.6 : Math.abs(s - 0.55) < 0.015 ? 1.2 : 0); } : null });
  // the bow's armour: a second, larger skin over the front third, stepped back from it
  const LB = loft(g, [{ z: 300, w: 116, ht: 94, hb: 80, p: 2.8, ridge: 26, keel: 12 }, { z: 330, w: 120, ht: 98, hb: 82, p: 2.8, ridge: 26, keel: 12 }, { z: 520, w: 84, ht: 70, hb: 58, p: 2.6, ridge: 20, keel: 9 }, { z: 650, w: 40, ht: 36, hb: 28, p: 2.4, ridge: 10, keel: 4 }, { z: 742, w: 4, ht: 4, hb: 3, p: 2 }],
    { seg: full ? 56 : 20, step: full ? 6 : 22, col: hullCol([0.6, 0.595, 0.58], 9, [{ lo: 0.2, hi: 0.28, col: [0.5, 0.12, 0.1] }, { lo: -1.1, hi: -0.6, col: [0.3, 0.3, 0.31] }]) });
  // a dorsal superstructure along the spine (stepped), a ventral keel
  const LS = loft(g, [{ z: -640, w: 30, ht: 16, hb: 8, y: 126, p: 3.5 }, { z: -600, w: 60, ht: 34, hb: 10, y: 124, p: 4 }, { z: -180, w: 60, ht: 34, hb: 10, y: 126, p: 4 }, { z: -150, w: 44, ht: 22, hb: 8, y: 128, p: 3.5 },
    { z: 60, w: 44, ht: 22, hb: 8, y: 126, p: 3.5 }, { z: 260, w: 24, ht: 12, hb: 8, y: 120, p: 3 }, { z: 320, w: 4, ht: 4, hb: 4, y: 114, p: 2 }], { seg: full ? 32 : 14, step: full ? 6 : 22, col: hullCol([0.52, 0.515, 0.5], 11, [{ lo: 0.85, hi: 1.1, col: [0.36, 0.36, 0.37] }]) });
  loft(g, [{ z: -600, w: 14, ht: 6, hb: 6, y: -98, p: 2.6 }, { z: -540, w: 34, ht: 8, hb: 18, y: -100, p: 2.8 }, { z: 260, w: 34, ht: 8, hb: 18, y: -96, p: 2.8 }, { z: 380, w: 8, ht: 4, hb: 4, y: -86, p: 2.4 }], { seg: full ? 24 : 12, step: full ? 8 : 24, col: hullCol([0.3, 0.3, 0.31], 12) });
  // engine nacelles on outriggers, port and starboard, at the stern
  for (const sx of [-1, 1]) { loft(g, [{ z: -740, w: 30, ht: 30, hb: 30, x: sx * 200, y: -20, p: 2.4 }, { z: -720, w: 36, ht: 36, hb: 36, x: sx * 200, y: -20, p: 2.4 }, { z: -520, w: 36, ht: 36, hb: 36, x: sx * 200, y: -20, p: 2.4 }, { z: -440, w: 20, ht: 20, hb: 20, x: sx * 200, y: -20, p: 2.3 }, { z: -410, w: 4, ht: 4, hb: 4, x: sx * 200, y: -20, p: 2 }],
      { seg: full ? 28 : 12, step: full ? 8 : 24, col: hullCol([0.5, 0.5, 0.49], 13 + sx, [{ lo: 0.4, hi: 0.6, col: [0.5, 0.12, 0.1] }]) });
    taper(g, new Vec3(sx * 120, -20, -600), new Vec3(0, 1, 0), new Vec3(sx, 0, 0), Z, 26, 140, 14, 90, 70, [0.4, 0.4, 0.41, 0]); }
  if (full) { const tone = () => { const v = 0.86 + rng() * 0.22; return [PAINT[0] * v, PAINT[1] * v, PAINT[2] * v, 0]; };
    plating(g, L, rng, { count: 90, len: [4, 14], wid: [2, 4], off: [0.8, 1.6], col: tone }); plating(g, L, rng, { count: 200, len: [1, 4], wid: [1, 2], off: [0.4, 0.9], col: tone });
    plating(g, LB, rng, { count: 70, len: [2, 6], wid: [1, 3], off: [0.5, 1], col: tone }); }
  // the halo ring: a band with rounded edges round the hull's axis, lighter than the hull
  g.mat(0.6, 0.42, 1, DET.fleet);
  const r0 = F.RI, r1 = F.RO, z0 = F.ZR0, z1 = F.ZR1, e = 8, prof = [];
  for (let k = 0; k <= 6; k++) { const a = Math.PI + k / 6 * Math.PI / 2; prof.push([r0 + e + Math.cos(a) * e, z0 + e + Math.sin(a) * e]); }
  for (let k = 0; k <= 6; k++) { const a = -Math.PI / 2 + k / 6 * Math.PI / 2; prof.push([r1 - e + Math.cos(a) * e, z0 + e + Math.sin(a) * e]); }
  for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI / 2; prof.push([r1 - e + Math.cos(a) * e, z1 - e + Math.sin(a) * e]); }
  for (let k = 0; k <= 6; k++) { const a = Math.PI / 2 + k / 6 * Math.PI / 2; prof.push([r0 + e + Math.cos(a) * e, z1 - e + Math.sin(a) * e]); }
  prof.push(prof[0]);
  g.at(0, 0, 0).lathe(prof, full ? 180 : 72, [0.6, 0.6, 0.61, 0]);
  // the ring's ribs outside; inside: panels, lit window bands of its decks, lights; sensor pods
  for (let k = 0; k < 48; k++) { const a = k / 48 * TAU, ca = Math.cos(a), sa = Math.sin(a), nO = new Vec3(ca, sa, 0), tg = new Vec3(-sa, ca, 0), c = new Vec3(ca * (r1 + 1), sa * (r1 + 1), (z0 + z1) / 2);
    g.mat(0.6, 0.45, 1, DET.fleet); obox(g, c, tg, nO, Z, 6, 2.4, z1 - z0 - 10, [0.42, 0.42, 0.43, 0]);
    if (k % 2 === 0) { g.mat(0, 0.4, 4, 0); obox(g, new Vec3(ca * (r1 + 2.6), sa * (r1 + 2.6), z1 - 6), tg, nO, Z, 3, 0.6, 3, k % 8 === 0 ? [1, 0.3, 0.15, 1] : [0.6, 0.85, 1.3, 1]); }
    const ci = new Vec3(ca * (r0 - 1.2), sa * (r0 - 1.2), (z0 + z1) / 2); g.mat(0.6, 0.45, 1, DET.fleet); obox(g, ci, tg, nO.clone().scale(-1), Z, 10, 2, z1 - z0 - 24, [0.48, 0.48, 0.49, 0]);
    g.mat(0.9, 0.1, 1.6, 0); for (const dz of [-60, -20, 20, 60]) obox(g, new Vec3(ca * (r0 - 0.3), sa * (r0 - 0.3), (z0 + z1) / 2 + dz), tg, nO, Z, 2 * Math.PI * r0 / 48 - 12, 0.5, 2.2, [1, 0.86, 0.62, 0.9]);
    g.mat(0, 0.4, 4, 0); obox(g, new Vec3(ca * (r0 - 2.4), sa * (r0 - 2.4), z0 + 16), tg, nO, Z, 1.6, 0.6, 1.6, [0.7, 0.9, 1.4, 1]); obox(g, new Vec3(ca * (r0 - 2.4), sa * (r0 - 2.4), z1 - 16), tg, nO, Z, 1.6, 0.6, 1.6, [0.7, 0.9, 1.4, 1]); }
  // four pylons from the hull to the ring (starboard, top, port, keel)
  g.mat(0.62, 0.45, 1, DET.fleet);
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) { const ca = Math.cos(a), sa = Math.sin(a), rr = { z: (z0 + z1) / 2, w: 142, ht: 110, hb: 96, x: 0, y: 0, ridge: 22, keel: 8, p: 3 }, hp = secPoint(rr, a);
    const rin = Math.hypot(hp[0], hp[1]) - 6, len = r0 + 4 - rin, nO = new Vec3(ca, sa, 0), tg = new Vec3(-sa, ca, 0);
    taper(g, new Vec3(ca * rin, sa * rin, (z0 + z1) / 2), tg, nO, Z, 34, z1 - z0 - 20, 22, z1 - z0 - 60, len, [0.5, 0.5, 0.5, 0]);
    g.mat(0.9, 0.1, 1.6, 0); obox(g, new Vec3(ca * (rin + len * 0.5), sa * (rin + len * 0.5), z1 - 40), tg, nO, Z, 28.5, len * 0.6, 0.4, [1, 0.86, 0.62, 0.6]); g.mat(0.62, 0.45, 1, DET.fleet); }
  // the command tower aft on the superstructure
  const top = 160;
  taper(g, new Vec3(0, top - 4, -470), X, Y, Z, 80, 150, 62, 104, 26, [0.53, 0.525, 0.51, 0]); taper(g, new Vec3(0, top + 22, -480), X, Y, Z, 58, 96, 44, 66, 20, [0.55, 0.545, 0.53, 0]);
  taper(g, new Vec3(0, top + 42, -488), X, Y, Z, 40, 56, 26, 34, 14, [0.57, 0.565, 0.55, 0]);
  g.mat(0.9, 0.1, 2, 0); g.at(0, top + 34, -446.5).box(34, 4, 1, [0.6, 0.8, 1, 0.6]); g.at(0, top + 50, -470.5).box(22, 3, 1, [0.6, 0.8, 1, 0.6]); g.mat(0.65, 0.45, 1, DET.fleet);
  for (const [x, h] of [[-10, 56], [9, 40], [0, 74]]) g.at(x, top + 56 + h / 2, -490).box(1.5, h, 1.5, [0.22, 0.22, 0.23, 0]);
  lights.push([0, top + 132, -490, 'red'], [-146, 0, -300, 'red'], [146, 0, -300, 'green'], [0, 4, 742, 'white'], [-200, 18, -460, 'red'], [200, 18, -460, 'green']);
  // heavy turrets: dorsal and on the upper flanks (none in the lower-port quadrant the course passes)
  for (const z of [-330, -230, 120, 230, 340]) { const rr = { z, w: 142, ht: 110, hb: 96, x: 0, y: 0, ridge: 24, keel: 8, p: 3 };
    for (const sx of [-1, 1]) { const q = secPoint(rr, sx > 0 ? 0.62 : Math.PI - 0.62), n = new Vec3(q[0], q[1], 0).normalize(), [bx, by] = basis(n, Z); turret(g, new Vec3(q[0], q[1], z).addScaled(n, -2), bx, by, Z, 8); } }
  for (const z of [-120, 150, 260]) turret(g, new Vec3(0, z < 0 ? 158 : 146 - (z - 150) * 0.12, z), X, Y, Z, 10);
  // engines: a cluster of five at the stern, one in each nacelle
  const eng = [[0, 0, 34], [-62, 40, 26], [62, 40, 26], [-62, -40, 26], [62, -40, 26], [-200, -20, 26], [200, -20, 26]]; for (const [x, y, r] of eng) engine(g, new Vec3(x, y, Math.abs(x) < 100 ? -720 : -740), r, 40);
  if (full) { greebles(g, L, rng, { count: 4000, size: 0.85, weight: (i, j) => { const a = -Math.PI / 2 + j / seg * TAU, sn = Math.sin(a), c = Math.cos(a); const lowPort = c < -0.2 && sn < -0.2; return lowPort ? 0.15 : 0.5 + (sn > 0.6 ? 0.5 : 0); } });
    greebles(g, LS, rng, { count: 800, size: 0.6 }); greebles(g, LB, rng, { count: 800, size: 0.6, weight: (i, j) => { const a = -Math.PI / 2 + j / LB.seg * TAU; return Math.cos(a) < -0.2 && Math.sin(a) < -0.2 ? 0.15 : 1; } }); }
  return { geo: g.build(), lights, engines: eng.map(([x, y, r]) => [x, y, Math.abs(x) > 100 ? -766 : -746, r]) };
}

// ---------------------------------------------------------------- the drydock tender: a truss spine, tanks, a bow module, cranes
export function buildTender23(level = 0) {
  const g = new Geo(), full = level === 0, rng = makeRng(23031), seg = full ? 40 : 16, lights = [];
  g.mat(0.6, 0.5, 1, DET.fleet);
  loft(g, [{ z: 140, w: 70, ht: 52, hb: 46, p: 3.4 }, { z: 200, w: 86, ht: 60, hb: 52, p: 3.2, ridge: 8 }, { z: 300, w: 72, ht: 52, hb: 44, p: 3, ridge: 6 }, { z: 360, w: 30, ht: 26, hb: 20, p: 2.6 }, { z: 384, w: 4, ht: 4, hb: 3, p: 2 }],
    { seg, step: full ? 6 : 18, col: hullCol([0.5, 0.48, 0.44], 2) });
  loft(g, [{ z: -360, w: 64, ht: 56, hb: 56, p: 3.6 }, { z: -330, w: 76, ht: 64, hb: 64, p: 3.4 }, { z: -240, w: 70, ht: 58, hb: 58, p: 3.4 }, { z: -220, w: 40, ht: 36, hb: 36, p: 3 }],
    { seg, step: full ? 8 : 20, col: hullCol([0.44, 0.44, 0.43], 4) });
  // the spine: four longerons and their bracing, tanks between them
  g.mat(0.7, 0.5, 1, DET.struct); const ST = [0.3, 0.3, 0.31, 0], RU = [0.45, 0.28, 0.14, 0];
  for (const [x, y] of [[-22, -22], [22, -22], [-22, 22], [22, 22]]) g.at(x, y, -40).box(4, 4, 370, ST);
  for (let z = -220; z <= 140; z += 24) { for (const [x, y, w, h] of [[0, -22, 44, 3], [0, 22, 44, 3], [-22, 0, 3, 44], [22, 0, 3, 44]]) g.at(x, y, z).box(w, h, 3, z % 48 === 4 ? RU : ST); }
  g.mat(0.5, 0.35, 1, 0); for (let z = -190; z <= 110; z += 60) for (const a of [0.4, 2.0, 3.6, 5.2]) g.at(Math.cos(a) * 44, Math.sin(a) * 44, z).cyl(16, 16, 50, 24, [0.56, 0.55, 0.52, 0]);
  // radiator wings and cranes
  g.mat(0.5, 0.7, 1, DET.struct); for (const sx of [-1, 1]) { g.at(sx * 120, 0, -80).box(150, 1.6, 90, [0.25, 0.26, 0.28, 0]); for (let k = 0; k < 7; k++) g.at(sx * (60 + k * 21), 0.9, -80).box(1, 1, 90, [0.4, 0.4, 0.42, 0]); g.at(sx * 50, 0, -80).box(30, 6, 12, ST); }
  g.mat(0.6, 0.5, 1, 0); for (const [x, z] of [[-36, 250], [36, 250]]) { g.at(x, 56, z).cyl(5, 5, 8, 16, [0.6, 0.45, 0.12, 0]); g.at(x, 62, z - 40).box(6, 6, 84, [0.62, 0.48, 0.12, 0]); g.at(x, 48, z - 80).box(1, 24, 1, [0.2, 0.2, 0.2, 0]); }
  for (const [x, y, r] of [[-28, -28, 18], [28, -28, 18], [-28, 28, 18], [28, 28, 18]]) engine(g, new Vec3(x, y, -360), r, 30, [1.4, 0.8, 0.4, 1]);
  lights.push([0, 54, 380, 'white'], [-90, 0, 200, 'red'], [90, 0, 200, 'green']);
  if (full) { g.mat(0, 0.4, 4, 0); for (let z = -200; z < 140; z += 30) for (const [x, y] of [[-24, 24], [24, 24]]) g.at(x, y + 3, z).box(1, 1, 1, [1, 0.75, 0.4, 1]); }
  void rng;
  return { geo: g.build(), lights, engines: [[-28, -28, -390, 18], [28, -28, -390, 18], [-28, 28, -390, 18], [28, 28, -390, 18]] };
}

// ---------------------------------------------------------------- the enemy raider: a dark, angular hull with red lights; whole or broken in two
export const RAIDER = Object.freeze({ len: 820 });
const raiderKeys = [{ z: -400, w: 84, ht: 60, hb: 54, p: 1.5 }, { z: -330, w: 110, ht: 84, hb: 60, p: 1.5, ridge: 20 }, { z: -60, w: 140, ht: 96, hb: 58, p: 1.6, ridge: 34, keel: 16 }, { z: 220, w: 92, ht: 62, hb: 40, p: 1.5, ridge: 22, keel: 10 }, { z: 380, w: 24, ht: 18, hb: 12, p: 1.4, ridge: 6 }, { z: 420, w: 2, ht: 3, hb: 2, p: 1.4 }];
export function buildRaider23(level = 0, part = 'whole', cutZ = 0) {
  const g = new Geo(), full = level === 0, rng = makeRng(23041 + (part === 'front' ? 7 : part === 'back' ? 13 : 0)), seg = full ? 48 : 20, lights = [], X = new Vec3(1, 0, 0), Y = new Vec3(0, 1, 0), Z = new Vec3(0, 0, 1);
  const s = part === 'back' ? 1 : -1, torn = part !== 'whole';
  // the torn edge: how far beyond the cut the skin still reaches at each point round the hull (back half: +z, front: -z)
  const jag = []; { let v = 0; for (let j = 0; j <= seg; j++) { v = 0.55 * v + 0.45 * rng(); jag.push(4 + Math.pow(v, 1.5) * 34 * (0.5 + 0.5 * Math.sin(j * 0.9 + 1.3) ** 2)); } jag[seg] = jag[0]; }
  const edge = j => cutZ + s * jag[Math.max(0, Math.min(seg, j))], beyond = (p, j) => torn && s * (p.z - edge(j)) > 0;
  const keys = part === 'whole' ? raiderKeys : part === 'back' ? raiderKeys.filter(k => k.z < cutZ + 60).concat([{ ...resampleAt(cutZ + 60) }]) : [{ ...resampleAt(cutZ - 60) }].concat(raiderKeys.filter(k => k.z > cutZ - 60));
  const RCOL = (i, j, p) => { const an = Math.atan2(p.y, p.x), sn = Math.sin(an), v = 0.86 + 0.24 * (((Math.sin((Math.floor(p.z / 24) * 17 + Math.floor(j / 3)) * 12.9898) * 43758.5453) % 1 + 1) % 1);
    if (sn > 0.08 && sn < 0.16) return [0.5 * v, 0.09 * v, 0.06 * v, 0]; if (sn < -0.6) return [0.14 * v, 0.13 * v, 0.13 * v, 0]; if (sn > 0.7) return [0.34 * v, 0.31 * v, 0.29 * v, 0]; return [0.28 * v, 0.26 * v, 0.25 * v, 0]; };
  g.mat(0.55, 0.48, 1, DET.fleet);
  const L = loft(g, keys, { seg, step: full ? 6 : 20, col: RCOL, capFront: part !== 'back', capBack: part !== 'front', clip: torn ? beyond : null, press: full ? (i, j, r, a) => Math.abs(Math.sin(a) - 0.1) < 0.03 ? 2.2 : Math.abs(Math.sin(a) + 0.4) < 0.02 ? 1.4 : 0 : null });
  // blade fins above and below, red slits of light along the flanks, an armoured prow
  g.mat(0.5, 0.5, 1, DET.fleet);
  const inPart = z => !torn || (part === 'back' ? z < cutZ - 20 : z > cutZ + 20);
  if (inPart(-200)) taper(g, new Vec3(0, 120, -200), X, Y, Z, 8, 260, 2, 120, 70, [0.16, 0.15, 0.15, 0]);
  if (inPart(-150)) taper(g, new Vec3(0, -70, -150), X, Y.clone().scale(-1), Z, 6, 180, 2, 80, 50, [0.16, 0.15, 0.15, 0]);
  g.mat(0, 0.4, 5, 0); for (let z = -340; z < 300; z += 26) { if (!inPart(z)) continue; for (const sx of [-1, 1]) { const rr = resampleAt(z), p = secPoint(rr, sx > 0 ? 0.1 : Math.PI - 0.1); g.at(p[0] + sx * 0.4, p[1], z).box(0.8, 1.2, 14, [1, 0.15, 0.05, 1]); } }
  g.mat(0.55, 0.48, 1, DET.fleet);
  for (const z of [-260, -120, 60, 180]) { if (!inPart(z)) continue; const rr = resampleAt(z), q = secPoint(rr, Math.PI / 2); turret(g, new Vec3(0, q[1] - 2, z), X, Y, Z, 7, [0.2, 0.19, 0.19, 0]); }
  if (part !== 'front') { for (const [x, y, r] of [[-40, 0, 22], [40, 0, 22], [0, 32, 18]]) engine(g, new Vec3(x, y, -400), r, 34, [1.6, 0.5, 0.2, 1]); }
  // side blades (swept, thin), a raised bridge aft, engine pods on the blades' roots
  g.mat(0.5, 0.5, 1, DET.fleet);
  for (const sx of [-1, 1]) { if (inPart(-120)) { const rr = resampleAt(-120), q = secPoint(rr, sx > 0 ? 0.02 : Math.PI - 0.02); taper(g, new Vec3(q[0] - sx * 6, q[1], -120), new Vec3(0, 0, 1), new Vec3(sx, 0, 0), new Vec3(0, 1, 0), 150, 5, 50, 2, 70, [0.2, 0.19, 0.19, 0]);
      g.mat(0, 0.4, 5, 0); g.at(q[0] + sx * 66, q[1], -120 - 40).box(2, 1, 40, [1, 0.15, 0.05, 1]); g.mat(0.5, 0.5, 1, DET.fleet); }
    if (inPart(-300)) { g.at(sx * 70, -10, -300).cyl(16, 13, 150, 20, [0.18, 0.17, 0.17, 0]); engine(g, new Vec3(sx * 70, -10, -375), 13, 24, [1.6, 0.5, 0.2, 1]); } }
  if (inPart(-280)) { taper(g, new Vec3(0, 96, -280), X, Y, Z, 60, 110, 40, 70, 26, [0.22, 0.21, 0.21, 0]); g.mat(0, 0.4, 3, 0); g.at(0, 114, -246.5).box(30, 3, 1, [1, 0.3, 0.12, 1]); g.mat(0.5, 0.5, 1, DET.fleet); }
  if (full && !torn) plating(g, L, rng, { count: 80, len: [2, 6], wid: [1, 3], off: [0.5, 1.2], col: () => { const v = 0.8 + rng() * 0.3; return [0.2 * v, 0.19 * v, 0.19 * v, 0]; } });
  // the torn end of a broken half: the inside of its skin, broken frames and decks, girders sticking out, glowing edges
  if (torn) {
    loft(g, keys.map(k => ({ ...k, w: k.w - 2.5, ht: k.ht - 2.5, hb: k.hb - 2.5, ridge: (k.ridge || 0) * 0.9, keel: (k.keel || 0) * 0.9 })), { seg, step: full ? 6 : 20, inner: true, capFront: false, capBack: false, clip: beyond, col: () => [0.13, 0.12, 0.115, 0] });
    const ringAt = z => { const r = resampleAt(z); return j => secPoint(r, -Math.PI / 2 + j / seg * TAU); };
    g.mat(0.6, 0.6, 1, DET.struct);
    // frames: rings of girders inside the hull every 14 m back from the cut, broken where the tear passes them
    for (let k = 0; k < 4; k++) { const z = cutZ - s * (6 + k * 14) + s * 0, R = ringAt(z);
      for (let j = 0; j < seg; j++) { if (s * (z - edge(j)) > -2 && rng() < 0.6) continue; if (rng() < 0.18) continue; const a = R(j), b = R(j + 1), ca = new Vec3(a[0] * 0.95, a[1] * 0.95, z), cb = new Vec3(b[0] * 0.95, b[1] * 0.95, z), c = ca.clone().add(cb).scale(0.5), d = cb.clone().sub(ca), l = d.len(); if (l < 0.1) continue;
        const ax = d.scale(1 / l), ay = new Vec3(-ax.y, ax.x, 0); obox(g, c, ax, ay, Z, l + 0.4, 3.2, 2.2, [0.24, 0.22, 0.2, 0]); } }
    // decks: floors at several heights, reaching out to different depths into the tear
    for (let y = -46; y <= 96; y += 13) { const r = resampleAt(cutZ - s * 20), half = Math.min(r.w * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y - r.y) / (y > r.y ? r.ht : r.hb), r.p)), 1 / r.p) * 0.94, r.w); if (half < 10) continue;
      for (let x = -half + 6; x < half - 6; x += 12) { const reach = 2 + rng() * 22 * (0.4 + 0.6 * Math.abs(Math.sin(x * 0.05 + y))); const len = 40 + reach; g.at(x, y, cutZ - s * 40 + s * len / 2).box(11.4, 1.1, len, rng() < 0.3 ? [0.3, 0.27, 0.24, 0] : [0.2, 0.19, 0.18, 0]);
        if (rng() < 0.25) g.at(x + (rng() - 0.5) * 8, y + 4.5, cutZ - s * 10 + s * reach * 0.5).box(1.2, 8, 1.2, [0.22, 0.2, 0.19, 0]); } }
    // bulkheads between the decks
    for (let x = -100; x <= 100; x += 34) { const r = resampleAt(cutZ - s * 30); const hy = r.ht * 0.8; g.at(x, (hy - r.hb * 0.8) / 2 + 10, cutZ - s * 30).box(1.6, hy + r.hb * 0.8 - 30, 2, [0.2, 0.19, 0.18, 0]); }
    // girders sticking out of the tear, bent
    for (let k = 0; k < 26; k++) { const j = Math.floor(rng() * seg), a = ringAt(cutZ)(j), base = new Vec3(a[0] * (0.7 + rng() * 0.25), a[1] * (0.7 + rng() * 0.25), cutZ), len = 8 + rng() * 26, dir = new Vec3((rng() - 0.5) * 0.6, (rng() - 0.5) * 0.6, s).normalize();
      if (s * (base.z + dir.z * len - edge(j)) > 2) continue; const c = base.clone().addScaled(dir, len / 2), [bx, by] = basis(dir, Y); obox(g, c, bx, by, dir, 1.2, 1.2, len, [0.26, 0.23, 0.2, 0]); }
    // the skin's torn edge, glowing where it is still hot
    g.mat(0, 0.4, 5, 0);
    for (let j = 0; j < seg; j++) { const a = L.R, zE = edge(j), R0 = resampleAt(zE), p0 = secPoint(R0, -Math.PI / 2 + j / seg * TAU), p1 = secPoint(R0, -Math.PI / 2 + (j + 1) / seg * TAU); void a;
      if (rng() < 0.35) continue; const c = new Vec3((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, zE - s * 3), d = new Vec3(p1[0] - p0[0], p1[1] - p0[1], 0), l = d.len(); if (l < 0.5) continue; const ax = d.scale(1 / l), ay = new Vec3(-ax.y, ax.x, 0);
      obox(g, c, ax, ay, Z, l * (0.4 + rng() * 0.6), 0.9, 1.6, [1, 0.38 + rng() * 0.25, 0.08, 1]); }
    // fires deep inside
    for (let k = 0; k < 14; k++) { const y = -30 + rng() * 110, x = (rng() - 0.5) * 160; g.at(x, y, cutZ - s * (16 + rng() * 26)).box(4 + rng() * 8, 2 + rng() * 4, 2, [1, 0.45, 0.1, 1]); }
    g.mat(0.55, 0.48, 1, DET.fleet);
  }
  if (full) greebles(g, L, rng, { count: torn ? 1600 : 2600, size: 0.7, col: [0.26, 0.24, 0.24, 0], dark: [0.1, 0.095, 0.095, 0], lit: 0.03, avoid: torn ? p => Math.abs(p.z - cutZ) < 60 : null });
  lights.push([0, 40, 420, 'red']);
  return { geo: g.build(), lights };
}
function resampleAt(z) { const R = resample(raiderKeys, 4); let best = R[0]; for (const r of R) if (Math.abs(r.z - z) < Math.abs(best.z - z)) best = r; return { ...best, z }; }

// ---------------------------------------------------------------- a ship in the scene: two levels of detail cross-fading by projected size
const MESH = new Map();
export function fleetShip(gfx, key, build, base, opt = {}) {
  const get = l => { const k = key + ':' + l; if (!MESH.has(k) || MESH.get(k).gfx !== gfx) { const b = build(l); MESH.set(k, { gfx, mesh: gfx.mesh(b.geo), info: b }); } return MESH.get(k); };
  const A = get(0), B = get(1), len = opt.len || 900, sc = opt.scale || 1, [p0, p1] = opt.px || [160, 300];
  const mk = (m, vis) => ({ mesh: m.mesh, pos: base.pos, quat: base.quat, scale: sc, visible: vis, br: len * 0.62 * sc, rim: opt.rim, prog: 'pbrFade', fade: 1, tag: opt.tag || 'fleet' });
  const full = mk(A, true), lite = mk(B, false), info = A.info, tmp = new Vec3();
  return { items: [full, lite], full, lite, info,
    update(gfx, cam, time, fx) {
      const px = cam ? projPx(gfx, cam, base.pos, len * sc) : 1e9, f = Math.min(1, Math.max(0, (px - p0) / (p1 - p0)));
      full.visible = f > 0; full.fade = f; full.fadeInv = false; lite.visible = f < 1; lite.fade = f; lite.fadeInv = true;
      if (!fx) return;
      for (const [x, y, z, r] of info.engines || []) { tmp.set(x * sc, y * sc, z * sc).applyQuat(base.quat).add(base.pos); const c = opt.hot ? [1.6, 0.55, 0.22] : [0.4, 0.68, 1.6]; fx.bbAdd.add(tmp.x, tmp.y, tmp.z, r * 1.25 * sc, c[0], c[1], c[2], 0.45); }
      for (let k = 0; k < (info.lights || []).length; k++) { const [x, y, z, kind] = info.lights[k]; if ((Math.floor(time * 1.2 + k * 0.37) % 3) === 0) continue; tmp.set(x * sc, y * sc, z * sc).applyQuat(base.quat).add(base.pos);
        const c = kind === 'red' ? [4, 0.4, 0.3] : kind === 'green' ? [0.4, 4, 0.6] : [3, 3, 3]; fx.bbAdd.add(tmp.x, tmp.y, tmp.z, 9 * sc, c[0], c[1], c[2], 1); }
    } };
}
