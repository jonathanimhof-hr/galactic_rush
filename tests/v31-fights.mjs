// V31: every course's (and the hangar's) meshes searched for depth fights (tests/v31-coplanar.mjs): surfaces in one mesh
// that overlap in the same plane, facing the same way, closer than `gap` (in the mesh's own units, scaled by the item's
// size). Built in Node with a recording renderer, as tests/v29-scenes.mjs does.
// usage: node tests/v31-fights.mjs [courses|all|hangar] [gap=0.0003] [top=8] [--fixed: after depthfix] [--paint: only pairs in
// different paint, the ones that show]
import { pathToFileURL } from 'node:url';
import { findFights } from './v31-coplanar.mjs';
import { separateCoplanar } from '../src/render/depthfix.js';
const FIXED = process.argv.includes('--fixed'), PAINT = process.argv.includes('--paint'); let fixMs = 0, fixTris = 0;
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const fake = () => new Proxy(function () {}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : fake(), apply: () => fake() });
globalThis.document = { createElement: () => ({ width: 256, height: 256, getContext: () => fake() }) };
const nums = process.argv.slice(3).filter(a => !a.startsWith('--')), gap = +(nums[0] || 0.0003), top = +(nums[1] || 8);
const meshes = [];
const gfx = new Proxy({ P: {}, cfg: { msaa: 4 }, w: 960, h: 540, mesh: (g) => { if (FIXED) { const t = performance.now(); g = separateCoplanar(g); fixMs += performance.now() - t; fixTris += g.idx ? g.idx.length / 3 : 0; } const m = { geo: g, id: meshes.length }; meshes.push(m); return m; }, texture: () => ({}), dataTexture: () => ({}) }, { get: (o, k) => (k in o ? o[k] : fake()) });
const { ALL_DEFS, getTrack } = await import(pathToFileURL(ROOT + '/src/sim/tracks.js')); await import(pathToFileURL(ROOT + '/src/render/courses/all.js'));
const { buildCourse } = await import(pathToFileURL(ROOT + '/src/render/courses/index.js'));
const arg = process.argv[2] || 'all', ids = arg === 'all' ? ALL_DEFS.map(d => d.id) : arg.split(',');
let total = 0;
for (const id of ids) {
  meshes.length = 0; fixMs = 0; fixTris = 0; let items;
  if (id === 'hangar') { const { buildHangar } = await import(pathToFileURL(ROOT + '/src/render/hangar.js')); items = buildHangar(gfx).items; }
  else items = buildCourse(gfx, getTrack(id)).items;
  const used = new Map(); for (const it of items) if (it.mesh && it.mesh.geo) { const s = it.scale ?? Math.max(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1); const u = used.get(it.mesh) || { tags: new Set(), s: 0, n: 0 }; u.tags.add(it.tag || it.prog || '?'); u.s = Math.max(u.s, s || 1); u.n++; used.set(it.mesh, u); }
  const rows = [];
  for (const [m, u] of used) { const g = m.geo; if (!g.pos || !g.idx || g.idx.length < 6) continue; const r = findFights(g, { gap: gap / u.s, minArea: 1e-4 / (u.s * u.s), top: 2, paint: PAINT }); if (r.pairs) rows.push({ tags: [...u.tags].join('/'), n: u.n, pairs: r.pairs, area: r.area * u.s * u.s, at: r.worst[0].at.map(x => +(x * u.s).toFixed(1)), gap: r.worst[0].gap * u.s, tris: g.idx.length / 3 }); }
  rows.sort((a, b) => b.area - a.area); total += rows.length;
  console.log(`${id}: ${used.size} meshes, ${rows.length} with fights` + (FIXED ? ` (after the fix; it took ${fixMs.toFixed(0)} ms for ${fixTris} triangles)` : '') + (rows.length ? '\n' + rows.slice(0, top).map(r => `   ${r.tags} x${r.n}: ${r.pairs} pairs, ${r.area.toFixed(3)} m2, gap ${(r.gap * 1000).toFixed(3)} mm, near ${r.at.join(',')} (${r.tris} tris)`).join('\n') : ''));
}
console.log(`${total} meshes with fights in all`);
