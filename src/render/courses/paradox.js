// GALACTICUS V28 — Paradox (src/sim/tracks-v28.js): the anomaly zone, a land where reality is coming apart. A sprint
// through three worlds, each entered through a gate (a ring with a membrane of light; the world changes as the camera
// passes it: specialkit.js worlds(), with its own sky, light and fog):
//   dusk     the broken plain: the land split into plates that drift apart over a glowing abyss, some lifted into the
//            air, light leaking from their fissures; floating rock and crystal; then up and over onto your back: a
//            whole landscape hangs upside down over the course (paradoxkit.js v28ground: lit by the sun mirrored in
//            the horizon), its forest hanging from it, its waterfalls falling into the sky. Flown upside down, it is
//            the ground and the world below is the sky;
//   void     the space between: flights of stairs floating at every angle, ring portals the course flies through,
//            the twist (a tube of rings round the corridor's full roll), the impossible tower round the drop shaft,
//            a giant ring and a moon breaking apart in the distance;
//   mirror   a lake of glass that reflects a world which does not quite agree with the one above it (a monolith whose
//            reflection is an arch, a spire that exists only in the reflection, a sphere with no reflection), land
//            hanging from the sky that stands upright in the lake;
//   dusk     home over the broken plain to the finish.
// Everything solid stands outside the corridor (checked against it while it is built: v9kit.js Clearance) except the
// shards and cubes, which are the course's obstacles and collide as drawn.
import { Vec3, Quat, makeRng, mat4 } from '../../math.js';
import { Geo, QX, QY, QZ, DET } from '../geo.js';
import { fq, P, gates, pickups, hazards, routeGuides, planetItems, v3 } from './common.js';
import { Frustum } from '../lod.js';
import { ensurePrograms, Clearance, fbm2 } from './v9kit.js';
import { ensureV10Programs } from './v10kit.js';
import { ensureSkyPrograms, islandMesh, Raw } from './skykit.js';
import { conifer } from './edenkit.js';
import { NearFirst } from './canopy.js';
import { rockGeo } from './belt.js';
import { ensureCruiserPrograms } from './cruiserkit.js';
import { ensureSpecialPrograms, worlds, locateCam } from './specialkit.js';
import { ensureParadoxPrograms } from './paradoxkit.js';
import { sprintVisible } from '../../sim/special.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const MARBLE = [0.84, 0.83, 0.8, 0], OBSID = [0.07, 0.065, 0.08, 0], GOLDM = [0.95, 0.72, 0.36, 0], VIO = [1.1, 0.45, 1.7, 1], CYAN = [0.45, 0.9, 1.6, 1], EMBER = [1.6, 0.6, 0.18, 1];
const WIND = { uWindL: [0.45, 0, 0, 0], uDapple: [0, 300, 0.01, 0] };
// a quaternion turning +z to the direction d; a random rotation
const qZ = d => { const l = d.len(), z = d.z / l, ax = new Vec3().crossVectors(v3(0, 0, 1), d), al = ax.len(); return al < 1e-6 ? (z > 0 ? new Quat() : QX(180)) : new Quat().setAxisAngle(ax.x / al, ax.y / al, ax.z / al, Math.acos(clamp(z, -1, 1))); };
const qRand = R => { const a = v3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); return new Quat().setAxisAngle(a.x, a.y, a.z, R() * 6.283); };

// the three worlds (every preset sets the same keys, so a switch leaves nothing of the last one behind)
const DUSK = { sky: 'atmo', zen: [0.03, 0.028, 0.11], hor: [0.95, 0.48, 0.34], sunDir: v3(-0.78, 0.2, 0.26).normalize(), sunCol: [3.4, 2.4, 1.7], fogCol: [0.4, 0.25, 0.3], fog: 0.00015, fogH: [-80, 650],
  nebA: [0.6, 0.2, 0.62], nebB: [0.22, 0.1, 0.5], nebC: [1, 0.72, 0.9], base: [0.01, 0.005, 0.02], neb: 1, seed: 28.1, expo: 0.9, sat: 1.08, lift: [0.006, 0.003, 0.01], gain: [1.02, 0.98, 1], envInt: 0.9 };
const VOID = { sky: 'space', zen: [0, 0, 0], hor: [0, 0, 0], sunDir: v3(0.35, 0.6, -0.45).normalize(), sunCol: [2.7, 2.45, 3.3], fogCol: [0.02, 0.008, 0.04], fog: 0.00003, fogH: [0, 0],
  nebA: [0.55, 0.14, 0.85], nebB: [0.08, 0.26, 0.62], nebC: [0.95, 0.6, 1], base: [0.006, 0.003, 0.014], neb: 1.15, seed: 77.7, expo: 0.86, sat: 1.1, lift: [0.004, 0.002, 0.008], gain: [1, 0.97, 1.04], envInt: 0.55 };
const MIRROR = { sky: 'atmo', zen: [0.14, 0.24, 0.4], hor: [0.84, 0.88, 0.93], sunDir: v3(0.3, 0.4, 0.87).normalize(), sunCol: [3.2, 3.12, 3.0], fogCol: [0.68, 0.74, 0.83], fog: 0.00011, fogH: [-100, 620],
  nebA: [0.5, 0.6, 0.8], nebB: [0.3, 0.4, 0.6], nebC: [0.9, 0.95, 1], base: [0.02, 0.03, 0.05], neb: 0.3, seed: 51.3, expo: 0.8, sat: 0.97, lift: [0.01, 0.012, 0.016], gain: [1, 1, 1.02], envInt: 1.1 };

