// GALACTIC RUSH V14 — the orbital foundry Battle Royale's Foundry Trench arena is fought over (src/br/arena.js collides
// with it, src/br/view.js draws it; the race's Foundry Trench scene does not use it and is unchanged). The race shows
// the trench and its rim deck; the arena shows the whole station around them: one continuous platform deck under the
// field and well beyond it, with the trench cut out of it, roads between industrial blocks (smelter halls, workshops,
// stacks, blast furnaces, tank farms, silos, cooling towers, pipe racks over the roads, gantry cranes over container
// yards, radiator arrays, landing pads with control towers, light masts, transmitter towers), plinths under the race's
// own stacks, towers and halls, a skirt along the rim deck's outer edge, the platform's edge with docking arms and
// radiators hanging into the void, and other platforms of the station far off in the haze.
// Like the city's archetypes (citygen.js), every module is built once in unit space (footprint -0.5..0.5, height 0..1)
// at two levels of detail and placed with a position, a turn about the vertical axis and a scale per axis, so the
// renderer draws one instanced set per module and the arena collides with the very same triangles (full level).
// Everything here is a pure function of the course and the field: no renderer state, no clock, no Math.random.
import { Vec3, Quat, mat4, makeRng } from '../../math.js';
import { InstanceSet } from '../lod.js';
import { Geo, QX, QY, QZ, DET } from '../geo.js';
import { rimOut, TRENCH_DEPTH } from './trench.js';

export const QUAY = 40; // the race's greebles on the rim deck stay within this many metres of the trench's edge; beyond it the station's blocks stand
// The race's rim and lit chunks without the greebles farther from the trench than QUAY: a map from each chunk geometry
// that loses triangles to its copy without them (the vertices are shared, only the triangle list is shorter)
export function stripGreebles(bits, t) {
  const drop = new Map(), add = (g, a, b) => { if (!drop.has(g)) drop.set(g, []); drop.get(g).push([a, b]); };
  for (const b of bits) { if (Math.abs(b.lat) <= t.w[b.i] + QUAY) continue; add(b.g, b.t0, b.t1); if (b.lg) add(b.lg, b.l0, b.l1); }
  const out = new Map();
  for (const [g, rs] of drop) { rs.sort((a, b) => a[0] - b[0]); const f = new Geo(); f.p = g.p; f.n = g.n; f.c = g.c; f.m = g.m; f.i = []; let r = 0;
    for (let k = 0; k < g.i.length; k += 3) { while (r < rs.length && k >= rs[r][1]) r++; if (r < rs.length && k >= rs[r][0]) continue; f.i.push(g.i[k], g.i[k + 1], g.i[k + 2]); }
    out.set(g, f); }
  return out;
}
export const DECK_TOP = 17.0; // the platform's deck: 0.6-1 m under the race's rim deck (17.64-18.0), which sits on it like a quay
const DECK_BOT = 5.0;
const C = { steel: [0.27, 0.27, 0.29], dark: [0.12, 0.12, 0.13], ind: [0.25, 0.23, 0.21], rust: [0.36, 0.21, 0.13], paint: [0.47, 0.45, 0.41], pale: [0.6, 0.59, 0.56],
  teal: [0.16, 0.29, 0.31], hazard: [0.86, 0.6, 0.08], red: [0.46, 0.11, 0.07], conc: [0.37, 0.36, 0.34], deck: [0.2, 0.2, 0.21], road: [0.11, 0.11, 0.12], blue: [0.15, 0.21, 0.31] };
const LA = [1, 0.55, 0.2, 1], LO = [1, 0.38, 0.08, 1], LB = [0.45, 0.8, 1, 1], LR = [1, 0.15, 0.1, 1], LW = [1, 0.86, 0.66, 1];
const col4 = c => c.length === 4 ? c : [...c, 0];
const B = (g, x0, x1, y0, y1, z0, z1, c, q) => g.at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, q || null).box(x1 - x0, y1 - y0, z1 - z0, col4(c));
const CY = (g, x, z, r0, r1, y0, y1, seg, c, caps = true) => g.at(x, (y0 + y1) / 2, z, QX(-90)).cyl(r0, r1, y1 - y0, seg, col4(c), caps);
const REV = (g, x, z, prof, seg, c) => g.at(x, 0, z, QX(-90)).lathe(prof, seg, col4(c));
const str = (g, m = 0.6, r = 0.5) => g.mat(m, r, 1, DET.struct), fac = g => g.mat(0.5, 0.55, 1, 9), lit = (g, k = 3) => g.mat(0, 0.4, k, 0), plain = (g, m = 0.5, r = 0.55) => g.mat(m, r, 1, 0);
// a gable along x over the box x0..x1, z0..z1, from y0 up to the ridge at y1 (outward winding)
function gable(g, x0, x1, y0, y1, z0, z1, c) {
  g.at(0, 0, 0); const k = col4(c), zm = (z0 + z1) / 2, ly = y1 - y0, lz = zm - z0, l = Math.hypot(ly, lz), ny = lz / l, nz = ly / l;
  let a = g.v(x0, y0, z0, 0, ny, -nz, k), b = g.v(x0, y1, zm, 0, ny, -nz, k), c2 = g.v(x1, y1, zm, 0, ny, -nz, k), d = g.v(x1, y0, z0, 0, ny, -nz, k); g.quad(a, b, c2, d);
  a = g.v(x0, y0, z1, 0, ny, nz, k); b = g.v(x1, y0, z1, 0, ny, nz, k); c2 = g.v(x1, y1, zm, 0, ny, nz, k); d = g.v(x0, y1, zm, 0, ny, nz, k); g.quad(a, b, c2, d);
  a = g.v(x0, y0, z0, -1, 0, 0, k); b = g.v(x0, y0, z1, -1, 0, 0, k); c2 = g.v(x0, y1, zm, -1, 0, 0, k); g.tri(a, b, c2);
  a = g.v(x1, y0, z0, 1, 0, 0, k); b = g.v(x1, y1, zm, 1, 0, 0, k); c2 = g.v(x1, y0, z1, 1, 0, 0, k); g.tri(a, b, c2);
}

