// Racer models (original designs) and the cockpit. Nose +Z, up +Y, ship's right is -X.
// Each ship is modelled in design units, then centred on its collision sphere and scaled so that every
// vertex lies within 2.3 m of the centre (collision radius 2.2 m, inside the 5% fairness budget).
//
// V29: every ship rebuilt in detail on one shared kit, keeping its design, silhouette, size, engines, control surfaces,
// lights and paint regions where they were:
//   loft()   fuselages and nacelles lofted through superelliptic cross-sections (chined noses, flattened flanks, blended
//            roots) instead of round lathes;
//   wing()   wings, fins and tailplanes as real airfoils (rounded leading edge, sharp trailing edge, taper, sweep,
//            dihedral), their control surfaces cut out of them along a hinge line and rotating about it;
//   parts    intakes with a fan face behind them, refined nozzles (shroud, actuators, petals, a hot core), framed canopies,
//            nav-light pods, RCS thruster blocks, antennas, sensor domes, vent grilles, access hatches, cannon ports, heat
//            shields: the same parts, built the same way, on every ship.
// Each ship is built twice: in full detail, and a light version without the small parts for ships far away
// (src/render/shipvis.js picks one by distance); both share one scale and one set of control surfaces.
import { Vec3, Quat } from '../math.js';
import { Geo, QX, QY, QZ, DET } from './geo.js';

export const SHIP_EXTENT = 2.3;
// V7 paint regions for the garage paint shop (src/progress): a colour array may carry a tag that Geo adds to the vertex
// detail code (hull 1.1 primary, 1.2 secondary, 1.3 accent; engine glow 0.4). The hull shader reads it only for a ship with a
// custom paint job; geometry, factory colours and every other surface are unchanged.
export const REGION = { primary: 0.1, secondary: 0.2, accent: 0.3, glow: 0.4 };
const tag = (c, r) => Object.assign(c, { reg: r });
const DARK = tag([0.13, 0.135, 0.15, 0], REGION.secondary), GUN = tag([0.26, 0.27, 0.29, 0], REGION.secondary), STEEL = [0.62, 0.62, 0.64, 0], SOOT = [0.07, 0.07, 0.075, 0], GLASS = [0.05, 0.08, 0.1, 0];
const TI = [0.5, 0.48, 0.46, 0], INTAKE = [0.035, 0.037, 0.042, 0], RADOME = tag([0.2, 0.205, 0.21, 0], REGION.secondary), RUBBER = [0.05, 0.05, 0.055, 0];
const deg = r => r * 180 / Math.PI, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const v3 = (x, y, z) => new Vec3(x, y, z);

// NACA 00xx half-thickness at chord fraction u, for a thickness ratio of 1 (the trailing edge closes to 1.3 %)
const naca = u => 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
// Catmull-Rom through key sections (objects of numbers), sub rows between keys
function smoothKeys(keys, sub) {
  const out = [];
  for (let i = 0; i < keys.length - 1; i++) { const p0 = keys[Math.max(0, i - 1)], p1 = keys[i], p2 = keys[i + 1], p3 = keys[Math.min(keys.length - 1, i + 2)];
    for (let s = 0; s < sub; s++) { const t = s / sub, o = {};
      for (const k of Object.keys(p1)) { const a = p0[k] ?? p1[k], b = p1[k], c = p2[k] ?? p1[k], d = p3[k] ?? c; o[k] = 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t); }
      out.push(o); } }
  out.push({ ...keys[keys.length - 1] }); return out;
}
// a grid of points (rows x ring) to a smooth-shaded surface: normals from the grid's neighbours, turned away from the
// row's centre; rings are closed unless open
function gridSurface(g, P, C, col, closed = true, colAt = null) {
  const R = P.length, K = P[0].length, ids = [], dA = new Vec3(), dZ = new Vec3(), n = new Vec3(), o = new Vec3();
  for (let j = 0; j < R; j++) { const row = [];
    for (let k = 0; k < K; k++) {
      const kp = closed ? (k + 1) % K : Math.min(K - 1, k + 1), km = closed ? (k - 1 + K) % K : Math.max(0, k - 1);
      dA.subVectors(P[j][kp], P[j][km]); dZ.subVectors(P[Math.min(R - 1, j + 1)][k], P[Math.max(0, j - 1)][k]);
      n.crossVectors(dZ, dA); if (n.len() < 1e-9) n.subVectors(P[j][k], C[j]); if (n.len() < 1e-9) n.set(0, 0, j === 0 ? -1 : 1);
      n.normalize(); o.subVectors(P[j][k], C[j]); if (o.dot(n) < 0) n.scale(-1);
      row.push(g.v(P[j][k].x, P[j][k].y, P[j][k].z, n.x, n.y, n.z, colAt ? colAt(j, k) : col)); }
    ids.push(row); }
  for (let j = 0; j < R - 1; j++) for (let k = 0; k < (closed ? K : K - 1); k++) { const k2 = (k + 1) % K; g.quad(ids[j][k], ids[j][k2], ids[j + 1][k2], ids[j + 1][k]); }
  return ids;
}

class Builder {
  constructor(def, paint, accent, lod = 0) {
    this.g = new Geo(); this.flaps = []; this.engines = []; this.nav = []; this.tips = []; this.lod = lod; this.hi = lod === 0;
    this.P = tag([...paint, 0], REGION.primary); this.A = tag([...accent, 0], REGION.accent); this.Aglow = tag([...accent.map(c => 0.55 + c * 0.45), 1], REGION.glow);
  }
  sg(n) { return this.hi ? n : Math.max(6, Math.round(n * 0.45)); }
  paint() { return this.g.mat(0.35, 0.3, 1, DET.hull); }
  dark() { return this.g.mat(0.75, 0.5, 0, DET.hull); }
  metal() { return this.g.mat(1, 0.3, 0, 0); }
  glass() { return this.g.mat(0.9, 0.05, 0, DET.glass); }
  glow(k = 5) { return this.g.mat(0, 0.4, k, 0); }
  comp() { return this.g.mat(0.2, 0.55, 0, DET.hull); } // dark composite: intakes, radomes, walkways