export function buildParadox(gfx, t) {
  ensurePrograms(gfx); ensureV10Programs(gfx); ensureSkyPrograms(gfx); ensureCruiserPrograms(gfx); ensureSpecialPrograms(gfx); ensureParadoxPrograms(gfx);
  const rng = makeRng(t.def.seed * 43 + 5), R = () => rng(), items = [], N = t.N, S = t.sprint, vis = i => sprintVisible(t, i), clear = new Clearance(t);
  const at = tag => t.tags.get(tag) || [], first = tag => at(tag)[0], last = tag => at(tag)[at(tag).length - 1];
  const okS = (p, r, m = 4) => clear.sphere(p, r, m), F = S.F;
  const visIds = []; for (let i = 0; i < N; i++) if (vis(i)) visIds.push(i);
  const worldAt = i => S.zoneNames[S.zones[t.wrapIdx(i)]];
  const env = { ...DUSK, sunDir: DUSK.sunDir.clone(), shafts: 0.35, flare: 0.8, reverb: 'open', dirt: 0.15, streak: 0.35 };
  const W = worlds(env, { dusk: DUSK, void: VOID, mirror: MIRROR });
  const sets = { dusk: [], void: [], mirror: [] }; // instanced sets: drawn only in their world
  const glowItem = (g, tag, o = {}) => ({ mesh: gfx.mesh(g.build()), prog: 'pbr', visible: true, cast: false, tag, ...o });
  const solidItem = (g, tag, o = {}) => ({ mesh: gfx.mesh(g.build()), prog: 'pbr', visible: true, cast: true, tag, ...o });
  const put = (world, ...its) => { items.push(...its); if (world) W.add(world, ...its); return its; };
  // the horizontal distance from a point to the drawn course (subsampled)
  const sub = visIds.filter((_, k) => k % 5 === 0), dCourse = (x, z, ids = sub) => { let d = 1e9; for (const i of ids) { const p = t.pos[i]; d = Math.min(d, (p.x - x) ** 2 + (p.z - z) ** 2); } return Math.sqrt(d); };

  // ---------------------------------------------------------------- the ground's ceiling under the corridor
  // for every point of the plan, the highest the ground may rise there: 4 m under the corridor's lowest corner, and
  // up at 45 degrees from 6 m beside it
  const CG = 10, ceil = new Map();
  for (let i = 0; i < N; i++) { if (!vis(i) && t.pos[i].y < -400) continue; const w = t.w[i], h = t.h[i], c = t.pos[i], corners = [[w, h], [-w, h], [w, -h], [-w, -h]].map(([x, y]) => P(t, i, x, y));
    const minY = Math.min(...corners.map(p => p.y)), b = t.bin[i], bl = Math.hypot(b.x, b.z) || 1, bx = b.x / bl, bz = b.z / bl, we = Math.max(...corners.map(p => Math.abs((p.x - c.x) * bx + (p.z - c.z) * bz)));
    for (let x = -(we + 130); x <= we + 130; x += 5) { const px = c.x + bx * x, pz = c.z + bz * x, y = minY - 4 + Math.max(0, Math.abs(x) - we - 6), k = Math.floor(px / CG) + ',' + Math.floor(pz / CG), o = ceil.get(k); if (o === undefined || y < o) ceil.set(k, y); } }
  const ceilAt = (x, z) => { let m = 1e9; const gx = Math.floor(x / CG), gz = Math.floor(z / CG); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const v = ceil.get((gx + a) + ',' + (gz + b)); if (v !== undefined && v < m) m = v; } return m; };

  // ---------------------------------------------------------------- an island hanging upside down
  // built as an ordinary island in a mirrored world (y -> -y) and turned over: its ground faces down, its rock rises
  // to points in the sky. o: { pts (the course samples it covers), excl (samples it must stay clear of), margin,
  // ground: y of its ground over the course, hills, depth, world, trees, falls, grass, rock, seed }
  const inverted = [];
  function hangingIsland(o) {
    const NA = o.na ?? 160, pts = o.pts.map(i => t.pos[i]);
    let cx = 0, cz = 0; for (const p of pts) { cx += p.x; cz += p.z; } cx /= pts.length; cz /= pts.length; if (o.cx != null) { cx = o.cx; cz = o.cz; }
    const Rb = new Float32Array(NA).fill(o.rMin ?? 120), bin = a => ((Math.round(a / (Math.PI * 2) * NA) % NA) + NA) % NA;
    for (const p of pts) { const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx), spr = Math.atan2(o.margin, Math.max(1, d)), n = Math.ceil(spr / (Math.PI * 2) * NA);
      for (let k = -n; k <= n; k++) { const j = (bin(a) + k + NA) % NA; Rb[j] = Math.max(Rb[j], d + o.margin * Math.cos(k / Math.max(1, n) * spr)); } }
    let Rs = Rb.slice(); for (let pass = 0; pass < 3; pass++) { const q = Rs.slice(); for (let j = 0; j < NA; j++) Rs[j] = (q[(j + NA - 2) % NA] + q[(j + NA - 1) % NA] + q[j] * 2 + q[(j + 1) % NA] + q[(j + 2) % NA]) / 6; }
    for (const i of o.excl || []) { const p = t.pos[i], dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx), n = Math.ceil(Math.atan2(55, Math.max(1, d)) / (Math.PI * 2) * NA);
      for (let k = -n; k <= n; k++) { const j = (bin(a) + k + NA) % NA; Rs[j] = Math.min(Rs[j], d - 50); } }
    for (let j = 0; j < NA; j++) { const a = j / NA * Math.PI * 2; Rs[j] = Math.max(40, Rs[j] * (0.93 + 0.07 * fbm2(Math.cos(a) * 2 + o.seed, Math.sin(a) * 2, o.seed, 3))); }
    const near = o.pts.filter((_, k) => k % 2 === 0).map(i => t.pos[i]), dP = (x, z) => { let d = 1e9; for (const p of near) d = Math.min(d, (p.x - x) ** 2 + (p.z - z) ** 2); return Math.sqrt(d); };
    const wC = Math.max(...o.pts.map(i => t.w[i]));
    const groundW = (x, z) => { const d = dP(x, z), away = smooth(wC + 6, wC + 80, d), hill = o.hills * Math.pow(fbm2(x / 160, z / 160, o.seed + 31, 4), 1.3) + 9 * fbm2(x / 40, z / 40, o.seed + 33, 2);
      return o.ground + 1.5 * fbm2(x / 30, z / 30, o.seed + 35, 2) * (1 - away) - away * hill; };
    const push = (x, yw, z) => { const p = v3(x, yw, z); let n = 0; while (!okS(p, 0, 3) && n < 80) { p.y += 2; n++; } return n ? p.y : null; };
    const im = islandMesh({ cx, cz, na: NA, rings: o.rings ?? 34, layers: o.layers ?? 26, seed: o.seed, R: a => Rs[bin(a)], rim: 12, rimDrop: 5, cliff: 0.12, taper: 0.6,
      depth: a => o.depth * (0.65 + 0.35 * fbm2(a * 1.7 + o.seed, o.seed, o.seed + 2, 3)),
      top: (x, z) => -groundW(x, z),
      fix: (x, y, z) => { const yw = push(x, -y, z); return yw == null ? null : -yw; },
      groundAttr: (x, z, y, toRim) => { const n = fbm2(x / 70, z / 70, o.seed + 21, 3), m = fbm2(x / 260, z / 260, o.seed + 23, 2), g = o.grass;
        return { c: [g[0] * (0.82 + 0.36 * n), g[1] * (0.86 + 0.28 * m), g[2] * (0.8 + 0.4 * n), 1], m: [toRim < 12 ? 0.7 * (1 - toRim / 12) : 0, o.glow ?? 0, smooth(0.62, 0.8, m) * 0.5, 1] }; },
      rockAttr: (x, y, z, v) => { const n = fbm2(x / 90, z / 90 + y / 70, o.seed + 11, 2); return { c: o.rock.map(c => c * (0.86 + 0.28 * n)), m: [0.85, 0.12, 0, Math.min(1, v * 1.3)] }; } });
    // turn it over: y and the normals' y negated, the triangles' winding reversed
    for (const raw of [im.top, im.under]) { for (let k = 1; k < raw.p.length; k += 3) { raw.p[k] = -raw.p[k]; raw.n[k] = -raw.n[k]; } for (let k = 0; k < raw.i.length; k += 3) { const a = raw.i[k + 1]; raw.i[k + 1] = raw.i[k + 2]; raw.i[k + 2] = a; } }
    put(o.world, { mesh: im.top.mesh(gfx), prog: 'v28ground', visible: true, cast: true, bs: im.top.bounds(), tag: 'hanging land' }, { mesh: im.under.mesh(gfx), prog: 'c18rock', visible: true, cast: true, bs: im.under.bounds(), tag: 'hanging rock' });
    const isl = { cx, cz, Rs, NA, groundAt: (x, z) => { const h = im.hAt(x, z); return h == null ? null : -h; }, toRim: im.toRim, dP, wC, raws: [im.top, im.under], bins: bin };
    inverted.push(isl);
    // its forest, hanging: conifers (edenkit.js) turned over, kept clear of the course
    if (o.trees) { const list = [];
      for (let k = 0; k < o.trees * 8 && list.length < o.trees; k++) { const a = R() * Math.PI * 2, j = bin(a), r = Math.sqrt(R()) * Rs[j], x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, gy = isl.groundAt(x, z);
        if (gy == null || isl.toRim(x, z) < 10 || dP(x, z) < wC + 16) continue;
        const H = 12 + R() * 14 + smooth(wC + 20, wC + 200, dP(x, z)) * 10, p = v3(x, gy - H * 0.5, z);
        if (!okS(p, H * 0.6, 3)) continue; list.push({ x, z, gy, H, rot: R() * 6.283, tint: 0.8 + 0.4 * R() }); }
      isl.trees = list; }
    // its rivers pour off its rim into the sky
    if (o.falls) for (let f = 0; f < o.falls; f++) { const j = Math.floor((f + 0.3 + R() * 0.4) / o.falls * NA), a = j / NA * Math.PI * 2, rr = Rs[j] - 3, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, gy = isl.groundAt(cx + Math.cos(a) * (rr - 6), cz + Math.sin(a) * (rr - 6));
      if (gy == null) continue; const out = v3(Math.cos(a), 0, Math.sin(a)), side = v3(-Math.sin(a), 0, Math.cos(a)), wd = 14 + R() * 12, len = 240 + R() * 160, raw = new Raw(), rows = [];
      for (let s = 0; s <= 32; s++) { const u = s / 32, c = v3(x, gy + len * u, z).addScaled(out, 3 + 34 * u * u), row = [];
        for (let q = 0; q <= 2; q++) { const e = q / 2, p = c.clone().addScaled(side, (e - 0.5) * wd * (1 + 0.6 * u)); row.push(raw.vert(p.x, p.y, p.z, [0.6, 0.75, 0.85, e], [(e - 0.5) * wd, len * u, len, 9])); }
        rows.push(row); }
      for (let s = 0; s < 32; s++) for (let q = 0; q < 2; q++) raw.quad(rows[s][q], rows[s + 1][q], rows[s + 1][q + 1], rows[s][q + 1]);
      raw.normals(() => [out.x, 0, out.z]);
      put(o.world, { mesh: raw.mesh(gfx), prog: 'v28fall', blend: 'normal', visible: true, cast: false, bs: raw.bounds(), tag: 'falls' }); }
    return isl;
  }
  // the forests of the hanging islands (and their upright reflections in the lake), one instanced set per world
  const conMesh = [conifer(8, 12, 3), conifer(6, 8, 3), conifer(4, 6, 3), conifer(2, 5, 3)];
  function forest(world, list, mirrorY = null) {
    const n = Math.max(1, list.length * (mirrorY == null ? 1 : 2)), set = new NearFirst(gfx, [{ mesh: gfx.mesh(conMesh[0], n), px: 160 }, { mesh: gfx.mesh(conMesh[1], n), px: 60 }, { mesh: gfx.mesh(conMesh[2], n), px: 22 }, { mesh: gfx.mesh(conMesh[3], n), px: 0 }], n, { prog: 'v10leaf', cast: true, cullPx: 1.2 });
    for (let l = 2; l < set.items.length; l++) set.items[l].cast = false;
    const m = mat4.create(), q = new Quat();
    for (const tr of list) { const cr = tr.H * 0.33, col = [0.12 * tr.tint, 0.23 * tr.tint, 0.1 * tr.tint]; q.setAxisAngle(0, 1, 0, tr.rot);
      mat4.compose(m, v3(tr.x, tr.gy + 0.6, tr.z), q, cr, -tr.H, cr); set.add(m, tr.x, tr.gy - tr.H / 2, tr.z, tr.H * 0.55, col[0], col[1], col[2]);
      if (mirrorY != null) { const yb = 2 * mirrorY - tr.gy; mat4.compose(m, v3(tr.x, yb - 0.6, tr.z), q, cr, tr.H, cr); set.add(m, tr.x, yb + tr.H / 2, tr.z, tr.H * 0.55, col[0] * 0.8, col[1] * 0.8, col[2] * 0.85); } }
    for (const it of set.items) { it.uniforms = WIND; it.tag = 'trees'; }
    items.push(...set.items); sets[world].push(set); return set;
  }

  // ---------------------------------------------------------------- dusk: the broken plain
  // a field of plates (a jittered lattice, each plate its cell clipped by the bisectors to its neighbours and drawn
  // back from them by its gap): tilted, a few lifted into the air or sunk, more and more of them drifting apart and
  // missing toward the field's edge; each plate an island (skykit.js islandMesh) with its rock below
  const plateTiles = new Map();
  function plateField(x0, x1, z0, z1, seed, avoid) {
    const L = 100, nx = Math.ceil((x1 - x0) / L), nz = Math.ceil((z1 - z0) / L), C = [], pr = makeRng(seed);
    for (let a = 0; a < nx; a++) { C.push([]); for (let b = 0; b < nz; b++) C[a].push([x0 + (a + 0.5 + (pr() - 0.5) * 0.7) * L, z0 + (b + 0.5 + (pr() - 0.5) * 0.7) * L]); }
    const base = (x, z) => -27 + (fbm2(x / 420, z / 420, seed + 5, 3) - 0.5) * 9;
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const [cx, cz] = C[a][b], dC = dCourse(cx, cz), far = smooth(320, 900, dC);
      if (pr() < far * 0.93 || dC > 1050) continue;
      if (avoid && avoid(cx, cz)) continue;
      const gap = 2.2 + 7 * far + pr() * 2.5;
      // the cell: a square clipped by the half-planes toward each neighbour
      let poly = [[cx - 1.6 * L, cz - 1.6 * L], [cx + 1.6 * L, cz - 1.6 * L], [cx + 1.6 * L, cz + 1.6 * L], [cx - 1.6 * L, cz + 1.6 * L]];
      for (let da = -2; da <= 2; da++) for (let db = -2; db <= 2; db++) { if (!da && !db) continue; const A = C[a + da] && C[a + da][b + db]; if (!A) continue;
        const dx = A[0] - cx, dz = A[1] - cz, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, mx = (cx + A[0]) / 2 - ux * gap / 2, mz = (cz + A[1]) / 2 - uz * gap / 2, side = p => (p[0] - mx) * ux + (p[1] - mz) * uz, out = [];
        for (let k = 0; k < poly.length; k++) { const p = poly[k], q = poly[(k + 1) % poly.length], sp = side(p), sq = side(q); if (sp <= 0) out.push(p); if ((sp <= 0) !== (sq <= 0)) { const f = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]); } }
        poly = out; if (poly.length < 3) break; }
      if (poly.length < 3) continue;
      let px = 0, pz = 0; for (const p of poly) { px += p[0]; pz += p[1]; } px /= poly.length; pz /= poly.length;
      const ray = ang => { const dx = Math.cos(ang), dz = Math.sin(ang); let best = 1e9; for (let k = 0; k < poly.length; k++) { const p = poly[k], q = poly[(k + 1) % poly.length], ex = q[0] - p[0], ez = q[1] - p[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
        const s = ((p[0] - px) * ez - (p[1] - pz) * ex) / den, u = ((p[0] - px) * dz - (p[1] - pz) * dx) / den; if (s > 0 && u >= 0 && u <= 1) best = Math.min(best, s); } return best < 1e8 ? best : 10; };
      const sx = (pr() - 0.5) * (0.03 + 0.2 * far), sz = (pr() - 0.5) * (0.03 + 0.2 * far), b0 = base(px, pz);
      let lift = pr() < 0.05 + 0.45 * far ? 10 + pr() * (25 + 90 * far) : pr() < 0.12 ? -(5 + pr() * 14) : 0;
      for (const isl of inverted) if (Math.hypot(px - isl.cx, pz - isl.cz) < Math.max(...isl.Rs) + 60) lift = Math.min(lift, 35);
      const raw0 = (x, z) => b0 + lift + sx * (x - px) + sz * (z - pz) + (fbm2(x / 45, z / 45, seed + 9, 3) - 0.5) * 3.2;
      if (lift > 0) for (const p of poly) if (ceilAt(p[0], p[1]) < raw0(p[0], p[1]) + 3) { lift = 0; break; }
      // where the course rises from below through the plain, the plates over it are missing (it climbs through the gap)
      { let deep = false; for (let k = 0; k <= poly.length && !deep; k++) { const q = k < poly.length ? poly[k] : [px, pz], r0 = raw0(q[0], q[1]); if (ceilAt(q[0], q[1]) < r0 - 9) deep = true; } if (deep) continue; }
      const top = (x, z) => Math.min(raw0(x, z), ceilAt(x, z)), thick = lift > 0 ? 28 + lift * 0.5 + pr() * 20 : 14 + pr() * 10;
      const im = islandMesh({ cx: px, cz: pz, na: far < 0.3 ? 28 : 18, rings: far < 0.3 ? 5 : 3, layers: 3, seed: seed + a * 131 + b, R: ray, rim: 7, rimDrop: 2.5, cliff: lift > 0 ? 0.18 : 0.32, taper: 0.7,
        depth: ang => thick * (0.75 + 0.5 * fbm2(ang * 1.3 + a, b, seed + 2, 2)), top,
        groundAttr: (x, z, y, toRim) => { const n = fbm2(x / 70, z / 70, seed + 21, 3), m = fbm2(x / 300, z / 300, seed + 23, 2);
          return { c: [(0.22 + 0.12 * m) * (0.85 + 0.3 * n), (0.25 + 0.05 * m) * (0.88 + 0.24 * n), (0.12 + 0.03 * n), 1], m: [toRim < 5 ? 0.85 * (1 - toRim / 5) : 0, 0.07 + (0.55 + 0.4 * far) * (1 - smooth(0, 16, toRim)), smooth(0.5, 0.75, m) * 0.55 + far * 0.25, 0] }; },
        rockAttr: (x, y, z, v) => { const n = fbm2(x / 60, z / 60 + y / 50, seed + 11, 2); return { c: [0.27 * (0.85 + 0.3 * n), 0.225 * (0.85 + 0.3 * n), 0.25 * (0.85 + 0.3 * n), 1], m: [0.9, 0.3 * (1 - v), 0, Math.min(1, v * 1.3)] }; } });
      const key = Math.floor(px / 700) + ',' + Math.floor(pz / 700); let tile = plateTiles.get(key); if (!tile) plateTiles.set(key, tile = { top: new Raw(), under: new Raw() });
      tile.top.append(im.top); tile.under.append(im.under); }
  }

  // ---------------------------------------------------------------- dusk: the land over the course, upside down
  const inv = at('inverted'), flip = at('flip'), unflip = at('unflip');
  const bigIsland = hangingIsland({ pts: inv.slice(14, -14), excl: [...flip.slice(0, -10), ...unflip.slice(10), ...at('gateA'), ...at('rise')], margin: 110, ground: t.pos[inv[0]].y + t.h[inv[0]] + 4,
    hills: 50, depth: 190, world: 'dusk', trees: 650, falls: 4, grass: [0.2, 0.36, 0.13], rock: [0.42, 0.39, 0.37], seed: 281 });
  forest('dusk', bigIsland.trees);

  // the plain itself: round the start and the land's underside, and round the way home
  plateField(-1400, 700, -1950, 3800, 2811, null);
  plateField(-800, 1300, 6400, 8050, 2833, null);
  for (const tile of plateTiles.values()) { if (tile.top.empty) continue;
    put('dusk', { mesh: tile.top.mesh(gfx), prog: 'v28ground', visible: true, cast: true, bs: tile.top.bounds(), tag: 'plain' }, { mesh: tile.under.mesh(gfx), prog: 'c18rock', visible: true, cast: false, bs: tile.under.bounds(), tag: 'plain rock' }); }
  // the abyss far under the plates
  for (const [x0, x1, z0, z1] of [[-1500, 800, -2100, 3950], [-900, 1400, 6250, 8200]]) { const raw = new Raw(), nx = 24, nz = Math.round(24 * (z1 - z0) / (x1 - x0)), rows = [];
    for (let a = 0; a <= nx; a++) { const row = []; for (let b = 0; b <= nz; b++) { const x = x0 + (x1 - x0) * a / nx, z = z0 + (z1 - z0) * b / nz, e = Math.min(a, nx - a, b, nz - b) / 4;
      row.push(raw.vert(x, -150 - 30 * fbm2(x / 500, z / 500, 7, 2), z, [1, 1, 1, 1], [smooth(0, 1, e) * smooth(0, 1, 1 - dCourse(x, z) / 1400), 0, 0, 0])); } rows.push(row); }
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) raw.quad(rows[a][b], rows[a][b + 1], rows[a + 1][b + 1], rows[a + 1][b]);
    raw.normals(() => [0, 1, 0]); put('dusk', { mesh: raw.mesh(gfx), prog: 'v28abyss', blend: 'add', visible: true, cast: false, bs: raw.bounds(), tag: 'abyss' }); }

  // floating rock and crystal over the plain (clear of the course and the hanging land)
  const ROCKV = [{ fam: 'frac', c: [0.3, 0.26, 0.28], craters: 1, cuts: 5, flat: true, fresh: 1.2 }, { fam: 'ancient', c: [0.34, 0.3, 0.3], craters: 4, cuts: 2 }, { fam: 'layer', c: [0.36, 0.3, 0.28], craters: 2, cuts: 4, flat: true, fresh: 1.15, amp: 0.18, rough: 0.9 }];
  const debrisMesh = ROCKV.map((v, s) => [3, 2, 1].map(d => gfx.mesh(rockGeo(v, d, s * 29.1 + 7, 0.75, 1.25, [1, 0.8 + s * 0.1, 1.2]).build(), 260)));
  // a cluster of crystals (hexagonal prisms with points) round the origin, inside the unit sphere
  const crystalGeo = (seed, n = 7) => { const g = new Geo().mat(0, 0.18, 2.4, 0), r = makeRng(seed); for (let k = 0; k < n; k++) { const ax = v3(r() - 0.5, (r() - 0.35) * 1.4, r() - 0.5).normalize(), L = 0.6 + r() * 0.4, rr = 0.08 + r() * 0.08, qa = qZ(ax), col = k % 3 ? VIO : CYAN;
      g.at(ax.x * L * 0.4, ax.y * L * 0.4, ax.z * L * 0.4, qa).cyl(rr, rr, L * 0.8, 6, col, false); g.at(ax.x * L * 0.85, ax.y * L * 0.85, ax.z * L * 0.85, qa).cyl(rr, 0.01, L * 0.25, 6, col, false); } return g; };
  const crystalMesh = gfx.mesh(crystalGeo(5).build(), 120);
  { const rocks = [[], [], []], crys = [], m = mat4.create(), q = new Quat();
    const inIsland = (p, r) => inverted.some(isl => Math.hypot(p.x - isl.cx, p.z - isl.cz) < Math.max(...isl.Rs) + r + 30 && p.y > 60);
    for (let k = 0; k < 3000 && rocks[0].length + rocks[1].length + rocks[2].length < 220; k++) {
      const i = visIds[Math.floor(R() * visIds.length)]; if (worldAt(i) !== 'dusk') continue;
      const a = R() * Math.PI * 2, d = t.w[i] + 30 + Math.pow(R(), 1.6) * 700, s = 2 + Math.pow(R(), 2.6) * 26, c = t.pos[i];
      const p = v3(c.x + Math.cos(a) * d, -10 + Math.pow(R(), 1.4) * 230, c.z + Math.sin(a) * d);
      if (!okS(p, s * 1.3, 10) || inIsland(p, s)) continue;
      q.copy(qRand(R)); mat4.compose(m, p, q, s, s, s); rocks[k % 3].push([Float32Array.from(m), p, s]);
      if (R() < 0.35) { const cp = p.clone().addScaled(v3(R() - 0.5, 0.6, R() - 0.5).normalize(), s * 0.9), cs = s * (0.5 + R() * 0.5); mat4.compose(m, cp, q, cs, cs, cs); if (okS(cp, cs, 8)) crys.push([Float32Array.from(m), cp, cs]); } }
    rocks.forEach((list, v) => { const set = new NearFirst(gfx, [{ mesh: debrisMesh[v][0], px: 140 }, { mesh: debrisMesh[v][1], px: 26 }, { mesh: debrisMesh[v][2], px: 0 }], Math.max(1, list.length), { prog: 'pbrRock', cast: true, cullPx: 1 });
      for (const [mm, p, s] of list) { const tn = 0.8 + R() * 0.35; set.add(mm, p.x, p.y, p.z, s * 1.4, tn, tn * 0.95, tn); } for (const it of set.items) it.tag = 'debris'; items.push(...set.items); sets.dusk.push(set); });
    const cs = new NearFirst(gfx, [{ mesh: crystalMesh, px: 0 }], Math.max(1, crys.length), { prog: 'pbr', cast: false, cullPx: 1 }); for (const [mm, p, s] of crys) cs.add(mm, p.x, p.y, p.z, s * 1.2, 1, 1, 1); for (const it of cs.items) it.tag = 'crystals'; items.push(...cs.items); sets.dusk.push(cs); }

  // ---------------------------------------------------------------- the gates between the worlds
  // a ring of stone blocks inlaid with light, emitters, an outer ring and rune stones turning round it, a membrane of
  // light across it (the world changes as the camera passes through it)
  const spinners = [], gateList = [];
  const ringOf = (c, q, R0, o) => { const g = new Geo(), lit = new Geo().mat(0, 0.35, 3, 0), nb = o.blocks ?? 20;
    g.mat(0.1, o.rough ?? 0.42, 1, 0);
    for (let k = 0; k < nb; k++) { const a = (k + 0.5) / nb * Math.PI * 2, qa = q.clone().multiply(QZ(a * 57.2958)), p = v3(Math.cos(a) * R0, Math.sin(a) * R0, 0).applyQuat(q).add(c), len = 2 * Math.PI * R0 / nb - 0.7;
      g.at(p.x, p.y, p.z, qa).bbox(o.radial ?? 5, len, o.depth ?? 6, 0.5, o.stone); const pi = v3(Math.cos(a) * (R0 - (o.radial ?? 5) / 2 - 0.05), Math.sin(a) * (R0 - (o.radial ?? 5) / 2 - 0.05), 0).applyQuat(q).add(c); lit.at(pi.x, pi.y, pi.z, qa).box(0.12, len * 0.8, 0.6, o.glow);
      if (o.emitters && k % Math.round(nb / 6) === 0) { const pe = v3(Math.cos(a) * (R0 - (o.radial ?? 5) / 2 - 1.4), Math.sin(a) * (R0 - (o.radial ?? 5) / 2 - 1.4), 0).applyQuat(q).add(c); g.at(pe.x, pe.y, pe.z, qa.clone().multiply(QY(-90))).cyl(0.9, 0.3, 2.4, 8, GOLDM); lit.at(pe.x, pe.y, pe.z, qa.clone().multiply(QY(-90))).cyl(0.35, 0.05, 2.8, 6, o.glow); } }
    return { g, lit }; };
  const membrane = (c, q, Rm, tint, I = 0.6) => { const g = new Geo(); g.M = [Rm, 0, 0, 0]; const ctr = g.raw(v3(0, 0, 0), v3(0, 0, 1), [1, 1, 1, 1]), ring = []; for (let k = 0; k <= 72; k++) { const a = k / 72 * Math.PI * 2; ring.push(g.raw(v3(Math.cos(a) * Rm, Math.sin(a) * Rm, 0), v3(0, 0, 1), [1, 1, 1, 1])); }
    for (let k = 0; k < 72; k++) g.tri(ctr, ring[k], ring[k + 1]); return { mesh: gfx.mesh(g.build()), prog: 'v28membrane', blend: 'add', visible: true, cast: false, pos: c.clone(), quat: q.clone(), uniforms: { uTint: tint, uI: I }, layer: 1, tag: 'membrane' }; };
  for (const [tag, tint, glow] of [['gateA', [0.75, 0.35, 1.3], VIO], ['gateB', [0.55, 0.85, 1.3], CYAN], ['gateC', [1.3, 0.62, 0.3], EMBER]]) {
    const i = first(tag), c = P(t, i, 0, 0), q = fq(t, i), R0 = Math.hypot(t.w[i], t.h[i]) + 6.5, { g, lit } = ringOf(c, q, R0, { stone: tag === 'gateB' ? MARBLE : OBSID, glow, emitters: true });
    put(null, solidItem(g, 'gate'), glowItem(lit, 'gate'), membrane(c, q, R0 - 2.5, tint));
    // the outer ring and its rune stones, turning
    const sg = new Geo().mat(0.6, 0.3, 1, 0), sl = new Geo().mat(0, 0.3, 3.5, 0); sg.torus(R0 + 8, 0.7, 96, 8, GOLDM); sl.torus(R0 + 8, 0.25, 96, 6, glow);
    for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, r = R0 + 14 + (k % 3) * 3; sg.M = [0.1, 0.5, 1, 0]; sg.at(Math.cos(a) * r, Math.sin(a) * r, (k % 2 ? 3 : -3)).box(3.5, 5.5, 1.4, tag === 'gateB' ? MARBLE : OBSID); sl.at(Math.cos(a) * r, Math.sin(a) * r, (k % 2 ? 3.75 : -2.25)).box(1.6, 2.8, 0.1, glow); }
    const spin = [solidItem(sg, 'gate', { pos: c.clone(), quat: q.clone() }), glowItem(sl, 'gate', { pos: c.clone(), quat: q.clone() })]; put(null, ...spin); spinners.push({ its: spin, q0: q.clone(), w: tag === 'gateB' ? -6 : 8 });
    gateList.push({ i, c, tint }); }

  // ---------------------------------------------------------------- void: stairs floating at every angle, ring portals
  const voidIds = visIds.filter(i => worldAt(i) === 'void'), vc = voidIds.reduce((s, i) => s.add(t.pos[i]), v3(0, 0, 0)).scale(1 / voidIds.length);
  const flight = (g, lit, n, wd, rise, run) => { for (let s = 0; s < n; s++) { g.at(0, s * rise + rise / 2, s * run).box(wd, rise, run + 0.04, MARBLE); lit.at(0, s * rise + rise + 0.02, s * run + run / 2 - 0.15).box(wd - 0.4, 0.12, 0.3, VIO); }
    const L = Math.hypot(n * rise, n * run), ang = Math.atan2(n * rise, n * run) * 57.2958; g.at(0, n * rise / 2 - 1.4, n * run / 2 - run / 2, QX(-ang)).box(wd * 0.86, 1.6, L, [0.62, 0.6, 0.58, 0]);
    g.at(0, -1, -run * 1.6).box(wd * 1.15, 2, wd * 0.9, MARBLE); g.at(0, n * rise - 1, n * run + wd * 0.4).box(wd * 1.15, 2, wd * 0.9, MARBLE);
    for (const sx of [-1, 1]) lit.at(sx * wd * 0.58, n * rise / 2, n * run / 2, QX(-ang)).box(0.25, 0.25, L, VIO); };
  { let made = 0;
    for (let k = 0; k < 400 && made < 26; k++) { const i = voidIds[Math.floor(R() * voidIds.length)], a = R() * Math.PI * 2, d = t.w[i] + 70 + Math.pow(R(), 1.3) * 520, c = P(t, i, Math.cos(a) * d, Math.sin(a) * d * 0.8);
      const n = 10 + Math.floor(R() * 16), wd = 14 + R() * 8, rise = 3, run = 5.5, br = Math.hypot(n * rise, n * run) / 2 + wd, q = qRand(R);
      if (!okS(c, br, 16)) continue; const g = new Geo().mat(0, 0.4, 1, 0), lit = new Geo().mat(0, 0.4, 3, 0); flight(g, lit, n, wd, rise, run);
      const off = v3(0, -n * rise / 2, -n * run / 2).applyQuat(q), pos = c.clone().add(off);
      put('void', solidItem(g, 'stairs', { pos, quat: q.clone() }), glowItem(lit, 'stairs', { pos: pos.clone(), quat: q.clone() })); made++; } }
  // portals the course flies through, tilted; and moon gates floating free, each with its own membrane
  for (const [tag, f, tilt] of [['stairs', 0.18, 18], ['stairs', 0.5, -24], ['stairs', 0.82, 14], ['tower', 0.4, 0]]) { const ids = at(tag), i = ids[Math.floor(f * (ids.length - 1))], c = P(t, i, 0, 0), q = fq(t, i).multiply(QX(tilt)).multiply(QZ(R() * 360));
    const R0 = Math.hypot(t.w[i], t.h[i]) / Math.cos(Math.abs(tilt) / 57.2958) + 7, { g, lit } = ringOf(c, q, R0, { stone: OBSID, glow: VIO, blocks: 16, radial: 4, depth: 4 });
    let ok = true; for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; if (!okS(v3(Math.cos(a) * R0, Math.sin(a) * R0, 0).applyQuat(q).add(c), 3, 1)) { ok = false; break; } }
    if (ok) put('void', solidItem(g, 'portal'), glowItem(lit, 'portal')); }
  { let made = 0; for (let k = 0; k < 200 && made < 12; k++) { const i = voidIds[Math.floor(R() * voidIds.length)], a = R() * Math.PI * 2, d = t.w[i] + 90 + R() * 600, c = P(t, i, Math.cos(a) * d, Math.sin(a) * d * 0.7), R0 = 12 + R() * 16;
    if (!okS(c, R0 + 5, 14)) continue; const q = qRand(R), { g, lit } = ringOf(c, q, R0, { stone: k % 2 ? MARBLE : OBSID, glow: k % 3 ? VIO : CYAN, blocks: 14, radial: 3, depth: 3 });
    put('void', solidItem(g, 'moon gate'), glowItem(lit, 'moon gate'), membrane(c, q, R0 - 1.6, k % 3 ? [0.7, 0.3, 1.2] : [0.4, 0.8, 1.2], 0.45)); made++; } }

  // the twist: a tube of frames round the corridor through its whole roll, helices of light along its corners
  { const tw = at('twist'), g = new Geo().mat(0.2, 0.35, 1, 0), lit = new Geo().mat(0, 0.3, 3.2, 0), hel = [[], [], [], []];
    for (let k = -6; k < tw.length + 6; k += 1) { const i = t.wrapIdx(tw[0] + k), wq = t.w[i] + 3, hq = t.h[i] + 3, q = fq(t, i);
      [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], c) => hel[c].push(P(t, i, sx * wq, sy * hq)));
      if (k % 5) continue;
      for (const [x, y, sx, sy] of [[0, hq, 2 * wq, 1], [0, -hq, 2 * wq, 1], [wq, 0, 1, 2 * hq], [-wq, 0, 1, 2 * hq]]) { const p = P(t, i, x, y); g.at(p.x, p.y, p.z, q).box(sx + (sx > 1 ? 2 : 0), sy + (sy > 1 ? 2 : 0), 1.6, OBSID); const pi = P(t, i, x * 0.985, y * 0.985); lit.at(pi.x, pi.y, pi.z, q).box(sx > 1 ? sx - 1 : 0.15, sy > 1 ? sy - 1 : 0.15, 0.5, k % 10 ? VIO : CYAN); } }
    for (const pts of hel) lit.tube(pts, 0.45, 6, VIO);
    put('void', solidItem(g, 'twist'), glowItem(lit, 'twist')); }

  // the impossible tower round the drop shaft: corner columns, a frame of light every 25 m, flights of stairs climbing
  // round it, spires; every member that would cross the corridor (where it bends in at the top and out at the bottom)
  // is left out
  { const dr = at('drop'); let m = dr[0]; for (const i of dr) if (Math.abs(t.tan[i].y) > Math.abs(t.tan[m].y)) m = i;
    const c = t.pos[m], b = v3(t.bin[m].x, 0, t.bin[m].z).normalize(), n = v3(t.nrm[m].x, 0, t.nrm[m].z).normalize(), wb = t.w[m] + 11, hn = t.h[m] + 11, y0 = -150, y1 = 300;
    const g = new Geo().mat(0.05, 0.38, 1, 0), lit = new Geo().mat(0, 0.3, 3.2, 0), corner = (sx, sy, y) => v3(c.x + b.x * sx * wb + n.x * sy * hn, y, c.z + b.z * sx * wb + n.z * sy * hn);
    const segOk = (p, q, r) => { const L = p.dist(q); for (let s = 0; s <= Math.ceil(L / 4); s++) { const u = s / Math.ceil(L / 4); if (!okS(v3(p.x + (q.x - p.x) * u, p.y + (q.y - p.y) * u, p.z + (q.z - p.z) * u), r, 1.5)) return false; } return true; };
    const beam = (p, q, th, col, gg = g) => { const d = v3(q.x - p.x, q.y - p.y, q.z - p.z), L = d.len(); gg.at((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, qZ(d)).box(th, th, L, col); };
    const C4 = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    // its walls: marble panels between the columns on alternate faces and floors (a tower with its windows open
    // onto the shaft), each left out where it would meet the corridor
    for (let y = y0; y < y1; y += 25) for (let k = 0; k < 4; k++) { if ((k + Math.round((y - y0) / 25)) % 2) continue; const [ax, ay] = C4[k], [bx, by] = C4[(k + 1) % 4], p = corner(ax, ay, y + 12.5), q = corner(bx, by, y + 12.5), mid = p.clone().add(q).scale(0.5), d = v3(q.x - p.x, 0, q.z - p.z), L = d.len();
      let ok = true; for (let u = 0; u <= 1 && ok; u += 0.125) for (const dy of [-9, 0, 9]) if (!okS(v3(p.x + (q.x - p.x) * u, p.y + dy, p.z + (q.z - p.z) * u), 2.5, 1.5)) { ok = false; break; }
      if (!ok) continue; const qq = qZ(d); g.at(mid.x, mid.y, mid.z, qq).box(2, 19, L - 6, [0.78, 0.77, 0.74, 0]);
      for (const dy of [-6, 0, 6]) lit.at(mid.x, mid.y + dy, mid.z, qq).box(2.1, 0.25, L - 10, (y / 25) % 2 ? VIO : CYAN); }
    for (let y = y0; y < y1; y += 25) for (const [sx, sy] of C4) { const p = corner(sx, sy, y), q = corner(sx, sy, y + 25); if (segOk(p, q, 4.5)) { beam(p, q, 7, MARBLE); beam(corner(sx, sy, y + 2).addScaled(b, sx * 2.6), corner(sx, sy, y + 23).addScaled(b, sx * 2.6), 0.3, VIO, lit); } }
    for (let y = y0; y <= y1; y += 25) for (let k = 0; k < 4; k++) { const [ax, ay] = C4[k], [bx, by] = C4[(k + 1) % 4], p = corner(ax, ay, y), q = corner(bx, by, y);
      if (segOk(p, q, 2.5)) { beam(p, q, 2.6, OBSID); beam(p.clone().add(v3(0, 1.45, 0)), q.clone().add(v3(0, 1.45, 0)), 0.35, (y / 25) % 2 ? VIO : CYAN, lit); } }
    for (const [sx, sy] of C4) { const p = corner(sx, sy, y1); g.at(p.x, p.y + 22, p.z, QX(-90)).cyl(3.2, 0.2, 44, 8, MARBLE); lit.at(p.x, p.y + 46, p.z).sphere(1.2, 10, 6, CYAN); }
    // flights of stairs climbing round it, outside the frame
    for (let k = 0; k < 10; k++) { const side = k % 4, y = y0 + 30 + k * 40, [ax, ay] = C4[side], [bx, by] = C4[(side + 1) % 4], p = corner(ax * 1.55, ay * 1.55, y), q = corner(bx * 1.55, by * 1.55, y), dir = v3(q.x - p.x, 0, q.z - p.z).normalize();
      const nst = 9, run = 5, rise = 3.2, yaw = Math.atan2(dir.x, dir.z) * 57.2958, qq = QY(yaw), cc = p.clone().addScaled(dir, 6);
      if (!okS(cc.clone().addScaled(dir, nst * run / 2).add(v3(0, nst * rise / 2, 0)), Math.hypot(nst * run, nst * rise) / 2 + 8, 3)) continue;
      const gs = new Geo().mat(0, 0.4, 1, 0), ls = new Geo().mat(0, 0.4, 3, 0); flight(gs, ls, nst, 10, rise, run); put('void', solidItem(gs, 'tower', { pos: cc.clone(), quat: qq.clone() }), glowItem(ls, 'tower', { pos: cc.clone(), quat: qq.clone() })); }
    put('void', solidItem(g, 'tower'), glowItem(lit, 'tower')); }

  // the void's distance: a giant ring turning, a moon breaking apart round its glowing core, monoliths adrift, a world
  { const gr = new Geo().mat(0.7, 0.35, 1, 0), gl = new Geo().mat(0, 0.3, 4, 0); gr.torus(2600, 70, 240, 12, [0.2, 0.19, 0.24, 0]); gl.torus(2600, 18, 240, 8, VIO); gl.at(0, 0, 0).torus(2470, 10, 240, 6, CYAN);
    const pos = vc.clone().add(v3(-4200, 2200, 5200)), q0 = QX(62).multiply(QY(25));
    const ring = [solidItem(gr, 'giant ring', { pos, quat: q0.clone(), cast: false, maxDist: 60000 }), glowItem(gl, 'giant ring', { pos: pos.clone(), quat: q0.clone(), maxDist: 60000 })]; put('void', ...ring); spinners.push({ its: ring, q0, w: 0.9 });
    const moonC = vc.clone().add(v3(6500, 1600, -5200)), RM = 1300, moonV = [{ fam: 'ancient', c: [0.42, 0.38, 0.36], craters: 8, cuts: 1 }, { fam: 'frac', c: [0.38, 0.33, 0.32], craters: 3, cuts: 5, flat: true, fresh: 1.25 }];
    const mm = moonV.map((v, s) => gfx.mesh(rockGeo(v, 2, 900 + s * 7, 0.7, 1.3).build()));
    for (let k = 0; k < 46; k++) { const u = R() * 2 - 1, a = R() * Math.PI * 2, d = v3(Math.sqrt(1 - u * u) * Math.cos(a), u, Math.sqrt(1 - u * u) * Math.sin(a)), s = 140 + R() * 360, p = moonC.clone().addScaled(d, RM * (0.75 + R() * 0.7));
      put('void', { mesh: mm[k % 2], prog: 'pbrRock', pos: p, quat: qRand(R), scale: s, visible: true, cast: false, br: 1.3, tag: 'moon', maxDist: 60000 }); }
    const core = new Geo().mat(0, 0.3, 1, 0); core.sphere(1, 32, 20, [1.4, 0.55, 1.9, 1]);
    put('void', { mesh: gfx.mesh(core.build()), prog: 'c25glow', blend: 'add', pos: moonC, quat: new Quat(), scale: 620, visible: true, cast: false, uniforms: { uGlowI: 2.2 }, tag: 'moon', maxDist: 60000 });
    for (let k = 0; k < 14; k++) { const a = R() * Math.PI * 2, d = 2200 + R() * 3500, s = 60 + R() * 240, p = vc.clone().add(v3(Math.cos(a) * d, (R() - 0.3) * 1800, Math.sin(a) * d)), g = new Geo().mat(0.3, 0.3, 1, 0), lg = new Geo().mat(0, 0.3, 3.5, 0);
      g.box(s, s * (1 + R() * 2), s, OBSID); for (const sx of [-1, 1]) for (const sz of [-1, 1]) lg.at(sx * s / 2, 0, sz * s / 2).box(s * 0.04, s * 2.6, s * 0.04, k % 2 ? VIO : CYAN);
      const q = qRand(R); put('void', solidItem(g, 'monolith', { pos: p, quat: q, cast: false, maxDist: 60000 }), glowItem(lg, 'monolith', { pos: p.clone(), quat: q.clone(), maxDist: 60000 })); }
    W.add('void', ...planetItems(gfx, { sky: 'space', planet: { dir: v3(0.55, 0.25, 0.8).normalize(), dist: 42000, r: 12000, type: 2, tilt: 30, bright: 0.8, a: [0.42, 0.22, 0.6], b: [0.18, 0.1, 0.34], c: [0.85, 0.7, 1], atmo: [0.7, 0.4, 1] } }, t.def.seed + 3)); }

  // ---------------------------------------------------------------- mirror: the lake of glass and the world in it
  const mir = visIds.filter(i => worldAt(i) === 'mirror'); let lakeY = -88;
  for (const i of mir) for (const [x, y] of [[t.w[i], t.h[i]], [-t.w[i], t.h[i]], [t.w[i], -t.h[i]], [-t.w[i], -t.h[i]]]) lakeY = Math.min(lakeY, P(t, i, x, y).y - 4);
  const LX0 = 150, LX1 = 1950, LZ0 = 4560, LZ1 = 7100;
  { const g = new Geo(), nx = 18, nz = 26, rows = [];
    for (let a = 0; a <= nx; a++) { const row = []; for (let b = 0; b <= nz; b++) row.push(g.raw(v3(LX0 + (LX1 - LX0) * a / nx, lakeY, LZ0 + (LZ1 - LZ0) * b / nz), v3(0, 1, 0), [0.4, 0.5, 0.56, 1])); rows.push(row); }
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) g.quad(rows[a][b], rows[a][b + 1], rows[a + 1][b + 1], rows[a + 1][b]);
    put('mirror', { mesh: gfx.mesh(g.build()), prog: 'v28mirror', blend: 'normal', visible: true, cast: false, layer: 1, tag: 'lake' }); }
  // a geometry and its reflection under the lake (y mirrored in the lake's plane, the normals' y negated, the winding reversed, a little darker)
  const reflect = (g, k = 0.78) => { const r = new Geo(); r.p = g.p.slice(); r.n = g.n.slice(); r.c = g.c.slice(); r.m = g.m.slice(); r.i = g.i.slice();
    for (let j = 1; j < r.p.length; j += 3) { r.p[j] = 2 * lakeY - r.p[j]; r.n[j] = -r.n[j]; } for (let j = 0; j < r.c.length; j += 4) { r.c[j] *= k; r.c[j + 1] *= k; r.c[j + 2] *= k * 1.05; }
    for (let j = 0; j < r.i.length; j += 3) { const a = r.i[j + 1]; r.i[j + 1] = r.i[j + 2]; r.i[j + 2] = a; } return r; };
  const above = new Geo().mat(0.02, 0.3, 1, 0), aboveLit = new Geo().mat(0, 0.3, 3.4, 0), only = new Geo().mat(0.02, 0.3, 1, 0), onlyLit = new Geo().mat(0, 0.3, 3.4, 0), noRefl = new Geo().mat(1, 0.06, 1, 0);
  const obelisk = (g, lg, x, z, wd, H, cap = true) => { const y = lakeY; g.at(x, y + H / 2, z).box(wd, H, wd, MARBLE); g.at(x, y + 2, z).box(wd * 1.5, 4, wd * 1.5, [0.7, 0.69, 0.66, 0]);
    if (cap) { g.M = [0.9, 0.25, 1, 0]; g.at(x, y + H + wd * 0.5, z, QX(-90)).cyl(wd * 0.72, 0.1, wd, 4, GOLDM); g.M = [0.02, 0.3, 1, 0]; }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) lg.at(x + sx * wd / 2, y + H / 2 + 2, z + sz * wd / 2).box(0.22, H - 8, 0.22, CYAN); };
  const clearColumn = (x, z, r, H) => { for (let y = lakeY; y <= lakeY + H; y += 12) if (!okS(v3(x, y, z), r, 8)) return false; return true; };
  { let made = 0, paradox = 0; const swap = [];
    for (let k = 0; k < 900 && made < 34; k++) { const i = mir[Math.floor(R() * mir.length)], a = R() * Math.PI * 2, d = t.w[i] + 40 + Math.pow(R(), 1.2) * 720, x = t.pos[i].x + Math.cos(a) * d, z = t.pos[i].z + Math.sin(a) * d;
      if (x < LX0 + 40 || x > LX1 - 40 || z < LZ0 + 60 || z > LZ1 - 60) continue; const wd = 5 + R() * 10, H = 50 + Math.pow(R(), 1.5) * 260; if (!clearColumn(x, z, wd, H + wd)) continue;
      // every eighth one: its reflection is an arch, not a monolith
      if (made % 8 === 3 && paradox < 3) { obelisk(only, onlyLit, x, z, wd, H); swap.push([x, z, wd, H]); paradox++; } else obelisk(above, aboveLit, x, z, wd, H); made++; }
    // the swapped reflections: an arch standing where each such monolith's reflection should be (under the glass only)
    const under = new Geo().mat(0.02, 0.3, 1, 0), underLit = new Geo().mat(0, 0.3, 3.4, 0);
    for (const [x, z, wd, H] of swap) { const Ra = H * 0.4; under.at(x, lakeY, z).torus(Ra, wd * 0.45, 48, 8, MARBLE, Math.PI, Math.PI * 2); underLit.at(x, lakeY, z).torus(Ra - wd * 0.47, 0.25, 48, 4, CYAN, Math.PI, Math.PI * 2); }
    // a spire that exists only in the reflection
    { const i = mir[Math.floor(mir.length * 0.55)], p = P(t, i, t.w[i] + 140, 0), Hs = 380; under.at(p.x, lakeY - Hs / 2, p.z).box(18, Hs, 18, MARBLE); under.M = [0.9, 0.25, 1, 0]; under.at(p.x, lakeY - Hs - 14, p.z, QX(90)).cyl(13, 0.1, 28, 4, GOLDM); under.M = [0.02, 0.3, 1, 0];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) underLit.at(p.x + sx * 9, lakeY - Hs / 2, p.z + sz * 9).box(0.3, Hs - 10, 0.3, CYAN); }
    put('mirror', solidItem(under, 'reflection'), glowItem(underLit, 'reflection')); }
  // arches standing in the lake, two of them over the course
  for (const [f, span, off] of [[0.22, 150, 0], [0.5, 190, 260], [0.68, 230, 0], [0.86, 170, -300]]) { const i = mir[Math.floor(f * (mir.length - 1))], c = P(t, i, off, 0), th = 9;
    const yaw = Math.atan2(t.bin[i].x, t.bin[i].z) * 57.2958, q = QY(yaw - 90); let ok = true; for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI, p = v3(Math.cos(a) * span, Math.sin(a) * span, 0).applyQuat(q); if (!okS(v3(c.x + p.x, lakeY + p.y, c.z + p.z), th * 0.75, 4)) { ok = false; break; } }
    if (!ok) continue; above.at(c.x, lakeY, c.z, q).torus(span, th * 0.6, 96, 10, MARBLE, 0, Math.PI); aboveLit.at(c.x, lakeY, c.z, q).torus(span - th * 0.62, 0.35, 96, 4, CYAN, 0, Math.PI); }
  // chrome spheres floating over the lake (the biggest one has no reflection)
  { let made = 0; for (let k = 0; k < 300 && made < 9; k++) { const i = mir[Math.floor(R() * mir.length)], a = R() * Math.PI * 2, d = t.w[i] + 60 + R() * 500, s = 8 + R() * 26, p = v3(t.pos[i].x + Math.cos(a) * d, lakeY + s + 20 + R() * 120, t.pos[i].z + Math.sin(a) * d);
    if (!okS(p, s * (made === 0 ? 1.6 : 1), 10)) continue; const tg = made === 0 ? noRefl : above, M0 = tg.M; tg.M = [1, 0.06, 1, 0]; tg.at(p.x, p.y, p.z).sphere(made === 0 ? s * 1.6 : s, 40, 24, [0.92, 0.93, 0.95, 0]); tg.M = M0; made++; } }
  put('mirror', solidItem(above, 'mirror world'), glowItem(aboveLit, 'mirror world'), solidItem(reflect(above), 'reflection', { cast: false }), glowItem(reflect(aboveLit, 0.9), 'reflection'),
    solidItem(only, 'mirror world'), glowItem(onlyLit, 'mirror world'), solidItem(noRefl, 'mirror world'));
  // land hanging from the sky over the lake, upright in it
  { const mi = mir.filter((_, k) => k % 3 === 0); for (const [f, side, yG, Rm] of [[0.3, 1, 210, 170], [0.62, -1, 260, 220], [0.9, 1, 190, 150]]) {
    const i = mi[Math.floor(f * (mi.length - 1))], cpt = P(t, i, side * (t.w[i] + Rm + 90), 0);
    const isl = hangingIsland({ pts: [i], cx: cpt.x, cz: cpt.z, rMin: Rm, margin: 1, ground: lakeY + yG, hills: 30, depth: 150, world: 'mirror', trees: 180, falls: 1, grass: [0.26, 0.4, 0.18], rock: [0.4, 0.38, 0.37], seed: 400 + Math.floor(f * 100), na: 96, rings: 20, layers: 18 });
    put('mirror', { mesh: (() => { const r = new Raw(); r.p = isl.raws[0].p.map((v, k) => k % 3 === 1 ? 2 * lakeY - v : v); r.n = isl.raws[0].n.map((v, k) => k % 3 === 1 ? -v : v); r.c = isl.raws[0].c.slice(); r.m = isl.raws[0].m.map((v, k) => k % 4 === 3 ? 0 : v); r.i = isl.raws[0].i.slice(); for (let k = 0; k < r.i.length; k += 3) { const a = r.i[k + 1]; r.i[k + 1] = r.i[k + 2]; r.i[k + 2] = a; } return r.mesh(gfx); })(), prog: 'v28ground', visible: true, cast: false, tag: 'reflection' },
      { mesh: (() => { const r = new Raw(); r.p = isl.raws[1].p.map((v, k) => k % 3 === 1 ? 2 * lakeY - v : v); r.n = isl.raws[1].n.map((v, k) => k % 3 === 1 ? -v : v); r.c = isl.raws[1].c.map((v, k) => k % 4 === 3 ? v : v * 0.8); r.m = isl.raws[1].m.slice(); r.i = isl.raws[1].i.slice(); for (let k = 0; k < r.i.length; k += 3) { const a = r.i[k + 1]; r.i[k + 1] = r.i[k + 2]; r.i[k + 2] = a; } return r.mesh(gfx); })(), prog: 'c18rock', visible: true, cast: false, tag: 'reflection' });
    forest('mirror', isl.trees, lakeY); } }

  // ---------------------------------------------------------------- the course: obstacles, start gantry, pickups, guides, finish
  { const shardV = [{ fam: 'frac', c: [0.24, 0.2, 0.24], craters: 1, cuts: 6, flat: true, fresh: 1.25 }, { fam: 'metal', c: [0.1, 0.09, 0.12], craters: 0, cuts: 3, flat: true, fresh: 1.1, amp: 0.04, metal: 0.4, rough: 0.35 }];
    const sm = shardV.map((v, s) => gfx.mesh(rockGeo(v, 3, 501 + s * 13).build())), glowRing = new Geo().mat(0, 0.3, 3.4, 0); glowRing.torus(0.9, 0.05, 48, 6, VIO); const ringMesh = gfx.mesh(glowRing.build()), cryM = gfx.mesh(crystalGeo(17, 11).build()), haloM = gfx.mesh(new Geo().mat(0, 0.3, 1, 0).sphere(1, 24, 16, [0.7, 0.35, 1.2, 1]).build());
    for (const o of t.obstacles) if (o.type === 'sphere') {
      if (o.kind === 'cube') { const q0 = new Quat().setAxisAngle(0, 1, 0, o.seed % 6); put(null, { mesh: sm[1], prog: 'pbrRock', pos: o.p, quat: q0, scale: o.r, visible: true, cast: true, br: 1.06, tag: 'obstacle' });
        const it = { mesh: ringMesh, prog: 'pbr', pos: o.p, quat: new Quat(), scale: o.r, visible: true, cast: false, tag: 'obstacle' }; put(null, it); spinners.push({ its: [it], q0: QX(70 + (o.seed % 40)), w: 40 + (o.seed % 30) }); }
      else if (o.kind === 'shardMove') { // a cluster of crystal round a core of rock in a halo of its light: the halo is the sphere it collides with
        put(null, { mesh: sm[0], prog: 'pbrRock', pos: o.p, quat: new Quat().setAxisAngle(0, 1, 0, o.seed % 6), scale: o.r * 0.55, visible: true, cast: true, br: 1.06, tag: 'obstacle' },
          { mesh: cryM, prog: 'pbr', pos: o.p, quat: new Quat().setAxisAngle(1, 0, 0, o.seed % 5), scale: o.r, visible: true, cast: false, tag: 'obstacle' },
          { mesh: haloM, prog: 'c25glow', blend: 'add', pos: o.p, quat: new Quat(), scale: o.r * 0.97, visible: true, cast: false, uniforms: { uGlowI: 0.35 }, tag: 'obstacle' }); }
      else put(null, { mesh: sm[0], prog: 'pbrRock', pos: o.p, quat: new Quat().setAxisAngle(0, 1, 0, o.seed % 6), scale: o.r, visible: true, cast: true, br: 1.06, tag: 'obstacle' }); } }
  const cps = t.cpIdx; t.cpIdx = [cps[0]]; const gt = gates(gfx, t, { banner: 'GALACTIC RUSH · PARADOX' }); t.cpIdx = cps;
  const pk = pickups(gfx, t), hz = hazards(gfx, t);
  items.push(...gt.items, ...pk.items, ...hz.items);
  const twistSet = new Set(at('twist')), rg = routeGuides(gfx, t, { colL: [1, 0.5, 0.2], colR: [0.7, 0.4, 1], corners: i => vis(i) && !twistSet.has(t.wrapIdx(i)) ? [0, 1, 2, 3] : [], open: i => vis(i) });
  items.push(...rg.items);
  { const g = new Geo(), q = fq(t, F), Wf = t.w[F] + 8, Hf = t.h[F] + 8, lit = new Geo().mat(0, 0.4, 5, 0), yb = Math.min(ceilAt(t.pos[F].x, t.pos[F].z), -t.h[F] - 6) - t.pos[F].y - 8; g.mat(0.1, 0.4, 1, 0);
    const box = (x, y, sx, sy, sz, col) => { const p = P(t, F, x, y); g.at(p.x, p.y, p.z, q).bbox(sx, sy, sz, 1, col); };
    box(0, Hf + 3, 2 * Wf + 10, 6, 6, OBSID); for (const sx of [-1, 1]) box(sx * (Wf + 2.5), (yb + Hf) / 2, 5, Hf - yb + 6, 6, OBSID);
    for (let k = 0; k < 24; k++) for (let r = 0; r < 2; r++) { const p = P(t, F, -Wf + (k + 0.5) * (2 * Wf / 24), Hf + 1.6 + r * 2.2).addScaled(t.tan[F], -3.1); lit.at(p.x, p.y, p.z, q).box(2 * Wf / 24 - 0.1, 2.1, 0.2, (k + r) % 2 ? [0.05, 0.05, 0.05, 0] : [2, 2, 2, 1]); }
    for (const sx of [-1, 1]) for (let y = -t.h[F]; y < Hf; y += 6) { const p = P(t, F, sx * (Wf - 0.1), y).addScaled(t.tan[F], -3.1); lit.at(p.x, p.y, p.z, q).box(0.3, 2.4, 0.3, EMBER); }
    put('dusk', solidItem(g, 'finish'), glowItem(lit, 'finish')); }

  // ---------------------------------------------------------------- the course's parts, named on the way
  const notes = [[0, 'The Broken Plain'], [flip[0], 'Upside Down'], [first('gateA'), 'The Void'], [first('stairs') + 30, 'Endless Stairs'], [first('twist'), 'The Twist'], [first('drop'), 'The Impossible Tower'], [first('gateB'), 'The Mirror Lake'], [first('gateC'), 'Homeward'], [F - 120, 'Finish']];
  let lastTi = -1; const notice = me => { if (!me || me.wrecked || me.finished) return null; const ti = me.ti, prev = lastTi; lastTi = ti; if (prev < 0 || ti === prev) return null;
    for (const [i, text] of notes) if (i > prev && i <= ti && ti - prev < 60) return { text, style: '', dur: 1.8 }; return null; };

  const fr = new Frustum(), loc = {}; let flashed = new Set(), lastI = 0;
  W.set('dusk');
  return { items, env, notice, W, camera: { enclosed: false },
    reset() { W.set('dusk'); W.prepare(gfx); flashed = new Set(); lastI = 0; },
    cull(cam) { fr.set(cam, gfx); locateCam(t, cam.pos, lastI, loc); lastI = loc.i; W.set(vis(loc.i) ? worldAt(loc.i) : 'dusk');
      for (const [world, list] of Object.entries(sets)) for (const s of list) { if (world === W.current) s.update(fr); else for (const it of s.items) it.visible = false; } },
    hexState: () => null, hexHit: () => {},
    update(dt, time, race, fx, cam, me) {
      gt.update(race, time); pk.update(dt, time, fx); rg.update(fx, cam, race, time); hz.update(dt, time, race, fx, cam);
      for (const s of spinners) for (const it of s.its) it.quat.copy(s.q0).multiply(QZ(time * s.w));
      if (me && race && race.state === 'racing') for (const gte of gateList) { const key = me.id + ':' + gte.i; if (!flashed.has(key) && me.ti >= gte.i && me.ti < gte.i + 30) { flashed.add(key); gfx.post.flash = Math.max(gfx.post.flash || 0, 0.7); if (fx) fx.ring(gte.c, 30, 160, 0.55, [...gte.tint, 1]); } }
    } };
}
