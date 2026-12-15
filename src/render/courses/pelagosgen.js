// GALACTIC RUSH V15 — the ocean world Battle Royale's Pelagos arena is fought over (src/br/arena.js collides with it,
// src/br/view.js draws it; the race's Pelagos scene does not use it and is unchanged). The race shows the course's own
// installations beside the corridor; the arena shows the whole extraction field and sea city around them, out to the
// horizon: clusters of offshore platforms on tubular jackets joined by truss bridges (drilling rigs with derricks, flare
// booms and cranes, process plants with tank rows and flare stacks, research stations with domes, accommodation
// platforms with helidecks on their roofs, compression hubs), habitat towers on concrete caissons with sky bridges,
// tankers moored at loading buoys and all swung into the wind, wind turbines parked in the storm, wave energy farms,
// rocky islets, a harbour on the course's island (a pier on piles, quay cranes, warehouses, a breakwater, a tanker
// alongside), navigation buoys, and farther installations in the haze.
// As in foundrygen.js, every module is built once (here in metres at a reference size, then brought to unit space:
// footprint -0.5..0.5, base 0, top 1) at two levels of detail and placed with a position, a turn about the vertical
// axis and a scale per axis; the renderer draws one instanced set per module (its lamps in a second set) and the arena
// collides with the very same triangles (full level). The islets are meshes of their own, drawn and collided alike.
// Everything here is a pure function of the course, the field and the race's own scenery: no renderer state, no clock,
// no Math.random.
import { Vec3, Quat, mat4, makeRng } from '../../math.js';
import { InstanceSet } from '../lod.js';
import { Geo, QX, QY, QZ, DET } from '../geo.js';
import { truss, fbm2, ridged2 } from './v9kit.js';
import { bar, pipe, railing, ladder, stair, lattice } from './v11kit.js';

export const SEA = 0;
export const SEA_TOP = 2.0; // the sea as the AI pilots and their navigation grid keep clear of it (a plane: the swell's crests rise above it at about 2.5 % of places and times); the ships and bolts meet the swell itself (swell(), below)
const STEEL = [[0.36, 0.37, 0.39, 0], [0.3, 0.31, 0.33, 0], [0.42, 0.4, 0.37, 0], [0.26, 0.27, 0.29, 0]];
const PAINT = [[0.78, 0.36, 0.12, 0], [0.82, 0.68, 0.16, 0], [0.86, 0.86, 0.84, 0], [0.18, 0.36, 0.52, 0], [0.62, 0.16, 0.12, 0]];
const CONT = [[0.6, 0.22, 0.1, 0], [0.14, 0.3, 0.46, 0], [0.62, 0.5, 0.16, 0], [0.42, 0.44, 0.42, 0], [0.7, 0.7, 0.66, 0], [0.22, 0.36, 0.24, 0]];
const LAMP = [1, 0.82, 0.55, 1], RED = [1, 0.12, 0.08, 1], GRN = [0.2, 1, 0.35, 1], CYAN = [0.4, 0.9, 1, 1], WIN = [0.55, 0.8, 1, 1];
const LEGC = [0.42, 0.4, 0.36, 0], SPLASH = [0.62, 0.32, 0.12, 0], YEL = [0.8, 0.64, 0.14, 0], GRATE = [0.3, 0.31, 0.32, 0], DARKWIN = [0.05, 0.06, 0.07, 0];
const CONC = [0.46, 0.46, 0.44, 0], WHITE = [0.84, 0.85, 0.84, 0], HULL = [0.16, 0.18, 0.21, 0], HULLR = [0.46, 0.12, 0.09, 0], BOOT = [0.06, 0.06, 0.07, 0], TDECK = [0.3, 0.35, 0.31, 0];
const v3 = (x, y, z) => new Vec3(x, y, z);
const B = (g, x0, x1, y0, y1, z0, z1, c, q) => g.at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, q || null).box(x1 - x0, y1 - y0, z1 - z0, c);
const CY = (g, x, z, r0, r1, y0, y1, seg, c, caps = true) => g.at(x, (y0 + y1) / 2, z, QX(-90)).cyl(r0, r1, y1 - y0, seg, c, caps);
const REV = (g, x, z, prof, seg, c) => g.at(x, 0, z, QX(-90)).lathe(prof, seg, c);
const st = (g, m = 0.5, r = 0.6) => g.mat(m, r, 1, 0), lt = (g, k = 4) => g.mat(0, 0.4, k, 0);

