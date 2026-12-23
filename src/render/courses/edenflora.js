// GALACTIC RUSH V16 — Eden Prime's woods and gardens: broadleaf woods on the hills and in the valley, conifers higher
// up the mountains to the tree line, willows along the rivers, cypress rows and olive trees on the terraces, orchards
// in rows on the plain, blossom trees in the city's gardens and along its streets, lone trees and groves on the
// meadows; and the two ancient trees standing in the boulevard (the course's obstacles: their trunks exactly on the
// collision line, along the banked corridor's up axis, their crowns spreading above its roof). Instanced, nearest
// first (canopy.js's NearFirst), three or four levels of detail; the trees near the course cast shadows.
import { Vec3, Quat, makeRng, mat4 } from '../../math.js';
import { Geo } from '../geo.js';
import { P, v3 } from './common.js';
import { NearFirst } from './canopy.js';
import { fbm2 } from './v9kit.js';
import { woodTube, crownCluster, blob } from './v10kit.js';
import { conifer, cypress } from './edenkit.js';

const BROAD = [[0.13, 0.3, 0.07], [0.1, 0.26, 0.08], [0.17, 0.34, 0.07], [0.12, 0.28, 0.1], [0.2, 0.33, 0.08], [0.15, 0.31, 0.06]];
const AUTUMN = [[0.5, 0.33, 0.08], [0.42, 0.2, 0.06], [0.45, 0.42, 0.1]];
const CONIF = [[0.07, 0.2, 0.08], [0.06, 0.17, 0.07], [0.09, 0.22, 0.09], [0.08, 0.19, 0.1]];
const BLOSSOM = [[0.95, 0.72, 0.8], [0.98, 0.9, 0.92], [0.92, 0.62, 0.74], [0.97, 0.82, 0.88]];
const CYPRESS = [[0.06, 0.17, 0.07], [0.07, 0.19, 0.06]], OLIVE = [[0.3, 0.37, 0.24], [0.34, 0.4, 0.27]], WILLOW = [[0.28, 0.44, 0.14], [0.32, 0.47, 0.17]];
const BARK = [[0.34, 0.27, 0.2], [0.4, 0.33, 0.25], [0.3, 0.26, 0.22], [0.45, 0.4, 0.34]];
const WIND = { uWindL: [0.55, 0, 0, 0], uDapple: [0, 300, 0.01, 0] }, DAP = { uDapple: [0, 300, 0.01, 0] };

