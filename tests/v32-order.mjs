// V32: courses are built when they are first needed, so in any order (V31 built every course at start, always in the same
// order). This builds the courses named, in the order given, in one Node process with a recording renderer (as
// tests/v31-fights.mjs does) and prints, per course, a hash of everything it hands the renderer: every item's mesh (its
// corners, normals, colours, materials, triangles), placement, programme and paint, and the course's sky and light. Two
// runs that build a course after different others must print the same hash for it.
// usage: node tests/v32-order.mjs id[,id...]   -> one line of JSON: { id: hash, ... }
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const fake = () => new Proxy(function () {}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : fake(), apply: () => fake() });
globalThis.document = { createElement: () => ({ width: 256, height: 256, getContext: () => fake() }) };
const gfx = new Proxy({ P: {}, cfg: { msaa: 4 }, w: 960, h: 540, mesh: g => ({ geo: g }), texture: () => ({}), dataTexture: () => ({}) }, { get: (o, k) => (k in o ? o[k] : fake()) });
const { getTrack } = await import(pathToFileURL(ROOT + '/src/sim/tracks.js')); await import(pathToFileURL(ROOT + '/src/render/courses/all.js'));
const { buildCourse } = await import(pathToFileURL(ROOT + '/src/render/courses/index.js'));
const geoHash = new WeakMap();
const hashGeo = g => { if (!g) return '-'; if (geoHash.has(g)) return geoHash.get(g); const h = createHash('sha256');
  for (const k of ['pos', 'nor', 'col', 'mat', 'idx']) { const a = g[k]; h.update(k); if (a && a.buffer) h.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); }
  const r = h.digest('hex').slice(0, 16); geoHash.set(g, r); return r; };
const plain = v => typeof v === 'number' ? +v.toFixed(6) : v && typeof v === 'object' && 'x' in v && 'y' in v && 'z' in v ? [v.x, v.y, v.z, v.w].filter(x => x !== undefined).map(plain) : Array.isArray(v) || ArrayBuffer.isView(v) ? Array.from(v, plain) : typeof v === 'string' || typeof v === 'boolean' || v == null ? v : undefined;
const out = {};
for (const id of process.argv[2].split(',')) {
  const c = buildCourse(gfx, getTrack(id)), h = createHash('sha256');
  for (const it of c.items) {
    const row = { mesh: it.mesh ? hashGeo(it.mesh.geo) : null, inst: it.mesh && it.mesh.geo && it.mesh.geo.inst ? hashGeo(it.mesh.geo.inst) : null };
    for (const k of ['prog', 'blend', 'layer', 'cast', 'cull', 'cullFront', 'color', 'pos', 'quat', 'scale', 'sx', 'sy', 'sz', 'opacity', 'intensity', 'mode', 'br', 'maxDist', 'fade', 'ds', 'stripe', 'rim']) if (it[k] !== undefined) row[k] = plain(it[k]);
    h.update(JSON.stringify(row));
  }
  const env = {}; for (const [k, v] of Object.entries(c.env || {})) if (!k.startsWith('_')) { const p = plain(v); if (p !== undefined) env[k] = p; }
  h.update(JSON.stringify(env)); out[id] = `${c.items.length}:${h.digest('hex').slice(0, 16)}`;
}
console.log(JSON.stringify(out));