  // ---- surfaces ---------------------------------------------------------------------------------------------------
  // a body lofted through key sections { z, w (half width), t (height above its centre), b (depth below), y, x, n
  // (squareness: 2 an ellipse, 4 nearly a rounded box) }, front and back closed to a point or left open
  loft(keys, col, o = {}) {
    const g = this.g, secs = smoothKeys(keys, o.sub ?? (this.hi ? 4 : 2)), seg = this.sg(o.seg ?? 32), P = [], C = [];
    for (const s of secs) { const n = s.n ?? 2, e = 2 / n, x0 = s.x ?? 0, y0 = s.y ?? 0, row = [];
      for (let k = 0; k < seg; k++) { const a = (k / seg) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), px = Math.sign(c) * Math.abs(c) ** e, py = Math.sign(sn) * Math.abs(sn) ** e;
        row.push(v3(x0 + Math.max(0, s.w) * px, y0 + (sn >= 0 ? Math.max(0, s.t) : Math.max(0, s.b)) * py, s.z)); }
      P.push(row); C.push(v3(x0, y0, s.z)); }
    g.at(o.x ?? 0, o.y ?? 0, o.z ?? 0, o.q || null);
    const colAt = o.colZA ? (j, k) => o.colZA(secs[j].z, (k / seg) * Math.PI * 2) : null;
    return gridSurface(g, P, C, col, true, colAt);
  }
  // a wing, fin or tailplane panel: an airfoil from root section r to tip section t ({ x, y, z: the leading edge, c:
  // chord, th: thickness ratio }); the chord runs back along -z, the thickness stands off the plane of span and chord.
  // o.u0..u1: the part of the chord to build, o.v0..v1: the part of the span; o.capRoot/capTip close the ends
  wing(r, t, col, o = {}) {
    const g = this.g, nu = this.sg(o.nu ?? 14), nv = Math.max(1, o.nv ?? 2), u0 = o.u0 ?? 0, u1 = o.u1 ?? 1, v0 = o.v0 ?? 0, v1 = o.v1 ?? 1;
    const S = v3(t.x - r.x, t.y - r.y, t.z - r.z), Cd = v3(0, 0, -1), U = new Vec3().crossVectors(Cd, S).normalize(); if (o.up === 'x' ? U.x < 0 : U.y < 0) U.scale(-1);
    const us = []; for (let k = 0; k <= nu; k++) { const q = k / nu; us.push(lerp(u0, u1, (1 - Math.cos(q * Math.PI)) / 2)); }
    // the ring: from the back of the upper surface forward round the leading edge (or the front of the part) and back below
    const ring2 = [...us.slice().reverse().map(u => [u, 1]), ...us.slice(1).map(u => [u, -1])];
    const P = [], C = [];
    for (let j = 0; j <= nv; j++) { const v = lerp(v0, v1, j / nv), le = v3(lerp(r.x, t.x, v), lerp(r.y, t.y, v), lerp(r.z, t.z, v)), c = lerp(r.c, t.c, v), th = lerp(r.th, t.th, v) * c, row = [];
      for (const [u, sd] of ring2) row.push(le.clone().addScaled(Cd, u * c).addScaled(U, sd * Math.max(naca(u), u0 > 0.01 ? naca(u0) * 0.92 : 0) * th * (o.thick ? o.thick(u) : 1)));
      P.push(row); C.push(le.clone().addScaled(Cd, (u0 + u1) / 2 * c)); }
    g.at(0, 0, 0);
    const colAt = o.colU ? (j, k) => o.colU(ring2[k][0], ring2[k][1], lerp(v0, v1, j / nv)) : null;
    gridSurface(g, P, C, col, true, colAt);
    const cap = (j, sgn) => { const row = P[j], N = v3(S.x, S.y, S.z).normalize().scale(sgn), c0 = g.v(C[j].x, C[j].y, C[j].z, N.x, N.y, N.z, col), rr = row.map(p => g.v(p.x, p.y, p.z, N.x, N.y, N.z, col));
      for (let k = 0; k < rr.length; k++) { const k2 = (k + 1) % rr.length; sgn > 0 ? g.tri(c0, rr[k], rr[k2]) : g.tri(c0, rr[k2], rr[k]); } };
    if (o.capTip !== false) cap(nv, 1); if (o.capRoot) cap(0, -1);
    return { S, U, Cd, at: (u, v) => v3(lerp(r.x, t.x, v), lerp(r.y, t.y, v), lerp(r.z, t.z, v)).addScaled(Cd, u * lerp(r.c, t.c, v)) };
  }
  // a wing with a control surface cut out of its trailing edge between span fractions fv0..fv1 behind chord fraction fu
  surface(r, t, col, fu, fv0, fv1, kind, sign, fcol, o = {}) {
    const gap = 0.012;
    if (fv0 > 0.001) this.wing(r, t, col, { ...o, v0: 0, v1: fv0, capTip: false, nv: 1 });
    this.wing(r, t, col, { ...o, v0: fv0, v1: fv1, u1: fu, capTip: false, nv: 1 });
    this.wing(r, t, col, { ...o, v0: fv1, v1: 1, nv: 1, capTip: o.capTip });
    const f = new Geo().mat(0.35, 0.3, 1, DET.hull), keep = this.g; this.g = f;
    const wi = this.wing(r, t, fcol || col, { ...o, v0: fv0 + gap, v1: fv1 - gap, u0: fu + gap, u1: 1, capTip: true, capRoot: true, nv: 1, colU: o.fcolU || null });
    this.g = keep;
    const A = wi.at(fu + gap, fv0 + gap), B = wi.at(fu + gap, fv1 - gap);
    for (let k = 0; k < f.p.length; k += 3) { f.p[k] -= A.x; f.p[k + 1] -= A.y; f.p[k + 2] -= A.z; }
    const axis = v3(B.x - A.x, B.y - A.y, B.z - A.z).normalize();
    this.flaps.push({ geo: f, pivot: A, axis: [axis.x, axis.y, axis.z], kind, sign });
    return wi;
  }

  // a whole surface that moves (a vane, an all-moving tailplane): an airfoil turning about its leading edge
  movable(r, t, col, kind, sign, o = {}) {
    const f = new Geo().mat(0.35, 0.3, 1, DET.hull), keep = this.g; this.g = f;
    const wi = this.wing(r, t, col, { ...o, capTip: true, capRoot: true, nv: 1 }); this.g = keep;
    const A = wi.at(0.02, 0), B = wi.at(0.02, 1);
    for (let k = 0; k < f.p.length; k += 3) { f.p[k] -= A.x; f.p[k + 1] -= A.y; f.p[k + 2] -= A.z; }
    const axis = v3(B.x - A.x, B.y - A.y, B.z - A.z).normalize(); this.flaps.push({ geo: f, pivot: A, axis: [axis.x, axis.y, axis.z], kind, sign });
  }
  // ---- parts --------------------------------------------------------------------------------------------------------
  nozzle(x, y, z, r, len, petals = 10) {
    const s = this.sg(32);
    this.dark().at(x, y, z).lathe([[r * 1.0, -len / 2], [r * 1.14, -len * 0.3], [r * 1.16, -len * 0.12], [r * 1.12, len * 0.3], [r * 1.05, len * 0.42], [r * 0.98, len / 2]], s, GUN);
    this.metal().at(x, y, z).lathe([[r * 0.99, -len / 2 + 0.01], [r * 0.93, -len * 0.3], [r * 0.85, -len * 0.08], [r * 0.66, len * 0.22]], s, [0.3, 0.29, 0.28, 0]);
    this.glow(4.5).at(x, y, z + len * 0.2).cyl(r * 0.64, r * 0.64, 0.02, s, this.Aglow);
    this.metal().at(x, y, z).lathe([[r * 0.8, len * 0.02], [r * 0.7, len * 0.12], [r * 0.655, len * 0.19]], s, [0.3, 0.24, 0.36, 0]); // heat-tempered throat
    this.glow(3).at(x, y, z + len * 0.1).torus(r * 0.6, r * 0.035, s, 4, this.Aglow);
    this.glow(7).at(x, y, z + len * 0.195).cyl(r * 0.3, r * 0.3, 0.02, 20, [0.92, 0.96, 1, 1]);
    this.dark().at(x, y, z - len * 0.06).cyl(r * 0.2, 0.02, len * 0.42, 12, SOOT);
    for (let k = 0; k < petals; k++) { const a = (k / petals) * Math.PI * 2;
      this.metal().at(x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1, z - len * 0.38, QZ(deg(a))).bbox(r * 0.12, r * 0.34, len * 0.3, 0.012, k % 2 ? STEEL : TI); }
    if (this.hi) { // the shroud's seams and actuator rods, a seal where it meets the hull
      for (const t of [-0.2, 0.18]) this.dark().at(x, y, z + len * t).torus(r * 1.155, r * 0.018, s, 4, SOOT);
      for (let k = 0; k < 4; k++) { const a = (k + 0.5) / 4 * Math.PI * 2; this.metal().at(x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, z + len * 0.05).cyl(r * 0.035, r * 0.035, len * 0.5, 6, STEEL); }
      this.g.mat(0.1, 0.8, 0, 0).at(x, y, z + len * 0.47).torus(r * 1.03, r * 0.035, s, 5, RUBBER); }
    this.dark().at(x, y, z + len * 0.45).torus(r * 1.1, r * 0.06, s, 6, DARK);
    this.engines.push({ x, y, z: z - len / 2 - 0.02, r });
  }
  // an intake facing forward: a rounded-rect lip, a dark duct and, deep inside, the fan face (blades and spinner)
  intake(x, y, z, w, h, depth, col, n = 3.2, q = null) {
    const lip = 0.026 * Math.max(w, h) / 0.3;
    this.paint(), this.loft([{ z: -depth * 0.25, w: w + lip, t: h + lip, b: h + lip, n }, { z: -0.02, w: w + lip * 0.9, t: h + lip * 0.9, b: h + lip * 0.9, n }, { z: 0, w: w + lip * 0.45, t: h + lip * 0.45, b: h + lip * 0.45, n }, { z: -0.01, w, t: h, b: h, n }], col, { x, y, z, q, seg: 28, sub: this.hi ? 2 : 1 });
    this.comp(), this.loft([{ z: -depth, w: w * 0.92, t: h * 0.92, b: h * 0.92, n: 2.2 }, { z: -0.012, w: w * 0.99, t: h * 0.99, b: h * 0.99, n }], INTAKE, { x, y, z, q, seg: 24, sub: 1 });
    if (this.hi) this.fan(x, y, z - depth * 0.85, Math.min(w, h) * 0.9, q);
  }
  fan(x, y, z, r, q = null) {
    const nb = 14;
    this.metal().at(x, y, z, q).cyl(r * 0.98, r * 0.98, 0.02, 24, [0.12, 0.12, 0.13, 0]);
    for (let k = 0; k < nb; k++) { const a = k / nb * Math.PI * 2, qq = (q ? q.clone() : new Quat()).multiply(QZ(deg(a))).multiply(QY(28));
      const p = v3(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58, 0); if (q) p.applyQuat(q); this.metal().at(x + p.x, y + p.y, z + 0.02 + p.z, qq).box(r * 0.08, r * 0.78, 0.012, [0.42, 0.42, 0.44, 0]); }
    this.metal().at(x, y, z + 0.05, q).lathe([[r * 0.26, -0.04], [r * 0.24, 0.05], [r * 0.12, 0.14], [0.004, 0.2]], 14, [0.5, 0.5, 0.52, 0]);
  }
  // a reaction-control block of three small nozzles; d: the direction the nozzles face
  rcs(x, y, z, d) {
    if (!this.hi) return; const q = qFrom(d);
    this.dark().at(x, y, z, q).bbox(0.16, 0.12, 0.1, 0.02, GUN);
    for (const [ox, oy] of [[-0.045, 0.025], [0.045, 0.025], [0, -0.03]]) { const p = v3(ox, oy, 0.06).applyQuat(q); this.metal().at(x + p.x, y + p.y, z + p.z, q).cyl(0.018, 0.026, 0.05, 8, SOOT); }
  }
  // a swept blade antenna standing on the hull (up: the hull's normal there)
  blade(x, y, z, h, up = v3(0, 1, 0)) {
    if (!this.hi) return; const q = qFrom(up, true).multiply(QZ(90));
    this.dark().at(x, y, z, q).plate([[0, 0.07], [0, -0.1], [h, -0.17], [h, -0.11]], 0.014, GUN, 0.004);
  }
  dome(x, y, z, r, up = v3(0, 1, 0), col = RADOME) {
    const q = qFrom(up, true); this.comp().at(x, y, z, q.multiply(QX(-90))).lathe([[r, 0], [r * 0.96, r * 0.28], [r * 0.8, r * 0.6], [r * 0.5, r * 0.88], [0.004, r]], this.sg(16), col);
  }
  // a grille of slats in a frame, lying on a surface (q orients it: its x across, z along, y out of the surface)
  vents(x, y, z, w, l, n, q = null) {
    if (!this.hi) { this.dark().at(x, y, z, q).bbox(w, 0.02, l, 0.008, SOOT); return; }
    this.dark().at(x, y, z, q).bbox(w, 0.018, l, 0.006, SOOT);
    for (let k = 0; k < n; k++) { const p = v3(0, 0.012, -l / 2 + (k + 0.5) * l / n); if (q) p.applyQuat(q); this.metal().at(x + p.x, y + p.y, z + p.z, q).box(w * 0.92, 0.014, l / n * 0.42, [0.2, 0.2, 0.21, 0]); }
  }
  // a raised access hatch (a thin chamfered plate) with its fasteners
  hatch(x, y, z, w, l, q = null, col = GUN) {
    if (!this.hi) return; this.dark().at(x, y, z, q).bbox(w, 0.014, l, 0.006, col);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = v3(sx * (w / 2 - 0.018), 0.008, sz * (l / 2 - 0.018)); if (q) p.applyQuat(q); this.metal().at(x + p.x, y + p.y, z + p.z).sphere(0.008, 6, 4, STEEL); }
  }
  // a cannon port: a barrel in a fairing, pointing forward
  cannon(x, y, z, r, len) {
    this.dark().at(x, y, z - len * 0.1).lathe([[r * 1.7, -len * 0.4], [r * 1.9, -len * 0.25], [r * 1.7, len * 0.15], [r * 1.25, len * 0.3]], this.sg(14), GUN);
    this.metal().at(x, y, z + len * 0.2).cyl(r, r * 0.9, len * 0.6, this.sg(12), STEEL);
    if (this.hi) { this.metal().at(x, y, z + len * 0.48).cyl(r * 1.25, r * 1.25, len * 0.08, 12, [0.3, 0.3, 0.32, 0]); this.dark().at(x, y, z + len * 0.5 + 0.002).cyl(r * 0.55, r * 0.55, 0.004, 10, SOOT); }
  }
  // a heat shield: overlapping dark tiles round the hull ahead of a nozzle
  shield(x, y, z, r, len, n = 12) {
    if (!this.hi) { this.dark().at(x, y, z).cyl(r, r, len, 16, SOOT, false); return; }
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; this.dark().at(x + Math.cos(a) * r, y + Math.sin(a) * r, z, QZ(deg(a))).bbox(0.02, 2 * Math.PI * r / n * 1.05, len, 0.006, k % 2 ? SOOT : [0.1, 0.095, 0.09, 0]); }
  }
  canopy(y, z0, z1, r, ex = 1, x = 0) {
    const L = z1 - z0, g = this.g; this.eye = { x, y: y + r * 0.42, z: z0 + L * 0.42 };
    const prof = [[0.02, z0], [r * 0.55, z0 + L * 0.08], [r * 0.9, z0 + L * 0.3], [r, z0 + L * 0.55], [r * 0.85, z0 + L * 0.8], [r * 0.4, z0 + L * 0.96], [0.02, z1]];
    this.glass().at(x, y, 0).lathe(prof, this.sg(28), GLASS, ex, 1, 0, Math.PI);
    // frames: the windscreen bow and a rear arch round the glass, a sill rail along each side, a spine strip over it
    const rAt = zz => { for (let k = 0; k < prof.length - 1; k++) { const [ra, za] = prof[k], [rb, zb] = prof[k + 1]; if (zz >= za && zz <= zb) return lerp(ra, rb, (zz - za) / (zb - za)); } return 0.02; };
    for (const t of [0.3, 0.68]) this.dark().at(x, y, z0 + L * t, null, ex, 1, 1).torus(rAt(z0 + L * t) * 1.015, 0.03, this.sg(18), 5, DARK, 0, Math.PI);
    for (const s of [-1, 1]) this.dark().at(x + s * (r * ex + 0.01), y + 0.01, z0 + L * 0.55).bbox(0.05, 0.05, L * 0.9, 0.018, DARK);
    this.dark().at(x, y + r * 0.995, z0 + L * 0.5).bbox(0.05, 0.035, L * 0.6, 0.015, DARK);
    if (this.hi) { this.dark().at(x, y + r * 0.62, z0 + L * 0.9).bbox(r * 0.5 * ex, 0.04, 0.06, 0.012, DARK); // the rear frame's crossbar
      this.metal().at(x, y + r * 0.9, z0 + L * 0.7).sphere(0.025, 8, 6, STEEL); } // a mirror boss
    void g;
  }
  greebleStrip(x, y, z, n, dz, w = 0.18, h = 0.08) { for (let k = 0; k < n; k++) this.dark().at(x, y, z + k * dz).bbox(w * (0.7 + 0.6 * ((k * 7) % 3) / 2), h, Math.abs(dz) * 0.7, 0.02, k % 2 ? GUN : DARK); }
  light(x, y, z, col, mode) { this.glow(6).at(x, y, z).sphere(0.07, 8, 6, [...col, 1]); this.nav.push({ x, y, z, col, mode }); }
  // a nav light in a small housing with a clear cover
  navPod(x, y, z, col, mode, back = v3(0, 0, -1)) {
    const q = qFrom(back); this.dark().at(x, y, z, q).lathe([[0.075, -0.09], [0.08, -0.02], [0.06, 0.05], [0.004, 0.07]], this.sg(12), GUN);
    this.light(x, y, z, col, mode);
  }
  // V4-V28 control surface (kept for the plates that are not airfoils): outline/hinge points (ha, hb) in the plate's local XZ frame
  flap(outline, th, origin, q, ha, hb, kind, sign, col) {
    q = q || new Quat();
    const A = new Vec3(ha[0], 0, ha[1]).applyQuat(q), Bv = new Vec3(hb[0], 0, hb[1]).applyQuat(q);
    const pivot = new Vec3(origin[0] + A.x, origin[1] + A.y, origin[2] + A.z), axis = new Vec3().subVectors(Bv, A).normalize();
    const f = new Geo().mat(0.35, 0.3, 1, DET.hull);
    f.at(origin[0] - pivot.x, origin[1] - pivot.y, origin[2] - pivot.z, q).plate(outline, th, col, th * 0.3);
    this.flaps.push({ geo: f, pivot, axis: [axis.x, axis.y, axis.z], kind, sign });
  }
  // centre on the bounding box, scale so the largest half-extent is SHIP_EXTENT (the light version takes the full one's)
  finish(decal, xf = null) {
    const b = this.g.bounds(), c = xf ? xf.c : b.c;
    const S = xf ? xf.S : SHIP_EXTENT / b.r, T = p => { p.x = (p.x - c.x) * S; p.y = (p.y - c.y) * S; p.z = (p.z - c.z) * S; return p; };
    const P = this.g.p; for (let k = 0; k < P.length; k += 3) { P[k] = (P[k] - c.x) * S; P[k + 1] = (P[k + 1] - c.y) * S; P[k + 2] = (P[k + 2] - c.z) * S; }
    for (const f of this.flaps) { f.geo.scaleAll(S); T(f.pivot); f.mesh = f.geo.build(); }
    for (const e of this.engines) { T(e); e.r *= S; }
    for (const n of this.nav) T(n);
    for (const t of this.tips) T(t);
    if (this.eye) T(this.eye);
    const box = [(decal[0] - c.z) * S, (decal[1] - c.y) * S, decal[2] * S, decal[3] * S];
    const tris = this.g.i.length / 3 + this.flaps.reduce((a, f) => a + f.geo.i.length / 3, 0);
    // V7 pattern frame: centre line (x) and length (z) of the primary paint, so paint patterns sit on each ship's own
    // spine and ends (Wisp and Corsair carry their main hull off-centre)
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; const M = this.g.m;
    for (let k = 0, v = 0; k < P.length; k += 3, v++) if (Math.abs(M[v * 4 + 3] - (DET.hull + REGION.primary)) < 1e-4) { x0 = Math.min(x0, P[k]); x1 = Math.max(x1, P[k]); z0 = Math.min(z0, P[k + 2]); z1 = Math.max(z1, P[k + 2]); }
    const frame = isFinite(x0) ? [(x0 + x1) / 2, z0, z1] : [0, -SHIP_EXTENT, SHIP_EXTENT];
    return { geo: this.g.build(), flaps: this.flaps, engines: this.engines, nav: this.nav, tips: this.tips, eye: this.eye || { x: 0, y: 0.6, z: 0.4 }, decal: { box, maxX: (decal[4] - 0) * S }, scale: S, tris, frame, xf: { c, S } };
  }
}
// a rotation turning +z to the direction d (or, with up, +y to it)
function qFrom(d, up = false) {
  const D = v3(d.x, d.y, d.z).normalize(), F = up ? v3(0, 1, 0) : v3(0, 0, 1), ax = new Vec3().crossVectors(F, D), l = ax.len(), c = clamp(F.dot(D), -1, 1);
  if (l < 1e-6) return c > 0 ? new Quat() : (up ? QX(180) : QY(180));
  return new Quat().setAxisAngle(ax.x / l, ax.y / l, ax.z / l, Math.acos(c));
}
const RED = [1, 0.12, 0.08], GRN = [0.15, 1, 0.3], WHT = [1, 1, 1];

