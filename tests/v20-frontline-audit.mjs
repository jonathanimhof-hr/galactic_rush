// GALACTIC RUSH V20 — Frontline drawn against its collision. Builds the course twice: the simulation (src/sim, as every
// client builds it) and the drawn scene (src/render, in Node with a recording renderer that keeps every static mesh's
// triangles).
//  - every triangle of the solid scenery near the course (Bastion's hangars, tower, tanks and blast walls, the great wall
//    and its breach, tank traps and burnt vehicles, the ruined villages, the landed dropships, the crashed capital ship's
//    hull, decks and keel beams, Gun Ridge's guns and bunkers, the citadel's walls, cannon and shield generator, the bridge
//    piers, the laser fences' frames, the lights on all of them, and the obstacles) is sampled every half metre; a sample
//    inside the racing corridor (the simulation's own corridor: locate(), |x| < w, |y| < h) must lie within 1 m of an
//    obstacle's collision shape (a hazard drawn where it collides); any other is solid scenery a ship flies through;
//  - every obstacle's collision surface inside the corridor (sampled every metre round it) must have drawn solid
//    geometry within 1 m (no invisible wall: nothing collides where nothing is drawn);
//  - the invasion zone's moving hazards (src/sim/front.js and the drones' traffic lanes) are drawn where they collide:
//    a dropship's hull is the union of its collision spheres (within 1 m, both ways), a drone is its 3 m sphere, a piece
//    of wreckage its sphere; over a minute of race time each is drawn exactly where the simulation has it; the troops
//    marching out of the landed dropships, the radar's turning dish, the fleets overhead and the falling capital ship
//    stay out of the corridor.
// Soft by design and left out: the ground (it stays under the corridor's floor), the smoke, fires, fireballs, beams and
// tracers, the shield's energy dome, the laser beams (the game's laser gates), the sky, and the course kit's markers
// (gates, boost rings, energy cells, route lights, the energy walls on the corridor's faces), as on every other course.
// usage: node tests/v20-frontline-audit.mjs [ROOT=this repository] [--json=out.json]     exit code 1 on any failure
import { pathToFileURL, fileURLToPath } from 'node:url';
import { cpSync, rmSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';

const args = process.argv.slice(2), jsonArg = args.find(a => a.startsWith('--json=')), OUT = jsonArg ? jsonArg.slice(7) : null;
const ROOT = args.find(a => !a.startsWith('--')) || join(dirname(fileURLToPath(import.meta.url)), '..');
const COURSE = 'frontline', TMP = mkdtempSync(join(tmpdir(), 'gr-frontline-audit-')), SOLID = new Set(['structures', 'structure lights', 'steel', 'obstacles', 'lights', 'emitters']);
const fails = [], report = {};
try {
  cpSync(join(ROOT, 'src'), join(TMP, 'src'), { recursive: true });
  const patch = (f, a, b) => { const p = join(TMP, f), s = readFileSync(p, 'utf8'); if (!s.includes(a)) throw new Error('patch failed: ' + f + ': ' + a.slice(0, 60)); writeFileSync(p, s.replace(a, b)); };
  const fake = () => new Proxy(function () {}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : fake(), apply: () => fake() });
  globalThis.document = { createElement: () => ({ width: 256, height: 256, getContext: () => fake() }) };
  const { getTrack } = await import(pathToFileURL(join(ROOT, 'src/sim/tracks.js')));
  const { dropAt: frontDrop, wreckAt: frontWreck, boltAt: frontBolt } = await import(pathToFileURL(join(ROOT, 'src/sim/front.js')));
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

  // ---------------------------------------------------------------- 3. the moving hazards, drawn where they collide
  const { Vec3 } = await import(pathToFileURL(join(TMP, 'src/math.js')));
  const F = t.front, byTag = tag => course.items.filter(it => it.tag === tag);
  const local = (it, x, y, z) => { const q = it.quat, tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x); // v rotated by the item's quaternion
    return [x + q.w * tx + q.y * tz - q.z * ty, y + q.w * ty + q.z * tx - q.x * tz, z + q.w * tz + q.x * ty - q.y * tx]; };
  const triSamples = (geo, step, fn) => { const { pos, idx } = geo; for (let f = 0; f < idx.length; f += 3) { const A = idx[f] * 3, B = idx[f + 1] * 3, C = idx[f + 2] * 3;
    const e = Math.max(Math.hypot(pos[B] - pos[A], pos[B + 1] - pos[A + 1], pos[B + 2] - pos[A + 2]), Math.hypot(pos[C] - pos[B], pos[C + 1] - pos[B + 1], pos[C + 2] - pos[B + 2]), Math.hypot(pos[A] - pos[C], pos[A + 1] - pos[C + 1], pos[A + 2] - pos[C + 2])), n = Math.max(1, Math.ceil(e / step));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const a = u / n, b = v / n, c = 1 - a - b; fn(pos[A] * c + pos[B] * a + pos[C] * b, pos[A + 1] * c + pos[B + 1] * a + pos[C + 1] * b, pos[A + 2] * c + pos[B + 2] * a + pos[C + 2] * b); } } };
  // (a) the dropships' hulls against their spheres, in the hull's own frame (x across, y up, z along the course)
  const dItems = byTag('dropships'); report.dropships = [];
  if (dItems.length !== F.drops.length) fails.push(`${dItems.length} dropships drawn for ${F.drops.length} in the simulation`);
  dItems.forEach((it, k) => { const parts = F.drops[k].parts, sdf = (x, y, z) => Math.min(...parts.map(p => Math.hypot(x, y, z - p.z) - p.r)); let out = 0, worst = -9, n = 0; const pts = new Map();
    triSamples(it.mesh.geo, 0.5, (x, y, z) => { n++; const d = sdf(x, y, z); worst = Math.max(worst, d); if (d > 1) out++; pts.set(`${Math.round(x / 0.5)},${Math.round(y / 0.5)},${Math.round(z / 0.5)}`, [x, y, z]); });
    let tot = 0, ok = 0; for (const p of parts) for (let j = 0; j < 300; j++) { const yy = 1 - 2 * (j + 0.5) / 300, rr = Math.sqrt(1 - yy * yy), th = j * 2.39996, x = Math.cos(th) * rr * p.r, y = yy * p.r, z = p.z + Math.sin(th) * rr * p.r;
      if (parts.some(q => q !== p && Math.hypot(x, y, z - q.z) < q.r - 0.05)) continue; tot++; let f = false; const gx = Math.round(x / 0.5), gy = Math.round(y / 0.5), gz = Math.round(z / 0.5);
      for (let a = -2; a <= 2 && !f; a++) for (let b = -2; b <= 2 && !f; b++) for (let c = -2; c <= 2 && !f; c++) { const q = pts.get(`${gx + a},${gy + b},${gz + c}`); if (q && Math.hypot(q[0] - x, q[1] - y, q[2] - z) <= 1) f = true; } if (f) ok++; }
    report.dropships.push({ samples: n, beyondSpheres: out, worst: +worst.toFixed(3), surfaceCovered: +(ok / tot).toFixed(4) });
    console.log(`dropship ${k}: ${n} samples of its drawn hull, the farthest ${worst.toFixed(2)} m outside its collision spheres; ${(ok / tot * 100).toFixed(1)} % of the spheres' outer surface has drawn hull within 1 m`);
    if (out) fails.push(`dropship ${k}: ${out} drawn samples more than 1 m outside its collision spheres`); if (ok < tot) fails.push(`dropship ${k}: ${tot - ok} points of its collision surface have no drawn hull within 1 m`); });
  // (b) a drone and a piece of wreckage against their spheres
  const ball = (tag, r, item) => { const it = item || byTag(tag)[0]; if (!it) { fails.push(`no ${tag} drawn`); return; } let lo = 1e9, hi = 0; const pts = new Map();
    triSamples(it.mesh.geo, 0.4, (x, y, z) => { const d = Math.hypot(x, y, z); lo = Math.min(lo, d); hi = Math.max(hi, d); pts.set(`${Math.round(x / 0.5)},${Math.round(y / 0.5)},${Math.round(z / 0.5)}`, [x, y, z]); });
    let ok = 0; const M = 400; for (let j = 0; j < M; j++) { const yy = 1 - 2 * (j + 0.5) / M, rr = Math.sqrt(1 - yy * yy), th = j * 2.39996, x = Math.cos(th) * rr * r, y = yy * r, z = Math.sin(th) * rr * r; let f = false; const gx = Math.round(x / 0.5), gy = Math.round(y / 0.5), gz = Math.round(z / 0.5);
      for (let a = -2; a <= 2 && !f; a++) for (let b = -2; b <= 2 && !f; b++) for (let c = -2; c <= 2 && !f; c++) { const q = pts.get(`${gx + a},${gy + b},${gz + c}`); if (q && Math.hypot(q[0] - x, q[1] - y, q[2] - z) <= 1) f = true; } if (f) ok++; }
    report[tag] = { r, inner: +lo.toFixed(3), outer: +hi.toFixed(3), surfaceCovered: ok / M };
    console.log(`${tag}: collision sphere ${r} m, drawn from ${lo.toFixed(2)} to ${hi.toFixed(2)} m from its centre; ${(ok / M * 100).toFixed(1)} % of the sphere has drawn geometry within 1 m`);
    if (hi > r + 1) fails.push(`${tag}: drawn up to ${hi.toFixed(2)} m from its centre, its sphere is ${r} m`); if (ok < M) fails.push(`${tag}: ${M - ok} points of its sphere have no drawn geometry within 1 m`); };
  ball('drones', t.traffic[0].r); { const wi = byTag('wreckage'); if (wi.length !== F.wrecks.length) fails.push(`${wi.length} pieces of wreckage drawn for ${F.wrecks.length}`); [...new Set(F.wrecks.map(o => o.r))].forEach(r => ball('wreckage', r, wi[F.wrecks.findIndex(o => o.r === r)])); } // V22: two sizes (the crashing fighters' wreckage is bigger)
  // (c) a minute of race time: each hazard drawn where the simulation has it; troops, radar, fleets and the falling ship out of the corridor
  const fxStub = new Proxy(function () {}, { get: () => fxStub, apply: () => undefined }), cam = { pos: new Vec3(0, -1e5, 0), fwd: new Vec3(0, 0, 1) };
  let posErr = 0, checks = 0, troopIn = 0, troopN = 0, radarIn = 0, skyLow = 0, airN = 0, airIn = 0; const radar = byTag('radar')[0], fleet = [...byTag('fleet'), ...byTag('falling ship')];
  let topY = -1e9; for (let i = 0; i < N; i++) topY = Math.max(topY, t.pos[i].y + t.h[i]);
  const fleetLow = it => { let lo = 1e9; const g = it.mesh.geo; for (let k = 0; k < g.pos.length; k += 3) { const w = local(it, g.pos[k] * (it.scale || 1), g.pos[k + 1] * (it.scale || 1), g.pos[k + 2] * (it.scale || 1)); lo = Math.min(lo, it.pos.y + w[1]); } return lo; };
  for (let s = 0; s < 600; s++) { const time = 20 + s * 0.1 + (s % 7) * 0.013, race = { time, state: 'racing', laserActive: () => false, racers: [], player: null, projectiles: [], events: [] };
    course.update(0.1, time, race, fxStub, cam, null);
    dItems.forEach((it, k) => { const o = F.drops[k], st = frontDrop(t, o, time); if (!it.visible) { if (st.state !== 0) { posErr++; } return; } checks++; const p = t.pos[o.i], B = t.bin[o.i], Nn = t.nrm[o.i];
      if (Math.hypot(it.pos.x - (p.x + B.x * o.x + Nn.x * st.y), it.pos.y - (p.y + B.y * o.x + Nn.y * st.y), it.pos.z - (p.z + B.z * o.x + Nn.z * st.y)) > 0.01) posErr++;
      const zl = local(it, 0, 0, 1), xl = local(it, 1, 0, 0); if (zl[0] * t.tan[o.i].x + zl[1] * t.tan[o.i].y + zl[2] * t.tan[o.i].z < 0.9999 || -(xl[0] * B.x + xl[1] * B.y + xl[2] * B.z) < 0.9999) posErr++; }); // its z along the course, its x to the pilot's left
    // V22: a crashing fighter's wreckage is drawn from just above the corridor (the fighter above that: frontair.js)
    byTag('wreckage').forEach((it, k) => { const o = F.wrecks[k], st = frontWreck(t, o, time); if (st.state !== 1 || (o.crash && st.y > t.h[o.i] + 9)) { if (it.visible) posErr++; return; } checks++; const p = t.pos[o.i], B = t.bin[o.i], Nn = t.nrm[o.i];
      if (!it.visible || Math.hypot(it.pos.x - (p.x + B.x * o.x + Nn.x * st.y), it.pos.y - (p.y + B.y * o.x + Nn.y * st.y), it.pos.z - (p.z + B.z * o.x + Nn.z * st.y)) > 0.01) posErr++; });
    // V22: the laser bolts drawn where they are (a core sphere of their collision radius), only while they cross
    byTag('bolts').forEach((it, k) => { const o = F.bolts[k], st = frontBolt(t, o, time); if (st.state !== 2) { if (it.visible) posErr++; return; } checks++; const q = t.pointAt(o.i, st.x, o.y);
      if (!it.visible || Math.hypot(it.pos.x - q.x, it.pos.y - q.y, it.pos.z - q.z) > 0.01 || Math.abs(it.scale - o.r) > 0.1) posErr++; });
    let di = 0; for (const lane of t.traffic) for (let k = 0; k < lane.n; k++) { const it = byTag('drones')[di++]; checks++; const q = t.pointAt(lane.i, t.trafficCarX(lane, k, time), lane.y); if (Math.hypot(it.pos.x - q.x, it.pos.y - q.y, it.pos.z - q.z) > 0.01) posErr++; }
    if (s % 10 === 0) { for (const it of byTag('troops')) { troopN++; for (const [dx, dy, dz] of [[0, 0, 0], [0, 2.8, 0], [0.7, 1.5, 0.9], [-0.7, 1.5, -0.9]]) { const r = classify(it.pos.x + dx, it.pos.y + dy, it.pos.z + dz); if (r && r.inside) { troopIn++; break; } } }
      if (radar) { const g = radar.mesh.geo; for (let k = 0; k < g.pos.length; k += 9) { const w = local(radar, g.pos[k], g.pos[k + 1], g.pos[k + 2]), r = classify(radar.pos.x + w[0], radar.pos.y + w[1], radar.pos.z + w[2]); if (r && r.inside) radarIn++; } }
      for (const it of [...byTag('fighters'), ...byTag('gunships')]) if (it.visible) { airN++; // V22: fighters and gunships round the course, never in the corridor
        const g = it.mesh.geo, sc = it.scale || 1; for (let k = 0; k < g.pos.length; k += 3) { const w = local(it, g.pos[k] * sc, g.pos[k + 1] * sc, g.pos[k + 2] * sc), r = classify(it.pos.x + w[0], it.pos.y + w[1], it.pos.z + w[2]); if (r && r.inside) { airIn++; break; } } }
      for (const it of fleet) if (it.visible && fleetLow(it) < topY + 50) { // low (the falling ship near its crash site, far off): then no part of it may be in the corridor
        const g = it.mesh.geo, sc = it.scale || 1; for (let k = 0; k < g.pos.length; k += 9) { const w = local(it, g.pos[k] * sc, g.pos[k + 1] * sc, g.pos[k + 2] * sc), r = classify(it.pos.x + w[0], it.pos.y + w[1], it.pos.z + w[2]); if (r && r.inside) { skyLow++; break; } } } } }
  report.moving = { checks, wrongPlace: posErr, troopSamples: troopN, troopsInCorridor: troopIn, radarInCorridor: radarIn, fleetTooLow: skyLow, courseTop: +topY.toFixed(1), aircraftSamples: airN, aircraftInCorridor: airIn };
  console.log(`fighters and gunships: ${airN} positions checked, ${airIn} reaching into the corridor`); if (airIn) fails.push(`fighters or gunships reach into the corridor (${airIn})`); if (!airN) fails.push('no fighters or gunships were drawn');
  console.log(`moving hazards: ${checks.toLocaleString('en')} checks over a minute of race time, ${posErr} drawn away from where they collide; troops ${troopIn} of ${troopN} samples in the corridor; radar ${radarIn}; ships overhead in the corridor: ${skyLow} (the course's top at ${topY.toFixed(0)} m)`);
  if (posErr) fails.push(`${posErr} hazard positions drawn away from the simulation's`); if (troopIn) fails.push(`troops walk into the corridor (${troopIn})`); if (radarIn) fails.push(`the radar dish reaches into the corridor (${radarIn})`); if (skyLow) fails.push(`ships overhead reach into the corridor (${skyLow})`);
  if (!troopN) fails.push('no troops were drawn');
} finally { rmSync(TMP, { recursive: true, force: true }); }
if (OUT) writeFileSync(OUT, JSON.stringify({ ...report, fails }, null, 1));
console.log(fails.length ? 'collision audit FAILED:\n  ' + fails.join('\n  ') : 'collision audit passed: solid scenery stays out of the corridor except where it is an obstacle, every obstacle is drawn where it collides, the moving hazards are drawn where they collide, troops, radar and fleets stay out of the corridor');
process.exit(fails.length ? 1 : 0);
