// GALACTICUS V27 — the Battlecruiser seen from outside: the whole warship round the course (src/render/courses/cruiser.js
// builds its interior). Until V26 only the interior was built, so from outside the course looked like what it was, a
// string of corridors in space with two plates round the hangars. Now a hull 3.2 km long encloses all of it: a long prow
// to the bow (+z), a waist on the port flank where the main hangar's mouth opens, a forward sponson over the gun deck, a
// broad stern with wings and a row of seven engines, stepped superstructure with the command tower on the dorsal, gun
// turrets along its edges, armour, machinery and windows; on the starboard flank the hole blown into the starboard
// hangar, its plates torn, and the hull above it ripped open. An original design.
// The hull is drawn only where it can be seen: from outside the ship, and in and round the two hangars, whose openings
// look out. Deeper inside it cannot be seen, so there it is not drawn (hullSeen). The interior is unchanged; nothing of
// the hull comes near the racing corridor (tests/v25-cruiser-audit.mjs).
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo, DET } from '../geo.js';
import { obox, turret, engine, taper } from '../fleetkit.js';

const v3 = (x, y, z) => new Vec3(x, y, z);
const lerp = (a, b, u) => a + (b - a) * u;
// the hull's stations from stern to bow (world metres): starboard and port sides (x), dorsal and keel (y); holeP / holeS:
// the main hangar's mouth (port) / the starboard hangar's breach between this station and the next
export const STATIONS = [
  { z: -1460, xs: -1880, xp: 1000, yt: 105, yb: -200 },
  { z: -540, xs: -1880, xp: 1000, yt: 105, yb: -200 },
  { z: -250, xs: -1080, xp: 276.5, yt: 105, yb: -200 },
  { z: -170, xs: -1080, xp: 77, yt: 105, yb: -200 },
  { z: -156, xs: -1080, xp: 77, yt: 105, yb: -200, holeP: true },
  { z: 196, xs: -1080, xp: 77, yt: 105, yb: -200 },
  { z: 285, xs: -1080, xp: 77, yt: 105, yb: -200 },
  { z: 355, xs: -794, xp: 280, yt: 105, yb: -200 },
  { z: 386.2, xs: -794, xp: 280, yt: 105, yb: -200, holeS: true },
  { z: 850, xs: -794, xp: 280, yt: 105, yb: -200 },
  { z: 1150, xs: -720, xp: 130, yt: 95, yb: -175 },
  { z: 1500, xs: -560, xp: -60, yt: 75, yb: -130 },
  { z: 1850, xs: -400, xp: -230, yt: 50, yb: -85 },
  { z: 2150, xs: -322, xp: -308, yt: 30, yb: -45 },
];
export const HOLE = { lo: -2, hi: 51 }; // the hangars' openings, floor to roof plus the plates round them
const ch = s => ({ ct: Math.min(50, (s.xp - s.xs) * 0.15, (s.yt - s.yb) * 0.3), cb: Math.min(90, (s.xp - s.xs) * 0.2, (s.yt - s.yb) * 0.35) });
// the section at z (linear between stations), or null outside the hull's length
export function sectionAt(z) {
  if (z < STATIONS[0].z || z > STATIONS[STATIONS.length - 1].z) return null;
  let k = 0; while (k < STATIONS.length - 2 && STATIONS[k + 1].z < z) k++;
  const a = STATIONS[k], b = STATIONS[k + 1], u = (z - a.z) / Math.max(1e-6, b.z - a.z), s = { z, xs: lerp(a.xs, b.xs, u), xp: lerp(a.xp, b.xp, u), yt: lerp(a.yt, b.yt, u), yb: lerp(a.yb, b.yb, u) };
  return { ...s, ...ch(s) };
}
// whether a point lies inside the hull (its chamfered section), with a margin (m) inward
export function insideHull(p, margin = 0) {
  const s = sectionAt(p.z); if (!s) return false;
  const x0 = s.xs + margin, x1 = s.xp - margin, y0 = s.yb + margin, y1 = s.yt - margin; if (p.x <= x0 || p.x >= x1 || p.y <= y0 || p.y >= y1) return false;
  const dt = Math.min(p.x - x0, x1 - p.x), db = dt; // distance in from the nearer side
  if (p.y > y1 - s.ct && dt < s.ct - (y1 - p.y)) return false; // under an upper chamfer
  if (p.y < y0 + s.cb && db < s.cb - (p.y - y0)) return false; // over a lower chamfer
  return true;
}
// the main hangar and the starboard hangar, where the hull can be seen from inside the ship
const ROOMS = [{ x0: -84, x1: 90, y0: -12, y1: 62, z0: -170, z1: 210 }, { x0: -805, x1: -654, y0: -12, y1: 62, z0: 372, z1: 864 }];
export const inRoom = p => ROOMS.some(r => p.x > r.x0 && p.x < r.x1 && p.y > r.y0 && p.y < r.y1 && p.z > r.z0 && p.z < r.z1);
// where inside the ship the hull is drawn: round the hangars, the corridors leading into them included (from there their
// mouths can be seen at a slant); deeper in, nothing of it can be seen, and it is not drawn (it costs a quarter of a frame)
const SEE_OUT = [{ x0: -160, x1: 260, y0: -60, y1: 110, z0: -430, z1: 530 }, { x0: -870, x1: -550, y0: -60, y1: 110, z0: 240, z1: 1010 }];
export const hullSeen = p => !insideHull(p, 2) || SEE_OUT.some(r => p.x > r.x0 && p.x < r.x1 && p.y > r.y0 && p.y < r.y1 && p.z > r.z0 && p.z < r.z1);
// the least x a fighter keeps at z: 90 m off the port flank (the battle is fought off it), easing in behind the stern
export function fighterEdge(z) { const z0 = STATIONS[0].z, z1 = STATIONS[STATIONS.length - 1].z, s = sectionAt(Math.max(z0, Math.min(z1, z)));
  return (z < z0 ? lerp(s.xp, 77, Math.min(1, (z0 - z) / 500)) : s.xp) + 90; }

