// GALACTIC RUSH V22 — Halo of Vashti's new route drawn against its collision. Builds the course twice: the simulation
// (src/sim, as every client builds it) and the drawn scene (src/render, in Node with a recording renderer that keeps
// every mesh's triangles and every instance's matrix), and places every mesh where the renderer draws it (position,
// rotation, scale).
//  - every triangle of the solid scenery near the course (the carrier, the tender, the flagship and its halo ring,
//    their turrets, the distant fleet, the drydock's frames, braces, cradle arms and lamps, the new hull's skeleton, the
//    hulks of the graveyard and the obstacles) is sampled every half metre; a sample inside the racing corridor (the
//    simulation's own corridor: locate(), |x| < w, |y| < h) must lie within 1 m of an obstacle's collision shape;
//  - the ring's blocks of ice and rock (instanced): every block's farthest vertex stays outside the corridor;
//  - every obstacle's collision surface inside the corridor has drawn geometry within 1 m, and no obstacle is drawn more
//    than 1 m outside its collision shape (the blocks of ice and the wreckage: the spheres; the drydock's girders: drawn
//    by the course kit's hazards() as on every course with girders).
// Soft by design and left out: the ring's sheets of dust, the dust clouds, fires, sparks and engine glow, the planet
// and the sky, and the course kit's markers (gates, boost rings, energy cells, route lights, the energy walls on the
// corridor's faces), as on every other course.
// usage: node tests/v22-vashti-audit.mjs [ROOT=this repository] [--json=out.json]     exit code 1 on any failure
import { pathToFileURL, fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';

const args = process.argv.slice(2), jsonArg = args.find(a => a.startsWith('--json=')), OUT = jsonArg ? jsonArg.slice(7) : null;
const ROOT = args.find(a => !a.startsWith('--')) || join(dirname(fileURLToPath(import.meta.url)), '..');
const COURSE = 'vashti', SOLID = new Set(['structures', 'structure lights', 'obstacles', 'hulks', 'fleet']);
const fails = [], report = {};
const fake = () => new Proxy(function () {}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : fake(), apply: () => fake() });
globalThis.document = { createElement: () => ({ width: 256, height: 256, getContext: () => fake() }) };
const { getTrack } = await import(pathToFileURL(join(ROOT, 'src/sim/tracks.js')));
await import(pathToFileURL(join(ROOT, 'src/render/courses/all.js')));
const { buildCourse } = await import(pathToFileURL(join(ROOT, 'src/render/courses/index.js')));
const { Vec3 } = await import(pathToFileURL(join(ROOT, 'src/math.js')));
const t = getTrack(COURSE);
const gfx = { P: {}, cfg: {}, w: 960, h: 540, prog: () => ({ u: {} }), mesh: (g, n = 0) => ({ count: g.idx.length, tris: g.idx.length / 3, data: n ? new Float32Array(n * 20) : null, inst: n, geo: g, rec: n ? [] : null }),
  uploadInstances() {}, setInstance(mesh, i, m) { if (mesh.rec) mesh.rec[i] = Float32Array.from(m); }, freeMesh() {}, texture: () => ({}), dataTexture: () => ({}), bakeCube: () => ({}) };
const course = buildCourse(gfx, t);

// ---------------------------------------------------------------- the corridor, as the simulation has it
const N = t.N, D = t.D, L = t.length, wrap = d => ((d % L) + L * 1.5) % L - L / 2;
const G = 40, grid = new Map(), gk = (x, y, z) => `${Math.floor(x / G)},${Math.floor(y / G)},${Math.floor(z / G)}`;
for (let i = 0; i < N; i++) { const p = t.pos[i], k = gk(p.x, p.y, p.z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
const hint = (x, y, z, reach = 1) => { let best = -1, bd = 1e18; const cx = Math.floor(x / G), cy = Math.floor(y / G), cz = Math.floor(z / G);
  for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) for (let c = -reach; c <= reach; c++) for (const i of grid.get(`${cx + a},${cy + b},${cz + c}`) || []) { const p = t.pos[i], d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = i; } }
  return best; };