// The module library. ref: the size in metres the builder works in [w, h, d]; s: [w0, w1, d0, d1, h0, h1] for the layout
// (fixed sizes given where a module must keep its proportions); prog: 'sea' (reaches the swell: the splash zone and foam
// shader), 'wet' (above it) or 'city' (a facade); b(g, L): the module in metres, base at y 0, footprint centred, L = lite.
export const PMOD = {
  legLow: { ref: [5, 22, 5], prog: 'sea', b: (g, L) => { // a jacket leg from 12 m under the sea to 10 m above it, with its splash collar
    st(g, 0.5, 0.55); CY(g, 0, 0, 2.5, 2.5, 0, 22, L ? 10 : 20, LEGC, false); CY(g, 0, 0, 3.4, 3.4, 11, 17, L ? 10 : 20, SPLASH);
    if (!L) for (const y of [19, 21.3]) CY(g, 0, 0, 2.66, 2.66, y - 0.3, y + 0.3, 20, LEGC, false); } },
  legUp: { ref: [5, 30, 5], prog: 'wet', b: (g, L) => { // the leg on up to the deck, stiffening rings and a flange under the deck
    st(g, 0.5, 0.55); CY(g, 0, 0, 2.5, 2.4, 0, 30, L ? 10 : 20, LEGC, false); CY(g, 0, 0, 3.1, 3.1, 28.8, 30, L ? 10 : 20, STEEL[3]);
    if (!L) for (let y = 4; y < 28; y += 7) CY(g, 0, 0, 2.6, 2.6, y - 0.3, y + 0.3, 20, LEGC, false); } },
  brace: { ref: [40, 18, 1.4], prog: 'wet', b: (g, L) => { // a face of the jacket between two legs: two horizontals and an X
    const sg = L ? 6 : 10; for (const y of [0.7, 17.3]) pipe(g, v3(-20, y, 0), v3(20, y, 0), 0.7, STEEL[1], sg);
    pipe(g, v3(-20, 0.7, 0), v3(20, 17.3, 0), 0.55, STEEL[1], sg); pipe(g, v3(20, 0.7, 0), v3(-20, 17.3, 0), 0.55, STEEL[1], sg); } },
  deck: { ref: [80, 10, 60], prog: 'wet', b: (g, L) => { // the cellar deck, the girder frame and the main deck with its edge lamps and railings
    st(g, 0.55, 0.6); g.at(0, 8.5, 0).bbox(80, 3, 60, 0.6, STEEL[0]); B(g, -40.1, 40.1, 7, 7.5, -30.1, 30.1, STEEL[3]);
    B(g, -36, 36, 0, 1.2, -26, 26, GRATE); for (const s of [-1, 1]) { B(g, -36, 36, 0, 1.6, s * 26 - 0.6, s * 26 + 0.6, STEEL[3]); B(g, s * 36 - 0.6, s * 36 + 0.6, 0, 1.6, -26, 26, STEEL[3]); }
    const n = L ? 3 : 8; for (let k = 0; k <= n; k++) { const x = -36 + 72 * k / n; for (const s of [-1, 1]) B(g, x - 0.4, x + 0.4, 1.2, 7, s * 26 - 0.4, s * 26 + 0.4, STEEL[1]); }
    for (let k = 0; k <= (L ? 2 : 6); k++) { const z = -26 + 52 * k / (L ? 2 : 6); for (const s of [-1, 1]) B(g, s * 36 - 0.4, s * 36 + 0.4, 1.2, 7, z - 0.4, z + 0.4, STEEL[1]); }
    if (!L) { for (let k = 0; k < 8; k++) { const x = -36 + 72 * k / 8; for (const s of [-1, 1]) bar(g, v3(x, 1.4, s * 26), v3(x + 9, 6.8, s * 26), 0.35, 0.35, STEEL[1]); }
      railing(g, [v3(-39.6, 10, -29.6), v3(39.6, 10, -29.6), v3(39.6, 10, 29.6), v3(-39.6, 10, 29.6)], 1.1, 2.4, YEL, true); railing(g, [v3(-35.6, 1.2, -25.6), v3(35.6, 1.2, -25.6), v3(35.6, 1.2, 25.6), v3(-35.6, 1.2, 25.6)], 1.05, 2.6, YEL, true);
      stair(g, v3(-33, 1.2, 24), v3(-25, 10, 24), 1.2, YEL); }
    lt(g, 3); for (let k = 0; k < (L ? 6 : 14); k++) { const x = -38 + 76 * (k + 0.5) / (L ? 6 : 14); for (const s of [-1, 1]) B(g, x - 0.3, x + 0.3, 6.6, 7, s * 30.15 - 0.3, s * 30.15 + 0.3, LAMP); } } },
  accom: { ref: [26, 16, 20], prog: 'wet', b: (g, L) => { // accommodation: a block with rows of windows (some lit), plant and a railing on the roof
    st(g, 0.35, 0.6); g.at(0, 8, 0).bbox(26, 16, 20, 0.4, WHITE);
    for (let f = 0; f < 4; f++) for (const s of [-1, 1]) for (let k = 0; k < (L ? 4 : 9); k++) { const nW = L ? 4 : 9, x = -13 + 26 * (k + 0.5) / nW, y = 2.2 + f * 4, on = (k * 7 + f * 3 + (s > 0 ? 2 : 0)) % 5 < 3;
      if (on) { lt(g, 3); B(g, x - (L ? 2.2 : 0.8), x + (L ? 2.2 : 0.8), y - 0.55, y + 0.55, s * 10.06 - 0.06, s * 10.06 + 0.06, (k + f) % 4 ? LAMP : WIN); } else { g.mat(0.2, 0.12, 1, 0); B(g, x - (L ? 2.2 : 0.8), x + (L ? 2.2 : 0.8), y - 0.55, y + 0.55, s * 10.06 - 0.06, s * 10.06 + 0.06, DARKWIN); } }
    for (let f = 0; f < 4; f++) for (const s of [-1, 1]) for (let k = 0; k < (L ? 3 : 7); k++) { const nW = L ? 3 : 7, z = -10 + 20 * (k + 0.5) / nW, y = 2.2 + f * 4, on = (k * 5 + f * 3 + (s > 0 ? 1 : 3)) % 5 < 3, hw = L ? 2.6 : 0.8;
      if (on) { lt(g, 3); B(g, s * 13.06 - 0.06, s * 13.06 + 0.06, y - 0.55, y + 0.55, z - hw, z + hw, (k + f) % 4 ? LAMP : WIN); } else { g.mat(0.2, 0.12, 1, 0); B(g, s * 13.06 - 0.06, s * 13.06 + 0.06, y - 0.55, y + 0.55, z - hw, z + hw, DARKWIN); } }
    st(g, 0.5, 0.6); if (!L) { for (const [x, z, w, d] of [[-7, -4, 4, 3], [4, 3, 5, 4], [9, -5, 3, 3]]) g.at(x, 17.1, z).bbox(w, 2.2, d, 0.2, STEEL[2]); CY(g, 7, -6, 0.45, 0.45, 16, 21, 8, STEEL[0]);
      railing(g, [v3(-12.7, 16, -9.7), v3(12.7, 16, -9.7), v3(12.7, 16, 9.7), v3(-12.7, 16, 9.7)], 1, 2.5, YEL, true); B(g, -14, -13, 0, 2.6, -1, 1, STEEL[3]); } } },
  process: { ref: [18, 12, 14], prog: 'wet', b: (g, L) => { // a process module: a framed box with louvres, pipework down its sides, fans on the roof
    st(g, 0.6, 0.5); g.at(0, 6, 0).bbox(18, 12, 14, 0.3, STEEL[0]);
    for (const s of [-1, 1]) for (let k = 0; k < (L ? 2 : 5); k++) { const x = -9 + 18 * (k + 0.5) / (L ? 2 : 5); B(g, x - 1.2, x + 1.2, 3, 9, s * 7.03 - 0.05, s * 7.03 + 0.05, STEEL[3]); }
    if (!L) { for (const [y, r, c] of [[3, 0.5, PAINT[1]], [4.4, 0.4, STEEL[2]], [5.6, 0.6, PAINT[3]]]) pipe(g, v3(-9.6, y, 7.7), v3(9.6, y, 7.7), r, c, 8);
      for (const x of [-4.5, 4.5]) { CY(g, x, 0, 2.2, 2.2, 12, 12.9, 16, STEEL[3]); CY(g, x, 0, 2.3, 2.3, 12.9, 13.1, 16, STEEL[2], false); } ladder(g, v3(9.2, 0, -5), v3(9.2, 12, -5), 0.7, v3(0, 0, 1), YEL); } } },
  tank: { ref: [9, 16, 9], prog: 'wet', b: (g, L) => { // a vertical storage tank with a domed roof, bands and a ladder
    const sg = L ? 10 : 20; st(g, 0.5, 0.5); CY(g, 0, 0, 4.5, 4.5, 0, 14, sg, [0.72, 0.72, 0.7, 0]); REV(g, 0, 0, [[4.5, 14], [3.8, 15.2], [2, 15.85], [0.01, 16]], sg, [0.66, 0.66, 0.64, 0]);
    if (!L) { for (const y of [4.5, 9.5]) CY(g, 0, 0, 4.58, 4.58, y - 0.2, y + 0.2, sg, [0.58, 0.58, 0.56, 0], false); ladder(g, v3(4.75, 0, 0), v3(4.75, 14.5, 0), 0.7, v3(0, 0, 1), YEL); }
    lt(g, 3); B(g, -0.3, 0.3, 15.9, 16.4, -0.3, 0.3, LAMP); } },
  sphtank: { ref: [12, 14, 12], prog: 'wet', b: (g, L) => { // a spherical gas tank on legs with an equator ring and a stair
    st(g, 0.5, 0.5); g.at(0, 8, 0).sphere(6, L ? 12 : 22, L ? 8 : 14, [0.82, 0.82, 0.8, 0]);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; CY(g, Math.cos(a) * 5.4, Math.sin(a) * 5.4, 0.35, 0.35, 0, 8, 8, STEEL[1]); }
    if (!L) { g.at(0, 8, 0, QX(90)).torus(6.05, 0.18, 32, 4, STEEL[2]); stair(g, v3(-7.5, 0, -3), v3(-6, 8, 3), 1, YEL); } } },
  derrick: { ref: [16, 74, 16], prog: 'wet', b: (g, L) => { // the drilling derrick: drill floor, a tapered four-legged tower, battens and X-bracing, crown block, racked pipe
    st(g, 0.55, 0.5); g.at(0, 2, 0).bbox(16, 4, 16, 0.3, STEEL[3]); const DC = [0.75, 0.62, 0.18, 0], H = 70, DP = (k, u) => { const w = 6 - 4 * u; return v3((k & 1 ? 1 : -1) * w, 4 + H * u, (k & 2 ? 1 : -1) * w); };
    for (let k = 0; k < 4; k++) bar(g, DP(k, 0), DP(k, 1), 0.7, 0.7, DC); const order = [0, 1, 3, 2];
    for (let j = 0; j < (L ? 3 : 10); j++) { const n = L ? 3 : 10, u0 = j / n, u1 = (j + 1) / n; for (let e = 0; e < 4; e++) { const A = order[e], Bk = order[(e + 1) % 4]; bar(g, DP(A, u1), DP(Bk, u1), 0.35, 0.35, DC); if (!L) bar(g, DP(A, u0), DP(Bk, u1), 0.25, 0.25, DC); } }
    g.at(0, 75.5, 0).bbox(5, 3, 5, 0.3, STEEL[2]);
    if (!L) { B(g, -3.25, 3.25, 42.3, 42.6, -3.25, 3.25, GRATE); for (let k = 0; k < 14; k++) g.at(4 + (k % 7) * 0.7, 4.7 + Math.floor(k / 7) * 0.7, 0).cyl(0.3, 0.3, 14, 6, [0.4, 0.38, 0.35, 0], true); B(g, -0.8, 0.8, 50, 53, -0.8, 0.8, STEEL[1]); }
    lt(g, 4); B(g, -0.7, 0.7, 77, 78.4, -0.7, 0.7, RED); } },
  flarestack: { ref: [8, 52, 8], prog: 'wet', b: (g, L) => { // a flare stack: a tall tube with rings, a dark tip (the flame is an effect)
    st(g, 0.5, 0.55); CY(g, 0, 0, 3, 2.5, 0, 50, L ? 8 : 14, [0.35, 0.35, 0.36, 0], false); CY(g, 0, 0, 2.6, 2.6, 49.4, 51, L ? 8 : 14, [0.1, 0.09, 0.08, 0]);
    if (!L) for (let y = 8; y < 46; y += 9) g.at(0, y, 0, QX(90)).torus(3.05 - y * 0.01, 0.25, 20, 4, STEEL[3]); } },
  flareboom: { ref: [60, 34, 8], prog: 'wet', b: (g, L) => { // a flare boom out over the sea, its burner at the tip (the flame is an effect)
    st(g, 0.6, 0.5); if (L) bar(g, v3(-30, 2, 0), v3(29, 31, 0), 3.2, 3.2, [0.5, 0.5, 0.52, 0]); else truss(g, v3(-30, 2, 0), v3(29, 31, 0), 4, 6, [0.5, 0.5, 0.52, 0]);
    CY(g, 30, 0, 0.9, 1.1, 30, 33, 10, [0.12, 0.11, 0.1, 0]); } },
  crane: { ref: [10, 34, 10], prog: 'wet', b: (g, L) => { // a pedestal crane: pedestal, cab, a lattice boom out over the deck's edge, its hook on the wire
    st(g, 0.5, 0.6); CY(g, 0, 0, 2, 2, 0, 18, L ? 8 : 14, PAINT[1]); g.at(2.5, 20, 0).bbox(5, 3.2, 3.6, 0.3, PAINT[1]); g.at(0, 18.6, 0, QX(90)).cyl(2.6, 2.6, 1.2, 14, STEEL[3]);
    const tip = v3(30, 31, 0); if (L) bar(g, v3(0, 18.6, 0), tip, 2.4, 2.4, PAINT[1]); else truss(g, v3(0, 18.6, 0), tip, 2.4, 4, PAINT[1]);
    if (!L) { pipe(g, tip, v3(30, 13, 0), 0.06, STEEL[3], 4); B(g, 29.6, 30.4, 11.8, 13, -0.4, 0.4, PAINT[0]); pipe(g, v3(0, 26, 0), tip, 0.12, STEEL[2], 4); CY(g, 0, 0, 0.5, 0.5, 18, 26, 6, PAINT[1]); }
    lt(g, 3); B(g, 4.9, 5.05, 19.7, 21, -1.2, 1.2, [0.6, 0.75, 0.85, 1]); B(g, 29.5, 30.5, 31.6, 32.6, -0.5, 0.5, RED); } },
  helideck: { ref: [26, 7, 26], prog: 'wet', b: (g, L) => { // a helideck on its support frame: the octagonal deck, an aiming circle, the H, a lit perimeter, the safety net
    st(g, 0.55, 0.6); for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) bar(g, v3(x * 0.6, 0, z * 0.6), v3(x, 5.4, z), 0.7, 0.7, STEEL[1]);
    g.at(0, 5.8, 0, QX(-90)).cyl(13, 13, 0.8, 8, [0.22, 0.24, 0.26, 0]); B(g, -13.6, -13, 5.5, 6.1, -5, 5, STEEL[3]);
    g.mat(0.4, 0.7, 1, 0); g.at(0, 6.22, 0, QX(90)).torus(6.2, 0.35, L ? 16 : 32, 3, [0.9, 0.75, 0.15, 0]);
    for (const [x, z, w, d] of [[-1.6, 0, 0.7, 5], [1.6, 0, 0.7, 5], [0, 0, 3.2, 0.7]]) B(g, x - w / 2, x + w / 2, 6.2, 6.26, z - d / 2, z + d / 2, [0.9, 0.9, 0.88, 0]);
    if (!L) { st(g, 0.4, 0.7); for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * Math.PI * 2; g.at(Math.cos(a) * 13.6, 5.55, Math.sin(a) * 13.6, QY(-a * 180 / Math.PI)).box(1.4, 0.12, 10.2, GRATE); } }
    lt(g, 3); g.at(0, 6.3, 0, QX(90)).torus(12.4, 0.18, L ? 16 : 40, 4, GRN); } },
  mast: { ref: [6, 64, 6], prog: 'wet', b: (g, L) => { // a lattice communications mast with dishes, an antenna and a red beacon
    if (L) { st(g, 0.5, 0.5); CY(g, 0, 0, 1.4, 0.6, 0, 58, 6, [0.85, 0.85, 0.85, 0]); } else { st(g, 0.5, 0.5); lattice(g, v3(0, 0, 0), 58, 3.2, [0.85, 0.85, 0.85, 0], 0.35, 4);
      for (const [hh, ang] of [[28, 0.6], [40, 2.4]]) g.at(Math.cos(ang) * 2, hh, Math.sin(ang) * 2, QY(-ang * 57.3 + 90).multiply(QX(-10))).lathe([[0.2, -0.6], [1.4, -0.2], [2.2, 0.5]], 16, [0.88, 0.88, 0.86, 0]); }
    pipe(g, v3(0, 58, 0), v3(0, 63, 0), 0.12, STEEL[2], 4); lt(g, 4); B(g, -0.6, 0.6, 60.4, 61.6, -0.6, 0.6, RED); } },
  dome: { ref: [22, 15, 22], prog: 'wet', b: (g, L) => { // a research dome with ribs, a ring of lit ports and a hatch on top
    g.mat(0.2, 0.25, 1, 0); REV(g, 0, 0, [[11, 0], [10.6, 3.3], [8.3, 7.5], [4.4, 10.1], [0.2, 11]], L ? 12 : 24, [0.82, 0.84, 0.86, 0]);
    if (!L) { for (const [y, r] of [[3.3, 10.65], [6.8, 8.9]]) g.at(0, y, 0, QX(90)).torus(r, 0.18, 32, 4, [0.6, 0.62, 0.64, 0]); st(g); CY(g, 0, 0, 1.2, 1.2, 10.6, 12.2, 10, STEEL[2]); }
    lt(g, 3); for (let m = 0; m < 6; m++) { const a = m / 6 * Math.PI * 2; B(g, Math.cos(a) * 10.6 - 0.8, Math.cos(a) * 10.6 + 0.8, 1.25, 1.95, Math.sin(a) * 10.6 - 0.8, Math.sin(a) * 10.6 + 0.8, WIN); } } },
  containers: { ref: [12, 6, 14], prog: 'wet', b: (g) => { // containers stacked one or two high in faded liveries
    g.mat(0.35, 0.6, 1, 16); for (let k = 0; k < 4; k++) { const x = -3 + (k % 2) * 5.6 + (k % 2 ? 0.2 : -0.2), z = -3.5 + Math.floor(k / 2) * 7, hh = (k * 5 + 1) % 3 ? 2 : 1;
      for (let m = 0; m < hh; m++) B(g, x - 1.22, x + 1.22, m * 2.6 + 0.02, m * 2.6 + 2.58, z - 3.05, z + 3.05, CONT[(k * 5 + m * 3) % CONT.length]); } } },
  turbhouse: { ref: [20, 13, 12], prog: 'wet', b: (g, L) => { // a gas turbine house with louvres and three exhaust stacks with silencers
    st(g, 0.5, 0.6); g.at(0, 6.5, 0).bbox(20, 13, 12, 0.3, [0.52, 0.54, 0.52, 0]);
    for (const x of [-6, 0, 6]) { CY(g, x, 0, 1.3, 1.2, 13, 23, L ? 8 : 12, STEEL[3]); if (!L) g.at(x, 16, 0).bbox(3.6, 3.4, 3.6, 0.2, STEEL[0]); }
    if (!L) for (const s of [-1, 1]) for (let k = 0; k < 6; k++) B(g, -9 + k * 3.4, -7.4 + k * 3.4, 2, 9, s * 6.03 - 0.05, s * 6.03 + 0.05, STEEL[3]);
    lt(g, 3); B(g, -0.4, 0.4, 11, 11.6, 6.03, 6.15, LAMP); } },
  bridge: { ref: [9, 9, 60], prog: 'wet', b: (g, L) => { // a truss bridge along z: four chords, battens and diagonals, a walkway inside, lamps along its top
    st(g, 0.6, 0.5); const C = [[-4.1, 0.4], [4.1, 0.4], [4.1, 8.6], [-4.1, 8.6]], SC = [0.36, 0.35, 0.34, 0];
    for (const [x, y] of C) B(g, x - 0.4, x + 0.4, y - 0.4, y + 0.4, -30, 30, SC); B(g, -3.6, 3.6, 0.5, 0.8, -30, 30, GRATE);
    const n = L ? 3 : 8; for (let k = 0; k <= n; k++) { const z = -30 + 60 * k / n; for (const x of [-4.1, 4.1]) B(g, x - 0.3, x + 0.3, 0.4, 8.6, z - 0.3, z + 0.3, SC); B(g, -4.1, 4.1, 8.3, 8.9, z - 0.3, z + 0.3, SC);
      if (!L && k < n) { const z2 = -30 + 60 * (k + 1) / n; for (const x of [-4.1, 4.1]) bar(g, v3(x, k % 2 ? 0.4 : 8.6, z), v3(x, k % 2 ? 8.6 : 0.4, z2), 0.3, 0.3, SC); bar(g, v3(-4.1, 8.6, z), v3(4.1, 8.6, z2), 0.25, 0.25, SC); } }
    if (!L) for (const x of [-3.4, 3.4]) bar(g, v3(x, 1.9, -30), v3(x, 1.9, 30), 0.07, 0.07, YEL);
    lt(g, 3); for (let k = 0; k < (L ? 4 : 10); k++) { const z = -30 + 60 * (k + 0.5) / (L ? 4 : 10); B(g, -0.25, 0.25, 8.0, 8.25, z - 1, z + 1, LAMP); } } },
  caisson: { ref: [48, 26, 48], prog: 'sea', b: (g, L) => { // a habitat tower's concrete caisson from 10 m under the sea, its fender ring, boat landing and lit rim
    g.mat(0, 0.85, 1, 0); CY(g, 0, 0, 24, 22.5, 0, 26, L ? 16 : 40, CONC); st(g, 0.4, 0.7); CY(g, 0, 0, 24.6, 24.4, 9.4, 12.4, L ? 16 : 40, [0.08, 0.08, 0.08, 0]);
    if (!L) { B(g, 21, 27, 11.2, 11.6, -4, 4, GRATE); railing(g, [v3(27, 11.6, -4), v3(27, 11.6, 4)], 1, 2, YEL); stair(g, v3(23, 11.6, -3.5), v3(23, 26, 3.6), 1.2, YEL);
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; B(g, Math.cos(a) * 24.75 - 0.5, Math.cos(a) * 24.75 + 0.5, 8, 14, Math.sin(a) * 24.75 - 0.5, Math.sin(a) * 24.75 + 0.5, [0.05, 0.05, 0.05, 0]); } }
    lt(g, 3); for (let k = 0; k < (L ? 8 : 20); k++) { const a = k / (L ? 8 : 20) * Math.PI * 2; B(g, Math.cos(a) * 22.6 - 0.4, Math.cos(a) * 22.6 + 0.4, 25.6, 26.2, Math.sin(a) * 22.6 - 0.4, Math.sin(a) * 22.6 + 0.4, LAMP); } } },
  htower: { ref: [30, 150, 30], prog: 'city', b: (g, L) => { // a habitat tower: podium, an octagonal shaft with setbacks and a lit facade, balcony rings, the crown and its mast
    const seg = 8, F = [0.62, 0.65, 0.7, 0]; g.mat(0.5, 0.35, 1, DET.facade); REV(g, 0, 0, [[15, 0], [15, 62], [14, 62.01], [14, 108], [12.6, 108.01], [12.6, 146], [0.01, 146.02]], seg, F);
    g.mat(0.55, 0.5, 1, DET.struct); CY(g, 0, 0, 17, 17, 0, 9, seg, [0.3, 0.31, 0.33, 0]); CY(g, 0, 0, 15.3, 15.3, 61, 63, seg, [0.24, 0.25, 0.27, 0]); CY(g, 0, 0, 14.3, 14.3, 107, 109, seg, [0.24, 0.25, 0.27, 0]);
    if (!L) { for (let y = 20; y < 60; y += 13) CY(g, 0, 0, 15.9, 15.9, y, y + 0.6, seg, [0.32, 0.33, 0.35, 0]); for (let y = 75; y < 105; y += 13) CY(g, 0, 0, 14.8, 14.8, y, y + 0.6, seg, [0.32, 0.33, 0.35, 0]); }
    CY(g, 0, 0, 13.2, 11, 146, 150, seg, [0.22, 0.23, 0.25, 0]); CY(g, 0, 0, 0.6, 0.35, 150, 172, 6, STEEL[2], false);
    lt(g, 2.6); CY(g, 0, 0, 17.05, 17.05, 6.2, 7.6, seg, LAMP, false); CY(g, 0, 0, 13.25, 13.25, 143, 145, seg, CYAN, false);
    lt(g, 1.6); for (const y of L ? [40, 90, 130] : [20, 33, 46, 59, 75, 88, 101, 115, 128, 141]) { const r = y < 62 ? 15.06 : y < 108 ? 14.06 : 12.66; CY(g, 0, 0, r, r, y - 1.4, y - 0.9, seg, [1, 0.8, 0.52, 1], false); } // the lit floors under the balconies
    lt(g, 2); for (let k = 0; k < 8; k += 2) { const a = (k + 0.5) / 8 * Math.PI * 2; for (const [y0, y1, r] of [[9, 61, 15], [63, 107, 14], [109, 146, 12.6]]) { const ca = Math.cos(a) * r * 0.924, sa = Math.sin(a) * r * 0.924; B(g, ca - 0.25, ca + 0.25, y0, y1, sa - 0.25, sa + 0.25, [0.5, 0.85, 1, 1]); } } // glazing lines up its faces
    lt(g, 5); B(g, -0.7, 0.7, 171, 172.4, -0.7, 0.7, RED);
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.39; B(g, Math.cos(a) * 12.7 - 0.5, Math.cos(a) * 12.7 + 0.5, 148, 149, Math.sin(a) * 12.7 - 0.5, Math.sin(a) * 12.7 + 0.5, RED); } } },
  tpile: { ref: [7, 26, 7], prog: 'sea', b: (g, L) => { // a turbine's monopile from 12 m under the sea and its yellow transition piece with a platform and a boat landing
    st(g, 0.5, 0.55); CY(g, 0, 0, 3.5, 3.5, 0, 14, L ? 10 : 20, [0.24, 0.25, 0.27, 0], false); CY(g, 0, 0, 3.6, 3.6, 14, 24, L ? 10 : 20, [0.86, 0.68, 0.12, 0]); g.at(0, 24.3, 0, QX(-90)).cyl(6.5, 6.5, 0.6, L ? 10 : 20, GRATE);
    if (!L) { railing(g, Array.from({ length: 12 }, (_, k) => { const a = k / 12 * Math.PI * 2; return v3(Math.cos(a) * 6.3, 24.6, Math.sin(a) * 6.3); }), 1.1, 2, YEL, true);
      B(g, 3.6, 6.6, 12, 12.3, -2, 2, GRATE); ladder(g, v3(4.2, 12.3, 0), v3(4.2, 24, 0), 0.7, v3(0, 0, 1), YEL); }
    lt(g, 3); B(g, -0.4, 0.4, 25.2, 26, 6.2, 6.6, [1, 0.85, 0.3, 1]); } },
  wtg: { ref: [8, 110, 8], prog: 'wet', b: (g, L) => { // a wind turbine parked in the storm: tower, nacelle, hub and three feathered blades (rotor facing +z)
    g.mat(0.3, 0.45, 1, DET.struct); CY(g, 0, 0, 3, 1.95, 0, 100, L ? 10 : 18, [0.85, 0.86, 0.87, 0], false); g.at(0, 102.2, 2).bbox(4.2, 4.4, 12, 1, [0.85, 0.86, 0.87, 0]);
    g.at(0, 102.2, 9.2).sphere(2.2, L ? 8 : 14, L ? 6 : 10, [0.86, 0.87, 0.88, 0]);
    for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + k * Math.PI * 2 / 3; g.at(Math.cos(a) * 28, 102.2 + Math.sin(a) * 28, 9.6, QZ(a * 180 / Math.PI - 90).multiply(QX(-90))).plate([[-1.6, -26.5], [1.6, -26.5], [0.5, 27], [-0.5, 27]], 0.7, [0.86, 0.87, 0.88, 0]); }
    lt(g, 5); B(g, -0.5, 0.5, 104.4, 105.2, -3, -2, RED); } },
  hull: { ref: [46, 26, 250], prog: 'sea', b: (g, L) => { // a tanker's hull from the keel 9 m under the sea to the deck: antifouling, boot top, topsides, the deck and its pipework
    const H = [[-21, -125], [21, -125], [23, -100], [23, 80], [15, 112], [0, 125], [-15, 112], [-23, 80], [-23, -100]], at = (y0, y1, c, k = 1) => g.at(0, (y0 + y1) / 2, 0).plate(H.map(([x, z]) => [x * k, z * (k > 1 ? 1.0005 : 1)]), y1 - y0, c, 0.3);
    st(g, 0.4, 0.6); at(0, 8, HULLR); at(8, 10.5, BOOT, 1.004); at(10.5, 26, HULL); B(g, -21, 21, 26, 26.3, -110, 90, TDECK);
    if (!L) { for (const x of [-5, -2, 2, 5]) pipe(g, v3(x, 27.2, -100), v3(x, 27.2, 85), 0.45, x % 4 ? STEEL[2] : PAINT[0], 8); B(g, -1.2, 1.2, 29.2, 29.8, -100, 85, GRATE);
      for (let z = -96; z < 85; z += 12) B(g, -0.4, 0.4, 26.3, 29.2, z - 0.4, z + 0.4, STEEL[1]); for (const z of [-10, 0]) for (const s of [-1, 1]) { B(g, s * 18 - 3, s * 18 + 3, 26.3, 28, z - 2, z + 2, STEEL[3]); }
      g.at(0, 30, 100).bbox(16, 8, 10, 0.3, STEEL[0]); CY(g, 0, 106, 0.5, 0.4, 26, 44, 8, [0.85, 0.85, 0.83, 0]); railing(g, [v3(-20.5, 26.3, -110), v3(-20.5, 26.3, 80), v3(0, 26.3, 120), v3(20.5, 26.3, 80), v3(20.5, 26.3, -110)], 1.1, 3, WHITE); }
    lt(g, 3); for (const z of [-60, -10, 40]) B(g, -0.4, 0.4, 32, 32.8, z - 0.4, z + 0.4, LAMP); B(g, -0.5, 0.5, 44, 45, 105.5, 106.5, [1, 0.95, 0.85, 1]); } },
  house: { ref: [34, 30, 22], prog: 'wet', b: (g, L) => { // a tanker's accommodation and bridge: five decks with windows, the wheelhouse and its wings, the funnel, the radar mast
    st(g, 0.35, 0.6); g.at(0, 11, 1).bbox(26, 22, 18, 0.4, WHITE); g.at(0, 23.5, 3).bbox(30, 3, 12, 0.3, WHITE); B(g, -17, 17, 24.8, 25.6, -2.6, 8.6, WHITE);
    g.at(0, 15, -8).bbox(7, 16, 6, 0.8, [0.62, 0.16, 0.12, 0]); B(g, -3.6, 3.6, 22.8, 24.4, -11.2, -4.8, [0.06, 0.06, 0.06, 0]);
    for (let f = 0; f < 5; f++) for (let k = 0; k < (L ? 3 : 8); k++) { const nW = L ? 3 : 8, x = -12 + 24 * (k + 0.5) / nW, y = 2.4 + f * 4, on = (k * 3 + f * 7) % 5 < 2;
      if (on) { lt(g, 3); B(g, x - (L ? 3 : 1), x + (L ? 3 : 1), y - 0.6, y + 0.6, 9.98, 10.1, LAMP); } else { g.mat(0.2, 0.12, 1, 0); B(g, x - (L ? 3 : 1), x + (L ? 3 : 1), y - 0.6, y + 0.6, 9.98, 10.1, DARKWIN); } }
    lt(g, 2.4); B(g, -14, 14, 22.6, 24.4, 9.04, 9.12, WIN); st(g, 0.5, 0.5); if (!L) { CY(g, 0, 2, 0.35, 0.25, 25, 30, 6, STEEL[2]); B(g, -2.5, 2.5, 28.6, 28.9, 1.7, 2.3, STEEL[3]);
      for (const s of [-1, 1]) g.at(s * 14, 6, -4.5, QY(90)).lathe([[0.2, -4], [1.3, -3.4], [1.5, -1.4], [1.5, 1.7], [1.1, 3.6], [0.2, 4.2]], 10, PAINT[0], 1, 0.85); } } },
  spm: { ref: [12, 6, 12], prog: 'sea', b: (g, L) => { // a single point mooring buoy: the body from 2 m under the sea, its antifouled skirt and chain table below (deeper than the swell's deepest trough: no gap under it), fenders, the turntable and its lamp
    st(g, 0.4, 0.6); CY(g, 0, 0, 4.2, 5.6, -4.4, 0.1, L ? 10 : 20, HULLR); CY(g, 0, 0, 6, 6, 0, 4.4, L ? 10 : 20, [0.86, 0.6, 0.1, 0]); CY(g, 0, 0, 6.3, 6.3, 1.6, 3, L ? 10 : 20, [0.06, 0.06, 0.06, 0]); CY(g, 0, 0, 3, 3, 4.4, 5.4, L ? 8 : 14, STEEL[3]);
    if (!L) { B(g, 2, 7, 4.9, 5.4, -0.6, 0.6, STEEL[1]); railing(g, Array.from({ length: 10 }, (_, k) => { const a = k / 10 * Math.PI * 2; return v3(Math.cos(a) * 5.6, 4.4, Math.sin(a) * 5.6); }), 0.9, 2, YEL, true); }
    lt(g, 4); B(g, -0.35, 0.35, 5.4, 6, -0.35, 0.35, [1, 0.85, 0.3, 1]); } },
  wec: { ref: [4.5, 4.5, 140], prog: 'sea', b: (g, L) => { // a wave energy converter riding the swell: five red tubes along z with power modules at the joints, a lamp on its nose
    st(g, 0.4, 0.55); for (let k = 0; k < 5; k++) { const z0 = -70 + k * 28 + (k ? 2 : 0), z1 = -70 + (k + 1) * 28 - (k < 4 ? 2 : 0); g.at(0, 2.25, (z0 + z1) / 2).cyl(2, 2, z1 - z0, L ? 8 : 16, [0.66, 0.16, 0.1, 0], true); }
    for (let k = 1; k < 5; k++) g.at(0, 2.25, -70 + k * 28).cyl(2.25, 2.25, 4, L ? 8 : 16, [0.82, 0.68, 0.16, 0], true);
    for (let k = 1; k < 5; k++) { CY(g, 0, -70 + k * 28, 0.5, 0.5, -3.7, 0.6, L ? 6 : 10, STEEL[3]); B(g, -2.6, 2.6, -4.1, -3.7, -70 + k * 28 - 2.6, -70 + k * 28 + 2.6, HULLR); } // heave plates hanging under the power modules, deeper than the swell's deepest trough
    if (!L) g.at(0, 2.25, 70.6, QX(0)).sphere(2, 10, 6, [0.66, 0.16, 0.1, 0]); lt(g, 4); B(g, -0.3, 0.3, 4.2, 4.5, 67, 67.6, [1, 0.85, 0.3, 1]); } },
  buoy: { ref: [3.6, 7.5, 3.6], prog: 'sea', b: (g, L) => { // a navigation buoy: a float with a white band and its ballast tail, a cage carrying the lamp, a radar reflector
    st(g, 0.4, 0.6); CY(g, 0, 0, 0.45, 0.45, -3.4, 0.2, L ? 6 : 10, HULLR); REV(g, 0, 0, [[0.3, 0], [1.7, 0.8], [1.8, 2.8], [1.4, 4], [0.5, 4.4]], L ? 8 : 14, [0.86, 0.86, 0.84, 0]); // the ballast tail under the float reaches below the swell's deepest trough CY(g, 0, 0, 1.83, 1.83, 2.6, 3.2, L ? 8 : 14, [0.92, 0.92, 0.9, 0], false);
    if (!L) { for (let m = 0; m < 3; m++) { const a = m / 3 * Math.PI * 2; bar(g, v3(Math.cos(a) * 1.1, 4.2, Math.sin(a) * 1.1), v3(Math.cos(a) * 0.35, 7.0, Math.sin(a) * 0.35), 0.12, 0.12, [0.86, 0.86, 0.84, 0]); } g.at(0, 6.4, 0, QY(45)).box(0.7, 0.7, 0.7, [0.7, 0.7, 0.7, 0]); }
    lt(g, 4); B(g, -0.3, 0.3, 7, 7.5, -0.3, 0.3, [1, 0.85, 0.3, 1]); } },
  breakwater: { ref: [14, 16, 60], prog: 'sea', b: (g, L) => { // a breakwater along z from 8 m under the sea: the caisson wall, armour blocks on its seaward face, the crown wall, lamps
    g.mat(0, 0.85, 1, 0); B(g, -5, 5, 0, 14, -30, 30, CONC); B(g, 4, 6, 14, 16, -30, 30, [0.42, 0.42, 0.4, 0]);
    if (L) g.at(6.5, 6, 0, QZ(-35)).box(3, 13, 60, [0.38, 0.38, 0.36, 0]); else for (let k = 0; k < 30; k++) { const z = -29 + k * 2, y = 4 + (k * 7 % 5) * 1.6, x = 5.6 + ((k * 3) % 4) * 0.4 + (y < 8 ? (8 - y) * 0.4 : 0);
      g.at(x, y, z, QY((k * 37) % 90).multiply(QZ((k * 53) % 40 - 20))).box(2.4, 2.4, 2.4, [0.4 + (k % 3) * 0.03, 0.4 + (k % 3) * 0.03, 0.38, 0]); }
    lt(g, 3); for (let k = 0; k < 4; k++) B(g, -4.8, -4.2, 14, 14.8, -22.5 + k * 15 - 0.3, -22.5 + k * 15 + 0.3, LAMP); } },
  quay: { ref: [60, 14, 40], prog: 'sea', b: (g, L) => { // a pier on piles from 6 m under the sea: the deck, fenders along its seaward edge, bollards, edge lamps
    g.mat(0, 0.85, 1, 0); B(g, -30, 30, 10, 14, -20, 20, CONC); st(g, 0.4, 0.7);
    for (let x = -26; x <= 26; x += (L ? 26 : 8.66)) for (let z = -16; z <= 16; z += (L ? 32 : 8)) CY(g, x, z, 0.8, 0.8, 0, 10, L ? 6 : 10, [0.4, 0.4, 0.38, 0], false);
    for (let k = 0; k < (L ? 4 : 10); k++) { const z = -18 + 36 * (k + 0.5) / (L ? 4 : 10); B(g, 30, 30.9, 8, 13.6, z - 1.2, z + 1.2, [0.05, 0.05, 0.05, 0]); if (!L) CY(g, 28.5, z, 0.45, 0.4, 14, 15, 8, [0.15, 0.15, 0.16, 0]); }
    lt(g, 3); for (let k = 0; k < 6; k++) B(g, -27 + k * 10.8 - 0.3, -27 + k * 10.8 + 0.3, 13.2, 13.6, 20.02, 20.12, LAMP); } },
  stscrane: { ref: [28, 74, 22], prog: 'wet', b: (g, L) => { // a quay crane: portal legs, the boom out over the water (+z), machinery house, the apex and its stays, lamps
    st(g, 0.5, 0.6); const C1 = [0.78, 0.2, 0.12, 0], C2 = [0.86, 0.86, 0.84, 0];
    for (const x of [-12, 12]) { for (const z of [-9, 9]) B(g, x - 0.9, x + 0.9, 0, 46, z - 0.9, z + 0.9, C1); B(g, x - 1, x + 1, 44, 47, -10, 10, C1); if (!L) bar(g, v3(x, 2, -9), v3(x, 40, 9), 0.6, 0.6, C1); }
    B(g, -13, 13, 46, 49, -22, 62, C2); g.at(0, 52, -6).bbox(14, 6, 12, 0.3, C2);
    for (const x of [-10, 10]) { bar(g, v3(x, 49, -9), v3(x, 74, -4), 1.2, 1.2, C1); if (!L) { bar(g, v3(x, 74, -4), v3(x, 49, 58), 0.35, 0.35, STEEL[2]); bar(g, v3(x, 74, -4), v3(x, 49, -20), 0.35, 0.35, STEEL[2]); } }
    B(g, -11, 11, 72.5, 74.5, -5, -3, C1); if (!L) B(g, -2.5, 2.5, 42, 46, 24, 30, STEEL[3]);
    lt(g, 4); for (const z of [-18, 10, 40, 60]) B(g, -0.4, 0.4, 45.5, 46, z - 0.4, z + 0.4, LAMP); B(g, -0.6, 0.6, 74.5, 75.5, -4.6, -3.4, RED); } },
  warehouse: { ref: [50, 14, 30], prog: 'wet', b: (g, L) => { // a port warehouse: clad walls, a pitched roof, roller doors with lamps over them
    st(g, 0.5, 0.6); g.at(0, 5.5, 0).bbox(50, 11, 30, 0.3, [0.2, 0.32, 0.44, 0]); for (const s of [-1, 1]) g.at(0, 12.4, s * 7.6, QX(s * 11)).box(51, 0.5, 16.2, [0.62, 0.62, 0.6, 0]);
    g.at(0, 13.6, 0).box(51, 0.6, 1, [0.5, 0.5, 0.48, 0]);
    for (const x of (L ? [0] : [-15, 0, 15])) { B(g, x - 4, x + 4, 0, 7, 15, 15.08, [0.15, 0.16, 0.17, 0]); lt(g, 3); B(g, x - 0.6, x + 0.6, 7.6, 8.1, 15.05, 15.3, LAMP); st(g, 0.5, 0.6); } } },
};
export const PKINDS = Object.keys(PMOD);
const SEA_KINDS = new Set(PKINDS.filter(k => PMOD[k].prog === 'sea'));

