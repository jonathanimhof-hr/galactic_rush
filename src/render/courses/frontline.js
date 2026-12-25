// GALACTIC RUSH V20 — Frontline, a planetary invasion. The lap starts on the runway of Bastion, a forward base under
// attack, runs through the breach blown in the great defensive wall, across no man's land, past the invaders' landing
// zone, through the torn hull of a capital ship that crashed in the battle, climbs Gun Ridge past the defenders' giant
// guns, threads the citadel's defence grid under its energy shield and dives back across the river valley to the base.
// Overhead the fleets fight: capital ships exchange fire, fighters swarm, flak bursts, burning ships fall and crash on
// the horizon, dropships come down in waves, explosions flash all round. The invasion zone's obstacles keep changing
// with the race clock (src/sim/front.js): artillery strikes (marker, then blast), dropships landing in the course and
// lifting off, wreckage falling from the battle; they and the citadel's laser fences and the drones crossing no man's
// land are drawn where they collide at every moment (frontbattle.js). Every solid thing inside the racing corridor is
// drawn exactly where it collides (the course data's obstacles, src/sim/tracks-v20.js; drawn in frontparts.js); nothing
// else reaches into it (tests/v20-frontline-audit.mjs).
// This file builds the ground (the battlefield near the course, the land out to the horizon, the river), the light and
// the sky's smoke, the announcements, and calls the other parts every frame.
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo } from '../geo.js';
import { hexField, gates, pickups, routeGuides, v3 } from './common.js';
import { Frustum } from '../lod.js';
import { ensurePrograms, Clearance, domeGeo, fbm2, ridged2 } from './v9kit.js';
import { ensureV10Programs } from './v10kit.js';
import { ensureEdenPrograms } from './edenkit.js';
import { ensureLiftPrograms } from './liftkit.js';
import { ensureFrontPrograms } from './frontkit.js';
import { buildFrontParts } from './frontparts.js';
import { buildFrontBattle } from './frontbattle.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