const VX = 6, vox = new Set(), vk = (a, b, c) => (a + 3000) * 36e6 + (b + 3000) * 6000 + (c + 3000);
for (let i = 0; i < N; i++) { const w = t.w[i], h = t.h[i]; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sa of [-1, 1]) { const p = t.pointAt(i, sx * w, sy * h), T = t.tan[i]; p.x += T.x * sa * D * 0.6; p.y += T.y * sa * D * 0.6; p.z += T.z * sa * D * 0.6; const a = [p.x, p.y, p.z]; lo = lo.map((v, k) => Math.min(v, a[k])); hi = hi.map((v, k) => Math.max(v, a[k])); }
  for (let a = Math.floor(lo[0] / VX); a <= Math.floor(hi[0] / VX); a++) for (let b = Math.floor(lo[1] / VX); b <= Math.floor(hi[1] / VX); b++) for (let c = Math.floor(lo[2] / VX); c <= Math.floor(hi[2] / VX); c++) vox.add(vk(a, b, c)); }
const near = [], loc = {};
const classify = (x, y, z) => { const hI = hint(x, y, z); if (hI < 0) return null; t.locate({ x, y, z }, hI, loc, 6); const i = loc.i;
  const inside = Math.abs(loc.x) < t.w[i] - 0.15 && Math.abs(loc.y) < t.h[i] - 0.15 && Math.abs(loc.along) < D * 0.75;
  let cover = null, closeTo = null; t.obstaclesNear(i, near, 1);
  for (const o of near) { let dd; if (o.type === 'sphere') dd = Math.hypot(x - o.p.x, y - o.p.y, z - o.p.z) - o.r; else { const di = wrap(loc.s - o.i * D), off = o.type === 'hbeam' ? loc.y - o.y : loc.x - o.x; dd = Math.hypot(di, off) - o.r; } if (dd <= 1.0) cover = o; if (dd <= 3) closeTo = o; }
  return { inside, cover, closeTo, i }; };

// an item's vertices where the renderer draws them (pos, quat, scale or sx/sy/sz; instanced meshes: every recorded matrix)
const tmp = new Vec3();
function worldVerts(it) {
  const g = it.mesh.geo, out = [];
  if (it.mesh.rec) { for (const m of it.mesh.rec) { if (!m) continue; const v = new Float32Array(g.pos.length); for (let k = 0; k < g.pos.length; k += 3) { const x = g.pos[k], y = g.pos[k + 1], z = g.pos[k + 2];
      v[k] = m[0] * x + m[4] * y + m[8] * z + m[12]; v[k + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; v[k + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; } out.push(v); } return out; }
  const s = typeof it.scale === 'number' ? it.scale : 1, sx = (it.sx ?? 1) * s, sy = (it.sy ?? 1) * s, sz = (it.sz ?? 1) * s, v = new Float32Array(g.pos.length);
  for (let k = 0; k < g.pos.length; k += 3) { tmp.set(g.pos[k] * sx, g.pos[k + 1] * sy, g.pos[k + 2] * sz); if (it.quat) tmp.applyQuat(it.quat); if (it.pos) tmp.add(it.pos); v[k] = tmp.x; v[k + 1] = tmp.y; v[k + 2] = tmp.z; }
  out.push(v); return out;
}

// ---------------------------------------------------------------- 1. drawn solid scenery inside the corridor
const STEP = 0.5, kept = new Map(), kk = (x, y, z) => `${Math.round(x / 0.5)},${Math.round(y / 0.5)},${Math.round(z / 0.5)}`;
let tris = 0, sampled = 0, inC = 0; const bad = new Map(), ex = new Map();
// the fleet's turrets (instanced) only have matrices once the ships are seen up close: one update with the camera at each ship
{ const fxStub = new Proxy(function () {}, { get: () => fxStub, apply: () => undefined }), race = { time: 10, state: 'racing', laserActive: () => false, racers: [], player: null, projectiles: [], events: [] };
  for (const it of course.items.filter(x => x.tag === 'fleet' && x.pos && x.mesh && !x.mesh.rec)) { const cam = { pos: it.pos.clone().add(new Vec3(0, 60, 0)), fwd: new Vec3(0, 0, 1), up: new Vec3(0, 1, 0), fov: 66 }; course.update(0.016, 10, race, fxStub, cam, null); } }
for (const it of course.items) { if (!SOLID.has(it.tag) || !it.mesh || !it.mesh.geo) continue; const idx = it.mesh.geo.idx;
  for (const pos of worldVerts(it)) for (let f = 0; f < idx.length; f += 3) { const A = idx[f] * 3, B = idx[f + 1] * 3, C = idx[f + 2] * 3;
    const ax = pos[A], ay = pos[A + 1], az = pos[A + 2], bx = pos[B], by = pos[B + 1], bz = pos[B + 2], cx = pos[C], cy = pos[C + 1], cz = pos[C + 2];
    let hitV = false; for (let a = Math.floor(Math.min(ax, bx, cx) / VX); a <= Math.floor(Math.max(ax, bx, cx) / VX) && !hitV; a++) for (let b = Math.floor(Math.min(ay, by, cy) / VX); b <= Math.floor(Math.max(ay, by, cy) / VX) && !hitV; b++) for (let c = Math.floor(Math.min(az, bz, cz) / VX); c <= Math.floor(Math.max(az, bz, cz) / VX) && !hitV; c++) if (vox.has(vk(a, b, c))) hitV = true;
    if (!hitV) continue; tris++;
    const e = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - bx, cy - by, cz - bz), Math.hypot(ax - cx, ay - cy, az - cz)), n = Math.max(1, Math.ceil(e / STEP));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const a = u / n, b = v / n, c = 1 - a - b, x = ax * c + bx * a + cx * b, y = ay * c + by * a + cy * b, z = az * c + bz * a + cz * b; sampled++;
      if (!vox.has(vk(Math.floor(x / VX), Math.floor(y / VX), Math.floor(z / VX)))) continue;
      const r = classify(x, y, z); if (!r) continue;
      if (r.closeTo) { const k = kk(x, y, z); if (!kept.has(k)) kept.set(k, [x, y, z]); }
      if (!r.inside) continue; inC++; if (r.cover) continue;
      const key = `${it.tag} @${r.i}`; bad.set(key, (bad.get(key) || 0) + 1); if (!ex.has(key)) ex.set(key, []); if (ex.get(key).length < 4) ex.get(key).push({ x: +loc.x.toFixed(2), y: +loc.y.toFixed(2), along: +loc.along.toFixed(2), w: +t.w[r.i].toFixed(2), h: +t.h[r.i].toFixed(2) }); } } }