// A module in unit space: built in metres, then every position divided by the reference size (normals turned the other
// way, so the renderer's inverse-transpose gives them back exactly at the reference size); cached per kind and level.
const UNIT = new Map();
export function unitGeo(k, lite = false) {
  const key = k + (lite ? ':L' : ':F'); if (UNIT.has(key)) return UNIT.get(key);
  const M = PMOD[k], gm = new Geo(); M.b(gm, lite); const [rw, rh, rd] = M.ref, g = new Geo();
  g.p = gm.p.map((v, i) => v / (i % 3 === 0 ? rw : i % 3 === 1 ? rh : rd));
  g.n = new Array(gm.n.length); for (let i = 0; i < gm.n.length; i += 3) { const x = gm.n[i] * rw, y = gm.n[i + 1] * rh, z = gm.n[i + 2] * rd, l = Math.hypot(x, y, z) || 1; g.n[i] = x / l; g.n[i + 1] = y / l; g.n[i + 2] = z / l; }
  g.c = gm.c.slice(); g.m = gm.m.slice(); g.i = gm.i.slice(); UNIT.set(key, g); return g;
}
// the triangles of a geometry whose colour is a lamp (alpha 1) and the rest, as two geometries
function splitLit(g) {
  const out = [new Geo(), new Geo()], maps = [new Map(), new Map()];
  for (let t = 0; t < g.i.length; t += 3) { const k = g.c[g.i[t] * 4 + 3] > 0.5 ? 1 : 0, G = out[k], Mp = maps[k];
    for (let e = 0; e < 3; e++) { const v = g.i[t + e]; let j = Mp.get(v);
      if (j === undefined) { j = G.p.length / 3; Mp.set(v, j); G.p.push(g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]); G.n.push(g.n[v * 3], g.n[v * 3 + 1], g.n[v * 3 + 2]); G.c.push(g.c[v * 4], g.c[v * 4 + 1], g.c[v * 4 + 2], g.c[v * 4 + 3]); G.m.push(g.m[v * 4], g.m[v * 4 + 1], g.m[v * 4 + 2], g.m[v * 4 + 3]); }
      G.i.push(j); } }
  return out;
}