// The module library. s: [w0, w1, d0, d1, h0, h1] in metres (round modules: w = d); core: a box certainly solid (unit
// space) for the occlusion culling; b(g, L): the module in unit space, L = the lite level (same silhouette, no small parts).
export const FMOD = {
  hall: { core: [-.5, .5, 0, .8, -.5, .5], s: [80, 190, 50, 105, 34, 80], b: (g, L) => { // smelter hall: clad walls, eaves, sawtooth roof with glazing, pilasters, lit clerestory, doors
    fac(g); B(g, -.5, .5, 0, .8, -.5, .5, C.paint); str(g); B(g, -.515, .515, .8, .835, -.515, .515, C.dark);
    const n = L ? 3 : 6; for (let k = 0; k < n; k++) { const x0 = -.5 + k / n, x1 = x0 + 1 / n; g.at((x0 + x1) / 2, .885, 0, QZ(-24)).box(1.06 / n, .02, .98, col4(C.steel)); if (!L) { lit(g, 0.9); B(g, x1 - .007, x1 - .002, .835, .93, -.46, .46, LA); str(g); } }
    if (!L) for (let k = 0; k <= 12; k++) { const x = -.5 + k / 12; B(g, x - .004, x + .004, 0, .8, -.509, -.5, C.dark); B(g, x - .004, x + .004, 0, .8, .5, .509, C.dark); }
    lit(g, 2.2); B(g, -.48, .48, .7, .715, -.504, -.5, LA); B(g, -.48, .48, .7, .715, .5, .504, LA);
    str(g); B(g, -.506, -.5, 0, .48, -.2, .2, C.dark); B(g, .5, .506, 0, .48, -.2, .2, C.dark); lit(g, 2.6); B(g, -.51, -.5, .48, .5, -.21, .21, LW); B(g, .5, .51, .48, .5, -.21, .21, LW);
    if (!L) { str(g); for (const [x, z] of [[-.3, .25], [.1, -.25], [.36, .18]]) CY(g, x, z, .018, .018, .835, 1, 8, C.steel); } } },
  shed: { core: [-.5, .5, 0, .62, -.5, .5], s: [36, 78, 22, 44, 12, 24], b: (g, L) => { // workshop: clad box, gable roof, roller doors, a lamp over each
    fac(g); B(g, -.5, .5, 0, .62, -.5, .5, [0.44, 0.3, 0.22]); str(g); B(g, -.52, .52, .62, .64, -.53, .53, C.dark); gable(g, -.52, .52, .64, 1, -.53, .53, C.steel);
    plain(g, .6, .5); for (const x of L ? [0] : [-.25, .25]) { B(g, x - .12, x + .12, 0, .42, -.506, -.5, C.dark); lit(g, 3); B(g, x - .03, x + .03, .47, .5, -.53, -.5, LW); plain(g, .6, .5); } } },
  block: { core: [-.5, .5, 0, .7, -.5, .5], s: [16, 40, 14, 30, 7, 20], b: (g, L) => { // machinery block: transformer / pump house with fins, pipes and a status light
    str(g); B(g, -.5, .5, 0, .7, -.5, .5, C.steel); B(g, -.42, .42, .7, .82, -.4, .4, C.dark);
    if (!L) { for (let k = 0; k < 7; k++) { const x = -.42 + k * .14; B(g, x - .02, x + .02, .08, .62, .5, .56, C.dark); } CY(g, -.32, -.2, .07, .07, .82, 1, 10, C.paint); g.at(.1, .35, -.5, QX(0)).cyl(.08, .08, .3, 10, col4(C.paint)); }
    lit(g, 4); B(g, .3, .36, .82, .86, .28, .34, [0.3, 1, 0.5, 1]); } },
  stack: { core: [-.3, .3, 0, .95, -.3, .3], s: [11, 22, 11, 22, 110, 240], b: (g, L) => { // chimney: tapered shell, bands, a glowing ring, dark lip, red warning lights
    const seg = L ? 8 : 24; str(g, .5, .6); CY(g, 0, 0, .5, .4, 0, 1, seg, C.conc, false); CY(g, 0, 0, .37, .37, .9, .96, seg, C.dark);
    if (!L) for (const y of [.2, .4, .6, .8, .95]) CY(g, 0, 0, .5 - .1 * y + .03, .5 - .1 * y + .03, y - .012, y + .012, seg, C.dark);
    lit(g, 3); CY(g, 0, 0, .5 - .1 * .3 + .02, .5 - .1 * .3 + .02, .29, .305, seg, LO); lit(g, 4); CY(g, 0, 0, .385, .385, .96, .99, seg, LO, false);
    if (!L) { lit(g, 5); for (const a of [0, 2.09, 4.19]) B(g, Math.cos(a) * .43 - .02, Math.cos(a) * .43 + .02, .9, .92, Math.sin(a) * .43 - .02, Math.sin(a) * .43 + .02, LR); } } },
  furnace: { core: [-.3, .3, 0, .8, -.3, .3], s: [28, 42, 28, 42, 72, 120], b: (g, L) => { // blast furnace: bellied shell on a cast house, bustle ring, downcomer, glowing tap
    const seg = L ? 8 : 24; str(g, .55, .55); B(g, -.5, .5, 0, .16, -.5, .5, C.steel);
    REV(g, 0, 0, [[.3, .16], [.36, .3], [.38, .5], [.3, .72], [.2, .8], [.18, .86]], seg, C.rust); CY(g, 0, 0, .41, .41, .36, .4, seg, C.dark);
    CY(g, 0, 0, .16, .12, .86, .96, seg, C.steel); if (!L) { for (const a of [.6, 2.6, 4.6]) { const x = Math.cos(a) * .12, z = Math.sin(a) * .12; g.at(x, .97, z, QX(-90)).cyl(.035, .035, .1, 8, col4(C.dark)); }
      g.at(.27, .62, 0, QZ(40)).cyl(.05, .05, .5, 10, col4(C.steel)); CY(g, .42, 0, .06, .06, .16, .78, 10, C.steel); }
    lit(g, 5); B(g, -.12, .12, .04, .12, -.505, -.5, LO); lit(g, 2.5); CY(g, 0, 0, .382, .382, .45, .47, seg, LA); } },
  tank: { core: [-.35, .35, 0, .75, -.35, .35], s: [16, 34, 16, 34, 14, 32], b: (g, L) => { // storage tank: shell, dome, bands, stair and a ring of lamps
    const seg = L ? 10 : 28; plain(g, .2, .7); CY(g, 0, 0, .5, .5, 0, .82, seg, C.pale); REV(g, 0, 0, [[.5, .82], [.44, .9], [.3, .97], [.0001, 1]], seg, C.pale);
    str(g); if (!L) { for (const y of [.25, .55]) CY(g, 0, 0, .506, .506, y, y + .02, seg, C.dark); for (let k = 0; k < 8; k++) { const y = .05 + k * .1, a = k * .32; B(g, Math.cos(a) * .51 - .03, Math.cos(a) * .51 + .03, y, y + .012, Math.sin(a) * .51 - .03, Math.sin(a) * .51 + .03, C.dark); } }
    lit(g, 3); CY(g, 0, 0, .505, .505, .8, .815, seg, LW); } },
  silo: { core: [-.45, .45, .15, .9, -.45, .45], s: [24, 36, 24, 36, 44, 78], b: (g, L) => { // four silos on hoppers with a head house and a gallery
    const seg = L ? 8 : 20; plain(g, .4, .6); for (const [x, z] of [[-.25, -.25], [.25, -.25], [-.25, .25], [.25, .25]]) { CY(g, x, z, .24, .24, L ? .1 : .22, .86, seg, C.conc); if (!L) CY(g, x, z, .03, .24, .1, .22, seg, C.conc); if (!L) CY(g, x, z, .02, .02, 0, .1, 6, C.dark); }
    str(g); B(g, -.5, .5, .86, .92, -.5, .5, C.dark); fac(g); B(g, -.2, .2, .92, 1, -.3, .3, C.ind); lit(g, 2.6); B(g, -.5, .5, .875, .885, -.505, -.5, LA); B(g, -.5, .5, .875, .885, .5, .505, LA);
    if (!L) { str(g); for (const x of [-.45, .45]) for (const z of [-.45, .45]) B(g, x - .015, x + .015, 0, .22, z - .015, z + .015, C.dark); } } },
  cooling: { s: [56, 84, 56, 84, 80, 140], b: (g, L) => { // cooling tower: hyperboloid shell on columns, lit rim
    g.mat(0, 0.85, 1, DET.struct); REV(g, 0, 0, [[.5, .06], [.45, .25], [.38, .55], [.35, .75], [.36, .9], [.39, 1]], L ? 12 : 32, C.conc);
    str(g); const n = L ? 8 : 20; for (let k = 0; k < n; k++) { const a = k / n * 6.283; B(g, Math.cos(a) * .48 - .012, Math.cos(a) * .48 + .012, 0, .07, Math.sin(a) * .48 - .012, Math.sin(a) * .48 + .012, C.dark); }
    lit(g, 2); CY(g, 0, 0, .392, .392, .985, 1, L ? 12 : 32, LA, false); } },
  rack: { s: [60, 180, 8, 10, 13, 19], b: (g, L) => { // pipe rack: portal frames along x, pipes on two levels, a lit catwalk rail
    str(g, .7, .45); const n = L ? 3 : 9; for (let k = 0; k < n; k++) { const x = -.5 + (k + .5) / n; for (const z of [-.42, .42]) B(g, x - .006, x + .006, 0, .95, z - .04, z + .04, C.steel); B(g, x - .008, x + .008, .55, .6, -.46, .46, C.steel); B(g, x - .008, x + .008, .9, .96, -.46, .46, C.steel); }
    B(g, -.5, .5, .55, .6, -.46, -.4, C.dark); B(g, -.5, .5, .55, .6, .4, .46, C.dark);
    plain(g, .7, .4); const P = [[.66, -.25, .1, C.paint], [.66, .05, .12, C.rust], [.66, .3, .08, C.pale], [1.02, -.2, .13, C.teal], [1.02, .2, .1, C.paint]];
    for (const [y, z, r, c] of L ? P.slice(0, 1) : P) g.at(0, y, z, QY(90)).cyl(r, r, 1, L ? 5 : 12, col4(c), !L);
    if (!L) { lit(g, 2.4); B(g, -.5, .5, .962, .97, .45, .46, LA); } } },
  gantry: { s: [44, 72, 10, 14, 30, 42], b: (g, L) => { // gantry crane over the yard: two braced legs, the girder, trolley, cab and lamps
    str(g, .6, .5); for (const x of [-.46, .46]) { for (const z of [-.42, .42]) B(g, x - .025, x + .025, 0, .9, z - .06, z + .06, C.hazard); B(g, x - .03, x + .03, 0, .04, -.5, .5, C.dark); if (!L) { g.at(x, .45, 0, QX(52)).box(.025, .06, .95, col4(C.hazard)); } }
    B(g, -.5, .5, .88, .96, -.42, .42, C.hazard); B(g, -.5, .5, .96, 1, -.46, .46, C.dark); B(g, -.08, .08, .78, .88, -.3, .3, C.steel);
    if (!L) { B(g, -.01, .01, .5, .78, -.01, .01, C.dark); B(g, -.07, .07, .46, .5, -.2, .2, C.hazard); B(g, .32, .42, .74, .88, -.38, -.2, C.steel); }
    lit(g, 4); for (const x of [-.3, 0, .3]) B(g, x - .02, x + .02, .865, .88, -.06, .06, LW); } },
  containers: { s: [30, 60, 12, 24, 7, 13], b: (g, L) => { // container stacks: rows of boxes in faded liveries
    plain(g, .5, .65); const P = [[0.32, 0.2, 0.14], [0.17, 0.25, 0.26], [0.36, 0.34, 0.31], [0.17, 0.2, 0.27], [0.33, 0.13, 0.1], [0.38, 0.32, 0.16]], nx = 4, nz = 2, ny = 3;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const h = 1 + ((i * 7 + k * 3) % ny), x0 = -.5 + i / nx, z0 = -.5 + k / nz;
      for (let y = 0; y < h; y++) B(g, x0 + .01, x0 + 1 / nx - .01, y / ny, (y + 1) / ny - .02, z0 + .02, z0 + 1 / nz - .02, P[(i * 5 + k * 3 + y * 2) % P.length]); } } },
  radiator: { s: [40, 90, 6, 10, 30, 56], b: (g, L) => { // radiator array: a manifold and a row of tall fins with glowing edges
    str(g); B(g, -.5, .5, 0, .12, -.5, .5, C.steel); const n = L ? 5 : 10;
    for (let k = 0; k < n; k++) { const x = -.45 + k * .9 / (n - 1); plain(g, .7, .35); B(g, x - .012, x + .012, .12, 1, -.4, .4, C.dark); lit(g, 1.3); B(g, x - .014, x + .014, .97, 1, -.4, .4, [1, 0.32, 0.12, 1]); }
    if (!L) { str(g); g.at(0, .1, 0, QY(90)).cyl(.08, .08, 1, 10, col4(C.paint)); } } },
  pad: { s: [40, 56, 40, 56, 1.4, 1.4], b: (g, L) => { // landing pad: a raised disc with a lit ring and a marked centre
    str(g); CY(g, 0, 0, .5, .5, 0, .8, L ? 12 : 40, C.steel); lit(g, 2.5); CY(g, 0, 0, .46, .46, .8, 1, L ? 12 : 40, [0.4, 0.9, 1, 1]); plain(g, .3, .6); CY(g, 0, 0, .43, .43, .8, 1.04, L ? 12 : 40, C.dark);
    lit(g, 1.6); B(g, -.2, -.14, 1.04, 1.1, -.2, .2, LA); B(g, .14, .2, 1.04, 1.1, -.2, .2, LA); B(g, -.14, .14, 1.04, 1.1, -.03, .03, LA); } },
  ctower: { core: [-.25, .25, 0, .8, -.25, .25], s: [10, 14, 10, 14, 36, 62], b: (g, L) => { // control tower: shaft, glazed cab, antenna and beacon
    str(g); B(g, -.3, .3, 0, .8, -.3, .3, C.paint); B(g, -.5, .5, .8, .82, -.5, .5, C.dark); lit(g, 1.2); B(g, -.48, .48, .82, .9, -.48, .48, [0.55, 0.85, 1, 1]); str(g); B(g, -.52, .52, .9, .93, -.52, .52, C.dark);
    if (!L) { B(g, -.02, .02, .93, 1, -.02, .02, C.dark); for (const y of [.2, .4, .6]) B(g, -.31, .31, y, y + .01, -.31, .31, C.dark); } lit(g, 5); B(g, -.04, .04, .99, 1.01, -.04, .04, LR); } },
  mast: { s: [4, 6, 4, 6, 40, 70], b: (g, L) => { // floodlight mast: lattice legs, braces, a lamp head
    str(g, .7, .5); for (const [x, z] of [[-.35, -.35], [.35, -.35], [-.35, .35], [.35, .35]]) B(g, x - .06, x + .06, 0, .94, z - .06, z + .06, C.steel);
    if (!L) for (let k = 0; k < 6; k++) { const y = .08 + k * .15; B(g, -.4, .4, y, y + .012, -.38, -.32, C.steel); B(g, -.4, .4, y, y + .012, .32, .38, C.steel); B(g, -.38, -.32, y, y + .012, -.4, .4, C.steel); B(g, .32, .38, y, y + .012, -.4, .4, C.steel); }
    B(g, -.9, .9, .94, .97, -.5, .5, C.dark); lit(g, 6); B(g, -.85, .85, .935, .945, -.45, .45, LW); } },
  tower: { core: [-.22, .22, 0, .7, -.22, .22], s: [16, 24, 16, 24, 150, 235], b: (g, L) => { // transmitter tower: tapering lattice, equipment decks, dishes, beacons
    str(g, .65, .5); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.at(x * .32, .45, z * .32, QZ(-x * 4.2).multiply(QX(z * 4.2))).box(.06, .9, .06, col4(C.steel));
    if (!L) for (let k = 1; k < 9; k++) { const y = k * .1, r = .45 - y * .3; B(g, -r, r, y, y + .006, -r, -r + .03, C.steel); B(g, -r, r, y, y + .006, r - .03, r, C.steel); B(g, -r, -r + .03, y, y + .006, -r, r, C.steel); B(g, r - .03, r, y, y + .006, -r, r, C.steel); }
    for (const y of [.35, .62]) { B(g, -.3, .3, y, y + .03, -.3, .3, C.dark); fac(g); B(g, -.2, .2, y + .03, y + .07, -.2, .2, C.ind); str(g, .65, .5); }
    B(g, -.03, .03, .9, 1, -.03, .03, C.dark); if (!L) { plain(g, .3, .5); g.at(.26, .69, 0, QZ(70)).cyl(.0, .14, .05, 14, col4(C.pale)); g.at(0, .4, -.26, QX(-70)).cyl(.0, .12, .05, 14, col4(C.pale)); }
    lit(g, 5); for (const y of [.5, .8, 1]) B(g, -.035, .035, y - .01, y + .005, -.035, .035, LR); } },
};
export const FKINDS = Object.keys(FMOD);
const FACADE = new Set(['hall', 'shed', 'silo', 'tower']); // the modules with industrial cladding (detail id 9)

