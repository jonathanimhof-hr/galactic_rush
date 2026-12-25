// GALACTIC RUSH V24 — Atlantis's works: Poseidon Station on the surface (its deck under the start and the home
// straight, its two shaft heads standing in the sea, its halls, cranes, masts and boats), the descent shaft (steel, its
// depth rings flashing past), the abyssal tube (glass on steel ribs, on pylons over the sea floor), Pressure Locks Alpha
// and Omega (steel chambers, sliding gates, the flood jets' nozzles, the water's face where the tube's air meets the
// sea), the glass spiral round the Lighthouse of Atlantis and the lift (glass in a steel lattice) back up to the surface.
// Every tube's shell holds the corridor's rectangle with room to spare (a squarish superellipse round it), its ribs,
// lights and fittings outside it; the corridor passes through openings in the towers' walls.
import { Vec3, Quat } from '../../math.js';
import { Geo } from '../geo.js';
import { K24, QV, superPt, tubeAxes, latheY, boxY, v3 } from './atlantiskit.js';
import { jetAt } from '../../sim/front.js';
import { fq } from './common.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
// c24build material: [unused, clean (1: no sea growth), kind + variant / 10, parameter]
const mat = (g, kind, vari = 0, clean = 0, param = 0, indoor = 0) => { g.M = [indoor, clean, kind + vari / 10, param]; return g; };
const STEEL = [0.42, 0.45, 0.47, 0], DARK = [0.16, 0.17, 0.18, 0], WHITE = [0.82, 0.83, 0.8, 0], YEL = [0.85, 0.66, 0.12, 0], STONE = [0.8, 0.78, 0.72, 0];
const CYAN = [0.4, 1.6, 2.2, 1], AMBER = [2.4, 1.3, 0.35, 1], WARM = [2.2, 1.6, 0.9, 1];