// V4 designs: five engineering philosophies, each readable from behind and at distance by its silhouette.
// Kestrel = elite crescent wing with root-integrated engines; Wisp = asymmetric experimental ring craft;
// Lancer = needle interceptor with forward mandibles; Halberd = broad armoured heavy racer with four engines;
// Corsair = independent build from mismatched hulls on an exposed truss.
const CER = tag([0.82, 0.8, 0.76, 0], REGION.secondary), RUST = [0.42, 0.27, 0.16, 0], OLIVE = tag([0.33, 0.35, 0.27, 0], REGION.secondary);

const FORM = [0.55, 0.95, 0.75, 1]; // formation-light strips: pale electroluminescent green, the same on every ship
function kestrel(B) {
  const P = B.P, A = B.A, d = Math.PI / 180;
  // the fuselage: a blended body whose nose flattens into a chined blade, closed by a short tail cone between the engines
  B.paint(), B.loft([{ z: -2.5, w: 0.004, t: 0.004, b: 0.004, n: 2 }, { z: -2.42, w: 0.24, t: 0.19, b: 0.18, n: 2.2 }, { z: -2.25, w: 0.36, t: 0.29, b: 0.27, n: 2.4 }, { z: -1.8, w: 0.5, t: 0.38, b: 0.34, n: 2.5 },
    { z: -0.6, w: 0.56, t: 0.43, b: 0.39, n: 2.6 }, { z: 0.8, w: 0.53, t: 0.41, b: 0.37, n: 2.6 }, { z: 1.9, w: 0.42, t: 0.31, b: 0.29, n: 2.9 }, { z: 3.0, w: 0.25, t: 0.155, b: 0.15, n: 3.4 },
    { z: 3.75, w: 0.085, t: 0.05, b: 0.05, n: 2.6 }, { z: 4.1, w: 0.004, t: 0.003, b: 0.003, n: 2 }], P, { seg: 40 });
  B.canopy(0.28, 0.4, 2.3, 0.36, 0.95);
  // the dorsal spine behind the canopy (the avionics bay), its cooling grille and antennas
  B.paint(), B.loft([{ z: -2.15, w: 0.02, t: 0.01, b: 0.06, y: 0.27 }, { z: -1.6, w: 0.15, t: 0.07, b: 0.1, y: 0.3 }, { z: -0.5, w: 0.22, t: 0.12, b: 0.14, y: 0.34 }, { z: 0.45, w: 0.2, t: 0.1, b: 0.14, y: 0.32 }, { z: 0.7, w: 0.02, t: 0.01, b: 0.08, y: 0.3 }], P, { seg: 24 });
  B.vents(0, 0.455, -0.75, 0.17, 0.55, 9); B.blade(0, 0.43, -1.35, 0.2); B.blade(0, -0.42, 0.6, 0.12, v3(0, -1, 0));
  B.dome(0, -0.15, 2.65, 0.085, v3(0, -1, 0)); B.metal().at(0, 0, 4.2).cyl(0.02, 0.008, 0.3, 6, STEEL);
  for (const s of [-1, 1]) {
    // the engine nacelle: an intake with its fan face, a lofted body, panels, the nozzle
    B.paint(), B.loft([{ z: -2.15, w: 0.33, t: 0.3, b: 0.3, n: 2.2 }, { z: -1.75, w: 0.41, t: 0.37, b: 0.36, n: 2.3 }, { z: -0.5, w: 0.43, t: 0.38, b: 0.37, n: 2.4 }, { z: 0.55, w: 0.4, t: 0.35, b: 0.34, n: 2.5 }, { z: 0.98, w: 0.36, t: 0.31, b: 0.3, n: 2.6 }], P, { x: 0.72 * s, y: -0.02, seg: 30 });
    B.intake(0.72 * s, -0.02, 1.0, 0.31, 0.26, 0.9, P, 2.6);
    B.nozzle(0.72 * s, -0.02, -2.4, 0.32, 0.55, 10);
    B.hatch(1.15 * s, -0.04, -0.9, 0.22, 0.42, qFrom(v3(s, 0, 0), true)); B.hatch(0.72 * s, -0.395, -0.3, 0.3, 0.5, qFrom(v3(0, -1, 0), true));
    B.glow(1.4).at(1.145 * s, 0.1, -0.2).box(0.012, 0.02, 0.6, FORM);
    // the crescent wing: an inner panel rising at 14 degrees, an outer one swept and drooping, the aileron cut out of it
    const kx = 0.95 + 1.3 * Math.cos(14 * d), ky = 0.05 + 1.3 * Math.sin(14 * d), tx = (kx + 2.0 * Math.cos(8 * d)) * s, ty = ky - 2.0 * Math.sin(8 * d);
    const ri = { x: 0.95 * s, y: 0.05, z: 0.4, c: 1.9, th: 0.075 }, mid = { x: kx * s, y: ky, z: -0.2, c: 1.1, th: 0.065 }, tip = { x: (tx - 0.08 * s), y: ty + 0.01, z: -1.42, c: 0.38, th: 0.055 };
    B.paint(); B.wing(ri, mid, P, { capTip: false, nu: 16 });
    const lead = (u) => u < 0.16 ? A : P;
    B.surface(mid, tip, P, 0.7, 0.1, 0.84, 'roll', s, A, { nu: 14, colU: lead });
    B.paint(), B.loft([{ z: -1.36, w: 0.004, t: 0.004, b: 0.004 }, { z: -1.46, w: 0.045, t: 0.04, b: 0.04 }, { z: -1.72, w: 0.055, t: 0.045, b: 0.045 }, { z: -1.86, w: 0.02, t: 0.02, b: 0.02 }], GUN, { x: tx - 0.03 * s, y: ty + 0.005, seg: 14 });
    B.light(tx, ty, -1.75, s > 0 ? RED : GRN, 'steady'); B.tips.push({ x: tx, y: ty, z: -1.8 });
    B.rcs(tx - 0.12 * s, ty + 0.06, -1.55, v3(0, 1, 0)); B.rcs(0.2 * s, 0.02, 3.15, v3(s, 0, 0));
    // the twin fins canted out at 35 degrees, the rudders cut out of them
    const fr = { x: 0.3 * s, y: 0.35, z: -1.4, c: 0.9, th: 0.085 }, ft = { x: (0.3 + 0.85 * Math.sin(35 * d)) * s, y: 0.35 + 0.85 * Math.cos(35 * d), z: -2.1, c: 0.32, th: 0.075 };
    B.paint(); B.surface(fr, ft, A, 0.66, 0.12, 0.92, 'yaw', 1, A, { up: 'x', nu: 12 });
    B.glow(1.4).at(ft.x - 0.01 * s, ft.y - 0.01, -2.15).box(0.02, 0.012, 0.18, FORM);
    // a small ventral strake under each nacelle, a gun port in each chine
    B.paint(); B.wing({ x: 0.72 * s, y: -0.36, z: -1.0, c: 0.75, th: 0.08 }, { x: 0.76 * s, y: -0.5, z: -1.35, c: 0.4, th: 0.07 }, DARK, { up: 'x', nu: 10 });
    B.cannon(0.33 * s, -0.12, 2.05, 0.028, 0.42);
  }
  B.dark().at(0, -0.42, 0.6).bbox(0.5, 0.08, 2.0, 0.03, DARK); B.hatch(0, -0.465, 1.2, 0.36, 0.5, qFrom(v3(0, -1, 0), true)); B.hatch(0, -0.465, 0.1, 0.36, 0.6, qFrom(v3(0, -1, 0), true));
  B.light(0, 0.4, -2.1, WHT, 'strobe');
  return B.finish([-0.6, 0.0, 0.9, 0.26, 0.6], B.xf);
}