// ---------------------------------------------------------------------------------------------------------------
// Layout. field: { minX, maxX, minZ, maxZ } (the arena's field); reach: how far past the field the arena collides.
// Returns the platform, the roads and every placement [k, x, y, z, w, h, d, yaw, tint, f] (f 0: within the collision
// reach, 2: beyond it, drawn only).
export function foundryLayout(t, G, field, reach = 150) {
  const rng = makeRng(t.def.seed * 31 + 7), N = t.N, DEPTH = TRENCH_DEPTH;
  // the platform: the field and 650 m around it, and every one of the race's stacks, towers and halls with room to spare
  let x0 = field.minX - 650, x1 = field.maxX + 650, z0 = field.minZ - 650, z1 = field.maxZ + 650;
  const R = s => s.kind === 'hall' ? Math.hypot(s.sx, s.sz) / 2 : s.r;
  for (const s of G.shapes) { x0 = Math.min(x0, s.x - R(s) - 80); x1 = Math.max(x1, s.x + R(s) + 80); z0 = Math.min(z0, s.z - R(s) - 80); z1 = Math.max(z1, s.z + R(s) + 80); }
  x0 = Math.floor(x0 / 40) * 40; z0 = Math.floor(z0 / 40) * 40; x1 = Math.ceil(x1 / 40) * 40; z1 = Math.ceil(z1 / 40) * 40;
  const plat = { minX: x0, maxX: x1, minZ: z0, maxZ: z1 };
  // the deck's cut: 2 m cells where the trench is open at the rim's level (the corridor, its machinery recesses and
  // 1.5 m behind its back walls, under the rim deck); occupancy at 4 m: 1 the trench and the quay (QUAY m of the rim deck, with 10 m
  // around), 2 the race's big structures, 3 placed modules, 4 roads
  const cs = 2, cnx = Math.ceil((x1 - x0) / cs), cnz = Math.ceil((z1 - z0) / cs), cut = new Uint8Array(cnx * cnz);
  const os = 4, onx = Math.ceil((x1 - x0) / os), onz = Math.ceil((z1 - z0) / os), occ = new Uint8Array(onx * onz);
  const P0 = new Vec3(), P1 = new Vec3();
  for (let i = 0; i < N; i++) { const j = t.wrapIdx(i + 1);
    for (let u = 0; u < 8; u++) { const f = u / 8, w = t.w[i] + (t.w[j] - t.w[i]) * f;
      for (const s of [-1, 1]) { const lim = u % 4 ? w + DEPTH + 1.5 : w + Math.max(DEPTH + 1.5, Math.min(rimOut(t, i, s), QUAY) + 8); // the quay and its margin at every 4th step (4 m cells), the cut at every step
        for (let x = 0; x <= lim; x += x <= w + DEPTH + 1.5 ? 1 : 2) { P0.copy(t.pointAt(i, s * x, t.h[i])); P1.copy(t.pointAt(j, s * x, t.h[j])); const px = P0.x + (P1.x - P0.x) * f, pz = P0.z + (P1.z - P0.z) * f;
          if (x <= w + DEPTH + 1.5) { const ci = Math.floor((px - x0) / cs), ck = Math.floor((pz - z0) / cs); if (ci >= 0 && ck >= 0 && ci < cnx && ck < cnz) cut[ck * cnx + ci] = 1; }
          const oi = Math.floor((px - x0) / os), ok = Math.floor((pz - z0) / os); if (oi >= 0 && ok >= 0 && oi < onx && ok < onz) occ[ok * onx + oi] = 1; } } } }
  // fill the gaps the sampling may leave in the cut (a cell between two cut cells in a row or column is cut)
  for (let k = 0; k < cnz; k++) for (let i = 1; i < cnx - 1; i++) if (!cut[k * cnx + i] && cut[k * cnx + i - 1] && cut[k * cnx + i + 1]) cut[k * cnx + i] = 1;
  for (let k = 1; k < cnz - 1; k++) for (let i = 0; i < cnx; i++) if (!cut[k * cnx + i] && cut[(k - 1) * cnx + i] && cut[(k + 1) * cnx + i]) cut[k * cnx + i] = 1;
  const mark = (ax0, ax1, az0, az1, v, only0 = false) => { const i0 = Math.max(0, Math.floor((ax0 - x0) / os)), i1 = Math.min(onx - 1, Math.floor((ax1 - x0) / os)), k0 = Math.max(0, Math.floor((az0 - z0) / os)), k1 = Math.min(onz - 1, Math.floor((az1 - z0) / os));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) if (!only0 || !occ[k * onx + i]) occ[k * onx + i] = v; };
  const free = (ax0, ax1, az0, az1, allow = 0) => { if (ax0 < x0 + 30 || ax1 > x1 - 30 || az0 < z0 + 30 || az1 > z1 - 30) return false;
    const i0 = Math.floor((ax0 - x0) / os), i1 = Math.floor((ax1 - x0) / os), k0 = Math.floor((az0 - z0) / os), k1 = Math.floor((az1 - z0) / os);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) { const v = occ[k * onx + i]; if (v && v !== allow) return false; } return true; };
  for (const s of G.shapes) { const r = R(s) + 12, ca = Math.cos(s.yaw * Math.PI / 180 || 0), sa = Math.sin(s.yaw * Math.PI / 180 || 0); // its own footprint (a turned hall, a round stack or tower) and 12 m around it
    for (let k = Math.max(0, Math.floor((s.z - r - z0) / os)); k <= Math.min(onz - 1, Math.floor((s.z + r - z0) / os)); k++) for (let i = Math.max(0, Math.floor((s.x - r - x0) / os)); i <= Math.min(onx - 1, Math.floor((s.x + r - x0) / os)); i++) {
      const dx = x0 + (i + 0.5) * os - s.x, dz = z0 + (k + 0.5) * os - s.z, inside = s.kind === 'hall' ? Math.abs(dx * ca - dz * sa) < s.sx / 2 + 12 && Math.abs(dx * sa + dz * ca) < s.sz / 2 + 12 : Math.hypot(dx, dz) < s.r + 12;
      if (inside) occ[k * onx + i] = 2; } }
  // roads: a grid of avenues (every third a wide one) with jittered spacing
  const roads = [], lines = (a0, a1) => { const out = []; let v = a0 + 60 + rng() * 60, k = 0; while (v < a1 - 60) { const wide = k % 3 === 1, wd = wide ? 34 : 22; out.push([v, wd]); v += wd + 140 + rng() * 80; k++; } return out; };
  const xl = lines(x0, x1), zl = lines(z0, z1);
  for (const [v, wd] of xl) { roads.push({ x0: v, x1: v + wd, z0, z1, ax: 'z', wide: wd > 30 }); mark(v, v + wd - 0.01, z0, z1, 4, true); }
  for (const [v, wd] of zl) { roads.push({ x0, x1, z0: v, z1: v + wd, ax: 'x', wide: wd > 30 }); mark(x0, x1, v, v + wd - 0.01, 4, true); }
  // the blocks between the roads
  const xs = [[x0, xl[0][0]]], zs = [[z0, zl[0][0]]];
  for (let k = 0; k < xl.length; k++) xs.push([xl[k][0] + xl[k][1], k + 1 < xl.length ? xl[k + 1][0] : x1]);
  for (let k = 0; k < zl.length; k++) zs.push([zl[k][0] + zl[k][1], k + 1 < zl.length ? zl[k + 1][0] : z1]);
  const L = [], inReach = (x, z, r) => x + r > field.minX - reach && x - r < field.maxX + reach && z + r > field.minZ - reach && z - r < field.maxZ + reach;
  const tints = { tank: [[0.85, 0.85, 0.85], [0.55, 0.62, 0.62], [0.78, 0.6, 0.5], [0.9, 0.86, 0.74], [0.6, 0.6, 0.62]], hall: [[1, 1, 1], [0.9, 0.95, 1.05], [1.08, 0.98, 0.9]], shed: [[1, 1, 1], [0.7, 0.85, 1.1], [1.1, 1, 0.85]] };
  const stacks = [], beacons = [];
  const SMALL = new Set(['block', 'mast', 'containers', 'shed', 'ctower', 'gantry', 'pad', 'rack']), farOut = (x, z) => Math.max(field.minX - x, x - field.maxX, field.minZ - z, z - field.maxZ) > 260;
  const put = (k, x, z, w, h, d, yaw, allow = 0, gap = 4, y = DECK_TOP) => { if (SMALL.has(k) && farOut(x, z)) return false; const turned = Math.abs(Math.sin(yaw)) > 0.5, hx = (turned ? d : w) / 2 + gap, hz = (turned ? w : d) / 2 + gap;
    if (!free(x - hx, x + hx, z - hz, z + hz, allow)) return false; mark(x - hx + gap, x + hx - gap, z - hz + gap, z + hz - gap, 3);
    const tl = tints[k], tint = tl ? tl[Math.floor(rng() * tl.length)] : [0.92 + rng() * 0.16, 0.92 + rng() * 0.16, 0.92 + rng() * 0.16];
    L.push([k, x, y, z, w, h, d, yaw, tint, inReach(x, z, Math.hypot(w, d) / 2) ? 0 : 2]);
    if (k === 'stack') stacks.push(new Vec3(x, y + h + 2, z)); if (k === 'furnace') stacks.push(new Vec3(x, y + h * 0.97, z));
    if (h > 90) beacons.push(new Vec3(x, y + h + 1, z)); return true; };
  const S = k => FMOD[k].s, lerp = (a, b) => a + (b - a) * rng();
  const sized = k => { const s = S(k), w = lerp(s[0], s[1]), round = s[0] === s[2] && s[1] === s[3]; return [w, round ? w : lerp(s[2], s[3]), lerp(s[4], s[5])]; };
  // try a module of kind k somewhere in the rectangle (a few tries), turned with the block or across it
  const tryIn = (k, bx0, bx1, bz0, bz1, tries = 10, size = null, yaw0 = null) => { for (let n = 0; n < tries; n++) { const [w, d, h] = size || sized(k), yaw = yaw0 ?? (rng() < 0.5 ? 0 : Math.PI / 2), turned = yaw !== 0;
    const hx = (turned ? d : w) / 2, hz = (turned ? w : d) / 2; if (bx1 - bx0 < 2 * hx + 4 || bz1 - bz0 < 2 * hz + 4) continue;
    const x = lerp(bx0 + hx + 2, bx1 - hx - 2), z = lerp(bz0 + hz + 2, bz1 - hz - 2); if (put(k, x, z, w, h, d, yaw)) return [x, z, w, h, d, yaw]; } return null; };
  const FILL = ['shed', 'shed', 'shed', 'block', 'block', 'tank', 'tank', 'containers', 'silo', 'silo', 'hall', 'hall'];
  const PROG = [['smelter', 22], ['works', 14], ['tanks', 12], ['yard', 10], ['silos', 8], ['cooling', 6], ['radiators', 7], ['pads', 6], ['furnaces', 8], ['landmark', 5], ['open', 2]];
  const tot = PROG.reduce((a, p) => a + p[1], 0), prog = () => { let r = rng() * tot; for (const [p, w] of PROG) { if ((r -= w) < 0) return p; } return 'works'; };
  // a lot of the block, filled by one kind of plant sized to it (the long side of a hall or a radiator row along the lot's)
  const fillLot = (type, a0, a1, c0, c1) => { const lx = a1 - a0, lz = c1 - c0, cx = (a0 + a1) / 2, cz = (c0 + c1) / 2, long = Math.max(lx, lz), short = Math.min(lx, lz), along = lx >= lz ? 0 : Math.PI / 2, G2 = 8;
    const row = (k, n, size, gap = 6) => { let ok = 0; const step = (long - G2) / n; for (let j = 0; j < n; j++) { const u = -long / 2 + G2 / 2 + step * (j + 0.5), x = lx >= lz ? cx + u : cx, z = lx >= lz ? cz : cz + u; if (put(k, x, z, ...size(), along, 0, gap)) ok++; } return ok; };
    if (type === 'hall') { if (long < 60 || short < 40) return fillLot('shed', a0, a1, c0, c1); return put('hall', cx, cz, long - G2, lerp(34, 50) + long * 0.15, short - G2, along); }
    if (type === 'shed') { const n = long > 95 ? 2 : 1; return row('shed', n, () => [(long - G2) / n - 8, lerp(12, 24), short - G2]); }
    if (type === 'tanks') { const D = Math.min(34, Math.max(16, short / 2 - 8)), h = lerp(16, 30), na = Math.max(1, Math.floor((long - 6) / (D + 7))), nb = Math.max(1, Math.floor((short - 6) / (D + 7)));
      let ok = 0; for (let a = 0; a < na; a++) for (let b = 0; b < nb; b++) { const u = (a - (na - 1) / 2) * (D + 7), v = (b - (nb - 1) / 2) * (D + 7); if (put('tank', cx + (lx >= lz ? u : v), cz + (lx >= lz ? v : u), D, h, D, 0, 0, 2)) ok++; } return ok; }
    if (type === 'silos') { const D = Math.min(36, Math.max(24, short - 12)); return row('silo', Math.max(1, Math.floor((long - 6) / (D + 8))), () => [D, lerp(44, 78), D], 3); }
    if (type === 'stacks') { const n = long > 90 ? 3 : 2, r = lerp(11, 20); const ok = row('stack', n, () => [r, lerp(110, 240), r], 6); tryIn('block', a0, a1, c0, c1, 4); return ok; }
    if (type === 'yard') { const d = lerp(12, 20), rows = Math.max(1, Math.floor((short - 8) / (d + 6))); let ok = 0;
      for (let b = 0; b < rows; b++) { const v = (b - (rows - 1) / 2) * (d + 6), x = lx >= lz ? cx : cx + v, z = lx >= lz ? cz + v : cz; if (put('containers', x, z, long - 14, lerp(7, 13), d, along, 0, 2)) ok++; }
      if (ok && long > 70) { const u = (rng() - 0.5) * (long - 30), x = lx >= lz ? cx + u : cx, z = lx >= lz ? cz : cz + u; put('gantry', x, z, short - 4, lerp(30, 42), 12, along + Math.PI / 2, 3, 0); } return ok; }
    if (type === 'radiators') { const n = Math.max(1, Math.floor((short - 6) / 20)); let ok = 0; for (let b = 0; b < n; b++) { const v = (b - (n - 1) / 2) * 20, x = lx >= lz ? cx : cx + v, z = lx >= lz ? cz + v : cz; if (put('radiator', x, z, long - 12, lerp(30, 60), 8, along, 0, 2)) ok++; } return ok; }
    if (type === 'furnace') { const D = Math.min(42, Math.max(28, short - 14)); const ok = put('furnace', cx, cz, D, lerp(72, 120), D, 0); tryIn('block', a0, a1, c0, c1, 4); tryIn('tank', a0, a1, c0, c1, 4); return ok; }
    if (type === 'cooling') { if (short < 64) return fillLot('tanks', a0, a1, c0, c1); const D = Math.min(84, short - 8); return put('cooling', cx, cz, D, lerp(80, 140), D, 0); }
    if (type === 'pad') { if (short < 50) return fillLot('shed', a0, a1, c0, c1); const D = Math.min(56, short - 10); const ok = put('pad', cx, cz, D, 1.4, D, 0); tryIn('ctower', a0, a1, c0, c1, 6); return ok; }
    if (type === 'tower') { const ok = put('tower', cx, cz, lerp(16, 24), lerp(150, 235), lerp(16, 24), 0); tryIn('block', a0, a1, c0, c1, 4); tryIn('block', a0, a1, c0, c1, 4); return ok; }
    if (type === 'open') { tryIn('mast', a0, a1, c0, c1, 4); return 1; }
    if (farOut(cx, cz)) return 0; for (let n = 0; n < 6; n++) tryIn(FILL[Math.floor(rng() * FILL.length)], a0, a1, c0, c1, 4); return 1; }; // works: a mix
  const SEQ = { smelter: ['hall', 'stacks', 'hall', 'works'], works: ['shed', 'works', 'shed', 'tanks'], tanks: ['tanks', 'tanks', 'works'], yard: ['yard', 'yard', 'shed'], silos: ['silos', 'shed', 'silos'],
    cooling: ['cooling', 'works', 'cooling'], radiators: ['radiators', 'radiators', 'works'], pads: ['pad', 'works', 'pad'], furnaces: ['furnace', 'stacks', 'furnace', 'tanks'], landmark: ['tower', 'shed', 'works'], open: ['open'] };
  for (const [bx0, bx1] of xs) for (const [bz0, bz1] of zs) {
    const a0 = bx0 + 4, a1 = bx1 - 4, c0 = bz0 + 4, c1 = bz1 - 4; if (a1 - a0 < 30 || c1 - c0 < 30) continue; const p = prog(), seq = SEQ[p], far = farOut((a0 + a1) / 2, (c0 + c1) / 2);
    const nx = Math.max(1, Math.round((a1 - a0) / lerp(70, 110))), nz = Math.max(1, Math.round((c1 - c0) / lerp(70, 110)));
    let j = Math.floor(rng() * seq.length); for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++, j++) { const l0 = a0 + (a1 - a0) * i / nx, l1 = a0 + (a1 - a0) * (i + 1) / nx, m0 = c0 + (c1 - c0) * k / nz, m1 = c0 + (c1 - c0) * (k + 1) / nz;
      if (!fillLot(seq[j % seq.length], l0 + 2, l1 - 2, m0 + 2, m1 - 2) && !far) fillLot('works', l0 + 2, l1 - 2, m0 + 2, m1 - 2); }
    // whatever room is left: workshops, machinery, tanks and container stacks, as long as they fit (not far outside the field, which is seen only from afar)
    if (p !== 'open' && !far) for (let n = 0; n < 8; n++) tryIn(FILL[Math.floor(rng() * FILL.length)], a0, a1, c0, c1, 4);
  }
  // pipe racks along some avenues, over the roadway (ships fly over or under them)
  for (const r of roads) { if (rng() > 0.6) continue; const along = r.ax === 'x', a = along ? r.x0 : r.z0, b = along ? r.x1 : r.z1, c = along ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2;
    for (let v = a + 40 + rng() * 120; v < b - 200; v += 200 + rng() * 220) { const len = lerp(80, 170), hh = lerp(13, 19), x = along ? v + len / 2 : c, z = along ? c : v + len / 2;
      put('rack', x, z, len, hh, 9, along ? 0 : Math.PI / 2, 4, 1); } }
  // light masts along the wide avenues
  for (const r of roads) { if (!r.wide) continue; const along = r.ax === 'x', a = along ? r.x0 : r.z0, b = along ? r.x1 : r.z1;
    for (let v = a + 60, n = 0; v < b - 60; v += 150, n++) { const sd = n % 2 ? 1 : -1, c = along ? (sd < 0 ? r.z0 + 4 : r.z1 - 4) : (sd < 0 ? r.x0 + 4 : r.x1 - 4), x = along ? v : c, z = along ? c : v; put('mast', x, z, 5, lerp(40, 60), 5, 0, 4, 1); } }  
  return { plat, roads, L, stacks, beacons, cut, cut0: { x0, z0, cs, nx: cnx, nz: cnz }, occ, occ0: { x0, z0, os, nx: onx, nz: onz } };
}

