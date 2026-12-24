// GALACTIC RUSH V23 — the town of Skyreach Harbour (src/render/courses/skyparts.js calls this): a real harbour town
// instead of rows of boxes. Streets first: the promenade along the course, Harbour Street and Upper Street parallel to
// it, cross streets that are never quite straight, a market square with its hall, a fountain and lime trees. The blocks
// between them are filled round their edges with terraced townhouses, every one its own frontage, height (two to five
// storeys), plaster colour and roof (gabled to the street or eaves to the street, terracotta, slate or copper), with
// chimneys and dormers; corner houses with turrets; landmarks: the customs house with its clock tower on the square, the
// church with its spire on the upper street, warehouses toward the jetties. Houses stand level on stone plinths where the
// island's ground slopes; the streets are paved over it. All of it stays within the harbour's ground (W.inHarbour), and
// every building is checked against the racing corridor before it is placed (okS: tests/v18-skyreach-audit.mjs).
// Drawn with the stone shader of Eden Prime (e16stone): kind 0 windowed walls (an arcade on the ground floor), 1 plain
// stone, 2 roof tiles (vari > 4.5 slate), 3 metal (vari > 6 copper gone green), 4 glass, 5 lights.
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo } from '../geo.js';
import { v3 } from './common.js';

const PLASTER = [[0.92, 0.8, 0.52], [0.86, 0.6, 0.44], [0.93, 0.9, 0.82], [0.78, 0.52, 0.4], [0.84, 0.66, 0.62], [0.62, 0.72, 0.8], [0.94, 0.78, 0.42], [0.7, 0.76, 0.62], [0.9, 0.86, 0.76], [0.72, 0.5, 0.36], [0.8, 0.74, 0.84], [0.96, 0.92, 0.86]];
const ROOF = [[0.62, 0.3, 0.2], [0.55, 0.26, 0.18], [0.7, 0.38, 0.24], [0.48, 0.25, 0.2], [0.6, 0.34, 0.26]];