// the anti-glare panel ahead of a canopy and the grey radome at the nose: z ranges and how far round the top
const noseCols = (P, za, zb, zr) => (z, a) => z > zr ? RADOME : (z > za && z < zb && Math.sin(a) > 0.55) ? DARK : P;

function wisp(B) {
  const P = B.P, A = B.A, px = -0.85, rx = 0.75, R = 1.45;
  // the pilot's hull: slender, offset to port; a ceramic keel under it; its own small engine
  B.paint(), B.loft([{ z: -1.93, w: 0.19, t: 0.17, b: 0.17, n: 2.2 }, { z: -1.7, w: 0.3, t: 0.28, b: 0.27, n: 2.2 }, { z: -1.1, w: 0.48, t: 0.45, b: 0.44, n: 2.3 }, { z: -0.2, w: 0.53, t: 0.5, b: 0.49, n: 2.4 },
    { z: 0.8, w: 0.5, t: 0.47, b: 0.45, n: 2.5 }, { z: 1.6, w: 0.38, t: 0.35, b: 0.34, n: 2.7 }, { z: 2.3, w: 0.19, t: 0.17, b: 0.17, n: 2.6 }, { z: 2.6, w: 0.004, t: 0.004, b: 0.004, n: 2 }], P, { x: px, seg: 36, colZA: noseCols(P, 1.85, 2.3, 2.42) });
  B.canopy(0.32, 0.1, 1.9, 0.36, 0.92, px);
  B.g.mat(0, 0.65, 0, DET.hull); B.loft([{ z: -0.95, w: 0.05, t: 0.03, b: 0.02, n: 3 }, { z: -0.8, w: 0.3, t: 0.05, b: 0.05, n: 4 }, { z: 1.05, w: 0.33, t: 0.05, b: 0.06, n: 4 }, { z: 1.32, w: 0.04, t: 0.03, b: 0.02, n: 3 }], CER, { x: px, y: -0.42, seg: 24 });
  for (let k = 0; k < 5; k++) B.hatch(px, -0.475, -0.6 + k * 0.38, 0.5, 0.3, qFrom(v3(0, -1, 0), true), CER);
  B.blade(px, 0.49, -0.55, 0.18); B.dome(px, -0.3, 1.9, 0.07, v3(0, -1, 0)); B.rcs(px + 0.4, 0.05, 1.7, v3(1, 0, 0)); B.rcs(px - 0.4, 0.05, 1.7, v3(-1, 0, 0));
  B.hatch(px - 0.51, 0.0, 0.3, 0.3, 0.5, qFrom(v3(-1, 0, 0), true)); B.glow(1.4).at(px - 0.5, 0.12, -0.6).box(0.012, 0.02, 0.6, FORM);
  B.cannon(px + 0.28, -0.3, 1.7, 0.026, 0.4);
  // the ring: a ceramic aerofoil ring tilted 12 degrees, a dark liner inside it, emitter nodes round it
  const ring = [[R, 0.15], [R + 0.07, 0], [R + 0.09, -0.4], [R + 0.05, -0.85], [R - 0.02, -1.1], [R - 0.07, -0.85], [R - 0.08, -0.4], [R - 0.05, 0], [R, 0.15]];
  B.g.mat(0.1, 0.45, 1, DET.hull).at(rx, 0.1, -0.3, QZ(12)).lathe(ring, B.sg(112), CER);
  B.dark().at(rx, 0.1, -0.3, QZ(12)).lathe([[R - 0.074, -0.18], [R - 0.084, -0.45], [R - 0.08, -0.75]], B.sg(112), DARK);
  B.dark().at(rx, 0.1, -0.15, QZ(12)).torus(R, 0.03, B.sg(96), 5, DARK);
  if (B.hi) for (let k = 0; k < 10; k++) { const a = (k + 0.5) / 10 * Math.PI * 2, q = QZ(12).multiply(QZ(deg(a))), p = v3(Math.cos(a) * (R + 0.093), Math.sin(a) * (R + 0.093), 0).applyQuat(QZ(12));
    B.dark().at(rx + p.x, 0.1 + p.y, -0.62, q).bbox(0.02, 0.2, 0.36, 0.008, GUN); B.glow(2.6).at(rx + p.x * 1.004, 0.1 + p.y * 1.004, -0.62, q).box(0.01, 0.12, 0.26, B.Aglow); }
  // the spar through hull and ring, an aerofoil strut; the outboard engine pod on its pylon
  B.paint(), B.loft([{ z: -1.62, w: 0.02, t: 0.02, b: 0.02 }, { z: -1.5, w: 0.15, t: 0.075, b: 0.075, n: 2.2 }, { z: 1.5, w: 0.15, t: 0.075, b: 0.075, n: 2.2 }, { z: 1.62, w: 0.02, t: 0.02, b: 0.02 }], GUN, { x: 0.5, y: 0.05, z: -0.5, q: QY(90), seg: 18 });
  B.paint(); B.wing({ x: 1.03, y: -0.83, z: -0.15, c: 0.5, th: 0.2 }, { x: 1.71, y: -0.27, z: -0.15, c: 0.46, th: 0.2 }, GUN, { capTip: false, nu: 10 });
  B.paint(), B.loft([{ z: -1.5, w: 0.33, t: 0.33, b: 0.33, n: 2.1 }, { z: -1.1, w: 0.38, t: 0.38, b: 0.38, n: 2.2 }, { z: 0.2, w: 0.38, t: 0.38, b: 0.38, n: 2.2 }, { z: 0.6, w: 0.33, t: 0.33, b: 0.33, n: 2.2 }, { z: 0.8, w: 0.3, t: 0.3, b: 0.3, n: 2.2 }], A, { x: 1.8, y: -0.95, seg: 30 });
  B.intake(1.8, -0.95, 0.82, 0.26, 0.26, 0.7, A, 2.2);
  B.nozzle(1.8, -0.95, -1.75, 0.34, 0.55, 9);
  B.nozzle(px, -0.05, -2.1, 0.2, 0.35, 6); // (after the pod's: the engines keep V28's order)
  B.hatch(2.18, -0.95, -0.5, 0.22, 0.5, qFrom(v3(1, 0, 0), true)); B.vents(1.8, -0.57, -0.9, 0.2, 0.5, 8);
  // the fin over the hull with its rudder; the vane across the ring, all-moving (pitch)
  B.paint(); B.surface({ x: px, y: 0.4, z: -0.6, c: 1.0, th: 0.07 }, { x: px, y: 1.57, z: -1.4, c: 0.3, th: 0.06 }, A, 0.68, 0.12, 0.92, 'yaw', 1, A, { up: 'x', nu: 12 });
  const cz = Math.cos(12 * Math.PI / 180), sz = Math.sin(12 * Math.PI / 180);
  B.movable({ x: rx - 1.2 * cz, y: 0.1 - 1.2 * sz, z: -0.95, c: 0.3, th: 0.09 }, { x: rx + 1.2 * cz, y: 0.1 + 1.2 * sz, z: -0.95, c: 0.3, th: 0.09 }, CER, 'pitch', 1, { nu: 10 });
  B.navPod(rx + R + 0.1, 0.1, -0.5, RED, 'steady', v3(1, 0, 0)); B.navPod(px - 0.6, 0, -0.5, GRN, 'steady', v3(-1, 0, 0)); B.light(rx, R + 0.25, -0.5, WHT, 'strobe');
  B.tips.push({ x: rx + R, y: 0.1, z: -1 }, { x: px - 0.5, y: 0, z: -1.5 });
  return B.finish([0.2, 0.0, 0.7, 0.25, 1.45], B.xf);
}