const PAINT = [0.5, 0.51, 0.53], DARK = [0.2, 0.205, 0.215, 0], GUN = [0.27, 0.275, 0.29, 0], LIT = [1, 0.82, 0.55, 1], HAZ = [0.85, 0.62, 0.12, 0];
export function buildCruiserHull(gfx) {
  const O = v3(-440, 0, 0), rng = makeRng(27027), R = () => rng(), g = new Geo(), det = new Geo(), turrets = [], lights = [], engines = [];
  const L = (x, y, z) => v3(x - O.x, y - O.y, z - O.z); // world -> the mesh's own frame
  const tone = (k = 0) => { const v = 0.86 + R() * 0.2 - k; return [PAINT[0] * v, PAINT[1] * v, PAINT[2] * v, 0]; };
  g.mat(0.62, 0.5, 1, DET.capital); det.mat(0.62, 0.5, 1, DET.fleet); // the shell in capital-ship plating (big plates, rows of windows on the flanks)
  // ---------------------------------------------------------------- the hull: twelve points round each section
  const ring = s => { const { ct, cb } = ch(s), lo = s.yb + cb, hi = s.yt - ct, ya = Math.max(lo, Math.min(hi, HOLE.lo)), yb2 = Math.max(lo, Math.min(hi, HOLE.hi));
    return [[s.xp, hi], [s.xp - ct, s.yt], [s.xs + ct, s.yt], [s.xs, hi], [s.xs, yb2], [s.xs, ya], [s.xs, lo], [s.xs + cb, s.yb], [s.xp - cb, s.yb], [s.xp, lo], [s.xp, ya], [s.xp, yb2]].map(([x, y]) => L(x, y, s.z)); };
  const rings = STATIONS.map(ring), BAND = [0.5, 0.51, 0.53];
  // the dorsal a little darker than the flanks, the chamfers catching the light, the belly darkest
  const segCol = (k, z) => { const v = 0.9 + 0.12 * Math.sin(z * 0.013 + k * 1.7); const c = k === 1 ? [0.46, 0.47, 0.49] : k === 0 || k === 2 ? [0.53, 0.54, 0.56] : k === 7 ? [0.3, 0.31, 0.33] : k === 6 || k === 8 ? [0.38, 0.39, 0.41] : BAND; return [c[0] * v, c[1] * v, c[2] * v, 0]; };
  for (let s = 0; s < STATIONS.length - 1; s++) { const A = rings[s], B = rings[s + 1], st = STATIONS[s];
    for (let k = 0; k < 12; k++) { if ((st.holeP && k === 10) || (st.holeS && k === 4)) continue; // the hangars' openings
      const a0 = A[k], b0 = A[(k + 1) % 12], b1 = B[(k + 1) % 12], a1 = B[k]; if (a0.distSq(b0) < 1e-6 && a1.distSq(b1) < 1e-6) continue;
      const n = new Vec3().crossVectors(new Vec3().subVectors(b0, a0).add(new Vec3().subVectors(b1, a1)), new Vec3().subVectors(a1, a0).add(new Vec3().subVectors(b1, b0))).normalize();
      // long faces in strips about 60 m long, so that the plating's tone changes from plate to plate
      const n0 = Math.max(1, Math.round(Math.hypot(a1.x - a0.x, a1.z - a0.z) / 60));
      for (let j = 0; j < n0; j++) { const u0 = j / n0, u1 = (j + 1) / n0, col = segCol(k, st.z + (j + 0.5) * (STATIONS[s + 1].z - st.z) / n0);
        const p = (a, b, u) => new Vec3().copy(a).lerp(b, u), q00 = p(a0, a1, u0), q10 = p(b0, b1, u0), q11 = p(b0, b1, u1), q01 = p(a0, a1, u1);
        g.quad(g.raw(q00, n, col), g.raw(q10, n, col), g.raw(q11, n, col), g.raw(q01, n, col)); } } }
  // the stern face (the engines are set in it) and the bow's point
  { const r = rings[0], c = r.reduce((a, p) => a.add(p), new Vec3()).scale(1 / 12), n = v3(0, 0, -1), ci = g.raw(c, n, [0.3, 0.31, 0.33, 0]), ids = r.map(p => g.raw(p, n, [0.3, 0.31, 0.33, 0])); for (let k = 0; k < 12; k++) g.tri(ci, ids[(k + 1) % 12], ids[k]); }
  { const r = rings[rings.length - 1], c = r.reduce((a, p) => a.add(p), new Vec3()).scale(1 / 12).add(v3(0, 0, 14)), ci = g.raw(c, v3(0, 0, 1), BAND), ids = r.map(p => g.raw(p, v3(0, 0, 1), BAND)); for (let k = 0; k < 12; k++) g.tri(ci, ids[k], ids[(k + 1) % 12]); }
  // ---------------------------------------------------------------- the engines: three great ones and four smaller in the stern face
  const sz = STATIONS[0].z;
  for (const [x, r] of [[-770, 92], [-440, 104], [-110, 92], [-1560, 62], [-1210, 66], [330, 66], [680, 62]]) { const c = L(x, -45, sz); engine(det, c, r, r * 1.6, [0.55, 0.75, 1.6, 1]); engines.push({ p: v3(x, -45, sz - r * 0.2), r }); }
  // ---------------------------------------------------------------- the superstructure: tiers stepping up toward the command tower
  const block = (x, y, z, sx, sy, sz2, b, col) => { const c = L(x, y, z); det.at(c.x, c.y, c.z).bbox(sx, sy, sz2, b, col); };
  const tier = (x, y, z, w0, d0, w1, d1, h, col) => taper(det, L(x, y, z), v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1), w0, d0, w1, d1, h, col); // base centre, steep sides
  det.mat(0.62, 0.5, 1, DET.capital); // the superstructure's plating: bigger plates, rows of windows
  tier(-500, 104, -600, 980, 1500, 950, 1470, 37, tone()); tier(-500, 141, -790, 780, 1040, 750, 1010, 34, tone(0.02)); tier(-500, 175, -960, 560, 600, 530, 570, 40, tone(0.03));
  tier(-500, 215, -1060, 150, 170, 120, 140, 80, tone(0.05)); block(-500, 309, -1060, 420, 28, 100, 6, tone(0.06)); block(-500, 326, -1066, 260, 8, 70, 3, tone(0.1)); // the tower and its bridge
  det.mat(0, 0.4, 4, 0); { const c = L(-500, 309, -1009.6); det.at(c.x, c.y, c.z).box(400, 3.4, 0.8, LIT); const c2 = L(-500, 309, -1110.4); det.at(c2.x, c2.y, c2.z).box(400, 2.2, 0.8, LIT);
    for (const sd of [-1, 1]) { const c3 = L(-500 + sd * 210.4, 309, -1060); det.at(c3.x, c3.y, c3.z).box(0.8, 3, 80, LIT); }
    for (const [zc, d0, d1, yb, h, w] of [[-600, 1500, 1470, 104, 37, 900], [-790, 1040, 1010, 141, 34, 700], [-960, 600, 570, 175, 40, 500]]) { // window bands on the tiers' sloped fronts
      const y = yb + h - 6, z = zc + d0 / 2 - (y - yb) / h * (d0 - d1) / 2 + 0.5, c4 = L(-500, y, z); det.at(c4.x, c4.y, c4.z).box(w, 1.6, 0.8, LIT); } }
  det.mat(0.62, 0.5, 1, DET.capital);
  for (const [x, z, h] of [[-640, -1080, 70], [-360, -1090, 54], [-520, -1100, 96], [-455, -1050, 40]]) block(x, 330 + h / 2, z, 4, h, 4, 1, DARK);
  { const c = L(-500, 352, -1140); det.at(c.x, c.y, c.z, new Quat().setAxisAngle(1, 0, 0, -0.5)).bbox(140, 40, 3, 1, DARK); } // a flat sensor array, tilted aft
  // the forward ridge along the prow and the main batteries on it
  tier(-257, 90, 760, 240, 900, 214, 870, 44, tone()); tier(-257, 134, 640, 140, 520, 120, 496, 20, tone(0.04)); det.mat(0.62, 0.5, 1, DET.fleet);
  for (const [z, s, y] of [[1000, 24, 134], [1140, 22, 134], [470, 20, 154]]) { const c = L(-257, y, z); turret(det, c, v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1), s, GUN); }
  // the stern wings' tops: raised armour, a heat-sink fin on each wing
  block(-1460, 117, -1250, 720, 24, 380, 8, tone()); block(560, 117, -1250, 720, 24, 380, 8, tone());
  block(-1460, 160, -1300, 12, 80, 260, 3, DARK); block(560, 160, -1300, 12, 80, 260, 3, DARK);
  // the keel: a ridge under the hull, sensor blisters
  block(-440, -205, -560, 320, 30, 1500, 10, tone(0.06)); block(-257, -195, 760, 220, 50, 880, 8, tone(0.06));
  // ---------------------------------------------------------------- turrets along the dorsal edges (the port ones fire on the rebel fleet)
  const dorsalEdge = (z, side) => { const s = sectionAt(z); return side > 0 ? s.xp - s.ct - 34 : s.xs + s.ct + 34; };
  for (const z of [-1380, -1180, -820, -640, -470, -280, -90, 110, 420, 620, 820, 1040]) for (const side of [1, -1]) { const s = sectionAt(z); if (!s) continue;
    const x = dorsalEdge(z, side), c = L(x, s.yt, z), out = v3(side, 0, 0), ax = v3(0, 0, side); turret(det, c, ax, v3(0, 1, 0), out, 12, GUN);
    if (side > 0) turrets.push({ c: v3(x, s.yt + 14, z), dir: v3(0.9, 0.42, 0).normalize() }); }
  // ---------------------------------------------------------------- armour and machinery over the hull
  // the flanks' armour: belts of long plates above and below, ribs between them where the plates meet
  const flank = (z0, z1, side, y0, y1, off, col) => { const s0 = sectionAt(z0), s1 = sectionAt(z1); if (!s0 || !s1) return; const x0 = side > 0 ? s0.xp : s0.xs, x1 = side > 0 ? s1.xp : s1.xs; if (Math.abs(x0 - x1) > 0.5) return;
    const c = L(x0 + side * off / 2, (y0 + y1) / 2, (z0 + z1) / 2); det.at(c.x, c.y, c.z).bbox(off, y1 - y0, z1 - z0, Math.min(1.2, off * 0.4), col); };
  const holes = [[-168, 208, 1], [374, 862, -1]], inHole = (z0, z1, side, y0, y1) => holes.some(([a, b, sd]) => sd === side && z1 > a && z0 < b && y1 > HOLE.lo - 16 && y0 < HOLE.hi + 6);
  for (const side of [1, -1]) for (let k = 0; k < STATIONS.length - 1; k++) { const a = STATIONS[k], b = STATIONS[k + 1]; if (Math.abs((side > 0 ? a.xp : a.xs) - (side > 0 ? b.xp : b.xs)) > 0.5 || b.z - a.z < 40) continue;
    const n = Math.max(1, Math.round((b.z - a.z) / 130)), L0 = (b.z - a.z) / n;
    for (let j = 0; j < n; j++) { const z0 = a.z + j * L0 + 3, z1 = a.z + (j + 1) * L0 - 3, col = tone(0.1);
      flank(z0, z1, side, 62, 84, 2.6, col); flank(z0, z1, side, -122, -98, 2.6, col); if (!inHole(z0, z1, side, -44, -28)) flank(z0, z1, side, -44, -28, 1.8, tone(0.06));
      if (j > 0 && !inHole(z0 - 8, z0 + 2, side, -98, 62)) flank(z0 - 6, z0, side, -98, 62, 1.6, tone(0.12)); // a rib where two plates meet
      det.mat(0, 0.4, 2.4, 0); for (let zz = z0 + 8; zz < z1 - 20; zz += 46) { const xF = side > 0 ? a.xp : a.xs, c = L(xF + side * 0.5, 59, zz + 9); det.at(c.x, c.y, c.z).box(0.6, 0.7, 18, [0.75, 0.85, 1, 1]); } det.mat(0.62, 0.5, 1, DET.fleet); } } // strip lights under the belt
  // machinery on the dorsal: blocks, vents, tanks, masts; none on the superstructure's footprint
  const onTier = (x, z) => (Math.abs(x + 500) < 500 && z > -1360 && z < 160) || (Math.abs(x + 257) < 125 && z > 300 && z < 1220) || (Math.abs(x + 440) < 30 && z < -1360);
  // (in yards: clusters of it, with clean plating between them)
  const yards = []; for (let k = 0; k < 46; k++) { const z = -1420 + R() * 3300, sc = sectionAt(z); if (!sc) continue; const x = lerp(sc.xs + sc.ct + 30, sc.xp - sc.ct - 30, R()); if (!onTier(x, z)) yards.push([x, z, 30 + R() * 70]); }
  const gauss = () => (R() + R() + R() - 1.5) / 1.5;
  for (let n = 0, tries = 0; n < 900 && tries < 9000; tries++) { const [yx, yz, yr] = yards[tries % yards.length], z = yz + gauss() * yr * 1.6, s = sectionAt(z); if (!s) continue; const x = yx + gauss() * yr;
    if (x < s.xs + s.ct + 8 || x > s.xp - s.ct - 8 || onTier(x, z)) continue;
    const w = 5 + R() * R() * 40, d = 5 + R() * R() * 50, h = 1.5 + R() * R() * 14, c = L(x, s.yt + h / 2 - 0.4, z), col = R() < 0.45 ? DARK : tone(0.04);
    obox(det, c, v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1), w, h, d, col); n++;
    if (R() < 0.25) obox(det, L(x, s.yt + h + 1.2, z), v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1), w * 0.4, 2.4, d * 0.4, DARK);
    if (R() < 0.05) obox(det, L(x, s.yt + h + 14, z), v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1), 1.6, 28, 1.6, DARK);
    if (R() < 0.06) { obox(det, L(x, s.yt + h + 0.3, z + d * 0.3), v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1), w * 0.5, 0.5, 1.2, LIT); } }
  // machinery on the flanks and the chamfers (oriented with the face)
  for (let n = 0, tries = 0; n < 700 && tries < 6000; tries++) { const z = -1440 + R() * 3500, s = sectionAt(z); if (!s) continue; const side = R() < 0.5 ? 1 : -1, where = R();
    let c, nrm; const xF = side > 0 ? s.xp : s.xs;
    const sa = sectionAt(z - 2), sb = sectionAt(z + 2); if (!sa || !sb) continue; const dx = ((side > 0 ? sb.xp : sb.xs) - (side > 0 ? sa.xp : sa.xs)) / 4; // the side's slope (the shoulders, the prow)
    const az = v3(dx, 0, 1).normalize(); let d = 6 + R() * 50;
    if (where < 0.55) { const y = lerp(s.yb + s.cb + 6, s.yt - s.ct - 6, R()); if (inHole(z - 40, z + 40, side, y - 10, y + 10)) continue; c = v3(xF, y, z); nrm = v3(side, 0, -side * dx).normalize(); }
    else if (Math.abs(dx) > 0.02) continue; // (on the chamfers only where the side runs straight)
    else if (where < 0.8) { const u = R(); c = v3(xF - side * s.ct * u, s.yt - s.ct * (1 - u), z); nrm = v3(side, 1, 0).normalize(); }
    else { const u = R(); c = v3(xF - side * s.cb * u, s.yb + s.cb * (1 - u), z); nrm = v3(side, -1, 0).normalize(); }
    if (Math.abs(dx) > 0.02) d = Math.min(d, 18); // short along a sloped side, so they stay on it
    const w = 4 + R() * 26, h = 1 + R() * 5, ax = new Vec3().crossVectors(nrm, az).normalize();
    obox(det, L(c.x + nrm.x * (h / 2 - 0.3), c.y + nrm.y * (h / 2 - 0.3), c.z), ax, nrm, az, w, h, d, R() < 0.4 ? DARK : tone(0.05)); n++; }
  // ---------------------------------------------------------------- the main hangar's mouth: its frame and the reveal back to the hangar
  const frame = (side, z0, z1, xF, xIn, broken) => {
    const c = (x, y, z) => L(x, y, z), F = side; det.mat(0.7, 0.45, 1, DET.struct);
    // the reveal: top, bottom and ends, from the hull's face to the hangar's open side
    const quadW = (p0, p1, p2, p3, n, col) => det.quad(det.raw(p0, n, col), det.raw(p1, n, col), det.raw(p2, n, col), det.raw(p3, n, col));
    quadW(c(xF, HOLE.hi, z0), c(xIn, HOLE.hi, z0), c(xIn, HOLE.hi, z1), c(xF, HOLE.hi, z1), v3(0, -1, 0), [0.24, 0.245, 0.26, 0]);
    quadW(c(xF, HOLE.lo, z0), c(xF, HOLE.lo, z1), c(xIn, HOLE.lo, z1), c(xIn, HOLE.lo, z0), v3(0, 1, 0), [0.24, 0.245, 0.26, 0]);
    quadW(c(xF, HOLE.lo, z0), c(xIn, HOLE.lo, z0), c(xIn, HOLE.hi, z0), c(xF, HOLE.hi, z0), v3(0, 0, 1), [0.24, 0.245, 0.26, 0]);
    quadW(c(xF, HOLE.lo, z1), c(xF, HOLE.hi, z1), c(xIn, HOLE.hi, z1), c(xIn, HOLE.lo, z1), v3(0, 0, -1), [0.24, 0.245, 0.26, 0]);
    // the frame on the face: sill, lintel and jambs standing out of it, hazard paint, lights
    const fx0 = xF + F * 2.2, len = z1 - z0, zc = (z0 + z1) / 2;
    for (const [y, h] of [[HOLE.lo - 6, 12], [HOLE.hi + 2, 4]]) { const p = c(fx0, y, zc); det.at(p.x, p.y, p.z).bbox(4.4, h, len + 24, 1, [0.26, 0.265, 0.28, 0]); }
    for (const z of [z0 - 6, z1 + 6]) { const p = c(fx0, (HOLE.lo + HOLE.hi) / 2 - 3, z); det.at(p.x, p.y, p.z).bbox(4.4, HOLE.hi - HOLE.lo + 14, 12, 1, [0.26, 0.265, 0.28, 0]); }
    det.mat(0.3, 0.6, 1, 0); for (let z = z0; z < z1; z += 16) { const p = c(fx0 + F * 2.3, HOLE.lo - 2, z + 4); det.at(p.x, p.y, p.z).box(0.3, 3, 8, HAZ); }
    det.mat(0, 0.4, 4, 0); for (let z = z0 + 10; z < z1; z += 30) { const p = c(fx0 + F * 2.4, HOLE.hi + 2, z); det.at(p.x, p.y, p.z).box(0.4, 1.2, 3, LIT); lights.push({ p: v3(p.x + O.x, p.y + O.y, p.z + O.z), kind: 'amber' }); }
    det.mat(0.62, 0.5, 1, DET.fleet);
    if (broken) { // the breach: plates torn outward round the hole, scorched
      for (let k = 0; k < 46; k++) { const along = z0 + R() * len, top = R() < 0.5, y = top ? HOLE.hi - R() * 6 : HOLE.lo + R() * 6, l = 8 + R() * 26, p = c(xF + F * (2 + R() * 9), y, along);
        const q = new Quat().setAxisAngle(R() - 0.5, R() - 0.5, R() - 0.5, 0.6 + R() * 1.2); det.at(p.x, p.y, p.z, q).bbox(1.2 + R() * 1.5, 6 + R() * 10, l, 0.4, R() < 0.6 ? [0.1, 0.095, 0.09, 0] : [0.33, 0.3, 0.27, 0]); }
      for (let k = 0; k < 18; k++) { const z = z0 + R() * len, y = R() < 0.5 ? HOLE.hi + 4 + R() * 20 : HOLE.lo - 14 - R() * 30, p = c(xF + F * 0.6, y, z); det.at(p.x, p.y, p.z).box(1, 10 + R() * 16, 20 + R() * 50, [0.07, 0.065, 0.06, 0]); } }
  };
  frame(1, -156, 196, 77, 72, false); frame(-1, 386.2, 850, -794, -790.4, true); // to the hangars' own mouth frames (cruiser.js), whose outer faces lie at x 72 and -790.4
  // the hull torn open over the starboard hangar: the dorsal plates broken away above its holed roof
  { const s = sectionAt(600), x0 = -760, x1 = -660; for (let k = 0; k < 30; k++) { const z = 420 + R() * 400, x = lerp(x0, x1, R()), p = L(x, s.yt + 1 + R() * 3, z), q = new Quat().setAxisAngle(R() - 0.5, 0.2, R() - 0.5, 0.3 + R() * 0.8);
      det.at(p.x, p.y, p.z, q).bbox(10 + R() * 30, 1.4, 10 + R() * 30, 0.5, R() < 0.5 ? [0.08, 0.075, 0.07, 0] : tone(0.15)); } }
  // ---------------------------------------------------------------- running lights at the extremities
  const tip = STATIONS[STATIONS.length - 1]; lights.push({ p: v3((tip.xs + tip.xp) / 2, (tip.yt + tip.yb) / 2, tip.z + 16), kind: 'white' });
  for (const [z, side] of [[-1250, 1], [-1250, -1], [-700, 1], [-700, -1], [600, 1], [1000, -1], [1000, 1], [1650, 1], [1650, -1]]) { const sc = sectionAt(z); lights.push({ p: v3((side > 0 ? sc.xp : sc.xs) + side * 4, sc.yt - sc.ct - 4, z), kind: side > 0 ? 'red' : 'green' }); }
  for (const [x, y, z] of [[-500, 452, -1100], [-500, 330, -1060], [-1460, 204, -1300], [560, 204, -1300]]) lights.push({ p: v3(x, y, z), kind: 'white' });
  // the shell is closed and wound outward, so its inner faces are skipped; the fittings on it are drawn from both sides
  const items = [{ mesh: gfx.mesh(g.build()), prog: 'pbr', pos: O.clone(), quat: new Quat(), visible: true, cast: false, cull: true, tag: 'hull', br: 2300 },
    { mesh: gfx.mesh(det.build()), prog: 'pbr', pos: O.clone(), quat: new Quat(), visible: true, cast: false, tag: 'hull', br: 2300 }];
  return { items, turrets, lights, engines, O };
}

// The pre-race reveal: from high off the bow (the whole ship in the sun), across the prow and down the port flank, where
// the battle is fought, to the main hangar's mouth, through it and onto the player's grid slot (camera.js flyover)
export function cruiserIntro() {
  return { pts: [v3(-1800, 1300, 4700), v3(500, 520, 2650), v3(820, 90, 620), v3(170, 25, 40)], look: v3(-450, 0, -100), dur: 7 };
}
// fixed cameras outside the ship for the menu's preview (camera.js broadcast): position and the point looked at
export const VANTAGE = [
  { pos: v3(2600, 520, 1900), at: v3(-500, 0, -200) }, { pos: v3(900, 140, 300), at: v3(60, 20, 0) }, { pos: v3(-300, 900, 4100), at: v3(-400, 0, 600) },
  { pos: v3(-3400, 600, -2600), at: v3(-500, 0, -400) }, { pos: v3(-2200, 140, 700), at: v3(-794, 25, 600) }, { pos: v3(400, 260, -3400), at: v3(-500, 0, -1460) },
];