// p0: the course's point the town is laid out from; flat: along the course; west: toward the town (away from it)
export function buildTown(gfx, t, W, items, { h, p0, flat, west, okS, seed }) {
  const R = makeRng(seed), g = new Geo(), lamps = [];
  const W2 = (al, of) => v3(p0.x + flat.x * al + west.x * of, 0, p0.z + flat.z * al + west.z * of);
  const yaw0 = Math.atan2(west.x, west.z); // a house's frame at yaw0: local x along the course, local z away from it (toward the island's western edge)
  const ground = (x, z) => { const y = h.hAt(x, z); return y == null ? null : y; };
  const inTown = (al, of) => Math.abs(al) < 252 && of > 22 && of < 198;
  // ---- the street plan (in the town's own coordinates: al along the course, of away from it)
  const MAIN = 80, UPPER = 146, PROM = [24, 38];
  const cross = [-200, -112, -20, 70, 168].map((a, k) => ({ a, tilt: (R() - 0.5) * 0.16, wid: k === 2 ? 11 : 9 })); // al of a cross street at of: a + tilt * (of - 110)
  const crossAt = (c, of) => c.a + c.tilt * (of - 110);
  const SQ = { al: 20, of: 112, ha: 34, ho: 26 }; // the market square: centre, half sizes
  const onStreet = (al, of, pad = 0) => (of > PROM[0] - pad && of < PROM[1] + pad) || Math.abs(of - MAIN) < 6 + pad || Math.abs(of - UPPER) < 5 + pad ||
    cross.some(c => Math.abs(al - crossAt(c, of)) < c.wid / 2 + pad) || (Math.abs(al - SQ.al) < SQ.ha + pad && Math.abs(of - SQ.of) < SQ.ho + pad);

  // ---- the house kit: a frame (centre c on the ground floor's level, yaw), local x along its street, z into the block
  const quatOf = yaw => new Quat().setAxisAngle(0, 1, 0, yaw);
  const L = (c, q, x, y, z) => v3(x, y, z).applyQuat(q).add(c);
  const face = (pts, n, col, M) => { g.M = M; const ids = pts.map(p => g.raw(p, n, col)); if (ids.length === 4) g.quad(ids[0], ids[1], ids[2], ids[3]); else g.tri(ids[0], ids[1], ids[2]); };
  const nrm = (a, b, c) => { const n = new Vec3().crossVectors(new Vec3().subVectors(b, a), new Vec3().subVectors(c, a)).normalize(); return n; };
  const quadN = (a, b, c, d, col, M, out = null) => { let n = nrm(a, b, c); if (out && n.dot(out) < 0) n.scale(-1); face([a, b, c, d], n, col, M); };
  const triN = (a, b, c, col, M, out = null) => { let n = nrm(a, b, c); if (out && n.dot(out) < 0) n.scale(-1); face([a, b, c], n, col, M); };
  // a box of walls (no top, no bottom): w along x, d along z, from y0 to y1; M its material
  const walls = (c, q, w, d, y0, y1, col, M) => { const P = (sx, y, sz) => L(c, q, sx * w / 2, y, sz * d / 2), ctr = L(c, q, 0, (y0 + y1) / 2, 0);
    for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { const p = [P(a[0], y0, a[1]), P(b[0], y0, b[1]), P(b[0], y1, b[1]), P(a[0], y1, a[1])], out = p[0].clone().add(p[1]).scale(0.5).sub(ctr); out.y = 0; quadN(p[0], p[1], p[2], p[3], col, M, out); } };
  const lid = (c, q, w, d, y, col, M) => quadN(L(c, q, -w / 2, y, -d / 2), L(c, q, w / 2, y, -d / 2), L(c, q, w / 2, y, d / 2), L(c, q, -w / 2, y, d / 2), col, M, v3(0, 1, 0));
  // a gabled roof over w x d at height y, its ridge along x (eaves to the street) or along z (gable to the street), rh high, o overhang
  const gable = (c, q, w, d, y, rh, alongX, o, col, M, wallCol, wallM) => { const A = alongX ? w / 2 + o * 0.4 : w / 2 + o, B = alongX ? d / 2 + o : d / 2 + o * 0.4;
    if (alongX) { const r0 = L(c, q, -A, y + rh, 0), r1 = L(c, q, A, y + rh, 0);
      for (const s of [-1, 1]) quadN(L(c, q, -A, y - o * 0.5, s * B), L(c, q, A, y - o * 0.5, s * B), r1, r0, col, M, L(c, q, 0, 0, s).sub(c).add(v3(0, 1, 0)));
      for (const s of [-1, 1]) triN(L(c, q, s * w / 2, y, -d / 2), L(c, q, s * w / 2, y, d / 2), L(c, q, s * w / 2, y + rh * (d / 2) / B, 0), wallCol, wallM, L(c, q, s, 0, 0).sub(c)); }
    else { const r0 = L(c, q, 0, y + rh, -B), r1 = L(c, q, 0, y + rh, B);
      for (const s of [-1, 1]) quadN(L(c, q, s * A, y - o * 0.5, -B), L(c, q, s * A, y - o * 0.5, B), r1, r0, col, M, L(c, q, s, 0, 0).sub(c).add(v3(0, 1, 0)));
      for (const s of [-1, 1]) triN(L(c, q, -w / 2, y, s * d / 2), L(c, q, w / 2, y, s * d / 2), L(c, q, 0, y + rh * (w / 2) / A, s * d / 2), wallCol, wallM, L(c, q, 0, 0, s).sub(c)); } };
  // a hipped roof (four slopes to a short ridge along the longer side)
  const hip = (c, q, w, d, y, rh, o, col, M) => { const A = w / 2 + o, B = d / 2 + o, ax = w >= d, k = ax ? Math.max(0, A - B) : Math.max(0, B - A);
    const r0 = ax ? L(c, q, -k, y + rh, 0) : L(c, q, 0, y + rh, -k), r1 = ax ? L(c, q, k, y + rh, 0) : L(c, q, 0, y + rh, k), e = (sx, sz) => L(c, q, sx * A, y - o * 0.5, sz * B), up = v3(0, 1, 0);
    if (ax) { quadN(e(-1, -1), e(1, -1), r1, r0, col, M, L(c, q, 0, 0, -1).sub(c).add(up)); quadN(e(1, 1), e(-1, 1), r0, r1, col, M, L(c, q, 0, 0, 1).sub(c).add(up)); triN(e(-1, 1), e(-1, -1), r0, col, M, L(c, q, -1, 0, 0).sub(c).add(up)); triN(e(1, -1), e(1, 1), r1, col, M, L(c, q, 1, 0, 0).sub(c).add(up)); }
    else { quadN(e(1, -1), e(1, 1), r1, r0, col, M, L(c, q, 1, 0, 0).sub(c).add(up)); quadN(e(-1, 1), e(-1, -1), r0, r1, col, M, L(c, q, -1, 0, 0).sub(c).add(up)); triN(e(-1, -1), e(1, -1), r0, col, M, L(c, q, 0, 0, -1).sub(c).add(up)); triN(e(1, 1), e(-1, 1), r1, col, M, L(c, q, 0, 0, 1).sub(c).add(up)); } };
  const boxW = (c, q, x, y, z, w, hgt, d, col, M) => { g.M = M; const p = L(c, q, x, y, z); g.at(p.x, p.y, p.z, q).box(w, hgt, d, col); };

  // one townhouse: frontage w on its street (local -z faces the street), depth d, floors, roof
  let houses = 0;
  const house = (c0, yaw, w, d, floors, o = {}) => {
    const q = quatOf(yaw), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => L(c0, q, sx * w / 2, 0, sz * d / 2)), gs = corners.map(p => ground(p.x, p.z));
    if (gs.some(v => v == null)) return false;
    const gLo = Math.min(...gs), gHi = Math.max(...gs), FH = 4.4, H = floors * FH + (o.extra || 0), pitch = 0.75 + R() * 0.5, rh = o.rh ?? (o.alongX ? Math.min(d * 0.42 * pitch, 8) : Math.min(w * 0.55 * pitch, 8.5)), c = v3(c0.x, gHi + 0.2, c0.z);
    const top = c.y + H + rh; void 0; if (!okS(v3(c.x, (gLo + top) / 2, c.z), Math.hypot(w, d, top - gLo) / 2 + 1, 6)) return false;
    if (h.toRim(c.x, c.z) < Math.max(w, d) / 2 + 14) return false;
    const col = o.col || PLASTER[Math.floor(R() * PLASTER.length)], vari = o.vari ?? Math.floor(R() * 9), wallM = [0, 0.8, 0 + vari * 0.1, c.y];
    // the plinth down to the ground where it slopes
    if (gHi - gLo > 0.3) walls(c, q, w + 0.6, d + 0.6, gLo - c.y - 1.5, 0.2, [0.55, 0.52, 0.48], [0, 0.8, 1.1, c.y]);
    walls(c, q, w, d, 0, H, col, wallM);
    // a cornice under the eaves, a string course over the ground floor
    boxW(c, q, 0, H + 0.2, 0, w + 0.5, 0.45, d + 0.5, col.map(v => v * 0.92), [0, 0.8, 1.1, c.y]);
    if (floors > 1) boxW(c, q, 0, FH, 0, w + 0.25, 0.3, d + 0.25, col.map(v => v * 0.9), [0, 0.8, 1.1, c.y]);
    const rc = o.roof || (R() < 0.16 ? [0.32, 0.34, 0.37] : ROOF[Math.floor(R() * ROOF.length)]), slate = rc[0] < 0.4, rM = [0, 0.7, slate ? 2.6 : 2.1, c.y];
    if (o.hip) { lid(c, q, w, d, H, col, wallM); hip(c, q, w, d, H, rh, 0.6, rc, rM); }
    else gable(c, q, w, d, H, rh, !!o.alongX, 0.7, rc, rM, col, wallM);
    // chimneys; dormers on roofs with their eaves to the street
    const nch = 1 + Math.floor(R() * 2); for (let k = 0; k < nch; k++) { const x = (R() - 0.5) * w * 0.6, z = (R() - 0.5) * d * 0.4; boxW(c, q, x, H + rh * 0.7, z, 1.1, rh * 0.8 + 2.4, 1.1, [0.6, 0.44, 0.36], [0, 0.8, 1.1, c.y]); boxW(c, q, x, H + rh * 0.7 + rh * 0.4 + 1.3, z, 1.4, 0.3, 1.4, [0.4, 0.38, 0.36], [0, 0.8, 1.1, c.y]); }
    if (o.alongX && w > 8 && R() < 0.7) { const nd = Math.max(1, Math.floor(w / 5.5)); for (let k = 0; k < nd; k++) { const x = (k + 0.5 - nd / 2) * (w / nd), z = -d / 4 + 0.2, dw = 2.2;
      walls(L(c, q, x, H + rh * 0.28, z), q, dw, 2.6, 0, 2.4, col, [0, 0.8, 0.5, c.y + H]); gable(L(c, q, x, H + rh * 0.28, z), q, dw, 2.6, 2.4, 1.3, false, 0.25, rc, rM, col, [0, 0.8, 1.1, c.y]); } }
    // a turret on a corner house
    if (o.turret) { const tc = L(c, q, o.turret * (w / 2 - 1), 0, -d / 2 + 1); tower(tc.x, c.y, tc.z, 3, H + 3, col, wallM); cone(tc.x, c.y + H + 3, tc.z, 3.6, 7, [0.32, 0.34, 0.37], [0, 0.7, 2.6, c.y]); }
    houses++; return { c, q, H, top };
  };
  // cylinders in Geo run along z: a vertical tower needs a rotation
  const UPQ = new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2);
  const tower = (x, y, z, r, hgt, col, M, seg = 14) => { g.M = M; g.at(x, y + hgt / 2, z, UPQ).cyl(r, r, hgt, seg, col, true); };
  const cone = (x, y, z, r, hgt, col, M, seg = 14) => { g.M = M; g.at(x, y, z, UPQ).lathe([[r, 0], [0.05, hgt]], seg, col); };

  // ---- the landmarks first (the houses fill in round them)
  const reserved = [];
  const reserve = (al, of, ha, ho) => reserved.push({ al, of, ha, ho });
  const isReserved = (al, of, pad = 0) => reserved.some(r => Math.abs(al - r.al) < r.ha + pad && Math.abs(of - r.of) < r.ho + pad);
  let landmarks = 0;
  // the customs house on the square's side toward the course, its clock tower
  { const al = SQ.al - 4, of = SQ.of - SQ.ho - 12, c0 = W2(al, of), q = quatOf(yaw0), gy = ground(c0.x, c0.z);
    if (gy != null && okS(v3(c0.x, gy + 24, c0.z), 34, 6)) { const c = v3(c0.x, gy + 0.3, c0.z), M = [0, 0.8, 0.4, c.y];
      walls(c, q, 34, 18, -2, 15, [0.9, 0.87, 0.8], M); lid(c, q, 34, 18, 15, [0.9, 0.87, 0.8], M); hip(c, q, 34, 18, 15, 6, 0.8, [0.32, 0.34, 0.37], [0, 0.7, 2.6, c.y]);
      boxW(c, q, 0, 15.2, 0, 35, 0.6, 19, [0.82, 0.8, 0.74], [0, 0.8, 1.1, c.y]);
      walls(L(c, q, 0, 15, 0), q, 9, 9, 0, 32, [0.9, 0.86, 0.78], [0, 0.8, 0.7, c.y + 15]); boxW(c, q, 0, 47.4, 0, 10, 0.8, 10, [0.8, 0.78, 0.72], [0, 0.8, 1.1, c.y]);
      for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const fc = L(c, q, sx * 4.6, 42, sz * 4.6); g.M = [0, 0.3, 5, 0]; g.at(fc.x, fc.y, fc.z, quatOf(yaw0 + Math.atan2(sx, sz))).cyl(2.4, 2.4, 0.3, 20, [1, 0.92, 0.75], true); }
      const pc = L(c, q, 0, 47.8, 0); g.M = [0.9, 0.45, 3.7, c.y]; g.at(pc.x, pc.y, pc.z, UPQ.clone().premultiply(quatOf(yaw0 + Math.PI / 4))).lathe([[7, 0], [0.05, 11]], 4, [0.45, 0.55, 0.5]);
      reserve(al, of, 19, 11); landmarks++; } }
  // the market hall in the square: stone piers, a glass roof
  { const c0 = W2(SQ.al + 10, SQ.of + 4), q = quatOf(yaw0), gy = ground(c0.x, c0.z);
    if (gy != null && okS(v3(c0.x, gy + 7, c0.z), 20, 6)) { const c = v3(c0.x, gy + 0.2, c0.z);
      for (let k = -3; k <= 3; k++) for (const s of [-1, 1]) boxW(c, q, k * 4, 4, s * 7, 1.2, 8, 1.2, [0.8, 0.76, 0.7], [0, 0.8, 1.1, c.y]);
      for (const s of [-1, 1]) boxW(c, q, 0, 8.3, s * 7, 26, 0.6, 1.4, [0.78, 0.74, 0.68], [0, 0.8, 1.1, c.y]);
      gable(c, q, 26, 15, 8.6, 4.5, true, 0.5, [0.7, 0.75, 0.78], [0, 0.05, 4.1, c.y], [0.8, 0.76, 0.7], [0, 0.8, 1.1, c.y]);
      reserve(SQ.al + 10, SQ.of + 4, 14, 9); landmarks++; } }
  // the fountain and lime trees in the square
  { const c0 = W2(SQ.al - 16, SQ.of + 6), gy = ground(c0.x, c0.z); if (gy != null) { tower(c0.x, gy, c0.z, 4.2, 0.8, [0.7, 0.68, 0.64], [0, 0.8, 1.1, gy], 20); tower(c0.x, gy + 0.8, c0.z, 3.6, 0.1, [0.3, 0.45, 0.5], [0, 0.05, 4.1, gy], 20);
      tower(c0.x, gy, c0.z, 0.6, 3.2, [0.7, 0.68, 0.64], [0, 0.8, 1.1, gy], 10); tower(c0.x, gy + 3.2, c0.z, 1.6, 0.4, [0.7, 0.68, 0.64], [0, 0.8, 1.1, gy], 14); }
    for (const [a, o] of [[-30, -20], [-30, 20], [30, -22], [30, 22], [-4, -22], [-4, 22]]) { const p = W2(SQ.al + a, SQ.of + o), gy = ground(p.x, p.z); if (gy == null) continue;
      tower(p.x, gy, p.z, 0.35, 3.5, [0.3, 0.24, 0.18], [0, 0.9, 1.1, gy], 8); g.M = [0, 0.9, 1.1, gy]; g.at(p.x, gy + 6.2, p.z).sphere(3.2, 10, 8, [0.22, 0.36, 0.14]); } }
  // the church on the upper street: nave, tower and spire
  { const al = -150, of = UPPER + 26, c0 = W2(al, of), q = quatOf(yaw0), gy = ground(c0.x, c0.z);
    if (gy != null && h.toRim(c0.x, c0.z) > 40 && okS(v3(c0.x, gy + 30, c0.z), 50, 6)) { const c = v3(c0.x, gy + 0.3, c0.z), st = [0.76, 0.72, 0.64], M = [0, 0.8, 1.1, c.y];
      walls(c, q, 40, 16, -2, 16, st, M); gable(c, q, 40, 16, 16, 9, true, 0.6, [0.32, 0.34, 0.37], [0, 0.7, 2.6, c.y], st, M);
      for (let k = -2; k <= 2; k++) for (const s of [-1, 1]) { boxW(c, q, k * 7.5, 7, s * 8.6, 1.6, 14, 1.6, st.map(v => v * 0.95), M); const wc = L(c, q, k * 7.5 + 3.75, 8, s * 8.05); g.M = [0, 0.05, 4.1, c.y]; g.at(wc.x, wc.y, wc.z, q).box(2.2, 7, 0.2, [0.5, 0.42, 0.6]); }
      const tc = L(c, q, -24, 0, 0); boxW(c, q, -24, 18, 0, 10, 40, 10, st, M); boxW(c, q, -24, 38.4, 0, 11, 0.8, 11, st.map(v => v * 0.9), M);
      cone(tc.x, c.y + 38.8, tc.z, 6.2, 26, [0.42, 0.56, 0.5], [0.9, 0.45, 3.7, c.y], 8);
      reserve(al - 6, of, 32, 14); landmarks++; } }
  // warehouses toward the jetties, by the island's western edge
  for (const al of [-120, -40, 40, 120]) { const of = 186, c0 = W2(al, of), q = quatOf(yaw0); if (isReserved(al, of, 10)) continue;
    const r = house(c0, yaw0, 26, 18, 2, { col: [0.62, 0.5, 0.4], vari: 8, alongX: true, rh: 6, roof: [0.45, 0.25, 0.18], extra: 2 }); if (r) { reserve(al, of, 14, 10); landmarks++; } void q; }

  // ---- the blocks between the streets, filled round their edges with townhouses
  const bands = [{ lo: PROM[1] + 2, hi: MAIN - 6, both: true, fl: [3, 5] }, { lo: MAIN + 6, hi: UPPER - 5, both: true, fl: [3, 5] }, { lo: UPPER + 5, hi: 176, both: false, fl: [2, 4] }];
  const edges = [-250, ...cross.map(c => c.a), 250].sort((a, b) => a - b);
  for (const b of bands) for (let k = 0; k < edges.length - 1; k++) {
    // the frontage rows of this block: one along each long side (facing the streets), each house its depth into the block
    const rows = b.both ? [{ of: b.lo, face: -1 }, { of: b.hi, face: 1 }] : [{ of: b.lo, face: -1 }];
    const depthMax = b.both ? (b.hi - b.lo) / 2 - 1 : (b.hi - b.lo) - 2;
    for (const row of rows) {
      const ofMid = row.of, ca = cross.find(c => c.a === edges[k]), cb = cross.find(c => c.a === edges[k + 1]);
      let a = (ca ? crossAt(ca, ofMid) + ca.wid / 2 : edges[k]) + 1.2; const end = (cb ? crossAt(cb, ofMid) - cb.wid / 2 : edges[k + 1]) - 1.2;
      let first = true;
      while (a < end - 6) {
        let w = 7 + R() * 6; if (end - a - w < 6) w = end - a; if (w < 6) break;
        const d = Math.min(depthMax, 10 + R() * 6), set = R() < 0.25 ? R() * 1.6 : 0, al = a + w / 2, of = ofMid - row.face * (d / 2 + set); a += w + (R() < 0.12 ? 3 + R() * 2 : 0); // a few set back from the street, now and then an alley
        if (!inTown(al, of) || isReserved(al, of, 2) || onStreet(al, of, -3) || (Math.abs(al - SQ.al) < SQ.ha + 2 && Math.abs(of - SQ.of) < SQ.ho + 2)) { first = false; continue; }
        const near = Math.abs(of - MAIN) < 14 || (Math.abs(al - SQ.al) < SQ.ha + 20 && Math.abs(of - SQ.of) < SQ.ho + 20), fl = b.fl[0] + Math.floor(Math.pow(R(), 1.4) * (b.fl[1] - b.fl[0] + 1)) + (near && R() < 0.6 ? 1 : 0) - (R() < 0.2 ? 1 : 0);
        const yaw = yaw0 + (row.face < 0 ? 0 : Math.PI), corner = first || a >= end - 6, tall = corner && near && R() < 0.35; // its street on its local -z side
        house(W2(al, of), yaw, w, d, Math.max(2, Math.min(5, fl + (tall ? 1 : 0))), { alongX: R() < 0.55, hip: corner && !tall && R() < 0.5, turret: tall ? (first ? -1 : 1) * (row.face < 0 ? 1 : -1) : 0 });
        first = false;
      }
    }
  }

  // ---- the streets, paved over the island's ground, with their lamps; the promenade's wall along the course
  const pave = (al0, al1, of0, of1, col, step = 4) => { const na = Math.max(1, Math.ceil((al1 - al0) / step)), no = Math.max(1, Math.ceil((of1 - of0) / step)), ids = [];
    g.M = [0, 0.85, 1.2, 0];
    for (let i = 0; i <= na; i++) { const row = []; for (let j = 0; j <= no; j++) { const al = al0 + (al1 - al0) * i / na, of = of0 + (of1 - of0) * j / no, p = W2(al, of), gy = ground(p.x, p.z); row.push(gy == null ? null : g.raw(v3(p.x, gy + 0.45, p.z), v3(0, 1, 0), col)); } ids.push(row); }
    for (let i = 0; i < na; i++) for (let j = 0; j < no; j++) { const a = ids[i][j], b = ids[i + 1][j], c = ids[i + 1][j + 1], d = ids[i][j + 1]; if (a != null && b != null && c != null && d != null) g.quad(a, d, c, b); } };
  const STREET = [0.5, 0.48, 0.45], SQUARE = [0.62, 0.58, 0.52];
  pave(-250, 250, PROM[0], PROM[1], [0.6, 0.57, 0.52]); pave(-250, 250, MAIN - 6, MAIN + 6, STREET); pave(-250, 250, UPPER - 5, UPPER + 5, STREET);
  pave(SQ.al - SQ.ha, SQ.al + SQ.ha, SQ.of - SQ.ho, SQ.of + SQ.ho, SQUARE, 5);
  for (const c of cross) { const n = 12; for (let k = 0; k < n; k++) { const o0 = PROM[1] + (UPPER + 5 - PROM[1]) * k / n, o1 = PROM[1] + (UPPER + 5 - PROM[1]) * (k + 1) / n, a = crossAt(c, (o0 + o1) / 2); pave(a - c.wid / 2, a + c.wid / 2, o0, o1, STREET, 5); } }
  // street lamps every 24 m along the main streets and the promenade
  for (const of of [PROM[1] - 1.5, MAIN - 5, MAIN + 5, UPPER - 4]) for (let al = -240; al <= 240; al += 24) { const p = W2(al + (of > MAIN ? 12 : 0), of), gy = ground(p.x, p.z); if (gy == null || !okS(v3(p.x, gy + 3, p.z), 3, 3)) continue;
    tower(p.x, gy, p.z, 0.12, 4.2, [0.12, 0.12, 0.13], [0.8, 0.5, 3.1, gy], 6); g.M = [0, 0.3, 5, 0]; g.at(p.x, gy + 4.4, p.z).sphere(0.35, 8, 6, [1, 0.86, 0.6]); lamps.push(v3(p.x, gy + 4.4, p.z)); }
  // the promenade's low wall on its course side
  { g.M = [0, 0.8, 1.1, 0]; for (let al = -250; al < 250; al += 10) { const p = W2(al + 5, PROM[0] - 0.4), gy = ground(p.x, p.z); if (gy == null || !okS(v3(p.x, gy + 0.6, p.z), 6, 3)) continue; g.at(p.x, gy + 0.5, p.z, quatOf(yaw0)).box(0.6, 1.2, 10, [0.66, 0.62, 0.56]); } }

  if (g.i.length) items.push({ mesh: gfx.mesh(g.build()), prog: 'e16stone', visible: true, cast: true, tag: 'station' });
  return { houses, landmarks, lamps };
}
