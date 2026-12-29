// GALACTIC RUSH V16 — Eden Prime's works: Aurelia, the city of pale stone, gold domes, colonnades and gardens on the
// lake (palazzi, towers, domed halls, the palace, the sky bridge, the boulevard's canal and fountains, the quays, the
// city walls and gate); the drowned temple in the lake; the stone viaduct over the gorge and its gate towers; the
// tunnel's portals; the hill town on the terraces; the aqueduct over the plain; farms; sailing boats on the lake. Every
// piece is checked against the racing corridor; the pieces that stand in it (the course data's obstacles) are drawn
// exactly where they collide, along the corridor's own axes. Stone, roofs, metal, glass and lamps are one program
// (e16stone, edenkit.js): its material says which.
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo, QX, QY } from '../geo.js';
import { Chunks, ribbon, fq, P, movers, v3 } from './common.js';
import { fbm2 } from './v9kit.js';
import { release } from './v11kit.js';
import { column as classicColumn, dome } from './edenkit.js';

const STONE = { marble: [0.76, 0.74, 0.7], cream: [0.78, 0.7, 0.57], sand: [0.74, 0.62, 0.46], rose: [0.78, 0.62, 0.55], white: [0.8, 0.79, 0.76], grey: [0.56, 0.54, 0.5], ochre: [0.78, 0.58, 0.36], pale: [0.82, 0.74, 0.5], terra: [0.74, 0.48, 0.38] };
const WALLS = [STONE.marble, STONE.cream, STONE.sand, STONE.rose, STONE.white, STONE.ochre, STONE.pale, STONE.terra, STONE.cream];
const ROOF = { terra: [0.62, 0.3, 0.17], copper: [0.62, 0.42, 0.28], slate: [0.3, 0.34, 0.4] }, GOLD = [1, 0.77, 0.36], BRONZE = [0.62, 0.43, 0.26], LAMP = [1, 0.86, 0.6];
const MAT = (g, kind, vari = 0, gy = 0) => { g.M = [0, 0.6, kind + vari / 10 + 0.001, gy]; return g; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// a flat quad (a b c d round its edge) with its own normal
function quadW(g, a, b, c, d, col) { const n = new Vec3().crossVectors(new Vec3().subVectors(b, a), new Vec3().subVectors(d, a)).normalize(); g.quad(g.raw(a, n, col), g.raw(b, n, col), g.raw(c, n, col), g.raw(d, n, col)); }
function triW(g, a, b, c, col) { const n = new Vec3().crossVectors(new Vec3().subVectors(b, a), new Vec3().subVectors(c, a)).normalize(); g.tri(g.raw(a, n, col), g.raw(b, n, col), g.raw(c, n, col)); }
// a prism with flat faces (a polygonal tower stage), radius r0 at y0 to r1 at y1, with a top cap
function prism(g, x, z, y0, y1, r0, r1, sides, col, rot = 0, cap = true) {
  const A = k => rot + k / sides * Math.PI * 2;
  for (let k = 0; k < sides; k++) { const a = A(k), b = A(k + 1); quadW(g, v3(x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0), v3(x + Math.cos(b) * r0, y0, z + Math.sin(b) * r0), v3(x + Math.cos(b) * r1, y1, z + Math.sin(b) * r1), v3(x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1), col); }
  if (cap) { const c = g.raw(v3(x, y1, z), v3(0, 1, 0), col), ring = []; for (let k = 0; k <= sides; k++) { const a = A(k); ring.push(g.raw(v3(x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1), v3(0, 1, 0), col)); } for (let k = 0; k < sides; k++) g.tri(c, ring[k], ring[k + 1]); }
}
// a hip roof over a w x d rectangle (rotated by rot radians about y)
function hipRoof(g, x, z, y, hw, hd, rise, col, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot), W = (lx, ly, lz) => v3(x + lx * c - lz * s, y + ly, z + lx * s + lz * c);
  const long = hw >= hd, r = Math.min(hw, hd), e = [W(-hw, 0, -hd), W(hw, 0, -hd), W(hw, 0, hd), W(-hw, 0, hd)];
  const r0 = long ? W(-hw + r, rise, 0) : W(0, rise, -hd + r), r1 = long ? W(hw - r, rise, 0) : W(0, rise, hd - r);
  if (long) { quadW(g, e[0], e[1], r1, r0, col); quadW(g, e[2], e[3], r0, r1, col); triW(g, e[1], e[2], r1, col); triW(g, e[3], e[0], r0, col); }
  else { quadW(g, e[1], e[2], r1, r0, col); quadW(g, e[3], e[0], r0, r1, col); triW(g, e[0], e[1], r0, col); triW(g, e[2], e[3], r1, col); }
}
// a gable (pediment) over a portico: a triangular prism from a to b (the front edge), depth d, rise
function pediment(g, a, b, d, rise, out, col) {
  const m = new Vec3().lerpVectors(a, b, 0.5), top = m.clone(); top.y += rise; const o = out.clone().normalize().scale(d);
  const a2 = a.clone().sub(o), b2 = b.clone().sub(o), t2 = top.clone().sub(o);
  triW(g, a, b, top, col); triW(g, a2, b2, t2, col); quadW(g, a, top, t2, a2, col); quadW(g, top, b, b2, t2, col);
}
// a box between two points (a beam) with the given cross-section, its "up" toward up
function beamBox(g, a, b, sx, sy, col, up = v3(0, 1, 0)) {
  const d = new Vec3().subVectors(b, a), L = d.len(), z = d.clone().scale(1 / L), x = new Vec3().crossVectors(up, z).normalize(), y = new Vec3().crossVectors(z, x);
  g.at((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, new Quat().fromBasis(x, y, z)).box(sx, sy, L, col); return g;
}

export function buildEdenWorks(gfx, W, items) {
  const { t, hAt, clear, okS, nearI, at, MOUTHS, riverAt, lakeAt, cityM, EDEN } = W;
  const rng = makeRng(t.def.seed * 53 + 7), R = () => rng(), N = t.N;
  const ch = new Chunks(t, 56), far = new Chunks(t, 160);
  const okBox = (x, y, z, hx, hy, hz, m = 6) => clear.box(v3(x, y, z), v3(hx, 0, 0), v3(0, hy, 0), v3(0, 0, hz), m);
  // a rotation taking a cylinder's axis (+Z) to the corridor's up axis at sample i (a vbeam's line), and a horizontal
  // frame along the course (its x across, z along) for upright piers
  const upQ = i => { const up = t.nrm[i], tn = t.tan[i]; return new Quat().fromBasis(new Vec3().crossVectors(up, tn).normalize(), tn.clone().scale(-1), up.clone()); };
  const flatQ = i => { const tn = v3(t.tan[i].x, 0, t.tan[i].z).normalize(); return new Quat().fromBasis(v3(tn.z, 0, -tn.x), v3(0, 1, 0), tn); };
  const S = p => ch.get(nearI(p), 'st'), M = p => ch.get(nearI(p), 'mt'), D = p => ch.get(nearI(p), 'sd'), Lt = p => ch.get(nearI(p), 'lit');
  const lamps = [], fountains = [];
  const lamp = (g, p, s = 1) => { MAT(g, 5); g.at(p.x, p.y, p.z).box(0.7 * s, 0.9 * s, 0.7 * s, LAMP); lamps.push({ p: p.clone(), s: 2.6 * s }); };
  const park = W.park;

  // ================================================================ AURELIA
  // ---- buildings
  const palazzo = (x, z, hw, hd, hgt, gy, o = {}) => {
    const p = v3(x, gy, z), g = S(p), gm = M(p), wall = o.wall || WALLS[Math.floor(R() * WALLS.length)], vari = o.vari ?? Math.floor(R() * 9);
    MAT(g, 1, 0, gy).at(x, gy + 0.9, z).box(2 * hw + 1.2, 1.8, 2 * hd + 1.2, STONE.grey.map(c => c * 1.1));
    MAT(g, 0, vari, gy).at(x, gy + hgt / 2, z).box(2 * hw, hgt, 2 * hd, wall);
    MAT(g, 1, 0, gy).at(x, gy + hgt + 0.5, z).box(2 * hw + 1.8, 1.2, 2 * hd + 1.8, wall.map(c => c * 1.04)); g.at(x, gy + hgt - 1.2, z).box(2 * hw + 0.8, 0.6, 2 * hd + 0.8, wall);
    const roof = o.roof || (R() < 0.6 ? 'hip' : R() < 0.6 ? 'flat' : 'dome'), top = gy + hgt + 1.1;
    if (roof === 'hip') { const rc = R() < 0.6 ? ROOF.terra : R() < 0.6 ? ROOF.copper : ROOF.slate; MAT(g, 2, rc === ROOF.terra ? 0 : 5); hipRoof(g, x, z, top, hw + 0.9, hd + 0.9, Math.min(hw, hd) * 0.42, rc); return top + Math.min(hw, hd) * 0.42; }
    if (roof === 'flat') { MAT(g, 1, 0, gy); for (const [ax, az, L, alongX] of [[0, -hd, 2 * hw, 1], [0, hd, 2 * hw, 1], [-hw, 0, 2 * hd, 0], [hw, 0, 2 * hd, 0]]) g.at(x + ax, top + 0.6, z + az).box(alongX ? L : 0.6, 1.2, alongX ? 0.6 : L, wall);
      if (R() < 0.5) { MAT(g, 2, 0); hipRoof(g, x, z, top, hw * 0.4, hd * 0.4, Math.min(hw, hd) * 0.3, ROOF.terra); } return top + 1.2; }
    MAT(gm, 3, R() < 0.5 ? 1 : 7); return dome(MAT(g, 1, 0, gy), gm, x, top, z, Math.min(hw, hd) * 0.62, 1.15, Math.min(hw, hd) * 0.35, 16, wall, R() < 0.5 ? GOLD : ROOF.copper);
  };
  const tower = (x, z, gy, r, hgt, o = {}) => {
    const p = v3(x, gy, z), g = S(p), gm = M(p), wall = o.wall || WALLS[Math.floor(R() * WALLS.length)], sides = o.sides || (R() < 0.5 ? 8 : 12), rot = Math.PI / sides, vari = Math.floor(R() * 6);
    MAT(g, 1, 0, gy); prism(g, x, z, gy - 2, gy + 7, r * 1.35, r * 1.3, sides, STONE.grey, rot);
    MAT(g, 0, vari, gy + 7); prism(g, x, z, gy + 7, gy + hgt * 0.68, r, r * 0.93, sides, wall, rot);
    MAT(g, 1, 0, gy); prism(g, x, z, gy + hgt * 0.68, gy + hgt * 0.68 + 1.4, r * 1.14, r * 1.12, sides, wall, rot);
    MAT(g, 0, vari, gy + 7); prism(g, x, z, gy + hgt * 0.68 + 1.4, gy + hgt * 0.9, r * 0.82, r * 0.78, sides, wall, rot);
    const y0 = gy + hgt * 0.9, nc = sides, cr = r * 0.72; MAT(g, 1, 0, gy); prism(g, x, z, y0, y0 + 1, r * 0.86, r * 0.86, sides, wall, rot);
    for (let k = 0; k < nc; k++) { const a = k / nc * Math.PI * 2 + rot; classicColumn(D(p), x + Math.cos(a) * cr, y0 + 1, y0 + 10, z + Math.sin(a) * cr, Math.max(0.45, r * 0.07), wall, 12); }
    prism(MAT(g, 1, 0, gy), x, z, y0 + 1, y0 + 9.5, r * 0.45, r * 0.45, sides, wall.map(c => c * 0.9), rot, false); prism(g, x, z, y0 + 10, y0 + 11.6, r * 0.88, r * 0.84, sides, wall, rot);
    const top = y0 + 11.6;
    if (o.spire || R() < 0.45) { MAT(gm, 3, 1); gm.at(x, top + r * 1.3, z, QX(-90)).cyl(r * 0.62, 0.12, r * 2.6, sides * 2, GOLD, true); return top + r * 2.6; }
    MAT(gm, 3, R() < 0.6 ? 1 : 7); return dome(g, gm, x, top, z, r * 0.7, 1.25, 0, 12, wall, R() < 0.6 ? GOLD : ROOF.copper);
  };
  const domeHall = (x, z, gy, r, face = v3(-1, 0, 0)) => {
    const p = v3(x, gy, z), g = S(p), gm = M(p), wall = STONE.marble;
    MAT(g, 1, 0, gy).at(x, gy + 1, z).box(2.6 * r, 2, 2.6 * r, STONE.grey); MAT(g, 0, 6, gy + 2).at(x, gy + 2 + r * 0.32, z).box(2.4 * r, r * 0.64, 2.4 * r, wall);
    MAT(g, 1, 0, gy).at(x, gy + 2 + r * 0.66, z).box(2.5 * r, 1.4, 2.5 * r, wall);
    MAT(g, 0, 4, gy + 2 + r * 0.7); prism(g, x, z, gy + 2 + r * 0.7, gy + 2 + r * 1.2, r * 0.82, r * 0.82, 16, wall, 0, false);
    MAT(gm, 3, R() < 0.55 ? 1 : 7); const top = dome(MAT(g, 1, 0, gy), gm, x, gy + 2 + r * 1.2, z, r * 0.84, 1.1, 0, 16, wall, R() < 0.55 ? GOLD : ROOF.copper);
    // a portico of columns under a pediment on the face toward the boulevard
    const f = face.clone().normalize(), sd = v3(-f.z, 0, f.x), front = v3(x, gy, z).addScaled(f, 1.2 * r + 9), nc = 6, cw = r * 0.9;
    for (let k = 0; k < nc; k++) { const c = front.clone().addScaled(sd, (k / (nc - 1) - 0.5) * 2 * cw); classicColumn(D(p), c.x, gy + 2, gy + 2 + r * 0.6, c.z, Math.max(0.7, r * 0.05), wall, 16); }
    MAT(g, 1, 0, gy); beamBox(g, front.clone().addScaled(sd, -cw - 1.5).add(v3(0, gy + 2 + r * 0.6 + 0.9 - front.y, 0)), front.clone().addScaled(sd, cw + 1.5).add(v3(0, gy + 2 + r * 0.6 + 0.9 - front.y, 0)), 10, 1.8, wall);
    const pa = front.clone().addScaled(sd, -cw - 1.5).addScaled(f, 4), pb = front.clone().addScaled(sd, cw + 1.5).addScaled(f, 4); pa.y = pb.y = gy + 2 + r * 0.6 + 1.8; pediment(g, pa, pb, 9, r * 0.22, f, wall);
    MAT(g, 1, 0, gy).at(front.x - f.x * 1, gy + 1, front.z - f.z * 1).box(Math.abs(sd.x) * 2 * cw + 10, 2, Math.abs(sd.z) * 2 * cw + 10, STONE.grey);
    return top; };

  // ---- the palace of Aurelia beside the start: a great gold dome on a drum, four towers, a portico facing the grid
  { const x = 190, z = 140, gy = hAt(x, z); if (okBox(x, gy + 60, z, 70, 60, 60, 8)) { const p = v3(x, gy, z), g = S(p), gm = M(p);
      MAT(g, 1, 0, gy).at(x, gy + 1.5, z).box(120, 3, 100, STONE.grey); MAT(g, 0, 7, gy + 3).at(x, gy + 3 + 16, z).box(108, 32, 88, STONE.marble);
      MAT(g, 1, 0, gy).at(x, gy + 35.6, z).box(112, 1.8, 92, STONE.marble); for (const [ax, az, L, ax2] of [[0, -44, 108, 1], [0, 44, 108, 1], [-54, 0, 88, 0], [54, 0, 88, 0]]) g.at(x + ax, gy + 37.2, z + az).box(ax2 ? L : 1, 1.6, ax2 ? 1 : L, STONE.marble);
      MAT(g, 0, 4, gy + 36); prism(g, x, z, gy + 36.5, gy + 58, 30, 30, 24, STONE.marble, 0, false);
      for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; classicColumn(D(p), x + Math.cos(a) * 31.6, gy + 36.5, gy + 56, z + Math.sin(a) * 31.6, 0.9, STONE.white, 12); }
      MAT(g, 1, 0, gy); prism(g, x, z, gy + 56, gy + 58.5, 33, 33, 24, STONE.marble, 0, true);
      MAT(gm, 3, 1); const top = dome(MAT(g, 1, 0, gy), gm, x, gy + 58.5, z, 30, 1.18, 0, 24, STONE.marble, GOLD); void top;
      for (const [ax, az] of [[-48, -38], [48, -38], [-48, 38], [48, 38]]) tower(x + ax, z + az, gy + 3, 7, 66, { wall: STONE.marble, sides: 8, spire: false });
      const f = v3(-1, 0, 0), front = v3(x - 54 - 10, gy, z); for (let k = 0; k < 10; k++) classicColumn(D(p), front.x, gy + 3, gy + 26, z + (k / 9 - 0.5) * 60, 1.3, STONE.white, 20);
      MAT(g, 1, 0, gy); g.at(front.x, gy + 27.4, z).box(10, 2.8, 64, STONE.marble); pediment(g, v3(front.x - 4, gy + 28.8, z - 32), v3(front.x - 4, gy + 28.8, z + 32), 10, 9, f, STONE.marble);
      for (let k = 0; k < 6; k++) g.at(front.x - 6 - k * 1.2, gy + 3 - 0.25 - k * 0.5, z).box(2, 0.5, 64, STONE.grey); } }
  // ---- towers framing the start line, and the two towers that carry the sky bridge
  for (const s of [-1, 1]) { const x = s * 56, z = 26, gy = hAt(x, z); if (okBox(x, gy + 55, z, 12, 55, 12, 6)) tower(x, z, gy, 8.5, 92, { wall: STONE.white, sides: 8, spire: true }); }
  { const sb = t.obstacles.find(o => o.kind === 'skybridge'), i = sb.i, w = t.w[i], q = fq(t, i);
    const ends = [-1, 1].map(s => { const b = P(t, i, s * (w + 15), 0); b.y = hAt(b.x, b.z); return b; });
    for (const b of ends) tower(b.x, b.z, b.y, 9.5, 120, { wall: STONE.marble, sides: 12 });
    // the sky bridge: a glass tube of exactly the obstacle's radius on bronze rings (within 0.25 m of it), from tower to tower
    const a = P(t, i, -(w + 15) + 9, sb.y), b = P(t, i, w + 15 - 9, sb.y), g = S(a), gm = M(a), L = a.dist(b), d = new Vec3().subVectors(b, a).normalize();
    MAT(g, 4, 0); g.at((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, q.clone().multiply(QY(90))).cyl(sb.r, sb.r, L, 20, [0.5, 0.62, 0.66], false);
    MAT(gm, 3, 2); for (let k = 0; k <= Math.round(L / 4); k++) { const c = a.clone().addScaled(d, k * L / Math.round(L / 4)); gm.at(c.x, c.y, c.z, q.clone().multiply(QY(90))).cyl(sb.r + 0.22, sb.r + 0.22, 0.45, 20, BRONZE, false); }
    MAT(gm, 3, 2); beamBox(gm, a.clone().addScaled(t.nrm[i], -sb.r + 0.15), b.clone().addScaled(t.nrm[i], -sb.r + 0.15), 2.4, 0.3, BRONZE, t.nrm[i]); }
  // ---- the city's blocks: palazzi, towers near the boulevard, domed halls, gardens between
  const corridorD = (x, z) => { const i = nearI(v3(x, 0, z)), p = t.pos[i]; return Math.hypot(p.x - x, p.z - z); };
  let nb = 0;
  for (let gx = -12; gx <= 12; gx++) for (let gz = -13; gz <= 14; gz++) {
    if (gx === 0) continue; const x = Math.sign(gx) * (47 + (Math.abs(gx) - 1) * 44) + (R() - 0.5) * 4, z = -580 + gz * 44 + (R() - 0.5) * 4;
    if (cityM(x, z) < 0.62 || lakeAt(x, z) < 20 || riverAt(x, z).d < 12 || park(x, z)) continue;
    if (Math.hypot(x - 190, z - 140) < 95) continue; // the palace
    const gy = hAt(x, z), dc = corridorD(x, z), roll = R();
    let hw = (Math.abs(gx) === 1 ? 10 : 12) + R() * 8, hd = 12 + R() * 8, kind = dc < 150 ? (roll < 0.36 ? 'tower' : 'pal') : dc < 380 ? (roll < 0.12 ? 'hall' : roll < 0.22 ? 'tower' : 'pal') : 'pal';
    let hgt = kind === 'tower' ? (dc < 150 ? 64 : 44) + R() * 66 : dc < 150 ? 30 + R() * 22 : dc < 380 ? 18 + R() * 16 : 12 + R() * 10;
    const need = kind === 'tower' ? [9.5, hgt + 30] : kind === 'hall' ? [24, 50] : [Math.max(hw, hd), hgt + 14];
    let ok = okBox(x, gy + need[1] / 2, z, need[0] + 2, need[1] / 2, need[0] + 2, 6);
    if (!ok && kind !== 'pal') { kind = 'pal'; hgt = 18 + R() * 8; ok = okBox(x, gy + (hgt + 14) / 2, z, Math.max(hw, hd) + 2, (hgt + 14) / 2, Math.max(hw, hd) + 2, 6); }
    if (!ok) { hw *= 0.65; hd *= 0.65; hgt = Math.min(hgt, 14); ok = okBox(x, gy + (hgt + 10) / 2, z, Math.max(hw, hd) + 2, (hgt + 10) / 2, Math.max(hw, hd) + 2, 6); }
    if (!ok) continue;
    if (kind === 'tower') tower(x, z, gy, 7 + R() * 3, hgt); else if (kind === 'hall') domeHall(x, z, gy, 18 + R() * 5, v3(-Math.sign(x), 0, 0)); else palazzo(x, z, hw, hd, hgt, gy);
    nb++; }
  W.buildings = nb;
  // ---- colonnades along both sides of the boulevard, and its canal with fountains under the corridor
  { const ST = at('start'), FN = at('final'), line = [...FN.filter(i => t.pos[i].x > -1 && t.pos[i].x < 1 && t.pos[i].z > -430), ...ST];
    for (const s of [-1, 1]) for (let k = 0; k < line.length; k += 2) { const i = line[k], p = t.pos[i], x = s * 40, z = p.z, gy = hAt(x, z); if (Math.abs(p.x) > 1) continue;
      if (z > -340 && z < 280 && Math.round(z / 4) % 2 === 0 && okS(v3(x, gy + 10, z), 2, 3)) { classicColumn(D(v3(x, 0, z)), x, gy, gy + 17, z, 0.95, STONE.white, 16); if (Math.round(z / 4) % 6 === 0) lamp(Lt(v3(x, 0, z)), v3(x - s * 1.2, gy + 12, z), 0.7); } }
    for (const s of [-1, 1]) { const x = s * 40; for (let z = -336; z < 278; z += 24) { const gy = hAt(x, z); if (okS(v3(x, gy + 18, z + 12), 3, 2)) MAT(S(v3(x, 0, z)), 1, 0, gy).at(x, gy + 18.2, z + 12).box(3.2, 2.4, 24.4, STONE.marble); } }
    // a raised reflecting canal down the middle of the boulevard (its water 0.6 m above the paving between stone curbs)
    const cn = new Geo(); cn.M = [0.4, 0, 1, 0.6]; const cw = 6, Z0c = -330, Z1c = 276;
    { const g = S(v3(0, 0, 0)); MAT(g, 1, 0, 5); for (const s of [-1, 1]) for (let z = Z0c; z < Z1c; z += 30) { const gy = hAt(s * (cw + 0.6), z + 15); g.at(s * (cw + 0.6), gy + 0.35, z + 15).box(1.2, 1.5, 30.2, STONE.marble); }
      for (const z of [Z0c, Z1c]) { const gy = hAt(0, z); g.at(0, gy + 0.35, z).box(2 * cw + 2.4, 1.5, 1.2, STONE.marble); } }
    for (let z = Z0c; z <= Z1c; z += 6) { const y = hAt(0, z) + 0.6, a = cn.raw(v3(-cw, y, z), v3(0, 1, 0), [0.06, 0.2, 0.2, 0.06]), b = cn.raw(v3(cw, y, z), v3(0, 1, 0), [0.06, 0.2, 0.2, 0.06]); if (z > Z0c) cn.quad(a - 2, a, b, b - 2); }
    items.push({ mesh: gfx.mesh(cn.build()), prog: 'e16water', visible: true, uniforms: { uBank: [0.5, 0.5, 0.46], uDeepW: [0.03, 0.1, 0.1] }, bs: { x: 0, y: 6, z: -30, r: 320 }, maxDist: 4000, tag: 'canal' });
    for (let z = -290; z < 260; z += 90) { const gy = hAt(0, z); if (!okS(v3(0, gy + 4, z), 6, 1.5)) continue; const g = S(v3(0, 0, z)); MAT(g, 1, 0, gy); prism(g, 0, z, gy - 0.2, gy + 1.4, 4.6, 4.6, 16, STONE.marble, 0, false); prism(g, 0, z, gy + 1.4, gy + 1.6, 5, 5, 16, STONE.marble, 0, true);
      classicColumn(D(v3(0, 0, z)), 0, gy + 1.6, gy + 5, z, 0.7, STONE.white, 12, false); fountains.push(v3(0, gy + 5.2, z)); } }
  // ---- the quays: stone walls along the lake shore and the river inside the city, a balustrade and lamps on top
  { const quay = (a, b) => { const g = S(a), d = b.dist(a); if (d < 1) return; MAT(g, 1, 0, 0); beamBox(g, v3(a.x, 1.7, a.z), v3(b.x, 1.7, b.z), 2.2, 9.6, STONE.cream.map(c => c * 0.92)); beamBox(g, v3(a.x, 7, a.z), v3(b.x, 7, b.z), 0.6, 1.1, STONE.marble); };
    let prev = null; for (let x = -520; x <= 300; x += 10) { let zs = null; for (let z = 520; z < 900; z += 3) if (lakeAt(x, z) < 0) { zs = z; break; } if (zs === null || cityM(x, zs) < 0.5) { prev = null; continue; } const p = v3(x, 0, zs - 1); if (prev && prev.dist(p) < 30) quay(prev, p); if (Math.round(x / 10) % 4 === 0) lamp(Lt(p), v3(p.x, 9, p.z - 1.5), 0.8); prev = p; }
    const A = EDEN.rivers.find(r => r.id === 'aurel').pts; for (let k = 0; k < A.length - 1; k++) { const [ax, az, , aw] = A[k], [bx, bz, , bw] = A[k + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 14), L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L, nz = (bx - ax) / L;
      for (let s = 0; s < n; s++) { const u0 = s / n, u1 = (s + 1) / n; for (const sd of [-1, 1]) { const w0 = aw + (bw - aw) * u0 + 1.2, w1 = aw + (bw - aw) * u1 + 1.2, p0 = v3(ax + (bx - ax) * u0 + nx * sd * w0, 0, az + (bz - az) * u0 + nz * sd * w0), p1 = v3(ax + (bx - ax) * u1 + nx * sd * w1, 0, az + (bz - az) * u1 + nz * sd * w1);
        if (cityM(p0.x, p0.z) > 0.5 && okS(v3(p0.x, 4, p0.z), 3, 1)) quay(p0, p1); } } } }
  // ---- bridges over the Aurel: the one the final straight crosses (under the corridor), two on the west side
  const archBridge = (c, dir, len, wid, deckY, riverY) => { const g = S(c), f = dir.clone().normalize(), sd = v3(-f.z, 0, f.x);
    MAT(g, 1, 0, 0); for (const s of [-1, 1]) { for (let k = 0; k <= 16; k++) { const u = k / 16, x = (u - 0.5) * len, ay = riverY + 1 + (deckY - riverY - 3.4) * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)); const p = c.clone().addScaled(f, x).addScaled(sd, s * wid / 2);
        if (k < 16) { const u2 = (k + 1) / 16, x2 = (u2 - 0.5) * len, ay2 = riverY + 1 + (deckY - riverY - 3.4) * Math.sqrt(Math.max(0, 1 - (2 * u2 - 1) ** 2)), p2 = c.clone().addScaled(f, x2).addScaled(sd, s * wid / 2);
          quadW(g, v3(p.x, ay, p.z), v3(p2.x, ay2, p2.z), v3(p2.x, deckY, p2.z), v3(p.x, deckY, p.z), STONE.cream); } } }
    for (let k = 0; k < 16; k++) { const u = k / 16, u2 = (k + 1) / 16, A1 = c.clone().addScaled(f, (u - 0.5) * len), A2 = c.clone().addScaled(f, (u2 - 0.5) * len), y1 = riverY + 1 + (deckY - riverY - 3.4) * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)), y2 = riverY + 1 + (deckY - riverY - 3.4) * Math.sqrt(Math.max(0, 1 - (2 * u2 - 1) ** 2));
      quadW(g, v3(A1.x - sd.x * wid / 2, y1, A1.z - sd.z * wid / 2), v3(A2.x - sd.x * wid / 2, y2, A2.z - sd.z * wid / 2), v3(A2.x + sd.x * wid / 2, y2, A2.z + sd.z * wid / 2), v3(A1.x + sd.x * wid / 2, y1, A1.z + sd.z * wid / 2), STONE.cream.map(v => v * 0.85)); }
    g.at(c.x, deckY + 0.4, c.z, QY(-Math.atan2(f.z, f.x) * 57.2958)).box(len + 6, 0.8, wid + 1.4, STONE.marble); for (const s of [-1, 1]) { const a = c.clone().addScaled(f, -len / 2 - 3).addScaled(sd, s * (wid / 2 + 0.4)), b = c.clone().addScaled(f, len / 2 + 3).addScaled(sd, s * (wid / 2 + 0.4)); a.y = b.y = deckY + 1.4; beamBox(g, a, b, 0.6, 1.2, STONE.marble); } };
  { const A = riverAt(0, -378); if (okBox(0, 3, -378, 26, 4, 8, 1.5)) archBridge(v3(0, 0, -378), v3(0, 0, 1), 2 * A.w + 8, 40, 6.4, A.y); }
  for (const zb of [300, 0]) { let bx = -410, bd = 1e9; for (let x = -480; x < -340; x += 2) { const r = riverAt(x, zb); if (r.d < bd) { bd = r.d; bx = x; } } const A = riverAt(bx, zb); archBridge(v3(bx, 0, zb), v3(1, 0, 0), 2 * A.w + 8, 14, 6.6, A.y); }
  // ---- the city walls and the gate the final straight passes through: two towers and an arch high over the corridor
  { const ids = at('final'), gi = ids.find(i => t.pos[i].x > -1 && t.pos[i].z > -345) ?? ids[ids.length - 40], w = t.w[gi], h = t.h[gi], q = fq(t, gi), c0 = t.pos[gi];
    const T = (s, y, out = 0) => P(t, gi, s * (w + 12 + out), y), g = S(c0), gm = M(c0);
    for (const s of [-1, 1]) { const b = T(s, 0); const gy = hAt(b.x, b.z); MAT(g, 0, 8, gy); prism(g, b.x, b.z, gy - 1, c0.y + h + 26, 8, 7.6, 8, STONE.sand, Math.PI / 8, false);
      MAT(g, 1, 0, gy); prism(g, b.x, b.z, c0.y + h + 26, c0.y + h + 28, 8.8, 8.8, 8, STONE.sand, Math.PI / 8); MAT(gm, 3, 1); gm.at(b.x, c0.y + h + 40, b.z, QX(-90)).cyl(7, 0.2, 24, 16, GOLD, true); }
    // the arch: voussoirs from tower to tower, springing 4 m above the corridor's roof
    const spring = h + 4, span = w + 12 - 7.5, rise = 18; MAT(g, 1, 0, 0);
    for (let k = 0; k < 18; k++) { const a0 = Math.PI * k / 18, a1 = Math.PI * (k + 1) / 18, p0 = P(t, gi, -Math.cos(a0) * span, spring + Math.sin(a0) * rise), p1 = P(t, gi, -Math.cos(a1) * span, spring + Math.sin(a1) * rise);
      const m = new Vec3().lerpVectors(p0, p1, 0.5), d = new Vec3().subVectors(p1, p0), up = new Vec3().crossVectors(t.tan[gi], d).normalize(); m.addScaled(up, 2.6); beamBox(g, m.clone().addScaled(d, -0.52), m.clone().addScaled(d, 0.52), 9, 5.6, STONE.sand.map(c => c * (k % 2 ? 0.95 : 1.02)), up); }
    { const a = P(t, gi, -(w + 12), spring + rise + 7), b = P(t, gi, w + 12, spring + rise + 7); beamBox(g, a, b, 10, 8, STONE.sand); MAT(gm, 3, 1); const m = new Vec3().lerpVectors(a, b, 0.5); gm.at(m.x, m.y + 8, m.z, QX(-90)).cyl(3.2, 0.1, 9, 12, GOLD, true); void q; }
    // the walls running off either side, crenellated
    for (const s of [-1, 1]) { let prevT = null; for (let k = 0; k < 16; k++) { const d = w + 21 + k * 22, b = T(s, 0, d - (w + 12)), gy = hAt(b.x, b.z); if (riverAt(b.x, b.z).d < 4 || lakeAt(b.x, b.z) < 4) break; const top = gy + 17;
        if (prevT) { if (!okBox((prevT.x + b.x) / 2, (top + prevT.y) / 2 - 8, (prevT.z + b.z) / 2, 11, 10, 11, 2)) break; MAT(g, 1, 0, 0); beamBox(g, v3(prevT.x, (prevT.y + top) / 2 - 9, prevT.z), v3(b.x, (prevT.y + top) / 2 - 9, b.z), 5, 20, STONE.sand);
          for (let m = 0; m < 5; m++) { const u = (m + 0.5) / 5, c = v3(prevT.x + (b.x - prevT.x) * u, (prevT.y + top) / 2 + 2, prevT.z + (b.z - prevT.z) * u); g.at(c.x, c.y, c.z).box(2.4, 2.2, 2.4, STONE.sand); } }
        if (k % 4 === 3) { MAT(g, 0, 8, gy); prism(g, b.x, b.z, gy - 1, top + 8, 5.5, 5.2, 8, STONE.sand, Math.PI / 8); MAT(g, 2, 0); hipRoof(g, b.x, b.z, top + 8, 5.8, 5.8, 5, ROOF.terra); }
        prevT = v3(b.x, top, b.z); } } }

  // ================================================================ THE OBSTACLES THAT ARE WORKS
  // a column whose shaft follows the corridor's up axis through the corridor (the vbeam's line): the base on the
  // ground below, the capital and what crowns it above the corridor's roof
  const axisColumn = (o, crown) => { const i = o.i, Nn = t.nrm[i], base = P(t, i, o.x, 0), g = S(base), gm = M(base), up = v3(Nn.x, Nn.y, Nn.z);
    const s0 = (hAt(base.x, base.z) - base.y) / up.y - 1.5, s1 = t.h[i] + (crown === 'statue' ? 5 : 7), n = 8;
    // the shaft as stacked drums along the axis (each exactly the collision radius, fluted at 0.94 between flutes)
    for (let k = 0; k < n; k++) { const a = base.clone().addScaled(up, s0 + (s1 - s0) * k / n), b = base.clone().addScaled(up, s0 + (s1 - s0) * (k + 1) / n); MAT(g, 1, 0, 0);
      g.at((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, upQ(i)).cyl(o.r, o.r, a.dist(b) + 0.02, 24, STONE.white, false); }
    const foot = base.clone().addScaled(up, s0), top = base.clone().addScaled(up, s1);
    MAT(g, 1, 0, 0); prism(g, foot.x, foot.z, foot.y - 2, foot.y + 3, o.r + 3.2, o.r + 2.8, 4, STONE.grey, Math.PI / 4); prism(g, foot.x, foot.z, foot.y + 3, foot.y + 4.2, o.r + 0.9, o.r + 0.9, 24, STONE.white, 0);
    prism(g, top.x, top.z, top.y, top.y + 1.2, o.r * 1.05, o.r + 0.9, 24, STONE.white); g.at(top.x, top.y + 1.8, top.z).box(2 * (o.r + 0.9) / Math.SQRT2, 1.2, 2 * (o.r + 0.9) / Math.SQRT2, STONE.white);
    const y = top.y + 2.4; MAT(gm, 3, 1);
    if (crown === 'statue') { gm.at(top.x, y + 1.2, top.z, QX(-90)).cyl(1.6, 1.2, 2.4, 16, BRONZE, true); gm.at(top.x, y + 5, top.z, QX(-90)).cyl(1.1, 0.7, 5.6, 14, GOLD, true); gm.at(top.x, y + 8.6, top.z).sphere(0.9, 12, 8, GOLD);
      for (const s of [-1, 1]) beamBox(gm, v3(top.x, y + 6.8, top.z), v3(top.x + s * 4.2, y + 10.5, top.z + 1), 0.4, 2.2, GOLD); }
    else { gm.at(top.x, y + 1.6, top.z, QX(-90)).lathe([[0.6, 0], [2.6, 1.6], [3, 2.4], [2.6, 2.7]], 20, GOLD); MAT(Lt(top), 5); Lt(top).at(top.x, y + 3.6, top.z, QX(-90)).lathe([[2.3, 0], [1.2, 2.4], [0.1, 4.6]], 16, [1, 0.7, 0.35]); lamps.push({ p: v3(top.x, y + 4.5, top.z), s: 9, flame: true }); }
    return top; };
  for (const o of t.obstacles) {
    if (o.kind === 'column') axisColumn(o, 'flame');
    else if (o.kind === 'statue') { const top = axisColumn(o, 'statue');
      // a garden terrace round the statue: a balustrade on the far side and cypresses (edenflora.js) beside it
      const i = o.i; for (let k = -3; k <= 3; k++) { const p = P(t, i + k * 3, o.x + 14, 0); p.y = hAt(p.x, p.z); if (okS(v3(p.x, p.y + 1, p.z), 1.5, 1)) MAT(S(p), 1, 0, p.y).at(p.x, p.y + 0.6, p.z).box(1.2, 1.2, 1.2, STONE.white); } void top; }
    else if (o.kind === 'pillar') { // a pillar of the drowned temple, from the lake bed, leaning with the corridor, broken off above the roof
      const i = o.i, up = t.nrm[i].clone(), base = P(t, i, o.x, 0), g = S(base), s0 = (hAt(base.x, base.z) - base.y) / up.y - 1, s1 = t.h[i] + 4 + (o.i % 3) * 3, n = 9;
      for (let k = 0; k < n; k++) { const a = base.clone().addScaled(up, s0 + (s1 - s0) * k / n), b = base.clone().addScaled(up, s0 + (s1 - s0) * (k + 1) / n);
        MAT(g, 1, 0, 0); g.at((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, upQ(i)).cyl(o.r * (k % 2 ? 0.99 : 1.02), o.r * (k % 2 ? 0.99 : 1.02), a.dist(b) - 0.08, 24, STONE.cream.map(c => c * (0.82 + 0.06 * (k % 3))), false); }
      const top = base.clone().addScaled(up, s1); g.at(top.x, top.y + 0.6, top.z, QY(o.i * 13)).polyRock(1, o.i, [...STONE.cream.map(c => c * 0.85), 0], { planes: 10, lo: 0.8, hi: 1.0, stretch: [o.r * 0.98, 1.4, o.r * 0.98], seg: 0.5, rings: 1 }); }
  }
  // the rest of the drowned temple beyond the corridor: its colonnade standing out of the water, fallen drums, the
  // steps of its platform just under the surface
  for (const o of t.obstacles.filter(o => o.kind === 'pillar')) { const i = o.i, sd = Math.sign(o.x); const pts = [];
    for (let a = -2; a <= 2; a++) for (const lat of [36, 52]) pts.push([a * 9, lat]);
    for (const [al, lat] of pts) { const c = P(t, i + Math.round(al / t.D), sd * lat, 0); c.y = 0; const bed = hAt(c.x, c.z), top = 6 + ((al * 7 + lat) % 5 + 5) % 5 * 5 + (R() < 0.3 ? 12 : 0);
      if (!okS(v3(c.x, (bed + top) / 2, c.z), Math.max(3, (top - bed) / 2), 3)) continue; classicColumn(S(c), c.x, bed - 1, top, c.z, 2.2, STONE.cream.map(v => v * 0.86), 20, R() < 0.4); }
    { const c = P(t, i, sd * 44, 0), q = fq(t, i), g = S(c); MAT(g, 1, 0, 0); for (let k = 0; k < 4; k++) { const y = -0.4 - k * 0.8; g.at(c.x, y, c.z, q).box(36 + k * 3, 0.8, 52 + k * 3, STONE.cream.map(v => v * 0.78)); }
      for (let k = 0; k < 3; k++) { const p = P(t, i + 4 + k * 3, sd * (40 + k * 5), 0); if (okS(v3(p.x, 0, p.z), 4, 2)) g.at(p.x, 0.4, p.z, QY(30 + k * 50).multiply(QX(90))).cyl(2.1, 2.1, 5, 20, STONE.cream.map(v => v * 0.8), true); } } }

  // ================================================================ THE GORGE VIADUCT
  { const B = at('bridge'), i0 = B[0] - 6, i1 = B[B.length - 1] + 6, w = t.w[B[B.length >> 1]] + 3.5, top = i => -t.h[i] - 1.2, bot = i => -t.h[i] - 4.2;
    for (let c = i0; c < i1; c += 24) { const e = Math.min(i1, c + 24), g = ch.get(c, 'st'); MAT(g, 1, 0, 0);
      ribbon(g, t, i => [-w, top(i)], i => [w, top(i)], [0.58, 0.53, 0.46, 0], c, e, 1); ribbon(g, t, i => [-w, bot(i)], i => [w, bot(i)], [...STONE.cream.map(v => v * 0.8), 0], c, e, 1);
      for (const s of [-1, 1]) { ribbon(g, t, i => [s * w, top(i)], i => [s * w, bot(i)], [...STONE.cream, 0], c, e, 1);
        ribbon(g, t, i => [s * (t.w[i] + 1.2), top(i)], i => [s * (t.w[i] + 1.2), top(i) + 1.6], [...STONE.marble, 0], c, e, 1); ribbon(g, t, i => [s * (t.w[i] + 2.6), top(i)], i => [s * (t.w[i] + 2.6), top(i) + 1.6], [...STONE.marble, 0], c, e, 1);
        ribbon(g, t, i => [s * (t.w[i] + 1.2), top(i) + 1.6], i => [s * (t.w[i] + 2.6), top(i) + 1.6], [...STONE.marble, 0], c, e, 1); } }
    // piers every 10 samples down to the ground, arches between them under the deck
    const piers = []; for (let i = i0 + 4; i <= i1 - 4; i += 10) piers.push(i);
    for (const i of piers) { const q = fq(t, i), c = P(t, i, 0, bot(i)), gy = Math.min(hAt(c.x, c.z), riverAt(c.x, c.z).y - 1) - 4, g = ch.get(i, 'st'); if (c.y - gy < 3) continue; MAT(g, 1, 0, 0);
      const hh = c.y - gy; g.at(c.x, gy + hh / 2, c.z, q).box(2 * w + 2, hh, 7 + hh * 0.06, STONE.cream.map(v => v * 0.93)); for (const s of [-1, 1]) { const b = P(t, i, s * (w + 2), bot(i) - hh / 2); g.at(b.x, b.y, b.z, q).box(3, hh, 8.5 + hh * 0.06, STONE.cream.map(v => v * 0.88)); }
      for (const s of [-1, 1]) lamp(ch.get(i, 'lit'), P(t, i, s * (t.w[i] + 1.9), top(i) + 4.2), 0.8); }
    // between the piers: the spandrel walls down to an arch (springing 30 m under the deck, rising 18 m) and its soffit
    for (let k = 0; k < piers.length - 1; k++) { const a = piers[k], b = piers[k + 1], g = ch.get(a, 'st'); MAT(g, 1, 0, 0); const n = b - a, ay = u => -30 + 18 * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2));
      for (let j = 0; j < n; j++) { const i = a + j, i2 = i + 1, h0 = bot(i) + ay(j / n), h1 = bot(i2) + ay((j + 1) / n);
        for (const s of [-1, 1]) quadW(g, P(t, i, s * w, bot(i)), P(t, i2, s * w, bot(i2)), P(t, i2, s * w, h1), P(t, i, s * w, h0), STONE.cream.map(v => v * 0.9));
        quadW(g, P(t, i, -w, h0), P(t, i2, -w, h1), P(t, i2, w, h1), P(t, i, w, h0), STONE.cream.map(v => v * 0.78)); } }
    // the gate towers at both ends, their lintels across the corridor exactly where the obstacles are
    for (const o of t.obstacles.filter(o => o.kind === 'lintel')) { const i = o.i, w0 = t.w[i], h = t.h[i], q = fq(t, i), g = ch.get(i, 'st'), gm = ch.get(i, 'mt');
      for (const s of [-1, 1]) { const b = P(t, i, s * (w0 + 6.5), 0), gy = Math.min(hAt(b.x, b.z), P(t, i, 0, bot(i)).y) - 2, topY = t.pos[i].y + h + 22; MAT(g, 0, 8, gy); prism(g, b.x, b.z, gy, topY, 6.4, 6, 4, STONE.cream, Math.PI / 4 + Math.atan2(t.tan[i].z, t.tan[i].x), false);
        MAT(g, 1, 0, 0); prism(g, b.x, b.z, topY, topY + 1.6, 7, 7, 4, STONE.marble, Math.PI / 4 + Math.atan2(t.tan[i].z, t.tan[i].x)); MAT(gm, 3, 7); gm.at(b.x, topY + 7, b.z, QX(-90)).cyl(4.4, 0.2, 11, 4, ROOF.copper, true); }
      MAT(g, 1, 0, 0); beamBox(g, P(t, i, -(w0 + 6.5), o.y), P(t, i, w0 + 6.5, o.y), 3.4, 3.4, STONE.marble, t.nrm[i]); // the lintel: a square beam of half-side 1.7 m round the obstacle's line (radius 1.8)
      beamBox(g, P(t, i, -(w0 + 6.5), h + 9), P(t, i, w0 + 6.5, h + 9), 4, 4.4, STONE.cream, t.nrm[i]); void q; } }

  // ================================================================ THE TUNNEL: portals and ribs
  { const PORT = [0.2, 0.32, 0.09, 1];
    for (const Mo of MOUTHS) { const dir = Mo.i === at('tunnel')[0] ? -1 : 1, iF = t.wrapIdx(Mo.i + dir * 2), iB = t.wrapIdx(Mo.i - dir * 14), lo = Math.min(iF, iB), hi = Math.max(iF, iB), g = ch.get(Mo.i, 'prk'), w = Mo.w + 40;
      const yT = i => t.h[i] + 24, yB = i => -t.h[i] - 62; g.M = [0, 0, 0, 0.7]; // the block is the mountain itself: drawn with the land's shader (rock on its faces, grass on top)
      for (const s of [-1, 1]) ribbon(g, t, i => [s * w, yB(i)], i => [s * w, yT(i)], PORT, lo, hi, 1);
      ribbon(g, t, i => [-w, yT(i)], i => [w, yT(i)], PORT, lo, hi, 1);
      // the front face round the bore, and the back face
      const F = (x, y) => P(t, iF, x, y), wi = t.w[iF], hi2 = t.h[iF], gf = ch.get(Mo.i, 'st'); MAT(gf, 1, 0, 0); const FACE = STONE.cream.map(c => c * 0.95);
      quadW(gf, F(-w, yB(iF)), F(-wi, yB(iF)), F(-wi, yT(iF)), F(-w, yT(iF)), FACE); quadW(gf, F(wi, yB(iF)), F(w, yB(iF)), F(w, yT(iF)), F(wi, yT(iF)), FACE);
      quadW(gf, F(-wi, hi2), F(wi, hi2), F(wi, yT(iF)), F(-wi, yT(iF)), FACE); quadW(gf, F(-wi, yB(iF)), F(wi, yB(iF)), F(wi, -hi2), F(-wi, -hi2), FACE);
      { const Bk = (x, y) => P(t, iB, x, y), wb = t.w[iB], hb = t.h[iB]; // the back face, round the bore too
        quadW(g, Bk(-w, yB(iB)), Bk(-wb, yB(iB)), Bk(-wb, yT(iB)), Bk(-w, yT(iB)), PORT); quadW(g, Bk(wb, yB(iB)), Bk(w, yB(iB)), Bk(w, yT(iB)), Bk(wb, yT(iB)), PORT);
        quadW(g, Bk(-wb, hb), Bk(wb, hb), Bk(wb, yT(iB)), Bk(-wb, yT(iB)), PORT); quadW(g, Bk(-wb, yB(iB)), Bk(wb, yB(iB)), Bk(wb, -hb), Bk(-wb, -hb), PORT); }
      // its dressing: a moulded frame round the opening, pilasters, a cornice, an arched relief over the bore, lamps
      const q = fq(t, iF), off = t.tan[iF].clone().scale(-dir * 0.9), at2 = (x, y) => F(x, y).add(off);
      { const gr = g; void gr; } const gs = ch.get(Mo.i, 'st'); { const g = gs; MAT(g, 1, 0, 0); for (const [x, y, sx, sy] of [[0, hi2 + 1.6, 2 * wi + 6.4, 3.2], [-wi - 1.6, 0, 3.2, 2 * hi2], [wi + 1.6, 0, 3.2, 2 * hi2]]) { const p = at2(x, y); g.at(p.x, p.y, p.z, q).box(sx, sy, 1.8, STONE.marble); }
      for (const s of [-1, 1]) for (const x of [wi + 7, wi + 19, wi + 31]) { const c0 = at2(s * x, 0).addScaled(t.tan[iF], -dir * 3), yb = c0.y - hi2 - 8, yt = c0.y + yT(iF) - 6; classicColumn(D(c0), c0.x, yb, yt, c0.z, 2.2, STONE.marble, 20); }
      { const p = at2(0, yT(iF) - 4.5).addScaled(t.tan[iF], -dir * 3); g.at(p.x, p.y, p.z, q).box(2 * w + 2, 3.4, 9, STONE.marble); const pa = at2(-(w - 6), yT(iF) - 2.8).addScaled(t.tan[iF], -dir * 6.5), pb = at2(w - 6, yT(iF) - 2.8).addScaled(t.tan[iF], -dir * 6.5); pediment(g, pa, pb, 7, 12, t.tan[iF].clone().scale(-dir), STONE.marble); }
      { const p = at2(0, yT(iF) - 1.6); g.at(p.x, p.y, p.z, q).box(2 * w + 2, 3.2, 3.6, STONE.marble); }
      for (let k = 0; k < 15; k++) { const a0 = Math.PI * k / 15, a1 = Math.PI * (k + 1) / 15, R0 = wi + 3, p0 = at2(-Math.cos(a0) * R0, hi2 + 3 + Math.sin(a0) * 11), p1 = at2(-Math.cos(a1) * R0, hi2 + 3 + Math.sin(a1) * 11);
        const m = new Vec3().lerpVectors(p0, p1, 0.5); g.at(m.x, m.y, m.z, q.clone().multiply(new Quat().setAxisAngle(0, 0, 1, (a0 + a1) / 2 - Math.PI / 2))).box(2.4, p0.dist(p1) + 0.3, 1.6, STONE.marble.map(c => c * (k % 2 ? 0.93 : 1))); }
      { const gm = ch.get(Mo.i, 'mt'), p = at2(0, hi2 + 9); MAT(gm, 3, 1); gm.at(p.x, p.y, p.z, q.clone().multiply(QX(90))).cyl(3, 3, 0.6, 24, GOLD, true); }
      for (const s of [-1, 1]) lamp(ch.get(Mo.i, 'lit'), at2(s * (wi + 4.5), hi2 * 0.4).add(t.tan[iF].clone().scale(-dir * 1.4)), 1); } }
    // the ribs across the bore: stone beams exactly on their lines (radius 2.2: a beam of half-side 2.0), a band of light
    for (const o of t.obstacles.filter(o => o.kind === 'rib')) { const i = o.i, w = t.w[i], g = ch.get(i, 'st'), gl = ch.get(i, 'lit'), q = fq(t, i);
      MAT(g, 1, 0, 0); beamBox(g, P(t, i, -w - 0.4, o.y), P(t, i, w + 0.4, o.y), 4, 4, STONE.marble, t.nrm[i]);
      MAT(gl, 5); for (const s of [-1, 1]) { const p = P(t, i, 0, o.y).addScaled(t.tan[i], s * 2.03); gl.at(p.x, p.y, p.z, q).box(2 * w - 1, 0.5, 0.08, [0.6, 0.85, 1]); }
      for (const s of [-1, 1]) lamps.push({ p: P(t, i, s * (w - 1), o.y), s: 3, cold: true }); } }

  // ================================================================ THE AQUEDUCT over the plain
  { const o = t.obstacles.find(o => o.kind === 'pier'), i = o.i, w = t.w[i], h = t.h[i], up = t.nrm[i].clone(), base = P(t, i, 0, 0), bin = t.bin[i].clone(), c0 = t.pos[i];
    const lat = x => base.clone().addScaled(bin, x), CH = h + 3 + 21 + 2; // the channel's floor above the corridor's centre
    const piers = [o.x, -(w + 7)]; for (let k = 1; k <= 15; k++) piers.push(o.x + 22 * k); for (let k = 1; k <= 14; k++) piers.push(-(w + 7) - 22 * k); piers.sort((a, b) => a - b);
    const keep = []; for (const x of piers) { const p = lat(x), gy = hAt(p.x, p.z); if (c0.y + CH - gy < 6 || c0.y + CH - gy > 160) continue; keep.push({ x, gy }); }
    for (const { x, gy } of keep) { const p = lat(x), g = S(p), yC = c0.y + CH; MAT(g, 1, 0, 0);
      if (x === o.x) { // the pier in the corridor: round, exactly the obstacle's radius, along the corridor's up axis; square above its roof
        const s0 = (gy - c0.y) - 2, s1 = h + 1.2; for (let k = 0; k < 6; k++) { const a = p.clone().addScaled(up, s0 + (s1 - s0) * k / 6), b = p.clone().addScaled(up, s0 + (s1 - s0) * (k + 1) / 6); g.at((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, upQ(i)).cyl(o.r, o.r, a.dist(b) + 0.02, 24, STONE.sand, false); }
        const top = p.clone().addScaled(up, s1); g.at(top.x, (top.y + yC) / 2, top.z, flatQ(i)).box(7, yC - top.y + 0.4, 7, STONE.sand); }
      else g.at(p.x, (gy - 2 + yC) / 2, p.z, flatQ(i)).box(6, yC - gy + 2, 6, STONE.sand); }
    // arches between neighbouring piers (the one over the corridor springs 3 m above its roof), the channel on top
    for (let k = 0; k < keep.length - 1; k++) { const a = keep[k].x, b = keep[k + 1].x, span = b - a; if (span > 50) continue; const over = a <= -(w + 7) + 0.5 && b >= o.x - 0.5, ys = c0.y + (over ? h + 3 : h + 13), rise = span / 2, g = S(lat((a + b) / 2)); MAT(g, 1, 0, 0);
      for (let j = 0; j < 12; j++) { const a0 = Math.PI * j / 12, a1 = Math.PI * (j + 1) / 12, x0 = (a + b) / 2 - Math.cos(a0) * (span / 2 - 3), x1 = (a + b) / 2 - Math.cos(a1) * (span / 2 - 3), y0 = ys + Math.sin(a0) * (rise - 3), y1 = ys + Math.sin(a1) * (rise - 3);
        const p0 = lat(x0), p1 = lat(x1); p0.y = y0; p1.y = y1; const m = new Vec3().lerpVectors(p0, p1, 0.5), d = new Vec3().subVectors(p1, p0), nn = new Vec3().crossVectors(t.tan[i], d).normalize(); if (nn.y < 0) nn.scale(-1);
        if (!over && !okS(m, 4, 2)) continue; beamBox(g, m.clone().addScaled(nn, 1.6).addScaled(d, -0.55), m.clone().addScaled(nn, 1.6).addScaled(d, 0.55), 6, 3.2, STONE.sand.map(c => c * (j % 2 ? 0.95 : 1)), nn); }
      // the spandrels up to the channel
      const yTop = c0.y + CH; for (const [x, wd] of [[a + span * 0.16, span * 0.32], [b - span * 0.16, span * 0.32]]) { const p = lat(x), yb = ys + rise * 0.55; if (yTop - yb > 1) g.at(p.x, (yb + yTop) / 2, p.z, flatQ(i)).box(wd, yTop - yb, 6, STONE.sand); }
      { const p = lat((a + b) / 2), yb = ys + rise - 3.5; if (yTop - yb > 0.5) g.at(p.x, (yb + yTop) / 2, p.z, flatQ(i)).box(span - 4, yTop - yb, 6, STONE.sand); } }
    if (keep.length > 1) { const a = lat(keep[0].x), b = lat(keep[keep.length - 1].x), g = S(base); a.y = b.y = c0.y + CH + 1.5; MAT(g, 1, 0, 0); beamBox(g, a, b, 3.4, 3, STONE.sand, v3(0, 1, 0));
      for (const s of [-1, 1]) { const a2 = a.clone().addScaled(t.tan[i], s * 2.6), b2 = b.clone().addScaled(t.tan[i], s * 2.6); a2.y = b2.y = c0.y + CH + 4; beamBox(g, a2, b2, 0.8, 3.4, STONE.sand, v3(0, 1, 0)); }
      // the water in the channel
      const wg = new Geo(), aw = a.clone(), bw = b.clone(); aw.y = bw.y = c0.y + CH + 3.1; const d = new Vec3().subVectors(bw, aw).normalize(), sd = t.tan[i]; wg.M = [1.5, d.x, d.z, 1];
      const i0 = wg.raw(aw.clone().addScaled(sd, -1.9), v3(0, 1, 0), [0.07, 0.22, 0.2, 0.05]), i1 = wg.raw(aw.clone().addScaled(sd, 1.9), v3(0, 1, 0), [0.07, 0.22, 0.2, 0.05]), i2 = wg.raw(bw.clone().addScaled(sd, 1.9), v3(0, 1, 0), [0.07, 0.22, 0.2, 0.05]), i3 = wg.raw(bw.clone().addScaled(sd, -1.9), v3(0, 1, 0), [0.07, 0.22, 0.2, 0.05]); wg.quad(i0, i1, i2, i3);
      items.push({ mesh: gfx.mesh(wg.build()), prog: 'e16water', visible: true, uniforms: { uBank: [0.5, 0.45, 0.38], uDeepW: [0.03, 0.09, 0.1] }, maxDist: 3000, bs: { x: (aw.x + bw.x) / 2, y: aw.y, z: (aw.z + bw.z) / 2, r: aw.dist(bw) / 2 + 5 }, tag: 'aqueduct water' }); } }

  // ================================================================ THE HILL TOWN on the terraces, FARMS on the plain
  const villa = (x, z, gy, s, g) => { const rot = R() * Math.PI, hw = (6 + R() * 5) * s, hd = (5 + R() * 4) * s, hh = (6 + R() * 5) * s, c = Math.cos(rot), sn = Math.sin(rot), wall = R() < 0.7 ? STONE.white : STONE.cream;
    MAT(g, 0, 3, gy); g.at(x, gy + hh / 2 - 0.5, z, QY(-rot * 57.2958)).box(2 * hw, hh + 1, 2 * hd, wall); MAT(g, 2, 0); hipRoof(g, x, z, gy + hh + 0.5, hw + 0.8, hd + 0.8, Math.min(hw, hd) * 0.5, ROOF.terra, rot);
    if (R() < 0.35) { const tx = x + (hw - 2) * c, tz = z + (hw - 2) * sn; MAT(g, 0, 2, gy); g.at(tx, gy + hh + 3.5, tz, QY(-rot * 57.2958)).box(4.4, hh + 8, 4.4, wall); MAT(g, 2, 0); hipRoof(g, tx, tz, gy + 2 * hh / 2 + 7.5, 2.8, 2.8, 2.4, ROOF.terra, rot); } };
  { let nv = 0; for (let k = 0; k < 900 && nv < 95; k++) { const x = 1050 + R() * 850, z = -260 + R() * 900, gy = hAt(x, z); if (W.terZone(x, z) < 0.6 || gy < 62 || gy > 200) continue;
      const nx = hAt(x + 4, z) - hAt(x - 4, z), nz = hAt(x, z + 4) - hAt(x, z - 4); if (Math.hypot(nx, nz) > 1.2) continue; if (!okBox(x, gy + 9, z, 13, 10, 13, 5)) continue; villa(x, z, gy, 1, far.get(nearI(v3(x, 0, z)), 'st')); nv++; }
    // a bell tower over the town
    { let best = null; for (let k = 0; k < 200; k++) { const x = 1250 + R() * 400, z = 0 + R() * 400, gy = hAt(x, z); if (W.terZone(x, z) > 0.7 && gy > 120 && okBox(x, gy + 25, z, 6, 26, 6, 6)) { best = v3(x, gy, z); break; } }
      if (best) { const g = far.get(nearI(best), 'st'), gm = far.get(nearI(best), 'mt'); MAT(g, 0, 2, best.y); g.at(best.x, best.y + 18, best.z).box(8, 36, 8, STONE.white); MAT(g, 1, 0, 0); g.at(best.x, best.y + 37, best.z).box(9.4, 2, 9.4, STONE.marble); for (const [ax, az] of [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]]) g.at(best.x + ax, best.y + 41, best.z + az).box(1.2, 6, 1.2, STONE.marble);
        g.at(best.x, best.y + 44.6, best.z).box(9.4, 1.2, 9.4, STONE.marble); MAT(gm, 3, 7); gm.at(best.x, best.y + 50, best.z, QX(-90)).cyl(5.2, 0.2, 10, 8, ROOF.copper, true); } } }
  { let nf = 0; for (let k = 0; k < 500 && nf < 26; k++) { const x = 150 + R() * 1150, z = -1000 + R() * 1000, gy = hAt(x, z); if (W.fields(x, z) < 0.3 || cityM(x, z) > 0.2 || riverAt(x, z).d < 20) continue; if (!okBox(x, gy + 8, z, 22, 9, 22, 5)) continue;
      const g = far.get(nearI(v3(x, 0, z)), 'st'); villa(x, z, gy, 1.1, g); const bx = x + 18, bz = z + 6; if (okBox(bx, gy + 6, bz, 10, 7, 10, 4)) { MAT(g, 0, 9, gy); g.at(bx, gy + 4, bz).box(16, 8, 10, [0.62, 0.42, 0.3]); MAT(g, 2, 0); hipRoof(g, bx, bz, gy + 8, 8.6, 5.6, 3.6, ROOF.terra); } nf++; } }

  // ================================================================ THE HIGHLANDS: a stone circle round the middle stone
  { const o = t.obstacles.filter(o => o.kind === 'menhir')[1], c = P(t, o.i, o.x + Math.sign(o.x) * 58, 0), g = S(c); MAT(g, 1, 0, 0);
    for (let k = 0; k < 11; k++) { const a = k / 11 * Math.PI * 2, x = c.x + Math.cos(a) * 32, z = c.z + Math.sin(a) * 32, gy = hAt(x, z), hh = 9 + R() * 6; if (!okS(v3(x, gy + hh / 2, z), hh / 2, 3)) continue;
      g.at(x, gy + hh / 2 - 1, z, QY(R() * 360)).polyRock(1, 300 + k, [0.58, 0.57, 0.53, 0], { planes: 12, lo: 0.85, hi: 1.05, stretch: [2.2, hh / 2, 1.5], seg: 0.3, rings: 2 }); } }

  // ================================================================ SAILING BOATS on the lake
  const boatMesh = (() => { const g = new Geo(); g.mat(0.1, 0.5, 1, 0); g.at(0, 0.6, 0).box(2.6, 1.2, 9, [0.85, 0.82, 0.76, 0]); g.at(0, 1.3, 3.6, QX(-90)).cyl(1.3, 0.2, 2.4, 6, [0.85, 0.82, 0.76, 0], true);
    g.at(0, 7, -0.5, QX(-90)).cyl(0.12, 0.1, 12, 6, [0.4, 0.3, 0.2, 0], true); const n = v3(1, 0, 0), a = g.raw(v3(0.05, 2.2, -4), n, [0.95, 0.93, 0.88, 0]), b = g.raw(v3(0.05, 12.6, -0.6), n, [0.95, 0.93, 0.88, 0]), c = g.raw(v3(0.05, 2.2, 2.8), n, [0.95, 0.93, 0.88, 0]); g.tri(a, b, c); g.tri(a, c, b); return gfx.mesh(g.build()); })();
  const boats = []; for (let k = 0; k < 9; k++) { let cxb = 0, czb = 0, ok = false; for (let tr = 0; tr < 40 && !ok; tr++) { cxb = -380 + R() * 700; czb = 800 + R() * 650; ok = lakeAt(cxb, czb) < -90; } if (!ok) continue;
    const rr = 40 + R() * 70, w0 = (0.012 + R() * 0.02) * (R() < 0.5 ? 1 : -1), ph = R() * 6.28; boats.push({ mesh: boatMesh, br: 12, path: (time, p, q) => { const a = ph + time * w0; p.set(cxb + Math.cos(a) * rr, 0, czb + Math.sin(a) * rr); q.setAxisAngle(0, 1, 0, -a + (w0 > 0 ? 0 : Math.PI)).multiply(new Quat().setAxisAngle(0, 0, 1, 0.12 * Math.sign(w0))); } }); }
  const mv = movers(boats); items.push(...mv.items);

  // ---------------------------------------------------------------- items
  const SO = { prog: 'e16stone', cast: true };
  items.push(...ch.items(gfx, 'prk', { prog: 'e16ground', cast: true, maxDist: 8000, tag: 'portals' }));
  items.push(...ch.items(gfx, 'st', { ...SO, maxDist: 7000, tag: 'works' }), ...ch.items(gfx, 'mt', { ...SO, maxDist: 9000, tag: 'domes' }), ...ch.items(gfx, 'sd', { ...SO, maxDist: 2200, tag: 'columns' }), ...ch.items(gfx, 'lit', { prog: 'e16stone', maxDist: 3000, tag: 'lamps' }));
  items.push(...far.items(gfx, 'st', { ...SO, cast: false, maxDist: 6000, tag: 'town' }), ...far.items(gfx, 'mt', { ...SO, cast: false, maxDist: 6000, tag: 'town' }));
  release(ch, far);
  let fT = 0;
  return { cull() {},
    update(dt, time, fx, cam) { mv.update(dt, time, fx); const c = cam.pos;
      for (const l of lamps) { const d = l.p.dist(c); if (d > 1800) continue; if (l.flame) fx.bbAdd.add(l.p.x, l.p.y, l.p.z, l.s * (0.95 + 0.05 * Math.sin(time * 1.7 + l.p.z)), 2.2, 1.1, 0.35, 0.9); /* V31: the torches burn steadily (they flickered) */ else fx.bbAdd.add(l.p.x, l.p.y, l.p.z, l.s, l.cold ? 0.8 : 1.6, l.cold ? 1.2 : 1.2, l.cold ? 1.6 : 0.7, 0.5); }
      if ((fT -= dt) < 0) { fT = 0.05; for (const f of fountains) { if (f.dist(c) > 900) continue; for (let k = 0; k < 3; k++) fx.spawn(f.x, f.y, f.z, (Math.random() - 0.5) * 3, 10 + Math.random() * 4, (Math.random() - 0.5) * 3, 1.6, 0.5, 1.4, 0.8, 0.86, 0.92, 0.6, false, 0.05, 0, 9.8); } } } };
}