// ---------------------------------------------------------------------------------------------------------------
// The platform's own geometry (world space): the deck in tiles of 200 m with the trench cut out and the roads in it
// (tiles within the collision reach are solid), the skirt along the rim deck's outer edge, plinths under the race's
// big structures (all solid where in reach), and what is only seen: road markings, the platform's edge with its
// docking arms and radiators, and other platforms of the station far off.
export function platformGeometry(t, G, lay, field, reach = 150) {
  const { plat, roads, cut, cut0 } = lay, T = 200, tiles = new Map(), rng = makeRng(t.def.seed * 41 + 5), DEPTH = TRENCH_DEPTH;
  const inReach = (ax0, ax1, az0, az1) => ax1 > field.minX - reach && ax0 < field.maxX + reach && az1 > field.minZ - reach && az0 < field.maxZ + reach;
  const tile = (x, z) => { const i = Math.floor((x - plat.minX) / T), k = Math.floor((z - plat.minZ) / T), key = k * 1000 + i;
    if (!tiles.has(key)) { const tx0 = plat.minX + i * T, tz0 = plat.minZ + k * T; tiles.set(key, { key, x0: tx0, z0: tz0, geo: new Geo().mat(0.45, 0.78, 1, DET.struct), solid: inReach(tx0, tx0 + T, tz0, tz0 + T) }); } return tiles.get(key).geo; };
  const roadAt = (x, z) => { for (const r of roads) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return r; return null; };
  const quad = (g, ax0, ax1, az0, az1, c) => { const a = g.v(ax0, DECK_TOP, az0, 0, 1, 0, c), b = g.v(ax0, DECK_TOP, az1, 0, 1, 0, c), cc = g.v(ax1, DECK_TOP, az1, 0, 1, 0, c), d = g.v(ax1, DECK_TOP, az0, 0, 1, 0, c); g.quad(a, b, cc, d); };
  // split a rectangle at the road edges, so each piece is all road or all yard deck, and lay it
  const xe = [...new Set(roads.filter(r => r.ax === 'z').flatMap(r => [r.x0, r.x1]))].sort((a, b) => a - b), ze = [...new Set(roads.filter(r => r.ax === 'x').flatMap(r => [r.z0, r.z1]))].sort((a, b) => a - b);
  const lay2 = (ax0, ax1, az0, az1) => { const xs = [ax0, ...xe.filter(v => v > ax0 && v < ax1), ax1], zs = [az0, ...ze.filter(v => v > az0 && v < az1), az1];
    for (let a = 0; a < xs.length - 1; a++) for (let b = 0; b < zs.length - 1; b++) { const mx = (xs[a] + xs[a + 1]) / 2, mz = (zs[b] + zs[b + 1]) / 2, rd = roadAt(mx, mz);
      const v = 0.92 + 0.16 * ((Math.floor(mx / 40) * 7 + Math.floor(mz / 40) * 13) % 5) / 4, c = rd ? [C.road[0], C.road[1], C.road[2], 0] : [C.deck[0] * v, C.deck[1] * v, C.deck[2] * v, 0];
      quad(tile(mx, mz), xs[a], xs[a + 1], zs[b], zs[b + 1], c); } };
  for (let x = plat.minX; x < plat.maxX; x += 40) for (let z = plat.minZ; z < plat.maxZ; z += 40) {
    const i0 = Math.floor((x - cut0.x0) / cut0.cs), k0 = Math.floor((z - cut0.z0) / cut0.cs), n = 40 / cut0.cs; let any = false;
    for (let k = k0; k < k0 + n && !any; k++) for (let i = i0; i < i0 + n; i++) if (cut[k * cut0.nx + i]) { any = true; break; }
    if (!any) { lay2(x, x + 40, z, z + 40); continue; }
    for (let k = k0; k < k0 + n; k++) { let a = null; for (let i = i0; i <= i0 + n; i++) { const open = i < i0 + n && !cut[k * cut0.nx + i];
      if (open && a === null) a = i; if (!open && a !== null) { lay2(cut0.x0 + a * cut0.cs, cut0.x0 + i * cut0.cs, cut0.z0 + k * cut0.cs, cut0.z0 + (k + 1) * cut0.cs); a = null; } } }
  }
  // the skirt down the rim deck's outer edge to the platform's deck, and its lit lip
  const skirt = new Geo().mat(0.6, 0.55, 1, DET.struct), lip = new Geo().mat(0, 0.4, 2.2, 0), P = (i, x, y) => t.pointAt(i, x, y);
  for (const s of [-1, 1]) { let prev = null; for (let k = 0; k <= t.N; k += 2) { const i = t.wrapIdx(k), lat = s * (t.w[i] + rimOut(t, i, s)), a = P(i, lat, t.h[i]), b = new Vec3(a.x, DECK_TOP - 0.2, a.z);
    const n = new Vec3(t.bin[i].x * s, 0, t.bin[i].z * s).normalize(), ia = skirt.vw(a, n, [0.2, 0.2, 0.21, 0]), ib = skirt.vw(b, n, [0.2, 0.2, 0.21, 0]); if (prev) { if (s > 0) skirt.quad(prev[0], ia, ib, prev[1]); else skirt.quad(prev[0], prev[1], ib, ia); } prev = [ia, ib]; } }
  for (let k = 0; k < t.N; k += 6) for (const s of [-1, 1]) { const i = t.wrapIdx(k), a = P(i, s * (t.w[i] + rimOut(t, i, s) - 0.3), t.h[i] + 0.06); lip.at(a.x, a.y, a.z).box(0.6, 0.12, 0.6, [1, 0.6, 0.2, 1]); }
  // plinths under the race's stacks, cooling towers and halls (they stand at 18 m; the platform's deck is at 17)
  const plinth = new Geo().mat(0.6, 0.55, 1, DET.struct);
  for (const s of G.shapes) { if (s.kind === 'hall') plinth.at(s.x, (DECK_TOP + 18.6) / 2, s.z, QY(s.yaw)).box(s.sx + 6, 18.6 - DECK_TOP, s.sz + 6, [0.21, 0.21, 0.22, 0]);
    else plinth.at(s.x, (DECK_TOP + 18.6) / 2, s.z, QX(-90)).cyl((s.kind === 'tower' ? s.r : s.r) + 4, (s.kind === 'tower' ? s.r : s.r) + 4, 18.6 - DECK_TOP, 32, [0.21, 0.21, 0.22, 0]); }
  // road markings: centre dashes on the avenues, lit studs along the wide ones (seen only: 0.1 m on the deck)
  const marks = new Geo().mat(0.3, 0.5, 1, 0), studs = new Geo().mat(0, 0.4, 2.4, 0), flat = (g, x, y, z, sx, sz, c) => { const a = g.v(x - sx / 2, y, z - sz / 2, 0, 1, 0, c), b = g.v(x - sx / 2, y, z + sz / 2, 0, 1, 0, c), d = g.v(x + sx / 2, y, z + sz / 2, 0, 1, 0, c), e = g.v(x + sx / 2, y, z - sz / 2, 0, 1, 0, c); g.quad(a, b, d, e); };
  for (const r of roads) { const along = r.ax === 'x', a = along ? r.x0 : r.z0, b = along ? r.x1 : r.z1, c = along ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2;
    for (let v = a + 4; v < b - 10; v += 18) { const cut1 = cutAt(lay, along ? v + 4 : c, along ? c : v + 4); if (cut1) continue;
      if (along) flat(marks, v + 4, DECK_TOP + 0.05, c, 8, 0.5, [0.8, 0.62, 0.2, 0]); else flat(marks, c, DECK_TOP + 0.05, v + 4, 0.5, 8, [0.8, 0.62, 0.2, 0]); }
    if (r.wide) for (let v = a + 6; v < b - 6; v += 24) for (const e of [along ? r.z0 + 1.5 : r.x0 + 1.5, along ? r.z1 - 1.5 : r.x1 - 1.5]) { const x = along ? v : e, z = along ? e : v; if (cutAt(lay, x, z)) continue; flat(studs, x, DECK_TOP + 0.06, z, 0.8, 0.8, [0.4, 0.85, 1, 1]); } }
  // the platform's edge: a thick rim with a parapet and beacons, keel beams and radiators hanging below, docking arms
  const edge = new Geo().mat(0.6, 0.55, 1, DET.struct), edgeLit = new Geo().mat(0, 0.4, 3, 0), { minX, maxX, minZ, maxZ } = plat, cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const sides = [[minX, minZ, maxX, minZ, 0, -1], [maxX, minZ, maxX, maxZ, 1, 0], [maxX, maxZ, minX, maxZ, 0, 1], [minX, maxZ, minX, minZ, -1, 0]];
  edge.at(cx, (DECK_TOP + DECK_BOT) / 2 - 0.05, cz).box(maxX - minX, DECK_TOP - DECK_BOT - 0.1, maxZ - minZ, [0.16, 0.16, 0.17, 0]); // the slab under the deck (its top face is hidden by the deck)
  for (const [ax, az, bx, bz, nx, nz] of sides) { const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len, yaw = Math.atan2(dx, dz) * 180 / Math.PI;
    for (let v = 0; v < len; v += 4000) { const m = Math.min(len, v + 4000), px = ax + dx * (v + m) / 2 + nx * 1.5, pz = az + dz * (v + m) / 2 + nz * 1.5;
      edge.at(px, DECK_TOP + 0.9, pz, QY(yaw)).box(3, 1.8, m - v, [0.3, 0.3, 0.32, 0]); edgeLit.at(px + nx * 1.55, DECK_TOP - 2, pz + nz * 1.55, QY(yaw)).box(0.1, 0.5, m - v, [1, 0.5, 0.15, 1]); }
    for (let v = 30; v < len - 20; v += 60) { const px = ax + dx * v + nx * 1.5, pz = az + dz * v + nz * 1.5; edgeLit.at(px, DECK_TOP + 2.2, pz).box(0.8, 0.6, 0.8, (Math.floor(v / 60) % 4) ? [1, 0.7, 0.3, 1] : [1, 0.15, 0.1, 1]); }
    for (let v = 80; v < len - 60; v += 160) { const px = ax + dx * v, pz = az + dz * v, deep = 25 + rng() * 40; edge.at(px - nx * 6, DECK_BOT - deep / 2, pz - nz * 6, QY(yaw)).box(8, deep, 14, [0.17, 0.17, 0.18, 0]); edgeLit.at(px - nx * 1.8, DECK_BOT - deep + 1, pz - nz * 1.8).box(0.8, 0.8, 0.8, [1, 0.15, 0.1, 1]); }
    for (let v = 200; v < len - 200; v += 420 + rng() * 200) { const px = ax + dx * v, pz = az + dz * v, L = 90 + rng() * 90;
      if (rng() < 0.55) { // a docking arm out into the void with a pad at its end
        edge.at(px + nx * L / 2, DECK_TOP - 3, pz + nz * L / 2, QY(yaw + 90)).box(9, 5, L, [0.24, 0.24, 0.26, 0]); edge.at(px + nx * (L + 18), DECK_TOP - 3, pz + nz * (L + 18), QX(-90)).cyl(20, 20, 4, 24, [0.26, 0.26, 0.28, 0]);
        edgeLit.at(px + nx * (L + 18), DECK_TOP - 0.9, pz + nz * (L + 18), QX(-90)).cyl(17, 17, 0.3, 24, [0.4, 0.9, 1, 1]); for (let u = 10; u < L; u += 20) edgeLit.at(px + nx * u, DECK_TOP - 0.4, pz + nz * u).box(0.6, 0.3, 0.6, [1, 0.7, 0.3, 1]); }
      else { for (let f = 0; f < 4; f++) edge.at(px + nx * (8 + f * 0.1) + dx * (f - 1.5) * 26, DECK_BOT - 45, pz + nz * (8 + f * 0.1) + dz * (f - 1.5) * 26, QY(yaw + 90)).box(1.2, 80, 22, [0.1, 0.1, 0.11, 0]);
        edgeLit.at(px + nx * 9, DECK_BOT - 6, pz + nz * 9, QY(yaw)).box(0.3, 1.2, 104, [1, 0.3, 0.1, 1]); } } }
  // other platforms of the station, far off in the haze: slabs with stacks and halls, edge lights
  const far = new Geo().mat(0.5, 0.6, 1, DET.struct), farLit = new Geo().mat(0, 0.4, 3, 0);
  for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + rng() * 0.5, r = 2700 + rng() * 1300, px = cx + Math.cos(a) * r, pz = cz + Math.sin(a) * r, py = -250 + rng() * 420, sx = 500 + rng() * 700, sz = 400 + rng() * 600, yaw = rng() * 90;
    far.at(px, py - 12, pz, QY(yaw)).box(sx, 24, sz, [0.18, 0.18, 0.19, 0]); const q = QY(yaw), ca = Math.cos(yaw * Math.PI / 180), sa = Math.sin(yaw * Math.PI / 180);
    for (let n = 0; n < 14; n++) { const u = (rng() - 0.5) * sx * 0.85, v = (rng() - 0.5) * sz * 0.85, x = px + u * ca + v * sa, z = pz - u * sa + v * ca;
      if (rng() < 0.35) { const h = 80 + rng() * 200, rr = 8 + rng() * 10; far.at(x, py + h / 2, z, QX(-90)).cyl(rr, rr * 0.8, h, 12, [0.3, 0.29, 0.28, 0]); farLit.at(x, py + h * 0.4, z, QX(-90)).cyl(rr * 0.98 + 0.3, rr * 0.98 + 0.3, 2, 12, [1, 0.4, 0.1, 1]); }
      else { const w = 40 + rng() * 120, d = 30 + rng() * 80, h = 20 + rng() * 60; far.at(x, py + h / 2, z, q).box(w, h, d, [0.24, 0.23, 0.22, 0]); farLit.at(x, py + h * 0.7, z, q).box(w + 0.4, 1.5, d * 0.6, [1, 0.5, 0.15, 1]); } }
    for (let n = 0; n < 24; n++) { const u = (n / 24 - 0.5) * sx, x = px + u * ca + sz / 2 * sa, z = pz - u * sa + sz / 2 * ca; farLit.at(x, py + 1, z).box(3, 2, 3, [1, 0.6, 0.25, 1]); } }
  return { tiles: [...tiles.values()], skirt, lip, plinth, marks, studs, edge, edgeLit, far, farLit };
}
export const cutAt = (lay, x, z) => { const c = lay.cut0, i = Math.floor((x - c.x0) / c.cs), k = Math.floor((z - c.z0) / c.cs); return i >= 0 && k >= 0 && i < c.nx && k < c.nz && !!lay.cut[k * c.nx + i]; };