// A rocky islet (the race's island in miniature: v9kit noise, the same shape rules): rings of a noisy cone from 8 m
// under the sea, cliffs at the shore, grass on the upper slopes. World space.
export function isletGeo(x, z, R, H, seed) {
  const g = new Geo(), seg = 48, rings = 12, rows = [];
  for (let j = 0; j <= rings; j++) { const row = [], u = j / rings; for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, n = fbm2(Math.cos(a) * 2 + seed, Math.sin(a) * 2, seed, 4), rr = R * (1 - u) * (0.75 + 0.5 * n);
    const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr, cliff = Math.min(1, u * 6), hh = SEA - 8 + (H * (0.35 + 0.65 * Math.pow(u, 0.6)) * cliff) * (0.7 + 0.6 * ridged2(px * 0.012, pz * 0.012, seed, 4));
    row.push(g.mat(0, 0.92, 1, 13).v(px, hh, pz, 0, 1, 0, u > 0.3 ? [0.12, 0.17, 0.09, 0] : [0.15, 0.14, 0.13, 0])); } rows.push(row); }
  for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) g.quad(rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]);
  const NN = new Float32Array(g.p.length); for (let k = 0; k < g.i.length; k += 3) { const a = g.i[k] * 3, b = g.i[k + 1] * 3, c = g.i[k + 2] * 3, ux = g.p[b] - g.p[a], uy = g.p[b + 1] - g.p[a + 1], uz = g.p[b + 2] - g.p[a + 2], vx = g.p[c] - g.p[a], vy = g.p[c + 1] - g.p[a + 1], vz = g.p[c + 2] - g.p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const m of [a, b, c]) { NN[m] += nx; NN[m + 1] += ny; NN[m + 2] += nz; } }
  for (let m = 0; m < NN.length; m += 3) { const l = Math.hypot(NN[m], NN[m + 1], NN[m + 2]) || 1, s = NN[m + 1] < 0 ? -1 : 1; g.n[m] = NN[m] / l * s; g.n[m + 1] = NN[m + 1] / l * s; g.n[m + 2] = NN[m + 2] / l * s; }
  return g;
}

