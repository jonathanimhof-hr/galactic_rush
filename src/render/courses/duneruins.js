// GALACTIC RUSH V23 — Dune Expanse's obstacles, ruins out in the dunes and Sandport (dune.js calls this):
//   the obstacles, each drawn exactly where it collides: columns standing in the corridor (their shafts exactly the
//     obstacle's radius inside it, capitals and bases outside it: V25 the temple's portico and great hall, their shafts
//     carrying its ceiling), a column fallen across the hall's floor, a log jammed across the slot by a flash flood (V25),
//     blocks fallen from the walls (on their spheres); the tops of half-buried columns out in the dunes;
//   out in the dunes: a giant stone head half sunk in the sand, a toppled obelisk, the legs of a broken colossus;
//   Sandport: a caravan station on the open sand beside the start: domed adobe houses, a beacon tower, wind traps,
//     market awnings, landing pads with ships on them.
// (V23's temple facade, colossi and arches stood in V23's canyon; the slot canyon and the temple are duneslot.js's.)
// Everything is placed outside the corridor (okS) except the obstacles (tests/v25-dune-audit.mjs).
import { Vec3, Quat } from '../../math.js';
import { Geo, DET } from '../geo.js';
import { v3, P } from './common.js';
import { rockGeo } from './belt.js';
import { buildHauler, buildPatrol } from '../props.js';

const STONE = [0.82, 0.64, 0.46], DARKST = [0.62, 0.46, 0.32];
// a quaternion turning +z to d
const alignZ = d => { const z = d.clone().normalize(), up = Math.abs(z.y) > 0.95 ? v3(1, 0, 0) : v3(0, 1, 0), x = new Vec3().crossVectors(up, z).normalize(), y = new Vec3().crossVectors(z, x); return new Quat().fromBasis(x, y, z); };