// ---------------------------------------------------------------------------------------------------------------
// Drawing (src/br/view.js): one culled, LOD-bucketed instanced set per module, the platform's meshes, smoke sources.
export function buildFoundryWorld(gfx, lay, pg) {
  const items = [], sets = [], m = mat4.create(), qr = new Quat(), byK = new Map(), RIM = [0.05, 0.045, 0.04];
  for (const e of lay.L) { if (!byK.has(e[0])) byK.set(e[0], []); byK.get(e[0]).push(e); }
  for (const [k, list] of byK) { const gF = new Geo(); FMOD[k].b(gF, false); const gL = new Geo(); FMOD[k].b(gL, true); const bb = gF.bounds();
    const S = new InstanceSet(gfx, [{ mesh: gfx.mesh(gF.build(), list.length), px: 130 }, { mesh: gfx.mesh(gL.build(), list.length), px: 0 }], list.length, { rim: RIM, prog: FACADE.has(k) ? 'pbrCity' : 'pbrStruct', cullPx: 3 }); S.key = k; sets.push(S); // the clad modules need the facade shader
    for (const [, x, y, z, w, h, d, yaw, tint] of list) { qr.setAxisAngle(0, 1, 0, yaw); mat4.compose(m, new Vec3(x, y, z), qr, w, h, d);
      const ex = Math.max(Math.abs(bb.min.x), bb.max.x) * Math.max(w, d), r = Math.hypot(ex, (bb.max.y - bb.min.y) * h / 2, ex); S.add(m, x, y + (bb.min.y + bb.max.y) * h / 2, z, r, tint[0], tint[1], tint[2], 1); }
    items.push(...S.items); }
  const bsOf = g => { const b = g.bounds(); return { x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2, z: (b.min.z + b.max.z) / 2, r: Math.hypot(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) / 2 }; };
  // the deck drawn in pieces of 800 m (the 200 m tiles are for the collision), plates of about 36 m
  const groups = new Map(); for (const tl of pg.tiles) { if (!tl.geo.count) continue; const key = Math.floor(tl.x0 / 800) + ',' + Math.floor(tl.z0 / 800); if (!groups.has(key)) groups.set(key, new Geo()); groups.get(key).merge(tl.geo); }
  for (const g of groups.values()) items.push({ mesh: gfx.mesh(g.build()), visible: true, prog: 'pbrStruct', ds: 0.45, bs: bsOf(g) });
  for (const [g, o] of [[pg.skirt, { prog: 'pbrStruct' }], [pg.plinth, { prog: 'pbrStruct' }], [pg.edge, { prog: 'pbrStruct' }], [pg.far, { prog: 'pbrStruct', maxDist: 9000 }], [pg.marks, { prog: 'pbrStruct', maxDist: 700 }]])
    if (g.count) items.push({ mesh: gfx.mesh(g.build()), visible: true, ...o });
  for (const g of [pg.lip, pg.edgeLit, pg.farLit]) if (g.count) items.push({ mesh: gfx.mesh(g.build()), visible: true, prog: 'pbrStruct' });
  if (pg.studs.count) items.push({ mesh: gfx.mesh(pg.studs.build()), visible: true, prog: 'pbrStruct', maxDist: 900 });
  return { items, sets };
}