function lancer(B) {
  const P = B.P, A = B.A;
  // the needle: a long chined fuselage tapering to a blade nose
  B.paint(), B.loft([{ z: -2.72, w: 0.26, t: 0.3, b: 0.3, n: 2.2 }, { z: -2.3, w: 0.36, t: 0.42, b: 0.42, n: 2.3 }, { z: -1.0, w: 0.39, t: 0.46, b: 0.45, n: 2.4 }, { z: 0.6, w: 0.375, t: 0.44, b: 0.43, n: 2.5 },
    { z: 1.8, w: 0.31, t: 0.36, b: 0.35, n: 2.8 }, { z: 2.9, w: 0.21, t: 0.2, b: 0.2, n: 3.3 }, { z: 3.8, w: 0.085, t: 0.08, b: 0.08, n: 2.6 }, { z: 4.3, w: 0.004, t: 0.004, b: 0.004, n: 2 }], P, { seg: 36, colZA: noseCols(P, 1.0, 2.2, 3.7) });
  B.canopy(0.3, -0.6, 1.0, 0.34, 0.85);
  B.metal().at(0, 0, 4.4).cyl(0.02, 0.008, 0.3, 6, STEEL);
  // long slit intakes along the flanks, a spine with its grille and antennas
  for (const s of [-1, 1]) B.intake(0.36 * s, -0.08, 0.45, 0.07, 0.17, 0.5, P, 3.2);
  B.vents(0, 0.44, -1.55, 0.16, 0.7, 10); B.blade(0, 0.45, -0.9, 0.17); B.blade(0, -0.45, -0.3, 0.12, v3(0, -1, 0)); B.dome(0, -0.28, 2.3, 0.08, v3(0, -1, 0));
  for (const s of [-1, 1]) {
    // the mandibles: two sensor prongs reaching past the nose, a glowing sensor in each tip
    B.dark(); B.loft([{ z: 1.0, w: 0.1, t: 0.08, b: 0.1, n: 2.6 }, { z: 1.3, w: 0.14, t: 0.11, b: 0.13, n: 2.8 }, { z: 3.3, w: 0.13, t: 0.1, b: 0.12, n: 2.8 }, { z: 4.0, w: 0.06, t: 0.05, b: 0.06, n: 2.4 }, { z: 4.2, w: 0.004, t: 0.004, b: 0.004, n: 2 }], GUN, { x: 0.5 * s, y: -0.05, seg: 18 });
    B.glow(3).at(0.5 * s, -0.05, 3.98).sphere(0.035, 10, 6, [...A.slice(0, 3).map(c => 0.5 + c * 0.5), 1]);
    B.dark(); B.loft([{ z: 0.72, w: 0.1, t: 0.05, b: 0.06, n: 3 }, { z: 0.85, w: 0.16, t: 0.07, b: 0.07, n: 3.5 }, { z: 1.2, w: 0.16, t: 0.07, b: 0.07, n: 3.5 }, { z: 1.32, w: 0.1, t: 0.05, b: 0.06, n: 3 }], DARK, { x: 0.36 * s, y: -0.05, seg: 16 });
    for (let k = 0; k < 4; k++) B.hatch(0.5 * s, 0.07, 1.6 + k * 0.42, 0.1, 0.28, qFrom(v3(0, 1, 0), true));
    // the delta wing with its aileron and an accent band behind the leading edge
    const lead = u => u < 0.18 ? A : P;
    B.paint(); B.surface({ x: 0.36 * s, y: -0.04, z: -0.7, c: 1.4, th: 0.065 }, { x: 1.5 * s, y: -0.04, z: -1.85, c: 0.36, th: 0.05 }, P, 0.72, 0.1, 0.86, 'roll', s, A, { nu: 14, colU: lead });
    B.navPod(1.55 * s, -0.04, -2.0, s > 0 ? RED : GRN, 'steady', v3(0, 0, -1)); B.tips.push({ x: 1.55 * s, y: -0.04, z: -2.1 });
    B.rcs(1.35 * s, 0.03, -1.9, v3(0, 1, 0)); B.rcs(0.22 * s, 0.05, 3.2, v3(s, 0, 0));
    B.metal().at(0.2 * s, -0.3, -2.75).cyl(0.07, 0.06, 0.3, 12, [0.26, 0.27, 0.29, 0]); B.dark().at(0.2 * s, -0.3, -2.91).cyl(0.045, 0.045, 0.02, 10, SOOT);
    B.glow(1.4).at(0.385 * s, 0.12, -0.6).box(0.012, 0.02, 0.7, FORM);
  }
  // the dorsal fin with its rudder (the strobe on its tip), the ventral fin
  B.paint(); B.surface({ x: 0, y: 0.3, z: -1.5, c: 1.2, th: 0.075 }, { x: 0, y: 1.37, z: -2.45, c: 0.3, th: 0.06 }, A, 0.68, 0.1, 0.9, 'yaw', 1, A, { up: 'x', nu: 12 });
  B.light(0, 1.45, -2.7, WHT, 'strobe');
  B.paint(); B.wing({ x: 0, y: -0.3, z: -1.9, c: 0.8, th: 0.075 }, { x: 0, y: -0.87, z: -2.55, c: 0.2, th: 0.06 }, P, { up: 'x', nu: 10 });
  B.shield(0, 0, -2.55, 0.35, 0.22, 14);
  B.nozzle(0, 0, -2.95, 0.36, 0.6, 10);
  return B.finish([-1.2, 0.0, 0.8, 0.28, 0.5], B.xf);
}