// ---------------------------------------------------------------------------------------------------------------
// Layout. field: { minX, maxX, minZ, maxZ } (the arena's field); race: the race's scenery as the arena captured it
// ({ solids: [built meshes in world space], isl }); reach: how far past the field the arena collides. Returns every
// placement [k, x, y, z, w, h, d, yaw, tint, f] (f 0: within the collision reach, 2: beyond it, drawn only), the islets,
// the flames, foam sources and beacons, and the shapes for the map.
export const WIND = Math.atan2(0.88, 0.48);
// the distance from a race island's centre to its shore at angle a (pelagos.js: island(), its second ring, the first above the sea)
export const shore = (I, a) => I.R * (17 / 18) * (0.75 + 0.5 * fbm2(Math.cos(a) * 2 + I.seed, Math.sin(a) * 2, I.seed, 4)); // the storm's wind (the sea shader's uWind): tankers swing round their buoys to face it, turbines turn into it
export function pelagosLayout(t, field, race, reach = 150) {
  const rng = makeRng(t.def.seed * 37 + 11), N = t.N, lerp = (a, b) => a + (b - a) * rng();
  const cx = (field.minX + field.maxX) / 2, cz = (field.minZ + field.maxZ) / 2, M = 650;
  const x0 = Math.floor((field.minX - M) / 40) * 40, x1 = Math.ceil((field.maxX + M) / 40) * 40, z0 = Math.floor((field.minZ - M) / 40) * 40, z1 = Math.ceil((field.maxZ + M) / 40) * 40;
  const plat = { minX: x0, maxX: x1, minZ: z0, maxZ: z1 };
  // occupancy at 4 m: 1 the course's corridor and 40 m round it, 2 the race's own scenery (and 10 m round it), 3 placed
  const os = 4, onx = Math.ceil((x1 - x0) / os), onz = Math.ceil((z1 - z0) / os), occ = new Uint8Array(onx * onz);
  const markDisc = (x, z, r, v) => { const i0 = Math.max(0, Math.floor((x - r - x0) / os)), i1 = Math.min(onx - 1, Math.floor((x + r - x0) / os)), k0 = Math.max(0, Math.floor((z - r - z0) / os)), k1 = Math.min(onz - 1, Math.floor((z + r - z0) / os));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) { const dx = x0 + (i + 0.5) * os - x, dz = z0 + (k + 0.5) * os - z; if (dx * dx + dz * dz <= r * r && !occ[k * onx + i]) occ[k * onx + i] = v; } };
  const markBox = (ax0, ax1, az0, az1, v) => { const i0 = Math.max(0, Math.floor((ax0 - x0) / os)), i1 = Math.min(onx - 1, Math.floor((ax1 - x0) / os)), k0 = Math.max(0, Math.floor((az0 - z0) / os)), k1 = Math.min(onz - 1, Math.floor((az1 - z0) / os));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) if (!occ[k * onx + i]) occ[k * onx + i] = v; };
  for (let i = 0; i < N; i++) markDisc(t.pos[i].x, t.pos[i].z, t.w[i] + 40, 1);
  // the race's islands by their shore (the race's own shape rule: the radius of its first ring above the sea at each
  // angle), with 12 m round it; their triangles are left out of the rest of the race's scenery below
  for (const I of race.isl || []) { const r = I.R * 1.3 + 14, i0 = Math.max(0, Math.floor((I.x - r - x0) / os)), i1 = Math.min(onx - 1, Math.floor((I.x + r - x0) / os)), k0 = Math.max(0, Math.floor((I.z - r - z0) / os)), k1 = Math.min(onz - 1, Math.floor((I.z + r - z0) / os));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) { const dx = x0 + (i + 0.5) * os - I.x, dz = z0 + (k + 0.5) * os - I.z; if (Math.hypot(dx, dz) < shore(I, Math.atan2(dz, dx)) + 12 && !occ[k * onx + i]) occ[k * onx + i] = 2; } }
  for (const d of race.solids) { const P = d.pos, I = d.idx; for (let k = 0; k < I.length; k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
    if (Math.max(P[a + 1], P[b + 1], P[c + 1]) < SEA - 0.5) continue; const ax = Math.min(P[a], P[b], P[c]), bx = Math.max(P[a], P[b], P[c]), az = Math.min(P[a + 2], P[b + 2], P[c + 2]), bz = Math.max(P[a + 2], P[b + 2], P[c + 2]);
    if (bx < x0 || ax > x1 || bz < z0 || az > z1) continue;
    if (bx - ax < 40 && bz - az < 40) { markBox(ax - 10, bx + 10, az - 10, bz + 10, 2); continue; }
    // a long triangle (the chords of the race's long truss bridges): its own area, sampled every 6 m, with 10 m round it
    const V = [[P[a], P[a + 2]], [P[b], P[b + 2]], [P[c], P[c + 2]]];
    for (let e = 0; e < 3; e++) { const [px, pz] = V[e], [qx, qz] = V[(e + 1) % 3], n = Math.ceil(Math.hypot(qx - px, qz - pz) / 6); for (let s = 0; s <= n; s++) markDisc(px + (qx - px) * s / n, pz + (qz - pz) * s / n, 12, 2); }
    const area = Math.abs((V[1][0] - V[0][0]) * (V[2][1] - V[0][1]) - (V[2][0] - V[0][0]) * (V[1][1] - V[0][1])) / 2, longest = Math.max(...[0, 1, 2].map(e => Math.hypot(V[(e + 1) % 3][0] - V[e][0], V[(e + 1) % 3][1] - V[e][1])));
    if (2 * area / longest > 12) { const n = Math.ceil(longest / 6); for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const w = n - u - v; markDisc((V[0][0] * u + V[1][0] * v + V[2][0] * w) / n, (V[0][1] * u + V[1][1] * v + V[2][1] * w) / n, 12, 2); } } } }
  // a footprint: a rectangle w x d turned by yaw about (x, z), grown by gap; free when no cell under it is taken
  const cells = (x, z, w, d, yaw, gap, fn) => { const ca = Math.cos(yaw), sa = Math.sin(yaw), hw = w / 2 + gap, hd = d / 2 + gap, R = Math.hypot(hw, hd);
    const i0 = Math.max(0, Math.floor((x - R - x0) / os)), i1 = Math.min(onx - 1, Math.floor((x + R - x0) / os)), k0 = Math.max(0, Math.floor((z - R - z0) / os)), k1 = Math.min(onz - 1, Math.floor((z + R - z0) / os));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) { const dx = x0 + (i + 0.5) * os - x, dz = z0 + (k + 0.5) * os - z, lx = dx * ca - dz * sa, lz = dx * sa + dz * ca; if (Math.abs(lx) <= hw && Math.abs(lz) <= hd && fn(k * onx + i) === false) return false; } return true; };
  const free = (x, z, w, d, yaw, gap = 0) => { if (x - Math.max(w, d) < x0 + 20 || x + Math.max(w, d) > x1 - 20 || z - Math.max(w, d) < z0 + 20 || z + Math.max(w, d) > z1 - 20) return false; return cells(x, z, w, d, yaw, gap, id => !occ[id]); };
  const take = (x, z, w, d, yaw, gap = 0) => cells(x, z, w, d, yaw, gap, id => { occ[id] = 3; });
  const inReach = (x, z, r) => x + r > field.minX - reach && x - r < field.maxX + reach && z + r > field.minZ - reach && z - r < field.maxZ + reach;
  const outside = (x, z) => Math.max(field.minX - x, x - field.maxX, field.minZ - z, z - field.maxZ); // metres outside the field (negative inside)
  const L = [], flames = [], foam = [], beacons = [], shapes = [], islets = [];
  const put = (k, x, y, z, w, h, d, yaw, tint = null, r = null) => { L.push([k, x, y, z, w, h, d, yaw, tint || [1, 1, 1], inReach(x, z, r ?? Math.hypot(w, d) / 2 + 2) ? 0 : 2]); return L[L.length - 1]; };
  // a point in a frame (x, z, yaw): local (lx, lz) -> world, the arena's convention (wx = x + lx cos + lz sin, wz = z - lx sin + lz cos)
  const W = (x, z, yaw, lx, lz) => [x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
  const tintOf = c => [c[0] / 0.84, c[1] / 0.85, c[2] / 0.84];
  const ACC = [tintOf(WHITE), tintOf(PAINT[0]), tintOf(PAINT[3]), tintOf([0.78, 0.74, 0.6]), tintOf(PAINT[4])];

  // ------------------------------------------------------------------------------------------------- an offshore platform:
  // the jacket (legs from 12 m under the sea, braced faces), the deck (y: the main deck's top), and its topsides by type;
  // the flames, foam and beacons it brings. Returns its deck rectangle for bridges.
  const platform = (x, z, y, w, d, yaw, type, far) => {
    const legR = Math.min(6, 2.5 + w * 0.03), lx = w / 2 - 6, lz = d / 2 - 6, LEGS = [[-lx, -lz], [lx, -lz], [lx, lz], [-lx, lz], ...(w > 90 ? [[0, -lz], [0, lz]] : [])], under = y - 10;
    for (const [px, pz] of LEGS) { const [wx, wz] = W(x, z, yaw, px, pz); put('legLow', wx, SEA - 12, wz, 2 * legR, 22, 2 * legR, yaw); put('legUp', wx, 10, wz, 2 * legR, under - 10, 2 * legR, yaw); foam.push({ x: wx, z: wz, r: legR * 1.5, k: 1 }); }
    if (under - 10 > 7) for (const [a, b] of [[0, 1], [3, 2], [0, 3], [1, 2]]) { const A = LEGS[a], Bq = LEGS[b], mx = (A[0] + Bq[0]) / 2, mz = (A[1] + Bq[1]) / 2, span = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]), along = A[1] === Bq[1];
      const [wx, wz] = W(x, z, yaw, mx, mz); put('brace', wx, 10, wz, span, under - 10, 1.4, along ? yaw : yaw + Math.PI / 2); }
    put('deck', ...(() => { const [wx, wz] = W(x, z, yaw, 0, 0); return [wx, y - 10, wz]; })(), w, 10, d, yaw);
    const top = y, at = (k, ax, az, sw, sh, sd, ry = 0, tint = null, yy = top) => { const [wx, wz] = W(x, z, yaw, ax * w, az * d); return put(k, wx, yy, wz, sw, sh, sd, yaw + ry, tint); };
    const flareAt = (ax, az, ry) => { const e = at('flareboom', ax, az, 60, 34, 8, ry); const [wx, wz] = W(e[1], e[3], e[7], 30, 0); flames.push({ x: wx, y: e[2] + 34, z: wz, s: 1.1 }); };
    const accom = (ax, az, sw, sh, sd, heli) => { const e = at('accom', ax, az, sw, sh, sd, 0, ACC[Math.floor(rng() * ACC.length)]); if (heli) at('helideck', ax, az, 26, 7, 26, 0, null, top + sh); return e; };
    if (type === 'rig') {
      const e = at('derrick', 0.14, -0.06, 16, lerp(66, 80), 16); beacons.push({ x: e[1], y: top + e[5] * 1.05, z: e[3], c: [3, 0.3, 0.2], s: 5, blink: 0.9 });
      accom(-0.24, 0.22, w * 0.34, 16, d * 0.3, !far); if (!far) { at('process', 0.27, -0.3, w * 0.22, 10, d * 0.24); for (let k = 0; k < 3; k++) at('tank', 0.33 - k * 0.13, 0.34, 8, 14, 8);
        at('crane', -0.4, -0.36, 10, 34, 10, Math.PI); at('containers', -0.02, -0.4, 12, 6, 14); }
      flareAt(0.5 + 30 / w, 0.28, 0);
    } else if (type === 'plant') {
      for (let k = 0; k < 6; k++) at('tank', -0.36 + (k % 3) * 0.24, -0.2 + Math.floor(k / 3) * 0.38, Math.min(18, w * 0.17), lerp(14, 20), Math.min(18, w * 0.17));
      if (!far) { at('process', 0.36, 0, w * 0.18, 12, d * 0.4); at('turbhouse', 0.34, -0.36, 20, 13, 12); at('containers', 0.36, 0.36, 12, 6, 14); }
      const e = at('flarestack', -0.43, 0.42, 7, lerp(44, 58), 7); flames.push({ x: e[1], y: top + e[5] * 1.0, z: e[3], s: 0.7 });
    } else if (type === 'station') {
      for (let k = 0; k < 3; k++) { const R = lerp(16, 26); at('dome', -0.3 + k * 0.24, -0.2 + (k % 2) * 0.16, R, R * 0.68, R); }
      accom(0.25, 0.2, w * 0.3, 14, d * 0.38, false); if (!far) { at('helideck', 0.3, -0.32, 26, 7, 26); at('containers', -0.4, 0.3, 12, 6, 14); }
      const e = at('mast', -0.42, 0.42, 6, lerp(56, 70), 6); beacons.push({ x: e[1], y: top + e[5] * 0.96, z: e[3], c: [3, 0.3, 0.2], s: 4, blink: 0.7 });
    } else if (type === 'quarters') {
      accom(0, 0.05, w * 0.62, lerp(20, 28), d * 0.55, true);
      if (!far) { at('crane', 0.42, -0.4, 10, 34, 10, -Math.PI / 2); at('containers', -0.36, -0.38, 12, 6, 14); at('tank', 0.38, 0.38, 8, 14, 8); }
      const e = at('mast', -0.42, 0.42, 6, lerp(50, 64), 6); beacons.push({ x: e[1], y: top + e[5] * 0.96, z: e[3], c: [3, 0.3, 0.2], s: 4, blink: 0.7 });
    } else { // hub: compression and power
      at('turbhouse', -0.25, -0.25, 20, 13, 12); at('turbhouse', -0.25, 0.1, 20, 13, 12); for (let k = 0; k < 2; k++) at('sphtank', 0.22 + k * 0.2, 0.3, 12, 14, 12);
      if (!far) { at('process', 0.25, -0.25, w * 0.2, 12, d * 0.26); at('crane', -0.42, 0.42, 10, 34, 10, Math.PI / 2); }
      flareAt(-0.5 - 30 / w, -0.3, Math.PI);
    }
    shapes.push({ kind: 'deck', x, z, w, d, yaw }); return { x, z, y, w, d, yaw };
  };
  // the room a platform needs: its deck, its flare boom and crane booms out over the sea, a margin for ships
  const platRoom = (w, d) => [w + 64, d + 30];

  // ------------------------------------------------------------------------------------------------- the sites
  const sites = { hab: 0, cluster: 0, towers: 0, tankers: 0, wind: 0, wave: 0, single: 0, islet: 0, open: 0, harbour: 0 };
  const TYPES = ['rig', 'rig', 'plant', 'plant', 'station', 'quarters', 'hub'];
  const cluster = (x, z, far) => { // two to four platforms in a row at one deck height, joined by bridges
    const n = far ? 2 + Math.floor(rng() * 2) : 2 + Math.floor(rng() * 3), y = [24, 28, 32, 36, 40][Math.floor(rng() * 5)], P = []; let yaw = Math.floor(rng() * 12) * Math.PI / 12;
    for (let k = 0; k < n; k++) P.push({ w: lerp(48, 100), d: lerp(40, 76), type: TYPES[Math.floor(rng() * TYPES.length)] });
    const gaps = P.slice(1).map(() => lerp(28, 56)), len = P.reduce((a, p) => a + p.w, 0) + gaps.reduce((a, b) => a + b, 0); let ok = false, at = [];
    for (let tryY = 0; tryY < 4 && !ok; tryY++, yaw += Math.PI / 4) { let u = -len / 2; ok = true; at = [];
      for (let k = 0; k < n; k++) { const c = u + P[k].w / 2, [px, pz] = W(x, z, yaw, c, 0); at.push([px, pz]); const [rw, rd] = platRoom(P[k].w, P[k].d); if (!free(px, pz, rw, rd, yaw)) { ok = false; break; } u += P[k].w + (gaps[k] || 0); } }
    if (!ok) return false;
    let prev = null; for (let k = 0; k < n; k++) { const [px, pz] = at[k], [rw, rd] = platRoom(P[k].w, P[k].d); take(px, pz, rw, rd, yaw); const pl = platform(px, pz, y, P[k].w, P[k].d, yaw, P[k].type, far);
      if (prev) { const gap = gaps[k - 1], mid = (prev.w / 2 + gap / 2) - (P[k].w / 2 + gap / 2), [bx, bz] = W((prev.x + pl.x) / 2, (prev.z + pl.z) / 2, yaw, mid / 2, 0); put('bridge', bx, y - 0.3, bz, 9, 9, gap + 4, yaw + Math.PI / 2); }
      prev = pl; }
    sites.cluster++; return true; };
  const towers = (x, z, far, nn = 0) => { // one to three habitat towers on caissons; two of them joined by a sky bridge
    const n = nn || 1 + Math.floor(rng() * 3), yaw = rng() * Math.PI, T = [];
    for (let k = 0; k < n; k++) { const a = yaw + k * 2.1, r = n > 1 ? lerp(60, 80) : 0, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (!free(px, pz, 70, 70, 0)) return false; T.push([px, pz]); }
    for (const [px, pz] of T) { take(px, pz, 70, 70, 0); const h = lerp(90, 210), w = lerp(24, 34), cs = w + 18; put('caisson', px, SEA - 10, pz, cs, 26, cs, 0); put('htower', px, 16, pz, w, h, w, rng() * Math.PI / 4, null, w);
      foam.push({ x: px, z: pz, r: cs / 2 + 1, k: 1 }); beacons.push({ x: px, y: 16 + h * 1.15, z: pz, c: [3.2, 0.3, 0.2], s: 6, blink: 1.2 }); shapes.push({ kind: 'round', x: px, z: pz, r: cs / 2 }); }
    if (n > 1 && !far) { const [ax, az] = T[0], [bx2, bz2] = T[1], dist = Math.hypot(bx2 - ax, bz2 - az), y = 16 + lerp(40, 70); put('bridge', (ax + bx2) / 2, y, (az + bz2) / 2, 9, 9, dist, Math.atan2(bx2 - ax, bz2 - az)); }
    sites.towers++; return true; };
  const tankers = (x, z, far, nn = 0) => { // tankers at their loading buoys, every one swung round to face the wind
    const n = nn || 1 + (rng() < 0.4 ? 1 : 0); let got = 0;
    for (let k = 0; k < n; k++) { const off = (k - (n - 1) / 2) * 90, H = WIND + Math.PI, [px, pz] = W(x, z, H, off, 0); if (!free(px, pz, 60, 330, H)) continue; take(px, pz, 60, 330, H);
      put('hull', px, SEA - 9, pz, 46, 26, 250, H); const [hx, hz] = W(px, pz, H, 0, -100); put('house', hx, SEA + 17.3, hz, 34, 30, 22, H, null, 30);
      const [sx, sz] = W(px, pz, H, 0, 160); put('spm', sx, SEA - 2, sz, 12, 6, 12, 0); foam.push({ x: px, z: pz, r: 60, k: 0.6 }, { x: sx, z: sz, r: 7, k: 0.9 });
      shapes.push({ kind: 'ship', x: px, z: pz, w: 46, d: 250, yaw: H }); got++; }
    if (got) sites.tankers++; return got > 0; };
  const wind = (x, z, far, nn = 0) => { // a row of turbines parked in the storm, rotors into the wind
    const n = nn || 2 + Math.floor(rng() * 3), dir = WIND + Math.PI / 2 + (rng() - 0.5) * 0.6; let got = 0;
    for (let k = 0; k < n; k++) { const off = (k - (n - 1) / 2) * 240, px = x + Math.sin(dir) * off, pz = z + Math.cos(dir) * off; if (!free(px, pz, 124, 124, 0)) continue; take(px, pz, 124, 124, 0);
      put('tpile', px, SEA - 12, pz, 7, 26, 7, WIND + Math.PI); put('wtg', px, 12.6, pz, 8, 110, 8, WIND + Math.PI, null, 58); foam.push({ x: px, z: pz, r: 4.5, k: 1 });
      const [nx, nz] = W(px, pz, WIND + Math.PI, 0, -2.5); beacons.push({ x: nx, y: 12.6 + 105.6, z: nz, c: [3.2, 0.25, 0.15], s: 5, blink: 1.6 }); shapes.push({ kind: 'round', x: px, z: pz, r: 5 }); got++; }
    if (got) sites.wind++; return got > 0; };
  const wave = (x, z) => { // a wave energy farm: rows of converters along the swell, yellow marks at its corners
    const rows = 3 + Math.floor(rng() * 3), yaw = WIND, wd = rows * 34; if (!free(x, z, wd + 20, 170, yaw)) return false; take(x, z, wd + 20, 170, yaw);
    for (let k = 0; k < rows; k++) { const [px, pz] = W(x, z, yaw, (k - (rows - 1) / 2) * 34, (k % 2) * 12 - 6); put('wec', px, SEA - 1.6, pz, 4.5, 4.5, 140, yaw); }
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [px, pz] = W(x, z, yaw, sx * (wd / 2 + 6), sz * 82); put('buoy', px, SEA - 2.4, pz, 3.6, 7.5, 3.6, 0, [1.05, 0.85, 0.25]); }
    shapes.push({ kind: 'deck', x, z, w: wd, d: 150, yaw }); sites.wave++; return true; };
  const islet = (x, z) => { const R = lerp(45, 110), H = lerp(28, 75); if (!free(x, z, 2 * R + 40, 2 * R + 40, 0)) return false; take(x, z, 2 * R + 40, 2 * R + 40, 0);
    islets.push({ x, z, R, H, seed: 90 + islets.length * 11, f: inReach(x, z, R) ? 0 : 2 }); foam.push({ x, z, r: R * 0.9, k: 0.8 }); shapes.push({ kind: 'isle', x, z, r: R * 0.95 }); sites.islet++; return true; };
  const single = (x, z, far, small = false) => { const w = small ? lerp(44, 64) : lerp(66, 104), d = small ? lerp(36, 52) : lerp(52, 82), yaw = Math.floor(rng() * 12) * Math.PI / 12, [rw, rd] = platRoom(w, d); if (!free(x, z, rw, rd, yaw)) return false; take(x, z, rw, rd, yaw);
    platform(x, z, [24, 30, 36, 42][Math.floor(rng() * 4)], w, d, yaw, small ? TYPES[Math.floor(rng() * TYPES.length)] : rng() < 0.5 ? 'quarters' : 'hub', far); sites.single++; return true; };
  const hab = (x, z, far) => { // a floating city block: a broad deck on a grid of legs with habitat towers, domes, a helideck and a mast on it
    const w = lerp(120, 180), d = lerp(90, 130), yaw = Math.floor(rng() * 12) * Math.PI / 12, y = Math.round(lerp(20, 26));
    if (!free(x, z, w + 40, d + 40, yaw)) return false; take(x, z, w + 40, d + 40, yaw);
    const nxL = w > 150 ? 4 : 3, nzL = d > 110 ? 3 : 2, legR = 5.5, under = y - 10;
    for (let i = 0; i < nxL; i++) for (let k = 0; k < nzL; k++) { const [wx, wz] = W(x, z, yaw, -w / 2 + 8 + (w - 16) * i / (nxL - 1), -d / 2 + 8 + (d - 16) * k / (nzL - 1));
      put('legLow', wx, SEA - 12, wz, 2 * legR, 22, 2 * legR, yaw); put('legUp', wx, 10, wz, 2 * legR, under - 10, 2 * legR, yaw); foam.push({ x: wx, z: wz, r: legR * 1.5, k: 1 }); }
    { const [wx, wz] = W(x, z, yaw, 0, 0); put('deck', wx, y - 10, wz, w, 10, d, yaw); }
    const nT = 2 + Math.floor(rng() * 3); for (let k = 0; k < nT; k++) { const [wx, wz] = W(x, z, yaw, (k - (nT - 1) / 2) * (w / nT) * 0.95, (k % 2 ? 1 : -1) * d * 0.2), tw = lerp(18, 26), th = lerp(50, 150);
      put('htower', wx, y, wz, tw, th, tw, yaw + rng() * 0.8, null, tw * 0.6); beacons.push({ x: wx, y: y + th * 172 / 150, z: wz, c: [3.2, 0.3, 0.2], s: 5, blink: 1.2 }); }
    if (!far) { const [hx, hz] = W(x, z, yaw, w * 0.36, -d * 0.3); put('helideck', hx, y, hz, 26, 7, 26, yaw); const [dx, dz] = W(x, z, yaw, -w * 0.36, d * 0.3), R = lerp(16, 22); put('dome', dx, y, dz, R, R * 0.68, R, 0); }
    { const [mx, mz] = W(x, z, yaw, w * 0.42, d * 0.4), h = lerp(50, 64); put('mast', mx, y, mz, 6, h, 6, 0); beacons.push({ x: mx, y: y + h * 0.96, z: mz, c: [3, 0.3, 0.2], s: 4, blink: 0.7 }); }
    shapes.push({ kind: 'deck', x, z, w, d, yaw }); sites.hab++; return true; };
  const open = (x, z) => { let got = 0; for (let k = 0; k < 3; k++) { const px = x + (rng() - 0.5) * 180, pz = z + (rng() - 0.5) * 180; if (!free(px, pz, 12, 12, 0)) continue; take(px, pz, 12, 12, 0);
    put('buoy', px, SEA - 2.4, pz, 3.6, 7.5, 3.6, 0, rng() < 0.5 ? [1.05, 0.2, 0.15] : [0.25, 0.85, 0.35]); foam.push({ x: px, z: pz, r: 2, k: 0.7 }); got++; } if (got) sites.open++; return got > 0; };

  // the harbour on the course's island in the field: a pier on piles from its shore out toward the field's centre, quay
  // cranes along its berth side, warehouses and containers on it, a tanker alongside, a breakwater arm on its other side
  const I0 = (race.isl || []).find(I => I.x > field.minX && I.x < field.maxX && I.z > field.minZ && I.z < field.maxZ);
  if (I0) {
    const toC = Math.atan2(cx - I0.x, cz - I0.z); let done = false;
    for (const dA of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.5, -1.5, 1.8, -1.8]) { if (done) break; const yaw = toC + dA, pierL = 170, pierW = 60;
      const r0 = shore(I0, Math.atan2(Math.cos(yaw), Math.sin(yaw))) - 15, S = (lx, lz) => W(I0.x, I0.z, yaw, lx, r0 + lz); // the pier's frame: z from 15 m into the shore out to sea, x across
      const [px, pz] = S(0, pierL / 2), [ox, oz] = S(0, pierL / 2 + 20), [tx, tz] = S(pierW / 2 + 34, 165), [bwx, bwz] = S(-pierW / 2 - 60, 190);
      if (!free(ox, oz, pierW + 10, pierL - 40, yaw) || !free(tx, tz, 50, 260, yaw) || !free(bwx, bwz, 20, 240, yaw)) continue;
      take(px, pz, pierW + 10, pierL, yaw); take(tx, tz, 50, 260, yaw); take(bwx, bwz, 20, 240, yaw);
      for (let k = 0; k < 5; k++) { const [qx, qz] = S(0, 17 + k * 34); put('quay', qx, SEA - 6, qz, pierW, 14, 34.1, yaw); }
      for (const v of [70, 130]) { const [qx, qz] = S(pierW / 2 - 14, v); put('stscrane', qx, SEA + 8, qz, 28, 74, 22, yaw + Math.PI / 2); beacons.push({ x: qx, y: SEA + 8 + 75, z: qz, c: [3, 0.3, 0.2], s: 4, blink: 1.1 }); }
      { const [wx, wz] = S(-12, 45); put('warehouse', wx, SEA + 8, wz, 50, 14, 26, yaw + Math.PI / 2); const [w2x, w2z] = S(-12, 105); put('warehouse', w2x, SEA + 8, w2z, 46, 13, 24, yaw + Math.PI / 2, [1.2, 0.8, 0.7]); }
      for (let k = 0; k < 4; k++) { const [qx, qz] = S(-10 + (k % 2) * 14, 140 + Math.floor(k / 2) * 16); put('containers', qx, SEA + 8, qz, 12, 6, 14, yaw); }
      put('hull', tx, SEA - 9, tz, 46, 26, 250, yaw); { const [hx, hz] = W(tx, tz, yaw, 0, -100); put('house', hx, SEA + 17.3, hz, 34, 30, 22, yaw, null, 30); }
      for (let k = 0; k < 4; k++) { const [bx, bz] = W(bwx, bwz, yaw, 0, -90 + k * 60); put('breakwater', bx, SEA - 8, bz, 14, 16, 60.2, yaw); foam.push({ x: bx, z: bz, r: 18, k: 0.9 }); }
      { const [lx, lz] = W(bwx, bwz, yaw, 0, 124); beacons.push({ x: lx, y: SEA + 18, z: lz, c: [0.3, 3.4, 0.6], s: 5, blink: 2 }); }
      foam.push({ x: tx, z: tz, r: 60, k: 0.6 }); shapes.push({ kind: 'deck', x: px, z: pz, w: pierW, d: pierL, yaw }, { kind: 'ship', x: tx, z: tz, w: 46, d: 250, yaw }, { kind: 'deck', x: bwx, z: bwz, w: 12, d: 240, yaw });
      sites.harbour++; done = true; }
  }
  // first, in the field: tankers at their buoys and turbines in rows, which need the most room of open sea
  { const nIn = k => L.filter(e => e[0] === k && e[1] > field.minX && e[1] < field.maxX && e[3] > field.minZ && e[3] < field.maxZ).length;
    for (let k = 0; k < 200 && nIn('hull') < 3; k++) tankers(lerp(field.minX + 150, field.maxX - 150), lerp(field.minZ + 150, field.maxZ - 150), false, 1);
    for (let k = 0; k < 200 && nIn('wtg') < 4; k++) wind(lerp(field.minX + 100, field.maxX - 100), lerp(field.minZ + 100, field.maxZ - 100), false, 2); }
  // the rest: site centres on a jittered grid (170 m apart in the field, 220 m round it), each a kind of site by weight,
  // falling back to smaller kinds where the larger does not fit; then a pass that fills what room is left with single
  // platforms, towers and buoys (more installations near the field, more turbines, tankers and open sea farther out)
  const PROG_IN = [['hab', 14], ['cluster', 34], ['towers', 16], ['tankers', 8], ['wind', 5], ['wave', 6], ['single', 18], ['islet', 6], ['open', 5]];
  const PROG_OUT = [['hab', 8], ['cluster', 26], ['towers', 10], ['tankers', 14], ['wind', 16], ['wave', 8], ['single', 12], ['islet', 7], ['open', 5]];
  const pick = P => { const tot = P.reduce((a, p) => a + p[1], 0); let r = rng() * tot; for (const [p, w] of P) if ((r -= w) < 0) return p; return 'open'; };
  const GEN = { hab, cluster, towers, tankers, wind, wave, single, islet, open }, FALL = ['single', 'towers', 'open'];
  const grid = [];
  for (const [D, inside] of [[140, true], [220, false]]) for (let gz = z0 + D / 2; gz < z1; gz += D) for (let gx = x0 + D / 2; gx < x1; gx += D) {
    const o = outside(gx, gz); if (inside !== (o < 60)) continue; grid.push([gx + (rng() - 0.5) * D * 0.5, gz + (rng() - 0.5) * D * 0.5, o]); }
  for (let k = grid.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); const tmp = grid[k]; grid[k] = grid[j]; grid[j] = tmp; } // in random order, so no corner of the area is filled first
  for (const [x, z, o] of grid) { const far = o > reach + 120, prog = pick(o > 0 ? PROG_OUT : PROG_IN);
    if (GEN[prog](x, z, far)) continue; for (const f of FALL) if (f !== prog && GEN[f](x, z, far)) break; }
  for (let k = 0; k < 2400; k++) { const inF = k % 3 !== 2, x = inF ? lerp(field.minX, field.maxX) : lerp(x0 + 60, x1 - 60), z = inF ? lerp(field.minZ, field.maxZ) : lerp(z0 + 60, z1 - 60), o = outside(x, z), far = o > reach + 120, r = rng();
    if (r < 0.5) single(x, z, far, true); else if (r < 0.78) towers(x, z, far, 1); else if (r < 0.84) tankers(x, z, far, 1); else if (r < 0.92) wind(x, z, far, 1); else if (sites.open < 260) open(x, z); }
  // farther out, in the haze: big shapes only (platform clusters, towers, turbines, tankers), sparser with distance
  const far = []; for (let k = 0; k < 70; k++) { const a = rng() * Math.PI * 2, r = lerp(2300, 5200), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (x > x0 - 100 && x < x1 + 100 && z > z0 - 100 && z < z1 + 100) continue; if (far.some(p => Math.hypot(p[0] - x, p[1] - z) < 420)) continue;
    let clear = true; for (let i = 0; i < N; i += 6) if (Math.hypot(t.pos[i].x - x, t.pos[i].z - z) < 400) { clear = false; break; } if (!clear) continue;
    for (const I of race.isl || []) if (Math.hypot(I.x - x, I.z - z) < I.R + 260) clear = false; if (!clear) continue; far.push([x, z]);
    const r2 = rng(), y = [26, 32, 38][Math.floor(rng() * 3)], yaw = rng() * Math.PI;
    if (r2 < 0.45) { const n = 2 + Math.floor(rng() * 2); for (let j = 0; j < n; j++) { const [px, pz] = W(x, z, yaw, (j - (n - 1) / 2) * 120, 0); platform(px, pz, y, lerp(60, 100), lerp(46, 70), yaw, TYPES[Math.floor(rng() * TYPES.length)], true); } }
    else if (r2 < 0.65) { for (let j = 0; j < 2; j++) { const px = x + j * 90, h = lerp(110, 220), w = lerp(26, 34); put('caisson', px, SEA - 10, z, w + 18, 26, w + 18, 0); put('htower', px, 16, z, w, h, w, 0); beacons.push({ x: px, y: 16 + h * 1.15, z, c: [3.2, 0.3, 0.2], s: 8, blink: 1.2 }); } }
    else if (r2 < 0.85) { for (let j = 0; j < 4; j++) { const px = x + Math.cos(yaw) * j * 260, pz = z + Math.sin(yaw) * j * 260; put('tpile', px, SEA - 12, pz, 7, 26, 7, WIND + Math.PI); put('wtg', px, 12.6, pz, 8, 110, 8, WIND + Math.PI); beacons.push({ x: px, y: 118, z: pz, c: [3.2, 0.25, 0.15], s: 8, blink: 1.6 }); } }
    else { const H = WIND + Math.PI; put('hull', x, SEA - 9, z, 46, 26, 250, H); const [hx, hz] = W(x, z, H, 0, -100); put('house', hx, SEA + 17.3, hz, 34, 30, 22, H); }
  }
  return { plat, L, flames, foam, beacons, shapes, islets, sites, occ, occ0: { x0, z0, os, nx: onx, nz: onz } };
}