report.scenery = { trianglesNearCorridor: tris, samples: sampled, samplesInCorridor: inC, uncovered: Object.fromEntries(bad), examples: Object.fromEntries(ex) };
const nb = [...bad.values()].reduce((a, b) => a + b, 0);
console.log(`solid scenery: ${tris.toLocaleString('en')} triangles near the corridor, ${sampled.toLocaleString('en')} samples, ${inC.toLocaleString('en')} inside the corridor, ${nb} of them not on an obstacle`);
if (nb) fails.push(`${nb} samples of solid scenery inside the corridor are not on an obstacle: ` + [...bad].slice(0, 12).map(([k, v]) => `${k} (${v})`).join(', '));

// ---------------------------------------------------------------- 2. the ring's blocks stay out of the corridor
{ let n = 0, worst = 1e9, inside = 0; const exb = [];
  for (const S of course.blocks || []) { const rMax = S.levels.map(l => { const p = l.mesh.geo.pos; let m = 0; for (let k = 0; k < p.length; k += 3) m = Math.max(m, Math.hypot(p[k], p[k + 1], p[k + 2])); return m; }), RM = Math.max(...rMax);
    for (let k = 0; k < S.n; k++) { const o = k * 20, sc = Math.hypot(S.m[o], S.m[o + 1], S.m[o + 2]), x = S.m[o + 12], y = S.m[o + 13], z = S.m[o + 14], R = RM * sc; n++;
      const hI = hint(x, y, z, 3); if (hI < 0) continue; t.locate({ x, y, z }, hI, loc, 12); const i = loc.i;
      if (Math.abs(loc.along) > D * 0.75 + R) continue;
      const gap = Math.max(Math.abs(loc.x) - t.w[i], Math.abs(loc.y) - t.h[i]) - R; worst = Math.min(worst, gap);
      if (gap < 0) { inside++; if (exb.length < 5) exb.push({ i, x: +loc.x.toFixed(1), y: +loc.y.toFixed(1), R: +R.toFixed(1) }); } } }
  report.blocks = { blocks: n, inCorridor: inside, closestGap: +worst.toFixed(2), examples: exb };
  console.log(`ring blocks: ${n.toLocaleString('en')} instances, ${inside} reaching into the corridor, the closest ${worst.toFixed(2)} m from it`);
  if (!n) fails.push('no ring blocks found'); if (inside) fails.push(`${inside} ring blocks reach into the corridor: ` + JSON.stringify(exb)); }