function halberd(B) {
  const P = B.P, A = B.A, below = qFrom(v3(0, -1, 0), true), top = qFrom(v3(0, 1, 0), true);
  // the armoured hull: a hexagonal slab with a second layer of plates bolted over it and a sloped glacis
  B.paint().at(0, 0, 0).plate([[-1.3, -2.1], [-1.3, 1.2], [-0.7, 2.2], [0.7, 2.2], [1.3, 1.2], [1.3, -2.1]], 0.62, P, 0.12);
  B.dark().at(0, -0.36, -0.1).plate([[-1.2, -2.0], [-1.2, 1.0], [-0.5, 1.9], [0.5, 1.9], [1.2, 1.0], [1.2, -2.0]], 0.2, GUN, 0.05);
  if (B.hi) { B.paint().at(0, 0.315, -0.9).plate([[-1.18, -1.05], [-1.18, 0.9], [1.18, 0.9], [1.18, -1.05]], 0.03, P, 0.012);
    for (const s of [-1, 1]) B.paint().at(0.95 * s, 0.315, 1.35).plate([[-0.3, -0.42], [-0.3, 0.1], [0.05 * s, 0.75], [0.3, 0.1], [0.3, -0.42]].map(([x, z]) => [x, z]), 0.03, P, 0.012);
    for (let k = 0; k < 10; k++) for (const s of [-1, 1]) B.metal().at(1.22 * s, 0.335, -1.9 + k * 0.33).sphere(0.018, 8, 5, STEEL); }
  B.paint().at(0, 0.2, 1.95, QX(-24)).plate([[-0.62, -0.25], [-0.62, 0.25], [0.62, 0.25], [0.62, -0.25]], 0.05, A, 0.02);
  B.dark().at(0, -0.12, 2.18).bbox(0.9, 0.1, 0.12, 0.03, SOOT);
  for (const z of [-1.4, -0.4, 0.6]) B.hatch(0, -0.465, z, 1.4, 0.5, below);
  for (const s of [-1, 1]) {
    // the armoured side pods: rounded boxes with sloped accent noses, sensor windows, grilles, hatches, a rocket rack below
    B.paint(), B.loft([{ z: -2.25, w: 0.34, t: 0.44, b: 0.44, n: 5 }, { z: -2.12, w: 0.375, t: 0.475, b: 0.475, n: 5 }, { z: 1.5, w: 0.375, t: 0.475, b: 0.475, n: 5 }, { z: 1.66, w: 0.34, t: 0.43, b: 0.45, n: 5 }], P, { x: 1.75 * s, y: 0.05, seg: 32 });
    B.paint().at(1.75 * s, 0.05, 2.0, QX(28)).bbox(0.72, 0.6, 0.7, 0.1, A);
    B.dark().at(1.75 * s, 0.05, 1.9).bbox(0.5, 0.35, 0.5, 0.05, SOOT); B.glass().at(1.75 * s, 0.07, 2.16).bbox(0.36, 0.16, 0.05, 0.02, GLASS);
    for (let k = 0; k < 4; k++) B.vents(2.13 * s, 0.05, -1.6 + k * 0.9, 0.5, 0.55, 7, qFrom(v3(s, 0, 0), true).multiply(QY(90)));
    B.hatch(1.75 * s, 0.53, -0.3, 0.5, 0.9, top); B.hatch(1.75 * s, 0.53, 0.9, 0.5, 0.6, top);
    if (B.hi) { B.dark().at(1.93 * s, -0.33, -0.2).bbox(0.2, 0.15, 1.3, 0.035, GUN); for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) B.dark().at(1.93 * s + (k - 0.5) * 0.09, -0.33 + (j - 0.5) * 0.07, 0.455).cyl(0.03, 0.03, 0.02, 8, SOOT); } // a rocket rack under the pod's outer edge
    // the fin on each pod with its rudder
    const fd = { x: Math.sin(8 * Math.PI / 180) * s, y: Math.cos(8 * Math.PI / 180) };
    B.paint(); B.surface({ x: 1.75 * s, y: 0.5, z: -1.1, c: 1.3, th: 0.09 }, { x: 1.75 * s + 0.8 * fd.x, y: 0.75 + 0.8 * fd.y, z: -1.9, c: 0.5, th: 0.075 }, A, 0.7, 0.15, 0.9, 'yaw', 1, A, { up: 'x', nu: 12 });
    B.navPod(2.15 * s, 0.3, 1.2, s > 0 ? RED : GRN, 'steady', v3(s, 0, 0)); B.tips.push({ x: 2.1 * s, y: 0.05, z: -2.2 });
    for (const x of [0.45, 1.25]) { B.nozzle(x * s, 0.02, -2.45, 0.3, 0.6, 9); }
    B.glow(1.4).at(2.128 * s, 0.38, 0.4).box(0.012, 0.02, 0.8, FORM);
  }
  // the armoured cockpit housing and canopy, the radiator on the back, the elevator across the stern
  B.paint(), B.loft([{ z: 0.22, w: 0.4, t: 0.1, b: 0.1, n: 4 }, { z: 0.3, w: 0.45, t: 0.15, b: 0.15, n: 4.5 }, { z: 1.45, w: 0.45, t: 0.15, b: 0.15, n: 4.5 }, { z: 1.6, w: 0.36, t: 0.1, b: 0.12, n: 4 }], P, { y: 0.42, seg: 28 });
  B.canopy(0.5, 0.3, 1.6, 0.36, 1.1);
  B.vents(0, 0.44, -0.9, 1.3, 1.25, 9);
  B.movable({ x: -1.1, y: 0.35, z: -1.75, c: 0.3, th: 0.1 }, { x: 1.1, y: 0.35, z: -1.75, c: 0.3, th: 0.1 }, A, 'pitch', 1, { nu: 10 });
  B.blade(-0.4, 0.57, 0.1, 0.22); B.blade(0.4, 0.315, -1.5, 0.15);
  B.light(0, 0.62, -1.9, WHT, 'strobe');
  return B.finish([0.0, 0.05, 1.0, 0.35, 2.2], B.xf);
}