export function buildEdenFlora(gfx, W, items) {
  const { t, hAt, okS, waterAt, cityM, terZone, fields, forest, minX, maxX, minZ, maxZ, MOUTHS } = W, N = t.N;
  const R = makeRng(t.def.seed * 61 + 5), R2 = makeRng(t.def.seed * 67 + 3);
  // distance from the course in plan on a 40 m grid (placement and the shadow-casting band)
  const G = 40, gx0 = Math.floor((minX - 1700) / G), gz0 = Math.floor((minZ - 1700) / G), gnx = Math.ceil((maxX + 1700) / G) - gx0 + 1, gnz = Math.ceil((maxZ + 1700) / G) - gz0 + 1, CD = new Float32Array(gnx * gnz).fill(1e9);
  for (let i = 0; i < N; i += 3) { const p = t.pos[i], r = 1300, a0 = Math.max(0, Math.floor((p.x - r) / G) - gx0), a1 = Math.min(gnx - 1, Math.ceil((p.x + r) / G) - gx0), b0 = Math.max(0, Math.floor((p.z - r) / G) - gz0), b1 = Math.min(gnz - 1, Math.ceil((p.z + r) / G) - gz0);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const d = Math.hypot((a + gx0) * G - p.x, (b + gz0) * G - p.z), m = b * gnx + a; if (d < CD[m]) CD[m] = d; } }
  const cdAt = (x, z) => { const a = Math.round(x / G) - gx0, b = Math.round(z / G) - gz0; return a < 0 || b < 0 || a >= gnx || b >= gnz ? 1e9 : CD[b * gnx + a]; };
  const nearMouth = (x, z) => MOUTHS.some(M => Math.hypot(x - M.p.x, z - M.p.z) < 130);
  const slopeAt = (x, z) => { const e = 5, hx = hAt(x + e, z) - hAt(x - e, z), hz = hAt(x, z + e) - hAt(x, z - e); return 1 - 2 * e / Math.hypot(hx, 2 * e, hz); };
  const park = W.park;

  // ---------------------------------------------------------------- the trees, placed first, then the instance sets sized to them
  // kind: 0 broadleaf (crown variant v 0/1), 1 conifer, 2 cypress, 3 olive / orchard (small round), 4 willow
  const trees = [];
  const add = (kind, x, z, H, cr, col, o = {}) => { const fy = hAt(x, z); if (waterAt(x, z).d < (kind === 4 ? 1 : 3) || nearMouth(x, z)) return false;
    const top = fy + H, c = kind === 1 || kind === 2 ? v3(x, fy + H * 0.5, z) : v3(x, fy + H - cr * 0.75, z), rr = kind === 1 || kind === 2 ? Math.max(cr, H * 0.5) : cr;
    if (!okS(c, rr, 3) || !okS(v3(x, (fy + top) / 2, z), Math.max(1.5, cr * 0.25), 3) || !okS(v3(x, fy + 2, z), 2, 2)) return false;
    trees.push({ kind, x, z, fy, H, cr, col, v: o.v ?? (R2() < 0.5 ? 0 : 1), rot: R2() * 6.283, tr: o.tr ?? (0.35 + H * 0.022) * (0.8 + 0.4 * R2()), near: cdAt(x, z) < 300 }); return true; };
  // woods and lone trees over the countryside
  { const REG = 1250, step = 26;
    for (let x = minX - REG; x <= maxX + REG; x += step) for (let z = minZ - REG; z <= maxZ + REG; z += step) {
      const px = x + (R() - 0.5) * step * 0.95, pz = z + (R() - 0.5) * step * 0.95, cd = cdAt(px, pz), roll = R(), sz = R(), hue = R(); if (cd > REG) continue;
      const fy = hAt(px, pz), sl = slopeAt(px, pz), f = forest(px, pz, fy, sl), cm = cityM(px, pz); if (cm > 0.55) continue;
      const tz = terZone(px, pz), fl = fields(px, pz), wa = waterAt(px, pz);
      if (wa.d < 26 && wa.d > 2 && fy - wa.y < 6 && roll < 0.35) { add(4, px, pz, 12 + sz * 8, 6 + sz * 3, WILLOW[Math.floor(hue * 2)]); continue; } // willows by the water
      if (tz > 0.55 && fy > 60 && fy < 205) { if (roll < 0.1) add(3, px, pz, 6 + sz * 3, 3.2 + sz * 1.4, OLIVE[Math.floor(hue * 2)]); else if (roll < 0.16) add(2, px, pz, 14 + sz * 7, 1.9 + sz * 0.7, CYPRESS[Math.floor(hue * 2)]); continue; }
      if (fl > 0.5) { if (roll < 0.004) add(0, px, pz, 12 + sz * 8, 6 + sz * 3, BROAD[Math.floor(hue * BROAD.length)]); continue; }
      const conif = fy > 300 || (fy > 170 && fbm2(px / 300, pz / 300, 101, 2) > 0.55);
      if (roll < f * 0.72 || (roll < 0.008 && fbm2(px / 90, pz / 90, 105, 2) > 0.55)) { // woods, and small groves on open ground
        if (conif) add(1, px, pz, 18 + sz * 16 - Math.max(0, fy - 500) * 0.03, 3.6 + sz * 2.4, CONIF[Math.floor(hue * CONIF.length)]);
        else add(0, px, pz, 13 + sz * 12, 5.5 + sz * 4.5, hue < 0.04 ? AUTUMN[Math.floor(hue * 75) % 3] : BROAD[Math.floor(hue * BROAD.length)]);
        // a second, smaller tree beside it fills the wood's lower storey
        if (f > 0.6 && R() < 0.3) { const qx = px + (R() - 0.5) * 12, qz = pz + (R() - 0.5) * 12; conif ? add(1, qx, qz, 10 + R() * 6, 2.6 + R(), CONIF[Math.floor(R() * CONIF.length)]) : add(0, qx, qz, 8 + R() * 5, 3.6 + R() * 1.6, BROAD[Math.floor(R() * BROAD.length)]); } } } }
  // the city: blossom trees in the gardens and along the boulevard's colonnades, cypresses by the walls
  { for (let x = -580; x <= 620; x += 15) for (let z = -600; z <= 660; z += 15) { const px = x + (R() - 0.5) * 8, pz = z + (R() - 0.5) * 8, roll = R(), sz = R();
      if (cityM(px, pz) < 0.6) continue; const inPark = park(px, pz);
      if (inPark && roll < 0.42) add(0, px, pz, 9 + sz * 6, 4.5 + sz * 2.5, roll < 0.24 ? BLOSSOM[Math.floor(sz * 4)] : BROAD[Math.floor(sz * BROAD.length)], { v: 1 });
      else if (inPark && roll < 0.5) add(2, px, pz, 12 + sz * 6, 1.8 + sz * 0.6, CYPRESS[0]); }
    for (const s of [-1, 1]) for (let z = -330; z < 276; z += 16) add(0, s * 31.5, z + 8, 8 + R() * 2, 3.6 + R() * 0.8, BLOSSOM[Math.floor(R() * 4)], { v: 1 });
    // avenues: trees along the streets between the city's blocks
    for (let k = 1; k <= 12; k++) for (const s of [-1, 1]) { const x = s * (47 + (k - 0.5) * 44); for (let z = -600; z < 660; z += 13) if (cityM(x, z) > 0.62 && R() < 0.8) add(0, x + (R() - 0.5) * 2, z, 8 + R() * 4, 3.4 + R() * 1.4, R() < 0.35 ? BLOSSOM[Math.floor(R() * 4)] : BROAD[Math.floor(R() * BROAD.length)], { v: 1 }); }
    for (let k = -13; k <= 14; k++) { const z = -580 + (k - 0.5) * 44; for (let x = -560; x < 600; x += 13) if (Math.abs(x) > 36 && cityM(x, z) > 0.62 && R() < 0.6) add(0, x, z + (R() - 0.5) * 2, 8 + R() * 4, 3.4 + R() * 1.4, BROAD[Math.floor(R() * BROAD.length)], { v: 1 }); } }

  // ---------------------------------------------------------------- meshes (unit size), levels of detail
  const trunkMesh = [[10, [0, 0.08, 0.3, 0.6, 1]], [6, [0, 0.3, 1]], [4, [0, 1]]].map(([seg, us]) => { const g = new Geo(); g.M = [0, 0, 1, 0]; woodTube(g, us.map(u => v3(0, u, 0)), us.map(u => 1 - 0.45 * u + (u < 0.08 ? 0.4 * (1 - u / 0.08) : 0)), seg, [1, 1, 1, 0.3], 0, false); return g.build(); });
  const crownMesh = [0, 1].map(v => [[12, 2, 2], [9, 1, 1], [5, 0, 0]].map(([n, d, cd]) => { const g = new Geo(); crownCluster(g, v3(0, 0, 0), 0.92, 5 + v * 9, [1, 1, 1], n, d, { squash: v ? 0.78 : 0.62, sway: 0.22, coreDetail: cd }); return g.build(); }).concat([(() => { const g = new Geo(); blob(g, v3(0, 0, 0), 0.95, 77 + v, [1, 1, 1], { detail: 0, squash: v ? 0.75 : 0.62, sway: 0.2 }); return g.build(); })()]));
  const conMesh = [conifer(8, 12, 3), conifer(6, 8, 3), conifer(4, 6, 3), conifer(2, 5, 3)];
  const cypMesh = [cypress(2, 3), cypress(1, 3), cypress(0, 3)];
  const willowMesh = [[10, 2], [7, 1], [4, 0]].map(([n, d]) => { const g = new Geo(); crownCluster(g, v3(0, 0, 0), 0.92, 31, [1, 1, 1], n, d, { squash: 0.9, sway: 0.45, coreDetail: d }); for (let k = 0; k < g.p.length; k += 3) { if (g.p[k + 1] < 0) g.p[k + 1] *= 1.6; } return g.build(); });
  const sets = [], m = mat4.create(), q = new Quat(), qt = new Quat();
  const nearShadows = set => { for (let l = 2; l < set.items.length; l++) set.items[l].cast = false; return set; };
  for (const nearSet of [true, false]) {
    const list = trees.filter(tr => tr.near === nearSet), cast = nearSet;
    const nT = Math.max(1, list.filter(tr => tr.kind !== 2).length), trunks = nearShadows(new NearFirst(gfx, [{ mesh: gfx.mesh(trunkMesh[0], nT), px: 500 }, { mesh: gfx.mesh(trunkMesh[1], nT), px: 120 }, { mesh: gfx.mesh(trunkMesh[2], nT), px: 0 }], nT, { prog: 'v10barkTree', cast, cullPx: 6 }));
    const crowns = [0, 1].map(v => { const n = Math.max(1, list.filter(tr => (tr.kind === 0 || tr.kind === 3) && tr.v === v).length); return nearShadows(new NearFirst(gfx, [{ mesh: gfx.mesh(crownMesh[v][0], n), px: 150 }, { mesh: gfx.mesh(crownMesh[v][1], n), px: 55 }, { mesh: gfx.mesh(crownMesh[v][2], n), px: 20 }, { mesh: gfx.mesh(crownMesh[v][3], n), px: 0 }], n, { prog: 'v10leaf', cast, cullPx: 1.2 })); });
    const nC = Math.max(1, list.filter(tr => tr.kind === 1).length), cons = nearShadows(new NearFirst(gfx, [{ mesh: gfx.mesh(conMesh[0], nC), px: 160 }, { mesh: gfx.mesh(conMesh[1], nC), px: 60 }, { mesh: gfx.mesh(conMesh[2], nC), px: 22 }, { mesh: gfx.mesh(conMesh[3], nC), px: 0 }], nC, { prog: 'v10leaf', cast, cullPx: 1.2 }));
    const nY = Math.max(1, list.filter(tr => tr.kind === 2).length), cyps = nearShadows(new NearFirst(gfx, [{ mesh: gfx.mesh(cypMesh[0], nY), px: 120 }, { mesh: gfx.mesh(cypMesh[1], nY), px: 40 }, { mesh: gfx.mesh(cypMesh[2], nY), px: 0 }], nY, { prog: 'v10leaf', cast, cullPx: 1.2 }));
    const nW = Math.max(1, list.filter(tr => tr.kind === 4).length), wils = nearShadows(new NearFirst(gfx, [{ mesh: gfx.mesh(willowMesh[0], nW), px: 140 }, { mesh: gfx.mesh(willowMesh[1], nW), px: 45 }, { mesh: gfx.mesh(willowMesh[2], nW), px: 0 }], nW, { prog: 'v10leaf', cast, cullPx: 1.2 }));
    for (const tr of list) { const bk = BARK[Math.floor(tr.rot * 7) % BARK.length].map(c => c * (0.8 + 0.4 * ((tr.rot * 13) % 1)));
      const tint = 0.82 + 0.36 * ((tr.rot * 5.3) % 1), col = tr.col.map(c => c * tint);
      if (tr.kind === 2) { q.setAxisAngle(0, 1, 0, tr.rot); mat4.compose(m, v3(tr.x, tr.fy - 0.5, tr.z), q, tr.cr, tr.H, tr.cr); cyps.add(m, tr.x, tr.fy + tr.H / 2, tr.z, tr.H * 0.55, col[0], col[1], col[2]); continue; }
      const crownC = tr.kind === 1 ? null : v3(tr.x, tr.fy + tr.H - tr.cr * 0.75, tr.z), topT = tr.kind === 1 ? tr.fy + tr.H * 0.55 : crownC.y - tr.cr * 0.2, L = topT - tr.fy + 2, lean = (tr.rot % 0.1) - 0.05;
      q.setAxisAngle(0, 1, 0, tr.rot); qt.setAxisAngle(Math.cos(tr.rot), 0, Math.sin(tr.rot), lean * 0.6); q.premultiply(qt);
      mat4.compose(m, v3(tr.x, tr.fy - 2, tr.z), q, tr.tr, L, tr.tr); trunks.add(m, tr.x, tr.fy + L / 2, tr.z, L / 2 + tr.tr, bk[0], bk[1], bk[2]);
      q.setAxisAngle(0, 1, 0, tr.rot);
      if (tr.kind === 1) { mat4.compose(m, v3(tr.x, tr.fy + tr.H * 0.08, tr.z), q, tr.cr, tr.H * 0.94, tr.cr); cons.add(m, tr.x, tr.fy + tr.H * 0.5, tr.z, tr.H * 0.55, col[0], col[1], col[2]); }
      else if (tr.kind === 4) { mat4.compose(m, crownC, q, tr.cr, tr.cr, tr.cr); wils.add(m, crownC.x, crownC.y, crownC.z, tr.cr * 1.3, col[0], col[1], col[2]); }
      else { mat4.compose(m, crownC, q, tr.cr, tr.cr * (tr.kind === 3 ? 0.8 : 1), tr.cr); crowns[tr.v].add(m, crownC.x, crownC.y, crownC.z, tr.cr * 1.2, col[0], col[1], col[2]); } }
    for (const it of trunks.items) it.uniforms = DAP; for (const s of [...crowns, cons, cyps, wils]) for (const it of s.items) it.uniforms = WIND;
    for (const s of [trunks, ...crowns, cons, cyps, wils]) { for (const it of s.items) it.tag = nearSet ? 'trees near' : 'trees'; sets.push(s); items.push(...s.items); } }
  W.trees = trees.length;

  // ---------------------------------------------------------------- the two ancient trees in the boulevard: the trunk exactly
  // the obstacle's radius along the corridor's up axis through it, buttress roots on the paving below, limbs and a crown
  // of blossom spreading above the roof (none of it reaches into the corridor)
  { const bark = new Geo(), leafG = new Geo();
    for (const o of t.obstacles.filter(o => o.kind === 'tree')) { const i = o.i, up = t.nrm[i].clone(), base = P(t, i, o.x, 0), h = t.h[i], fy = hAt(base.x, base.z), s0 = (fy - base.y) / up.y - 3, sTop = h + 4;
      const pts = [], rad = []; for (let k = 0; k <= 14; k++) { const s = s0 + (sTop - s0) * k / 14; pts.push(base.clone().addScaled(up, s)); const inC = s > -h - 1 && s < h + 1; rad.push(inC ? o.r : s < -h ? o.r * (1 + Math.min(1.6, (-h - 1 - s) * 0.09)) : o.r); }
      woodTube(bark, pts, rad, 24, [0.3, 0.24, 0.18, 0], 0, false);
      const top = base.clone().addScaled(up, sTop), rr = makeRng(i * 7 + 1);
      // roots spreading over the ground
      for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 + rr() * 0.5, d = v3(Math.cos(a), 0, Math.sin(a)), rp = [], rd = []; for (let j = 0; j <= 6; j++) { const u = j / 6, p = v3(base.x + d.x * (o.r * 1.6 + u * 14), 0, base.z + d.z * (o.r * 1.6 + u * 14)); p.y = hAt(p.x, p.z) + 2.2 * (1 - u) - 0.6; rp.push(p); rd.push(2.2 * (1 - 0.8 * u) + 0.25); }
        if (rp.every(p => okS(p, 2, 1))) woodTube(bark, rp, rd, 8, [0.29, 0.23, 0.17, 0.3], 0, true); }
      // limbs from the top of the trunk, out and up, above the roof
      const crowns = []; for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + rr() * 0.5, d = v3(Math.cos(a), 0.4 + rr() * 0.35, Math.sin(a)).normalize(), lp = [], lr = [], Lh = 18 + rr() * 10;
        for (let j = 0; j <= 7; j++) { const u = j / 7, p = top.clone().addScaled(d, Lh * u); p.y += 4 * u * u; lp.push(p); lr.push(o.r * 0.7 * (1 - 0.65 * u)); }
        if (!lp.every((p, j) => okS(p, lr[j], 2))) continue; woodTube(bark, lp, lr, 12, [0.3, 0.24, 0.18, 0], 0, true); crowns.push(lp[lp.length - 1]); }
      for (const [k, c] of crowns.entries()) { const cc = c.clone(); cc.y += 3; const cr = 11 + rr() * 4; if (okS(cc, cr, 2)) crownCluster(leafG, cc, cr, i * 11 + k, BLOSSOM[k % 4], 14, 2, { sway: 0.2, coreDetail: 2, squash: 0.7 }); }
      { const cc = top.clone(); cc.y += 14; if (okS(cc, 15, 2)) crownCluster(leafG, cc, 15, i * 3, BLOSSOM[1], 16, 2, { sway: 0.18, coreDetail: 2, squash: 0.7 }); } }
    if (bark.i.length) { const b = bark.bounds(); items.push({ mesh: gfx.mesh(bark.build()), prog: 'v10bark', visible: true, cast: true, uniforms: DAP, bs: { x: b.c.x, y: b.c.y, z: b.c.z, r: b.r }, tag: 'ancient trees' }); }
    if (leafG.i.length) { const b = leafG.bounds(); items.push({ mesh: gfx.mesh(leafG.build()), prog: 'v10leaf', visible: true, cast: true, uniforms: WIND, bs: { x: b.c.x, y: b.c.y, z: b.c.z, r: b.r }, tag: 'ancient trees' }); } }

  return { cull(fr) { for (const s of sets) s.update(fr); } };
}
