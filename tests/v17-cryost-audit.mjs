// GALACTIC RUSH V17 — Cryost drawn against its collision. Builds the course twice: the simulation (src/sim, as every
// client builds it) and the drawn scene (src/render, in Node with a recording renderer that keeps every static mesh's
// triangles; moving parts are placed where they are drawn).
//  - every triangle of the solid scenery near the course (the land, the ice cliffs and the crevasse's walls and floor,
//    the tunnel's lining, the cave mouth, the icebergs and seracs, the rock, the obstacles, the station) is sampled every
//    half metre; a sample inside the racing corridor (the simulation's own corridor: locate(), |x| < w, |y| < h) must lie
//    within 1 m of an obstacle's collision shape (a hazard drawn where it collides); any other is solid scenery a ship
//    flies through;
//  - every obstacle's collision surface inside the corridor (sampled round it; the icicles' spheres too) must have
//    drawn solid geometry within 1 m (no invisible wall: nothing collides where nothing is drawn);
//  - every ice pane is drawn exactly where it breaks (its triangles on its plane, inside its part of the corridor,
//    covering all of it), and the panes' unbreakable outer parts (frozen spray, the curtain under the snow bridge) never
//    reach into the corridor.
// Soft by design and left out: the sky, the veil, glows, blowing snow and the course kit's markers (gates, boost rings,
// energy cells, route lights, the energy walls on the corridor's faces), as on every other course.
// usage: node tests/v17-cryost-audit.mjs [ROOT=this repository] [--json=out.json]     exit code 1 on any failure
import { pathToFileURL, fileURLToPath } from 'node:url';
import { cpSync, rmSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';

const args = process.argv.slice(2), jsonArg = args.find(a => a.startsWith('--json=')), OUT = jsonArg ? jsonArg.slice(7) : null;
const ROOT = args.find(a => !a.startsWith('--')) || join(dirname(fileURLToPath(import.meta.url)), '..');
const COURSE = 'cryost', TMP = mkdtempSync(join(tmpdir(), 'gr-cryost-audit-')), SOLID = new Set(['land', 'far land', 'tunnel', 'crevasse floor', 'ice', 'rock', 'obstacles', 'station', 'turbine', 'radar']);
const fails = [], report = {};
try {
  cpSync(join(ROOT, 'src'), join(TMP, 'src'), { recursive: true });
  const patch = (f, a, b) => { const p = join(TMP, f), s = readFileSync(p, 'utf8'); if (!s.includes(a)) throw new Error('patch failed: ' + f + ': ' + a.slice(0, 60)); writeFileSync(p, s.replace(a, b)); };
  const fake = () => new Proxy(function () {}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : fake(), apply: () => fake() });
  globalThis.document = { createElement: () => ({ width: 256, height: 256, getContext: () => fake() }) };
  const { getTrack } = await import(pathToFileURL(join(ROOT, 'src/sim/tracks.js')));
  const t = getTrack(COURSE);
  await import(pathToFileURL(join(TMP, 'src/render/courses/all.js')));
  const { buildCourse } = await import(pathToFileURL(join(TMP, 'src/render/courses/index.js')));
  const { getTrack: getTrackR } = await import(pathToFileURL(join(TMP, 'src/sim/tracks.js')));
  const gfx = { P: {}, cfg: {}, prog: () => ({ u: {} }), mesh: (g, n = 0) => ({ count: g.idx.length, tris: g.idx.length / 3, data: n ? new Float32Array(n * 20) : null, inst: n, geo: n ? null : g }), uploadInstances() {}, setInstance() {}, freeMesh() {}, texture: () => ({}), dataTexture: () => ({}), bakeCube: () => ({}), w: 960, h: 540, lodBias: 1 };
  const course = buildCourse(gfx, getTrackR(COURSE));

  // ---------------------------------------------------------------- the corridor, as the simulation has it
  const N = t.N, D = t.D, L = t.length, wrap = d => ((d % L) + L * 1.5) % L - L / 2;
  const G = 40, grid = new Map(), gk = (x, y, z) => `${Math.floor(x / G)},${Math.floor(y / G)},${Math.floor(z / G)}`;
  for (let i = 0; i < N; i++) { const p = t.pos[i], k = gk(p.x, p.y, p.z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  const hint = (x, y, z) => { let best = -1, bd = 1e18; const cx = Math.floor(x / G), cy = Math.floor(y / G), cz = Math.floor(z / G);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const i of grid.get(`${cx + a},${cy + b},${cz + c}`) || []) { const p = t.pos[i], d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = i; } }
    return best; };
  // voxels (6 m) that the corridor's boxes touch: only triangles reaching one of them are sampled
  const VX = 6, vox = new Set(), vk = (a, b, c) => (a + 2000) * 16e6 + (b + 2000) * 4000 + (c + 2000);
  for (let i = 0; i < N; i++) { const w = t.w[i], h = t.h[i]; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sa of [-1, 1]) { const p = t.pointAt(i, sx * w, sy * h), T = t.tan[i]; p.x += T.x * sa * D * 0.6; p.y += T.y * sa * D * 0.6; p.z += T.z * sa * D * 0.6; lo = lo.map((v, k) => Math.min(v, [p.x, p.y, p.z][k])); hi = hi.map((v, k) => Math.max(v, [p.x, p.y, p.z][k])); }
    for (let a = Math.floor(lo[0] / VX); a <= Math.floor(hi[0] / VX); a++) for (let b = Math.floor(lo[1] / VX); b <= Math.floor(hi[1] / VX); b++) for (let c = Math.floor(lo[2] / VX); c <= Math.floor(hi[2] / VX); c++) vox.add(vk(a, b, c)); }
  const near = [], loc = {};
  // where a point is: inside the corridor, and which obstacle (if any) is solid within 1 m of it (and within 3 m: kept for the reverse check)
  const classify = (x, y, z) => { const hI = hint(x, y, z); if (hI < 0) return null; t.locate({ x, y, z }, hI, loc, 6); const i = loc.i;
    // within 0.15 m of the corridor's faces counts as on them: the tunnel's lining lies on the faces, and between two samples
    // its flat panels differ from the curved corridor by a few centimetres
    const inside = Math.abs(loc.x) < t.w[i] - 0.15 && Math.abs(loc.y) < t.h[i] - 0.15 && Math.abs(loc.along) < D * 0.75;
    let cover = null, closeTo = null; t.obstaclesNear(i, near, 1);
    for (const o of near) { let dd; if (o.type === 'sphere') dd = Math.hypot(x - o.p.x, y - o.p.y, z - o.p.z) - o.r; else { const di = wrap(loc.s - o.i * D), off = o.type === 'hbeam' ? loc.y - o.y : loc.x - o.x; dd = Math.hypot(di, off) - o.r; } if (dd <= 1.0) cover = o; if (dd <= 3) closeTo = o; }
    return { inside, cover, closeTo, i }; };

  // ---------------------------------------------------------------- 1. drawn solid scenery inside the corridor
  const STEP = 0.5, kept = new Map(), kk = (x, y, z) => `${Math.round(x / 0.5)},${Math.round(y / 0.5)},${Math.round(z / 0.5)}`;
  let tris = 0, sampled = 0, inC = 0; const bad = new Map(), ex = new Map();
  const placed = it => { const g = it.mesh.geo; if (!it.pos) return g; const q = it.quat || { x: 0, y: 0, z: 0, w: 1 }, s0 = it.scale || 1, P = new Float32Array(g.pos.length);
    for (let k = 0; k < g.pos.length; k += 3) { let x = g.pos[k] * s0, y = g.pos[k + 1] * s0, z = g.pos[k + 2] * s0; const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z;
      P[k] = ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y + it.pos.x; P[k + 1] = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z + it.pos.y; P[k + 2] = iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x + it.pos.z; } return { pos: P, idx: g.idx }; };
  for (const it of course.items) { if (!SOLID.has(it.tag) || !it.mesh || !it.mesh.geo) continue; const { pos, idx } = placed(it);
    for (let f = 0; f < idx.length; f += 3) { const A = idx[f] * 3, B = idx[f + 1] * 3, C = idx[f + 2] * 3;
      const ax = pos[A], ay = pos[A + 1], az = pos[A + 2], bx = pos[B], by = pos[B + 1], bz = pos[B + 2], cx = pos[C], cy = pos[C + 1], cz = pos[C + 2];
      let hitV = false; for (let a = Math.floor(Math.min(ax, bx, cx) / VX); a <= Math.floor(Math.max(ax, bx, cx) / VX) && !hitV; a++) for (let b = Math.floor(Math.min(ay, by, cy) / VX); b <= Math.floor(Math.max(ay, by, cy) / VX) && !hitV; b++) for (let c = Math.floor(Math.min(az, bz, cz) / VX); c <= Math.floor(Math.max(az, bz, cz) / VX); c++) if (vox.has(vk(a, b, c))) { hitV = true; break; }
      if (!hitV) continue; tris++;
      const e = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - bx, cy - by, cz - bz), Math.hypot(ax - cx, ay - cy, az - cz)), n = Math.max(1, Math.ceil(e / STEP));
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const a = u / n, b = v / n, c = 1 - a - b, x = ax * c + bx * a + cx * b, y = ay * c + by * a + cy * b, z = az * c + bz * a + cz * b; sampled++;
        if (!vox.has(vk(Math.floor(x / VX), Math.floor(y / VX), Math.floor(z / VX)))) continue; // nowhere near the corridor
        const r = classify(x, y, z); if (!r) continue;
        if (r.closeTo) { const k = kk(x, y, z); if (!kept.has(k)) kept.set(k, [x, y, z]); }
        if (!r.inside) continue; inC++; if (r.cover) continue;
        const key = `${it.tag} @${r.i}`; bad.set(key, (bad.get(key) || 0) + 1); if (!ex.has(key)) ex.set(key, []); if (ex.get(key).length < 4) ex.get(key).push({ x: +loc.x.toFixed(2), y: +loc.y.toFixed(2), along: +loc.along.toFixed(2), w: +t.w[r.i].toFixed(2), h: +t.h[r.i].toFixed(2) }); } } }
  report.scenery = { trianglesNearCorridor: tris, samples: sampled, samplesInCorridor: inC, uncovered: Object.fromEntries(bad), examples: Object.fromEntries(ex) };
  const nb = [...bad.values()].reduce((a, b) => a + b, 0);
  console.log(`solid scenery: ${tris.toLocaleString('en')} triangles near the corridor, ${sampled.toLocaleString('en')} samples, ${inC.toLocaleString('en')} inside the corridor, ${nb} of them not on an obstacle`);
  if (nb) { fails.push(`${nb} samples of solid scenery inside the corridor are not on an obstacle: ` + [...bad].slice(0, 12).map(([k, v]) => `${k} (${v})`).join(', ')); }

  // ---------------------------------------------------------------- 2. every obstacle drawn where it collides
  const cov = [], foundNear = (x, y, z) => { const gx = Math.round(x / 0.5), gy = Math.round(y / 0.5), gz = Math.round(z / 0.5);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (let c = -2; c <= 2; c++) { const q = kept.get(`${gx + a},${gy + b},${gz + c}`); if (q && Math.hypot(q[0] - x, q[1] - y, q[2] - z) <= 1.0) return true; } return false; };
  for (const o of t.obstacles) { const i = o.i, w = t.w[i], h = t.h[i], T = t.tan[i], B = t.bin[i], Nn = t.nrm[i]; let tot = 0, ok = 0; const miss = [];
    if (o.type === 'sphere') { // the sphere's surface (fibonacci points), where it is inside the corridor and not inside the chain's neighbours
      for (let k = 0; k < 120; k++) { const yy = 1 - 2 * (k + 0.5) / 120, rr = Math.sqrt(1 - yy * yy), th = k * 2.39996, d = [Math.cos(th) * rr, yy, Math.sin(th) * rr], x = o.p.x + d[0] * o.r, y = o.p.y + d[1] * o.r, z = o.p.z + d[2] * o.r;
        const c = classify(x, y, z); if (!c || !c.inside) continue; if (t.obstacles.some(q => q !== o && q.type === 'sphere' && Math.hypot(x - q.p.x, y - q.p.y, z - q.p.z) < q.r - 0.05)) continue; tot++; if (foundNear(x, y, z)) ok++; else if (miss.length < 3) miss.push([+x.toFixed(1), +y.toFixed(1), +z.toFixed(1)]); } }
    else for (let k = 0; k < 24; k++) { const th = k / 24 * Math.PI * 2, al = Math.cos(th) * o.r, side = Math.sin(th) * o.r;
      for (let u = -1; u <= 1.0001; u += 1 / (o.type === 'vbeam' ? h : w)) { const lat = o.type === 'vbeam' ? o.x + side : u * w, up = o.type === 'vbeam' ? u * h : o.y + side;
        if (Math.abs(lat) > w - 0.3 || Math.abs(up) > h - 0.3) continue; const p = t.pos[i], x = p.x + T.x * al + B.x * lat + Nn.x * up, y = p.y + T.y * al + B.y * lat + Nn.y * up, z = p.z + T.z * al + B.z * lat + Nn.z * up; tot++;
        if (foundNear(x, y, z)) ok++; else if (miss.length < 3) miss.push([+lat.toFixed(1), +up.toFixed(1)]); } }
    cov.push({ kind: o.kind, i, type: o.type, r: o.r, covered: tot ? +(ok / tot).toFixed(4) : 1, samples: tot, miss }); }
  report.obstacles = cov;
  const groups = new Map(); for (const c of cov) { const k = c.kind + '@' + c.i; const g = groups.get(k) || { kind: c.kind, i: c.i, type: c.type, r: c.r, ok: 0, tot: 0 }; g.ok += c.covered * c.samples; g.tot += c.samples; groups.set(k, g); }
  for (const g of groups.values()) { const f = g.tot ? g.ok / g.tot : 1; console.log(`  ${g.kind.padEnd(10)} at ${String(g.i).padStart(4)} (${g.type}${g.type === 'sphere' ? ' chain' : ', r ' + g.r}): ${(f * 100).toFixed(1)} % of its collision surface in the corridor has drawn geometry within 1 m (${g.tot} samples)`); if (f < 0.97) fails.push(`${g.kind} at ${g.i}: only ${(f * 100).toFixed(1)} % of its collision surface has drawn geometry within 1 m`); }

  // ---------------------------------------------------------------- 3. the ice panes: drawn exactly where they break
  const panes = t.cryo.panes, pi = course.items.filter(it => it.tag === 'ice pane'), outer = course.items.filter(it => it.tag === 'ice sheet');
  if (pi.length !== panes.length) fails.push(`${pi.length} pane meshes for ${panes.length} panes`);
  const paneRep = [];
  panes.forEach((pn, k) => { const it = pi[k]; if (!it) return; const { pos } = it.mesh.geo, i = pn.i, p0 = t.pos[i], T = t.tan[i], B = t.bin[i], Nn = t.nrm[i], w = t.w[i], h = t.h[i]; let off = 0, out = 0;
    const xs = [], ys = []; for (let v = 0; v < pos.length; v += 3) { const dx = pos[v] - p0.x, dy = pos[v + 1] - p0.y, dz = pos[v + 2] - p0.z, al = dx * T.x + dy * T.y + dz * T.z, lx = dx * B.x + dy * B.y + dz * B.z, ly = dx * Nn.x + dy * Nn.y + dz * Nn.z;
      off = Math.max(off, Math.abs(al)); if (lx < pn.x0 * w - 0.01 || lx > pn.x1 * w + 0.01 || ly < pn.y0 * h - 1.3 || ly > pn.y1 * h + 1.3) out++; xs.push(lx); ys.push(ly); }
    const span = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], full = span[0] <= pn.x0 * w + 0.01 && span[1] >= pn.x1 * w - 0.01 && span[2] <= pn.y0 * h + 1.3 && span[3] >= pn.y1 * h - 1.3;
    paneRep.push({ kind: pn.kind, i, offPlane: +off.toFixed(3), outside: out, spans: full });
    console.log(`  pane ${pn.kind.padEnd(9)} at ${String(i).padStart(4)}: on its plane within ${off.toFixed(3)} m, ${out} vertices outside its area, ${full ? 'spans' : 'does NOT span'} the area it breaks over`);
    if (off > 0.05 || out || !full) fails.push(`pane ${pn.kind} at ${i} is not drawn exactly where it breaks`); });
  let outerIn = 0; for (const it of outer) { const { pos, idx } = it.mesh.geo; for (let f = 0; f < idx.length; f += 3) for (const u of [[1 / 3, 1 / 3], [0.1, 0.1], [0.8, 0.1], [0.1, 0.8]]) { const A = idx[f] * 3, B2 = idx[f + 1] * 3, C = idx[f + 2] * 3, c = 1 - u[0] - u[1];
    const x = pos[A] * c + pos[B2] * u[0] + pos[C] * u[1], y = pos[A + 1] * c + pos[B2 + 1] * u[0] + pos[C + 1] * u[1], z = pos[A + 2] * c + pos[B2 + 2] * u[0] + pos[C + 2] * u[1]; const r = classify(x, y, z); if (r && r.inside) outerIn++; } }
  report.panes = { panes: paneRep, outerSheets: outer.length, outerSamplesInCorridor: outerIn };
  console.log(`panes' outer sheets: ${outer.length}, ${outerIn} samples inside the corridor`); if (outerIn) fails.push(`${outerIn} samples of the panes' outer sheets lie inside the corridor`);
} finally { rmSync(TMP, { recursive: true, force: true }); }
if (OUT) writeFileSync(OUT, JSON.stringify({ ...report, fails }, null, 1));
console.log(fails.length ? 'collision audit FAILED:\n  ' + fails.join('\n  ') : 'collision audit passed: solid scenery stays out of the corridor except where it is an obstacle, every obstacle is drawn where it collides, every pane is drawn where it breaks');
process.exit(fails.length ? 1 : 0);
