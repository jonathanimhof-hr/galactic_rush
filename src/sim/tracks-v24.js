// GALACTIC RUSH V24 — Atlantis, the city under the sea (a 3D path, pathtrack10.js).
//
// The lap starts on the open sea at Poseidon Station, a floating platform over the city. The course dives into the
// station's descent shaft and falls straight down it (a vertical shaft: pathtrack10.js, dive), 500 m into the deep,
// levels out into the abyssal tube, a glass tunnel along the sea floor, and passes Pressure Lock Alpha, where the tube's
// air gives way to the sea (its flood jets fire across the chamber). Beyond the lock the corridor opens out to 560 m wide
// and 120 m high: the race crosses the city once, on a great curve round its citadel, over the roofs of its districts,
// between its towers, over and round its glass domes, under its transit tubes, through the paths of its submarines;
// almost the whole city lies inside the corridor. At the far side Pressure Lock Omega leads into a second tube, a glass
// spiral that climbs round the Lighthouse of Atlantis, and into the lift, a second vertical shaft that rises back to
// the surface, 700 m south of the start, for the run home over the waves. Two shafts, two different tubes.
// Every solid thing inside the corridor collides where it is drawn: towers are upright cylinders (vbeam), domes are
// spheres sunk into the floor (sphere), transit tubes cross the whole corridor (hbeam), submarines are rows of spheres
// crossing it (the game's traffic lanes), the locks' flood jets are front.js hazards (kind 'jet': water, so they shove
// a ship aside and slow it, but never stop it dead). src/render/courses/atlantis*.js draws each where it collides.
// offline: true keeps it out of the eight courses every version knows; V24 games race it online among themselves
// (server/maps.mjs).
import { frontField } from './front.js';
import { diveRun } from './pathtrack10.js';

const tagged = (t, tag) => t.tags.get(tag) || [];
const along = (t, tag, f) => { const a = tagged(t, tag); return a[Math.min(a.length - 1, Math.max(0, Math.floor(f * a.length)))]; };
function pads(t, list) { for (const i of list) t.pads.push({ i, x: t.lineX[i], y: t.lineY[i], r: 8 }); }
function cells(t, list, rng) {
  list.forEach((i0, k) => { const side = k % 2 ? -1 : 1;
    for (let j = 0; j < 4; j++) { const i = t.wrapIdx(i0 + j * 5); t.cells.push({ i, x: side * Math.min(t.w[i] * 0.45, 40) + rng.range(-2, 2), y: t.lineY[i] + rng.range(-0.3, 0.3) * Math.min(6, t.h[i]), ion: j === 3 && k % 3 === 1 }); } });
}
function checkpoints(t, n) { t.cpIdx = []; t.cpS = []; for (let k = 0; k < n; k++) { const i = Math.round(k * t.N / n) % t.N; t.cpIdx.push(i); t.cpS.push(i * t.D); } }
// the city's curves are flat (bank 0), so its towers stand upright in the corridor's frame; its solid parts inside the corridor: a tower (an upright cylinder through the corridor's whole height), a dome
// (a sphere whose centre lies `sunk` m under the corridor's floor), a transit tube (a cylinder across its whole width)
// exact: the collision is the true cylinder about its axis in world space (race.js), not one in the course's frame, which bends
// round the city's curves (a tower 200 m off the centre of an 800 m curve would otherwise be a quarter thinner along it)
const tower = (t, i, x, r, kind = 'tower') => { i = t.wrapIdx(i); t.addObstacle({ type: 'vbeam', kind, i, x, r, exact: true, axisP: t.pointAt(i, x, 0), axisD: t.nrm[i].clone() }); };
const dome = (t, i, x, r, cap, kind = 'dome') => { i = t.wrapIdx(i); t.addObstacle({ type: 'sphere', kind, i, x, y: -t.h[i] - (r - cap), r, cap, spin: 0, seed: i * 7 + 1 }); };
const transit = (t, i, y, r, kind = 'transit') => { i = t.wrapIdx(i); t.addObstacle({ type: 'hbeam', kind, i, y, r, exact: true, axisP: t.pointAt(i, 0, y), axisD: t.bin[i].clone() }); };

