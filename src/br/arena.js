// GALACTIC RUSH V13 — Battle Royale arenas. An arena is a free 3D volume built on a course's world. Its definition is
// data (ARENAS below: the course, the volume, the traffic, the pickups, the spawns); getArena() turns a definition into
// everything the simulation needs, as a pure function (no renderer, no DOM, no clock): the collision world, the moving
// traffic as functions of the round's clock, the pickups, the spawn points and the navigation grid for the AI.
// Neon Spire: the collision of the city comes from cityLayout() and cityModule(), the same layout function and the same
// unit geometry the renderer draws the buildings from, so every building, highway deck and pillar collides where it is
// drawn. The megastructure tunnels, pad rings, girders and lane posts are built here once (structures) and are both
// drawn (src/br/view.js) and collided with from this one geometry.
// V14 — Foundry Trench: the course's geometry comes from trenchGeometry(), the same pure function the race's scene is
// built from, so the trench (walls, machinery, floor plates, the slag below them), the rim deck with everything standing
// on it, the catwalks, the armoured spans, the floodlights and the foundry's stacks, cooling towers and halls all collide
// where they are drawn. Around them the arena stands on the whole orbital station (foundrygen.js): one platform deck
// under the field and 650 m beyond it, with the trench cut out of it, roads and industrial blocks of instanced modules
// (halls, stacks, furnaces, tanks, silos, cooling towers, pipe racks, cranes, yards, radiators, pads, masts, towers),
// plinths under the race's own big structures and a skirt down the rim deck's edge, all collided with from the very
// geometry that is drawn. The field's floor is that deck (the trench goes down to its own floor). The laser gates switch
// with the round's clock; the patrol craft and the haulers are traffic on the round's clock (trench.js: foundryPaths).
// V15 — Pelagos: the course's scenery (the installations beside the corridor, the loops and their towers, the truss
// bridges, decks, risers, racks, the island and its lighthouse, the buoys) is the race's own: the race's builder runs
// with a recording renderer (pelagos.js, o.arena) and the arena collides with the very triangles it hands over. Around
// it the arena stands in the whole extraction field and sea city (pelagosgen.js): platform clusters with bridges,
// floating city blocks, habitat towers, tankers at their buoys, parked wind turbines, wave farms, islets, a harbour on
// the island, all instanced modules collided with from the very geometry that is drawn. The floor is the sea's surface;
// the patrol craft are traffic on the round's clock (the race's own paths), and the course's spar buoys and the crane
// barge's load move with it as in the race (pelagos.js: bobOffset, swingQuat), solid as capsules round what is drawn.
import { Vec3, Quat, makeRng, clamp } from '../math.js';
import { getTrack } from '../sim/tracks.js';
import { cityLayout, cityModule, ARCH } from '../render/courses/citygen.js';
import { trenchGeometry, foundryPaths, rimOut, TRENCH_DEPTH } from '../render/courses/trench.js';
import { foundryLayout, platformGeometry, stripGreebles, FMOD, DECK_TOP } from '../render/courses/foundrygen.js';
import { buildPelagos, bobOffset, swingQuat } from '../render/courses/pelagos.js';
import { pelagosLayout, unitGeo, isletGeo, swell, swellRay, SEA, SEA_TOP, SWELL_MAX } from '../render/courses/pelagosgen.js';
import { buildPatrol, buildHauler } from '../render/props.js';
import { Geo, QX, QY, QZ, DET } from '../render/geo.js';
import { World, meshFromGeo } from './collide.js';
import { NavGrid } from './nav.js';

export const SHIP_R = 2.2; // the ships' collision radius, as in the race (sim/race.js)

// Half of the depth of the relief the renderer can grow on a facade (citygen.js: RELIEF, REVR), by the shader's detail
// id: the collision surface then lies within 0.8 m of what is drawn, with the relief (higher presets) and without it.
const FACADE_SKIN = { 5: 0.25, 6: 0.75, 7: 0.31, 8: 0.4, 9: 0.28, 20: 0.25, 22: 0.31, 23: 0.7 };
const MODULE_SKIN = { cooling: () => 0.8 };
// V15: a renderer that only keeps what it is handed (Pelagos's scenery is built with it, o.arena): every mesh as its arrays
const RECORDER = { P: {}, w: 960, h: 540, cfg: {}, prog: () => ({}), mesh: (d, n = 0) => ({ d, n: 0, cap: n, data: n ? new Float32Array(n * 20) : null }), uploadInstances() {}, setInstance() {}, freeMesh() {} };
const SOLID_PROG = new Set([undefined, 'v11metal', 'v11metalWet', 'pbrStruct', 'pbrCity', 'v11coast']); // drawn as solid surfaces (the rest: the sea, the sky, rain, light beams) // the cooling tower's ribs, cornice and base columns (up to 1.6 m)

export const ARENAS = {
  spire: {
    id: 'spire', name: 'Neon Spire', sub: 'Mega City', track: 'spire', theme: 'city', ground: -460,
    // the volume: centred on the course's extent, 2000 m x 2000 m, from 80 m above the streets up into the skyline
    centre: [-440, 430], half: 1000, floor: -380, ceil: 300,
    // air traffic: lanes over the street grid at these altitudes (the city's lanes inside the volume); every lane is
    // checked against the buildings when the arena is built, and only free lanes are kept
    traffic: { seed: 4107, lanes: 16, alt: [-350, -280, -190, -100, 140, 230], reach: 1500 },
    pickups: { seed: 9151, energy: 14, shield: 5, spacing: 230, clearance: 14 },
    spawns: { radius: 700, heights: [-150, 60, -40, 170, -220, 110], clearance: 30 },
    zone: { finalRadius: 150, margin: 180 },
  },
  foundry: {
    id: 'foundry', name: 'Foundry Trench', sub: 'Orbital Foundry', track: 'foundry', theme: 'foundry', ground: 17,
    // the volume: centred on the course's extent (x -1050..0, z -135..1250), 2000 m x 2000 m; the station's platform deck
    // is at y 17.0 (foundrygen.js: DECK_TOP; the race's rim deck, 17.64-18.0, sits on it), so the field's floor beside the
    // trench (deck) is at 16.9, just under it; the trench's floor goes down to y -140 (floor: below it), and the ceiling at
    // 280 keeps the two haulers (lowest point 290.9 m) out of the field
    centre: [-525, 557.5], half: 1000, floor: -160, ceil: 280, deck: DECK_TOP - 0.1,
    pickups: { seed: 5527, energy: 14, shield: 5, spacing: 230, clearance: 14 },
    spawns: { radius: 700, heights: [70, 170, 110, 220, 60, 140], clearance: 30 },
    zone: { finalRadius: 150, margin: 180 },
  },
  pelagos: {
    id: 'pelagos', name: 'Pelagos', sub: 'Ocean World', track: 'pelagos', theme: 'ocean', ground: SEA,
    // the volume: centred on the course's extent (x -1475..0, z -380..1907), 2000 m x 2000 m; the floor is the sea's
    // surface, solid where it is drawn: the swell itself (swell: the ships and bolts meet it), while the AI pilots and
    // their navigation grid keep clear of it as of a plane at SEA_TOP (sea; deck: the grid's base) and a backstop lies
    // under its deepest trough (bottom); the ceiling at 300 m keeps the second and third patrol craft (310 m, 380 m) and
    // the haulers (700 m up) above the field; the loops rise through it
    centre: [-737.5, 763.5], half: 1000, floor: SEA_TOP - 0.1, ceil: 300, deck: SEA_TOP - 0.1, sea: SEA_TOP, swell: true, bottom: SEA - SWELL_MAX - 1,
    pickups: { seed: 6131, energy: 14, shield: 5, spacing: 230, clearance: 14 },
    spawns: { radius: 700, heights: [80, 170, 110, 200, 70, 140], clearance: 30 },
    zone: { finalRadius: 150, margin: 180 },
  },
};

const UP = new Vec3(0, 1, 0);
const frame = (t, i) => new Quat().fromBasis(new Vec3().copy(t.bin[t.wrapIdx(i)]).scale(-1), t.nrm[t.wrapIdx(i)], t.tan[t.wrapIdx(i)]); // as the course builders orient things (common.js: fq)