function corsair(B) {
  const P = B.P, A = B.A;
  // the port hull, an old round freighter body, patched; its big engine
  B.paint(), B.loft([{ z: -2.2, w: 0.42, t: 0.42, b: 0.42, n: 2.1 }, { z: -1.7, w: 0.5, t: 0.5, b: 0.5, n: 2.1 }, { z: 0.6, w: 0.52, t: 0.52, b: 0.52, n: 2.1 }, { z: 1.5, w: 0.4, t: 0.4, b: 0.4, n: 2.2 }, { z: 2.1, w: 0.15, t: 0.15, b: 0.15, n: 2.2 }, { z: 2.25, w: 0.004, t: 0.004, b: 0.004 }], P, { x: -1.05, seg: 34 });
  B.nozzle(-1.05, 0, -2.3, 0.44, 0.6, 10);
  for (let k = 0; k < 7; k++) B.dark().at(-1.05, 0, -1.6 + k * 0.45).torus(0.515, 0.012, B.sg(30), 3, SOOT);
  B.dark().at(-1.05, 0.38, -0.6).bbox(0.5, 0.1, 0.9, 0.03, RUST); B.paint().at(-1.42, 0.1, 0.4).bbox(0.12, 0.42, 0.7, 0.03, OLIVE);
  B.hatch(-1.05, 0.52, 0.5, 0.3, 0.42, qFrom(v3(0, 1, 0), true), RUST); B.hatch(-1.56, -0.05, -0.9, 0.3, 0.6, qFrom(v3(-1, 0, 0), true));
  // the starboard hull, a boxy cargo module: an intake grille in front, two small engines, slats on top
  B.paint(), B.loft([{ z: -2.0, w: 0.4, t: 0.38, b: 0.38, n: 5 }, { z: -1.88, w: 0.425, t: 0.4, b: 0.4, n: 6 }, { z: 1.08, w: 0.425, t: 0.4, b: 0.4, n: 6 }, { z: 1.2, w: 0.39, t: 0.37, b: 0.37, n: 5 }], OLIVE, { x: 1.0, y: -0.05, seg: 32 });
  B.dark().at(1.0, -0.05, 1.35).bbox(0.7, 0.6, 0.4, 0.15, GUN); B.vents(1.0, -0.05, 1.56, 0.56, 0.42, 7, QX(90));
  for (const y of [-0.22, 0.14]) B.nozzle(1.0, y, -2.25, 0.2, 0.42, 6);
  B.dark().at(1.0, 0.38, -0.8).bbox(0.6, 0.06, 1.3, 0.02, GUN);
  for (let k = 0; k < 6; k++) B.metal().at(1.0, 0.42, 0.1 - k * 0.22).bbox(0.7, 0.14, 0.04, 0.01, STEEL);
  B.hatch(1.43, -0.05, -1.0, 0.4, 0.6, qFrom(v3(1, 0, 0), true)); B.hatch(1.43, -0.05, 0.3, 0.4, 0.5, qFrom(v3(1, 0, 0), true), RUST);
  // the truss between them: tubes with welded joints and diagonal braces, a pipe and a cable run
  const nodes = [[0.25, 0.4], [-0.25, 0.4], [0.25, -1.2], [-0.25, -1.2]];
  for (const [y, z] of nodes) { B.metal().at(0, y, z, QY(90)).cyl(0.05, 0.05, 1.6, B.sg(10), STEEL); if (B.hi) for (const x of [-0.55, 0.55]) B.metal().at(x, y, z).sphere(0.075, 10, 6, TI); }
  for (const z of [0.4, -1.2]) for (const s of [-1, 1]) B.metal().at(0, 0, z, QZ(55 * s).multiply(QY(90))).cyl(0.035, 0.035, 0.9, B.sg(8), STEEL);
  for (const y of [0.25, -0.25]) B.metal().at(0, y, -0.4, QX(0)).cyl(0.03, 0.03, 1.6, B.sg(8), STEEL);
  B.metal().at(0, 0, 0).tube([v3(-0.62, 0.32, 1.0), v3(-0.6, 0.35, -0.4), v3(-0.75, 0.3, -1.6)], 0.05, B.sg(8), STEEL);
  if (B.hi) B.g.mat(0.1, 0.8, 0, 0).tube([v3(-0.55, -0.32, 0.9), v3(0, -0.36, 0.2), v3(0.55, -0.32, -0.6), v3(0.6, -0.3, -1.4)], 0.028, 6, RUBBER);
  // the cockpit pod at the front, braced to the truss
  B.paint(), B.loft([{ z: 1.0, w: 0.02, t: 0.02, b: 0.02 }, { z: 1.15, w: 0.32, t: 0.32, b: 0.32, n: 2.2 }, { z: 1.8, w: 0.36, t: 0.36, b: 0.36, n: 2.3 }, { z: 2.3, w: 0.26, t: 0.26, b: 0.26, n: 2.3 }, { z: 2.55, w: 0.004, t: 0.004, b: 0.004 }], A, { y: 0.05, seg: 30, colZA: noseCols(A, 2.2, 2.4, 2.46) });
  B.canopy(0.18, 1.2, 2.3, 0.27, 1);
  B.metal().at(0, 0.05, 0.95).bbox(0.8, 0.08, 0.12, 0.02, STEEL).at(0, 0.05, 1.0).bbox(0.08, 0.08, 1.2, 0.02, STEEL);
  B.rcs(0.3, 0.05, 2.0, v3(1, 0, 0)); B.rcs(-0.3, 0.05, 2.0, v3(-1, 0, 0)); B.blade(0, 0.41, 1.4, 0.14);
  // the fins (a tall one on the port hull with its rudder, a small one on the cargo module) and the elevator between the hulls
  B.paint(); B.surface({ x: -1.05 - 0.1 * Math.cos(102 * Math.PI / 180), y: 0.4, z: -1.0, c: 1.0, th: 0.08 }, { x: -1.05 + 0.8 * Math.cos(102 * Math.PI / 180), y: 0.45 + 0.8 * Math.sin(102 * Math.PI / 180), z: -1.8, c: 0.3, th: 0.065 }, A, 0.7, 0.12, 0.9, 'yaw', 1, A, { up: 'x', nu: 12 });
  B.paint(); B.wing({ x: 1.0, y: 0.32, z: -1.4, c: 0.6, th: 0.1 }, { x: 1.0, y: 0.92, z: -1.6, c: 0.4, th: 0.08 }, OLIVE, { up: 'x', nu: 10 });
  B.movable({ x: -0.6, y: -0.05, z: -1.25, c: 0.25, th: 0.1 }, { x: 0.6, y: -0.05, z: -1.25, c: 0.25, th: 0.1 }, P, 'pitch', 1, { nu: 10 });
  B.navPod(-1.55, 0, -0.4, GRN, 'steady', v3(-1, 0, 0)); B.navPod(1.47, -0.05, -0.4, RED, 'steady', v3(1, 0, 0)); B.light(1.0, 0.95, -1.9, WHT, 'strobe');
  B.tips.push({ x: -1.5, y: 0, z: -1.6 }, { x: 1.45, y: 0, z: -1.6 });
  return B.finish([-0.4, 0.0, 0.8, 0.3, 1.5], B.xf);
}

