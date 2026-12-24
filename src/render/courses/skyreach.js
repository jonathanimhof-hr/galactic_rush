// GALACTIC RUSH V18 — Skyreach, the world of floating islands. The course leaves Skyreach Harbour on a meadow island,
// leaps across the open sky to a rainforest island, dives off its edge beside its waterfalls and under the Hanging Isle,
// weaves through a forest of stone pillars rising from the clouds, spirals up round the Spindle onto the highland isle
// (pines, a lake, snow on its peak), leaps down to the red mesa, plunges past its cliffs to the cloud sea, skims it
// between floating rocks and climbs back to the harbour. Every solid thing inside the racing corridor is drawn exactly
// where it collides (the course data's obstacles, src/sim/tracks-v18.js; drawn in skyparts.js); nothing else reaches
// into the corridor: every island, pillar and rock is shaped round the corridor's envelope (fix() below) and checked
// against it (tests/v18-skyreach-audit.mjs). The islands and pillars are built by skykit.js, their trees by skyflora.js.
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo } from '../geo.js';
import { P, hexField, gates, pickups, routeGuides, planetItems, v3 } from './common.js';
import { Frustum } from '../lod.js';
import { ensurePrograms, Clearance, domeGeo, fbm2, ridged2 } from './v9kit.js';
import { ensureV10Programs } from './v10kit.js';
import { ensureEdenPrograms } from './edenkit.js';
import { ensureSkyPrograms, islandMesh, pillarMesh, Raw } from './skykit.js';
import { buildTrees } from './skyflora.js';
import { buildSkyParts } from './skyparts.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
export const CLOUD_Y = -413; // the sea of cloud: its troughs (its billows rise up to 40 m above); V20: 198 m lower, under the lower course

// the biomes: the ground's program and colours, the rock of the cliffs and undersides
const BIOME = {
  meadow: { prog: 'e16ground', tint: [0.3, 0.45, 0.13], rock: [0.5, 0.47, 0.42], moss: 0.6, strata: 0.8, hills: 22 },
  jungle: { prog: 'e16ground', tint: [0.15, 0.34, 0.08], rock: [0.36, 0.37, 0.33], moss: 1, strata: 0.6, hills: 30 },
  alpine: { prog: 'e16ground', tint: [0.3, 0.42, 0.15], rock: [0.55, 0.55, 0.56], moss: 0.35, strata: 0.5, hills: 40 },
  mesa: { prog: 'c18sand', tint: [1, 1, 1], rock: [0.68, 0.34, 0.18], moss: 0.05, strata: 1, hills: 10 },
  forest: { prog: 'e16ground', tint: [0.22, 0.38, 0.11], rock: [0.46, 0.41, 0.35], moss: 0.8, strata: 0.7, hills: 26 },
  karst: { prog: 'e16ground', tint: [0.24, 0.38, 0.11], rock: [0.52, 0.5, 0.45], moss: 0.7, strata: 0.6, hills: 6 },
};