export function buildFrontline(gfx, t) {
  ensurePrograms(gfx); ensureV10Programs(gfx); ensureEdenPrograms(gfx); ensureLiftPrograms(gfx); ensureFrontPrograms(gfx);
  const rng = makeRng(t.def.seed * 41 + 7), R = () => rng(), items = [], N = t.N, clear = new Clearance(t);
  const okS = (p, r, m = 4) => clear.sphere(p, r, m);
  const tagOf = new Array(N); for (const [tag, ids] of t.tags) for (const i of ids) tagOf[i] = tag;
  const at = tag => t.tags.get(tag) || [];
  const W = { t, okS, R, rng, at, tagOf, clear };

  // ---------------------------------------------------------------- the course's samples in a grid, for the ground
  const SC = 60, sgrid = new Map(), gk = (a, b) => (a + 4096) * 8192 + b + 4096, PX = new Float64Array(N), PZ = new Float64Array(N); // (numeric keys and flat arrays: this runs for every vertex of the ground)
  for (let i = 0; i < N; i++) { const p = t.pos[i], k = gk(Math.floor(p.x / SC), Math.floor(p.z / SC)); PX[i] = p.x; PZ[i] = p.z; let a = sgrid.get(k); if (!a) sgrid.set(k, a = []); a.push(i); }
  // the nearest sample in plan within `reach` metres (null if none): its index, the lateral offset along its binormal and
  // the distance along its tangent
  const near = (x, z, reach = 140) => { let best = null, bd = reach * reach; const r = Math.ceil(reach / SC), cx = Math.floor(x / SC), cz = Math.floor(z / SC);
    for (let a = cx - r; a <= cx + r; a++) for (let b = cz - r; b <= cz + r; b++) { const s = sgrid.get(gk(a, b)); if (!s) continue;
      for (let n = 0; n < s.length; n++) { const i = s[n], dx = PX[i] - x, dy = PZ[i] - z, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } } }
    if (best === null) return null; const p = t.pos[best], B = t.bin[best], bl = Math.hypot(B.x, B.z) || 1, Tn = t.tan[best], tl = Math.hypot(Tn.x, Tn.z) || 1;
    return { i: best, lat: ((x - p.x) * B.x + (z - p.z) * B.z) / bl, along: ((x - p.x) * Tn.x + (z - p.z) * Tn.z) / tl, d: Math.sqrt(bd) }; };
  W.near = near;
  // the corridor's floor at a lateral offset from a sample (its bank tilts it)
  const floorAt = (i, lat) => { const p = t.pos[i], B = t.bin[i], Nn = t.nrm[i], l = clamp(lat, -t.w[i], t.w[i]); return p.y + B.y * l - Nn.y * t.h[i]; };
  W.floorAt = floorAt;

  // ---------------------------------------------------------------- the landscape
  // Gun Ridge: the course's climb, the citadel and the descent run along its crest; a massif round the citadel
  const ridgeIds = [...at('ridge'), ...at('citadel'), ...at('descent')];
  let mx = 0, mz = 0; for (const i of at('citadel')) { mx += t.pos[i].x; mz += t.pos[i].z; } mx /= at('citadel').length; mz /= at('citadel').length; W.citadelC = v3(mx, 0, mz);
  const ridgeSet = new Set(ridgeIds), RG = 200, rgrid = new Map(); for (const i of ridgeIds) { const k = gk(Math.floor(t.pos[i].x / RG), Math.floor(t.pos[i].z / RG)); let a = rgrid.get(k); if (!a) rgrid.set(k, a = []); a.push(i); }
  const nearRidge = (x, z) => { let best = -1, bd = 1e18; const cx = Math.floor(x / RG), cz = Math.floor(z / RG); for (let a = cx - 3; a <= cx + 3; a++) for (let b = cz - 3; b <= cz + 3; b++) { const l = rgrid.get(gk(a, b)); if (!l) continue; for (const i of l) { const dx = PX[i] - x, dy = PZ[i] - z, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } } }
    if (best < 0) return null; const p = t.pos[best], B = t.bin[best], bl = Math.hypot(B.x, B.z) || 1; return { i: best, lat: ((x - p.x) * B.x + (z - p.z) * B.z) / bl, d: Math.sqrt(bd) }; };
  // the river: across the course's river section, meandering, from horizon to horizon
  const ri = at('river')[Math.floor(at('river').length / 2)], rp = t.pos[ri], rt = t.tan[ri], rdir = v3(t.bin[ri].x, 0, t.bin[ri].z).normalize();
  const riverPt = s => { const m = 140 * Math.sin(s / 900) + 60 * Math.sin(s / 310 + 1); return v3(rp.x + rdir.x * s + rt.x * m * 0.6, 0, rp.z + rdir.z * s + rt.z * m * 0.6); };
  const RIVER = []; for (let s = -9000; s <= 9000; s += 30) RIVER.push(riverPt(s));
  const riverDist = (x, z) => { let bd = 1e18; // distance in plan to the river's line (coarse search, then fine)
    let k0 = 0; for (let k = 0; k < RIVER.length; k += 8) { const d = (RIVER[k].x - x) ** 2 + (RIVER[k].z - z) ** 2; if (d < bd) { bd = d; k0 = k; } }
    for (let k = Math.max(0, k0 - 10); k < Math.min(RIVER.length, k0 + 10); k++) { const d = (RIVER[k].x - x) ** 2 + (RIVER[k].z - z) ** 2; if (d < bd) bd = d; }
    return Math.sqrt(bd); };
  W.river = RIVER; W.riverDist = riverDist;
  // shell craters: thick in no man's land, scattered elsewhere (none on the course's own floor: the ground there is held down anyway)
  const craters = [];
  { const nm = at('nomans'); for (let k = 0; craters.length < 320 && k < 3000; k++) { const i = nm[Math.floor(R() * nm.length)], p = t.pos[i], B = t.bin[i], side = R() < 0.5 ? -1 : 1, d = (R() < 0.35 ? R() * 40 : 30 + Math.pow(R(), 0.7) * 420) * side;
      craters.push({ x: p.x + B.x * d + (R() - 0.5) * 40, z: p.z + B.z * d + (R() - 0.5) * 40, r: 5 + Math.pow(R(), 2) * 22, dep: 0 }); }
    for (let k = 0; k < 160; k++) { const i = Math.floor(R() * N), p = t.pos[i], B = t.bin[i], d = (R() < 0.5 ? -1 : 1) * (40 + R() * 700); craters.push({ x: p.x + B.x * d, z: p.z + B.z * d, r: 4 + Math.pow(R(), 2) * 16, dep: 0 }); }
    for (const c of craters) c.dep = c.r * (0.28 + 0.15 * R()); }
  const CC = 40, cgrid = new Map(); craters.forEach((c, k) => { for (let a = Math.floor((c.x - c.r * 1.6) / CC); a <= Math.floor((c.x + c.r * 1.6) / CC); a++) for (let b = Math.floor((c.z - c.r * 1.6) / CC); b <= Math.floor((c.z + c.r * 1.6) / CC); b++) { const kk = a + ',' + b; let l = cgrid.get(kk); if (!l) cgrid.set(kk, l = []); l.push(k); } });
  W.craters = craters;
  // Bastion's aprons: concrete round the start, its runway along the start straight
  const startIds = new Set([...at('final').slice(-30), ...at('start'), ...at('base').slice(0, 40)]);
  // the natural ground (before the corridor holds it down) and its land use: [height, land use, burn]
  function natural(x, z) {
    let y = 4 + 9 * fbm2(x / 900, z / 900, 3, 4) + 3 * fbm2(x / 170, z / 170, 5, 3) - 4;
    let lu = 0, burn = 0;
    // the ridge: its crest follows the course's floor where the course runs along it; the massif round the citadel
    const dc = Math.hypot(x - mx, z - mz); y = Math.max(y, 150 * Math.exp(-(dc * dc) / (2 * 700 * 700)) * (0.85 + 0.3 * ridged2(x / 400, z / 400, 7, 3)));
    const nr = nearRidge(x, z);
    if (nr && nr.d < 700) { const n = nr, crest = floorAt(n.i, 0) - 0.8, off = Math.max(0, Math.abs(n.lat) - t.w[n.i] - 10); y = Math.max(y, crest - off * (0.55 + 0.25 * fbm2(x / 120, z / 120, 9, 2)) - 18 * smooth(0, 1, off / 400)); }
    // the river's valley
    const rd = riverDist(x, z); if (rd < 420) { const bed = -7 + 6 * smooth(20, 70, rd); y = Math.min(y, bed + Math.max(0, rd - 70) * 0.06 * (1 + fbm2(x / 80, z / 80, 11, 2))); if (rd < 70) lu = 0.5; }
    // craters, with their raised rims; the ground round them shelled and scorched
    const cl = cgrid.get(Math.floor(x / CC) + ',' + Math.floor(z / CC));
    if (cl) for (const k of cl) { const c = craters[k], d = Math.hypot(x - c.x, z - c.z) / c.r; if (d > 1.6) continue;
      y += d < 1 ? -c.dep * (1 - d * d) : c.dep * 0.35 * Math.sin(Math.PI * (d - 1) / 0.6); burn = Math.max(burn, smooth(1.6, 0.6, d) * 0.7); }
    const nn = near(x, z, 480); if (nn && tagOf[nn.i] === 'nomans') lu = Math.max(lu, smooth(480, 200, nn.d)); // the shelled ground of no man's land
    return [y, lu, burn];
  }
  // the ground everywhere: the natural ground, held down under the corridor (just below its floor) and rising from its
  // edges at most as steeply as a cut slope; flattened into Bastion's aprons and the citadel's yards
  function ground(x, z) {
    let [y, lu, burn] = natural(x, z);
    const n = near(x, z, 160);
    if (n) { const i = n.i, ax = Math.abs(n.lat), w = t.w[i], base = floorAt(i, n.lat) - 0.6, edge = Math.max(0, ax - w - 2);
      if (Math.abs(n.along) < 30) {
        const lim = base + edge * (tagOf[i] === 'ridge' || tagOf[i] === 'citadel' || tagOf[i] === 'descent' ? 0.55 : 0.8);
        // the aprons and the runway: level ground just under the floor along the start; the citadel's paved yards
        if (startIds.has(i) && ax < 160) { y = base + Math.max(0, ax - 120) * 0.05; lu = ax < 38 ? 0.75 : 0.25; burn = 0; }
        else if (tagOf[i] === 'citadel' && ax < 120) { y = ax < 60 ? base : Math.min(y, base); lu = 0.25; } // the citadel's yards
        y = Math.min(y, lim);
      } }
    return [y, lu, burn];
  }
  W.ground = (x, z) => ground(x, z)[0];

  // the ground's colour by region
  const soilCol = (x, z, y) => { const n = fbm2(x / 260, z / 260, 13, 2), m = fbm2(x / 90, z / 90, 15, 2), rk = smooth(60, 160, y), dry = smooth(0.45, 0.7, fbm2(x / 520, z / 520, 19, 3));
    const base = [0.33 + 0.07 * n, 0.27 + 0.05 * n, 0.2 + 0.03 * n], grass = [0.24, 0.23, 0.13], grey = [0.32, 0.3, 0.28], k = (1 - dry) * 0.55 * (0.6 + 0.4 * m);
    return [base[0] * (1 - k) + grass[0] * k - 0.04 * rk + (grey[0] - base[0]) * rk * 0.5, base[1] * (1 - k) + grass[1] * k + (grey[1] - base[1]) * rk * 0.5, base[2] * (1 - k) + grass[2] * k + (grey[2] - base[2]) * rk * 0.5, 1]; };

  // ---------------------------------------------------------------- the battlefield's ground near the course, in chunks
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (const p of t.pos) { mnx = Math.min(mnx, p.x); mxx = Math.max(mxx, p.x); mnz = Math.min(mnz, p.z); mxz = Math.max(mxz, p.z); }
  const G0x = mnx - 1000, G0z = mnz - 1000, GS = 12, GX = Math.ceil((mxx - mnx + 2000) / GS), GZ = Math.ceil((mxz - mnz + 2000) / GS);
  W.nearBox = [G0x, G0z, G0x + GX * GS, G0z + GZ * GS];
  const H = new Float32Array((GX + 1) * (GZ + 1)), LU = new Float32Array(H.length), BU = new Float32Array(H.length);
  for (let b = 0; b <= GZ; b++) for (let a = 0; a <= GX; a++) { const [y, lu, bu] = ground(G0x + a * GS, G0z + b * GS), k = b * (GX + 1) + a; H[k] = y; LU[k] = lu; BU[k] = bu; }
  // V28: the ground never above the corridor's floor inside it. ground() holds it down at the grid's vertices, but a
  // cell across the wall interpolates between a vertex held down inside and one up the slope outside, and up to V27 it
  // stood up to 3 m over the floor near the walls (a ship skimming the floor there sank into it). The floor is sampled
  // every 2 m; where the drawn ground (the grid's triangles) is less than 0.25 m under it, the corners of that triangle
  // that stand higher are lowered together, just as far as needed; nothing else of the ground changes.
  // (tests/v28-frontline-ground-audit.mjs)
  const lowered = new Uint8Array(H.length), floorPts = [];
  for (let i = 0; i < N; i++) { const w = t.w[i], h = t.h[i], T = t.tan[i], nl = Math.max(1, Math.ceil(w));
    for (let l = 0; l <= nl; l++) for (const al of [-0.5, 0, 0.5]) { const p = t.pointAt(i, -w + 2 * w * l / nl, -h); floorPts.push(p.x + T.x * al * t.D, p.y + T.y * al * t.D, p.z + T.z * al * t.D); } }
  for (let pass = 0; pass < 6; pass++) { let n = 0;
    for (let q = 0; q < floorPts.length; q += 3) { const x = floorPts[q], cap = floorPts[q + 1] - 0.25, z = floorPts[q + 2], fa = (x - G0x) / GS, fb = (z - G0z) / GS, a = Math.floor(fa), b = Math.floor(fb);
      if (a < 0 || b < 0 || a >= GX || b >= GZ) continue; const u = fa - a, v = fb - b, k00 = b * (GX + 1) + a, k10 = k00 + 1, k01 = k00 + GX + 1, k11 = k01 + 1;
      const tri = u + v <= 1 ? [[k00, 1 - u - v], [k10, u], [k01, v]] : [[k11, u + v - 1], [k10, 1 - v], [k01, 1 - u]];
      let y = 0; for (const [k, wk] of tri) y += wk * H[k]; if (y <= cap) continue; n++;
      // lower the corners above the cap by a common amount (none below the cap) until the triangle is under it here
      for (let it = 0; it < 4 && y > cap + 1e-4; it++) { let ws = 0; for (const [k, wk] of tri) if (H[k] > cap + 1e-6) ws += wk; if (ws < 1e-9) break; const d = (y - cap) / ws;
        y = 0; for (const [k, wk] of tri) { if (H[k] > cap + 1e-6) { H[k] = Math.max(cap, H[k] - d); lowered[k] = 1; } y += wk * H[k]; } } }
    if (!n) break; }
  // things standing on the ground beside the course (the laser fences' posts) stand on it where it was lowered
  { const groundA = W.ground; W.ground = (x, z) => { const y = groundA(x, z), a = Math.floor((x - G0x) / GS), b = Math.floor((z - G0z) / GS); if (a < 0 || b < 0 || a >= GX || b >= GZ) return y; const k = b * (GX + 1) + a;
      return lowered[k] || lowered[k + 1] || lowered[k + GX + 1] || lowered[k + GX + 2] ? Math.min(y, W.gridH(x, z)) : y; }; }
  W.gridH = (x, z) => { const fa = (x - G0x) / GS, fb = (z - G0z) / GS, a = clamp(Math.floor(fa), 0, GX - 1), b = clamp(Math.floor(fb), 0, GZ - 1), u = clamp(fa - a, 0, 1), v = clamp(fb - b, 0, 1), k = b * (GX + 1) + a;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + GX + 1] * (1 - u) + H[k + GX + 2] * u) * v; };
  const CH = 32;
  for (let cb = 0; cb < GZ; cb += CH) for (let ca = 0; ca < GX; ca += CH) {
    const na = Math.min(CH, GX - ca), nb = Math.min(CH, GZ - cb), pos = [], nor = [], col = [], mat = [], idx = [];
    let cx = 0, cy = 0, cz = 0;
    for (let b = 0; b <= nb; b++) for (let a = 0; a <= na; a++) { const A = ca + a, Bb = cb + b, k = Bb * (GX + 1) + A, x = G0x + A * GS, z = G0z + Bb * GS, y = H[k];
      const hx = H[Bb * (GX + 1) + Math.min(GX, A + 1)] - H[Bb * (GX + 1) + Math.max(0, A - 1)], hz = H[Math.min(GZ, Bb + 1) * (GX + 1) + A] - H[Math.max(0, Bb - 1) * (GX + 1) + A], nl = Math.hypot(hx, 2 * GS, hz);
      pos.push(x, y, z); nor.push(-hx / nl, 2 * GS / nl, -hz / nl); col.push(...soilCol(x, z, y)); mat.push(0, 0, LU[k], BU[k]); cx += x; cy += y; cz += z; }
    for (let b = 0; b < nb; b++) for (let a = 0; a < na; a++) { const i0 = b * (na + 1) + a; idx.push(i0, i0 + na + 1, i0 + 1, i0 + 1, i0 + na + 1, i0 + na + 2); }
    const nv = (na + 1) * (nb + 1); cx /= nv; cy /= nv; cz /= nv; let r = 0; for (let k = 0; k < nv; k++) r = Math.max(r, Math.hypot(pos[3 * k] - cx, pos[3 * k + 1] - cy, pos[3 * k + 2] - cz));
    items.push({ mesh: gfx.mesh({ pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), mat: new Float32Array(mat), idx: new Uint32Array(idx) }), prog: 'c20ground', visible: true, cast: true, bs: { x: cx, y: cy, z: cz, r }, tag: 'land' });
  }
  // the land out to the horizon: a coarse grid, sunk under the near ground where they overlap
  { const FS = 150, FN = 120, F0x = (mnx + mxx) / 2 - FS * FN / 2, F0z = (mnz + mxz) / 2 - FS * FN / 2, pos = [], nor = [], col = [], mat = [], idx = [], hf = [];
    const [bx0, bz0, bx1, bz1] = W.nearBox;
    for (let b = 0; b <= FN; b++) for (let a = 0; a <= FN; a++) { const x = F0x + a * FS, z = F0z + b * FS, inside = x > bx0 + 40 && x < bx1 - 40 && z > bz0 + 40 && z < bz1 - 40;
      const [y0, lu, bu] = natural(x, z), dEdge = Math.min(Math.abs(a - FN / 2), Math.abs(b - FN / 2)), far = Math.max(Math.abs(a - FN / 2), Math.abs(b - FN / 2)) / (FN / 2);
      const y = (inside ? y0 - 8 : y0) + 220 * smooth(0.55, 1, far) * (0.6 + 0.8 * fbm2(x / 3000, z / 3000, 17, 3)); void dEdge; // distant hills ring the plain
      hf.push(y); pos.push(x, y, z); col.push(...soilCol(x, z, y)); mat.push(0, 0, lu * 0.6, bu * 0.4); }
    for (let b = 0; b <= FN; b++) for (let a = 0; a <= FN; a++) { const k = b * (FN + 1) + a, hx = hf[b * (FN + 1) + Math.min(FN, a + 1)] - hf[b * (FN + 1) + Math.max(0, a - 1)], hz = hf[Math.min(FN, b + 1) * (FN + 1) + a] - hf[Math.max(0, b - 1) * (FN + 1) + a], nl = Math.hypot(hx, 2 * FS, hz); nor.push(-hx / nl, 2 * FS / nl, -hz / nl); void k; }
    // V28: a cell of the far land is left out where the near ground covers it whole (as V25 did on Dune Expanse; up to V27
    // it ran on under the near ground sunk only 8 m, and where the near ground is held down to the course's floor it
    // stood up through the corridor: at the start, at Gun Ridge's foot and along the run home)
    const inBox = (x, z) => x > bx0 + 1 && x < bx1 - 1 && z > bz0 + 1 && z < bz1 - 1;
    for (let b = 0; b < FN; b++) for (let a = 0; a < FN; a++) { const x0 = F0x + a * FS, z0 = F0z + b * FS; if (inBox(x0, z0) && inBox(x0 + FS, z0) && inBox(x0, z0 + FS) && inBox(x0 + FS, z0 + FS)) continue;
      const i0 = b * (FN + 1) + a; idx.push(i0, i0 + FN + 1, i0 + 1, i0 + 1, i0 + FN + 1, i0 + FN + 2); }
    items.push({ mesh: gfx.mesh({ pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), mat: new Float32Array(mat), idx: new Uint32Array(idx) }), prog: 'c20ground', visible: true, tag: 'far land' });
    W.farH = (x, z) => { const fa = (x - F0x) / FS, fb = (z - F0z) / FS, a = clamp(Math.floor(fa), 0, FN - 1), b = clamp(Math.floor(fb), 0, FN - 1); return hf[b * (FN + 1) + a]; }; }
  // the river's water, along its line through the near ground
  { const water = new Geo(); const ww = 46, WCOL = [0.16, 0.15, 0.11]; let prev = null;
    for (let k = 1; k < RIVER.length - 1; k++) { const p = RIVER[k], q = RIVER[k + 1], dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L;
      water.M = [0.8, dx / L, dz / L, 0.6]; const a = water.raw(v3(p.x + nx * ww, -3, p.z + nz * ww), v3(0, 1, 0), [...WCOL, 0.1]), m = water.raw(v3(p.x, -3, p.z), v3(0, 1, 0), [...WCOL, 0.35]), b = water.raw(v3(p.x - nx * ww, -3, p.z - nz * ww), v3(0, 1, 0), [...WCOL, 0.1]);
      if (prev) { water.quad(prev[0], a, m, prev[1]); water.quad(prev[1], m, b, prev[2]); } prev = [a, m, b]; }
    items.push({ mesh: gfx.mesh(water.build()), prog: 'e16water', visible: true, uniforms: { uBank: [0.12, 0.1, 0.07], uDeepW: [0.03, 0.035, 0.03] }, tag: 'water' }); }

  // ---------------------------------------------------------------- the sky: smoke and cloud lit by the fires below
  const SUN = v3(-0.62, 0.14, 0.76).normalize(); // low in the west, red through the smoke
  const U = { uCloud: [3200, 0.00026, 0.72, 0.45], uWind: [0.0022, 0.0009, 0], uFlash: [0, 0, 0, 2500], uCloudLo: [0.1, 0.075, 0.07], uCloudHi: [1.05, 0.55, 0.32], uGlow: [0.2, 0.07, 0.02], uCloud2: [1400, 0.0005, 0.5, 0.6], uWind2: [0.004, 0.002, 0], uScud: [0.07, 0.055, 0.05] };
  const domeIt = { mesh: gfx.mesh(domeGeo(64, 18).build()), prog: 'v9cloud', pos: new Vec3(), quat: new Quat(), scale: 26000, uniforms: U, blend: 'normal', layer: -1, visible: true, tag: 'smoke sky' }; items.push(domeIt);
  const env = { sunDir: SUN, sunCol: [2.65, 1.62, 0.98], fogCol: [0.25, 0.205, 0.18], fog: 0.000145, fogH: [0, 700], sky: 'atmo', zen: [0.045, 0.04, 0.05], hor: [0.62, 0.36, 0.2],
    dirt: 0.45, streak: 0.45, flare: 0.9, envInt: 0.85, expo: 0.86, shafts: 0.6, reverb: 'open', nebA: [0.3, 0.2, 0.15], nebB: [0.4, 0.3, 0.2], nebC: [0.9, 0.7, 0.5], base: [0.03, 0.02, 0.02], neb: 0, seed: 20.3, sat: 1.12, lift: [0.01, 0.006, 0.004], gain: [1.04, 0.98, 0.92] };
  W.env = env; W.sun = SUN; W.skyU = U;

  // ---------------------------------------------------------------- Bastion, the wall, the battlefield, the wreck, the
  // ridge's guns, the citadel and the course's obstacles; then the battle overhead and the invasion zone's hazards
  const parts = buildFrontParts(gfx, t, W, items);
  const battle = buildFrontBattle(gfx, t, W, items);

  // ---------------------------------------------------------------- the course kit
  const hex = hexField(gfx, t, () => true, [0.72, 0.5, 0.32]);
  const gt = gates(gfx, t), pk = pickups(gfx, t), rg = routeGuides(gfx, t, { colL: [1, 0.55, 0.25], colR: [0.45, 0.8, 1], corners: () => [0, 1, 2, 3], open: () => true });
  items.push(...hex.items, ...gt.items, ...pk.items, ...rg.items);

  // ---------------------------------------------------------------- the course's parts, named on the first lap
  const notes = [['base', 'Forward Base Bastion'], ['breach', 'The Breach'], ['nomans', "No Man's Land"], ['lz', 'The Landing Zone'], ['wreck', 'The Crash Site'], ['ridge', 'Gun Ridge'],
    ['citadel', 'The Citadel'], ['descent', 'The Descent'], ['river', 'The River Valley'], ['final', 'Home Stretch']].map(([tag, text]) => ({ i: at(tag)[0], text }));
  let lastTi = -1; const notice = me => { if (!me || me.wrecked || me.lap > 1) return null; const ti = me.ti, prev = lastTi; lastTi = ti; if (prev < 0 || ti === prev) return null;
    for (const n of notes) if (n.i > prev && n.i <= ti && ti - prev < 40) return { text: n.text, style: '', dur: 1.8 }; return null; };

  const fr = new Frustum(), sfx = [];
  return { items, env, notice, W, sfx,
    cull(cam) { fr.set(cam, gfx); parts.cull && parts.cull(fr); battle.cull && battle.cull(fr); },
    hexState: me => { hex.state.ship.copy(me ? me.ship.pos : v3(0, 0, 0)); return hex.state; }, hexHit: (p, time) => hex.hit(p, time),
    update(dt, time, race, fx, cam, me) {
      gt.update(race, time); pk.update(dt, time, fx); rg.update(fx, cam, race, time);
      parts.update && parts.update(dt, time, fx, cam, race);
      battle.update(dt, time, fx, cam, race, me, sfx);
      if (cam) { domeIt.pos.set(cam.pos.x, 0, cam.pos.z); }
    } };
}