// V26 (Galacticus): SOLSTICE, the Season 1 pass ship. A flattened blade fuselage on an inverted-gull (W) wing, the two
// outer engines hung at the crank of the W and a third in the tail, three abreast; a swept dorsal fin under a T-tail, and
// gold Overdrive glow lines down the flanks. Light steel trim is its secondary paint region.
const TRIM = tag([0.72, 0.74, 0.78, 0], REGION.secondary);
function solstice(B) {
  const P = B.P, A = B.A, d = Math.PI / 180;
  B.paint(), B.loft([{ z: -2.42, w: 0.27, t: 0.2, b: 0.2, n: 2.2 }, { z: -1.9, w: 0.46, t: 0.33, b: 0.32, n: 2.6 }, { z: -0.8, w: 0.52, t: 0.375, b: 0.36, n: 2.8 }, { z: 0.6, w: 0.48, t: 0.345, b: 0.33, n: 2.9 },
    { z: 1.8, w: 0.36, t: 0.26, b: 0.25, n: 3.2 }, { z: 2.9, w: 0.21, t: 0.13, b: 0.13, n: 3.5 }, { z: 3.7, w: 0.065, t: 0.045, b: 0.045, n: 2.6 }, { z: 4.0, w: 0.004, t: 0.003, b: 0.003, n: 2 }], P, { seg: 40, colZA: noseCols(P, 1.6, 2.6, 3.6) });
  B.canopy(0.22, 0.3, 2.1, 0.33, 0.92);
  B.g.mat(0.1, 0.45, 1, DET.hull); B.loft([{ z: -0.9, w: 0.05, t: 0.02, b: 0.02, n: 3 }, { z: -0.75, w: 0.3, t: 0.05, b: 0.05, n: 4 }, { z: 1.55, w: 0.3, t: 0.05, b: 0.05, n: 4 }, { z: 1.7, w: 0.05, t: 0.02, b: 0.02, n: 3 }], TRIM, { y: -0.34, seg: 24 }); // keel plate
  B.nozzle(0, 0, -2.62, 0.34, 0.5, 10); // the tail engine
  B.blade(0, 0.36, -0.4, 0.18); B.dome(0, -0.39, 2.2, 0.075, v3(0, -1, 0)); B.metal().at(0, 0, 4.1).cyl(0.02, 0.008, 0.32, 6, STEEL);
  B.vents(0, 0.38, -1.25, 0.18, 0.8, 11);
  const cr = 16 * d, ox = 0.38 + 1.0 * Math.cos(cr), oy = -0.1 - 1.0 * Math.sin(cr); // the crank of the W
  for (const s of [-1, 1]) {
    // inner wing: anhedral, swept back; outer wing: dihedral, swept back harder, its aileron cut out; the engine pod at the crank
    B.paint(); B.wing({ x: 0.38 * s, y: -0.1, z: 0.7, c: 2.05, th: 0.07 }, { x: ox * s, y: oy, z: -0.25, c: 1.2, th: 0.065 }, P, { capTip: false, nu: 16 });
    const tx = (ox + 1.36 * Math.cos(24 * d)) * s, ty = oy + 1.36 * Math.sin(24 * d);
    const lead = u => u < 0.15 ? A : P;
    B.paint(); B.surface({ x: ox * s, y: oy, z: -0.3, c: 1.15, th: 0.065 }, { x: tx - 0.06 * s, y: ty - 0.02, z: -1.42, c: 0.44, th: 0.055 }, P, 0.72, 0.12, 0.86, 'roll', s, A, { nu: 14, colU: lead });
    B.paint(), B.loft([{ z: -1.95, w: 0.25, t: 0.25, b: 0.25, n: 2.1 }, { z: -1.6, w: 0.3, t: 0.3, b: 0.3, n: 2.2 }, { z: -0.3, w: 0.31, t: 0.31, b: 0.31, n: 2.2 }, { z: 0.3, w: 0.26, t: 0.26, b: 0.26, n: 2.3 }, { z: 0.55, w: 0.23, t: 0.23, b: 0.23, n: 2.3 }], P, { x: ox * s, y: oy, seg: 30 });
    B.intake(ox * s, oy, 0.57, 0.19, 0.19, 0.6, P, 2.3);
    B.dark().at(ox * s, oy - 0.27, -0.6).bbox(0.16, 0.08, 1.3, 0.02, TRIM);
    B.nozzle(ox * s, oy, -2.12, 0.27, 0.46, 9);
    B.navPod(tx, ty, -1.82, s > 0 ? RED : GRN, 'steady', v3(0, 0, -1)); B.tips.push({ x: tx, y: ty, z: -1.86 });
    B.rcs(tx - 0.15 * s, ty + 0.05, -1.55, v3(0, 1, 0)); B.rcs(0.2 * s, 0.0, 3.0, v3(s, 0, 0));
    // Overdrive glow lines along the flanks, and a trim strake ahead of the wing root
    B.glow(3.2).at(0.47 * s, 0.05, -0.2).bbox(0.03, 0.05, 2.3, 0.01, B.Aglow);
    B.paint().at(0.34 * s, -0.04, 1.55, QZ(-10 * s)).plate([[0, -0.6], [0, 0.9], [0.42 * s, -0.4], [0.42 * s, -0.6]], 0.06, TRIM, 0.02);
    B.hatch(ox * s + 0.31 * s, oy, -0.9, 0.18, 0.5, qFrom(v3(s, 0, 0), true)); B.cannon(0.42 * s, -0.12, 1.6, 0.026, 0.4);
  }
  // the swept dorsal fin with its gold leading edge and rudder, under the T-tail whose elevator is cut out of it
  const fin = u => u < 0.2 ? A : P;
  B.paint(); B.surface({ x: 0, y: 0.32, z: -0.95, c: 1.65, th: 0.08 }, { x: 0, y: 1.26, z: -1.82, c: 0.66, th: 0.07 }, P, 0.7, 0.08, 0.92, 'yaw', 1, A, { up: 'x', nu: 14, colU: fin });
  // the tailplane, swept with a straight trailing edge, and the elevator behind it across both halves (all-moving)
  for (const s of [-1, 1]) { B.paint(); B.wing({ x: 0.04 * s, y: 1.27, z: -1.86, c: 0.6, th: 0.08 }, { x: 1.05 * s, y: 1.27, z: -2.36, c: 0.1, th: 0.07 }, A, { nu: 12 }); }
  B.movable({ x: -1.0, y: 1.27, z: -2.48, c: 0.2, th: 0.09 }, { x: 1.0, y: 1.27, z: -2.48, c: 0.2, th: 0.09 }, TRIM, 'pitch', 1, { nu: 8 });
  B.light(0, 1.36, -2.6, WHT, 'strobe');
  return B.finish([-0.45, 0.0, 0.9, 0.24, 0.52], B.xf);
}
const BUILDERS = { kestrel, wisp, lancer, halberd, corsair, solstice };
// the full-detail ship, and the light version for far away on the full one's scale
export function buildShip(def, paint, accent, lod = 0) {
  const b = BUILDERS[def.id] || BUILDERS.kestrel, hi = b(new Builder(def, paint || def.color, accent || def.accent, 0));
  if (lod) { const L = new Builder(def, paint || def.color, accent || def.accent, 1); L.xf = hi.xf; return b(L); }
  return hi;
}
// Cockpit interior, in ship-local coordinates around the pilot's eye (origin). V29: the same dashboard, screen and pillars
// in more detail: a glare hood over the instruments, a side display in a bezel at each end of the dash, switch panels
// with guarded switches on the side consoles, throttle and stick, a HUD combiner on its bracket, the canopy bow's frame.
export function buildCockpit() {
  const g = new Geo(), D = [0.08, 0.085, 0.095, 0], F = [0.16, 0.165, 0.18, 0], K = [0.05, 0.05, 0.055, 0], LIT = [[1, 0.6, 0.2, 1], [0.3, 0.9, 1, 1], [0.4, 1, 0.5, 1]];
  g.mat(0.6, 0.55, 0, DET.hull).at(0, -0.36, 0.62).bbox(1.1, 0.16, 0.42, 0.05, D);
  g.mat(0.6, 0.55, 0, DET.hull).at(0, -0.3, 0.83, QX(-28)).bbox(1.06, 0.06, 0.2, 0.02, F);
  g.mat(0.3, 0.85, 0, 0).at(0, -0.236, 0.88, QX(-8)).bbox(0.86, 0.022, 0.14, 0.009, K); // the glare hood's soft lip, no higher than the dash (the view stays as open as before)
  for (const s of [-1, 1]) {
    g.mat(0.5, 0.5, 0, DET.hull).at(0.62 * s, -0.42, 0.15).bbox(0.22, 0.2, 0.9, 0.05, D);
    for (let k = 0; k < 6; k++) g.mat(0, 0.4, 3, 0).at(0.62 * s - 0.06 + (k % 3) * 0.05, -0.31, -0.05 + Math.floor(k / 3) * 0.08).box(0.025, 0.012, 0.025, k % 2 ? LIT[0] : LIT[1]);
    // switch panels on the console: toggles, two of them under guards, a row of small status lamps
    g.mat(0.5, 0.6, 0, 0).at(0.62 * s, -0.315, 0.3).bbox(0.18, 0.012, 0.34, 0.004, K);
    for (let k = 0; k < 8; k++) { const x = 0.62 * s - 0.06 + (k % 4) * 0.04, z = 0.2 + Math.floor(k / 4) * 0.12; g.mat(1, 0.3, 0, 0).at(x, -0.3, z, QX(-20)).cyl(0.004, 0.003, 0.03, 6, STEEL); }
    for (const z of [0.2, 0.32]) g.mat(0.2, 0.5, 0, 0).at(0.62 * s + 0.07, -0.298, z).bbox(0.03, 0.03, 0.04, 0.004, [0.6, 0.08, 0.05, 0]);
    for (let k = 0; k < 5; k++) g.mat(0, 0.4, 2.2, 0).at(0.62 * s - 0.07 + k * 0.035, -0.31, 0.47).box(0.016, 0.008, 0.012, LIT[k % 3]);
    // a side display in its bezel at each end of the dash
    g.mat(0.4, 0.5, 0, 0).at(0.42 * s, -0.27, 0.72, QX(-62).multiply(QY(-14 * s))).bbox(0.2, 0.17, 0.02, 0.008, K);
    g.mat(0, 0.3, 1.4, 0).at(0.42 * s, -0.262, 0.715, QX(-62).multiply(QY(-14 * s))).box(0.15, 0.12, 0.004, s > 0 ? [0.08, 0.35, 0.3, 1] : [0.3, 0.22, 0.06, 1]);
    for (let k = 0; k < 5; k++) g.mat(0.6, 0.4, 0, 0).at(0.42 * s - 0.07 + k * 0.035, -0.3, 0.665, QX(-62).multiply(QY(-14 * s))).box(0.02, 0.012, 0.01, F);
    g.mat(0.7, 0.45, 0, DET.hull).at(0.38 * s, 0.02, 0.85, QZ(-24 * s).multiply(QX(-12))).bbox(0.045, 0.8, 0.05, 0.015, F);
  }
  // throttle at the left hand, stick between the knees (both mostly below the view, they show when you look down)
  g.mat(0.4, 0.6, 0, 0).at(0.5, -0.36, 0.08, QX(18)).bbox(0.05, 0.12, 0.07, 0.015, K); g.mat(1, 0.35, 0, 0).at(0.5, -0.42, 0.06).bbox(0.09, 0.03, 0.18, 0.01, F);
  g.mat(1, 0.35, 0, 0).at(0, -0.5, 0.3, QX(-12)).cyl(0.015, 0.012, 0.22, 8, F); g.mat(0.4, 0.6, 0, 0).at(0, -0.39, 0.33, QX(-12)).bbox(0.045, 0.08, 0.05, 0.015, K);
  g.mat(0.7, 0.45, 0, DET.hull).at(0, 0.4, 0.86).bbox(1.05, 0.04, 0.05, 0.015, F);
  g.mat(1, 0.35, 0, 0).at(0, -0.215, 0.8).bbox(0.2, 0.018, 0.03, 0.006, F); for (const s of [-1, 1]) g.mat(1, 0.35, 0, 0).at(0.09 * s, -0.155, 0.81, QX(-14)).bbox(0.01, 0.11, 0.01, 0.004, F); // the HUD combiner's bracket, low and thin
  const screen = new Geo().mat(0, 0.3, 2.2, 0).at(0, -0.255, 0.71, QX(-62)).box(0.62, 0.24, 0.005, [1, 1, 1, 1]);
  const glass = new Geo().mat(0.9, 0.04, 0, DET.glass).at(0, 0.0, -0.1).lathe([[0.62, 0.9], [0.58, 1.05], [0.4, 1.2], [0.05, 1.3]], 24, GLASS, 1.25, 1.0, 0.15, Math.PI - 0.15);
  glass.at(0, -0.105, 0.83, QX(-16)).box(0.17, 0.1, 0.004, [0.1, 0.25, 0.2, 0]); // the HUD combiner (drawn with the canopy glass)
  return { body: g.build(), screen: screen.build(), glass: glass.build() };
}
export { Vec3, QY };