export function buildSkyreach(gfx, t) {
  ensurePrograms(gfx); ensureV10Programs(gfx); ensureEdenPrograms(gfx); ensureSkyPrograms(gfx);
  const rng = makeRng(t.def.seed * 37 + 11), R = () => rng(), items = [], late = [], N = t.N, clear = new Clearance(t);
  const okS = (p, r, m = 4) => clear.sphere(p, r, m);
  const tagOf = new Array(N); for (const [tag, ids] of t.tags) for (const i of ids) tagOf[i] = tag;
  const at = tag => t.tags.get(tag) || [];
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9; for (let i = 0; i < N; i++) { const p = t.pos[i]; minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;

  // ---------------------------------------------------------------- the corridor's envelope: for every 8 m cell in plan,
  // the bands of height the scenery must stay out of: from below the corridor's floor (ground may rise beside it, 0.55 m
  // per metre beyond its side) to above its roof (rock may hang lower further out, 0.9 m per metre)
  const G = 8, X0 = Math.floor((minX - 1100) / G) * G, Z0 = Math.floor((minZ - 1100) / G) * G, NX = Math.ceil((maxX + 1100 - X0) / G) + 1, NZ = Math.ceil((maxZ + 1100 - Z0) / G) + 1;
  const BAND = new Map(), lowOf = new Float32Array(N), ceilOf = new Float32Array(N);
  for (let i = 0; i < N; i++) { const p = t.pos[i], T = t.tan[i], th = Math.hypot(T.x, T.z) || 1, tx = T.x / th, tz = T.z / th, w = t.w[i], h = t.h[i], b = t.bank[i], cb = Math.cos(b), sb = Math.abs(Math.sin(b));
    const low = p.y - h * cb - w * sb - 4, ceil = p.y + h * cb + w * sb + 7; lowOf[i] = low; ceilOf[i] = ceil;
    const reach = w + 10 + (ceil - low) / 1.45 + 2, a0 = Math.max(0, Math.floor((p.x - reach - X0) / G)), a1 = Math.min(NX - 1, Math.ceil((p.x + reach - X0) / G)), b0 = Math.max(0, Math.floor((p.z - reach - Z0) / G)), b1 = Math.min(NZ - 1, Math.ceil((p.z + reach - Z0) / G));
    const slab = 6 + Math.abs(T.y) / th * h;
    for (let bb = b0; bb <= b1; bb++) for (let aa = a0; aa <= a1; aa++) { const dx = X0 + aa * G - p.x, dz = Z0 + bb * G - p.z, al = dx * tx + dz * tz; if (Math.abs(al) > slab) continue;
      const dl = Math.abs(dx * tz - dz * tx), e = Math.max(0, dl - w - 10), lo = low + e * 0.55, hi = ceil - e * 0.9; if (lo >= hi) continue;
      const k = bb * NX + aa; let a = BAND.get(k); if (!a) BAND.set(k, a = []); a.push(lo, hi); } }
  for (const [k, a] of BAND) { const pr = []; for (let q = 0; q < a.length; q += 2) pr.push([a[q], a[q + 1]]); pr.sort((u, v) => u[0] - v[0]); const m = [];
    for (const b of pr) { const l = m[m.length - 1]; if (l && b[0] <= l[1]) l[1] = Math.max(l[1], b[1]); else m.push(b.slice()); } BAND.set(k, m); }
  const bandsAt = (x, z) => { const fa = (x - X0) / G, fb = (z - Z0) / G, a = Math.floor(fa), b = Math.floor(fb), out = [];
    for (const [da, db] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = BAND.get((b + db) * NX + a + da); if (q) out.push(...q); } return out.length ? out : null; };
  // move a vertex out of the envelope: ground down below it, rock to the nearer of its edges (prefer: 'down' or 'up')
  const fix = (x, y, z, part, prefer) => { const bs = bandsAt(x, z); if (!bs) return null; let moved = false;
    for (let it = 0; it < 6; it++) { let hit = false; for (const [lo, hi] of bs) if (y > lo && y < hi) { hit = true; moved = true; y = part === 'top' || prefer === 'down' ? lo - 0.2 : prefer === 'up' ? hi + 0.2 : (hi - y < y - lo ? hi + 0.2 : lo - 0.2); } if (!hit) break; }
    return moved ? y : null; };
  const W = { t, okS, fix, bandsAt, at, tagOf, lowOf, ceilOf, R, rng };

  // ---------------------------------------------------------------- the islands
  // Each island is shaped round its stretch of the course: its outline reaches beyond the corridor's sides there (the
  // samples it carries), stops at the lip where a leap leaves it, and keeps clear of the parts of the course that pass
  // near it at its height; its ground follows the course (just under the corridor's floor, rising away from it into the
  // island's own hills); the corridor's envelope is cut out of whatever is left.
  const islands = [];
  // the islands far out are merged into one mesh per 3 km square of the map (and per program)
  const FG = new Map(), farGroup = (x, z, prog, tag) => { const k = `${Math.floor(x / 3000)},${Math.floor(z / 3000)},${prog},${tag}`; let g = FG.get(k); if (!g) FG.set(k, g = { raw: new Raw(), prog, tag }); return g.raw; };
  const outline = (o, NA) => {
    const Rs = new Float32Array(NA); for (let j = 0; j < NA; j++) Rs[j] = o.base(j / NA * Math.PI * 2);
    const disc = (i, W0, inc) => { const p = t.pos[i], dx = p.x - o.cx, dz = p.z - o.cz, d = Math.hypot(dx, dz), a0 = Math.atan2(dz, dx);
      for (let j = 0; j < NA; j++) { let da = j / NA * Math.PI * 2 - a0; da = Math.atan2(Math.sin(da), Math.cos(da)); const s = d * Math.sin(da); if (Math.abs(s) >= W0 || Math.cos(da) < 0 && d > W0) continue;
        const c = d * Math.cos(da), q = Math.sqrt(W0 * W0 - s * s); if (inc) Rs[j] = Math.max(Rs[j], c + q); else Rs[j] = Math.min(Rs[j], Math.max(4, c - q)); } };
    for (const i of o.incl) disc(i, t.w[i] + (o.margin ?? 28), true);
    // smooth (circular), then cut back from the corridor where the course passes by
    for (let pass = 0; pass < 3; pass++) { const c = Rs.slice(); for (let j = 0; j < NA; j++) Rs[j] = (c[(j - 1 + NA) % NA] + 2 * c[j] + c[(j + 1) % NA]) / 4; for (const i of o.incl) disc(i, t.w[i] + (o.margin ?? 28) - 4, true); }
    for (const [i, W0] of o.excl) disc(i, W0, false);
    return j => Rs[((Math.round(j) % NA) + NA) % NA];
  };
  // the course samples an island carries, and the ones it must keep clear of (with their clearance radius)
  const nearSamples = (o, ids, skip) => { const out = []; const set = new Set(ids); const top = o.topY + 20, bot = o.topY - o.depthMax - 10;
    for (let i = 0; i < N; i += 2) { if (set.has(i) || skip(i)) continue; const p = t.pos[i], d = Math.hypot(p.x - o.cx, p.z - o.cz); if (d > o.rMax + t.w[i] + 60) continue;
      if (ceilOf[i] < bot || lowOf[i] > top) continue; out.push([i, t.w[i] + 34]); } return out; };
  const nearestOf = (ids, x, z) => { let best = 1e18, bi = ids[0]; for (const i of ids) { const p = t.pos[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; bi = i; } } return [bi, Math.sqrt(best)]; };

  function makeIsland(o) {
    const B = BIOME[o.biome], NA = o.na ?? 240, seed = o.seed ?? islands.length + 1, ids = o.carry || [], sub = ids.filter((_, k) => k % 3 === 0);
    const hill = (x, z) => B.hills * (o.hillK ?? 1) * (fbm2(x / 260, z / 260, seed, 4) - 0.35) * 1.6 + (o.extra ? o.extra(x, z) : 0);
    // the ground: just under the corridor's floor near the course, the island's hills further away
    o.top = (x, z) => { if (!sub.length) return o.topY + hill(x, z);
      const [i, d] = nearestOf(sub, x, z), floor = lowOf[i] + 3.2, away = smooth(o.flatW ?? 30, (o.flatW ?? 30) + 170, d - t.w[i]);
      return floor + (hill(x, z) + (o.bankK ?? 0.12) * Math.max(0, d - t.w[i] - 8)) * away + (o.extra && !away ? 0 : 0); };
    const R0 = j => o.Rof(j / NA * Math.PI * 2);
    const Rf = outline({ cx: o.cx, cz: o.cz, base: a => o.Rof(a), incl: ids.filter((_, k) => k % 2 === 0 && k >= (o.inclFrom ?? 0) && k < ids.length - (o.inclCut ?? 0)), excl: o.excl || [], margin: o.margin }, NA);
    const im = islandMesh({ cx: o.cx, cz: o.cz, na: NA, rings: o.rings ?? 44, layers: o.layers ?? 34, seed, R: a => Rf(a / (Math.PI * 2) * NA), depth: a => o.depthMax * (0.72 + 0.28 * fbm2(a * 1.7 + seed, seed, seed + 2, 3)) * (o.depthK ? o.depthK(a) : 1),
      top: o.top, rimDrop: o.rimDrop ?? 5, rim: 12, cliff: o.cliff ?? 0.13, taper: o.taper ?? 0.62,
      fix: (x, y, z, part) => fix(x, y, z, part, o.prefer),
      groundAttr: (x, z, y, toRim, u) => o.ground(x, z, y, toRim, u),
      rockAttr: (x, y, z, v) => { const n = fbm2(x / 90, z / 90 + y / 70, seed + 11, 2); return { c: B.rock.map(c => c * (0.88 + 0.24 * n)), m: [B.strata, B.moss * (1 - v * 0.6), o.wet ? o.wet(x, y, z) : 0, Math.min(1, v * 1.3)] }; } });
    const isl = { ...o, ...im, B, seed };
    // the meshes, in chunks by angle so that each can be culled
    const add = (raw, prog, tag) => { if (!o.name) { farGroup(o.cx, o.cz, prog, tag).append(raw); return; } const b = raw.bounds(); items.push({ mesh: raw.mesh(gfx), prog, visible: true, cast: true, bs: b, tag, uniforms: o.uniforms }); };
    add(im.top, B.prog, o.name ? 'land' : 'far land'); add(im.under, 'c18rock', o.name ? 'rock' : 'far rock');
    islands.push(isl); return isl;
  }
  // the ground's colour and material for the e16ground and c18sand programs
  const groundE = (tint, opt = {}) => (x, z, y, toRim, u) => { const n = fbm2(x / 70, z / 70, 21, 3), m = fbm2(x / 300, z / 300, 23, 2);
    const tt = tint.map((c, k) => c * (0.85 + 0.3 * n) * (k === 1 ? 0.95 + 0.1 * m : 1));
    const snow = opt.snow ? smooth(opt.snow, opt.snow + 40, y + (n - 0.5) * 30) : 0, rock = clamp((toRim < 14 ? 0.5 * (1 - toRim / 14) : 0) + (opt.rock ? opt.rock(x, z, y) : 0), 0, 1);
    return { c: [...tt, 1], m: [snow, 0, opt.lu ? opt.lu(x, z, y) : 0, rock] }; };
  const groundS = () => (x, z, y, toRim) => { const n = fbm2(x / 60, z / 60, 31, 3), m = fbm2(x / 220, z / 220, 33, 2);
    return { c: [0.95 + 0.1 * n, 0.92 + 0.12 * m, 0.9 + 0.1 * n, 1], m: [toRim < 12 ? 0.6 * (1 - toRim / 12) : 0, 0.5 + 0.5 * m, smooth(0.55, 0.7, m) * 0.8, smooth(0.45, 0.65, n) * 0.6] }; };

  // the course's sections
  const S = tag => at(tag), cut = (ids, a, b) => ids.slice(Math.floor(a * ids.length), Math.ceil(b * ids.length));
  const centre = (ids, ox = 0, oz = 0) => { let x = 0, z = 0; for (const i of ids) { x += t.pos[i].x; z += t.pos[i].z; } return [x / ids.length + ox, z / ids.length + oz]; };
  const lobe = (r0, k, seed) => a => r0 * (0.78 + 0.44 * fbm2(Math.cos(a) * 1.3 + seed, Math.sin(a) * 1.3, seed, 3)) * (k ? k(a) : 1);
  const ax = (a, ang, width) => Math.exp(-((Math.atan2(Math.sin(a - ang), Math.cos(a - ang))) ** 2) / (2 * width * width)); // a bump in the outline toward angle ang

  // Harbour Isle: the start, the meadow and the final climb's last part; a long island of meadow and low hills, the
  // harbour on its western shore
  { const carry = [...cut(S('rise'), 0.86, 1), ...S('final'), ...S('start'), ...S('meadow')], [x, z] = centre(carry, -150, 0);
    W.harbour = makeIsland({ name: 'harbour', biome: 'meadow', cx: x, cz: z, carry, inclCut: 9, inclFrom: 0, topY: 214, depthMax: 330, rMax: 900,
      Rof: lobe(240, a => 1 + 0.8 * ax(a, Math.PI, 0.6) + 1.4 * ax(a, Math.PI / 2, 0.25) + 1.4 * ax(a, -Math.PI / 2, 0.25), 3), seed: 3, hillK: 1,
      ground: groundE(BIOME.meadow.tint, { lu: (x2, z2) => W.harbourLU ? W.harbourLU(x2, z2) : 0 }) }); }
  // the Verdant Isle: rainforest; the course lands on it from the first leap and leaves it over its northern edge
  { const carry = [...S('jungle')], [x, z] = centre(carry, -120, 0);
    W.jungle = makeIsland({ name: 'jungle', biome: 'jungle', cx: x, cz: z, carry, inclCut: 8, inclFrom: 2, topY: 160, depthMax: 300, rMax: 700,
      Rof: lobe(230, a => 1 + 0.9 * ax(a, Math.PI, 0.7), 7), seed: 7, hillK: 1.2, wet: (x2, y2, z2) => 0,
      ground: groundE(BIOME.jungle.tint, { rock: (x2, z2, y2) => 0 }) }); }
  // the Hanging Isle: a forested island the course flies under
  { const ids = S('under'), [x, z] = centre(ids, -60, 30);
    W.hanging = makeIsland({ name: 'hanging', biome: 'forest', cx: x, cz: z, carry: [], topY: 20, depthMax: 150, rMax: 600, prefer: 'up', // V20: 130 m lower, over the lower dive
      Rof: lobe(260, null, 11), seed: 11, hillK: 1, excl: nearSamples({ cx: x, cz: z, topY: 20, depthMax: 150, rMax: 600 }, ids, i => tagOf[i] === 'under'),
      ground: groundE(BIOME.forest.tint) }); }
  // the highland isle: the course climbs onto it from the Spindle and leaves it by the second leap; pines, a lake, a peak
  { const carry = [...cut(S('spiral'), 0.9, 1), ...S('alpine')], [x, z] = centre(carry, 160, 0);
    const peak = [x + 330, z + 120];
    W.alpine = makeIsland({ name: 'alpine', biome: 'alpine', cx: x, cz: z, carry, inclCut: 8, inclFrom: 4, topY: 590, depthMax: 380, rMax: 900, // V20: 170 m higher
      Rof: lobe(260, a => 1 + 1.0 * ax(a, 0.3, 0.7), 13), seed: 13, hillK: 1.1,
      extra: (x2, z2) => { const d = Math.hypot(x2 - peak[0], z2 - peak[1]); return 260 * Math.exp(-(d * d) / (2 * 150 * 150)) * (0.75 + 0.5 * ridged2(x2 / 120, z2 / 120, 5, 3)); },
      excl: [], ground: groundE(BIOME.alpine.tint, { snow: 690, rock: (x2, z2, y2) => smooth(650, 730, y2) * 0.6 }) });
    W.peak = peak; }
  // the red mesa: desert; the course lands on it from the second leap and dives off its southern edge
  { const carry = [...S('mesa')], [x, z] = centre(carry, 150, 0);
    W.mesa = makeIsland({ name: 'mesa', biome: 'mesa', cx: x, cz: z, carry, inclCut: 8, inclFrom: 2, topY: 532, depthMax: 340, rMax: 800, cliff: 0.3, taper: 0.5, rimDrop: 2, // V20: 162 m higher
      Rof: lobe(250, a => 1 + 0.9 * ax(a, 0, 0.7), 17), seed: 17, hillK: 1, flatW: 20,
      extra: (x2, z2) => 40 * smooth(0.62, 0.7, fbm2(x2 / 160, z2 / 160, 19, 3)), // buttes
      ground: groundS() }); }

  // ---------------------------------------------------------------- stone pillars: the stone forest round the course
  // under the Hanging Isle and beyond it, the Spindle in the middle of the climb, more of them out in the clouds
  const pillars = [];
  const rockA = (col, strata = 0.7, moss = 0.6) => (x, y, z, u) => { const n = fbm2(x / 70, y / 50 + z / 70, 41, 2); return { c: col.map(c => c * (0.82 + 0.36 * n)), m: [strata, moss, 0, 0.28 + smooth(0.15, 0, u) * 0.5] }; };
  const capA = tint => (x, y, z, u) => ({ c: [...tint.map(c => c * (0.85 + 0.3 * fbm2(x / 30, z / 30, 43, 2))), 1], m: [0, 0, 0, smooth(0.6, 1, u) * 0.8] });
  // pillars are merged into one mesh per 700 m square of the map (and per program), so that a hundred pillars cost a
  // handful of draw calls and are still culled by area
  const PG = new Map(), pgroup = (x, z, prog, tag) => { const k = `${Math.floor(x / 700)},${Math.floor(z / 700)},${prog},${tag}`; let g = PG.get(k); if (!g) PG.set(k, g = { raw: new Raw(), prog, tag }); return g.raw; };
  const addPillar = (o, tag) => { const pm = pillarMesh(o);
    pgroup(o.x, o.z, 'c18rock', tag).append(pm.rock); pgroup(o.x, o.z, o.capProg || 'e16ground', tag === 'rock' ? 'land' : 'far land').append(pm.cap);
    pillars.push({ x: o.x + (o.lean ? o.lean[0] * (o.y1 - o.y0) : 0), z: o.z + (o.lean ? o.lean[1] * (o.y1 - o.y0) : 0), top: o.y1, r: o.r(1), surf: pm.surf, near: tag === 'rock' }); return pm; };
  // a pillar is kept where its whole height stays clear of the corridor's envelope (its radius plus 8 m)
  const pillarOK = (x, z, r, y0, y1) => { for (let y = y0; y <= y1; y += Math.max(6, r)) if (!okS(v3(x, y, z), r * 1.2, 8)) return false; return true; };
  { // the Spindle: the centre of the climb's arc
    const sp = S('spiral'); let sx = 0, sz = 0; for (const i of sp) { const p = t.pos[i], B = t.bin[i]; sx += p.x - B.x * 330; sz += p.z - B.z * 330; } sx /= sp.length; sz /= sp.length; W.spindle = [sx, sz];
    addPillar({ x: sx, z: sz, y0: CLOUD_Y - 80, y1: 700, na: 96, dy: 9, seed: 5, r: u => 205 - 40 * u + 25 * Math.sin(u * 7), rockAttr: rockA([0.44, 0.42, 0.37], 0.8, 0.9), capAttr: capA([0.24, 0.38, 0.11]) }, 'rock'); }
  { // the stone forest
    const sf = [...S('under'), ...S('stone'), ...cut(S('spiral'), 0, 0.3)];
    let placed = 0;
    for (let k = 0; k < 900 && placed < 46; k++) { const i = sf[Math.floor(R() * sf.length)], p = t.pos[i], B = t.bin[i], side = R() < 0.5 ? -1 : 1, d = t.w[i] + 40 + Math.pow(R(), 1.6) * 520, x = p.x + B.x * d * side + (R() - 0.5) * 60, z = p.z + B.z * d * side + (R() - 0.5) * 60;
      if (Math.hypot(x - W.spindle[0], z - W.spindle[1]) < 330) continue;
      const r0 = 16 + Math.pow(R(), 1.5) * 50, top = -195 + Math.pow(R(), 0.8) * 480; // V20: round the lower stone forest
      if (islands.some(il => il.toRim(x, z) > -r0 - 30)) continue;
      if (pillars.some(q => Math.hypot(q.x - x, q.z - z) < q.r + r0 + 30)) continue;
      if (!pillarOK(x, z, r0 * 1.15, CLOUD_Y - 40, top + 10)) continue;
      const pm = addPillar({ x, z, y0: CLOUD_Y - 60, y1: top, na: 40, dy: 10, seed: 20 + k, r: u => r0 * (1.15 - 0.3 * u + 0.12 * Math.sin(u * 9 + k)), lean: [(R() - 0.5) * 0.03, (R() - 0.5) * 0.03], rockAttr: rockA([0.46, 0.44, 0.39], 0.8, 0.9), capAttr: capA([0.24, 0.38, 0.11]) }, 'rock');
      void pm; placed++; }
    W.stonePillars = placed; }
  { // the mesa's buttes and hoodoos: towers of red sandstone standing on it, away from the course
    const m = W.mesa; let placed = 0;
    for (let k = 0; k < 400 && placed < 16; k++) { const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 300, x = m.cx + Math.cos(a) * d, z = m.cz + Math.sin(a) * d, g = m.hAt(x, z); if (g == null || m.toRim(x, z) < 30) continue;
      const r0 = 6 + Math.pow(R(), 1.5) * 22, H = 18 + R() * 50;
      if (pillars.some(q => Math.hypot(q.x - x, q.z - z) < q.r + r0 + 15) || !pillarOK(x, z, r0 * 1.3, g - 4, g + H + 4)) continue;
      addPillar({ x, z, y0: g - 6, y1: g + H, na: 28, dy: 4, seed: 600 + k, r: u => r0 * (1.1 - 0.25 * u + (u > 0.82 ? 0.25 : 0)), rockAttr: rockA([0.62, 0.31, 0.16], 1, 0.05), capProg: 'c18sand', capAttr: () => ({ c: [1, 1, 1, 1], m: [0.6, 0.3, 0.2, 0.2] }) }, 'rock'); placed++; }
    W.buttes = placed; }
  { // pillars and spires further out, in the clouds
    let placed = 0;
    for (let k = 0; k < 400 && placed < 40; k++) { const a = R() * Math.PI * 2, d = 900 + R() * 4200, x = cx + Math.cos(a) * d * 0.8, z = cz + Math.sin(a) * d * 1.1, r0 = 25 + Math.pow(R(), 1.4) * 110, top = -240 + Math.pow(R(), 0.9) * 950; // V20: from the lower cloud sea
      if (islands.some(il => il.toRim(x, z) > -r0 - 60) || pillars.some(q => Math.hypot(q.x - x, q.z - z) < q.r + r0 + 60)) continue;
      if (!pillarOK(x, z, r0 * 1.2, CLOUD_Y, top + 10)) continue;
      addPillar({ x, z, y0: CLOUD_Y - 40, y1: top, na: 28, dy: 18, seed: 300 + k, r: u => r0 * (1.15 - 0.3 * u + 0.1 * Math.sin(u * 3 + k)), rockAttr: rockA(R() < 0.3 ? [0.58, 0.33, 0.2] : [0.53, 0.51, 0.46], 0.8, 0.9), capAttr: capA([0.24, 0.38, 0.11]) }, 'far rock'); placed++; } }

  for (const g of PG.values()) if (!g.raw.empty) items.push({ mesh: g.raw.mesh(gfx), prog: g.prog, visible: true, cast: true, bs: g.raw.bounds(), tag: g.tag });

  // ---------------------------------------------------------------- islands far out: the world goes on in every direction
  { const kinds = ['meadow', 'forest', 'alpine', 'mesa', 'jungle', 'karst']; let placed = 0;
    for (let k = 0; k < 300 && placed < 26; k++) { const a = R() * Math.PI * 2, d = 1400 + Math.pow(R(), 0.7) * 6500, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d * 1.2, r0 = 70 + Math.pow(R(), 1.3) * 520, y = -240 + R() * 1000; // V20: over the greater span of heights
      if (islands.some(il => Math.hypot(il.cx - x, il.cz - z) < (il.rMax ?? 600) * 0.6 + r0 + 120) || pillars.some(q => Math.hypot(q.x - x, q.z - z) < q.r + r0 + 60)) continue;
      let ok = true; for (let i = 0; i < N && ok; i += 6) { const p = t.pos[i]; if (Math.hypot(p.x - x, p.z - z) < r0 * 1.5 + 200) ok = false; } if (!ok) continue;
      const biome = kinds[Math.floor(R() * kinds.length)], Bk = BIOME[biome];
      makeIsland({ biome, cx: x, cz: z, carry: [], topY: y, depthMax: r0 * (0.8 + R() * 0.6), rMax: r0 * 1.6, na: 48, rings: 10, layers: 12, Rof: lobe(r0, null, 40 + k), seed: 40 + k, hillK: 0.8 + R() * 0.8,
        extra: biome === 'alpine' ? (x2, z2) => 0.5 * r0 * Math.exp(-((x2 - x) ** 2 + (z2 - z) ** 2) / (2 * (0.4 * r0) ** 2)) : null,
        ground: biome === 'mesa' ? groundS() : groundE(Bk.tint, { snow: biome === 'alpine' ? y + 0.3 * r0 : 0 }) });
      placed++; }
    W.farIslands = placed;
    for (const g of FG.values()) if (!g.raw.empty) items.push({ mesh: g.raw.mesh(gfx), prog: g.prog, visible: true, cast: true, bs: g.raw.bounds(), tag: g.tag }); }

  // ---------------------------------------------------------------- the sea of cloud, and the depth under it
  const billow = (x, z) => { const f = fbm2(x / 520, z / 520, 61, 4), g = fbm2(x / 170, z / 170, 63, 3), b = smooth(0.3, 0.78, f * 0.75 + g * 0.35); return Math.pow(b, 0.8); };
  W.billow = billow; W.cloudTop = CLOUD_Y + 40;
  { const g = new Geo(), RN = 5200, n = 170, RR = 22000, rows = [], SC = { uCloudSea: [0.0016, 2.2, 0, 0] };
    for (let j = 0; j <= n; j++) { const row = []; for (let i = 0; i <= n; i++) { const x = cx - RN + 2 * RN * i / n, z = cz - RN + 2 * RN * j / n, edge = 1 - smooth(0.82, 1, Math.max(Math.abs(i / n - 0.5), Math.abs(j / n - 0.5)) * 2), b = billow(x, z) * edge;
        g.M = [0, 0, 0, 0]; row.push(g.raw(v3(x, CLOUD_Y + 40 * b, z), v3(0, 1, 0), [1 - b, 1, 1, 1])); } rows.push(row); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g.quad(rows[j][i], rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1]);
    // smooth normals from the heights
    { const L = n + 1; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const k = j * L + i, y = q => g.p[q * 3 + 1], hx = y(j * L + Math.min(n, i + 1)) - y(j * L + Math.max(0, i - 1)), hz = y(Math.min(n, j + 1) * L + i) - y(Math.max(0, j - 1) * L + i), d = 2 * 2 * RN / n, l = Math.hypot(hx, d, hz);
      g.n[k * 3] = -hx / l; g.n[k * 3 + 1] = d / l; g.n[k * 3 + 2] = -hz / l; } }
    items.push({ mesh: gfx.mesh(g.build()), prog: 'c18cloud', uniforms: SC, visible: true, tag: 'cloud sea' });
    // beyond: the same sea, flat, out to the horizon (just below the near sea's edge)
    const f = new Geo(), m = 24, fr = []; for (let j = 0; j <= m; j++) { const row = []; for (let i = 0; i <= m; i++) { const x = cx - RR + 2 * RR * i / m, z = cz - RR + 2 * RR * j / m; f.M = [0, 0, 0, 0]; row.push(f.raw(v3(x, CLOUD_Y - 2, z), v3(0, 1, 0), [0.6, 1, 1, 1])); } fr.push(row); }
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) f.quad(fr[j][i], fr[j + 1][i], fr[j + 1][i + 1], fr[j][i + 1]);
    items.push({ mesh: gfx.mesh(f.build()), prog: 'c18cloud', uniforms: SC, visible: true, tag: 'cloud sea' }); }

  // ---------------------------------------------------------------- trees, waterfalls, the harbour and the obstacles
  const trees = [];
  const plant = (isl, n, pick) => { for (let k = 0; k < n; k++) { const a = R() * Math.PI * 2, u = Math.sqrt(R()), j = Math.round(a / (Math.PI * 2) * isl.NA) % isl.NA, r = isl.Rs[j] * u * 0.97, x = isl.cx + Math.cos(a) * r, z = isl.cz + Math.sin(a) * r;
      const fy = isl.hAt(x, z); if (fy == null || isl.toRim(x, z) < 6) continue; const tr = pick(x, z, fy); if (!tr) continue;
      const H = tr.H, cr = tr.cr, kind = tr.kind, top = fy + H, c = kind === 1 || kind === 2 ? v3(x, fy + H * 0.5, z) : v3(x, fy + H - cr * 0.75, z), rr = kind === 1 || kind === 2 ? Math.max(cr, H * 0.5) : cr;
      if (!okS(c, rr, 3) || !okS(v3(x, (fy + top) / 2, z), Math.max(1.5, cr * 0.25), 3) || !okS(v3(x, fy + 2, z), 2, 2)) continue;
      trees.push({ kind, x, z, fy, H, cr, col: tr.col, v: R() < 0.5 ? 0 : 1, rot: R() * 6.283, tr: (0.35 + H * 0.022) * (0.8 + 0.4 * R()) * (tr.trK ?? 1), near: false }); } };
  W.plant = plant; W.trees = trees; W.islands = islands; W.pillars = pillars;
  const parts = buildSkyParts(gfx, t, W, items);
  // the near band casts shadows
  for (const tr of trees) { let d = 1e9; for (let i = 0; i < N; i += 8) { const p = t.pos[i]; d = Math.min(d, (p.x - tr.x) ** 2 + (p.z - tr.z) ** 2); } tr.near = d < 300 * 300; }
  const flora = buildTrees(gfx, trees, items);

  // ---------------------------------------------------------------- the course kit: energy walls, gates, pickups, route lights
  const hex = hexField(gfx, t, () => true, [0.55, 0.9, 1]);
  const gt = gates(gfx, t), pk = pickups(gfx, t), rg = routeGuides(gfx, t, { colL: [1, 0.7, 0.3], colR: [0.45, 0.85, 1], corners: () => [0, 1, 2, 3], open: () => true });
  items.push(...hex.items, ...gt.items, ...pk.items, ...rg.items);

  // ---------------------------------------------------------------- the sky: a high sun, cumulus above, a pale moon
  const U = { uCloud: [2200, 0.00028, 0.3, 0.0], uWind: [0.0016, 0.0006, 0], uFlash: [0, 0, 0, 1], uCloudLo: [0.78, 0.82, 0.9], uCloudHi: [1.9, 1.85, 1.75], uGlow: [0.02, 0.02, 0.03], uCloud2: [1300, 0.0004, 0, 0], uWind2: [0, 0, 0], uScud: [0, 0, 0] };
  const domeIt = { mesh: gfx.mesh(domeGeo(64, 18).build()), prog: 'v9cloud', pos: new Vec3(), quat: new Quat(), scale: 26000, uniforms: U, blend: 'normal', layer: -1, visible: true }; items.push(domeIt);
  const env = { sunDir: v3(0.42, 0.58, -0.7).normalize(), sunCol: [3.15, 2.95, 2.65], fogCol: [0.63, 0.74, 0.9], fog: 0.00021, fogH: [CLOUD_Y, 560], sky: 'atmo', zen: [0.05, 0.17, 0.48], hor: [0.62, 0.74, 0.9],
    dirt: 0.2, streak: 0.35, flare: 0.75, envInt: 1.05, expo: 0.84, shafts: 0.4, reverb: 'open', nebA: [0.3, 0.4, 0.6], nebB: [0.4, 0.5, 0.7], nebC: [0.9, 0.95, 1], base: [0.02, 0.03, 0.05], neb: 0, seed: 8.1, sat: 1.06, lift: [0.004, 0.006, 0.01], gain: [1.0, 1.0, 1.02],
    planet: { dir: v3(-0.55, 0.32, 0.77), dist: 34000, r: 1700, type: 2, tilt: 14, bright: 0.45, a: [0.86, 0.86, 0.88], b: [0.66, 0.67, 0.7], c: [0.95, 0.96, 0.98], atmo: [0.7, 0.8, 1] } };
  items.push(...planetItems(gfx, env, t.def.seed));
  items.push(...late);

  // ---------------------------------------------------------------- the course's parts, named on the first lap
  const notes = [['meadow', 'Skyreach Harbour'], ['leap1', 'The First Leap'], ['jungle', 'The Verdant Isle'], ['plunge', 'Over the Falls'], ['under', 'Under the Hanging Isle'], ['stone', 'The Stone Forest'], ['spiral', 'Round the Spindle'],
    ['alpine', 'The Highland Isle'], ['leap2', 'The Great Leap'], ['mesa', 'The Red Mesa'], ['drop', 'The Long Drop'], ['clouds', 'Above the Clouds'], ['rise', 'The Climb Home']].map(([tag, text]) => ({ i: at(tag)[0], text }));
  let lastTi = -1; const notice = me => { if (!me || me.wrecked || me.lap > 1) return null; const ti = me.ti, prev = lastTi; lastTi = ti; if (prev < 0 || ti === prev) return null;
    for (const n of notes) if (n.i > prev && n.i <= ti && ti - prev < 40) return { text: n.text, style: '', dur: 1.8 }; return null; };

  const fr = new Frustum();
  return { items, env, notice, W,
    cull(cam) { fr.set(cam, gfx); flora.cull(fr); parts.cull && parts.cull(fr); },
    hexState: me => { hex.state.ship.copy(me ? me.ship.pos : v3(0, 0, 0)); return hex.state; }, hexHit: (p, time) => hex.hit(p, time),
    update(dt, time, race, fx, cam, me) {
      gt.update(race, time); pk.update(dt, time, fx); rg.update(fx, cam, race, time); parts.update && parts.update(dt, time, fx, cam, race);
      if (cam) { domeIt.pos.set(cam.pos.x, 0, cam.pos.z); }
    } };
}