// The sea's surface, solid where it is drawn: the swell exactly as the ocean shader displaces the sea within 500 m of
// the camera (v9kit.js: WAVES with att 1; uSea 1.35 as pelagos.js sets it), on the round's clock (the arena's ocean is
// drawn on the round's clock too: pelagos.js, ambient). The shader moves each point p of its grid to p + d(p), so the
// surface over (x, z) is found by solving p + d.xz(p) = (x, z): a contraction (the waves' steepness Q keeps the step
// below a half), so five steps leave well under a millimetre. A pure function of position and time.
const WV = [[0.960, 0.280, 160, 1.0], [0.639, 0.769, 113, 0.72], [0.982, -0.186, 79, 0.52], [0.271, 0.963, 57, 0.38], [0.841, -0.541, 41, 0.27], [0.855, 0.519, 29, 0.19], [0.577, -0.817, 21, 0.13], [-0.144, 0.990, 15, 0.085], [0.997, 0.074, 10, 0.055]];
export const USEA = 1.35;
const WK = WV.map(([wx, wz, L, a], i) => { const k = 6.2832 / L; return { wx, wz, k, c: Math.sqrt(9.8 / k), a: a * USEA, ph: i * 1.7 }; });
// the highest crest (and deepest trough) the swell can make: every wave at its crest where the swell is strongest
export const SWELL_MAX = WV.reduce((s, w) => s + w[3], 0) * USEA * 1.12;
// the surface is never steeper than this (rise over run): the waves' slopes added up, doubled for the Gerstner crowding
const SLOPE = 2 * WK.reduce((s, w) => s + w.k * w.a * 1.12, 0);
const SW = { dx: 0, dz: 0, y: 0, nx: 0, ny: 1, nz: 0 };
function gerstner(px, pz, t, full) {
  const att = 0.72 + 0.28 * Math.sin(px * 0.0023 + 1.3 + t * 0.02) * Math.sin(pz * 0.0019 - 0.7) + 0.12 * Math.sin((px + pz) * 0.0061 + 2);
  let dx = 0, dz = 0, y = 0, nx = 0, ny = 1, nz = 0;
  for (let i = 0; i < 9; i++) { const w = WK[i], A = w.a * att, Q = Math.min(0.5 / (w.k * A * 9 + 1e-4), 1), f = w.k * (w.wx * px + w.wz * pz - w.c * t) + w.ph, cf = Math.cos(f);
    dx += Q * A * w.wx * cf; dz += Q * A * w.wz * cf; if (full) { const sf = Math.sin(f); y += A * sf; nx -= w.wx * w.k * A * cf; nz -= w.wz * w.k * A * cf; ny -= Q * w.k * A * sf; } }
  SW.dx = dx; SW.dz = dz; SW.y = y; SW.nx = nx; SW.ny = ny; SW.nz = nz; return SW;
}
// the sea's surface over (x, z) at time t: its height; in out (if given) its unit normal
export function swell(x, z, t, out) {
  let px = x, pz = z; for (let k = 0; k < 5; k++) { const g = gerstner(px, pz, t, false); px = x - g.dx; pz = z - g.dz; }
  const g = gerstner(px, pz, t, true); if (out) { const l = Math.hypot(g.nx, g.ny, g.nz); out.x = g.nx / l; out.y = g.ny / l; out.z = g.nz / l; } return SEA + g.y;
}
// the first point of the segment o + d·[0, tMax] (d a unit vector) at or under the sea's surface at time t, or -1: only
// where the segment is within the swell's reach, in steps no longer than the gap to the surface allows (the surface is
// never steeper than SLOPE, so no crest is stepped over), then bisected to a millimetre
export function swellRay(ox, oy, oz, dx, dy, dz, tMax, t) {
  const hi = SEA + SWELL_MAX, lo = SEA - SWELL_MAX; let t0 = 0, t1 = tMax;
  if (dy < 0) { t0 = Math.max(0, (oy - hi) / -dy); t1 = Math.min(tMax, (oy - lo) / -dy); } else if (oy > hi) return -1; else if (dy > 0) t1 = Math.min(tMax, (hi - oy) / dy);
  if (t0 > t1) return -1;
  const gap = u => oy + dy * u - swell(ox + dx * u, oz + dz * u, t), L = Math.abs(dy) + SLOPE * Math.hypot(dx, dz) + 1e-6;
  let u = t0, g = gap(u); if (g <= 0) return u;
  while (u < t1) { const v = Math.min(t1, u + Math.max(0.02, g / L)), gv = gap(v);
    if (gv <= 0) { let a = u, c = v; while (c - a > 1e-3) { const m = (a + c) / 2; if (gap(m) > 0) a = m; else c = m; } return c; }
    u = v; g = gv; }
  return -1;
}