export const ATLANTIS = Object.freeze({ DEPTH: -500, SEA: 0, CITY_W: 280, CITY_H: 60, TUBE: 10, SUB: { r: 4.5, n: 6, sp: 4 } });
export const CITY_TAGS = ['gate', 'harbor', 'agora', 'domes', 'old']; // the city's districts along the course (with 'outflow', its last stretch)

export const V24_TRACKS = [
  {
    id: 'atlantis2', name: 'Atlantis', short: 'CITY UNDER THE SEA', theme: 'atlantis', checkpoints: 10, seed: 241, build: 'path10', offline: true,
    tagline: 'Dive down a vertical shaft into the deep, pass the pressure locks and race through a vast city under the sea, between its towers and glass domes, then climb the glass spiral back to the surface.',
    path: { x: 0, z: 0, y: 18, heading: 0, w: 34, h: 16, turns: 720, maxBank: 16, segs: [
      { s: 170, tag: 'start' },
      { s: 150, w: 14, tag: 'intake' },
      { s: 2 * diveRun(150, 100), dive: 150, ramp: 100, y: -500, tag: 'shaft' },
      { s: 160, w: 13, h: 12, tag: 'tube' }, { turn: 40, r: 600, tag: 'tube' }, { s: 60, tag: 'tube' }, { turn: 50, r: 600, tag: 'tube' }, { s: 90, tag: 'tube' },
      { s: 170, w: 15, h: 14, tag: 'lock' },
      { s: 320, w: 280, h: 60, tag: 'gate' },
      { turn: 90, r: 800, bank: 0, tag: 'harbor' }, { s: 780, tag: 'agora' }, { turn: 90, r: 800, bank: 0, tag: 'domes' }, { s: 300, free: 'len', tag: 'old' },
      { s: 260, w: 15, h: 14, tag: 'outflow' },
      { s: 170, tag: 'lock2' },
      { s: 60, w: 13, h: 12, tag: 'spiral' },
      { turn: 90, r: 170, y: -478, tag: 'spiral' }, { turn: 90, r: 170, y: -456, tag: 'spiral' }, { turn: 90, r: 170, y: -434, tag: 'spiral' }, { turn: 90, r: 170, y: -412, tag: 'spiral' },
      { turn: 90, free: 'turn', r: 170, y: -390, tag: 'spiral' }, { s: 80, w: 14, h: 16, tag: 'spiral' },
      { s: 2 * diveRun(140, 100), dive: 140, ramp: 100, y: 18, tag: 'lift' },
      { s: 80, w: 34, tag: 'arrival' }, { s: 200, free: 'len', tag: 'home' },
    ] },
    populate(t, rng) {
      checkpoints(t, this.checkpoints);
      const I = (tag, f) => along(t, tag, f), W = i => t.w[i];
      // ---- the city (inside the corridor; lateral x in metres, + right; the curves turn right, so + is their inside)
      // the Gate: the Pillars of Poseidon, two colossal columns where the corridor opens out of the lock's mouth
      { const i = I('gate', 0.78); tower(t, i, -0.42 * W(i), 9, 'pillar'); tower(t, i, 0.42 * W(i), 9, 'pillar'); }
      // the harbour: sub pens and cargo towers, a dome over the market
      [[0.12, -150, 14], [0.2, 120, 18], [0.33, -40, 16], [0.42, 190, 13], [0.55, -200, 15], [0.63, 60, 20], [0.78, -110, 14], [0.88, 160, 16]]
        .forEach(([f, x, r]) => tower(t, I('harbor', f), x, r));
      [[0.27, 60, 46, 26], [0.7, -40, 52, 30]].forEach(([f, x, r, cap]) => dome(t, I('harbor', f), x, r, cap));
      // the agora: the great domes of the forum, the temple's colonnade, the transit line overhead
      [[0.2, -150, 60, 34], [0.62, 130, 64, 36]].forEach(([f, x, r, cap]) => dome(t, I('agora', f), x, r, cap));
      [[0.4, -60, 12], [0.4, 30, 12], [0.85, -200, 18], [0.88, 40, 15]].forEach(([f, x, r]) => tower(t, I('agora', f), x, r));
      transit(t, I('agora', 0.5), 16, 5);
      // the domes: the garden quarter under its glass, with slender residential towers between
      [[0.1, 160, 50, 28], [0.24, -120, 56, 30], [0.38, 90, 44, 26], [0.52, -190, 58, 32], [0.66, 30, 48, 27], [0.8, 200, 54, 30], [0.92, -80, 46, 26]]
        .forEach(([f, x, r, cap]) => dome(t, I('domes', f), x, r, cap));
      [[0.17, 20, 11], [0.31, -10, 12], [0.45, 200, 13], [0.59, -60, 11], [0.73, -200, 14], [0.86, 90, 12]].forEach(([f, x, r]) => tower(t, I('domes', f), x, r));
      transit(t, I('domes', 0.04), 22, 5); transit(t, I('domes', 0.98), -6, 5);
      // old Atlantis: the drowned temple quarter, its last standing columns
      [[0.3, -140, 6], [0.3, 140, 6], [0.62, -60, 7], [0.62, 60, 7]].forEach(([f, x, r]) => tower(t, I('old', f), x, r, 'column'));
      // ---- submarines crossing the city (rows of spheres along their hulls: the game's traffic lanes; each runs from a sub pen
      //      beyond one side of the corridor to one beyond the other)
      const S = ATLANTIS.SUB;
      // V25: thirteen of them (V24 had five), so that they cross the racing line all the way through the city
      [['harbor', 0.05, 0.25, 1, 22], ['harbor', 0.48, -0.35, -1, 18], ['agora', 0.3, 0.45, 1, 20], ['domes', 0.45, -0.2, -1, 24], ['old', 0.75, 0.3, 1, 19],
        ['gate', 0.62, 0.05, -1, 17], ['harbor', 0.8, 0.1, 1, 20], ['agora', 0.1, -0.3, -1, 19], ['agora', 0.55, 0.15, 1, 16], ['agora', 0.8, -0.45, -1, 21],
        ['domes', 0.15, 0.35, 1, 18], ['domes', 0.75, -0.1, -1, 20], ['old', 0.3, -0.25, -1, 17]].forEach(([tag, f, yk, dir, speed], k) => {
        const i = I(tag, f), span = 2 * (t.w[i] + 70);
        t.traffic.push({ i, y: yk * t.h[i], dir, speed, spacing: S.sp, phase: rng.range(0, span), n: S.n, r: S.r, seed: 2400 + k, kind: 'sub' }); });
      // ---- boost pads and ion cells
      pads(t, [I('start', 0.55), I('tube', 0.15), I('tube', 0.8), I('gate', 0.3), I('harbor', 0.5), I('agora', 0.15), I('domes', 0.3), I('domes', 0.7), I('old', 0.5), I('spiral', 0.3), I('spiral', 0.75), I('arrival', 0.5)]); // V25: the last one on the run from the lift (V24's stood on the grid, in the home straight)
      cells(t, [I('tube', 0.5), I('gate', 0.55), I('harbor', 0.3), I('agora', 0.75), I('domes', 0.55), I('old', 0.2), I('spiral', 0.55), I('home', 0.25)], rng);
      // ---- the locks' flood jets (front.js, kind 'jet'): nozzles in the chamber's walls fire water straight across it, in turn
      const jets = [];
      for (const [tag, list] of [['lock', [[0.3, 1, 6], [0.5, -1, -6], [0.72, 1, 2]]], ['lock2', [[0.35, -1, -5], [0.65, 1, 6]]]])
        list.forEach(([f, side, y], k) => jets.push({ i: I(tag, f), side, y, r: 2.4, speed: 60, hold: 0.9, period: rng.range(3.8, 4.8), phase: k * 1.37 + rng.range(0, 1), out: 2 }));
      frontField(t, { jets });
    },
  },
];
