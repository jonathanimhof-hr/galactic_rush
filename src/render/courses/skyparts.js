// GALACTIC RUSH V18 — the parts of Skyreach that sit on its islands (skyreach.js builds the islands themselves): the
// trees of each biome, the waterfalls pouring off the islands' edges into the sky, Skyreach Harbour (quays, warehouses,
// jetties reaching out over the edge, airships moored at them), roots hanging under the islands, rocks floating in the
// sky, and the course's obstacles, each drawn exactly where it collides (src/sim/tracks-v18.js): the harbour's mooring
// mast, crane and light, a standing stone, the rainforest's giant trunks and a fallen tree, a strand of the Hanging
// Isle's roots, needles and a bridge of stone, a pine, an erratic boulder, the mesa's arch and hoodoos, floating rocks.
import { Vec3, Quat } from '../../math.js';
import { Geo } from '../geo.js';
import { P, v3 } from './common.js';
import { fbm2 } from './v9kit.js';
import { woodTube, crownCluster, icosphere } from './v10kit.js';
import { rockTube } from './edenkit.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), UPQ = new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2); void clamp;
const BROAD = [[0.13, 0.3, 0.07], [0.1, 0.26, 0.08], [0.17, 0.34, 0.07], [0.12, 0.28, 0.1]];
const RAIN = [[0.06, 0.22, 0.05], [0.08, 0.25, 0.06], [0.05, 0.19, 0.07], [0.1, 0.27, 0.05]];
const CONIF = [[0.07, 0.2, 0.08], [0.06, 0.17, 0.07], [0.09, 0.22, 0.09], [0.08, 0.19, 0.1]];
const DRY = [[0.34, 0.36, 0.16], [0.3, 0.33, 0.14], [0.4, 0.38, 0.18]];
const AUTUMN = [[0.5, 0.33, 0.08], [0.42, 0.2, 0.06], [0.45, 0.42, 0.1]];