// ---------------------------------------------------------------------------------------------------------------
// Drawing (src/br/view.js): per module one culled, LOD-bucketed instanced set for its body (the sea steel shaders, or
// the facade shader for the towers) and one for its lamps; the islets as meshes of their own.
export function buildPelagosWorld(gfx, lay, SU) {
  const items = [], sets = [], m = mat4.create(), qr = new Quat(), byK = new Map(), PROG = { sea: 'v11metal', wet: 'v11metalWet', city: 'pbrCity' };
  for (const e of lay.L) { if (!byK.has(e[0])) byK.set(e[0], []); byK.get(e[0]).push(e); }
  for (const [k, list] of byK) { const gF = unitGeo(k, false), gL = unitGeo(k, true), bb = gF.bounds(), [bF, lF] = splitLit(gF), [bL, lL] = splitLit(gL);
    const mk = (gf, gl, prog, lamps) => { if (!gf.i.length && !gl.i.length) return null; const S = new InstanceSet(gfx, [{ mesh: gfx.mesh(gf.build(), list.length), px: 130 }, { mesh: gfx.mesh(gl.build(), list.length), px: 0 }], list.length, { prog, cullPx: lamps ? 2 : 3, cast: !lamps });
      if (prog !== 'pbrCity' && prog !== 'pbrStruct') for (const it of S.items) it.uniforms = SU; S.key = k + (lamps ? ':lit' : ''); sets.push(S); items.push(...S.items); return S; };
    const SB = mk(bF, bL, PROG[PMOD[k].prog], false), SL = mk(lF, lL, 'pbrStruct', true);
    for (const [, x, y, z, w, h, d, yaw, tint] of list) { qr.setAxisAngle(0, 1, 0, yaw); mat4.compose(m, new Vec3(x, y, z), qr, w, h, d);
      const ex = Math.max(Math.abs(bb.min.x) * w, bb.max.x * w, Math.abs(bb.min.z) * d, bb.max.z * d), r = Math.hypot(ex, (bb.max.y - bb.min.y) * h / 2, ex), cy = y + (bb.min.y + bb.max.y) * h / 2;
      if (SB) SB.add(m, x, cy, z, r, tint[0], tint[1], tint[2], 1); if (SL) SL.add(m, x, cy, z, r, 1, 1, 1, 1); } }
  for (const I of lay.islets) { const g = isletGeo(I.x, I.z, I.R, I.H, I.seed), b = g.bounds(); items.push({ mesh: gfx.mesh(g.build()), prog: 'v11coast', visible: true, cast: true, uniforms: SU, bs: { x: b.c.x, y: b.c.y, z: b.c.z, r: b.r } }); }
  return { items, sets };
}
void QZ; void CYAN; void GRN; void SEA_KINDS;
