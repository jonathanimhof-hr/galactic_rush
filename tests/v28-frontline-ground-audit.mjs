// GALACTICUS V28 — Frontline's ground drawn against its collision: the ground near the course and the land out to the
// horizon, sampled every half metre wherever a triangle comes near the corridor (the method of V25's Dune Expanse audit,
// tests/v25-dune-audit.mjs, part 1). A sample inside the racing corridor (the simulation's own corridor: locate(),
// |x| < w, |y| < h) is ground a ship flies through, seen but not touched: there must be none. (V20's audit of Frontline,
// tests/v20-frontline-audit.mjs, checks everything else solid there and leaves the ground out.)
// Up to V27 the land out to the horizon ran on under the near ground everywhere, sunk only 8 m: where the near ground is
// held down to the course's floor it stood up through the corridor. V28 leaves it out where the near ground covers it.
// usage: node tests/v28-frontline-ground-audit.mjs [ROOT=this repository] [--json=out.json]     exit code 1 on any failure
import { pathToFileURL, fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';

const args = process.argv.slice(2), jsonArg = args.find(a => a.startsWith('--json=')), OUT = jsonArg ? jsonArg.slice(7) : null;
const ROOT = args.find(a => !a.startsWith('--')) || join(dirname(fileURLToPath(import.meta.url)), '..');
const COURSE = 'frontline', SOLID = new Set(['land', 'far land', 'water']);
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
console.log(`ground: ${tris.toLocaleString('en')} triangles near the corridor, ${sampled.toLocaleString('en')} samples, ${inC.toLocaleString('en')} inside the corridor, ${nb} of them not on an obstacle`);
if (nb) fails.push(`${nb} samples of the ground inside the corridor: ` + [...bad].slice(0, 12).map(([k, v]) => `${k} (${v})`).join(', '));

report.fails = fails;
if (OUT) writeFileSync(OUT, JSON.stringify(report, null, 1));
console.log(fails.length ? `FAIL\n  ${fails.join('\n  ')}` : 'PASS: no ground inside the corridor');
process.exit(fails.length ? 1 : 0);