export function buildSkyParts(gfx, t, W, items) {
  const { okS, R, at } = W, I = W.islands, pick = a => a[Math.floor(R() * a.length)];
  const isl = name => I.find(o => o.name === name);

  // ---------------------------------------------------------------- Skyreach Harbour (first: the trees keep out of it)
  const harbour = buildHarbour(gfx, t, W, items);
  // ---------------------------------------------------------------- trees
  W.plant(isl('harbour'), 900, (x, z, fy) => { const f = fbm2(x / 160, z / 160, 51, 3); if (W.inHarbour && W.inHarbour(x, z)) return null;
    if (f > 0.55) return { kind: 0, H: 13 + R() * 11, cr: 5.5 + R() * 4, col: R() < 0.06 ? pick(AUTUMN) : pick(BROAD) };
    if (R() < 0.04) return { kind: 0, H: 12 + R() * 8, cr: 6 + R() * 3, col: pick(BROAD) }; return null; });
  W.plant(isl('jungle'), 2000, (x, z, fy) => { const r = R();
    if (r < 0.3) return { kind: 4, H: 26 + R() * 16, cr: 8 + R() * 4, col: pick(RAIN), trK: 1.4 };
    return { kind: 0, H: 15 + R() * 14, cr: 6 + R() * 4, col: pick(RAIN) }; });
  W.plant(isl('hanging'), 1000, (x, z, fy) => R() < 0.4 ? { kind: 1, H: 18 + R() * 12, cr: 3.6 + R() * 2, col: pick(CONIF) } : { kind: 0, H: 13 + R() * 10, cr: 5.5 + R() * 4, col: R() < 0.1 ? pick(AUTUMN) : pick(BROAD) });
  W.plant(isl('alpine'), 2600, (x, z, fy) => { if (fy > 545 + R() * 40) return null; const f = fbm2(x / 120, z / 120, 53, 3); if (f < 0.42 && R() < 0.85) return null;
    return { kind: 1, H: (16 + R() * 16) * (1 - Math.max(0, fy - 470) / 180), cr: 3.2 + R() * 2.2, col: pick(CONIF) }; });
  W.plant(isl('mesa'), 260, (x, z, fy) => R() < 0.4 ? { kind: 3, H: 5 + R() * 3, cr: 3 + R() * 1.6, col: pick(DRY) } : null);
  for (const o of I) if (!o.name) W.plant(o, o.biome === 'mesa' ? 10 : 70, (x, z, fy) => o.biome === 'alpine' || o.biome === 'karst' ? { kind: 1, H: 16 + R() * 12, cr: 3.4 + R() * 2, col: pick(CONIF) } : { kind: o.biome === 'jungle' ? 4 : 0, H: 14 + R() * 10, cr: 6 + R() * 3, col: o.biome === 'jungle' ? pick(RAIN) : pick(BROAD) });
  // pines on the pillars' tops
  for (const q of W.pillars) { const n = Math.min(14, Math.floor(q.r * q.r / 120)); for (let k = 0; k < n; k++) { const a = R() * 6.283, d = Math.sqrt(R()) * q.r * 0.7, x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d, fy = q.top + q.r * 0.05, H = 14 + R() * 12, cr = 3 + R() * 2;
      if (!okS(v3(x, fy + H * 0.5, z), Math.max(cr, H * 0.5), 3)) continue; W.trees.push({ kind: 1, x, z, fy, H, cr, col: pick(CONIF), v: 0, rot: R() * 6.283, tr: 0.4 + H * 0.02, near: false }); } }

  // shrubs and small pines clinging to the pillars' faces (the near ones)
  for (const q of W.pillars) { if (!q.near) continue; const n = Math.min(40, Math.floor(q.r * 0.6));
    for (let k = 0; k < n; k++) { const a = R() * 6.283, y = q.top - 8 - Math.pow(R(), 0.7) * Math.min(260, q.top - W.cloudTop), s = q.surf(a, y), up = s.n.y; if (up < -0.2) continue;
      const base = s.p.clone().addScaled(s.n, 0.8), H = 4 + R() * 7, cr = 1.6 + R() * 1.6; if (!okS(v3(base.x, base.y + H * 0.5, base.z), Math.max(cr, H * 0.5), 3)) continue;
      W.trees.push({ kind: R() < 0.7 ? 1 : 3, x: base.x, z: base.z, fy: base.y - 0.5, H, cr, col: R() < 0.7 ? pick(CONIF) : pick(BROAD), v: 0, rot: R() * 6.283, tr: 0.25 + H * 0.02, near: false }); } }
  // ---------------------------------------------------------------- waterfalls: sheets of water off the islands' edges,
  // thinning into spray and gone long before they reach the clouds (Eden Prime's waterfall program)
  const falls = new Geo();
  const sheet = (x, z, isle, w0, drop, v0 = 4, layers = 2) => {
    const dx = x - isle.cx, dz = z - isle.cz, l = Math.hypot(dx, dz), o = v3(dx / l, 0, dz / l), side = v3(-o.z, 0, o.x), a = Math.atan2(dz, dx), j = Math.round((a < 0 ? a + 6.283 : a) / 6.283 * isle.NA) % isle.NA;
    const top = v3(isle.cx + o.x * isle.Rs[j], isle.rimY[j] - 1.5, isle.cz + o.z * isle.Rs[j]), n = Math.max(10, Math.ceil(drop / 12)), tf = Math.sqrt(2 * drop / 9.8);
    for (let k = 0; k <= n; k++) { const tt = k / n * tf; if (!okS(v3(top.x + o.x * v0 * tt, top.y - 4.9 * tt * tt, top.z + o.z * v0 * tt), w0 * 0.8, 6)) return false; }
    for (let L = 0; L < layers; L++) { const rows = [];
      for (let k = 0; k <= n; k++) { const u = k / n, tt = u * tf, dy = 4.9 * tt * tt, c = top.clone().addScaled(o, v0 * tt + 3 + L * 1.4 + 22 * u * u); c.y -= dy; const w = w0 * (1 + 1.6 * Math.pow(u, 0.7)) * (1 + L * 0.08), row = [];
        const vel = v3(o.x * v0, -9.8 * tt - 0.5, o.z * v0).normalize(), nn = new Vec3().crossVectors(side, vel).normalize(), fade = Math.pow(1 - u, 1.6);
        for (let m = 0; m <= 8; m++) { const f = m / 8, e = Math.sin(Math.PI * f); falls.M = [f, dy, 16 + u * 24 + L * 3, 0.7 * (1 - L * 0.4) * (1 - u)];
          row.push(falls.raw(c.clone().addScaled(side, (f - 0.5) * w), nn, [fade * (0.95 - L * 0.2), w, 1, Math.pow(e, 0.6) * (0.9 - L * 0.15)])); }
        rows.push(row); }
      for (let k = 0; k < n; k++) for (let m = 0; m < 8; m++) falls.quad(rows[k][m], rows[k][m + 1], rows[k + 1][m + 1], rows[k + 1][m]); }
    return true; };
  const fallsAlong = (isle, ids, n, w0, drop) => { let made = 0; for (let k = 0; k < 40 && made < n; k++) { const i = ids[Math.floor(R() * ids.length)], p = t.pos[i], B = t.bin[i], s = R() < 0.5 ? -1 : 1, d = t.w[i] + 30 + R() * 90;
    if (sheet(p.x + B.x * d * s, p.z + B.z * d * s, isle, w0 * (0.7 + 0.6 * R()), drop * (0.7 + 0.5 * R()))) made++; } return made; };
  W.falls = 0;
  { const j = isl('jungle'); W.falls += fallsAlong(j, at('plunge').slice(0, 40), 3, 14, 420); /* V20: as far as the deeper dive */ for (let k = 0; k < 4; k++) { const a = R() * 6.283; if (sheet(j.cx + Math.cos(a) * 400, j.cz + Math.sin(a) * 400, j, 8 + R() * 10, 240)) W.falls++; } }
  { const al = isl('alpine'); for (let k = 0; k < 10 && W.falls < 9; k++) { const a = 0.3 + (R() - 0.5) * 1.2; if (sheet(al.cx + Math.cos(a) * 500, al.cz + Math.sin(a) * 500, al, 26 + R() * 10, 700, 6, 3)) { W.falls++; break; } } }
  { const h = isl('hanging'); for (let k = 0; k < 3; k++) { const a = R() * 6.283; if (sheet(h.cx + Math.cos(a) * 400, h.cz + Math.sin(a) * 400, h, 6 + R() * 6, 200)) W.falls++; } }
  { const h = isl('harbour'); if (sheet(h.cx - 600, h.cz + 200, h, 12, 260)) W.falls++; }
  if (falls.i.length) items.push({ mesh: gfx.mesh(falls.build()), prog: 'e16fall', blend: 'normal', layer: 2, visible: true, tag: 'falls' });

  // ---------------------------------------------------------------- roots and creepers hanging under the green islands
  { const bark = new Geo();
    for (const name of ['jungle', 'hanging', 'harbour']) { const o = isl(name), n = name === 'jungle' ? 120 : 60;
      for (let k = 0; k < n; k++) { const j = Math.floor(R() * o.NA), a = j / o.NA * 6.283, r = o.Rs[j] * (0.92 + R() * 0.06), x = o.cx + Math.cos(a) * r, z = o.cz + Math.sin(a) * r, y0 = o.rimY[j] - 4 - R() * 10, L = 20 + R() * 70, pts = [], rad = [];
        for (let s = 0; s <= 8; s++) { const u = s / 8; pts.push(v3(x + Math.cos(a) * (2 + u * 3) + Math.sin(k + u * 3) * 1.5, y0 - L * u, z + Math.sin(a) * (2 + u * 3))); rad.push((0.5 + R() * 0.5) * (1 - 0.85 * u)); }
        if (pts.every((p, s) => okS(p, rad[s] + 1, 4))) woodTube(bark, pts, rad, 5, [0.24, 0.2, 0.15, 0], 0, true); } }
    if (bark.i.length) items.push({ mesh: gfx.mesh(bark.build()), prog: 'v10bark', visible: true, cast: false, uniforms: { uDapple: [0, 300, 0.01, 0] }, tag: 'roots' }); }

  // ---------------------------------------------------------------- rocks floating in the sky, near the course
  const rocks = new Geo();
  const lump = (c, r, seed, col, M = [0.7, 0.5, 0, 0.4], jit = 0.18) => { const s = icosphere(3), q = new Quat().setAxisAngle(0.2822, 0.9407, 0.1881, seed); rocks.M = M; const ids = [];
    for (const vv of s.v) { const d = v3(vv[0], vv[1], vv[2]).normalize(), n = fbm2(d.x * 2 + seed, d.y * 2 + d.z * 2, seed, 3), f = 1 + (n - 0.5) * 2 * jit - Math.max(0, d.y) * 0.5 * jit, p = d.clone().scale(r * f).applyQuat(q).add(c);
      ids.push(rocks.raw(p, d.clone().applyQuat(q), col)); }
    for (const [a, b, cc] of s.f) rocks.tri(ids[a], ids[b], ids[cc]); };
  { let n = 0; for (let k = 0; k < 600 && n < 90; k++) { const i = Math.floor(R() * t.N), tag = W.tagOf[i]; if (!/leap|plunge|drop|clouds|rise|under|spiral/.test(tag)) continue;
      const p = t.pos[i], B = t.bin[i], s = R() < 0.5 ? -1 : 1, d = t.w[i] + 25 + R() * 260, c = v3(p.x + B.x * d * s, p.y + (R() - 0.5) * 160, p.z + B.z * d * s), r = 2 + Math.pow(R(), 2.5) * 14;
      if (c.y < W.cloudTop + 20 + r || !okS(c, r * 1.25, 6) || I.some(o => o.toRim(c.x, c.z) > -r - 10 && c.y > o.rimY[0] - o.depthMax - 20 && c.y < o.rimY[0] + 40)) continue;
      lump(c, r, k, [0.6 + R() * 0.1, 0.56 + R() * 0.08, 0.5 + R() * 0.06, 1], [0.7, 0.9, 0, 0.2]); n++; }
    W.floating = n; }

  // ---------------------------------------------------------------- the obstacles, drawn where they collide
  const obs = new Geo(), wood = new Geo(), leaves = new Geo(), steel = new Geo(), stone = new Geo();
  const ground = (x, z) => { for (const o of I) { if (!o.name) continue; const h = o.hAt(x, z); if (h != null) return h; } return null; };
  // a column along the corridor's up axis through the obstacle: radius within 3.5 % of the collision radius inside the
  // corridor (+-1.5 m beyond its floor and roof), its own shape beyond: down to the ground (or to the given bottom), up
  // to the given height above the roof
  const columnPts = (o, below, above, radAt) => { const i = o.i, up = t.nrm[i].clone(), base = P(t, i, o.x, 0), h = t.h[i], pts = [], rad = [], jt = [];
    for (let s = -h - below; s <= h + above + 0.01; s += 2.5) { const inC = s > -h - 1.5 && s < h + 1.5; pts.push(base.clone().addScaled(up, s)); rad.push(inC ? o.r * 0.99 : radAt(s, h)); jt.push(inC ? 0.03 : 0.1); }
    return { pts, rad, jt }; };
  const groundBelow = o => { const p = P(t, o.i, o.x, -t.h[o.i]), g = ground(p.x, p.z); return g == null ? null : Math.max(2, p.y - g + 3); };
  const beamPts = (o, out) => { const i = o.i, w = t.w[i], pts = [], rad = [], jt = []; for (let x = -w - out; x <= w + out + 0.01; x += 2.5) { const inC = Math.abs(x) < w + 1.5; pts.push(P(t, i, x, o.y)); rad.push(inC ? o.r * 0.99 : o.r * 1.15); jt.push(inC ? 0.03 : 0.1); } return { pts, rad, jt }; };
  for (const o of t.obstacles) {
    const i = o.i, h = t.h[i];
    if (o.kind === 'needle' || o.kind === 'hoodoo' || o.kind === 'menhir') {
      const red = o.kind === 'hoodoo', gb = groundBelow(o), below = o.kind === 'needle' ? Math.max(40, P(t, i, o.x, -h).y + 260) : (gb ?? 30), above = o.kind === 'needle' ? 18 + R() * 30 : o.kind === 'hoodoo' ? 4 : 3;
      const c = columnPts(o, below, above, (s, hh) => s < -hh ? o.r * (1 + Math.min(o.kind === 'needle' ? 2.5 : 0.6, (-hh - 1.5 - s) * 0.02)) : o.r * (o.kind === 'menhir' ? 1 - 0.3 * (s - hh) / above : 1));
      obs.M = [red ? 1 : 0.7, red ? 0 : 0.7, 0, 0]; rockTube(obs, c.pts, c.rad, c.jt, 12, i, red ? [0.68, 0.33, 0.17, 1] : o.kind === 'menhir' ? [0.55, 0.54, 0.52, 1] : [0.7, 0.68, 0.63, 1]);
      if (red) { const tp = c.pts[c.pts.length - 1], up = t.nrm[i]; obs.M = [1, 0, 0, 0]; rockTube(obs, [tp.clone().addScaled(up, -0.5), tp.clone().addScaled(up, 2.5), tp.clone().addScaled(up, 4)], [o.r * 1.9, o.r * 2.0, o.r * 1.4], [0.12, 0.12, 0.1], 10, i + 7, [0.82, 0.62, 0.44, 1]); } }
    else if (o.kind === 'trunk' || o.kind === 'pine') { // the trunk exactly the obstacle's radius in the corridor; roots below, a crown above the roof
      const gb = groundBelow(o) ?? 6, c = columnPts(o, gb, o.kind === 'pine' ? 4 : 10, (s, hh) => s < -hh ? o.r * (1 + Math.min(0.9, (-hh - 1.5 - s) * 0.15)) : o.r * 0.97);
      woodTube(wood, c.pts, c.rad, 16, o.kind === 'pine' ? [0.33, 0.24, 0.18, 0] : [0.36, 0.31, 0.24, 0], 0, false);
      const top = c.pts[c.pts.length - 1];
      if (o.kind === 'pine') W.trees.push({ kind: 1, x: top.x, z: top.z, fy: top.y - 1, H: 22, cr: 5, col: CONIF[0], v: 0, rot: i, tr: o.r * 0.5, near: true });
      else for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283, cc = top.clone().add(v3(Math.cos(a) * 9, 6 + R() * 5, Math.sin(a) * 9)), cr = 9 + R() * 3; if (okS(cc, cr, 2)) crownCluster(leaves, cc, cr, i * 7 + k, pick(RAIN), 12, 2, { sway: 0.2, coreDetail: 2, squash: 0.75 }); } }
    else if (o.kind === 'root') { const c = columnPts(o, 30, 70, (s, hh) => s < -hh ? o.r * Math.max(0.15, 1 - (-hh - 1.5 - s) / 30) : o.r * (1 + Math.min(1.5, (s - hh - 1.5) * 0.04)));
      woodTube(wood, c.pts, c.rad, 12, [0.27, 0.22, 0.17, 0], 0, true); }
    else if (o.kind === 'log' || o.kind === 'rockbridge' || o.kind === 'arch') { const b = beamPts(o, o.kind === 'log' ? 6 : 10);
      if (o.kind === 'log') woodTube(wood, b.pts, b.rad, 16, [0.32, 0.27, 0.2, 0], 0, false);
      else { // legs of rock from the ends down to the ground or the clouds
        const red = o.kind === 'arch', w = t.w[i], legs = [-1, 1].map(s => { const top = P(t, i, s * (w + 12), o.y), g = ground(top.x, top.z), bot = g != null ? g - 4 : -200, pts = [], rad = [];
          for (let k = 0; k <= 6; k++) { const u = k / 6; pts.push(v3(top.x + s * 0, top.y + (bot - top.y) * u, top.z)); rad.push(o.r * 2.2 * (1 + u * (red ? 0.6 : 1.4))); } return { pts, rad }; });
        obs.M = [red ? 1 : 0.7, red ? 0 : 0.8, 0, 0]; const col = red ? [0.7, 0.36, 0.19, 1] : [0.68, 0.66, 0.61, 1];
        rockTube(obs, b.pts, b.rad, b.jt, 12, i, col);
        for (const L of legs) if (L.pts.every((p, k) => k === 0 || okS(p, L.rad[k], 1))) rockTube(obs, L.pts, L.rad, L.rad.map(() => 0.12), 10, i + 3, col); } }
    else if (o.kind === 'shard' || o.kind === 'erratic') { lump(o.base, o.r * 0.99, i, o.kind === 'erratic' ? [0.55, 0.55, 0.56, 1] : [0.6, 0.56, 0.5, 1], [0.7, o.kind === 'erratic' ? 0.4 : 0.7, 0, 0.3], 0.025); }
    else if (o.kind === 'mooring' || o.kind === 'light') { const gb = groundBelow(o) ?? 6, c = columnPts(o, gb, o.kind === 'light' ? 14 : 6, (s, hh) => s < -hh ? o.r * 1.2 : o.r * (o.kind === 'light' ? 1 : 0.6));
      if (o.kind === 'light') { stone.M = [0, 0.8, 1, 0]; rockTube(stone, c.pts, c.rad, c.jt.map(() => 0.01), 16, i, [0.86, 0.84, 0.8, 0]); const tp = c.pts[c.pts.length - 1]; stone.M = [0, 0.3, 1, 0]; stone.at(tp.x, tp.y, tp.z, UPQ).cyl(o.r * 0.8, o.r * 0.8, 5, 12, [1, 0.85, 0.5, 3]); W.lightTop = tp.clone(); }
      else { steel.M = [0.9, 0.35, 1, 0]; rockTube(steel, c.pts, c.rad, c.jt.map(() => 0.01), 14, i, [0.55, 0.5, 0.42, 0]); const tp = c.pts[c.pts.length - 1]; steel.M = [0.2, 0.5, 1, 0]; steel.at(tp.x, tp.y, tp.z).sphere(o.r * 1.1, 10, 6, [0.9, 0.2, 0.1, 2]); } }
    else if (o.kind === 'crane') { const b = beamPts(o, 14); steel.M = [0.8, 0.45, 1, 0]; rockTube(steel, b.pts, b.rad.map((r, k) => k === 0 || k === b.rad.length - 1 ? o.r : r), b.jt.map(() => 0.005), 8, i, [0.85, 0.62, 0.12, 0]);
      for (const s of [-1, 1]) { const top = P(t, i, s * (t.w[i] + 14), o.y), g = ground(top.x, top.z) ?? top.y - 20; rockTube(steel, [v3(top.x, g - 1, top.z), top.clone()], [1.6, 1.3], [0, 0], 8, i + s, [0.85, 0.62, 0.12, 0]); } }
  }
  if (obs.i.length) items.push({ mesh: gfx.mesh(obs.build()), prog: 'c18rock', visible: true, cast: true, tag: 'obstacles' });
  if (wood.i.length) items.push({ mesh: gfx.mesh(wood.build()), prog: 'v10bark', visible: true, cast: true, uniforms: { uDapple: [0, 300, 0.01, 0] }, tag: 'obstacles' });
  if (leaves.i.length) items.push({ mesh: gfx.mesh(leaves.build()), prog: 'v10leaf', visible: true, cast: true, uniforms: { uWindL: [0.55, 0, 0, 0], uDapple: [0, 300, 0.01, 0] }, tag: 'crowns' });
  if (steel.i.length) items.push({ mesh: gfx.mesh(steel.build()), prog: 'pbr', visible: true, cast: true, tag: 'obstacles' });
  if (stone.i.length) items.push({ mesh: gfx.mesh(stone.build()), prog: 'pbr', visible: true, cast: true, tag: 'obstacles' });
  if (rocks.i.length) items.push({ mesh: gfx.mesh(rocks.build()), prog: 'c18rock', visible: true, cast: true, tag: 'obstacles' });

  return { cull(fr) { harbour.cull && harbour.cull(fr); }, update(dt, time) { harbour.update && harbour.update(dt, time); } };
}

