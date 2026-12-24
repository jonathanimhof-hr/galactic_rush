// GALACTIC RUSH V23 — Dune Expanse, the desert planet (a 3D path, pathtrack10.js).
//
// The lap leaves Sandport, a caravan station on the open sand, swings north into the great dunes and races over them,
// leaping off the crests of two of them; it climbs onto the rock plateau, dives steeply into a narrow canyon and winds
// through it past the ruins of a lost city carved into its walls (its temple, its arches; fallen columns and blocks in
// the way), climbs out of it onto the dunes again and runs into a sandstorm that takes the view away (over a third crest
// in it), and comes out of the storm onto the long flat run where the great sandworm breaks through the course.
// Two kinds of section: the canyon tight and winding (corridor 20 m by 18 m, bends of 110 to 140 m), the dunes fast and
// huge (40 m by 24 m, sweeping arcs of 500 to 650 m). The lap is 9.8 km.
// The jumps are true jumps: over the crests the planet's gravity takes hold (sky.js, the system of Skyreach's leaps),
// so a ship flies off the brink and lands on the next dune's windward slope. The corridor's floor is the sand all along
// the dunes (src/render/courses/dune.js lays the dunes on it), so there is no invisible floor under a jump.
// The sandworm is a hazard of front.js (the system of Frontline's invasion zone, kind 'worm'): it breaks out of the sand
// at three sites of the long run, arcs across and over the corridor and dives back in.
// offline: true keeps it out of the eight courses every version knows; V23 games race it online among themselves
// (server/maps.mjs).
import { frontField } from './front.js';
import { skyField } from './sky.js';

const tagged = (t, tag) => t.tags.get(tag) || [];
const along = (t, tag, f) => { const a = tagged(t, tag); return a[Math.min(a.length - 1, Math.floor(f * a.length))]; };
function pads(t, list) { for (const i of list) t.pads.push({ i, x: t.lineX[i], y: t.lineY[i], r: 8 }); }
function cells(t, list, rng) {
  list.forEach((i0, k) => { const side = k % 2 ? -1 : 1;
    for (let j = 0; j < 4; j++) { const i = t.wrapIdx(i0 + j * 5); t.cells.push({ i, x: side * t.w[i] * 0.45 + rng.range(-2, 2), y: t.lineY[i] + rng.range(-0.3, 0.3) * Math.min(6, t.h[i]), ion: j === 3 && k % 3 === 1 }); } });
}
function checkpoints(t, n) { t.cpIdx = []; t.cpS = []; for (let k = 0; k < n; k++) { const i = Math.round(k * t.N / n) % t.N; t.cpIdx.push(i); t.cpS.push(i * t.D); } }
// a column standing from the floor through the corridor, a stone beam lying across it, a fallen block
const column = (t, i, x, r, kind) => t.addObstacle({ type: 'vbeam', kind, i: t.wrapIdx(i), x, r });
const lintel = (t, i, y, r, kind) => t.addObstacle({ type: 'hbeam', kind, i: t.wrapIdx(i), y, r });
const block = (t, rng, i, fx, r, kind) => { i = t.wrapIdx(i); const w = t.w[i], h = t.h[i], x = fx * (w - r - 4); t.addObstacle({ type: 'sphere', kind, i, x, y: -h + r * 0.75, r, spin: 0, seed: Math.floor(rng() * 1e6) }); };