// ---------- structures: megastructure tunnels, portal frames, pad rings, girders, lane posts ----------
// Each structure: { key, kind, solid, geo (Geo.build()), c: [x, y, z], r } - solid ones collide, the others are light.
function ribbonQuads(g, t, a, b, col, i0, i1) { // a strip between the cross-section points a(i) and b(i), from sample i0 to i1
  let prev = null; const e1 = new Vec3();
  for (let k = i0; ; k += 2) { const kk = Math.min(k, i1), i = t.wrapIdx(kk), [ax, ay] = a(i), [bx, by] = b(i), pa = t.pointAt(i, ax, ay), pb = t.pointAt(i, bx, by);
    const n = new Vec3().crossVectors(e1.subVectors(pb, pa), t.tan[i]).normalize(), ia = g.vw(pa, n, col), ib = g.vw(pb, n, col);
    if (prev) g.quad(prev[0], prev[1], ib, ia); prev = [ia, ib]; if (kk >= i1) break; }
}
function tunnelRuns(t) { // [first, last] sample of every tunnel (the course does not start inside one)
  const runs = []; let a = -1;
  for (let i = 0; i < t.N; i++) { if (t.tunnel[i] && a < 0) a = i; if (!t.tunnel[i] && a >= 0) { runs.push([a, i - 1]); a = -1; } }
  if (a >= 0) runs.push([a, t.N - 1]);
  return runs;
}
const NEON = [[1, 0.2, 0.7], [0.2, 0.9, 1], [1, 0.72, 0.2], [0.55, 1, 0.3], [0.7, 0.35, 1], [1, 0.35, 0.25]];
function buildStructures(t, o = {}) { // o.arch: pads as arches standing on the floor (Foundry Trench, as the race draws them); o.lasers: the laser gates' emitters
  const out = [], add = (key, kind, solid, g, extra = {}) => { if (!g.count) return; const b = g.bounds(); out.push({ key, kind, solid, geo: g.build(), c: [b.c.x, b.c.y, b.c.z], r: b.r, ...extra }); };
  const WALL = [0.21, 0.21, 0.23, 0], TOP = [0.2, 0.2, 0.24, 0], SIDE = [0.16, 0.16, 0.18, 0], CAP = [0.17, 0.17, 0.19, 0], LIT = [1, 0.6, 0.2, 1];
  let ringK = 0;
  tunnelRuns(t).forEach(([a, b], ri) => {
    // megastructure: the tunnel's four walls on the course's corridor, the shell around it (top, sides and, new in the
    // arena, the underside and the two end walls around the portals, so the structure is a closed solid with a tunnel)
    for (let c = a; c < b; c += 12) { const e = Math.min(b, c + 12), g = new Geo();
      g.mat(0.6, 0.42, 1, DET.struct);
      ribbonQuads(g, t, i => [-t.w[i], -t.h[i]], i => [t.w[i], -t.h[i]], WALL, c, e); ribbonQuads(g, t, i => [t.w[i], t.h[i]], i => [-t.w[i], t.h[i]], WALL, c, e);
      ribbonQuads(g, t, i => [-t.w[i], t.h[i]], i => [-t.w[i], -t.h[i]], WALL, c, e); ribbonQuads(g, t, i => [t.w[i], -t.h[i]], i => [t.w[i], t.h[i]], WALL, c, e);
      g.mat(0.6, 0.5, 1, DET.struct); ribbonQuads(g, t, i => [-t.w[i] - 60, t.h[i] + 70], i => [t.w[i] + 60, t.h[i] + 70], TOP, c, e);
      ribbonQuads(g, t, i => [t.w[i] + 60, -t.h[i] - 90], i => [-t.w[i] - 60, -t.h[i] - 90], TOP, c, e);
      g.mat(0.3, 0.4, 1, DET.facade); ribbonQuads(g, t, i => [-t.w[i] - 60, -t.h[i] - 90], i => [-t.w[i] - 60, t.h[i] + 70], SIDE, c, e); ribbonQuads(g, t, i => [t.w[i] + 60, t.h[i] + 70], i => [t.w[i] + 60, -t.h[i] - 90], SIDE, c, e);
      add(`mega${ri}.${c}`, 'mega', true, g); }
    for (const [i, s] of [[a, -1], [b, 1]]) { // end wall: the ring between the portal opening and the shell, facing out of the tunnel
      const g = new Geo().mat(0.5, 0.55, 1, DET.struct), w = t.w[i], h = t.h[i], n = new Vec3().copy(t.tan[i]).scale(s), P = (x, y) => t.pointAt(i, x, y);
      const quad = (p0, p1, p2, p3) => { const ids = [p0, p1, p2, p3].map(p => g.vw(P(p[0], p[1]), n, CAP)); if (s > 0) g.quad(ids[0], ids[1], ids[2], ids[3]); else g.quad(ids[3], ids[2], ids[1], ids[0]); };
      const X = w + 60, Y0 = -h - 90, Y1 = h + 70;
      quad([-X, Y0], [X, Y0], [X, -h], [-X, -h]); quad([-X, h], [X, h], [X, Y1], [-X, Y1]); quad([-X, -h], [-w, -h], [-w, h], [-X, h]); quad([w, -h], [X, -h], [X, h], [w, h]);
      add(`cap${ri}.${i}`, 'mega', true, g);
      // portal frame and its light strips (as in the race)
      const q = frame(t, i), f = new Geo(), l = new Geo().mat(0, 0.4, 5, 0);
      for (const [x, y, sx, sy] of [[0, h + 9, 2 * w + 36, 18], [0, -h - 9, 2 * w + 36, 18], [w + 9, 0, 18, 2 * h], [-w - 9, 0, 18, 2 * h]]) { const p = P(x, y); f.mat(0.7, 0.4, 1, DET.struct).at(p.x, p.y, p.z, q).bbox(sx, sy, 8, 1.5, [0.3, 0.3, 0.34, 0]); }
      for (const [x, y, sx, sy] of [[0, h + 0.4, 2 * w, 0.6], [0, -h - 0.4, 2 * w, 0.6]]) { const p = P(x, y); l.at(p.x, p.y, p.z, q).box(sx, sy, 8.4, LIT); }
      add(`frame${ri}.${i}`, 'frame', true, f); add(`framelit${ri}.${i}`, 'lit', true, l); }
    // neon rings on the tunnel walls (light strips, 0.45 m proud of the wall: drawn, not collided with)
    for (let i = a; i <= b; i++) { if (i % 7 !== 0) continue; const q = frame(t, i), w = t.w[i] - 0.25, h = t.h[i] - 0.25, rg = new Geo().mat(0, 0.4, 1, 0), col = [...NEON[(ringK % 2) ? 1 : 0], 1];
      for (const [x, y, sx, sy] of [[0, h, 2 * w, 0.4], [0, -h, 2 * w, 0.4], [w, 0, 0.4, 2 * h], [-w, 0, 0.4, 2 * h]]) { const p = t.pointAt(i, x, y); rg.at(p.x, p.y, p.z, q).box(sx, sy, 0.9, col); }
      add(`ring${i}`, 'ring', false, rg, { s: i * t.D, k: ringK++ }); }
  });
  // boost pads: the ring and its lamps are solid; the energy film and the chevrons before it are light
  t.pads.forEach((p, k) => { const q = frame(t, p.i), c = t.pointAt(p.i, p.x, p.y), ring = new Geo(), lit = new Geo().mat(0, 0.4, 5, 0), en = new Geo().mat(0, 1, 1, 0);
    const arch = !!o.arch, a0 = arch ? -0.32 : 0, a1 = arch ? Math.PI + 0.32 : Math.PI * 2; // an arch: the race's floor pads (common.js: pickups)
    if (arch) ring.mat(0.85, 0.35, 0, DET.hull).at(c.x, c.y, c.z, q).torus(p.r + 0.7, 0.55, 48, 8, [0.12, 0.12, 0.13, 0], a0, a1);
    else ring.mat(0.85, 0.35, 0, DET.hull).at(c.x, c.y, c.z, q).torus(p.r + 0.7, 0.55, 48, 8, [0.12, 0.12, 0.13, 0]);
    for (let j = 0; j < 12; j++) { const a = a0 + (j + 0.5) / 12 * (a1 - a0), pp = new Vec3(Math.cos(a) * (p.r + 0.7), Math.sin(a) * (p.r + 0.7), 0).applyQuat(q).add(c); lit.at(pp.x, pp.y, pp.z, q.clone().multiply(QZ(a * 180 / Math.PI))).box(0.25, 1.4, 1.25, [1, 0.62, 0.15, 1]); }
    if (arch) en.at(c.x, c.y, c.z, q).torus(p.r - 0.1, 0.12, 48, 4, [1, 0.7, 0.25, 1], a0, a1); else en.at(c.x, c.y, c.z, q).torus(p.r - 0.1, 0.12, 48, 4, [1, 0.7, 0.25, 1]);
    for (let j = 0; j < 3; j++) { const cc = t.pointAt(p.i - 3 - j * 3, p.x, p.y - (arch ? 3.6 : 0)), hq = arch ? frame(t, p.i - 3 - j * 3).multiply(QX(90)) : frame(t, p.i - 3 - j * 3);
      en.at(cc.x, cc.y, cc.z, hq).plate([[0, 1.6], [0, 0.6], [2.8, -1.4], [2.8, -0.4]], 0.05, [1, 0.8, 0.3, 1]).plate([[0, 1.6], [-2.8, -0.4], [-2.8, -1.4], [0, 0.6]], 0.05, [1, 0.8, 0.3, 1]); }
    add(`pad${k}`, 'pad', true, ring); add(`padlit${k}`, 'lit', true, lit); add(`paden${k}`, 'energy', false, en); });
  // girders across the tunnel (the course's vertical beams): striped column, collars, end blocks, warning lamps
  t.obstacles.forEach((ob, k) => { if (ob.type !== 'vbeam' && ob.type !== 'hbeam') return;
    const q = frame(t, ob.i), r = ob.r, hb = ob.type === 'hbeam', span = hb ? t.w[ob.i] + 4 : t.h[ob.i] + 4, qq = q.clone().multiply(hb ? QY(90) : QX(90)), c = t.pointAt(ob.i, hb ? 0 : ob.x, hb ? ob.y : 0), segs = Math.round(span / 3);
    const g = new Geo(), lit = new Geo().mat(0, 0.4, 4, 0), HZ = [[0.95, 0.68, 0.08, 0], [0.07, 0.07, 0.08, 0]];
    for (let j = -segs; j < segs; j++) { const p = new Vec3(0, 0, (j + 0.5) * span / segs).applyQuat(qq).add(c); g.mat(0.5, 0.5, 1, DET.hull).at(p.x, p.y, p.z, qq).cyl(r * 0.98, r * 0.98, span / segs, 20, HZ[(j + 100) % 2], false); }
    for (let j = -segs; j <= segs; j += 2) { const p = new Vec3(0, 0, j * span / segs).applyQuat(qq).add(c); g.mat(0.8, 0.4, 0, 0).at(p.x, p.y, p.z, qq).torus(r * 0.98, r * 0.05, 24, 6, [0.3, 0.3, 0.32, 0]); }
    for (const s of [-1, 1]) { const p = new Vec3(0, 0, s * (span - 1)).applyQuat(qq).add(c); g.mat(0.6, 0.5, 1, DET.struct).at(p.x, p.y, p.z, qq).bbox(r * 3.2, r * 3.2, 3, 0.4, [0.22, 0.23, 0.25, 0]);
      const lp = new Vec3(0, r * 1.7, s * (span - 2.5)).applyQuat(qq).add(c); lit.at(lp.x, lp.y, lp.z).box(0.6, 0.6, 0.6, [1, 0.25, 0.1, 1]); }
    add(`girder${k}`, 'girder', true, g); add(`girderlit${k}`, 'lit', true, lit); });
  // laser gates (Foundry Trench): the armoured emitters on both sides of the gate's half are solid; the beams and the sheet
  // are light (drawn by the view while the gate is on), as the race draws them (common.js: hazards)
  if (o.lasers) t.lasers.forEach((gt, k) => { const q = frame(t, gt.i), w = t.w[gt.i], h = t.h[gt.i], hor = gt.side === 'L' || gt.side === 'R', sx = gt.side === 'L' ? -w / 2 : w / 2, sy = gt.side === 'B' ? -h / 2 : h / 2;
    const g = new Geo(), lit = new Geo().mat(0, 0.4, 4, 0);
    for (const s of [-1, 1]) { const ep = hor ? t.pointAt(gt.i, sx + s * (w / 2 + 1.2), 0) : t.pointAt(gt.i, s * (w + 1.2), sy);
      g.mat(0.7, 0.4, 1, DET.hull).at(ep.x, ep.y, ep.z, q).bbox(2.4, hor ? 2 * h : h, 4, 0.5, [0.16, 0.16, 0.18, 0]); lit.at(ep.x, ep.y, ep.z, q).box(0.4, hor ? 2 * h - 2 : h - 2, 0.6, [1, 0.3, 0.12, 1]); }
    add(`laser${k}`, 'emitter', true, g); add(`laserlit${k}`, 'lit', true, lit); });
  // V15 (Pelagos): the checkpoint gates the race's stilts carry, as the race draws them (common.js: gates): a frame of
  // four bars with corner blocks and lit strips round the corridor; the start gantry with its top beam
  if (o.gates) t.cpIdx.forEach((i, k) => { const st = k === 0, W = t.w[i] + (st ? 1.5 : 1.2), H = t.h[i] + (st ? 1.5 : 1.2), th = st ? 4 : 2.6, depth = st ? 5 : 3.2, q = frame(t, i), g = new Geo(), lit = new Geo().mat(0, 0.4, 4, 0), glow = st ? [1, 0.75, 0.3, 1] : [0.35, 0.85, 1, 1];
    const put = (x, y, sx, sy, sz, c) => { const p = t.pointAt(i, x, y); g.at(p.x, p.y, p.z, q).bbox(sx, sy, sz, Math.min(sx, sy, sz) * 0.2, c); }, col = st ? [0.36, 0.34, 0.3, 0] : [0.3, 0.31, 0.34, 0];
    g.mat(0.7, 0.42, 1, DET.struct); put(0, H + th / 2, 2 * W + 2 * th, th, depth, col); put(0, -H - th / 2, 2 * W + 2 * th, th, depth, col); put(W + th / 2, 0, th, 2 * H, depth, col); put(-W - th / 2, 0, th, 2 * H, depth, col);
    for (const [x, y] of [[W + th / 2, H + th / 2], [-W - th / 2, H + th / 2], [W + th / 2, -H - th / 2], [-W - th / 2, -H - th / 2]]) put(x, y, th * 1.6, th * 1.6, depth * 1.3, [0.18, 0.19, 0.21, 0]);
    if (st) { const p = t.pointAt(i, 0, H + 8); g.at(p.x, p.y, p.z, q).bbox(2 * W + 16, 8, 6, 1, [0.24, 0.25, 0.27, 0]); }
    for (const [x, y, sx, sy] of [[0, H + 0.05, 2 * W - 2, 0.25], [0, -H - 0.05, 2 * W - 2, 0.25], [W + 0.05, 0, 0.25, 2 * H - 2], [-W - 0.05, 0, 0.25, 2 * H - 2]]) { const p = t.pointAt(i, x, y); lit.at(p.x, p.y, p.z, q).box(sx, sy, 0.35, glow); }
    add(`gate${k}`, 'frame', true, g); add(`gatelit${k}`, 'lit', true, lit); });
  // signal posts beside the traffic lanes that cross the course
  t.traffic.forEach((lane, k) => { const q = frame(t, lane.i), g = new Geo().mat(0, 0.4, 4, 0);
    for (const s of [-1, 1]) for (let j = 1; j <= 6; j++) { const p = t.pointAt(lane.i, s * (t.w[lane.i] + j * 7), lane.y + 5.5); g.at(p.x, p.y, p.z, q).box(1.2, 0.5, 0.5, [1, 0.75, 0.2, 1]); }
    add(`posts${k}`, 'lit', true, g); });
  return out;
}