export function buildAtlantisWorks(gfx, t, W, items) {
  const N = t.N, at = W.at, U = W.U;
  const P = (i, x, y) => t.pointAt(i, x, y);
  const ids = tag => at(tag), step = (list, s) => list.filter((_, k) => k % s === 0 || k === list.length - 1);
  const steel = new Geo(), glass = new Geo(), lights = new Geo(), stone = new Geo();
  const push = (g, prog, tag, o = {}) => { if (!g.i.length) return; const b = g.bounds(); items.push({ mesh: gfx.mesh(g.build()), prog, visible: true, bs: { x: b.c.x, y: b.c.y, z: b.c.z, r: b.r }, uniforms: U, tag, ...o }); };

  // ---------------------------------------------------------------- tube helpers (in each sample's corridor frame)
  // a point of the tube's profile at angle a (0: the right wall, PI/2: the roof) at sample i, `out` metres outside the shell
  const prof = (i, a, out = 0, e = 3, m = 1.5) => { const [ax, ay] = tubeAxes(t.w[i], t.h[i], e, m), [x, y] = superPt(a, ax + out, ay + out, e); return P(i, x, y); };
  const SEG = 24;
  // the shell along a list of samples (rows every `every` samples), into geo g (steel or glass)
  function shell(g, list, o = {}) { const rows = step(list, o.every || 2), e = o.e || 3; let prev = null;
    for (const i of rows) { const row = []; for (let k = 0; k <= SEG; k++) { const a = k / SEG * Math.PI * 2, p = prof(i, a, 0, e), c = t.pos[i]; row.push(g.raw(p, v3(c.x - p.x, c.y - p.y, c.z - p.z).normalize(), o.col || STEEL)); }
      if (prev) for (let k = 0; k < SEG; k++) g.quad(prev[k], row[k], row[k + 1], prev[k + 1]); prev = row; } }
  // a rib round the outside of the shell at sample i: `th` thick (radially), `wd` wide (along the course)
  function rib(g, i, th, wd, col, e = 3) { const T = t.tan[i], h = wd / 2, ring = [];
    for (let k = 0; k <= SEG; k++) { const a = k / SEG * Math.PI * 2, p0 = prof(i, a, 0.05, e), p1 = prof(i, a, th, e); ring.push([p0, p1]); }
    for (let k = 0; k < SEG; k++) { const [a0, a1] = ring[k], [b0, b1] = ring[k + 1], n = v3(a1.x - a0.x, a1.y - a0.y, a1.z - a0.z).normalize();
      const q = (p, s) => v3(p.x + T.x * h * s, p.y + T.y * h * s, p.z + T.z * h * s);
      // outer face, two sides
      let A = g.raw(q(a1, -1), n, col), B = g.raw(q(b1, -1), n, col), C = g.raw(q(b1, 1), n, col), D = g.raw(q(a1, 1), n, col); g.quad(A, B, C, D);
      const tf = T.clone(), tb = T.clone().scale(-1);
      A = g.raw(q(a0, 1), tf, col); B = g.raw(q(b0, 1), tf, col); C = g.raw(q(b1, 1), tf, col); D = g.raw(q(a1, 1), tf, col); g.quad(A, B, C, D);
      A = g.raw(q(a0, -1), tb, col); B = g.raw(q(b0, -1), tb, col); C = g.raw(q(b1, -1), tb, col); D = g.raw(q(a1, -1), tb, col); g.quad(A, B, C, D); } }
  // light strips along the shell's four corners (just inside it, still well outside the corridor)
  function cornerLights(g, list, col, every = 2) { const rows = step(list, every);
    for (const a of [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4]) { let prev = null;
      for (const i of rows) { const c = prof(i, a, -0.25), n = v3(t.pos[i].x - c.x, t.pos[i].y - c.y, t.pos[i].z - c.z).normalize(), side = new Vec3().crossVectors(n, t.tan[i]).normalize().scale(0.35);
        const r = [g.raw(c.clone().add(side), n, col), g.raw(c.clone().sub(side), n, col)]; if (prev) g.quad(prev[0], r[0], r[1], prev[1]); prev = r; } } }
  // a glowing hoop round the inside of the shell (depth markers, gate rings)
  function hoop(g, i, col, wd = 0.7) { const T = t.tan[i]; let prev = null;
    for (let k = 0; k <= SEG; k++) { const a = k / SEG * Math.PI * 2, c = prof(i, a, -0.2), n = v3(t.pos[i].x - c.x, t.pos[i].y - c.y, t.pos[i].z - c.z).normalize();
      const r = [g.raw(v3(c.x + T.x * wd, c.y + T.y * wd, c.z + T.z * wd), n, col), g.raw(v3(c.x - T.x * wd, c.y - T.y * wd, c.z - T.z * wd), n, col)]; if (prev) g.quad(prev[0], r[0], r[1], prev[1]); prev = r; } }

  // ---------------------------------------------------------------- Poseidon Station on the surface
  const shaftIds = ids('shaft'), liftIds = ids('lift'), startIds = [...ids('arrival'), ...ids('home'), ...ids('start'), ...ids('intake')];
  const xzOf = list => { let mnz = 1e9, mxz = -1e9, x = 0; for (const i of list) { mnz = Math.min(mnz, t.pos[i].z); mxz = Math.max(mxz, t.pos[i].z); x += t.pos[i].x; } return { x: x / list.length, z0: mnz, z1: mxz }; };
  const hiShaft = xzOf(shaftIds.filter(i => t.pos[i].y > -45)), hiLift = xzOf(liftIds.filter(i => t.pos[i].y > -45));
  const TA = { x: hiShaft.x, z: (hiShaft.z0 + hiShaft.z1) / 2 + 12, r: (hiShaft.z1 - hiShaft.z0) / 2 + 26 }, TB = { x: hiLift.x, z: (hiLift.z0 + hiLift.z1) / 2 - 12, r: (hiLift.z1 - hiLift.z0) / 2 + 26 };
  W.holes = [[TA.x, TA.z, TA.r - 1, 0], [TB.x, TB.z, TB.r - 1, 0]]; W.towers = [TA, TB];
  // the deck: from the arrival tower to the descent tower, 1.5 m above the sea (the corridor's floor lies at 2 m)
  const deck = new Geo(), DZ0 = TB.z + TB.r - 6, DZ1 = TA.z - TA.r + 6, DX = 74;
  mat(deck, K24.steel, 3, 0.6); deck.at(0, 0, (DZ0 + DZ1) / 2).box(DX * 2, 3, DZ1 - DZ0, [0.38, 0.4, 0.42, 0]); // its slab (top at 1.5)
  mat(deck, K24.steel, 4, 0.7);
  for (let z = DZ0; z <= DZ1; z += 40) for (const x of [-DX + 6, DX - 6]) deck.at(x, -6, z, QV).cyl(4, 4, 12, 14, [0.32, 0.32, 0.3, 0]); // pontoon legs into the sea
  // painted markings on the deck (within the corridor's footprint: flat, under its floor) and edge lamps
  mat(deck, K24.light, 2); for (let z = DZ0 + 10; z < DZ1 - 10; z += 12) { deck.at(-36, 1.52, z).box(0.6, 0.04, 6, [0.9, 0.9, 0.85, 1]); deck.at(36, 1.52, z).box(0.6, 0.04, 6, [0.9, 0.9, 0.85, 1]); }
  for (let z = DZ0 + 4; z < DZ1 - 4; z += 24) for (const x of [-DX + 1, DX - 1]) { mat(deck, K24.steel, 1); deck.at(x, 2.4, z, QV).cyl(0.18, 0.18, 1.8, 6, DARK); mat(deck, K24.light, 6); deck.at(x, 3.4, z).box(0.5, 0.5, 0.5, AMBER); }
  push(deck, 'c24build', 'station', { cast: true, maxDist: 2500 });
  // the halls beside the deck (outside the corridor: |x| > 34 + room), the control tower, the cranes, the fuel tanks
  const halls = new Geo();
  const hall = (x, z, sx, sz, h, rot = 0) => { mat(halls, K24.lowrise, (x * 7 + z) % 9, 0.7, 1.5); boxY(halls, x, z, 1.5, 1.5 + h, sx, sz, rot, [0.86, 0.87, 0.84, 0]);
    mat(halls, K24.steel, 2, 0.8); const q = new Quat().setAxisAngle(0, 1, 0, rot); halls.at(x, 1.5 + h + 1.2, z, q).bbox(sx + 1, 2.4, sz + 1, 0.4, [0.3, 0.42, 0.5, 0]);
    mat(halls, K24.light, 1); halls.at(x, 1.5 + h + 2.5, z, q).box(sx * 0.9, 0.3, 0.6, CYAN); };
  hall(58, 170, 26, 60, 12); hall(-60, -160, 22, 44, 18); hall(-60, 200, 20, 40, 9);
  // grandstands along the start straight on both sides (beyond the corridor): tiers of seats in the station's colours under a
  // cantilevered roof, floodlights along its edge, the crowd's flags
  const SEATS = [[0.12, 0.45, 0.62, 0], [0.86, 0.86, 0.84, 0], [0.9, 0.62, 0.16, 0]];
  for (const side of [-1, 1]) { const z0 = -110, z1 = 110, x0 = 44;
    for (let r = 0; r < 10; r++) { const x = side * (x0 + r * 2.6 + 1.3), y = 1.5 + r * 1.3; mat(halls, K24.stone, 1, 0.8); halls.at(x, y / 2 + 0.75, (z0 + z1) / 2).box(2.6, y - 1.5 + 0.01 + 0.6, z1 - z0, [0.7, 0.71, 0.7, 0]);
      mat(halls, K24.steel, 9, 1); halls.at(x - side * 0.4, y + 0.85, (z0 + z1) / 2).box(1.2, 0.5, z1 - z0 - 2, SEATS[r % 3]); }
    const back = side * (x0 + 26 + 1), top = 1.5 + 10 * 1.3 + 9;
    mat(halls, K24.lowrise, 5, 0.8, 1.5); halls.at(back, (1.5 + top) / 2, (z0 + z1) / 2).box(2, top - 1.5, z1 - z0, [0.84, 0.85, 0.83, 0]);
    for (let z = z0; z <= z1; z += 20) { mat(halls, K24.steel, 2, 1); halls.at(back, top + 0.5, z).bbox(1.2, 1, 1.2, 0.2, WHITE); }
    const q = new Quat().setAxisAngle(0, 0, 1, side * -0.12); mat(halls, K24.steel, 3, 1); halls.at(side * (x0 + 14), top + 1.4, (z0 + z1) / 2, q).bbox(30, 0.8, z1 - z0 + 4, 0.3, [0.9, 0.9, 0.88, 0]);
    mat(halls, K24.light, 6); for (let z = z0 + 6; z < z1; z += 12) halls.at(side * (x0 + 1), top + 0.4, z).box(1.6, 0.4, 3, [3, 2.8, 2.4, 1]);
    for (let z = z0 + 10; z < z1; z += 18) { mat(halls, K24.steel, 1, 1); halls.at(back, top + 6, z, QV).cyl(0.12, 0.12, 10, 5, WHITE); mat(halls, K24.light, 1); halls.at(back + side * 1.6, top + 9.5, z).box(3, 2, 0.05, SEATS[((Math.round(z / 18) % 3) + 3) % 3].map((c, j) => j < 3 ? c * 1.6 : 1)); } }
  // moon pools at the deck's sides: submarines of the station moored in them, half out of the water
  for (const [x, z, a] of [[-60, 255, 0], [62, 255, 0], [62, -175, -0.1], [-96, 10, 0.05]]) { mat(halls, K24.steel, 6, 0.6); halls.at(x, 1, z).bbox(18, 2.2, 42, 0.5, [0.3, 0.32, 0.33, 0]); mat(halls, K24.light, 6); halls.at(x, 2.15, z).box(18.4, 0.1, 42.4, [0.3, 1.4, 1.8, 1]);
    mat(halls, K24.steel, 9, 1); halls.at(x, 0.6, z, new Quat().setAxisAngle(0, 1, 0, a)).bbox(7, 6, 30, 3, [0.92, 0.74, 0.2, 0]); mat(halls, K24.curtain, 2, 1, 0); halls.at(x, 3.8, z + 8).sphere(2, 10, 7, [0.4, 0.55, 0.6, 0.3]); }
  // control tower: a tapering stem, a glass cab, a mast
  mat(halls, K24.stone, 2, 0.8); latheY(halls, 62, 1.5, 40, [[7, 0], [6.5, 28], [5.5, 40]], 18, WHITE);
  mat(halls, K24.curtain, 4, 1, 9); latheY(halls, 62, 1.5, 40, [[5.5, 40], [9, 42], [9, 48], [6, 50]], 20, [0.5, 0.6, 0.65, 0.25]);
  mat(halls, K24.steel, 1, 1); halls.at(62, 1.5 + 50 + 14, 40, QV).cyl(0.4, 0.15, 28, 6, DARK); mat(halls, K24.light, 7); halls.at(62, 1.5 + 78.5, 40).box(1, 1, 1, [3, 0.3, 0.2, 1]);
  // cranes on the east side, tanks on the west
  for (const [x, z, a] of [[70, -10, 0.4], [68, 210, -0.3]]) { mat(halls, K24.steel, 5, 0.8); halls.at(x, 1.5 + 22, z).bbox(2.4, 44, 2.4, 0.3, YEL);
    const q = new Quat().setAxisAngle(0, 1, 0, a); halls.at(x - Math.sin(a) * 14, 1.5 + 44, z - Math.cos(a) * 14, q).bbox(1.6, 1.6, 40, 0.2, YEL); halls.at(x + Math.sin(a) * 6, 1.5 + 41, z + Math.cos(a) * 6, q).box(3, 3, 4, DARK); }
  for (const [x, z] of [[-66, -30], [-66, -8], [-72, 14]]) { mat(halls, K24.steel, 6, 0.8); latheY(halls, x, 1.5, z, [[7, 0], [7, 12], [5, 14.5], [0.1, 15]], 20, [0.88, 0.88, 0.86, 0]); }
  // radar mast with its dish, flags of the station, a helipad
  mat(halls, K24.steel, 7, 1); halls.at(-62, 1.5 + 18, -160).bbox(1.4, 36, 1.4, 0.2, WHITE); halls.at(-62, 1.5 + 37, -160, new Quat().setAxisAngle(1, 0, 0, 0.5)).cyl(5, 0.4, 2.4, 18, WHITE);
  mat(halls, K24.steel, 8, 1); halls.at(58, 1.6, -150, QV).cyl(14, 14, 0.4, 28, [0.24, 0.26, 0.28, 0]); mat(halls, K24.light, 3); halls.at(58, 1.85, -150, QV).cyl(12.5, 12.5, 0.08, 28, [1.6, 1.6, 1.5, 1]); halls.at(58, 1.9, -150, QV).cyl(11.8, 11.8, 0.1, 28, [0.24, 0.26, 0.28, 0]);
  push(halls, 'c24build', 'station', { cast: true, maxDist: 3000 });

  // ---------------------------------------------------------------- the shaft heads: drums standing in the sea, the corridor through a portal
  const tower = (T, portalZ, label) => { const g = new Geo(), gl = new Geo(), lt = new Geo(), Rr = T.r, top = 62, seg = 64;
    // which wall quads the corridor passes through: those within the portal's opening (|x| < 20, y < 40) on the side facing the deck
    const open = (a, y0, y1) => { const x = T.x + Math.cos(a) * Rr, z = T.z + Math.sin(a) * Rr; return Math.abs(x) < 21 && Math.sign(z - T.z) === Math.sign(portalZ - T.z) && y0 < 40; };
    const rows = [-40, -12, 0, 4, 12, 20, 28, 36, 44, 52, top];
    for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < seg; k++) { const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2, y0 = rows[j], y1 = rows[j + 1];
      if (open((a0 + a1) / 2, y0, y1)) continue; const glassy = y0 >= 12 && y1 <= 52 && j % 2 === 1, gg = glassy ? gl : g; mat(gg, glassy ? K24.curtain : K24.stone, glassy ? 6 : 3, 0.4, glassy ? Rr : 0);
      const c = glassy ? [0.6, 0.66, 0.68, 0.3] : STONE, pa = (a, y) => v3(T.x + Math.cos(a) * Rr, y, T.z + Math.sin(a) * Rr), na = a => v3(Math.cos(a), 0, Math.sin(a));
      gg.quad(gg.raw(pa(a0, y0), na(a0), c), gg.raw(pa(a1, y0), na(a1), c), gg.raw(pa(a1, y1), na(a1), c), gg.raw(pa(a0, y1), na(a0), c)); }
    // bands of light between the floors, the cornice, the dome, the beacon
    const pa = Math.sign(portalZ - T.z) * Math.PI / 2, gap = Math.asin(Math.min(1, 24 / Rr)); // the portal's opening (the light bands below its lintel leave it free)
    mat(lt, K24.light, 6); for (const y of [12, 28, 44]) latheY(lt, T.x, y - 0.3, T.z, [[Rr + 0.3, 0], [Rr + 0.3, 0.6]], seg, CYAN, y < 40 ? pa + gap : 0, y < 40 ? pa + 2 * Math.PI - gap : Math.PI * 2);
    mat(g, K24.stone, 4, 0.6); latheY(g, T.x, top, T.z, [[Rr + 2, 0], [Rr + 2, 3], [Rr - 1, 3.5]], seg, WHITE);
    mat(g, K24.steel, 7, 1); latheY(g, T.x, top + 3.5, T.z, Array.from({ length: 9 }, (_, k) => { const a = k / 8 * Math.PI / 2; return [(Rr - 1) * Math.cos(a), (Rr * 0.45) * Math.sin(a)]; }), seg, [0.62, 0.66, 0.68, 0]);
    mat(g, K24.steel, 2, 1); g.at(T.x, top + 3.5 + Rr * 0.45 + 12, T.z, QV).cyl(1.2, 0.3, 24, 8, WHITE); mat(lt, K24.light, 8); lt.at(T.x, top + Rr * 0.45 + 28, T.z).box(2, 2, 2, [3, 2.4, 1.4, 1]);
    // the portal: a frame round the opening, stone with a lit lintel and the station's trident sign
    mat(g, K24.stone, 5, 0.6); const pz = portalZ, s = Math.sign(pz - T.z);
    for (const x of [-20, 20]) g.at(T.x + x, 18, pz + s * 1.5).bbox(4, 40, 6, 0.6, STONE);
    g.at(T.x, 40, pz + s * 1.5).bbox(46, 6, 6, 0.6, STONE); mat(lt, K24.light, 1); lt.at(T.x, 37.4, pz + s * 4.6).box(34, 0.8, 0.2, CYAN); lt.at(T.x, 46, pz + s * 4.6).box(1, 6, 0.2, CYAN); for (const x of [-2.5, 2.5]) lt.at(T.x + x, 45, pz + s * 4.6).box(0.8, 4, 0.2, CYAN);
    push(g, 'c24build', label, { cast: true, maxDist: 3500 }); push(gl, 'c24build', label, { maxDist: 3500 }); push(lt, 'c24build', label + ' lights', { maxDist: 3500 }); };
  tower(TA, TA.z - TA.r, 'descent tower'); tower(TB, TB.z + TB.r, 'lift tower');
  // boats moored round the station and further out
  { const g = new Geo(); for (const [x, z, a, L] of [[-92, 40, 0.1, 22], [-96, 90, -0.2, 18], [96, -100, 0.3, 26], [120, 300, 1.2, 40], [-160, -260, 2.1, 30]]) { const q = new Quat().setAxisAngle(0, 1, 0, a);
      mat(g, K24.steel, 9, 0.8); g.at(x, 0.4, z, q).bbox(L * 0.28, 2.4, L, 1, WHITE); mat(g, K24.lowrise, 3, 1, 1); g.at(x - Math.sin(a) * L * 0.1, 3.2, z - Math.cos(a) * L * 0.1, q).bbox(L * 0.2, 3, L * 0.3, 0.4, WHITE); }
    push(g, 'c24build', 'boats', { maxDist: 2500 }); }

  // ---------------------------------------------------------------- the descent shaft: steel, depth rings, portholes
  const tubeIds = ids('tube'), lockIds = ids('lock'), lock2Ids = ids('lock2'), spiralIds = ids('spiral'), introIds = ids('intake');
  const shaftShell = shaftIds;
  const inTowerA = i => Math.hypot(t.pos[i].x - TA.x, t.pos[i].z - TA.z) < TA.r + 30 && t.pos[i].y > -45;
  mat(steel, K24.steel, 1, 0.3, 0, 1); shell(steel, [...introIds.filter(i => t.pos[i].z > TA.z - TA.r - 1), ...shaftShell], { col: [0.2, 0.22, 0.24, 0] });
  for (let k = 0; k < shaftShell.length; k += 4) { mat(steel, K24.steel, 2, 0.5, 0, 1); rib(steel, shaftShell[k], 1.4, 1.2, DARK); }
  mat(lights, K24.light, 2); cornerLights(lights, shaftShell, [0.5, 1.4, 1.8, 1]);
  // a glowing hoop every 25 m of depth (they flash past in the fall); the depth in amber every 100 m
  { let lastD = 1e9; for (const i of shaftShell) { const d = -t.pos[i].y; if (d < 10) continue; const band = Math.floor(d / 25); if (band === lastD) continue; lastD = band; mat(lights, K24.light, band % 4 === 0 ? 7 : 6); hoop(lights, i, band % 4 === 0 ? AMBER : CYAN, band % 4 === 0 ? 1.2 : 0.6); } }
  // portholes down the shaft's side walls: round windows on the deep (dark glass with a faint glow of the water)
  for (let k = 6; k < shaftShell.length; k += 7) { const i = shaftShell[k]; if (inTowerA(i)) continue; for (const a of [0, Math.PI]) { const c = prof(i, a, 0.1), n = v3(c.x - t.pos[i].x, c.y - t.pos[i].y, c.z - t.pos[i].z).normalize();
      const q = new Quat().fromBasis(new Vec3().crossVectors(t.tan[i], n).normalize(), t.tan[i], n); mat(steel, K24.steel, 3, 1); steel.at(c.x, c.y, c.z, q).cyl(2.2, 2.2, 0.6, 16, DARK); mat(lights, K24.light, 1); lights.at(c.x - n.x * 0.32, c.y - n.y * 0.32, c.z - n.z * 0.32, q).cyl(1.7, 1.7, 0.05, 16, [0.03, 0.22, 0.3, 1]); } }

  // ---------------------------------------------------------------- the abyssal tube: glass on steel ribs, on pylons over the sea floor
  const tubeG = [shaftIds[shaftIds.length - 1], ...tubeIds, lockIds[0]];
  shell(glass, tubeG, { col: [0.3, 0.55, 0.5, 0] });
  for (let k = 0; k < tubeG.length; k += 4) { mat(steel, K24.steel, 4, 0.4); rib(steel, tubeG[k], 1.1, 1.4, [0.3, 0.32, 0.33, 0]); }
  mat(lights, K24.light, 2); { const rows = step(tubeG, 2); let prev = null; for (const i of rows) { const c = prof(i, -Math.PI / 2, 0.2), B = t.bin[i]; const r = [lights.raw(c.clone().addScaled(B, 1.2), v3(0, 1, 0), CYAN), lights.raw(c.clone().addScaled(B, -1.2), v3(0, 1, 0), CYAN)]; if (prev) lights.quad(prev[0], r[0], r[1], prev[1]); prev = r; } } // a glowing keel strip under the floor
  for (let k = 0; k < tubeG.length; k += 9) { const i = tubeG[k], c = prof(i, -Math.PI / 2, 1), gy = W.gridH(c.x, c.z); if (c.y - gy < 3) continue; mat(steel, K24.steel, 5, 0.2); steel.at(c.x, (c.y + gy) / 2 - 1, c.z).bbox(2.6, c.y - gy + 2, 2.6, 0.4, [0.3, 0.3, 0.28, 0]); steel.at(c.x, gy + 0.5, c.z).bbox(6, 1.2, 6, 0.3, [0.28, 0.28, 0.26, 0]); }

  // ---------------------------------------------------------------- the pressure locks
  const lockFace = new Map(); // the sample where each lock's water stands: [i, wet side +1 (later samples) / -1]
  function lock(list, wetLater, name) {
    const g = new Geo(), lt = new Geo(), rows = step(list, 2), first = list[0], last = list[list.length - 1], mid = list[Math.floor(list.length / 2)];
    lockFace.set(name, [mid, wetLater ? 1 : -1]);
    // the chamber: walls, floor and roof 6 m beyond the corridor, pilasters every 12 m, a walkway at each side under the roof
    mat(g, K24.steel, 6, 0.5, 0, 1); let prev = null;
    for (const i of rows) { const w = t.w[i] + 6, h = t.h[i] + 6, cs = [[w, -h], [w, h], [-w, h], [-w, -h], [w, -h]].map(([x, y]) => P(i, x, y)), row = cs.map(p => g.raw(p, v3(0, 1, 0), [0.4, 0.41, 0.42, 0]));
      if (prev) for (let k = 0; k < 4; k++) g.quad(prev[k], row[k], row[k + 1], prev[k + 1]); prev = row; }
    for (let k = 0; k < rows.length; k += 3) { const i = rows[k], w = t.w[i], h = t.h[i], q = fq(t, i);
      for (const s of [-1, 1]) { const p = P(i, s * (w + 4.5), 0); mat(g, K24.steel, 7, 0.6, 0, 1); g.at(p.x, p.y, p.z, q).bbox(3, 2 * h + 12, 2.2, 0.4, DARK); }
      const pr = P(i, 0, h + 4.5); mat(g, K24.steel, 7, 0.6, 0, 1); g.at(pr.x, pr.y, pr.z, q).bbox(2 * w + 12, 3, 2.2, 0.4, DARK); }
    // light: a glowing bar on every pilaster, a lit strip along the floor's middle, panels of light in the roof
    for (let k = 0; k < rows.length; k += 3) { const i = rows[k], w = t.w[i], h = t.h[i], q = fq(t, i); mat(lt, K24.light, 1);
      for (const s of [-1, 1]) { const p = P(i, s * (w + 2.9), 0); lt.at(p.x, p.y, p.z, q).box(0.2, 2 * h - 4, 0.6, [0.4, 1.5, 2.1, 1]); }
      const pr = P(i, 0, h + 2.9); lt.at(pr.x, pr.y, pr.z, q).box(2 * w - 6, 0.2, 1.2, [1.6, 1.5, 1.3, 1]); }
    { let pv = null; mat(lt, K24.light, 2); for (const i of rows) { const c = P(i, 0, -t.h[i] - 5.9); const r = [lt.raw(c.clone().addScaled(t.bin[i], 0.6), t.nrm[i], [0.3, 1.2, 1.6, 1]), lt.raw(c.clone().addScaled(t.bin[i], -0.6), t.nrm[i], [0.3, 1.2, 1.6, 1])]; if (pv) lt.quad(pv[0], r[0], r[1], pv[1]); pv = r; } }
    for (const s of [-1, 1]) { let pv = null; for (const i of rows) { const c = P(i, s * (t.w[i] + 5.8), t.h[i] + 5.8); const r = [lt.raw(c.clone().addScaled(t.nrm[i], 0.4), t.nrm[i], AMBER), lt.raw(c.clone().addScaled(t.nrm[i], -0.4), t.nrm[i], AMBER)]; mat(lt, K24.light, 6); if (pv) lt.quad(pv[0], r[0], r[1], pv[1]); pv = r; } }
    // the gates at both ends: a massive frame; its two leaves slid back into the walls (their edges show, striped)
    for (const i of [first, last]) { const w = t.w[i], h = t.h[i], q = fq(t, i);
      const fr = (x, y, sx, sy) => { const p = P(i, x, y); mat(g, K24.steel, 8, 0.4); g.at(p.x, p.y, p.z, q).bbox(sx, sy, 6, 0.8, [0.3, 0.31, 0.32, 0]); };
      fr(0, h + 9, 2 * w + 30, 6); fr(0, -h - 9, 2 * w + 30, 6); fr(w + 9, 0, 6, 2 * h + 24); fr(-w - 9, 0, 6, 2 * h + 24);
      for (const s of [-1, 1]) { const p = P(i, s * (w + 3.4), 0); mat(g, K24.steel, 9, 0.6); g.at(p.x, p.y, p.z, q).bbox(4.4, 2 * h + 6, 4, 0.5, YEL); // the leaf's edge, slid back
        for (let y = -h; y < h; y += 4) { const pp = P(i, s * (w + 1.15), y + 1); mat(lt, K24.light, 0); lt.at(pp.x, pp.y, pp.z, q).box(0.2, 2, 4.2, [0.05, 0.05, 0.05, 0]); } }
      // revolving warning lamps on the frame
      for (const s of [-1, 1]) { const p = P(i, s * (w + 9), h + 13); mat(lt, K24.light, 7); lt.at(p.x, p.y, p.z, q).cyl(1.2, 1.2, 1.6, 10, AMBER); } }
    push(g, 'c24build', name, { cast: false, maxDist: 900 }); push(lt, 'c24build', name + ' lights', { maxDist: 900 });
  }
  lock(lockIds, true, 'lock alpha'); lock(lock2Ids, false, 'lock omega');
  // the tube's shell from the lock's mouth: no shell inside the lock (the chamber is its own); the outflow narrows into lock Omega's
  // the nozzles of the flood jets: a pipe's mouth in the wall at each jet's height, beside the corridor
  for (const o of (t.front && t.front.jets) || []) { const i = o.i, w = t.w[i], q = fq(t, i), p = P(i, o.side * (w + 3.5), o.y), p2 = P(i, o.side * (w + 1.2), o.y);
    mat(steel, K24.steel, 6, 0.6); steel.at(p.x, p.y, p.z, q).bbox(5, o.r * 2 + 2.6, o.r * 2 + 2.6, 0.6, [0.36, 0.37, 0.38, 0]); mat(lights, K24.light, 0); lights.at(p2.x, p2.y, p2.z, q).box(0.4, o.r * 1.6, o.r * 1.6, [0.02, 0.03, 0.03, 0]);
    const pl = P(i, o.side * (w + 1.3), o.y + o.r + 1.6); mat(lights, K24.light, 6); lights.at(pl.x, pl.y, pl.z, q).box(0.3, 0.5, 3, AMBER); }

  // ---------------------------------------------------------------- the glass spiral round the Lighthouse of Atlantis, and the lift
  const helix = spiralIds.filter(i => Math.abs(t.kLat[i]) > 1e-3);
  let hx = 0, hz = 0; for (const i of helix) { hx += t.pos[i].x; hz += t.pos[i].z; } hx /= helix.length; hz /= helix.length; W.lighthouse = { x: hx, z: hz };
  const spiralG = [...lock2Ids.slice(-1), ...spiralIds];
  shell(glass, spiralG, { col: [0.3, 0.55, 0.5, 0] });
  for (let k = 0; k < spiralG.length; k += 4) { mat(steel, K24.steel, 4, 0.4); rib(steel, spiralG[k], 1.0, 1.2, WHITE); }
  mat(lights, K24.light, 2); cornerLights(lights, spiralG, [1.6, 1.25, 0.7, 1], 2);
  // struts from the spiral's inside (toward the lighthouse) to the tower
  const LR = 46;
  for (let k = 0; k < helix.length; k += 12) { const i = helix[k], c = prof(i, 0, 1), d = v3(hx - c.x, 0, hz - c.z), L = d.len() - LR; if (L < 4) continue; d.normalize();
    const mid = c.clone().addScaled(d, L / 2), q = new Quat().fromBasis(new Vec3().crossVectors(v3(0, 1, 0), d).normalize(), v3(0, 1, 0), d); mat(steel, K24.steel, 5, 0.5); steel.at(mid.x, mid.y, mid.z, q).bbox(1.6, 1.6, L, 0.3, WHITE); }
  // the lighthouse: a white stone tower from the sea floor almost to the surface, banded with light, its lantern high up
  { const g = new Geo(), lt = new Geo(), y0 = W.gridH(hx, hz) - 2, y1 = -34;
    mat(g, K24.stone, 6, 0.3); latheY(g, hx, y0, hz, [[LR + 14, 0], [LR + 12, 14], [LR, 22], [LR, y1 - y0 - 30], [LR - 6, y1 - y0 - 24], [LR - 8, y1 - y0]], 48, [0.86, 0.86, 0.82, 0]);
    mat(lt, K24.light, 6); for (let y = -560; y < y1 - 40; y += 30) latheY(lt, hx, y, hz, [[LR + 0.4, 0], [LR + 0.4, 1.2]], 48, [0.6, 1.8, 2.4, 1]);
    mat(lt, K24.light, 8); latheY(lt, hx, y1, hz, [[LR - 9, 0], [LR - 9, 14], [0, 26]], 32, [3, 2.6, 1.8, 1]);
    push(g, 'c24build', 'lighthouse', { cast: true, maxDist: 2000 }); push(lt, 'c24build', 'lighthouse lights', { maxDist: 2500 }); }
  // the lift: glass, in a lattice of steel (diagonal braces round the outside), up into the lift tower
  const liftG = liftIds.filter(i => !(Math.hypot(t.pos[i].x - TB.x, t.pos[i].z - TB.z) > TB.r + 2 && t.pos[i].y > -1)), liftAll = [...liftG, ...ids('arrival').filter(i => Math.hypot(t.pos[i].x - TB.x, t.pos[i].z - TB.z) < TB.r - 1)];
  shell(glass, liftAll, { col: [0.32, 0.5, 0.55, 0] });
  for (let k = 0; k < liftAll.length; k += 3) { mat(steel, K24.steel, 5, 0.5); rib(steel, liftAll[k], 0.9, 0.9, [0.85, 0.86, 0.84, 0]); }
  { let prev = null; for (let k = 0; k < liftAll.length; k += 3) { const i = liftAll[k], pts = []; for (let j = 0; j < 8; j++) pts.push(prof(i, j / 8 * Math.PI * 2 + (k % 6 ? 0 : Math.PI / 8), 2.6));
      if (prev) for (let j = 0; j < 8; j++) { const a = prev[j], b = pts[(j + 1) % 8], d = b.clone().sub(a), L = d.len(), m = a.clone().add(b).scale(0.5); d.normalize(); const up = Math.abs(d.y) > 0.9 ? v3(1, 0, 0) : v3(0, 1, 0), x = new Vec3().crossVectors(up, d).normalize(), y = new Vec3().crossVectors(d, x);
        mat(steel, K24.steel, 5, 0.6); steel.at(m.x, m.y, m.z, new Quat().fromBasis(x, y, d)).bbox(0.5, 0.5, L, 0.1, [0.6, 0.62, 0.6, 0]); }
      prev = pts; } }
  mat(lights, K24.light, 2); cornerLights(lights, liftAll, [2.2, 2, 1.6, 1], 2);
  { let lastD = 1e9; for (const i of liftG) { const d = -t.pos[i].y; if (d < 10) continue; const band = Math.floor(d / 25); if (band === lastD) continue; lastD = band; mat(lights, K24.light, 7); hoop(lights, i, WARM, 0.5); } }

  push(steel, 'c24build', 'tubes', { cast: false, maxDist: 1400 }); push(lights, 'c24build', 'tube lights', { maxDist: 1600 });
  push(glass, 'c24glass', 'tube glass', { blend: 'normal', maxDist: 1400 });

  // ---------------------------------------------------------------- the water's face in each lock, the flood jets
  const faces = [];
  for (const [name, [i, side]] of lockFace) { const g = new Geo(), w = t.w[i] + 6, h = t.h[i] + 6, q = fq(t, i), p = t.pos[i];
    g.M = [0, 0, 0, 0]; const n = 14; for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) g.v(-w + 2 * w * a / n, -h + 2 * h * b / n, 0, 0, 0, 1, [0.5, 0.8, 1, 0.5]);
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const k = a * (n + 1) + b; g.quad(k, k + n + 1, k + n + 2, k + 1); }
    const it = { mesh: gfx.mesh(g.build()), prog: 'c24jet', pos: p.clone(), quat: q, scale: 1, blend: 'add', uniforms: { uJetI: 0.22 }, visible: true, maxDist: 600, tag: 'water face' }; items.push(it); faces.push({ it, i, side }); }
  const jetMesh = (() => { const g = new Geo(); g.M = [0, 0, 0, 0]; g.at(0, 0, 0.5, null).cyl(1, 1, 1, 18, [1, 1, 1, 1], false); return gfx.mesh(g.build()); })();
  const jets = ((t.front && t.front.jets) || []).map(o => { const it = { mesh: jetMesh, prog: 'c24jet', pos: new Vec3(), quat: new Quat(), sx: o.r, sy: o.r, sz: 1, blend: 'add', uniforms: { uJetI: 1.1 }, visible: false, maxDist: 500, tag: 'flood jet' }; items.push(it);
    return { o, it, last: -1 }; });
  return {
    update(dt, time, fx, cam, race, sfx, under, wet) {
      const inRace = race && race.state === 'racing', rt = inRace ? race.time : time;
      for (const j of jets) { const o = j.o, s = inRace ? jetAt(t, o, rt) : { state: 0 }; j.it.visible = false;
        if (s.state === 2) { // the water fills x0..x1 of the cross-section: a turbulent cylinder from the nozzle across
          const a = Math.min(s.x0, s.x1), b = Math.max(s.x0, s.x1); if (b - a < 0.5) continue; const pa = P(o.i, o.side > 0 ? b : a, o.y), dir = t.bin[o.i].clone().scale(-o.side);
          j.it.visible = true; j.it.pos.copy(pa); j.it.sz = b - a; j.it.quat.fromBasis(new Vec3().crossVectors(t.nrm[o.i], dir).normalize(), t.nrm[o.i], dir);
          if (fx && Math.random() < dt * 30) { const e = P(o.i, o.side > 0 ? a : b, o.y); fx.spawn(e.x, e.y, e.z, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 0.8, 0.8, 3.5, 0.75, 0.88, 1, 0.5, false, 1.4); }
          const cyc = Math.floor((rt + o.phase) / o.period); if (cyc !== j.last) { j.last = cyc; if (cam && cam.pos.dist(pa) < 400) sfx.push({ kind: 'splash', pos: pa.clone(), k: 0.8 }); } }
        else if (s.state === 1 && fx && Math.random() < dt * 12 * s.k) { const e = P(o.i, o.side * (t.w[o.i] + 1), o.y); fx.spawn(e.x, e.y, e.z, -o.side * t.bin[o.i].x * 3, 1.5, -o.side * t.bin[o.i].z * 3, 0.6, 0.3, 1.2, 0.8, 0.9, 1, 0.6, false, 1); } }
      // the water's face shimmers; spray and bubbles where a ship breaks through it
      if (fx && race) for (const f of faces) for (const r of race.racers) { if (r.wrecked || Math.abs(r.ti - f.i) > 1) continue; if (Math.random() < 0.6) { const p = r.ship.pos; for (let k = 0; k < 4; k++) fx.spawn(p.x, p.y, p.z, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, 0.9, 0.6, 3, 0.8, 0.92, 1, 0.55, false, 2); } }
    } };
}