export const V23_TRACKS = [
  {
    id: 'dune', name: 'Dune Expanse', short: 'DESERT PLANET', theme: 'dune', checkpoints: 10, seed: 231, build: 'path10', offline: true,
    tagline: 'Leap the crests of a sea of dunes, dive into a canyon of ancient ruins, race blind through a sandstorm and dodge the great sandworm.',
    path: { x: 0, z: 0, y: 22, heading: 0, w: 36, h: 22, turns: 360, maxBank: 18, segs: [
      { s: 340, tag: 'start' },
      { s: 100, y: 28, w: 40, h: 24, tag: 'dunes' },
      { turn: 90, r: 600, y: 34, tag: 'dunes' },
      { s: 200, y: 48, tag: 'dunes' },
      { s: 70, y: 20, tag: 'jump1' }, { s: 200, y: 42, tag: 'jump1' },
      { s: 160, y: 54, tag: 'dunes' },
      { s: 75, y: 22, tag: 'jump2' }, { s: 210, y: 46, tag: 'jump2' },
      { turn: -28, r: 500, y: 40, tag: 'dunes' }, { turn: 28, r: 500, y: 48, tag: 'dunes' },
      { s: 160, y: 62, w: 24, h: 18, tag: 'rim' },
      { s: 300, y: -58, w: 20, h: 18, tag: 'descent' },
      { turn: -55, r: 120, y: -66, tag: 'canyon' }, { s: 70, y: -68, tag: 'canyon' }, { turn: 100, r: 110, y: -62, tag: 'canyon' },
      { s: 160, y: -64, tag: 'temple' },
      { turn: -70, r: 120, y: -70, tag: 'canyon' }, { s: 60, y: -68, tag: 'canyon' }, { turn: 60, r: 130, y: -66, tag: 'canyon' },
      { s: 150, y: -68, tag: 'arches' },
      { turn: -40, r: 140, y: -64, tag: 'canyon' }, { turn: 95, r: 120, y: -66, tag: 'canyon' }, { s: 60, y: -64, tag: 'canyon' },
      { s: 320, y: 46, w: 36, h: 24, tag: 'climb' },
      { s: 140, y: 54, tag: 'storm' }, { s: 140, y: 36, tag: 'storm' }, { s: 140, y: 50, tag: 'storm' },
      { turn: 90, free: 'turn', r: 650, y: 40, tag: 'storm' },
      { s: 200, y: 56, tag: 'storm' },
      { s: 75, y: 24, tag: 'jump3' }, { s: 210, y: 46, tag: 'jump3' },
      { turn: -25, r: 600, y: 36, tag: 'storm' }, { turn: 25, r: 600, y: 44, tag: 'storm' },
      { s: 300, free: 'len', y: 32, w: 40, h: 26, tag: 'worm' },
      { turn: 90, r: 500, y: 24, w: 36, h: 22, tag: 'home' }, { s: 200, free: 'len', y: 22, tag: 'home' },
    ] },
    sky: { leaps: ['jump1', 'jump2', 'jump3'] },
    storm: { tag: 'storm', ramp: 260 }, // the sandstorm (drawn only: dune.js thickens the air over the storm's section, ramping in and out over `ramp` m)
    populate(t, rng) {
      checkpoints(t, this.checkpoints);
      const I = (tag, f) => along(t, tag, f), W = i => t.w[i], H = i => t.h[i];
      // the canyon's ruins: columns still standing in it, stone beams fallen across it, blocks fallen from its walls
      column(t, I('canyon', 0.12), 0.45 * W(I('canyon', 0.12)), 2.4, 'column');
      column(t, I('temple', 0.3), -0.5 * W(I('temple', 0.3)), 2.6, 'column');
      column(t, I('temple', 0.62), 0.42 * W(I('temple', 0.62)), 2.6, 'column');
      lintel(t, I('canyon', 0.45), 0.45 * H(I('canyon', 0.45)), 1.8, 'beam');
      lintel(t, I('arches', 0.4), -0.5 * H(I('arches', 0.4)), 1.8, 'beam');
      column(t, I('canyon', 0.78), -0.4 * W(I('canyon', 0.78)), 2.4, 'column');
      lintel(t, I('canyon', 0.9), 0.35 * H(I('canyon', 0.9)), 1.8, 'beam');
      [[0.3, 0.55, 4.5], [0.58, -0.6, 5], [0.68, 0.5, 4], [0.95, -0.5, 4.5]].forEach(([f, x, r]) => block(t, rng, I('canyon', f), x, r, 'block'));
      // half-buried ruins out in the dunes and the storm: the tops of old columns standing out of the sand
      column(t, I('dunes', 0.18), -0.55 * W(I('dunes', 0.18)), 2.2, 'column');
      column(t, I('storm', 0.62), 0.5 * W(I('storm', 0.62)), 2.2, 'column');
      pads(t, [I('start', 0.6), I('dunes', 0.32), I('jump1', 0.05), I('jump2', 0.05), I('rim', 0.4), I('canyon', 0.22), I('temple', 0.8), I('canyon', 0.62), I('climb', 0.5), I('storm', 0.3), I('jump3', 0.05), I('worm', 0.12), I('home', 0.5)]);
      cells(t, [I('dunes', 0.08), I('dunes', 0.6), I('canyon', 0.35), I('arches', 0.6), I('storm', 0.12), I('storm', 0.85), I('worm', 0.62)], rng);
      // the leaps over the crests (sky.js) and the sandworm (front.js)
      skyField(t, this.sky);
      const worms = [[0.26, 1], [0.52, -1], [0.78, 1]].map(([f, side], k) => { const i = I('worm', f);
        return { i, side, r: 13, n: 22, sp: 9, X: W(i) + 80, peak: H(i) + 20, lead: 60, rise: 2.8, warn: 1.8, period: rng.range(15, 18), phase: k * 5.3 + rng.range(0, 2) }; });
      frontField(t, { worms });
    },
  },
];