export function buildDuneRuins(gfx, t, W, items) {
  const { okS, R, at } = W, g = new Geo(), lit = new Geo(), fabric = new Geo(), N = t.N;
  const ST = (k = 1.1) => [0, 0.8, k, 0]; // e16stone: plain stone
  const box = (geo, c, q, w, h, d, col, M) => { geo.M = M; geo.at(c.x, c.y, c.z, q).box(w, h, d, col); };
  const cyl = (geo, a, b, r0, r1, col, M, seg = 20) => { geo.M = M; const d = b.clone().sub(a), c = a.clone().add(b).scale(0.5); geo.at(c.x, c.y, c.z, alignZ(d)).cyl(r0, r1, d.len(), seg, col, true); };
  // the corridor's frame at sample i: x to the pilot's left, y up the corridor, z along it
  const fq = i => new Quat().fromBasis(t.bin[i].clone().scale(-1), t.nrm[i], t.tan[i]);
  // a frame facing the corridor from side s (its local +z toward the corridor's centre line, y up)
  const faceQ = (i, s) => { const z = v3(-t.bin[i].x * s, 0, -t.bin[i].z * s).normalize(); return new Quat().fromBasis(new Vec3().crossVectors(v3(0, 1, 0), z).normalize(), v3(0, 1, 0), z); };
  const floorY = (i, lat) => W.floorAt(i, lat);
  const mid = (tag, f) => { const a = at(tag); return a[Math.min(a.length - 1, Math.floor(f * a.length))]; };

  // ---------------------------------------------------------------- the obstacles, drawn where they collide
  const wood = new Geo();
  for (const o of t.obstacles) {
    const i = o.i, w = t.w[i], h = t.h[i], temple = ['portal', 'hall', 'apse'].includes(W.tagOf[i]);
    if (o.type === 'vbeam') { const topV = temple ? -h + 2 * h + 1.4 + 2.6 : h + 5, base = P(t, i, o.x, -h - 4), top = P(t, i, o.x, topV);
      cyl(g, base, top, o.r, o.r, STONE, ST(1.1), 24); // the shaft: exactly the obstacle's radius
      const n = temple ? 6 : 5; for (let k = 0; k < n; k++) { const y = -h - 2 + (topV + h + 2) * (k + 0.5) / n, a = P(t, i, o.x, y - 0.12), b = P(t, i, o.x, y + 0.12); cyl(g, a, b, o.r * 1.002, o.r * 1.002, DARKST, ST(1.1), 24); } // drum joints
      if (temple) { const cap = P(t, i, o.x, h + 0.6 + 0.9); box(g, cap, fq(i), o.r * 2.9, 1.8, o.r * 2.9, STONE, ST(1.2)); const ab = P(t, i, o.x, h + 2.4 + 1.1); box(g, ab, fq(i), o.r * 3.2, 1.2, o.r * 3.2, DARKST, ST(1.2)); } // its capital and abacus, over the corridor's top, under the beams
      else { const cap = P(t, i, o.x, topV + 1.1); box(g, cap, fq(i), o.r * 2.9, 2.2, o.r * 2.9, STONE, ST(1.2)); } }
    else if (o.type === 'hbeam' && o.kind === 'log') { // a log jammed across the slot, its ends wedged into the walls: sun-bleached, a stub of a branch
      const ext = w + 5, a = P(t, i, -ext, o.y), b = P(t, i, ext, o.y); wood.M = [0.4, 0.2, 0, 0]; const d = b.clone().sub(a), c = a.clone().add(b).scale(0.5);
      wood.at(c.x, c.y, c.z, alignZ(d)).cyl(o.r, o.r, d.len(), 14, [0.62, 0.58, 0.52, 1], true); const st = P(t, i, w + 2.5, o.y + o.r * 0.6); wood.at(st.x, st.y, st.z, alignZ(t.nrm[i].clone().add(t.bin[i]))).cyl(0.35, 0.18, 3, 8, [0.6, 0.56, 0.5, 1], true); }
    else if (o.type === 'hbeam' && o.kind === 'fallen') { // a column fallen across the hall, broken into its drums
      const ext = w + 1.2, n = 7; for (let k = 0; k < n; k++) { const l0 = -ext + 2 * ext * k / n + 0.08, l1 = -ext + 2 * ext * (k + 1) / n - 0.08; cyl(g, P(t, i, l0, o.y), P(t, i, l1, o.y), o.r, o.r, k % 2 ? STONE : DARKST, ST(1.1), 24); } }
    else if (o.type === 'hbeam') { const ext = w + 14, a = P(t, i, -ext, o.y), b = P(t, i, ext, o.y);
      cyl(g, a, b, o.r, o.r, DARKST, ST(1.1), 16); for (const s of [-1, 1]) box(g, P(t, i, s * (ext - 2), o.y), fq(i), 5, o.r * 2.8, o.r * 2.8, STONE, ST(1.1)); }
  }
  if (wood.i.length) items.push({ mesh: gfx.mesh(wood.build()), prog: 'c25wood', visible: true, cast: true, tag: 'obstacles' });
  const blockMesh = [0, 1, 2].map(s => gfx.mesh(rockGeo({ fam: 'frac', c: [0.72, 0.54, 0.38], craters: 0, fresh: 1.05, rough: 0.85 }, 2, 800 + s * 17, 0.97, 1.0).build()));
  for (const o of t.obstacles) if (o.type === 'sphere') items.push({ mesh: blockMesh[o.seed % 3], prog: 'pbrRock', pos: o.p, quat: new Quat().setAxisAngle(0.3, 1, 0.2, o.seed % 6), scale: o.r, cast: true, br: 1.04, visible: true, tag: 'obstacles' });

  let landmarks = 0;
  // ---------------------------------------------------------------- out in the dunes: a giant head, a toppled obelisk, a broken colossus
  const onSand = (x, z) => W.gridH(x, z);
  const place = (tag, f, side, lat, r) => { const i = mid(tag, f), p = P(t, i, side * (t.w[i] + lat), 0); p.y = onSand(p.x, p.z); return okS(v3(p.x, p.y + r * 0.5, p.z), r, 6) ? { i, p } : null; };
  { const a = place('dunes', 0.42, 1, 130, 40); if (a) { const { i, p } = a, q = faceQ(i, 1).multiply(new Quat().setAxisAngle(1, 0, 0, 0.25)), L = (x, y, z) => v3(x, y, z).applyQuat(q).add(p);
      g.M = ST(1.1); g.at(p.x, p.y + 6, p.z).sphere(19, 22, 16, STONE); box(g, L(0, 16, -4), q, 30, 14, 26, DARKST, ST(1.1)); box(g, L(0, 6, 17), q, 6, 9, 6, STONE, ST(1.1)); // the head sunk to its eyes, its headdress, its nose
      box(g, L(-7, 9, 15.5), q, 7, 2.2, 2, DARKST, ST(1.1)); box(g, L(7, 9, 15.5), q, 7, 2.2, 2, DARKST, ST(1.1)); landmarks++; } }
  { const a = place('jump2', 0.6, -1, 110, 46); if (a) { const { i, p } = a, d = v3(t.tan[i].x, -0.28, t.tan[i].z).normalize(), q = alignZ(d);
      g.M = ST(1.1); g.at(p.x, p.y + 4, p.z, q).cyl(5.5, 2.6, 80, 4, STONE, true); g.at(p.x + d.x * 41, p.y + 4 + d.y * 41, p.z + d.z * 41, q).cyl(2.6, 0.2, 5, 4, DARKST, true); landmarks++; } }
  { const a = place('storm', 0.3, 1, 120, 30); if (a) { const { i, p } = a, q = faceQ(i, 1);
      for (const sx of [-1, 1]) { const L = v3(sx * 5, 0, 0).applyQuat(q).add(p); cyl(g, v3(L.x, p.y - 4, L.z), v3(L.x, p.y + 22, L.z), 3.4, 3, STONE, ST(1.1), 14); box(g, v3(L.x, p.y + 1, L.z).addScaled(v3(0, 0, 1).applyQuat(q), 3), q, 6, 4, 12, DARKST, ST(1.1)); }
      box(g, v3(p.x, p.y + 23, p.z), q, 18, 4, 8, DARKST, ST(1.1)); landmarks++; } }
  // scattered drums and blocks half sunk in the sand along the dunes
  for (let k = 0; k < 70; k++) { const i = Math.floor(R() * N); if (!['dunes', 'jump1', 'jump2', 'storm', 'worm'].includes(W.tagOf[i])) continue; const side = R() < 0.5 ? -1 : 1, p = P(t, i, side * (t.w[i] + 40 + R() * 260), 0); p.y = onSand(p.x, p.z);
    const r = 1.6 + R() * 2.6; if (!okS(v3(p.x, p.y, p.z), r * 3, 6)) continue; const q = new Quat().setAxisAngle(R() - 0.5, 0.4, R() - 0.5, R() * 2);
    if (R() < 0.5) { g.M = ST(1.1); g.at(p.x, p.y + r * 0.3, p.z, q).cyl(r, r, r * 2.2, 16, R() < 0.5 ? STONE : DARKST, true); } else box(g, v3(p.x, p.y + r * 0.2, p.z), q, r * 2.4, r * 1.6, r * 3, R() < 0.5 ? STONE : DARKST, ST(1.1)); }

  // ---------------------------------------------------------------- Sandport, beside the start
  { const st = at('start'), home = at('home'); let houses = 0;
    const lots = []; for (let k = 0; k < 60; k++) { const i = (k % 2 ? st : home)[Math.floor(R() * (k % 2 ? st.length : home.length))], side = R() < 0.5 ? -1 : 1, lat = t.w[i] + 34 + R() * 170, p = P(t, i, side * lat, 0); p.y = onSand(p.x, p.z); lots.push({ i, side, p }); }
    for (const L0 of lots) { const { i, side, p } = L0, r = 6 + R() * 7, hgt = 5 + R() * 7; if (!okS(v3(p.x, p.y + hgt, p.z), r + hgt, 6)) continue; if (lots.some(o => o !== L0 && o.ok && o.p.dist(p) < r + o.r + 5)) continue; L0.ok = true; L0.r = r;
      const q = faceQ(i, side), adobe = [0.72 + R() * 0.08, 0.55 + R() * 0.07, 0.4 + R() * 0.05];
      if (R() < 0.6) { g.M = ST(1.1); g.at(p.x, p.y + hgt / 2 - 1, p.z, new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2)).cyl(r, r, hgt + 2, 20, adobe, true); g.at(p.x, p.y + hgt, p.z).sphere(r * 1.01, 18, 8, adobe); }
      else { box(g, v3(p.x, p.y + hgt / 2 - 1, p.z), q, r * 1.8, hgt + 2, r * 1.6, adobe, ST(1.1)); box(g, v3(p.x, p.y + hgt + 1, p.z), q, r * 1.9, 0.8, r * 1.7, adobe.map(c => c * 0.9), ST(1.1)); }
      const door = v3(0, 1.8, r * 0.98).applyQuat(q).add(v3(p.x, p.y, p.z)); box(lit, door, q, 2, 3.4, 0.3, [1, 0.62, 0.3], [0, 0.3, 5, 0]); houses++;
      if (R() < 0.3) { const a = v3(p.x + r * 0.6, p.y + hgt, p.z), b = a.clone().add(v3(0, 9 + R() * 8, 0)); cyl(g, a, b, 0.4, 0.3, [0.3, 0.28, 0.26], [0.6, 0.5, 3.1, 0], 6); box(lit, b, q, 0.6, 0.6, 0.6, [1, 0.2, 0.1], [0, 0.3, 5, 0]); } }
    // the beacon tower and wind traps
    { const i = st[Math.floor(st.length * 0.5)], p = P(t, i, -(t.w[i] + 60), 0); p.y = onSand(p.x, p.z); if (okS(v3(p.x, p.y + 30, p.z), 30, 6)) { const q = faceQ(i, -1);
        g.M = ST(1.1); g.at(p.x, p.y + 20, p.z, new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2)).cyl(6, 4, 44, 16, [0.84, 0.7, 0.52], true); box(g, v3(p.x, p.y + 43, p.z), q, 12, 3, 12, [0.7, 0.56, 0.4], ST(1.1));
        box(lit, v3(p.x, p.y + 46, p.z), q, 3, 3, 3, [1, 0.5, 0.15], [0, 0.3, 6, 0]); W.beacon = v3(p.x, p.y + 46, p.z); landmarks++; } }
    for (let k = 0; k < 9; k++) { const i = st[Math.floor(R() * st.length)], side = k % 2 ? 1 : -1, p = P(t, i, side * (t.w[i] + 22 + R() * 30), 0); p.y = onSand(p.x, p.z); if (!okS(v3(p.x, p.y + 9, p.z), 10, 4)) continue;
      cyl(g, v3(p.x, p.y - 1, p.z), v3(p.x, p.y + 16, p.z), 0.9, 0.6, [0.55, 0.5, 0.44], [0.6, 0.5, 3.1, 0], 10);
      for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2 + k, c = v3(p.x + Math.cos(a) * 1.4, p.y + 10, p.z + Math.sin(a) * 1.4); box(g, c, new Quat().setAxisAngle(0, 1, 0, -a), 2, 9, 0.2, [0.6, 0.56, 0.5], [0.6, 0.5, 3.1, 0]); } }
    // market awnings: striped cloth on poles
    for (let k = 0; k < 14; k++) { const i = st[Math.floor(R() * st.length)], side = k % 2 ? 1 : -1, p = P(t, i, side * (t.w[i] + 16 + R() * 12), 0); p.y = onSand(p.x, p.z); if (!okS(v3(p.x, p.y + 3, p.z), 6, 4)) continue;
      const q = faceQ(i, side), hue = [[0.75, 0.22, 0.14], [0.85, 0.66, 0.3], [0.24, 0.36, 0.55], [0.86, 0.82, 0.72]][k % 4];
      for (const [x, z] of [[-3, -2.5], [3, -2.5], [-3, 2.5], [3, 2.5]]) { const c = v3(x, 0, z).applyQuat(q).add(p); cyl(g, v3(c.x, p.y, c.z), v3(c.x, p.y + 3.4, c.z), 0.12, 0.12, [0.3, 0.24, 0.18], ST(1.1), 6); }
      fabric.M = [0, 0.8, 1, 0]; fabric.at(p.x, p.y + 3.6, p.z, q.clone().multiply(new Quat().setAxisAngle(1, 0, 0, 0.18))).box(6.6, 0.12, 5.6, [...hue, 0]); }
    // landing pads with ships on them
    for (const [f, side] of [[0.3, 1], [0.75, -1]]) { const i = st[Math.floor(f * st.length)], p = P(t, i, side * (t.w[i] + 110), 0); p.y = onSand(p.x, p.z); if (!okS(v3(p.x, p.y + 12, p.z), 34, 6)) continue;
      g.M = ST(1.1); g.at(p.x, p.y + 0.3, p.z, new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2)).cyl(28, 28, 1.4, 32, [0.5, 0.46, 0.42], true);
      for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; box(lit, v3(p.x + Math.cos(a) * 26, p.y + 1.1, p.z + Math.sin(a) * 26), new Quat(), 0.8, 0.3, 0.8, [1, 0.6, 0.2], [0, 0.3, 5, 0]); }
      items.push({ mesh: gfx.mesh(f < 0.5 ? buildHauler() : buildPatrol()), prog: 'pbr', pos: v3(p.x, p.y + (f < 0.5 ? 9 : 4), p.z), quat: new Quat().setAxisAngle(0, 1, 0, R() * 6), scale: f < 0.5 ? 0.35 : 1.6, visible: true, cast: true, tag: 'station' }); landmarks++; }
    W.houses = houses; }

  items.push({ mesh: gfx.mesh(g.build()), prog: 'e16stone', visible: true, cast: true, tag: 'ruins' });
  if (lit.i.length) items.push({ mesh: gfx.mesh(lit.build()), prog: 'e16stone', visible: true, tag: 'ruins lights' });
  if (fabric.i.length) items.push({ mesh: gfx.mesh(fabric.build()), prog: 'pbr', visible: true, cast: true, tag: 'station' });
  W.landmarks = landmarks;
  return {};
}
