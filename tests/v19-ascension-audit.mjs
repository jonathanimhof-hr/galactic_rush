// GALACTIC RUSH V19 — Ascension drawn against its collision. Builds the course twice: the simulation (src/sim, as every
// client builds it) and the drawn scene (src/render, in Node with a recording renderer that keeps every static mesh's
// triangles).
//  - every triangle of the solid scenery near the course (Anchor Station's deck, roads, buildings, tanks, cranes and
//    ships, the tether's lattice tower and cables, the waystations, Apex Station with its ring, spokes, wings and the
//    docking tunnel, the lights on all of them, and the obstacles) is sampled every half metre; a sample inside the
//    racing corridor (the simulation's own corridor: locate(), |x| < w, |y| < h) must lie within 1 m of an obstacle's
//    collision shape (a hazard drawn where it collides); any other is solid scenery a ship flies through;
//  - every obstacle's collision surface inside the corridor (sampled every metre round it) must have drawn solid
//    geometry within 1 m (no invisible wall: nothing collides where nothing is drawn);
//  - the climbers riding the tether stay out of the corridor on their whole way up and down.
//  - V21: the platform and all that stands on the sea, drawn at the planet's scale for the height the camera stands for
//    (ascension.js, liftparts.js: W.surface), and the cables stretched down to the shrunken tower stay out of the corridor
//    at every camera height from the sea to above the station.
// Soft by design and left out: the planet, the cloud layer, the sky, glows and particles, and the course kit's markers
// (gates, boost rings, energy cells, route lights, the energy walls on the corridor's faces), as on every other course.
// usage: node tests/v19-ascension-audit.mjs [ROOT=this repository] [--json=out.json]     exit code 1 on any failure
import { pathToFileURL, fileURLToPath } from 'node:url';
import { cpSync, rmSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';

const args = process.argv.slice(2), jsonArg = args.find(a => a.startsWith('--json=')), OUT = jsonArg ? jsonArg.slice(7) : null;
const ROOT = args.find(a => !a.startsWith('--')) || join(dirname(fileURLToPath(import.meta.url)), '..');
const COURSE = 'ascension', TMP = mkdtempSync(join(tmpdir(), 'gr-ascension-audit-')), SOLID = new Set(['spaceport', 'spaceport lights', 'tether', 'station', 'lights', 'obstacles']);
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
  for (const it of course.items) { if (!SOLID.has(it.tag) || !it.mesh || !it.mesh.geo) continue; const { pos, idx } = it.mesh.geo;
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
  const cov = [];
  const foundNear = (x, y, z) => { const gx = Math.round(x / 0.5), gy = Math.round(y / 0.5), gz = Math.round(z / 0.5);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (let c = -2; c <= 2; c++) { const q = kept.get(`${gx + a},${gy + b},${gz + c}`); if (q && Math.hypot(q[0] - x, q[1] - y, q[2] - z) <= 1.0) return true; } return false; };
  for (const o of t.obstacles) { const i = o.i, w = t.w[i], h = t.h[i], T = t.tan[i], B = t.bin[i], Nn = t.nrm[i]; let tot = 0, ok = 0; const miss = [];
    if (o.type === 'sphere') { // the floating rocks and the boulder: their surface (fibonacci points) where it is inside the corridor
      for (let k = 0; k < 160; k++) { const yy = 1 - 2 * (k + 0.5) / 160, rr = Math.sqrt(1 - yy * yy), th = k * 2.39996, x = o.p.x + Math.cos(th) * rr * o.r, y = o.p.y + yy * o.r, z = o.p.z + Math.sin(th) * rr * o.r;
        const c = classify(x, y, z); if (!c || !c.inside) continue; tot++; if (foundNear(x, y, z)) ok++; else if (miss.length < 3) miss.push([+x.toFixed(1), +y.toFixed(1), +z.toFixed(1)]); } }
    else for (let k = 0; k < 24; k++) { const th = k / 24 * Math.PI * 2, al = Math.cos(th) * o.r, side = Math.sin(th) * o.r;
      for (let u = -1; u <= 1.0001; u += 1 / (o.type === 'vbeam' ? h : w)) { const lat = o.type === 'vbeam' ? o.x + side : u * w, up = o.type === 'vbeam' ? u * h : o.y + side;
        if (Math.abs(lat) > w - 0.3 || Math.abs(up) > h - 0.3) continue; const p = t.pos[i], x = p.x + T.x * al + B.x * lat + Nn.x * up, y = p.y + T.y * al + B.y * lat + Nn.y * up, z = p.z + T.z * al + B.z * lat + Nn.z * up; tot++;
        let found = false; const gx = Math.round(x / 0.5), gy = Math.round(y / 0.5), gz = Math.round(z / 0.5);
        for (let a = -2; a <= 2 && !found; a++) for (let b = -2; b <= 2 && !found; b++) for (let c = -2; c <= 2 && !found; c++) { const q = kept.get(`${gx + a},${gy + b},${gz + c}`); if (q && Math.hypot(q[0] - x, q[1] - y, q[2] - z) <= 1.0) found = true; }
        if (found) ok++; else if (miss.length < 3) miss.push([+lat.toFixed(1), +up.toFixed(1)]); } }
    cov.push({ kind: o.kind, i, type: o.type, r: o.r, covered: +(ok / Math.max(1, tot)).toFixed(4), samples: tot, miss }); }
  report.obstacles = cov;
  for (const c of cov) { console.log(`  ${c.kind.padEnd(10)} at ${String(c.i).padStart(4)} (${c.type}, r ${c.r}): ${(c.covered * 100).toFixed(1)} % of its collision surface in the corridor has drawn geometry within 1 m (${c.samples} samples)`); if (c.covered < 0.97) fails.push(`${c.kind} at ${c.i}: only ${(c.covered * 100).toFixed(1)} % covered (missed e.g. ${JSON.stringify(c.miss)})`); }

  // ---------------------------------------------------------------- 3. the climbers stay out of the corridor
  const cl = course.items.filter(it => it.tag === 'climbers'); let cin = 0, csamp = 0; const geo = cl.length ? cl[0].mesh.geo : null;
  if (geo) { let rmax = 0, zlo = 1e9, zhi = -1e9; for (let k = 0; k < geo.pos.length; k += 3) { rmax = Math.max(rmax, Math.hypot(geo.pos[k], geo.pos[k + 2])); zlo = Math.min(zlo, geo.pos[k + 1]); zhi = Math.max(zhi, geo.pos[k + 1]); }
    const T = course.W.T; // the climbers' way: the tether's axis from 720 m to the station's underside (liftparts.js), the climber's own size round it
    for (let y = 720 + zlo; y <= 2200 + zhi; y += 1) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; for (const rr of [0, rmax * 0.5, rmax]) { csamp++; const r = classify(T.x + Math.cos(a) * rr, y, T.z + Math.sin(a) * rr); if (r && r.inside) cin++; } } }
  report.climbers = { items: cl.length, samples: csamp, inCorridor: cin };
  console.log(`climbers: ${cl.length}, ${csamp.toLocaleString('en')} samples of their way, ${cin} inside the corridor`);
  if (!cl.length) fails.push('no climbers were drawn'); if (cin) fails.push(`the climbers' way reaches into the corridor (${cin} samples)`);
  // ---------------------------------------------------------------- 4. V21: the platform at the planet's scale
  if (course.W.surface) {
    const { SINK } = await import(pathToFileURL(join(TMP, 'src/render/courses/liftparts.js'))), { airAlt } = await import(pathToFileURL(join(TMP, 'src/sim/air.js')));
    const S = course.W.surface, rows = []; let worstIn = 0;
    for (const camY of [...Array.from({ length: 41 }, (_, j) => 700 + j * 10), 1150, 1250, 1400, 1600, 1800, 2000, 2200, 2400]) {
      const k = Math.min(1, (camY - course.W.SEA + SINK) / (Math.max(2, airAlt(camY)) + SINK)); S.setScale(k); let n = 0, inside = 0; // as ascension.js draws it
      for (const it of [...S.items, S.cables]) { const { pos, idx } = it.mesh.geo, sx = it.sx ?? it.scale, sy = it.sy ?? it.scale, sz = it.sz ?? it.scale, o = it.pos;
        const W3 = j => [pos[j] * sx + o.x, pos[j + 1] * sy + o.y, pos[j + 2] * sz + o.z];
        for (let f = 0; f < idx.length; f += 3) { const A = W3(idx[f] * 3), B = W3(idx[f + 1] * 3), C = W3(idx[f + 2] * 3);
          let hitV = false; for (let a = Math.floor(Math.min(A[0], B[0], C[0]) / VX); a <= Math.floor(Math.max(A[0], B[0], C[0]) / VX) && !hitV; a++) for (let b = Math.floor(Math.min(A[1], B[1], C[1]) / VX); b <= Math.floor(Math.max(A[1], B[1], C[1]) / VX) && !hitV; b++) for (let c = Math.floor(Math.min(A[2], B[2], C[2]) / VX); c <= Math.floor(Math.max(A[2], B[2], C[2]) / VX) && !hitV; c++) if (vox.has(vk(a, b, c))) hitV = true;
          if (!hitV) continue; const e = Math.max(Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), Math.hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2]), Math.hypot(A[0] - C[0], A[1] - C[1], A[2] - C[2])), m = Math.max(1, Math.ceil(e / STEP));
          for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) { const a = u / m, b = v / m, c = 1 - a - b, x = A[0] * c + B[0] * a + C[0] * b, y = A[1] * c + B[1] * a + C[1] * b, z = A[2] * c + B[2] * a + C[2] * b; n++;
            if (!vox.has(vk(Math.floor(x / VX), Math.floor(y / VX), Math.floor(z / VX)))) continue; const r = classify(x, y, z); if (r && r.inside && !r.cover) inside++; } } }
      rows.push({ camY, k: +k.toPrecision(4), samplesNearCorridor: n, inCorridor: inside }); worstIn = Math.max(worstIn, inside); }
    S.setScale(1); report.surface = rows;
    console.log(`the platform at the planet's scale, at ${rows.length} camera heights from 700 to 2,400 m (scale ${rows[0].k} to ${rows[rows.length - 1].k}): ${rows.reduce((a, r) => a + r.samplesNearCorridor, 0).toLocaleString('en')} samples near the corridor, ${rows.reduce((a, r) => a + r.inCorridor, 0)} in it` + rows.filter(r => r.inCorridor).map(r => `; camera ${r.camY} m: ${r.inCorridor}`).join(''));
    if (worstIn) fails.push(`the platform drawn at the planet's scale reaches into the corridor (${worstIn} samples at worst)`);
  } else fails.push('no W.surface: the platform is not drawn at the planet\'s scale');
} finally { rmSync(TMP, { recursive: true, force: true }); }
if (OUT) writeFileSync(OUT, JSON.stringify({ ...report, fails }, null, 1));
console.log(fails.length ? 'collision audit FAILED:\n  ' + fails.join('\n  ') : 'collision audit passed: solid scenery stays out of the corridor except where it is an obstacle, every obstacle is drawn where it collides, the climbers stay out of the corridor, and so does the platform drawn at the planet\'s scale from every height');
process.exit(fails.length ? 1 : 0);
