// GALACTIC RUSH V21 — Pelagos's loops clear of drawn scenery. Builds the race's scene in Node with a recording renderer
// and samples every triangle of its scenery (every tagged item but the energy walls on the corridor's faces) every metre
// near the two loops: no sample may lie inside the racing corridor there. Before V21 the narrows deck, stretched to
// 2.1 km by the pipe rack's leg that V12 added (src/render/courses/pelagos.js), crossed the first loop's entry and exit,
// and the course flew through it. Also: the deck still spans the corridor over the narrows, above its roof.
// usage: node tests/v21-pelagos-loop.mjs [ROOT]     exit code 1 on any failure
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
const ROOT = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..');
const fake = () => new Proxy(function () {}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : fake(), apply: () => fake() });
globalThis.document = { createElement: () => ({ width: 256, height: 256, getContext: () => fake() }) };
await import(pathToFileURL(join(ROOT, 'src/render/courses/all.js')));
const { buildCourse } = await import(pathToFileURL(join(ROOT, 'src/render/courses/index.js')));
const { getTrack } = await import(pathToFileURL(join(ROOT, 'src/sim/tracks.js')));
const gfx = { P: {}, cfg: {}, prog: () => ({ u: {} }), mesh: (g, n = 0) => ({ count: g.idx.length, tris: g.idx.length / 3, inst: n, geo: n ? null : g }), uploadInstances() {}, setInstance() {}, freeMesh() {}, texture: () => ({}), cubeTexture: () => ({}), dataTexture: () => ({}), makeNoise3D: () => ({}) };
const t = getTrack('pelagos'), course = buildCourse(gfx, getTrack('pelagos')), loc = {}, fails = [];
const G = 40, grid = new Map(); for (let i = 0; i < t.N; i++) { const p = t.pos[i], k = `${Math.floor(p.x / G)},${Math.floor(p.y / G)},${Math.floor(p.z / G)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
const hint = (x, y, z) => { let best = -1, bd = 1e18; const cx = Math.floor(x / G), cy = Math.floor(y / G), cz = Math.floor(z / G);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const i of grid.get(`${cx + a},${cy + b},${cz + c}`) || []) { const p = t.pos[i], d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
const items = course.items.filter(it => it.tag && it.tag !== 'hex' && it.mesh && it.mesh.geo && !it.pos);
// the samples to look at: both loops with 40 samples before and after (their entries and exits)
const ranges = t.loops.map(L => [L.i0 - 40, L.i1 + 40]), inRange = i => ranges.some(([a, b]) => i >= a && i <= b);
const VX = 8, vox = new Set(), vk = (a, b, c) => (a + 3000) * 36e6 + (b + 3000) * 6000 + (c + 3000);
for (const [a0, b0] of ranges) for (let i = a0; i <= b0; i++) { const p = t.pos[i], m = Math.max(t.w[i], t.h[i]) + 3; for (let a = Math.floor((p.x - m) / VX); a <= Math.floor((p.x + m) / VX); a++) for (let b = Math.floor((p.y - m) / VX); b <= Math.floor((p.y + m) / VX); b++) for (let c = Math.floor((p.z - m) / VX); c <= Math.floor((p.z + m) / VX); c++) vox.add(vk(a, b, c)); }
let tris = 0, samples = 0; const bad = {};
for (const it of items) { const { pos, idx } = it.mesh.geo;
  for (let f = 0; f < idx.length; f += 3) { const A = idx[f] * 3, B = idx[f + 1] * 3, C = idx[f + 2] * 3;
    let hit = false; for (let a = Math.floor(Math.min(pos[A], pos[B], pos[C]) / VX); a <= Math.floor(Math.max(pos[A], pos[B], pos[C]) / VX) && !hit; a++) for (let b = Math.floor(Math.min(pos[A + 1], pos[B + 1], pos[C + 1]) / VX); b <= Math.floor(Math.max(pos[A + 1], pos[B + 1], pos[C + 1]) / VX) && !hit; b++) for (let c = Math.floor(Math.min(pos[A + 2], pos[B + 2], pos[C + 2]) / VX); c <= Math.floor(Math.max(pos[A + 2], pos[B + 2], pos[C + 2]) / VX) && !hit; c++) if (vox.has(vk(a, b, c))) hit = true;
    if (!hit) continue; tris++; const e = Math.max(Math.hypot(pos[B] - pos[A], pos[B + 1] - pos[A + 1], pos[B + 2] - pos[A + 2]), Math.hypot(pos[C] - pos[B], pos[C + 1] - pos[B + 1], pos[C + 2] - pos[B + 2]), Math.hypot(pos[A] - pos[C], pos[A + 1] - pos[C + 1], pos[A + 2] - pos[C + 2])), m = Math.min(600, Math.max(1, Math.ceil(e)));
    for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) { const p = u / m, q = v / m, r = 1 - p - q, x = pos[A] * r + pos[B] * p + pos[C] * q, y = pos[A + 1] * r + pos[B + 1] * p + pos[C + 1] * q, z = pos[A + 2] * r + pos[B + 2] * p + pos[C + 2] * q;
      if (!vox.has(vk(Math.floor(x / VX), Math.floor(y / VX), Math.floor(z / VX)))) continue; samples++; const h = hint(x, y, z); if (h < 0) continue; t.locate({ x, y, z }, h, loc, 6); const i = loc.i;
      if (inRange(i) && Math.abs(loc.x) < t.w[i] - 0.3 && Math.abs(loc.y) < t.h[i] - 0.3 && Math.abs(loc.along) < t.D) { const k = `${it.tag} @${Math.floor(i / 10) * 10}`; bad[k] = (bad[k] || 0) + 1; } } } }
const nb = Object.values(bad).reduce((a, b) => a + b, 0);
console.log(`the loops: ${items.length} scenery items, ${tris.toLocaleString('en')} triangles near the loops, ${samples.toLocaleString('en')} samples, ${nb} inside the corridor` + (nb ? ': ' + JSON.stringify(bad) : ''));
if (nb) fails.push(`${nb} samples of scenery inside the loops' corridor`);
// the narrows deck: drawn steel over the corridor, just above its roof, across its whole width, somewhere in the narrows
{ const ids = t.tags.get('narrows'), steel = items.filter(it => it.tag === 'steel'); let over = 0;
  const cells = new Set(); for (const i of ids) for (let x = -t.w[i] + 2; x <= t.w[i] - 2; x += 4) cells.add(`${i}:${x}`);
  const found = new Set();
  for (const it of steel) { const { pos } = it.mesh.geo; for (let k = 0; k < pos.length; k += 3) { const x = pos[k], y = pos[k + 1], z = pos[k + 2], h = hint(x, y - 14, z); if (h < 0) continue; t.locate({ x, y, z }, h, loc, 6); const i = loc.i;
      if (ids.includes(i) && Math.abs(loc.x) < t.w[i] && loc.y > t.h[i] + 4 && loc.y < t.h[i] + 22) { over++; found.add(Math.round(loc.x / 8)); } } }
  console.log(`the narrows deck: ${over} vertices of steel over the corridor, at ${found.size} of its widths (8 m bins)`);
  if (found.size < 5) fails.push('no deck over the narrows'); }
console.log(fails.length ? 'loop check FAILED:\n  ' + fails.join('\n  ') : 'loop check passed: nothing drawn in the loops\' corridor, the deck spans the narrows');
process.exit(fails.length ? 1 : 0);
