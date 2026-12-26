// V29: every course's scene built in V28's tree and in this one (Node, a recording renderer), item by item in order (each
// mesh's bytes and every other field): V29 changes only the ships, so all of them, the sixteen courses, the old Halo and
// the two special races, must be identical to V28's. (The ships themselves: tests/v29.test.js.)
// usage: node tests/v29-scenes.mjs V28_ROOT [courses]
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const OLD = process.argv[2], NEW = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
if (!OLD) { console.error('usage: node tests/v29-scenes.mjs V28_ROOT [courses]'); process.exit(2); }
const fake = () => new Proxy(function () {}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : fake(), apply: () => fake() });
globalThis.document = { createElement: () => ({ width: 256, height: 256, getContext: () => fake() }) };
const h = a => a && a.buffer ? createHash('sha256').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex').slice(0, 16) : JSON.stringify(a ?? null).slice(0, 40);
async function scene(root, id) {
  const { getTrack } = await import(pathToFileURL(root + '/src/sim/tracks.js')); await import(pathToFileURL(root + '/src/render/courses/all.js'));
  const { buildCourse } = await import(pathToFileURL(root + '/src/render/courses/index.js'));
  const gfx = new Proxy({ P: {}, cfg: {}, w: 960, h: 540, mesh: (g, n = 0) => ({ sig: [h(g.pos), h(g.nor), h(g.col), h(g.mat), h(g.idx), n].join(':') }), texture: () => ({}), dataTexture: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => ({ u: {} })) });
  const c = buildCourse(gfx, getTrack(id));
  return c.items.map(it => { const o = {}; for (const [k, v] of Object.entries(it)) { if (k === 'mesh') o.mesh = v && v.sig; else if (typeof v !== 'function' && k !== 'tex') o[k] = v; } return { tag: it.tag, sig: JSON.stringify(o) }; });
}
const EXPECT = {};
const { ALL_DEFS } = await import(pathToFileURL(NEW + '/src/sim/tracks.js'));
const ids = process.argv[3] ? process.argv[3].split(',') : ALL_DEFS.map(d => d.id);
let fails = 0;
for (const id of ids) {
  const A = await scene(OLD, id), B = await scene(NEW, id), E = EXPECT[id] || { differ: [] };
  let a = A, b = B, note = '';
  if (E.added) { const [tag, n] = E.added, nb = B.filter(x => x.tag === tag).length; if (nb !== n || A.some(x => x.tag === tag)) { fails++; console.log(`FAIL ${id}: ${nb} items tagged ${tag} (expected ${n})`); } b = B.filter(x => x.tag !== tag); note = ` + ${nb} new (${tag})`; }
  if (E.replaced) { const na = A.filter(x => x.tag === E.replaced).length, nb = B.filter(x => x.tag === E.replaced).length; if (na !== E.oldN || nb !== E.newN) { fails++; console.log(`FAIL ${id}: ${na} → ${nb} items tagged ${E.replaced}`); } a = A.filter(x => x.tag !== E.replaced); b = B.filter(x => x.tag !== E.replaced); note = ` (${na} item tagged ${E.replaced} replaced by ${nb})`; }
  if (a.length !== b.length) { fails++; console.log(`FAIL ${id}: ${a.length} items in V28, ${b.length} in V29`); continue; }
  const diff = []; for (let k = 0; k < a.length; k++) if (a[k].sig !== b[k].sig) diff.push(k);
  let ok = JSON.stringify(diff) === JSON.stringify(E.differ); if (E.tags && !diff.every(k => E.tags.includes(a[k].tag) && a[k].tag === b[k].tag)) ok = false; if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id}: ${a.length} items${note}; ${diff.length ? `differ: ${diff.map(k => `#${k} ${a[k].tag || JSON.parse(a[k].sig).prog || '?'}`).join(', ')}` : 'all identical to V28, in order'}${ok ? '' : ` (expected ${E.differ.length ? E.differ.join(', ') : 'none'})`}`);
}
console.log(fails ? `${fails} FAILED` : 'PASS: only the intended changes'); process.exit(fails ? 1 : 0);