// ---------- traffic ----------
// Vehicles of the air lanes: [half width, lowest point, highest point, rear, front] about the vehicle's origin, heading
// along +z of the model (city.js: vehicle()). The collision box is the drawn model's bounding box, 1 cm larger
// (measured: tests/v13-collision-audit.mjs).
export const VEHICLES = [
  { name: 'car', hx: 1.88, y0: -0.51, y1: 0.68, z0: -2.755, z1: 2.755 }, { name: 'van', hx: 1.205, y0: -1.427, y1: 1.055, z0: -3.185, z1: 3.185 },
  { name: 'bus', hx: 1.53, y0: -1.3, y1: 1.3, z0: -7.235, z1: 7.235 }, { name: 'hauler', hx: 2.51, y0: -1.369, y1: 1.969, z0: -7.235, z1: 7.235 }];

class Arena {
  constructor(def) {
    this.def = def; this.id = def.id; this.name = def.name; this.sub = def.sub;
    const t = this.track = getTrack(def.track), H = def.half, [cx, cz] = def.centre;
    // yAir: the lowest open air of the field (Foundry Trench: the deck; below it only the trench is open)
    this.bounds = { cx, cz, half: H, minX: cx - H, maxX: cx + H, minZ: cz - H, maxZ: cz + H, y0: def.floor, y1: def.ceil, yAir: def.deck ?? def.floor };
    this.flyers = []; this.lasers = []; this.deckAt = null; this.caps = [];
    if (def.theme === 'foundry') this.buildFoundry(def); else if (def.theme === 'ocean') this.buildOcean(def); else this.buildCity(def);
  }
  buildCity(def) {
    const t = this.track, H = def.half, [cx, cz] = def.centre;
    // the city: the same layout function the renderer starts from, with the same seed (city.js: buildCity)
    const lay = this.layout = cityLayout(t, makeRng(t.def.seed * 17 + 3), def.ground), M = 150; // colliders reach 150 m past the field
    const world = this.world = new World({ minX: cx - H - M, maxX: cx + H + M, minZ: cz - H - M, maxZ: cz + H + M, cell: 50 });
    const meshes = this.meshes = new Map(), meshOf = k => { if (!meshes.has(k)) { const sk = MODULE_SKIN[k]; meshes.set(k, meshFromGeo(cityModule(k, false).build(), sk || (det => FACADE_SKIN[Math.round(det)] || 0))); } return meshes.get(k); };
    this.buildings = [];
    for (const e of lay.L) { if (e[9] >= 2) continue; const [k, x, y, z, w, h, d, yaw] = e, m = meshOf(k), reach = Math.hypot(w, d) * Math.max(Math.abs(m.min[0]), m.max[0], Math.abs(m.min[2]), m.max[2]) + 2;
      if (x + reach < cx - H - M || x - reach > cx + H + M || z + reach < cz - H - M || z - reach > cz + H + M) continue;
      const I = world.add(m, x, y, z, yaw, w, h, d, { kind: ARCH[k] ? 'building' : k, k, e }); if (I) this.buildings.push(I); }
    this.structures = buildStructures(t);
    for (const s of this.structures) if (s.solid) world.add(meshFromGeo(s.geo), 0, 0, 0, 0, 1, 1, 1, { kind: s.kind, k: s.key });
    // the course's own traffic lanes (pods of 4.2 m radius crossing the corridor, as in the race)
    this.podLanes = t.traffic.map((lane, k) => ({ lane, k, o: t.pointAt(lane.i, 0, lane.y), dir: new Vec3().copy(t.bin[lane.i]), span: t.w[lane.i] + 70, r: lane.r }));
    this.lanes = this.airLanes(def.traffic);
    this.pads = t.pads.map(p => ({ p: t.pointAt(p.i, p.x, p.y), n: new Vec3().copy(t.tan[p.i]), r: p.r }));
    this.nav = new NavGrid(this);
    this.cells = this.placeCells(def.pickups);
    this.spawns = this.placeSpawns(def.spawns);
  }
  buildFoundry(def) {
    const t = this.track, b = this.bounds, M = 150, DECK = def.deck; // colliders reach 150 m past the field
    const world = this.world = new World({ minX: b.minX - M, maxX: b.maxX + M, minZ: b.minZ - M, maxZ: b.maxZ + M, cell: 50 });
    // the course's geometry, from the same pure function the race's scene is built from (trench.js: trenchGeometry): the
    // trench's chunks (walls and machinery, floor plates, lamps), the rim deck's chunks (deck, lip, everything standing on
    // it, catwalks), the spans, the floodlights, the slag under the floor plates, the foundry's stacks, towers and halls
    const G = this.foundry = trenchGeometry(t); this.buildings = [];
    const add = (geo, kind, k) => { if (!geo.i.length) return; const I = world.add(meshFromGeo(geo.build()), 0, 0, 0, 0, 1, 1, 1, { kind, k }); if (I) this.buildings.push(I); };
    const strip = stripGreebles(G.bits, t); // the race's greebles on the rim deck within QUAY of the trench (beyond it the station's blocks stand)
    for (const [k, v] of G.ch.m) add(strip.get(v.geo) || v.geo, v.key === 'rim' ? 'deck' : v.key === 'wall' ? 'trench' : 'lit', k);
    for (const [k, v] of G.spans.m) add(v.geo, 'span', k);
    add(G.big, 'foundry', 'big'); add(G.bigLit, 'foundry', 'bigLit'); add(G.lampG, 'lamp', 'lamps'); add(G.lava, 'slag', 'lava');
    // the station around the course (foundrygen.js): the platform's deck tiles within reach, the rim's skirt, the plinths,
    // and every module placed within reach, from the same unit meshes the renderer instances
    const lay = this.flay = foundryLayout(t, G, b, M), pg = this.fplat = platformGeometry(t, G, lay, b, M);
    for (const tl of pg.tiles) if (tl.solid) add(tl.geo, 'deck', 'tile' + tl.key);
    add(pg.skirt, 'deck', 'skirt'); add(pg.plinth, 'foundry', 'plinth');
    const mods = this.fmeshes = new Map(); this.modules = [];
    for (const e of lay.L) { if (e[9] !== 0) continue; const [k, x, y, z, w, h, d, yaw] = e;
      if (!mods.has(k)) { const g = new Geo(); FMOD[k].b(g, false); mods.set(k, meshFromGeo(g.build())); }
      const I = world.add(mods.get(k), x, y, z, yaw, w, h, d, { kind: 'module', k, e }); if (I) { this.buildings.push(I); this.modules.push(I); } }
    this.structures = buildStructures(t, { arch: true, lasers: true });
    for (const s of this.structures) if (s.solid) world.add(meshFromGeo(s.geo), 0, 0, 0, 0, 1, 1, 1, { kind: s.kind, k: s.key });
    this.podLanes = []; this.lanes = [];
    this.pads = t.pads.map(p => ({ p: t.pointAt(p.i, p.x, p.y), n: new Vec3().copy(t.tan[p.i]), r: p.r }));
    this.deckMap(G);
    // the laser gates: the race's rule (race.js), on the round's clock; a gate covers one half of the trench
    this.lasers = t.lasers.map((gt, k) => ({ k, gt, i: gt.i, c: new Vec3().copy(t.pos[gt.i]), n: new Vec3().copy(t.tan[gt.i]), bx: new Vec3().copy(t.bin[gt.i]), by: new Vec3().copy(t.nrm[gt.i]), w: t.w[gt.i], h: t.h[gt.i], side: gt.side, period: gt.period, on: gt.on, phase: gt.phase }));
    // the movers on the round's clock: the patrol craft and the two haulers, each an oriented box fitted to its model
    const paths = foundryPaths((G.minX + G.maxX) / 2, (G.minZ + G.maxZ) / 2), boxOf = built => { const P = built.pos, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], P[i + a]); mx[a] = Math.max(mx[a], P[i + a]); } return { mn: mn.map(v => v - 0.01), mx: mx.map(v => v + 0.01) }; };
    const pb = boxOf(buildPatrol()), hb = boxOf(buildHauler());
    this.flyers = [{ name: 'patrol', path: paths.patrol, ...pb, yLo: 160 + pb.mn[1], yHi: 160 + pb.mx[1] },
      { name: 'hauler', path: paths.hauler2, ...hb, yLo: 300 - 40, yHi: 380 + 40 }, { name: 'hauler', path: paths.hauler1, ...hb, yLo: 420 - 40, yHi: 520 + 40 }];
    for (const f of this.flyers) f.r = Math.hypot(Math.max(-f.mn[0], f.mx[0]), Math.max(-f.mn[1], f.mx[1]), Math.max(-f.mn[2], f.mx[2]));
    this.trenchRoute(G);
    this.nav = new NavGrid(this);
    this.cells = this.placeCells(def.pickups);
    this.spawns = this.placeSpawns(def.spawns);
  }
  buildOcean(def) {
    const t = this.track, b = this.bounds, M = 150, add = (built, kind, k) => { const I = this.world.add(meshFromGeo(built, det => FACADE_SKIN[Math.round(det)] || 0), 0, 0, 0, 0, 1, 1, 1, { kind, k }); if (I) this.buildings.push(I); return I; };
    this.world = new World({ minX: b.minX - M, maxX: b.maxX + M, minZ: b.minZ - M, maxZ: b.maxZ + M, cell: 50 }); this.buildings = [];
    // the course's scenery as the race builds it (a recording renderer: every mesh is kept as the arrays it is made of):
    // every item that stands still and is drawn as a solid surface (the sea steel, the lamps, the facades, the islands)
    const cap = this.pcap = buildPelagos(RECORDER, t, { arena: true }), near = bs => !bs || (bs.x + bs.r > b.minX - M && bs.x - bs.r < b.maxX + M && bs.z + bs.r > b.minZ - M && bs.z - bs.r < b.maxZ + M);
    this.raceSolids = [];
    cap.items.forEach((it, n) => { if (it.pos || it.blend || !SOLID_PROG.has(it.prog) || !it.mesh.d.idx.length) return; const d = it.mesh.d; this.raceSolids.push({ n, it, d, coast: it.prog === 'v11coast' });
      if (near(it.bs)) add(d, it.prog === 'v11coast' ? 'island' : 'course', 'race' + n); });
    // the sea's surface is no mesh: the ships and bolts meet the swell as the ocean shader draws it (trafficContact, trafficRay)
    // the extraction field and sea city around the course (pelagosgen.js): every module placed within reach, from the
    // same unit meshes the renderer instances; the islets
    const lay = this.play = pelagosLayout(t, b, { solids: this.raceSolids.filter(r => !r.coast).map(r => r.d), isl: cap.isl }, M);
    const mods = this.pmeshes = new Map(); this.modules = [];
    for (const e of lay.L) { if (e[9] !== 0) continue; const [k, x, y, z, w, h, d, yaw] = e; if (!mods.has(k)) mods.set(k, meshFromGeo(unitGeo(k, false).build()));
      const I = this.world.add(mods.get(k), x, y, z, yaw, w, h, d, { kind: 'module', k, e }); if (I) { this.buildings.push(I); this.modules.push(I); } }
    for (const I of lay.islets) if (I.f === 0) add(isletGeo(I.x, I.z, I.R, I.H, I.seed).build(), 'island', 'islet' + I.seed);
    // the course's own structures: the boost pads, the girders in the corridor (the columns of the narrows, the rack),
    // the checkpoint gates on their stilts
    this.structures = buildStructures(t, { gates: true });
    for (const s of this.structures) if (s.solid) this.world.add(meshFromGeo(s.geo), 0, 0, 0, 0, 1, 1, 1, { kind: s.kind, k: s.key });
    this.podLanes = []; this.lanes = [];
    this.pads = t.pads.map(p => ({ p: t.pointAt(p.i, p.x, p.y), n: new Vec3().copy(t.tan[p.i]), r: p.r }));
    // the patrol craft and the haulers on the race's own paths, each an oriented box fitted to its model
    const boxOf = (built, k = 1) => { const P = built.pos, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], P[i + a] * k); mx[a] = Math.max(mx[a], P[i + a] * k); } return { mn: mn.map(v => v - 0.01), mx: mx.map(v => v + 0.01) }; };
    const pb = boxOf(buildPatrol()), hbm = buildHauler(), FP0 = new Vec3(), FQ0 = new Quat();
    this.flyers = cap.paths.map(f => { const bx = f.model === 'hauler' ? boxOf(hbm, f.scale) : pb; f.path(0, FP0, FQ0); return { name: f.model, path: f.path, ...bx, yLo: FP0.y + bx.mn[1], yHi: FP0.y + bx.mx[1] }; });
    for (const f of this.flyers) f.r = Math.hypot(Math.max(-f.mn[0], f.mx[0]), Math.max(-f.mn[1], f.mx[1]), Math.max(-f.mn[2], f.mx[2]));
    // the spar buoys riding the swell and the crane barge's swinging load: capsules round what is drawn, in the pose the
    // race gives them at the round's time
    for (const m of cap.moving) {
      if (m.kind === 'bob') { const rec = (t.solids || []).find(r => r.spheres[0] === m.o), a = rec.pts[0], top = rec.pts[1], r = rec.rad[0], X = a.x, Z = a.z, o = m.o;
        this.caps.push({ kind: 'buoy', pose: (time, P, Q) => { bobOffset(t, o, time, P); Q.set(0, 0, 0, 1); }, parts: [[X, a.y, Z, X, top.y - r / 2, Z, r], [X, top.y, Z, X, top.y + 4.8, Z, 0.9]] }); } // the spar (its waterline band 0.45 m proud of it; its open top inside the end of the capsule), the head with its lantern and top mark
      else { const rec = m.rec, L = rec.L0, R = rec.r1, q0 = m.q0, piv = m.it.pos.clone();
        this.caps.push({ kind: 'load', pose: (time, P, Q) => { P.copy(piv); swingQuat(rec, q0, time, Q); }, parts: [[0, 0, 0, 0, 0, 0, 1.25], [0, 0, 0, L - R - 1.6, 0, 0, 0.3], [L - R - 1.6, 0, 0, L - R - 1.6, 0, 0, 1.25], [L, 0, 0, L, 0, 0, R * 0.97 + 0.18]] }); } }
    for (const G of this.caps) { let rr = 0; for (const c of G.parts) rr = Math.max(rr, Math.hypot(c[0], c[1], c[2]) + c[6], Math.hypot(c[3], c[4], c[5]) + c[6]); G.r = G.kind === 'buoy' ? 0 : rr;
      if (G.kind === 'buoy') { const c = G.parts[0]; G.c = [c[0], (G.parts[0][1] + G.parts[1][4]) / 2, c[2]]; G.r = (G.parts[1][4] - G.parts[0][1]) / 2 + 2.5; } else G.c = [0, 0, 0]; }
    this.nav = new NavGrid(this);
    this.cells = this.placeCells(def.pickups);
    this.spawns = this.placeSpawns(def.spawns);
  }
  // A map of the deck seen from above, 2 m cells: 2 where the trench is (its walls' machinery included, with the course
  // sample it belongs to), 1 where the rim deck is, 0 where there is only the energy floor at deck level.
  deckMap(G) {
    const t = this.track, b = this.bounds, M = 150, C = 2, x0 = b.minX - M, z0 = b.minZ - M, nx = Math.ceil((b.maxX + M - x0) / C), nz = Math.ceil((b.maxZ + M - z0) / C);
    const type = new Uint8Array(nx * nz), idx = new Int16Array(nx * nz).fill(-1), P = new Vec3(), Q = new Vec3();
    const mark = (x, z, v, i) => { const ci = Math.floor((x - x0) / C), ck = Math.floor((z - z0) / C); if (ci < 0 || ck < 0 || ci >= nx || ck >= nz) return; const id = ck * nx + ci; if (v >= type[id]) { type[id] = v; if (v === 2) idx[id] = i; } };
    const W = TRENCH_DEPTH + 2; // the trench and its walls' machinery, and a margin of 2 m that is inside the solid walls
    for (const pass of [1, 2]) for (let i = 0; i < t.N; i++) { const j = t.wrapIdx(i + 1);
      for (let u = 0; u < 8; u++) { const f = u / 8;
        for (const s of [-1, 1]) { const w = t.w[i] + (t.w[j] - t.w[i]) * f, lo = pass === 2 ? 0 : w, hi = pass === 2 ? w + W : w + Math.min(rimOut(t, i, s), rimOut(t, j, s));
          for (let x = lo; x <= hi + 0.01; x += 1) { t.pointAt(i, s * x, 0, P); t.pointAt(j, s * x, 0, Q); mark(P.x + (Q.x - P.x) * f, P.z + (Q.z - P.z) * f, pass, f < 0.5 ? i : j); } } } }
    // the slag under the trench's floor plates, per sample: the lowest a thing can be in the trench
    const slag = new Float32Array(t.N); for (let i = 0; i < t.N; i++) slag[i] = t.pointAt(i, 0, -t.h[i] - 4).y;
    this.deck = { x0, z0, nx, nz, C, type, idx, slag };
    // the field's floor outside the trench: 2 in the trench, else 1 (deck) or 0 (energy floor), by position
    this.deckAt = (x, z) => { const D = this.deck, ci = Math.floor((x - D.x0) / D.C), ck = Math.floor((z - D.z0) / D.C); return ci < 0 || ck < 0 || ci >= D.nx || ck >= D.nz ? 0 : D.type[ck * D.nx + ci]; };
  }
  // The AI's way through the trench: the navigation grid is for open air, the trench is flown along the race's line
  // (track lineX / lineY, which keeps clear of the girders). A pilot leaves or enters the trench where its top is open:
  // not under a catwalk (every 90 samples from 40) or an armoured span (every 100 from 20, trench.js), nor at a girder,
  // a laser gate or a boost pad's arch.
  trenchRoute() {
    const t = this.track, N = t.N, open = this.open = new Uint8Array(N).fill(1), block = (i, r) => { for (let d = -r; d <= r; d++) open[t.wrapIdx(i + d)] = 0; };
    for (let i = 40; i < N; i += 90) block(i, 2);
    for (let i = 20; i < N; i += 100) block(i, 5);
    for (const ob of t.obstacles) block(ob.i, 3);
    for (const L of t.lasers) block(L.i, 3);
    for (const p of t.pads) block(p.i, 3);
  }
  // A way from one point to another: the navigation grid's path in open air; into, out of and along the trench as above.
  route(fx, fy, fz, tx, ty, tz) {
    const nav = this.nav; if (!this.deck) return nav.path(fx, fy, fz, tx, ty, tz);
    const a = this.inTrench(fx, fy, fz) ? this.trenchSample(fx, fz) : -1, e = this.inTrench(tx, ty, tz) ? this.trenchSample(tx, tz) : -1;
    if (a < 0 && e < 0) return nav.path(fx, fy, fz, tx, ty, tz);
    const t = this.track, N = t.N, out = [];
    const along = (i0, i1) => { let d = ((i1 - i0) % N + N) % N, dir = 1; if (d > N / 2) { d = N - d; dir = -1; } // the short way round
      for (let k = 8; k < d; k += 8) { const i = t.wrapIdx(i0 + dir * k); out.push(t.pointAt(i, t.lineX[i], t.lineY[i])); } };
    const opening = i => { for (let d = 0; d < N / 2; d++) for (const sg of [1, -1]) { const j = t.wrapIdx(i + sg * d); if (this.open[j]) return j; } return i; };
    const above = i => t.pointAt(i, 0, t.h[i] + 26), mid = i => t.pointAt(i, 0, 0);
    if (a >= 0 && e >= 0) { along(a, e); out.push(new Vec3(tx, ty, tz)); out.partial = false; return out; }
    if (a >= 0) { const x = opening(a); along(a, x); out.push(mid(x)); const up = above(x); out.push(up);
      const rest = nav.path(up.x, up.y, up.z, tx, ty, tz); if (rest) { for (const q of rest) out.push(q); out.partial = rest.partial; } else { out.push(new Vec3(tx, ty, tz)); out.partial = true; } return out; }
    const x = opening(e), up = above(x), first = nav.path(fx, fy, fz, up.x, up.y, up.z);
    if (first) for (const q of first) out.push(q); out.push(up, mid(x)); along(x, e); out.push(new Vec3(tx, ty, tz)); out.partial = !first || first.partial; return out;
  }
  // a laser gate is on at round time `time` (race.js: laserActive)
  laserOn(L, time) { return ((time + L.phase) % L.period) < L.on; }
  // where a point lies in a gate's plane: inside the trench's cross-section and in the gate's half
  laserCovers(L, x, y, z) { const ox = x - L.c.x, oy = y - L.c.y, oz = z - L.c.z, lx = ox * L.bx.x + oy * L.bx.y + oz * L.bx.z, ly = ox * L.by.x + oy * L.by.y + oz * L.by.z;
    if (Math.abs(lx) > L.w || Math.abs(ly) > L.h) return false; return L.side === 'L' ? lx < 0 : L.side === 'R' ? lx > 0 : L.side === 'T' ? ly > 0 : ly < 0; }
  // a mover's pose at round time `time` (its own path function, the one it is drawn with) and a point in its model's frame
  flyerPose(f, time) { f.path(time, FP, FQ); FQI.copy(FQ); FQI.x = -FQI.x; FQI.y = -FQI.y; FQI.z = -FQI.z; return FP; }
  // the course sample of the trench at (x, z), or -1 outside it
  trenchSample(x, z) { const D = this.deck; if (!D) return -1; const ci = Math.floor((x - D.x0) / D.C), ck = Math.floor((z - D.z0) / D.C); return ci < 0 || ck < 0 || ci >= D.nx || ck >= D.nz ? -1 : D.idx[ck * D.nx + ci]; }
  // the field's floor at (x, z) (Foundry Trench): the deck's level outside the trench, the slag's level in it
  floorY(x, z) { const D = this.deck; if (!D) return this.def.bottom ?? this.def.deck; const ci = Math.floor((x - D.x0) / D.C), ck = Math.floor((z - D.z0) / D.C); if (ci < 0 || ck < 0 || ci >= D.nx || ck >= D.nz) return this.def.deck; const id = ck * D.nx + ci; return D.type[id] === 2 ? D.slag[D.idx[id]] : this.def.deck; }
  inTrench(x, y, z) { return this.deck ? y < this.def.deck - 1 && this.trenchSample(x, z) >= 0 : false; }
  inField(x, y, z, pad = 0) { if (this.deck && y < this.floorY(x, z) + pad) return false; const b = this.bounds; return x > b.minX + pad && x < b.maxX - pad && z > b.minZ + pad && z < b.maxZ - pad && y > b.y0 + pad && y < b.y1 - pad; }
  // true when a sphere of radius r at p touches no static geometry
  free(x, y, z, r) { return !this.world.contact(x, y, z, r, TMP); }

  // --- the course's pods: position of pod k of a lane at round time `time` (race.js: track.trafficCarX) ---
  podPos(L, k, time, out) { const per = 2 * L.span, u = (((time * L.lane.speed + k * L.lane.spacing + L.lane.phase) % per) + per) % per; return out.copy(L.o).addScaled(L.dir, (u - L.span) * L.lane.dir); }

  // --- air lanes: straight lanes over the street grid, each with its own altitude, speed and vehicle type ---
  airLanes(cfg) {
    const rng = makeRng(cfg.seed), b = this.bounds, lay = this.layout, out = [], R = cfg.reach;
    for (let tries = 0; tries < 400 && out.length < cfg.lanes; tries++) {
      const ax = tries % 2, alt = cfg.alt[Math.floor(rng() * cfg.alt.length)] + rng.range(0, 14), type = rng() < 0.2 ? 3 : rng() < 0.3 ? 2 : rng() < 0.45 ? 1 : 0, V = VEHICLES[type];
      const g0 = ax ? lay.x0 : lay.z0, lo = ax ? b.minX : b.minZ, line = g0 + 66 * Math.round((lo + 60 + rng() * (2 * b.half - 120) - g0) / 66);
      const sp = rng.range(35, 95) * (rng() < 0.5 ? 1 : -1), n = 5 + Math.floor(rng() * 5), ph = rng() * 3000;
      if (out.some(L => (L.ax === ax ? L.line === line && Math.abs(L.y - alt) < 8 : Math.abs(L.y - alt) < 6))) continue; // no two lanes through the same air
      // free all the way across the field and the collision margin: sweep the vehicle's box (as a sphere per metre and a half)
      const c0 = (ax ? b.cz : b.cx) - b.half - 140, c1 = (ax ? b.cz : b.cx) + b.half + 140, rad = Math.max(V.hx, (V.y1 - V.y0) / 2) + 2.5; let ok = true;
      for (let a = c0; a <= c1 && ok; a += 1.5) { const x = ax ? line : a, z = ax ? a : line, y = alt + (V.y0 + V.y1) / 2; if (!this.free(x, y, z, rad) || this.nearPods(x, y, z, 14)) ok = false; }
      if (!ok) continue;
      out.push({ ax, line, y: alt, sp, n, ph, type, len: 2 * R, o: (ax ? b.cz : b.cx) - R, V });
    }
    return out;
  }
  // position of vehicle k of an air lane at round time `time`: out = [x, y, z], returns the heading sign along the lane
  vehiclePos(L, k, time, out) { const u = ((time * L.sp + k * L.len / L.n + L.ph) % L.len + L.len) % L.len, a = L.o + u; out[0] = L.ax ? L.line : a; out[1] = L.y; out[2] = L.ax ? a : L.line; return L.sp > 0 ? 1 : -1; }

  // The deepest contact of a sphere with the moving traffic at round time `time` (pods as spheres, vehicles as boxes).
  // out: { pen, nx, ny, nz, px, py, pz, kind }
  trafficContact(px, py, pz, r, time, out) {
    let best = 0;
    for (const L of this.podLanes) { // quick reject: distance to the lane's line
      const ox = px - L.o.x, oy = py - L.o.y, oz = pz - L.o.z, al = ox * L.dir.x + oy * L.dir.y + oz * L.dir.z; if (Math.abs(al) > L.span + r + L.r) continue;
      const qx = ox - L.dir.x * al, qy = oy - L.dir.y * al, qz = oz - L.dir.z * al; if (qx * qx + qy * qy + qz * qz > (r + L.r) * (r + L.r)) continue;
      for (let k = 0; k < L.lane.n; k++) { this.podPos(L, k, time, V3); const dx = px - V3.x, dy = py - V3.y, dz = pz - V3.z, d = Math.hypot(dx, dy, dz), pen = r + L.r - d;
        if (pen > best && d > 1e-6) { best = pen; out.nx = dx / d; out.ny = dy / d; out.nz = dz / d; out.px = V3.x + out.nx * L.r; out.py = V3.y + out.ny * L.r; out.pz = V3.z + out.nz * L.r; out.kind = 'pod'; } } }
    for (const L of this.lanes) { const V = L.V, across = L.ax ? px - L.line : pz - L.line; if (Math.abs(across) > V.hx + r || py < L.y + V.y0 - r || py > L.y + V.y1 + r) continue;
      const along = L.ax ? pz : px, sg = L.sp > 0 ? 1 : -1, z0 = sg > 0 ? V.z0 : -V.z1, z1 = sg > 0 ? V.z1 : -V.z0, gap = L.len / L.n;
      // the vehicles nearest to the sphere along the lane (their positions repeat every gap)
      const u0 = ((time * L.sp + L.ph) % L.len + L.len) % L.len, rel = (((along - L.o - u0) % gap) + gap) % gap; // distance past the vehicle behind
      for (const off of [rel, rel - gap]) { if (off < z0 - r || off > z1 + r) continue; const c = along - off; // this vehicle's origin along the lane
        const ex = Math.max(-V.hx - across, 0, across - V.hx), ey = Math.max(L.y + V.y0 - py, 0, py - L.y - V.y1), ez = Math.max(c + z0 - along, 0, along - c - z1), d = Math.hypot(ex, ey, ez);
        if (d >= r) continue;
        let nx, ny, nz, pen;
        if (d > 1e-6) { pen = r - d; const sa = across > 0 ? 1 : -1, sy = py > L.y + (V.y0 + V.y1) / 2 ? 1 : -1, sz = along > c + (z0 + z1) / 2 ? 1 : -1; nx = ex * sa / d; ny = ey * sy / d; nz = ez * sz / d; }
        else { // centre inside the box: out through the nearest face
          const fa = [V.hx - Math.abs(across), Math.min(py - L.y - V.y0, L.y + V.y1 - py), Math.min(along - c - z0, c + z1 - along)], m = fa[0] <= fa[1] && fa[0] <= fa[2] ? 0 : fa[1] <= fa[2] ? 1 : 2;
          nx = m === 0 ? (across > 0 ? 1 : -1) : 0; ny = m === 1 ? (py - L.y - V.y0 < L.y + V.y1 - py ? -1 : 1) : 0; nz = m === 2 ? (along - c - z0 < c + z1 - along ? -1 : 1) : 0; pen = r + fa[m]; }
        if (pen > best) { best = pen; if (L.ax) { out.nx = nx; out.ny = ny; out.nz = nz; } else { out.nx = nz; out.ny = ny; out.nz = nx; } out.px = px - out.nx * (r - pen); out.py = py - out.ny * (r - pen); out.pz = pz - out.nz * (r - pen); out.kind = 'vehicle'; out.vel = L.sp; out.ax = L.ax; } } }
    for (const f of this.flyers) { if (py + r < f.yLo - f.r || py - r > f.yHi + f.r) continue; const P = this.flyerPose(f, time); if (Math.abs(px - P.x) > f.r + r || Math.abs(pz - P.z) > f.r + r || Math.abs(py - P.y) > f.r + r) continue;
      L3.set(px - P.x, py - P.y, pz - P.z).applyQuat(FQI); const lx = L3.x, ly = L3.y, lz = L3.z, ex = Math.max(f.mn[0] - lx, 0, lx - f.mx[0]), ey = Math.max(f.mn[1] - ly, 0, ly - f.mx[1]), ez = Math.max(f.mn[2] - lz, 0, lz - f.mx[2]), d = Math.hypot(ex, ey, ez);
      if (d >= r) continue; let pen;
      if (d > 1e-6) { pen = r - d; N3.set(lx < f.mn[0] ? -ex : lx > f.mx[0] ? ex : 0, ly < f.mn[1] ? -ey : ly > f.mx[1] ? ey : 0, lz < f.mn[2] ? -ez : lz > f.mx[2] ? ez : 0).scale(1 / d); }
      else { const fa = [lx - f.mn[0], f.mx[0] - lx, ly - f.mn[1], f.mx[1] - ly, lz - f.mn[2], f.mx[2] - lz]; let m = 0; for (let q = 1; q < 6; q++) if (fa[q] < fa[m]) m = q;
        N3.set(m === 0 ? -1 : m === 1 ? 1 : 0, m === 2 ? -1 : m === 3 ? 1 : 0, m === 4 ? -1 : m === 5 ? 1 : 0); pen = r + fa[m]; }
      if (pen > best) { best = pen; N3.applyQuat(FQ); out.nx = N3.x; out.ny = N3.y; out.nz = N3.z; out.px = px - out.nx * (r - pen); out.py = py - out.ny * (r - pen); out.pz = pz - out.nz * (r - pen); out.kind = 'flyer';
        f.path(time + 0.05, V3, FQ2); out.fvx = (V3.x - P.x) / 0.05; out.fvy = (V3.y - P.y) / 0.05; out.fvz = (V3.z - P.z) / 0.05; this.flyerPose(f, time); } }
    for (const G of this.caps) { G.pose(time, FP, FQ); CB.set(G.c[0], G.c[1], G.c[2]).applyQuat(FQ).add(FP); if (Math.hypot(px - CB.x, py - CB.y, pz - CB.z) > G.r + r) continue; // V15: the moving capsules (Pelagos's buoys, the crane's load)
      for (const c of G.parts) { CA.set(c[0], c[1], c[2]).applyQuat(FQ).add(FP); CB.set(c[3], c[4], c[5]).applyQuat(FQ).add(FP); const ex = CB.x - CA.x, ey = CB.y - CA.y, ez = CB.z - CA.z, ee = ex * ex + ey * ey + ez * ez;
        const u = ee > 1e-9 ? clamp(((px - CA.x) * ex + (py - CA.y) * ey + (pz - CA.z) * ez) / ee, 0, 1) : 0, qx = CA.x + ex * u, qy = CA.y + ey * u, qz = CA.z + ez * u, dx = px - qx, dy = py - qy, dz = pz - qz, d = Math.hypot(dx, dy, dz), pen = r + c[6] - d;
        if (pen <= best || d < 1e-6) continue; best = pen; out.nx = dx / d; out.ny = dy / d; out.nz = dz / d; out.px = qx + out.nx * c[6]; out.py = qy + out.ny * c[6]; out.pz = qz + out.nz * c[6]; out.kind = 'flyer';
        L3.set(out.px, out.py, out.pz).sub(FP); FQI.copy(FQ); FQI.x = -FQI.x; FQI.y = -FQI.y; FQI.z = -FQI.z; L3.applyQuat(FQI); G.pose(time + 0.05, V3, FQ2); N3.copy(L3).applyQuat(FQ2).add(V3);
        out.fvx = (N3.x - out.px) / 0.05; out.fvy = (N3.y - out.py) / 0.05; out.fvz = (N3.z - out.pz) / 0.05; G.pose(time, FP, FQ); } }
    if (this.def.swell && py - r < SEA + SWELL_MAX) { // V15: the sea's surface, where the swell has it at this moment (the plane tangent to it under the sphere)
      const h = swell(px, pz, time, N3), pen = r - (py - h) * N3.y;
      if (pen > best) { best = pen; out.nx = N3.x; out.ny = N3.y; out.nz = N3.z; out.px = px - N3.x * (r - pen); out.py = py - N3.y * (r - pen); out.pz = pz - N3.z * (r - pen); out.kind = 'sea'; } }
    out.pen = best; return best > 0;
  }
  // The first hit of the segment o + d·[0, tMax] with the traffic at round time `time` (ion bolts). Returns the distance or -1.
  trafficRay(ox, oy, oz, dx, dy, dz, tMax, time) {
    let best = -1;
    for (const L of this.podLanes) for (let k = 0; k < L.lane.n; k++) { this.podPos(L, k, time, V3); const mx = V3.x - ox, my = V3.y - oy, mz = V3.z - oz, b = mx * dx + my * dy + mz * dz, c = mx * mx + my * my + mz * mz - L.r * L.r;
      if (c > 0 && b < 0) continue; const disc = b * b - c; if (disc < 0) continue; const tt = Math.max(0, b - Math.sqrt(disc)); if (tt <= tMax && (best < 0 || tt < best)) best = tt; }
    for (const L of this.lanes) { const V = L.V, sg = L.sp > 0 ? 1 : -1, z0 = sg > 0 ? V.z0 : -V.z1, z1 = sg > 0 ? V.z1 : -V.z0;
      // segment against the lane's tube first (across and height), then against each vehicle in reach
      const oa = L.ax ? ox - L.line : oz - L.line, da = L.ax ? dx : dz, ol = L.ax ? oz : ox, dl = L.ax ? dz : dx;
      let t0 = 0, t1 = tMax, a, bb;
      if (da !== 0) { a = (-V.hx - oa) / da; bb = (V.hx - oa) / da; if (a > bb) { const w = a; a = bb; bb = w; } if (a > t0) t0 = a; if (bb < t1) t1 = bb; } else if (Math.abs(oa) > V.hx) continue;
      if (dy !== 0) { a = (L.y + V.y0 - oy) / dy; bb = (L.y + V.y1 - oy) / dy; if (a > bb) { const w = a; a = bb; bb = w; } if (a > t0) t0 = a; if (bb < t1) t1 = bb; } else if (oy < L.y + V.y0 || oy > L.y + V.y1) continue;
      if (t0 > t1) continue;
      for (let k = 0; k < L.n; k++) { this.vehiclePos(L, k, time, A3); const c = L.ax ? A3[2] : A3[0]; let u0 = t0, u1 = t1;
        if (dl !== 0) { a = (c + z0 - ol) / dl; bb = (c + z1 - ol) / dl; if (a > bb) { const w = a; a = bb; bb = w; } if (a > u0) u0 = a; if (bb < u1) u1 = bb; } else if (ol < c + z0 || ol > c + z1) continue;
        if (u0 <= u1 && (best < 0 || u0 < best)) best = u0; } }
    for (const f of this.flyers) { const P = this.flyerPose(f, time), mx = P.x - ox, my = P.y - oy, mz = P.z - oz, along = mx * dx + my * dy + mz * dz; // quick reject: the line's distance to the mover
      if (along < -f.r || along > tMax + f.r || mx * mx + my * my + mz * mz - along * along > f.r * f.r) continue;
      L3.set(-mx, -my, -mz).applyQuat(FQI); N3.set(dx, dy, dz).applyQuat(FQI); let t0 = 0, t1 = tMax, ok = true; const o = [L3.x, L3.y, L3.z], d = [N3.x, N3.y, N3.z];
      for (let a = 0; a < 3 && ok; a++) { if (Math.abs(d[a]) < 1e-12) { if (o[a] < f.mn[a] || o[a] > f.mx[a]) ok = false; continue; } let u = (f.mn[a] - o[a]) / d[a], w = (f.mx[a] - o[a]) / d[a]; if (u > w) { const k = u; u = w; w = k; } if (u > t0) t0 = u; if (w < t1) t1 = w; if (t0 > t1) ok = false; }
      if (ok && (best < 0 || t0 < best)) best = t0; }
    for (const G of this.caps) { G.pose(time, FP, FQ); CB.set(G.c[0], G.c[1], G.c[2]).applyQuat(FQ).add(FP); const mx = CB.x - ox, my = CB.y - oy, mz = CB.z - oz, al = mx * dx + my * dy + mz * dz; // V15: the moving capsules, as spheres along them
      if (al < -G.r || al > tMax + G.r || mx * mx + my * my + mz * mz - al * al > G.r * G.r) continue;
      for (const c of G.parts) { CA.set(c[0], c[1], c[2]).applyQuat(FQ).add(FP); CB.set(c[3], c[4], c[5]).applyQuat(FQ).add(FP); const L = CA.dist(CB), n = Math.max(1, Math.ceil(L / Math.max(0.15, c[6] * 0.5)));
        for (let k = 0; k <= n; k++) { const sx = CA.x + (CB.x - CA.x) * k / n - ox, sy = CA.y + (CB.y - CA.y) * k / n - oy, sz = CA.z + (CB.z - CA.z) * k / n - oz, b = sx * dx + sy * dy + sz * dz, cc = sx * sx + sy * sy + sz * sz - c[6] * c[6];
          if (cc > 0 && b < 0) continue; const disc = b * b - cc; if (disc < 0) continue; const tt = Math.max(0, b - Math.sqrt(disc)); if (tt <= tMax && (best < 0 || tt < best)) best = tt; } } }
    if (this.def.swell) { const tt = swellRay(ox, oy, oz, dx, dy, dz, best >= 0 ? best : tMax, time); if (tt >= 0) best = tt; } // V15: the sea's surface
    return best;
  }
  // V15: the sea's surface over (x, z) at round time `time` (Pelagos; elsewhere no sea: -Infinity)
  seaY(x, z, time) { return this.def.swell ? swell(x, z, time) : -Infinity; }
  // the first point of a segment at or under the sea's surface (-1: none, or no sea)
  seaRay(ox, oy, oz, dx, dy, dz, tMax, time) { return this.def.swell ? swellRay(ox, oy, oz, dx, dy, dz, tMax, time) : -1; }

  // --- room to fly (the AI's feelers) ---
  // How far a ship can fly from p along the unit direction d before it would touch something solid, up to len: a tube
  // of radius r around the line (the ship and a margin), tested with spheres every `step` metres against the collision
  // world. Stretches through navigation cells that hold nothing solid are skipped (nothing is nearer than 3 m there).
  tube(px, py, pz, dx, dy, dz, len, r = 2.9, step = 4) {
    const nav = this.nav, W = this.world, R = Math.hypot(r, step / 2); let t = Math.min(len, R * 0.9);
    while (t < len) { const x = px + dx * t, y = py + dy * t, z = pz + dz * t, run = nav.freeRun(x, y, z, dx, dy, dz, len - t);
      if (run > 0) { t += run + 0.05; continue; }
      if (W.contact(x, y, z, R, TMP) || (this.deck && y < this.floorY(x, z) + R + 1) || y < this.def.sea + R) return Math.max(0, t - step);
      t += step; }
    return len;
  }
  // The same for the moving traffic: how far along the line before the ship, flying it at `speed`, would meet a pod or a
  // vehicle where that will be by then (-1: none within len). r: the room kept around the ship's path.
  trafficAhead(px, py, pz, dx, dy, dz, len, speed, time, r = 5) {
    let best = -1; const v = Math.max(speed, 15), tauMax = len / v;
    for (const L of this.podLanes) { // quick reject: the lane's line against the path's start, by distance
      const ox = L.o.x - px, oy = L.o.y - py, oz = L.o.z - pz; if (ox * ox + oy * oy + oz * oz > (len + L.span + 40) * (len + L.span + 40)) continue;
      const sp = L.lane.speed * L.lane.dir, wx = dx * v - L.dir.x * sp, wy = dy * v - L.dir.y * sp, wz = dz * v - L.dir.z * sp, a = wx * wx + wy * wy + wz * wz, RR = (r + L.r) * (r + L.r); if (a < 1e-9) continue;
      for (let k = 0; k < L.lane.n; k++) { this.podPos(L, k, time, V3); const mx = V3.x - px, my = V3.y - py, mz = V3.z - pz, b = mx * wx + my * wy + mz * wz, c = mx * mx + my * my + mz * mz - RR;
        if (c <= 0) return 0; if (b <= 0) continue; const disc = b * b - a * c; if (disc < 0) continue; const tau = (b - Math.sqrt(disc)) / a; if (tau <= tauMax && (best < 0 || tau * v < best)) best = tau * v; } }
    for (const L of this.lanes) { const V = L.V, hx = V.hx + r, y0 = L.y + V.y0 - r, y1 = L.y + V.y1 + r;
      const oa = L.ax ? px - L.line : pz - L.line, da = L.ax ? dx : dz, ol = L.ax ? pz : px, dl = L.ax ? dz : dx;
      let t0 = 0, t1 = len, a, bb; // where the path is inside the lane's tube (across and height)
      if (da !== 0) { a = (-hx - oa) / da; bb = (hx - oa) / da; if (a > bb) { const w = a; a = bb; bb = w; } if (a > t0) t0 = a; if (bb < t1) t1 = bb; } else if (Math.abs(oa) > hx) continue;
      if (dy !== 0) { a = (y0 - py) / dy; bb = (y1 - py) / dy; if (a > bb) { const w = a; a = bb; bb = w; } if (a > t0) t0 = a; if (bb < t1) t1 = bb; } else if (py < y0 || py > y1) continue;
      if (t0 > t1 || (best >= 0 && t0 >= best)) continue;
      // the path's place along the lane, relative to the train of vehicles, when it enters and when it leaves the tube
      const gap = L.len / L.n, ext = Math.max(-V.z0, V.z1) + r + 4, u0 = (time + t0 / v) * L.sp + L.ph, u1 = (time + t1 / v) * L.sp + L.ph, s0 = ol + dl * t0 - L.o - u0, s1 = ol + dl * t1 - L.o - u1;
      if (Math.floor((Math.max(s0, s1) + ext) / gap) >= Math.ceil((Math.min(s0, s1) - ext) / gap)) best = t0; }
    for (const f of this.flyers) { const P = this.flyerPose(f, time); if (Math.abs(P.y - py) > len + f.r + 40 || Math.hypot(P.x - px, P.z - pz) > len + f.r + 160) continue;
      const vx0 = P.x, vy0 = P.y, vz0 = P.z; f.path(time + 0.25, V3, FQ2); const fvx = (V3.x - vx0) / 0.25, fvy = (V3.y - vy0) / 0.25, fvz = (V3.z - vz0) / 0.25;
      const wx = dx * v - fvx, wy = dy * v - fvy, wz = dz * v - fvz, a = wx * wx + wy * wy + wz * wz, RR = (r + f.r) * (r + f.r), mx = vx0 - px, my = vy0 - py, mz = vz0 - pz, b = mx * wx + my * wy + mz * wz, c = mx * mx + my * my + mz * mz - RR;
      if (c <= 0) return 0; if (a < 1e-9 || b <= 0) continue; const disc = b * b - a * c; if (disc < 0) continue; const tau = (b - Math.sqrt(disc)) / a; if (tau <= tauMax && (best < 0 || tau * v < best)) best = tau * v; }
    for (const L of this.lasers) { const dn = dx * L.n.x + dy * L.n.y + dz * L.n.z; if (Math.abs(dn) < 1e-6) continue; // a gate that is on (or about to be) when the ship gets there
      const tt = ((L.c.x - px) * L.n.x + (L.c.y - py) * L.n.y + (L.c.z - pz) * L.n.z) / dn; if (tt < 0 || tt > len || (best >= 0 && tt >= best)) continue;
      if (!this.laserCovers(L, px + dx * tt, py + dy * tt, pz + dz * tt)) continue; const ta = time + tt / v;
      if (this.laserOn(L, ta) || this.laserOn(L, ta + 0.35) || this.laserOn(L, Math.max(0, ta - 0.25))) best = Math.max(0, tt - 4); }
    for (const G of this.caps) { G.pose(time, FP, FQ); CB.set(G.c[0], G.c[1], G.c[2]).applyQuat(FQ).add(FP); // V15: the moving capsules: their bounding sphere where it is (they move a metre or two)
      const mx = CB.x - px, my = CB.y - py, mz = CB.z - pz, RR = (r + G.r) * (r + G.r), b = mx * dx + my * dy + mz * dz, c = mx * mx + my * my + mz * mz - RR;
      if (c <= 0) return 0; if (b <= 0) continue; const disc = b * b - c; if (disc < 0) continue; const tt = b - Math.sqrt(disc); if (tt <= len && (best < 0 || tt < best)) best = tt; }
    return best;
  }

  // --- pickups: the course's energy cells where they are, plus cells spread over the field ---
  placeCells(cfg) {
    const t = this.track, rng = makeRng(cfg.seed), b = this.bounds, out = t.cells.map(c => ({ p: t.pointAt(c.i, c.x, c.y), kind: c.ion ? 'ion' : 'energy', course: true }));
    const far = (p, d) => out.every(c => c.p.dist(p) > d);
    for (const [kind, want] of [['shield', cfg.shield], ['energy', cfg.energy]]) { let got = 0;
      for (let tries = 0; tries < 4000 && got < want; tries++) { const p = new Vec3(rng.range(b.minX + 120, b.maxX - 120), rng.range(b.yAir + 50, b.y1 - 50), rng.range(b.minZ + 120, b.maxZ - 120));
        if (!far(p, cfg.spacing) || !this.free(p.x, p.y, p.z, cfg.clearance) || !this.nav.reachable(p.x, p.y, p.z) || this.nearLane(p, 30)) continue;
        out.push({ p, kind, course: false }); got++; } }
    return out;
  }
  nearPods(x, y, z, d) { for (const L of this.podLanes) { const ox = x - L.o.x, oy = y - L.o.y, oz = z - L.o.z, al = clamp(ox * L.dir.x + oy * L.dir.y + oz * L.dir.z, -L.span, L.span); if (Math.hypot(ox - L.dir.x * al, oy - L.dir.y * al, oz - L.dir.z * al) < d) return true; } return false; }
  nearLane(p, d) { for (const L of this.lanes) { const across = L.ax ? p.x - L.line : p.z - L.line; if (Math.abs(across) < d && Math.abs(p.y - L.y) < d) return true; } return this.nearPods(p.x, p.y, p.z, d); }

  // --- spawns: six points on a hexagon around the centre at different heights, clear of everything, looking at the centre ---
  placeSpawns(cfg) {
    const b = this.bounds, out = [];
    for (let k = 0; k < 6; k++) { const a0 = k / 6 * Math.PI * 2 + 0.3; let found = null;
      search: for (let ring = 0; ring < 40 && !found; ring++) for (const da of [0, 1, -1, 2, -2, 3, -3]) for (const dy of [0, 30, -30, 60, -60]) {
        const a = a0 + da * 0.06 * (1 + ring * 0.2), rad = cfg.radius + (ring % 5 - 2) * 25, y = clamp(cfg.heights[k] + dy + Math.floor(ring / 5) * 20, b.yAir + 60, b.y1 - 60), x = b.cx + Math.cos(a) * rad, z = b.cz + Math.sin(a) * rad;
        if (!this.inField(x, y, z, 80) || !this.free(x, y, z, cfg.clearance) || !this.nav.reachable(x, y, z) || this.nearLane({ x, y, z }, 40)) continue;
        // a clear first stretch toward the centre
        const dx = b.cx - x, dz = b.cz - z, l = Math.hypot(dx, dz); if (this.world.raycast(x, y, z, dx / l, 0, dz / l, 120) >= 0) continue;
        found = { p: new Vec3(x, y, z), yaw: Math.atan2(dx, dz) }; break search; }
      if (!found) throw new Error(`arena ${this.id}: no free spawn point ${k}`);
      found.quat = new Quat().setAxisAngle(0, 1, 0, found.yaw); out.push(found); }
    return out;
  }
}
const CA = new Vec3(), CB = new Vec3(), TMP = {}, V3 = new Vec3(), A3 = [0, 0, 0], FP = new Vec3(), FQ = new Quat(), FQI = new Quat(), FQ2 = new Quat(), L3 = new Vec3(), N3 = new Vec3();

const cache = new Map();
export function getArena(id = 'spire') { if (!cache.has(id)) { const def = ARENAS[id]; if (!def) throw new Error('unknown arena ' + id); cache.set(id, new Arena(def)); } return cache.get(id); }
export { UP };