// ---------------------------------------------------------------- 3. every obstacle drawn where it collides
const foundNear = (x, y, z) => { const gx = Math.round(x / 0.5), gy = Math.round(y / 0.5), gz = Math.round(z / 0.5);
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (let c = -2; c <= 2; c++) { const q = kept.get(`${gx + a},${gy + b},${gz + c}`); if (q && Math.hypot(q[0] - x, q[1] - y, q[2] - z) <= 1.0) return true; } return false; };
const cov = [];
for (const o of t.obstacles) { const i = o.i, w = t.w[i], h = t.h[i], T = t.tan[i], B = t.bin[i], Nn = t.nrm[i]; let tot = 0, ok = 0; const miss = [];
  if (o.type === 'sphere') { for (let k = 0; k < 200; k++) { const yy = 1 - 2 * (k + 0.5) / 200, rr = Math.sqrt(1 - yy * yy), th = k * 2.39996, x = o.p.x + Math.cos(th) * rr * o.r, y = o.p.y + yy * o.r, z = o.p.z + Math.sin(th) * rr * o.r;
      const c = classify(x, y, z); if (!c || !c.inside) continue; tot++; if (foundNear(x, y, z)) ok++; else if (miss.length < 3) miss.push([+x.toFixed(1), +y.toFixed(1), +z.toFixed(1)]); } }
  else for (let k = 0; k < 24; k++) { const th = k / 24 * Math.PI * 2, al = Math.cos(th) * o.r, side = Math.sin(th) * o.r;
    for (let u = -1; u <= 1.0001; u += 1 / (o.type === 'vbeam' ? h : w)) { const lat = o.type === 'vbeam' ? o.x + side : u * w, up = o.type === 'vbeam' ? u * h : o.y + side;
      if (Math.abs(lat) > w - 0.3 || Math.abs(up) > h - 0.3) continue; const p = t.pos[i], x = p.x + T.x * al + B.x * lat + Nn.x * up, y = p.y + T.y * al + B.y * lat + Nn.y * up, z = p.z + T.z * al + B.z * lat + Nn.z * up; tot++;
      if (foundNear(x, y, z)) ok++; else if (miss.length < 3) miss.push([+lat.toFixed(1), +up.toFixed(1)]); } }
  cov.push({ kind: o.kind, i, type: o.type, r: +o.r.toFixed(2), covered: +(ok / Math.max(1, tot)).toFixed(4), samples: tot, miss }); }
report.obstacles = cov;
for (const c of cov) { console.log(`  ${c.kind.padEnd(8)} at ${String(c.i).padStart(4)} (${c.type}, r ${c.r}): ${(c.covered * 100).toFixed(1)} % of its collision surface in the corridor has drawn geometry within 1 m (${c.samples} samples)`); if (c.samples && c.covered < 0.97) fails.push(`${c.kind} at ${c.i}: only ${(c.covered * 100).toFixed(1)} % of its collision surface has drawn geometry within 1 m`); }
// and no sphere obstacle is drawn more than 1 m outside its sphere
{ const sph = course.items.filter(it => it.tag === 'obstacles' && it.pos && typeof it.scale === 'number'); let worst = -9;
  for (const it of sph) { const o = t.obstacles.find(q => q.p === it.pos); if (!o) { fails.push('an obstacle item has no obstacle'); continue; } for (const v of worldVerts(it)) for (let k = 0; k < v.length; k += 3) worst = Math.max(worst, Math.hypot(v[k] - o.p.x, v[k + 1] - o.p.y, v[k + 2] - o.p.z) - o.r); }
  report.sphereOutside = +worst.toFixed(3); console.log(`sphere obstacles: drawn at most ${worst.toFixed(2)} m outside their collision spheres (${sph.length} drawn)`);
  if (sph.length !== t.obstacles.filter(o => o.type === 'sphere').length) fails.push(`${sph.length} sphere obstacles drawn for ${t.obstacles.filter(o => o.type === 'sphere').length}`);
  if (worst > 1) fails.push(`a sphere obstacle is drawn ${worst.toFixed(2)} m outside its sphere`); }

report.fails = fails;
if (OUT) writeFileSync(OUT, JSON.stringify(report, null, 1));
console.log(fails.length ? `FAIL\n  ${fails.join('\n  ')}` : 'PASS: nothing solid in the corridor that does not collide, nothing collides that is not drawn');
process.exit(fails.length ? 1 : 0);
