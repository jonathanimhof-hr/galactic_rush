// GALACTIC RUSH V19 — the structures of Ascension (ascension.js builds the planet, its clouds and the sky):
//   Anchor Station, the elevator's floating platform on the sea: its deck, the anchor and the climber terminal at the
//     tether's foot, halls, a control tower, cranes, containers, tanks, pads, ships moored at its edge, wind turbines
//     out at sea;
//   the tether: a lattice tower from the anchor up to the cloud deck, four cables above it up to the station and on
//     past it to the counterweight far above, the climbers' rails, warning lights; climbers riding up and down;
//   the waystations on the tether (Cloudbase, Stratos, Karman Gate): rings of modules round it, panels, lights;
//   Apex Station: its hub on the tether, the habitat ring above the course, its spokes, solar wings and radiators,
//     the docking tunnel the course flies through, a shuttle docked at the hub;
//   the course's obstacles, each drawn exactly where it collides (src/sim/tracks-v19.js).
import { Vec3, Quat } from '../../math.js';
import { Geo } from '../geo.js';
import { P, v3 } from './common.js';
import { fbm2 } from './v9kit.js';
import { icosphere } from './v10kit.js';
import { rockTube } from './edenkit.js';

const UPQ = new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2); // local Z (cylinders, lathes) to world up
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const SINK = 40; // V21: how far under the sea the drawn world's pivot lies (see W.surface below)
export function buildLiftParts(gfx, t, W, items) {
  const { okS, T, R, DECK, SEA, at } = W, N = t.N;
  const steel = new Geo(), hull = new Geo(), lamps = new Geo(), panels = new Geo(), obs = new Geo();
  // V21: what stands on the sea (the platform, its districts, its ships, the lattice tower below the clouds) in geometry of
  // its own, drawn at the planet's scale for the height the camera stands for (ascension.js); the cables from the tower to
  // the station in their own, stretched down to the tower's top as it shrinks
  const sSteel = new Geo(), sHull = new Geo(), sLamps = new Geo(), cables = new Geo();
  const tube = (g, a, b, r, col, sides = 8) => rockTube(g, [a, b], [r, r], [0, 0], sides, 1, col);
  const vcyl = (g, x, y0, z, h, r0, r1, col, seg = 16) => { g.at(x, y0 + h / 2, z, UPQ).cyl(r0, r1, h, seg, col); };
  const torus = (g, c, Rm, rm, col, seg = 96, sides = 14) => { const prof = []; for (let k = 0; k <= sides; k++) { const a = k / sides * Math.PI * 2; prof.push([Rm + rm * Math.cos(a), rm * Math.sin(a)]); } g.at(c.x, c.y, c.z, UPQ).lathe(prof, seg, col); };
  const around = (r, a, y) => v3(T.x + Math.cos(a) * r, y, T.z + Math.sin(a) * r);
  const clearOf = (c, r, m = 6) => okS(c, r, m);

  // ---------------------------------------------------------------- Anchor Station: the deck, its roads, the anchor and
  // the climber terminal (the spaceport's own material: c19struct, liftkit.js)
  const PR = 760, PN = 64, st = new Geo(), lit = new Geo();
  const ST = (g, kind, metal = 0, rough = 0.6) => { g.M = [metal, rough, kind, DECK]; return g; };
  { const ring = [], c0 = ST(st, 0, 0, 0.85).raw(v3(T.x, DECK, T.z), v3(0, 1, 0), [0.38, 0.38, 0.37, 0]);
    for (let j = 0; j < PN; j++) ring.push(st.raw(around(PR, j / PN * Math.PI * 2, DECK), v3(0, 1, 0), [0.38, 0.38, 0.37, 0]));
    for (let j = 0; j < PN; j++) st.tri(c0, ring[(j + 1) % PN], ring[j]);
    // the platform's side down to the sea: painted steel, its waterline stained, fenders and bollards along the top
    ST(st, 3, 0.5, 0.55); for (let j = 0; j < PN; j++) { const a0 = j / PN * Math.PI * 2, a1 = (j + 1) / PN * Math.PI * 2, n = v3(Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2));
      const top = [st.raw(around(PR, a0, DECK + 1.2), n, [0.62, 0.62, 0.6, 0]), st.raw(around(PR, a1, DECK + 1.2), n, [0.62, 0.62, 0.6, 0])], mid = [st.raw(around(PR, a0, SEA + 1.5), n, [0.5, 0.2, 0.14, 0]), st.raw(around(PR, a1, SEA + 1.5), n, [0.5, 0.2, 0.14, 0])], bot = [st.raw(around(PR, a0, SEA - 8), n, [0.16, 0.12, 0.1, 0]), st.raw(around(PR, a1, SEA - 8), n, [0.16, 0.12, 0.1, 0])];
      st.quad(top[0], mid[0], mid[1], top[1]); st.quad(mid[0], bot[0], bot[1], mid[1]);
      sHull.M = [0, 0.9, 1, 0]; const f = around(PR + 1.4, a0 + 0.04, SEA + 3); sHull.at(f.x, f.y, f.z, UPQ).cyl(1.5, 1.5, 5.5, 10, [0.1, 0.1, 0.1, 0]);
      const bl = around(PR - 1.5, a0 + 0.02, DECK + 0.6); ST(st, 3, 0.5, 0.5).at(bl.x, bl.y, bl.z, UPQ).cyl(0.35, 0.3, 1.2, 8, [0.85, 0.75, 0.1, 0]); }
    // the parapet round the edge
    ST(st, 3, 0.6, 0.5); for (let j = 0; j < PN; j++) { const a0 = j / PN * Math.PI * 2, a1 = (j + 1) / PN * Math.PI * 2; tube(st, around(PR - 1, a0, DECK + 1.1), around(PR - 1, a1, DECK + 1.1), 0.08, [0.75, 0.76, 0.78, 0], 5); }
    // roads: two rings and four spokes, dark asphalt with dashed centre lines; the course's own lane markings
    const road = (r, w) => { ST(st, 0.6, 0, 0.9); const n = 96, ids = []; for (let j = 0; j <= n; j++) { const a = j / n * Math.PI * 2; ids.push([st.raw(around(r - w / 2, a, DECK + 0.22), v3(0, 1, 0), [0.11, 0.115, 0.12, 0]), st.raw(around(r + w / 2, a, DECK + 0.22), v3(0, 1, 0), [0.11, 0.115, 0.12, 0])]); }
      for (let j = 0; j < n; j++) st.quad(ids[j][0], ids[j + 1][0], ids[j + 1][1], ids[j][1]);
      ST(st, 3, 0, 0.6); for (let j = 0; j < Math.floor(2 * Math.PI * r / 12); j++) { const a = j * 12 / r, c = around(r, a, DECK + 0.34); st.at(c.x, c.y, c.z, new Quat().setAxisAngle(0, 1, 0, -a)).box(0.25, 0.05, 5, [0.9, 0.9, 0.86, 0]); } };
    road(222, 14); road(552, 16);
    const lawn = (r0, r1, a0, a1, col) => { ST(st, 0.6, 0, 0.95); const n = Math.max(8, Math.ceil((a1 - a0) * r1 / 12)), ids = []; for (let j = 0; j <= n; j++) { const a = a0 + (a1 - a0) * j / n; ids.push([st.raw(around(r0, a, DECK + 0.18), v3(0, 1, 0), col), st.raw(around(r1, a, DECK + 0.18), v3(0, 1, 0), col)]); } for (let j = 0; j < n; j++) st.quad(ids[j][0], ids[j + 1][0], ids[j + 1][1], ids[j][1]); };
    for (let k = 0; k < 8; k++) lawn(184, 206, k / 8 * Math.PI * 2 + 0.05, (k + 1) / 8 * Math.PI * 2 - 0.05, [0.16, 0.27, 0.1, 0]);
    for (let k = 0; k < 24; k++) lawn(565, 580, k / 24 * Math.PI * 2 + 0.03, (k + 1) / 24 * Math.PI * 2 - 0.03, [0.15, 0.25, 0.09, 0]);
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.38, c = around(387, a, DECK + 0.2), q = new Quat().setAxisAngle(0, 1, 0, -a); ST(st, 0.6, 0, 0.9).at(c.x, c.y, c.z, q).box(316, 0.02, 12, [0.11, 0.115, 0.12, 0]); }
    ST(st, 3, 0, 0.6); for (let i = 0; i < N; i += 2) { const fl = t.pos[i].y - t.h[i]; if (fl > DECK + 2.5) continue; for (const s of [-1, 1]) { const p = P(t, i, s * (t.w[i] + 1.2), 0); p.y = DECK + 0.36; const T2 = t.tan[i]; st.at(p.x, p.y, p.z, new Quat().setAxisAngle(0, 1, 0, Math.atan2(T2.x, T2.z))).box(0.6, 0.05, 8.5, [0.95, 0.72, 0.1, 0]); } } }

  // the anchor at the tether's foot: a plinth of concrete with the tensioning gear on it, the climber terminal round it
  { ST(st, 3, 0, 0.85); vcyl(st, T.x, DECK, T.z, 26, 96, 80, [0.66, 0.65, 0.62, 0], 32); st.at(T.x, DECK + 27, T.z, UPQ).cyl(80, 70, 2, 32, [0.5, 0.5, 0.52, 0]);
    ST(st, 3, 0.8, 0.4); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.2, c = around(52, a, DECK + 28); st.at(c.x, c.y + 5, c.z, UPQ).cyl(5, 5, 10, 16, [0.32, 0.34, 0.37, 0]); st.at(c.x, c.y + 10.5, c.z, UPQ).cyl(5.6, 5.6, 1, 16, [0.85, 0.6, 0.1, 0]); }
    // the terminal: a ring of sixteen glazed halls at 125 to 175 m, three floors, with a lit band under its roof
    const NT = 16; for (let k = 0; k < NT; k++) { const a = (k + 0.5) / NT * Math.PI * 2, c = around(150, a, DECK), q = new Quat().setAxisAngle(0, 1, 0, -a), w = 2 * 175 * Math.sin(Math.PI / NT) + 0.5;
      if (!clearOf(v3(c.x, DECK + 10, c.z), 34)) continue;
      ST(st, 1, 0.5, 0.4).at(c.x, DECK + 7, c.z, q).box(50, 14, w, [0.78, 0.8, 0.82, 0]); ST(st, 1, 0, 0.9).at(c.x, DECK + 14.4, c.z, q).box(52, 0.8, w + 0.4, [0.5, 0.5, 0.5, 0]);
      ST(lit, 4).at(c.x, DECK + 13.2, c.z, q).box(50.4, 0.5, w + 0.1, [1, 0.9, 0.72, 1.2]);
      if (k % 2 === 0) { const r = around(150, a, DECK + 15.6); ST(st, 3, 0.6, 0.5).at(r.x, r.y, r.z, q).box(8, 2.4, 6, [0.72, 0.73, 0.75, 0]); } } }

  // ---------------------------------------------------------------- the tether
  const TOP = 2230, HUB1 = 2410, CW = 9000;
  { // the lattice tower: four legs, X braces every 35 m, rings
    const legR = y => 58 - 40 * clamp((y - DECK - 32) / (700 - DECK - 32), 0, 1), y0 = DECK + 32, y1 = 700, levels = Math.ceil((y1 - y0) / 35), leg = (k, y) => around(legR(y), Math.PI / 4 + k * Math.PI / 2, y);
    sSteel.M = [0.85, 0.42, 1, 0]; const col = [0.62, 0.62, 0.64, 0];
    for (let k = 0; k < 4; k++) { const pts = [], rad = []; for (let l = 0; l <= levels; l++) { const y = y0 + (y1 - y0) * l / levels; pts.push(leg(k, y)); rad.push(3.4 - 1.6 * l / levels); } rockTube(sSteel, pts, rad, pts.map(() => 0), 10, k, col); }
    for (let l = 0; l < levels; l++) { const ya = y0 + (y1 - y0) * l / levels, yb = y0 + (y1 - y0) * (l + 1) / levels, r = 1.2 - 0.5 * l / levels;
      for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; tube(sSteel, leg(k, ya), leg(k2, yb), r, col, 6); tube(sSteel, leg(k2, ya), leg(k, yb), r, col, 6); tube(sSteel, leg(k, yb), leg(k2, yb), r * 0.9, col, 6); } }
    // the cables above, to the station's hub and on past it to the counterweight; the climbers' rails
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; cables.M = [0.85, 0.42, 1, 0]; tube(cables, around(10, a, 690), around(10, a, TOP), 2.2, [0.3, 0.3, 0.32, 0], 10); tube(steel, around(10, a, HUB1), around(10, a, CW), 2.2, [0.3, 0.3, 0.32, 0], 8); }
    for (const s of [-1, 1]) { const a = s > 0 ? 0 : Math.PI; cables.M = [0.9, 0.3, 1, 0]; const p0 = around(5.5, a, 690), p1 = around(5.5, a, TOP); rockTube(cables, [p0, p1], [0.9, 0.9], [0, 0], 4, 3, [0.7, 0.7, 0.72, 0]); }
    // warning lights: red on the tower, white above, every 100 m
    sLamps.M = [0, 0.4, 1, 0]; lamps.M = [0, 0.4, 1, 0]; for (let y = DECK + 60; y < CW; y += y < 2400 ? 100 : 400) { const c = y < 700 ? [1, 0.12, 0.08, 6] : [1, 0.95, 0.9, 5]; for (let k = 0; k < 2; k++) { const p = around(y < 700 ? legR(y) + 2 : 12, k * Math.PI + 0.3, y); (y < 700 ? sLamps : lamps).at(p.x, p.y, p.z).sphere(1.2, 6, 4, c); } }
    // the counterweight: a captured rock with machinery, far above the station
    { const c = v3(T.x, CW + 160, T.z), s = icosphere(3); hull.M = [0.1, 0.9, 1, 0]; const ids = []; for (const vv of s.v) { const d = v3(vv[0], vv[1], vv[2]).normalize(), f = 1 + (fbm2(d.x * 2 + 3, d.y * 2 + d.z * 2, 7, 3) - 0.5) * 0.5; ids.push(hull.raw(d.clone().scale(170 * f).add(c), d, [0.36, 0.33, 0.3, 0])); } for (const [a, b, cc] of s.f) hull.tri(ids[a], ids[b], ids[cc]);
      steel.M = [0.8, 0.4, 1, 0]; vcyl(steel, T.x, CW - 40, T.z, 60, 30, 20, [0.6, 0.6, 0.62, 0], 12); } }

  // ---------------------------------------------------------------- the waystations on the tether
  const STATIONS = [{ y: 1000, name: 'Cloudbase' }, { y: 1450, name: 'Stratos' }, { y: 1725, name: 'Karman Gate' }];
  for (const S of STATIONS) { const y = S.y, Rr = 118;
    hull.M = [0.3, 0.55, 1, 0]; vcyl(hull, T.x, y - 20, T.z, 40, 24, 24, [0.82, 0.83, 0.85, 0], 24); hull.at(T.x, y + 22, T.z, UPQ).cyl(24, 12, 8, 24, [0.75, 0.76, 0.78, 0]); hull.at(T.x, y - 22, T.z, UPQ).cyl(12, 24, 8, 24, [0.75, 0.76, 0.78, 0]);
    torus(hull, v3(T.x, y, T.z), Rr, 7, [0.84, 0.85, 0.87, 0]);
    steel.M = [0.8, 0.45, 1, 0]; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; tube(steel, around(24, a, y), around(Rr - 6, a, y), 1.6, [0.55, 0.56, 0.58, 0], 8); }
    // modules on the ring, panels above and below it, lights round it
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * Math.PI * 2, c = around(Rr, a, y), q = new Quat().setAxisAngle(0, 1, 0, -a); hull.M = [0.2, 0.5, 1, 0]; hull.at(c.x, c.y, c.z, q).cyl(9, 9, 22, 14, [0.9, 0.9, 0.88, 0]);
      lamps.M = [0, 0.3, 1, 0]; lamps.at(c.x, c.y + 9.2, c.z).sphere(0.8, 6, 4, k % 2 ? [0.4, 1, 0.5, 4] : [1, 0.3, 0.2, 4]); }
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.4, c = around(70, a, y + s * 34), q = new Quat().setAxisAngle(0, 1, 0, -a);
      steel.M = [0.8, 0.45, 1, 0]; tube(steel, around(24, a, y + s * 18), c, 0.9, [0.6, 0.6, 0.62, 0], 6); panels.M = [0.5, 0.25, 1, 0]; panels.at(c.x, c.y, c.z, q).box(4, 0.4, 70, [0.06, 0.1, 0.22, 0]); }
    W[S.name] = y; }

  // ---------------------------------------------------------------- Apex Station
  const RING = { y: 2330, R: 380, r: 28 };
  { hull.M = [0.25, 0.5, 1, 0]; vcyl(hull, T.x, TOP, T.z, HUB1 - TOP, 62, 62, [0.86, 0.87, 0.88, 0], 32);
    hull.at(T.x, TOP - 12, T.z, UPQ).cyl(30, 62, 24, 32, [0.8, 0.81, 0.83, 0]); hull.at(T.x, HUB1 + 14, T.z, UPQ).cyl(62, 26, 28, 32, [0.8, 0.81, 0.83, 0]);
    // docking ports round the hub, windows in bands
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, c = around(66, a, 2300), q = new Quat().setAxisAngle(0, 1, 0, Math.PI / 2 - a); hull.at(c.x, c.y, c.z, q).cyl(9, 9, 14, 16, [0.7, 0.72, 0.74, 0]); }
    lamps.M = [0, 0.2, 1, 0]; for (let b = 0; b < 4; b++) { const yy = TOP + 30 + b * 40; lamps.at(T.x, yy, T.z, UPQ).cyl(62.4, 62.4, 1.6, 48, [1, 0.88, 0.62, 2.5]); }
    // the habitat ring, its window band and its spokes
    hull.M = [0.2, 0.45, 1, 0]; torus(hull, v3(T.x, RING.y, T.z), RING.R, RING.r, [0.88, 0.88, 0.89, 0], 160, 20);
    lamps.M = [0, 0.2, 1, 0]; torus(lamps, v3(T.x, RING.y + RING.r * 0.55, T.z), RING.R + RING.r * 0.83, 1.4, [1, 0.86, 0.6, 3], 160, 6); torus(lamps, v3(T.x, RING.y - RING.r * 0.55, T.z), RING.R + RING.r * 0.83, 1.4, [1, 0.86, 0.6, 3], 160, 6);
    steel.M = [0.8, 0.4, 1, 0]; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + 0.26; tube(steel, around(62, a, RING.y), around(RING.R - RING.r, a, RING.y), 6, [0.76, 0.77, 0.79, 0], 12); }
    // solar wings far out along the station's axis, radiators
    for (const s of [-1, 1]) { const a = s > 0 ? 0.26 : Math.PI + 0.26, y = HUB1 + 60; tube(steel, around(40, a, y), around(1250, a, y), 4, [0.7, 0.7, 0.72, 0], 10);
      for (let k = 0; k < 10; k++) { const r0 = 180 + k * 108, c = around(r0, a, y), q = new Quat().setAxisAngle(0, 1, 0, -a); panels.M = [0.55, 0.22, 1, 0]; panels.at(c.x, c.y + 0.5, c.z, q).box(96, 0.6, 240, [0.05, 0.09, 0.22, 0]); } }
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 1.05, c = around(64, a, HUB1 + 20); panels.M = [0.1, 0.6, 1, 0]; panels.at(c.x, c.y, c.z, new Quat().setAxisAngle(0, 1, 0, -a)).box(70, 120, 1.2, [0.92, 0.92, 0.9, 0]); }
    // a shuttle docked at the hub's top
    { const c = v3(T.x + 20, HUB1 + 70, T.z - 10), q = new Quat().setAxisAngle(0, 0, 1, 0.1); hull.M = [0.3, 0.4, 1, 0]; hull.at(c.x, c.y, c.z, UPQ).lathe([[0.1, -24], [4, -20], [5.5, -8], [5.5, 14], [3, 22], [0.1, 24]], 16, [0.9, 0.9, 0.92, 0]); void q; } }
  // the docking tunnel: a tube round the course where it leaves the apex for the outer spiral (with its truss to the hub)
  const gw = at('gateway'), tunA = gw[Math.floor(gw.length * 0.22)], tunB = gw[Math.floor(gw.length * 0.62)];
  W.enclosed = i => i >= tunA && i <= tunB; W.tunnel = [tunA, tunB];
  { const RT = 36, rings = [], sides = 28; hull.M = [0.3, 0.55, 1, 0];
    for (let i = tunA - 6; i <= tunB + 6; i += 2) { const c = t.pos[i], B = t.bin[i], Nn = t.nrm[i], row = [];
      for (let k = 0; k <= sides; k++) { const a = k / sides * Math.PI * 2, d = B.clone().scale(Math.cos(a)).addScaled(Nn, Math.sin(a)); row.push(hull.raw(c.clone().addScaled(d, RT), d.clone(), [0.78, 0.79, 0.81, 0])); }
      rings.push(row); }
    for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < sides; j++) hull.quad(rings[k][j], rings[k][j + 1], rings[k + 1][j + 1], rings[k + 1][j]);
    // ribs and lights inside, the truss up to the ring
    for (let i = tunA - 4; i <= tunB + 4; i += 6) { const c = t.pos[i], B = t.bin[i], Nn = t.nrm[i], pts = []; for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI * 2; pts.push(c.clone().addScaled(B, Math.cos(a) * (RT - 1.2)).addScaled(Nn, Math.sin(a) * (RT - 1.2))); }
      rockTube(steel, pts, pts.map(() => 0.9), pts.map(() => 0), 6, i, [0.5, 0.52, 0.55, 0]);
      const lp = c.clone().addScaled(Nn, RT - 2.6); lamps.at(lp.x, lp.y, lp.z).sphere(1.1, 6, 4, [1, 0.92, 0.75, 7]); }
    // light strips along the tunnel's walls, at four places round it
    for (const a of [0.25, 0.75, 1.25, 1.75].map(f => f * Math.PI)) { const pts = []; for (let i = tunA - 6; i <= tunB + 6; i += 2) pts.push(t.pos[i].clone().addScaled(t.bin[i], Math.cos(a) * (RT - 0.9)).addScaled(t.nrm[i], Math.sin(a) * (RT - 0.9)));
      lamps.M = [0, 0.3, 1, 0]; rockTube(lamps, pts, pts.map(() => 0.35), pts.map(() => 0), 6, 7, [0.75, 0.9, 1, 4]); }
    const mid = t.pos[Math.floor((tunA + tunB) / 2)]; tube(steel, v3(mid.x, mid.y + RT, mid.z), v3(mid.x + (T.x - mid.x) * 0.2, RING.y - 10, mid.z + (T.z - mid.z) * 0.2), 4, [0.7, 0.7, 0.72, 0], 10); }

  // ---------------------------------------------------------------- Anchor Station's districts, each laid out on its own
  // grid (u along the ring, v outward): offices, hangars and the tank farm east of the anchor, where the course never
  // runs low; the container yard and its gantries west of it, outside the course's turn; pads, the control tower,
  // lamp posts along the roads; ships at the edge; wind turbines at sea
  const zone = (deg, rc) => { const ac = deg * Math.PI / 180, er = v3(Math.cos(ac), 0, Math.sin(ac)), et = v3(-Math.sin(ac), 0, Math.cos(ac)), q = new Quat().setAxisAngle(0, 1, 0, -ac);
    return { q, at: (u, v, y = DECK) => v3(T.x + er.x * (rc + v) + et.x * u, y, T.z + er.z * (rc + v) + et.z * u) }; };
  const inDeck = (c, m) => Math.hypot(c.x - T.x, c.z - T.z) < PR - m;
  W.count = { offices: 0, hangars: 0, tanks: 0, containers: 0, pads: 0, lamps: 0 };
  { const Z = zone(-38, 470);
    // offices: glass and metal blocks, three to ten floors, plant on their roofs
    for (let k = 0; k < 7; k++) { const u = -285 + k * 95, v = 30 + (k % 2) * 30, w = 44 + 10 * R(), d = 30 + 8 * R(), h = 4.2 * (3 + Math.floor(R() * 8)) + 1, c = Z.at(u, v);
      if (!inDeck(c, 40) || !clearOf(v3(c.x, DECK + h / 2, c.z), Math.hypot(w, d, h) / 2 + 4)) continue;
      const col = [[0.82, 0.83, 0.85], [0.36, 0.38, 0.41], [0.9, 0.88, 0.84]][k % 3];
      ST(st, 1, 0.5, 0.4).at(c.x, DECK + h / 2, c.z, Z.q).box(d, h, w, [...col, 0]); ST(st, 1, 0, 0.9).at(c.x, DECK + h + 0.4, c.z, Z.q).box(d + 0.6, 0.8, w + 0.6, [0.5, 0.5, 0.5, 0]);
      for (let m = 0; m < 3; m++) { const pc = Z.at(u + (m - 1) * w * 0.25, v + (R() - 0.5) * d * 0.4, DECK + h + 2); ST(st, 3, 0.6, 0.5).at(pc.x, pc.y, pc.z, Z.q).box(5 + 3 * R(), 2.6, 4 + 3 * R(), [0.76, 0.77, 0.79, 0]); }
      if (R() < 0.5) { const ac = Z.at(u + w * 0.3, v, DECK + h + 1); tube(sSteel, ac, v3(ac.x, ac.y + 12, ac.z), 0.18, [0.8, 0.8, 0.8, 0], 5); }
      W.count.offices++; }
    // the aprons in front of the hangars, the tank farm's bund
    { const c = Z.at(-40, 118, DECK + 0.2); ST(st, 0.6, 0, 0.9).at(c.x, c.y, c.z, Z.q).box(64, 0.02, 470, [0.15, 0.155, 0.16, 0]); ST(st, 3, 0, 0.6); for (let k = 0; k < 3; k++) { const lc = Z.at(-200 + k * 160, 118, DECK + 0.32); st.at(lc.x, lc.y, lc.z, Z.q).box(60, 0.03, 0.4, [0.95, 0.72, 0.1, 0]); } }
    { const c = Z.at(135, -133, DECK + 0.2); ST(st, 0.6, 0, 0.9).at(c.x, c.y, c.z, Z.q).box(76, 0.02, 196, [0.38, 0.38, 0.36, 0]); ST(st, 3, 0, 0.8); for (const [du, dv, w2, d2] of [[0, -38, 196, 1], [0, 38, 196, 1], [-98, 0, 1, 76], [98, 0, 1, 76]]) { const bc = Z.at(135 + du, -133 + dv, DECK + 0.6); st.at(bc.x, bc.y, bc.z, Z.q).box(d2, 1.2, w2, [0.6, 0.6, 0.58, 0]); } }
    // hangars: corrugated halls with vaulted roofs and big doors facing the anchor
    for (let k = 0; k < 3; k++) { const u = -200 + k * 160, v = 190, w = 110, d = 76, wh = 20, rise = 11, c = Z.at(u, v);
      if (!inDeck(c, 30) || !clearOf(v3(c.x, DECK + 16, c.z), 75)) continue;
      ST(st, 2, 0.7, 0.45).at(c.x, DECK + wh / 2, c.z, Z.q).box(d, wh, w, [0.74, 0.75, 0.77, 0]);
      ST(st, 2, 0.7, 0.4).at(c.x, DECK + wh, c.z, Z.q, 1, 1, 1).lathe([[0.001, -w / 2], [1, -w / 2], [1, w / 2], [0.001, w / 2]], 32, [0.8, 0.81, 0.83, 0], d / 2, rise, 0, Math.PI);
      const door = Z.at(u, v - d / 2 - 0.15, DECK + 9); ST(st, 3, 0.6, 0.5).at(door.x, door.y, door.z, Z.q).box(0.3, 18, w * 0.7, [0.3, 0.33, 0.36, 0]);
      ST(lit, 4).at(door.x, DECK + 18.8, door.z, Z.q).box(0.4, 0.4, w * 0.72, [1, 0.92, 0.75, 2]);
      W.count.hangars++; }
    // the tank farm: propellant spheres and cylinders in rows, a pipe rack along them
    for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) { const u = 60 + k * 30, v = -150 + r * 34, c = Z.at(u, v), sph = r === 0;
      if (!inDeck(c, 20) || !clearOf(v3(c.x, DECK + 12, c.z), 16)) continue;
      if (sph) { ST(st, 3, 0.4, 0.35); st.at(c.x, DECK + 13, c.z).sphere(11, 20, 12, [0.94, 0.94, 0.92, 0]); for (let l = 0; l < 4; l++) { const lp = Z.at(u + (l % 2 ? 7 : -7), v + (l < 2 ? 7 : -7)); tube(sSteel, lp, v3(lp.x, DECK + 10, lp.z), 0.7, [0.6, 0.6, 0.62, 0], 6); } }
      else { ST(st, 3, 0.4, 0.4); vcyl(st, c.x, DECK, c.z, 22, 10, 10, [0.92, 0.92, 0.9, 0], 24); st.at(c.x, DECK + 22, c.z, UPQ).cyl(10, 4, 3, 24, [0.88, 0.88, 0.86, 0]); }
      W.count.tanks++; }
    { const a0 = Z.at(40, -133, DECK + 6), a1 = Z.at(235, -133, DECK + 6); if (clearOf(a0.clone().add(a1).scale(0.5), 12)) for (const dy of [0, 1.4]) for (const dv of [-1, 1]) { const o = v3(0, dy, 0), s2 = Z.at(0, dv * 1.2, 0).sub(Z.at(0, 0, 0)); tube(sSteel, a0.clone().add(o).add(s2), a1.clone().add(o).add(s2), 0.45, [0.55, 0.56, 0.58, 0], 8); } }
    // pads for shuttles, with their markings, and the control tower
    for (const [u, v] of [[-250, -150], [-150, -175]]) { const c = Z.at(u, v); if (!inDeck(c, 30) || !clearOf(v3(c.x, DECK + 3, c.z), 28)) continue;
      ST(st, 0.6, 0, 0.9).at(c.x, DECK + 0.2, c.z, UPQ).cyl(26, 26, 0.04, 40, [0.2, 0.21, 0.22, 0]); ST(st, 3, 0, 0.6).at(c.x, DECK + 0.3, c.z, UPQ).cyl(20, 20, 0.04, 40, [0.92, 0.92, 0.88, 0]);
      st.at(c.x, DECK + 0.4, c.z, UPQ).cyl(19, 19, 0.04, 40, [0.2, 0.21, 0.22, 0]); for (const du of [-5, 5]) { const hc = Z.at(u + du, v, DECK + 0.5); st.at(hc.x, hc.y, hc.z, Z.q).box(12, 0.04, 1.6, [0.95, 0.72, 0.1, 0]); } const hb = Z.at(u, v, DECK + 0.5); st.at(hb.x, hb.y, hb.z, Z.q).box(1.6, 0.04, 10, [0.95, 0.72, 0.1, 0]);
      for (let l = 0; l < 8; l++) { const lp = around(0, 0, 0), a = l / 8 * Math.PI * 2; ST(lit, 4).at(c.x + Math.cos(a) * 22, DECK + 0.3, c.z + Math.sin(a) * 22).sphere(0.4, 6, 4, [0.4, 1, 0.5, 3]); void lp; }
      W.count.pads++; }
    { const c = Z.at(-60, -175); if (inDeck(c, 20) && clearOf(v3(c.x, DECK + 40, c.z), 30)) { ST(st, 3, 0, 0.8); vcyl(st, c.x, DECK, c.z, 62, 6.5, 4.5, [0.86, 0.86, 0.84, 0], 20);
      ST(st, 1, 0.3, 0.1); vcyl(st, c.x, DECK + 62, c.z, 7, 9, 11, [0.3, 0.38, 0.45, 0], 20); ST(st, 3, 0.6, 0.4); vcyl(st, c.x, DECK + 69, c.z, 1.5, 11.5, 8, [0.6, 0.6, 0.62, 0], 20);
      tube(sSteel, v3(c.x, DECK + 70, c.z), v3(c.x, DECK + 84, c.z), 0.3, [0.8, 0.8, 0.8, 0], 6); sLamps.M = [0, 0.3, 1, 0]; sLamps.at(c.x, DECK + 84.5, c.z).sphere(0.8, 8, 6, [1, 0.1, 0.05, 8]); W.tower = 1; } } }
  { // the container yard: stacks in rows along the ring, two gantry cranes over them
    const Z = zone(140, 650);
    { const c = Z.at(0, 5, DECK + 0.2); ST(st, 0.6, 0, 0.9).at(c.x, c.y, c.z, Z.q).box(128, 0.02, 400, [0.2, 0.2, 0.2, 0]); }
    for (let row = 0; row < 7; row++) for (let bay = 0; bay < 11; bay++) { const u = -170 + bay * 31, v = -50 + row * 15, c = Z.at(u, v); if (!inDeck(c, 16) || !clearOf(v3(c.x, DECK + 6, c.z), 18)) continue;
      const hgt = 1 + Math.floor(R() * 4); if (R() < 0.12) continue;
      for (let j = 0; j < hgt; j++) for (let m = 0; m < 2; m++) { const cc = [[0.66, 0.18, 0.1], [0.1, 0.27, 0.5], [0.8, 0.55, 0.12], [0.16, 0.4, 0.26], [0.58, 0.58, 0.6], [0.82, 0.82, 0.8]][Math.floor(R() * 6)], cp = Z.at(u, v + (m - 0.5) * 2.6, DECK + 1.3 + j * 2.6);
        ST(st, 2, 0.5, 0.55).at(cp.x, cp.y, cp.z, Z.q).box(2.45, 2.55, 12.1, [...cc, 0]); W.count.containers++; } }
    for (const u of [-90, 80]) { const c0 = Z.at(u, -62), c1 = Z.at(u, 58); if (!clearOf(Z.at(u, 0, DECK + 20), 70)) continue; const col = [0.92, 0.62, 0.1, 0];
      for (const du of [-9, 9]) for (const p0 of [c0, c1]) { const b = Z.at(u + du, 0).sub(Z.at(u, 0)); tube(sSteel, p0.clone().add(b), v3(p0.x + b.x, DECK + 30, p0.z + b.z), 1.1, col, 8); }
      for (const du of [-9, 9]) { const b = Z.at(u + du, 0).sub(Z.at(u, 0)); tube(sSteel, v3(c0.x + b.x, DECK + 30, c0.z + b.z), v3(c1.x + b.x, DECK + 30, c1.z + b.z), 1.3, col, 8); }
      const tr = Z.at(u, (R() - 0.5) * 60, DECK + 29); ST(st, 3, 0.6, 0.5).at(tr.x, tr.y, tr.z, Z.q).box(6, 3, 20, [0.85, 0.85, 0.82, 0]); } }
  // lamp posts along both ring roads, every 45 m where nothing stands
  for (const r of [222, 552]) for (let j = 0, n = Math.floor(2 * Math.PI * r / 45); j < n; j++) { const a = (j + 0.5) / n * Math.PI * 2, c = around(r + 9, a, DECK); if (!clearOf(v3(c.x, DECK + 6, c.z), 3, 4)) continue;
    tube(sSteel, c, v3(c.x, DECK + 12, c.z), 0.16, [0.5, 0.52, 0.55, 0], 6); const hd = around(r + 7, a, DECK + 12); tube(sSteel, v3(c.x, DECK + 12, c.z), hd, 0.1, [0.5, 0.52, 0.55, 0], 5); ST(lit, 4).at(hd.x, hd.y - 0.2, hd.z).box(1.2, 0.3, 0.6, [1, 0.93, 0.8, 1.5]); W.count.lamps++; }
  // ships: two cargo ships moored at the edge, a launch support ship and a tanker out at sea
  const ship = (deg, r, L, kind) => { const ac = deg * Math.PI / 180, c = around(r, ac, SEA), q = new Quat().setAxisAngle(0, 1, 0, -ac), et = v3(-Math.sin(ac), 0, Math.cos(ac)), B = L * 0.14, fb = 9;
    ST(st, 3, 0.4, 0.55).at(c.x, SEA + fb / 2 - 1, c.z, q).box(B, fb + 2, L * 0.86, kind === 'tanker' ? [0.55, 0.1, 0.08, 0] : [0.12, 0.17, 0.26, 0]);
    const bow = c.clone().addScaled(et, L * 0.43); st.at(bow.x, SEA + fb / 2 - 1, bow.z, q, B / 2, (fb + 2) / 2, L * 0.07).cyl(1, 0.05, 2, 12, kind === 'tanker' ? [0.55, 0.1, 0.08, 0] : [0.12, 0.17, 0.26, 0]);
    st.at(c.x, SEA + fb + 0.1, c.z, q).box(B - 0.6, 0.2, L * 0.86, [0.32, 0.36, 0.3, 0]); ST(st, 3, 0.4, 0.6).at(c.x, SEA + 0.4, c.z, q).box(B + 0.1, 1.2, L * 0.86 + 0.1, [0.5, 0.14, 0.1, 0]);
    const br = c.clone().addScaled(et, -L * 0.34); ST(st, 1, 0.3, 0.5).at(br.x, SEA + fb + 9, br.z, q).box(B * 0.9, 18, L * 0.08, [0.92, 0.92, 0.9, 0]); ST(st, 3, 0.5, 0.5).at(br.x, SEA + fb + 19, br.z, q).box(B * 1.1, 1.4, L * 0.06, [0.85, 0.85, 0.83, 0]);
    const fun = c.clone().addScaled(et, -L * 0.4); ST(st, 3, 0.4, 0.5).at(fun.x, SEA + fb + 14, fun.z, UPQ).cyl(3, 2.6, 10, 14, [0.85, 0.3, 0.12, 0]);
    if (kind === 'cargo') for (let row = 0; row < 7; row++) for (let j = 0; j < 2 + Math.floor(R() * 3); j++) { const cp = c.clone().addScaled(et, -L * 0.24 + row * L * 0.085); const cc = [[0.66, 0.18, 0.1], [0.1, 0.27, 0.5], [0.8, 0.55, 0.12], [0.58, 0.58, 0.6]][Math.floor(R() * 4)];
      ST(st, 2, 0.5, 0.55).at(cp.x, SEA + fb + 1.4 + j * 2.6, cp.z, q).box(B * 0.85, 2.55, 12.1, [...cc, 0]); }
    if (kind === 'support') { const hp = c.clone().addScaled(et, L * 0.2); ST(st, 0.6, 0, 0.9).at(hp.x, SEA + fb + 0.3, hp.z, UPQ).cyl(B * 0.42, B * 0.42, 0.2, 32, [0.25, 0.27, 0.28, 0]); ST(st, 3, 0, 0.6).at(hp.x, SEA + fb + 0.45, hp.z, UPQ).cyl(B * 0.3, B * 0.3, 0.05, 32, [0.92, 0.92, 0.88, 0]); }
    if (kind === 'tanker') for (let k2 = 0; k2 < 3; k2++) { const pp = c.clone().addScaled(et, -L * 0.2 + k2 * L * 0.2); tube(sSteel, v3(pp.x, SEA + fb + 0.6, pp.z).addScaled(et, -L * 0.08), v3(pp.x, SEA + fb + 0.6, pp.z).addScaled(et, L * 0.08), 0.6, [0.7, 0.7, 0.68, 0], 6); } };
  ship(18, PR + 24, 230, 'cargo'); ship(-150, PR + 24, 190, 'cargo'); ship(80, 1150, 150, 'support'); ship(-95, 2600, 280, 'tanker');
  W.turbines = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2 + 0.3 * R(), r = 1900 + R() * 2400, c = around(r, a, SEA), yaw = -0.4;
    ST(st, 3, 0.2, 0.5); vcyl(st, c.x, SEA - 2, c.z, 9, 4.5, 4.5, [0.9, 0.75, 0.1, 0], 12); vcyl(st, c.x, SEA + 7, c.z, 105, 3.2, 2, [0.94, 0.94, 0.94, 0], 12);
    const hub = v3(c.x + Math.sin(yaw) * 6, SEA + 112, c.z + Math.cos(yaw) * 6), q = new Quat().setAxisAngle(0, 1, 0, yaw); st.at(c.x, SEA + 112, c.z, q).box(4.4, 4.4, 13, [0.94, 0.94, 0.94, 0]);
    const side = v3(Math.cos(yaw), 0, -Math.sin(yaw)); for (let b = 0; b < 3; b++) { const ab = b / 3 * Math.PI * 2 + k * 0.7, tip = hub.clone().addScaled(v3(0, 1, 0), Math.cos(ab) * 62).addScaled(side, Math.sin(ab) * 62); rockTube(st, [hub, tip], [1.8, 0.35], [0, 0], 6, b, [0.94, 0.94, 0.94, 0]); }
    W.turbines++; }

  // ---------------------------------------------------------------- the obstacles, drawn where they collide
  const solidAt = (o, below, above, radAt) => { const i = o.i, up = t.nrm[i].clone(), base = P(t, i, o.x, 0), h = t.h[i], pts = [], rad = [], jt = [];
    for (let s = -h - below; s <= h + above + 0.01; s += 2.5) { const inC = s > -h - 1.5 && s < h + 1.5; pts.push(base.clone().addScaled(up, s)); rad.push(inC ? o.r * 0.99 : radAt(s, h)); jt.push(0); } return { pts, rad, jt }; };
  const beam = (o, inward, outward) => { const i = o.i, w = t.w[i], pts = [], rad = []; for (let x = -w - inward; x <= w + outward + 0.01; x += 2.5) { const inC = Math.abs(x) < w + 1.5; pts.push(P(t, i, x, o.y)); rad.push(inC ? o.r * 0.99 : o.r * 1.1); } return { pts, rad }; };
  const sphere = (o, col, M, bands) => { const s = icosphere(3); obs.M = M; const ids = []; for (const vv of s.v) { const d = v3(vv[0], vv[1], vv[2]).normalize(); ids.push(obs.raw(d.clone().scale(o.r * 0.995).add(o.base), d, bands && Math.abs(d.y) < 0.08 ? bands : col)); } for (const [a, b, c] of s.f) obs.tri(ids[a], ids[b], ids[c]); };
  for (const o of t.obstacles) { const i = o.i, h = t.h[i];
    if (o.kind === 'crane') { const b = beam(o, 14, 14); obs.M = [0.8, 0.45, 1, 0]; rockTube(obs, b.pts, b.rad, b.pts.map(() => 0), 10, i, [0.9, 0.55, 0.12, 0]);
      for (const s of [-1, 1]) { const top = P(t, i, s * (t.w[i] + 14), o.y); rockTube(obs, [v3(top.x, DECK, top.z), top], [1.4, 1.2], [0, 0], 8, i + s, [0.9, 0.55, 0.12, 0]); const ft = v3(top.x, DECK + 0.6, top.z); obs.at(ft.x, ft.y, ft.z).box(4, 1.2, 4, [0.35, 0.36, 0.38, 0]); } }
    else if (o.kind === 'mast' || o.kind === 'light') { const below = Math.max(2, P(t, i, o.x, -h).y - DECK), c = solidAt(o, below, o.kind === 'light' ? 10 : 30, (s, hh) => s < -hh ? o.r * 1.15 : o.r * (o.kind === 'mast' ? Math.max(0.3, 1 - (s - hh) / 40) : 1));
      obs.M = [0.8, 0.45, 1, 0]; rockTube(obs, c.pts, c.rad, c.jt, 12, i, o.kind === 'mast' ? [0.85, 0.2, 0.15, 0] : [0.78, 0.78, 0.8, 0]);
      const tp = c.pts[c.pts.length - 1]; lamps.M = [0, 0.3, 1, 0]; lamps.at(tp.x, tp.y + 1.2, tp.z).sphere(1.4, 8, 6, o.kind === 'mast' ? [1, 0.1, 0.05, 8] : [1, 0.92, 0.75, 8]); }
    else if (o.kind === 'boom') { // a service boom of the waystation: from the tether out across the course to a module beyond
      const p = t.pos[i], inward = Math.max(10, Math.hypot(p.x - T.x, p.z - T.z) - t.w[i] - 20), b = beam(o, 6, 40); obs.M = [0.8, 0.45, 1, 0]; rockTube(obs, b.pts, b.rad, b.pts.map(() => 0), 10, i, [0.72, 0.73, 0.75, 0]);
      const inner = b.pts[0], outer = b.pts[b.pts.length - 1]; const dirIn = v3(T.x - inner.x, 0, T.z - inner.z).normalize(); rockTube(steel, [inner, v3(T.x, inner.y, T.z).addScaled(dirIn, -12)], [o.r * 1.1, o.r], [0, 0], 10, i, [0.72, 0.73, 0.75, 0]); void inward;
      hull.M = [0.2, 0.5, 1, 0]; hull.at(outer.x, outer.y, outer.z, UPQ).cyl(7, 7, 16, 16, [0.88, 0.88, 0.86, 0]); }
    else if (o.kind === 'antenna' || o.kind === 'strut' || o.kind === 'column') { // hanging from above (the ring, the tunnel's roof) or standing in the tunnel
      const c = solidAt(o, o.kind === 'column' ? 4 : 16, o.kind === 'strut' ? Math.max(4, RING.y - RING.r - P(t, i, o.x, h).y + 4) : o.kind === 'column' ? 4 : 30, (s, hh) => s > hh ? o.r * 1.1 : o.r * (s < -hh - 8 ? 0.6 : 1));
      obs.M = [0.8, 0.45, 1, 0]; rockTube(obs, c.pts, c.rad, c.jt, 12, i, [0.72, 0.73, 0.76, 0]);
      if (o.kind === 'antenna') { const b0 = c.pts[0]; lamps.M = [0, 0.3, 1, 0]; lamps.at(b0.x, b0.y - 1.5, b0.z).sphere(1.2, 8, 6, [1, 0.2, 0.1, 6]); } }
    else if (o.kind === 'satellite') sphere(o, [0.85, 0.7, 0.35, 0], [0.9, 0.3, 1, 0], [0.2, 0.2, 0.22, 0]);
    else if (o.kind === 'balloon') sphere(o, [0.95, 0.95, 0.93, 0], [0, 0.5, 1, 0], [0.9, 0.35, 0.2, 0]);
  }

  for (const [g, prog, tag] of [[steel, 'pbr', 'tether'], [hull, 'pbr', 'station'], [panels, 'pbr', 'station'], [lamps, 'pbr', 'lights'], [obs, 'pbr', 'obstacles']]) if (g.i.length) items.push({ mesh: gfx.mesh(g.build()), prog, visible: true, cast: tag !== 'spaceport lights', tag });
  // V21: the platform and all that stands on the sea, scaled about the tether's foot at sea level (ascension.js sets the
  // scale every frame: 1 near the sea, so there everything is exactly where it was), and the cables over the tower
  // The pivot lies SINK metres under the sea at the tether's foot: the planet (ascension.js) is drawn scaled about the same
  // point, so the platform always sits on the drawn sea; scaled about a point that deep, all of it stays under the course
  // at every height (the course itself is never scaled; tests/v19-ascension-audit.mjs checks the heights in between).
  const surface = [], pivot = v3(T.x, SEA - SINK, T.z);
  for (const [g, prog, tag] of [[st, 'c19struct', 'spaceport'], [lit, 'c19struct', 'spaceport lights'], [sSteel, 'pbr', 'spaceport'], [sHull, 'pbr', 'spaceport'], [sLamps, 'pbr', 'spaceport lights']]) if (g.i.length) {
    const it = { mesh: gfx.mesh(g.build()), prog, pos: v3(0, 0, 0), quat: new Quat(), scale: 1, visible: true, cast: tag !== 'spaceport lights', tag }; items.push(it); surface.push(it); }
  const cablesIt = { mesh: gfx.mesh(cables.build()), prog: 'pbr', pos: v3(0, 0, 0), quat: new Quat(), sx: 1, sy: 1, sz: 1, visible: true, cast: true, tag: 'tether' }; items.push(cablesIt);
  // k: the planet's scale (its drawn radius over its true one). Everything on the sea shrinks toward the tether's foot by
  // it; the cables keep their top at the station and reach down to the tower's top wherever that is drawn.
  const setScale = k => { for (const it of surface) { it.scale = k; it.pos.set(pivot.x * (1 - k), pivot.y * (1 - k), pivot.z * (1 - k)); }
    const bot = pivot.y + (690 - pivot.y) * k, sy = (TOP - bot) / (TOP - 690); cablesIt.sy = sy; cablesIt.pos.set(0, TOP * (1 - sy), 0); };
  W.surface = { items: surface, cables: cablesIt, setScale, pivot, top: TOP };

  // ---------------------------------------------------------------- climbers riding the tether
  const cg = new Geo(); cg.M = [0.3, 0.45, 1, 0]; cg.at(0, 0, 0, UPQ).lathe([[0.1, -13], [6, -11], [8.5, -4], [8.5, 6], [6, 11], [0.1, 13]], 20, [0.92, 0.92, 0.9, 0]);
  cg.M = [0.6, 0.3, 1, 0]; cg.at(0, 15, 0, UPQ).cyl(12, 12, 0.8, 24, [0.06, 0.1, 0.2, 0]); cg.M = [0, 0.3, 1, 0]; cg.at(0, 0, 8.6).sphere(1, 6, 4, [1, 0.6, 0.2, 5]);
  const cm = gfx.mesh(cg.build()), climbers = [];
  for (let k = 0; k < 6; k++) { const it = { mesh: cm, prog: 'pbr', pos: v3(T.x, 760 + k * 240, T.z), quat: new Quat().setAxisAngle(0, 1, 0, k), scale: 1, visible: true, cast: true, tag: 'climbers' }; items.push(it); climbers.push({ it, v: (k % 2 ? -1 : 1) * (40 + 12 * k) }); }
  return { update(dt) { for (const c of climbers) { let y = c.it.pos.y + c.v * dt; if (y > TOP - 30) { y = TOP - 30; c.v = -Math.abs(c.v); } if (y < 720) { y = 720; c.v = Math.abs(c.v); } c.it.pos.y = y; } } };
}