// The harbour on Harbour Isle's western side, beside the start: a stone quay along the course, warehouses and a customs
// house with a clock tower, a row of timber jetties reaching out over the island's edge, airships moored at them
function buildHarbour(gfx, t, W, items) {
  const { okS, R } = W, h = W.islands.find(o => o.name === 'harbour'), st = W.at('start'), city = new Geo(), wood = new Geo(), fabric = new Geo();
  const q = new Quat(), mid = st[Math.floor(st.length * 0.5)], p0 = t.pos[mid], T = t.tan[mid], B = t.bin[mid];
  const flat = v3(T.x, 0, T.z).normalize(), across = v3(B.x, 0, B.z).normalize(); // across: the pilot's right
  const west = across.x < 0 ? across.clone() : across.clone().scale(-1); // toward the harbour (the island's broad side)
  const yaw = Math.atan2(flat.x, flat.z);
  const placeOK = (c, r) => okS(c, r, 6);
  // the buildings: rows parallel to the course from 40 m out, their ground the island's
  let built = 0;
  for (let row = 0; row < 4; row++) for (let k = -6; k <= 6; k++) { const along = k * 34 + (row % 2) * 17, off = 46 + row * 30, c = v3(p0.x + flat.x * along + west.x * off, 0, p0.z + flat.z * along + west.z * off);
    const g = h.hAt(c.x, c.z); if (g == null || h.toRim(c.x, c.z) < 30) continue; const w = 16 + R() * 10, d = 18 + R() * 8, H = 9 + R() * (row < 2 ? 14 : 8);
    if (!placeOK(v3(c.x, g + H / 2, c.z), Math.hypot(w, d, H) / 2)) continue;
    q.setAxisAngle(0, 1, 0, yaw); const wallC = [[0.86, 0.8, 0.7], [0.8, 0.74, 0.62], [0.9, 0.86, 0.78], [0.74, 0.64, 0.52]][Math.floor(R() * 4)];
    city.M = [0, 0.8, 0 + 0.1 * Math.floor(R() * 3), g]; city.at(c.x, g + H / 2 - 1, c.z, q).box(w, H + 2, d, [...wallC, 1]);
    // a pitched roof of tiles
    city.M = [0, 0.7, 2.1, g]; const rh = 4 + R() * 3, th = Math.atan2(rh, w / 2), sl = Math.hypot(w / 2, rh) + 0.8, ax = v3(1, 0, 0).applyQuat(q);
    for (const sd of [-1, 1]) { const qr = new Quat().setAxisAngle(0, 0, 1, -sd * th).premultiply(q), cc = v3(c.x, g + H + 1 + rh / 2, c.z).addScaled(ax, sd * w / 4);
      city.at(cc.x, cc.y, cc.z, qr).box(sl, 0.5, d + 1.4, [0.62, 0.3, 0.2, 1]); }
    city.M = [0, 0.8, 0.1 * Math.floor(R() * 3), g]; for (const sd of [-1, 1]) { const ge = v3(c.x, g + H + 1, c.z).addScaled(v3(0, 0, 1).applyQuat(q), sd * d / 2); const qg = new Quat().setAxisAngle(0, 0, 1, Math.PI / 4).premultiply(q); city.at(ge.x, ge.y, ge.z, qg).box(w / Math.SQRT2 * 0.98, w / Math.SQRT2 * 0.98 * rh / (w / 2), 0.6, [...wallC, 1]); }
    built++; }
  // the customs house's clock tower
  { const c = v3(p0.x + west.x * 60 + flat.x * 20, 0, p0.z + west.z * 60 + flat.z * 20), g = h.hAt(c.x, c.z); if (g != null && placeOK(v3(c.x, g + 22, c.z), 26)) { q.setAxisAngle(0, 1, 0, yaw);
    city.M = [0, 0.8, 0.1, g]; city.at(c.x, g + 20, c.z, q).box(9, 40, 9, [0.88, 0.84, 0.76, 1]); city.M = [0.9, 0.4, 3.1, g]; city.at(c.x, g + 40, c.z, new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2).premultiply(q)).lathe([[6.4, 0], [0.05, 10]], 4, [0.35, 0.55, 0.45, 1], 1, 1, Math.PI / 4, Math.PI / 4 + Math.PI * 2); built++; } }
  W.buildings = built;
  if (city.i.length) items.push({ mesh: gfx.mesh(city.build()), prog: 'e16stone', visible: true, cast: true, tag: 'station' });
  W.inHarbour = (x, z) => { const dx = x - p0.x, dz = z - p0.z, al = dx * flat.x + dz * flat.z, of = dx * west.x + dz * west.z; return Math.abs(al) < 260 && of > 20 && of < 200; };
  // jetties over the western edge, airships moored at their ends
  let ships = 0;
  for (let k = -2; k <= 2; k++) { const along = k * 70; let x0 = p0.x + flat.x * along + west.x * 140, z0 = p0.z + flat.z * along + west.z * 140, d = 0;
    for (; d < 400; d += 6) if (h.toRim(x0 + west.x * d, z0 + west.z * d) < 2) break; if (d >= 400) continue;
    const e = v3(x0 + west.x * d, 0, z0 + west.z * d), g = h.hAt(e.x - west.x * 4, e.z - west.z * 4); if (g == null) continue;
    const len = 50, end = e.clone().addScaled(west, len); end.y = g + 0.5; if (!placeOK(end, 12)) continue;
    q.setAxisAngle(0, 1, 0, Math.atan2(west.x, west.z));
    wood.M = [0, 0.8, 1, 0]; wood.at((e.x + end.x) / 2 - west.x * 6, g + 0.3, (e.z + end.z) / 2 - west.z * 6, q).box(7, 0.8, len + 12, [0.42, 0.32, 0.22, 0]);
    for (let s = 0; s <= len; s += 10) for (const sd of [-1, 1]) { const pp = e.clone().addScaled(west, s).addScaled(v3(-west.z, 0, west.x), sd * 3.2); wood.at(pp.x, g - 6, pp.z).box(0.6, 13, 0.6, [0.36, 0.27, 0.19, 0]); wood.at(pp.x, g + 1.4, pp.z).box(0.25, 1.6, 0.25, [0.36, 0.27, 0.19, 0]); }
    // the airship: envelope, gondola, fins; moored off the jetty's end
    const c = end.clone().addScaled(west, 34); c.y = g + 26 + R() * 6; const Lh = 56 + R() * 18, Rr = 9 + R() * 2;
    if (!placeOK(c, Lh / 2 + 6)) continue;
    const qa = new Quat().setAxisAngle(0, 1, 0, Math.atan2(-west.z, west.x) + (R() - 0.5) * 0.3), prof = []; for (let s = 0; s <= 16; s++) { const u = s / 16, z = (u - 0.5) * Lh, r = Rr * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08)), 0.55); prof.push([Math.max(0.05, r), z]); }
    const hue = [[0.82, 0.74, 0.6], [0.7, 0.24, 0.2], [0.85, 0.85, 0.82], [0.24, 0.38, 0.5]][ships % 4];
    fabric.M = [0, 0.75, 1, 0]; fabric.at(c.x, c.y, c.z, qa).lathe(prof, 18, [...hue, 0]);
    fabric.M = [0.2, 0.6, 1, 0]; fabric.at(c.x, c.y - Rr - 3, c.z, qa).box(4, 3.4, 14, [0.36, 0.28, 0.2, 0]);
    for (let f = 0; f < 4; f++) { const qf = new Quat().setAxisAngle(0, 0, 1, f * Math.PI / 2).premultiply(qa), off = v3(0, Rr * 0.75, -Lh * 0.4).applyQuat(qf); fabric.at(c.x + off.x, c.y + off.y, c.z + off.z, qf).box(0.5, Rr * 0.8, 8, [...hue.map(v => v * 0.8), 0]); }
    // mooring lines to the jetty
    wood.M = [0, 0.9, 1, 0];
    { const a = v3(c.x, c.y - Rr * 0.6, c.z), b = end.clone(); b.y = g + 1.5; const n = 10; for (let s = 0; s < n; s++) { const u0 = s / n, u1 = (s + 1) / n, p1 = a.clone().lerp(b, u0), p2 = a.clone().lerp(b, u1); p1.y -= Math.sin(Math.PI * u0) * 3; p2.y -= Math.sin(Math.PI * u1) * 3; rockTube(wood, [p1, p2], [0.12, 0.12], [0, 0], 4, s, [0.5, 0.45, 0.38, 0]); } }
    ships++; }
  W.airships = ships;
  if (wood.i.length) items.push({ mesh: gfx.mesh(wood.build()), prog: 'pbr', visible: true, cast: true, tag: 'station' });
  if (fabric.i.length) items.push({ mesh: gfx.mesh(fabric.build()), prog: 'pbr', visible: true, cast: true, tag: 'airships' });
  return {};
}
