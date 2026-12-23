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

export function buildLiftParts(gfx, t, W, items) {
  const { okS, T, R, DECK, at } = W, N = t.N;
  const steel = new Geo(), hull = new Geo(), city = new Geo(), lamps = new Geo(), panels = new Geo(), obs = new Geo(), deck = new Geo();
  const tube = (g, a, b, r, col, sides = 8) => rockTube(g, [a, b], [r, r], [0, 0], sides, 1, col);
  const vcyl = (g, x, y0, z, h, r0, r1, col, seg = 16) => { g.at(x, y0 + h / 2, z, UPQ).cyl(r0, r1, h, seg, col); };
  const torus = (g, c, Rm, rm, col, seg = 96, sides = 14) => { const prof = []; for (let k = 0; k <= sides; k++) { const a = k / sides * Math.PI * 2; prof.push([Rm + rm * Math.cos(a), rm * Math.sin(a)]); } g.at(c.x, c.y, c.z, UPQ).lathe(prof, seg, col); };
  const around = (r, a, y) => v3(T.x + Math.cos(a) * r, y, T.z + Math.sin(a) * r);
  const clearOf = (c, r, m = 6) => okS(c, r, m);

  // ---------------------------------------------------------------- Anchor Station: the deck
  const PR = 760, PN = 48;
  { deck.M = [0, 0.86, 1, 1]; const ring = [], c0 = deck.raw(v3(T.x, DECK, T.z), v3(0, 1, 0), [0.5, 0.5, 0.49, 0]);
    for (let j = 0; j < PN; j++) { const a = j / PN * Math.PI * 2, r = PR * (j % 2 ? 0.985 : 1); ring.push(deck.raw(around(r, a, DECK), v3(0, 1, 0), [0.52, 0.52, 0.5, 0])); }
    for (let j = 0; j < PN; j++) deck.tri(c0, ring[(j + 1) % PN], ring[j]);
    // the skirt down to the sea, fenders along it
    for (let j = 0; j < PN; j++) { const a0 = j / PN * Math.PI * 2, a1 = (j + 1) / PN * Math.PI * 2, r0 = PR * (j % 2 ? 0.985 : 1), r1 = PR * ((j + 1) % 2 ? 0.985 : 1), n = v3(Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2));
      const q = [deck.raw(around(r0, a0, DECK), n, [0.42, 0.42, 0.41, 0]), deck.raw(around(r1, a1, DECK), n, [0.42, 0.42, 0.41, 0]), deck.raw(around(r1, a1, -6), n, [0.25, 0.26, 0.26, 0]), deck.raw(around(r0, a0, -6), n, [0.25, 0.26, 0.26, 0])]; deck.quad(q[0], q[3], q[2], q[1]);
      if (j % 2 === 0) { const f = around(PR + 1, a0 + 0.06, 2); hull.M = [0, 0.9, 1, 0]; hull.at(f.x, f.y, f.z, UPQ).cyl(1.6, 1.6, 6, 10, [0.12, 0.12, 0.12, 0]); } }
    // markings: the course's edges where it runs on the deck, the tether's exclusion circle
    lamps.M = [0, 0.6, 1, 0];
    for (let i = 0; i < N; i += 2) { const fl = t.pos[i].y - t.h[i]; if (fl > DECK + 2.5) continue; for (const s of [-1, 1]) { const p = P(t, i, s * (t.w[i] + 1.2), 0); p.y = DECK + 0.06; const T2 = t.tan[i]; lamps.at(p.x, p.y, p.z, new Quat().setAxisAngle(0, 1, 0, Math.atan2(T2.x, T2.z))).box(0.5, 0.1, 8.5, [0.95, 0.75, 0.12, 0.2]); } }
    items.push({ mesh: gfx.mesh(deck.build()), prog: 'pbr', visible: true, cast: true, tag: 'deck' }); }

  // the anchor at the tether's foot: a plinth of concrete, the tensioning gear, the climber terminal round it
  { city.M = [0, 0.85, 1.1, DECK]; vcyl(city, T.x, DECK, T.z, 32, 92, 74, [0.72, 0.71, 0.68, 1], 8);
    city.M = [0, 0.8, 0.1, DECK]; for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 + 0.2, c = around(150, a, DECK); const q = new Quat().setAxisAngle(0, 1, 0, -a + Math.PI / 2);
      if (clearOf(v3(c.x, DECK + 12, c.z), 30)) city.at(c.x, DECK + 11, c.z, q).box(48, 22, 34, [0.86, 0.84, 0.8, 1]); }
    city.M = [0, 0.6, 4.1, DECK]; for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 + 0.2, c = around(150, a, DECK); if (clearOf(v3(c.x, DECK + 26, c.z), 30)) city.at(c.x, DECK + 23.5, c.z, new Quat().setAxisAngle(0, 1, 0, -a + Math.PI / 2)).box(46, 1.2, 32, [0.3, 0.42, 0.5, 1]); } }

  // ---------------------------------------------------------------- the tether
  const TOP = 2230, HUB1 = 2410, CW = 9000;
  { // the lattice tower: four legs, X braces every 35 m, rings
    const legR = y => 58 - 40 * clamp((y - DECK - 32) / (700 - DECK - 32), 0, 1), y0 = DECK + 32, y1 = 700, levels = Math.ceil((y1 - y0) / 35), leg = (k, y) => around(legR(y), Math.PI / 4 + k * Math.PI / 2, y);
    steel.M = [0.85, 0.42, 1, 0]; const col = [0.62, 0.62, 0.64, 0];
    for (let k = 0; k < 4; k++) { const pts = [], rad = []; for (let l = 0; l <= levels; l++) { const y = y0 + (y1 - y0) * l / levels; pts.push(leg(k, y)); rad.push(3.4 - 1.6 * l / levels); } rockTube(steel, pts, rad, pts.map(() => 0), 10, k, col); }
    for (let l = 0; l < levels; l++) { const ya = y0 + (y1 - y0) * l / levels, yb = y0 + (y1 - y0) * (l + 1) / levels, r = 1.2 - 0.5 * l / levels;
      for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; tube(steel, leg(k, ya), leg(k2, yb), r, col, 6); tube(steel, leg(k2, ya), leg(k, yb), r, col, 6); tube(steel, leg(k, yb), leg(k2, yb), r * 0.9, col, 6); } }
    // the cables above, to the station's hub and on past it to the counterweight; the climbers' rails
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; tube(steel, around(10, a, 690), around(10, a, TOP), 2.2, [0.3, 0.3, 0.32, 0], 10); tube(steel, around(10, a, HUB1), around(10, a, CW), 2.2, [0.3, 0.3, 0.32, 0], 8); }
    for (const s of [-1, 1]) { const a = s > 0 ? 0 : Math.PI; steel.M = [0.9, 0.3, 1, 0]; const p0 = around(5.5, a, 690), p1 = around(5.5, a, TOP); rockTube(steel, [p0, p1], [0.9, 0.9], [0, 0], 4, 3, [0.7, 0.7, 0.72, 0]); }
    // warning lights: red on the tower, white above, every 100 m
    lamps.M = [0, 0.4, 1, 0]; for (let y = DECK + 60; y < CW; y += y < 2400 ? 100 : 400) { const c = y < 700 ? [1, 0.12, 0.08, 6] : [1, 0.95, 0.9, 5]; for (let k = 0; k < 2; k++) { const p = around(y < 700 ? legR(y) + 2 : 12, k * Math.PI + 0.3, y); lamps.at(p.x, p.y, p.z).sphere(1.2, 6, 4, c); } }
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
    const mid = t.pos[Math.floor((tunA + tunB) / 2)]; tube(steel, v3(mid.x, mid.y + RT, mid.z), v3(mid.x + (T.x - mid.x) * 0.2, RING.y - 10, mid.z + (T.z - mid.z) * 0.2), 4, [0.7, 0.7, 0.72, 0], 10); }

  // ---------------------------------------------------------------- Anchor Station: halls, the control tower, cranes,
  // containers, tanks, pads; ships at the deck's edge; wind turbines at sea
  { const place = (r0, r1, n, fn) => { let k = 0; for (let tries = 0; tries < n * 20 && k < n; tries++) { const a = R() * Math.PI * 2, r = r0 + R() * (r1 - r0), c = around(r, a, DECK); if (fn(c, a, r)) k++; } return k; };
    W.halls = place(250, 700, 22, (c, a) => { const w = 30 + R() * 40, d = 24 + R() * 30, h = 12 + R() * 18, q = new Quat().setAxisAngle(0, 1, 0, -a + (R() < 0.5 ? 0 : Math.PI / 2));
      if (!clearOf(v3(c.x, DECK + h / 2, c.z), Math.hypot(w, d, h) / 2 + 4)) return false; city.M = [0, 0.8, 0.1 * Math.floor(R() * 3), DECK]; city.at(c.x, DECK + h / 2, c.z, q).box(w, h, d, [...[[0.84, 0.82, 0.78], [0.7, 0.72, 0.74], [0.9, 0.88, 0.84]][Math.floor(R() * 3)], 1]);
      city.M = [0.8, 0.5, 3.1, DECK]; city.at(c.x, DECK + h + 0.6, c.z, q).box(w + 1, 1.2, d + 1, [0.5, 0.52, 0.55, 1]); return true; });
    W.tower = place(300, 700, 1, c => { if (!clearOf(v3(c.x, DECK + 50, c.z), 60)) return false; city.M = [0, 0.7, 1.1, DECK]; vcyl(city, c.x, DECK, c.z, 78, 7, 5, [0.88, 0.88, 0.86, 1], 16);
      city.M = [0, 0.3, 4.1, DECK]; vcyl(city, c.x, DECK + 78, c.z, 9, 13, 15, [0.3, 0.42, 0.5, 1], 16); city.M = [0.8, 0.4, 3.1, DECK]; vcyl(city, c.x, DECK + 87, c.z, 3, 15, 10, [0.5, 0.5, 0.52, 1], 16); return true; });
    W.tanks = place(260, 720, 10, c => { const r = 9 + R() * 6, h = 14 + R() * 10; if (!clearOf(v3(c.x, DECK + h / 2, c.z), Math.max(r, h / 2) + 3)) return false; hull.M = [0.4, 0.35, 1, 0]; vcyl(hull, c.x, DECK, c.z, h, r, r, [0.92, 0.92, 0.9, 0], 20); hull.at(c.x, DECK + h, c.z).sphere(r, 16, 6, [0.92, 0.92, 0.9, 0]); return true; });
    W.containers = place(260, 730, 30, (c, a) => { const nx = 2 + Math.floor(R() * 4), ny = 1 + Math.floor(R() * 4), q = new Quat().setAxisAngle(0, 1, 0, -a); if (!clearOf(v3(c.x, DECK + ny * 1.5, c.z), 12 + nx * 1.5)) return false;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const off = v3(Math.cos(-a), 0, Math.sin(-a)).scale((i - nx / 2) * 2.7), cc = [[0.7, 0.2, 0.12], [0.12, 0.3, 0.55], [0.85, 0.6, 0.15], [0.2, 0.45, 0.3], [0.6, 0.6, 0.62]][Math.floor(R() * 5)]; hull.M = [0.6, 0.5, 1, 0]; hull.at(c.x + off.x, DECK + 1.3 + j * 2.6, c.z + off.z, q).box(2.5, 2.6, 12.2, [...cc, 0]); }
      return true; });
    W.pads = place(300, 700, 4, c => { if (!clearOf(v3(c.x, DECK + 3, c.z), 30)) return false; lamps.M = [0, 0.5, 1, 0]; lamps.at(c.x, DECK + 0.08, c.z, UPQ).cyl(24, 24, 0.12, 32, [0.22, 0.24, 0.26, 0]); lamps.at(c.x, DECK + 0.16, c.z, UPQ).cyl(16, 16, 0.12, 32, [0.95, 0.95, 0.9, 0.3]); lamps.at(c.x, DECK + 0.2, c.z, UPQ).cyl(14.5, 14.5, 0.12, 32, [0.22, 0.24, 0.26, 0]); return true; });
    W.cranes = place(PR - 30, PR - 10, 6, (c, a) => { const top = c.clone(); top.y = DECK + 62; const tip = around(PR + 40, a, DECK + 62); if (!clearOf(v3(c.x, DECK + 34, c.z), 36) || !clearOf(tip, 12)) return false;
      steel.M = [0.8, 0.5, 1, 0]; const col = [0.9, 0.55, 0.12, 0]; for (const s of [-1, 1]) { const o = v3(-Math.sin(a), 0, Math.cos(a)).scale(s * 7); tube(steel, v3(c.x + o.x, DECK, c.z + o.z), v3(top.x + o.x, top.y, top.z + o.z), 1.2, col, 8); } tube(steel, around(PR - 90, a, DECK + 62), tip, 1.6, col, 8); return true; });
    // ships moored at the edge, more at sea; wind turbines at sea
    W.ships = place(PR + 60, PR + 70, 3, (c, a) => { const q = new Quat().setAxisAngle(0, 1, 0, Math.PI / 2 - a), L = 180 + R() * 80; hull.M = [0.3, 0.7, 1, 0]; hull.at(c.x, 4, c.z, q).box(28, 14, L, [0.18, 0.22, 0.3, 0]);
      hull.at(c.x, 13, c.z, q).box(26, 4, L * 0.92, [0.5, 0.16, 0.12, 0]); const s = c.clone().addScaled(v3(Math.cos(-a + Math.PI / 2), 0, Math.sin(-a + Math.PI / 2)), L * 0.38); city.M = [0, 0.7, 0.1, 15]; city.at(s.x, 26, s.z, q).box(24, 22, 16, [0.92, 0.92, 0.9, 1]); return true; });
    W.turbines = 0; for (let k = 0; k < 14; k++) { const a = R() * Math.PI * 2, r = 1600 + R() * 2600, c = around(r, a, 0); steel.M = [0.3, 0.4, 1, 0]; vcyl(steel, c.x, -2, c.z, 112, 3.2, 2, [0.92, 0.92, 0.92, 0], 12); hull.M = [0.3, 0.4, 1, 0]; hull.at(c.x, 112, c.z, new Quat().setAxisAngle(0, 1, 0, k)).box(5, 5, 14, [0.92, 0.92, 0.92, 0]);
      for (let b = 0; b < 3; b++) { const ab = b / 3 * Math.PI * 2 + k, tip = v3(c.x + Math.cos(k) * 8, 112 + Math.cos(ab) * 58, c.z + Math.sin(k) * 8).addScaled(v3(-Math.sin(k), 0, Math.cos(k)), Math.sin(ab) * 58); rockTube(steel, [v3(c.x + Math.cos(k) * 8, 112, c.z + Math.sin(k) * 8), tip], [1.6, 0.4], [0, 0], 6, b, [0.92, 0.92, 0.92, 0]); } W.turbines++; } }

  // ---------------------------------------------------------------- the obstacles, drawn where they collide
  const solidAt = (o, below, above, radAt) => { const i = o.i, up = t.nrm[i].clone(), base = P(t, i, o.x, 0), h = t.h[i], pts = [], rad = [], jt = [];
    for (let s = -h - below; s <= h + above + 0.01; s += 2.5) { const inC = s > -h - 1.5 && s < h + 1.5; pts.push(base.clone().addScaled(up, s)); rad.push(inC ? o.r * 0.99 : radAt(s, h)); jt.push(0); } return { pts, rad, jt }; };
  const beam = (o, inward, outward) => { const i = o.i, w = t.w[i], pts = [], rad = []; for (let x = -w - inward; x <= w + outward + 0.01; x += 2.5) { const inC = Math.abs(x) < w + 1.5; pts.push(P(t, i, x, o.y)); rad.push(inC ? o.r * 0.99 : o.r * 1.1); } return { pts, rad }; };
  const sphere = (o, col, M, bands) => { const s = icosphere(3); obs.M = M; const ids = []; for (const vv of s.v) { const d = v3(vv[0], vv[1], vv[2]).normalize(); ids.push(obs.raw(d.clone().scale(o.r * 0.995).add(o.base), d, bands && Math.abs(d.y) < 0.08 ? bands : col)); } for (const [a, b, c] of s.f) obs.tri(ids[a], ids[b], ids[c]); };
  for (const o of t.obstacles) { const i = o.i, h = t.h[i];
    if (o.kind === 'crane') { const b = beam(o, 14, 14); obs.M = [0.8, 0.45, 1, 0]; rockTube(obs, b.pts, b.rad, b.pts.map(() => 0), 10, i, [0.9, 0.55, 0.12, 0]);
      for (const s of [-1, 1]) { const top = P(t, i, s * (t.w[i] + 14), o.y); rockTube(obs, [v3(top.x, DECK, top.z), top], [1.4, 1.2], [0, 0], 8, i + s, [0.9, 0.55, 0.12, 0]); } }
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

  for (const [g, prog, tag] of [[steel, 'pbr', 'tether'], [hull, 'pbr', 'station'], [panels, 'pbr', 'station'], [lamps, 'pbr', 'lights'], [obs, 'pbr', 'obstacles']]) if (g.i.length) items.push({ mesh: gfx.mesh(g.build()), prog, visible: true, cast: true, tag });
  if (city.i.length) items.push({ mesh: gfx.mesh(city.build()), prog: 'e16stone', visible: true, cast: true, tag: 'buildings' });

  // ---------------------------------------------------------------- climbers riding the tether
  const cg = new Geo(); cg.M = [0.3, 0.45, 1, 0]; cg.at(0, 0, 0, UPQ).lathe([[0.1, -13], [6, -11], [8.5, -4], [8.5, 6], [6, 11], [0.1, 13]], 20, [0.92, 0.92, 0.9, 0]);
  cg.M = [0.6, 0.3, 1, 0]; cg.at(0, 15, 0, UPQ).cyl(12, 12, 0.8, 24, [0.06, 0.1, 0.2, 0]); cg.M = [0, 0.3, 1, 0]; cg.at(0, 0, 8.6).sphere(1, 6, 4, [1, 0.6, 0.2, 5]);
  const cm = gfx.mesh(cg.build()), climbers = [];
  for (let k = 0; k < 6; k++) { const it = { mesh: cm, prog: 'pbr', pos: v3(T.x, 760 + k * 240, T.z), quat: new Quat().setAxisAngle(0, 1, 0, k), scale: 1, visible: true, cast: true, tag: 'climbers' }; items.push(it); climbers.push({ it, v: (k % 2 ? -1 : 1) * (40 + 12 * k) }); }
  return { update(dt) { for (const c of climbers) { let y = c.it.pos.y + c.v * dt; if (y > TOP - 30) { y = TOP - 30; c.v = -Math.abs(c.v); } if (y < 720) { y = 720; c.v = Math.abs(c.v); } c.it.pos.y = y; } } };
}
