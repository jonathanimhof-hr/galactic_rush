// V27: every course's scene built in V26's tree and in this one (Node, a recording renderer), item by item in order (each
// mesh's bytes and every other field): only what V27 changed may differ, everything else must be identical.
//   Neon Spire: six new items (tag 'tunnelCap', the second tunnel's closure); nothing else changes;
//   Cryost: one new item (tag 'tunnel mouth', the bore from the cave mouth), and over that stretch the energy field and
//     the route guides are not drawn on the ice (items 116, 198 and 226 differ); nothing else changes;
//   the Battlecruiser: V25's plates round the hangars (one item tagged 'hull') replaced by the whole hull (two items
//     tagged 'hull'); nothing else changes.
// usage: node tests/v27-scenes.mjs V26_ROOT [courses]
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const OLD = process.argv[2], NEW = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
if (!OLD) { console.error('usage: node tests/v27-scenes.mjs V26_ROOT [courses]'); process.exit(2); }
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
const EXPECT = { spire: { added: ['tunnelCap', 6], differ: [] }, cryost: { added: ['tunnel mouth', 1], differ: [116, 198, 226] }, cruiser: { replaced: 'hull', oldN: 1, newN: 2, differ: [] } };
const { TRACK_DEFS } = await import(pathToFileURL(NEW + '/src/sim/tracks.js'));
const ids = process.argv[3] ? process.argv[3].split(',') : TRACK_DEFS.map(d => d.id);
let fails = 0;
for (const id of ids) {
  const A = await scene(OLD, id), B = await scene(NEW, id), E = EXPECT[id] || { differ: [] };
  let a = A, b = B, note = '';
  if (E.added) { const [tag, n] = E.added, nb = B.filter(x => x.tag === tag).length; if (nb !== n || A.some(x => x.tag === tag)) { fails++; console.log(`FAIL ${id}: ${nb} items tagged ${tag} (expected ${n})`); } b = B.filter(x => x.tag !== tag); note = ` + ${nb} new (${tag})`; }
  if (E.replaced) { const na = A.filter(x => x.tag === E.replaced).length, nb = B.filter(x => x.tag === E.replaced).length; if (na !== E.oldN || nb !== E.newN) { fails++; console.log(`FAIL ${id}: ${na} → ${nb} items tagged ${E.replaced}`); } a = A.filter(x => x.tag !== E.replaced); b = B.filter(x => x.tag !== E.replaced); note = ` (${na} item tagged ${E.replaced} replaced by ${nb})`; }
  if (a.length !== b.length) { fails++; console.log(`FAIL ${id}: ${a.length} items in V26, ${b.length} in V27 besides the expected changes`); continue; }
  const diff = []; for (let k = 0; k < a.length; k++) if (a[k].sig !== b[k].sig) diff.push(k);
  const ok = JSON.stringify(diff) === JSON.stringify(E.differ); if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id}: ${a.length} items${note}; ${diff.length ? `differ: ${diff.map(k => `#${k} ${a[k].tag || JSON.parse(a[k].sig).prog || '?'}`).join(', ')}` : 'all identical to V26, in order'}${ok ? '' : ` (expected ${E.differ.length ? E.differ.join(', ') : 'none'})`}`);
}
console.log(fails ? `${fails} FAILED` : 'PASS: only the intended changes'); process.exit(fails ? 1 : 0);
