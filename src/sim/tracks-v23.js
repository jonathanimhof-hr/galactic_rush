// GALACTIC RUSH V23 — Dune Expanse, the desert planet (a 3D path, pathtrack10.js). Reworked in V25 (course id 'dune2':
// the V23 course, id 'dune', stays online for V23 and V24 games through server/legacy.mjs).
//
// The lap leaves Sandport, a caravan station on the open sand, swings north into the great dunes and races over them,
// leaping off the crests of two of them; it climbs onto the plateau of a sandstone massif and drops into a slot canyon at
// its head: a dry wash that cuts ever deeper into the rock as its floor falls, then a slot 20 m wide winding between
// sculpted walls that close over it (a log jammed across it by a flash flood, a dry waterfall), opening into a sunlit court
// before the facade of a temple carved into the rock. The course runs through the temple: its portico, its great hall on two
// rows of columns, the ambulatory round its sanctuary, a narrow passage out the back into the gorge, whose mouth opens in
// the massif's cliff onto the dunes. The floor falls all the way from the plateau to the sand, as water would run (V23's
// canyon was a box dived into and climbed out of, and V23 drew the land far out across the course: V25 draws no ground
// in the corridor anywhere, tests/v25-dune-audit.mjs). It runs into a sandstorm that takes the view away (over a third
// crest in it), and comes out of the storm onto the long flat run where the great sandworm breaks through the course.
// The dunes are fast and huge (72 to 80 m wide, 48 to 52 m high, sweeping arcs of 500 to 650 m); the slot is 20 m wide and
// 23 m high in bends of 180 to 190 m, the temple 52 m wide. The lap is 9.98 km (no more than 10).
// The jumps are true jumps: over the crests the planet's gravity takes hold (sky.js, the system of Skyreach's leaps),
// so a ship flies off the brink and lands on the next dune's windward slope. The corridor's floor is the sand all along
// the dunes (src/render/courses/dune.js lays the dunes on it), so there is no invisible floor under a jump, and the sand
// is solid: a ship skimming it throws up a spray of sand, and a hard landing costs hull as any wall does.
// The sandworm is a hazard of front.js (the system of Frontline's invasion zone, kind 'worm'): it breaks out of the sand
// at three sites of the long run, arcs across and over the corridor and dives back in.
// offline: true keeps it out of the eight courses every version knows; V25 games race it online among themselves
// (server/maps.mjs).
import { frontField } from './front.js';
import { skyField } from './sky.js';

const tagged = (t, tag) => t.tags.get(tag) || [];
const at = tagged;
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
    id: 'dune2', name: 'Dune Expanse', short: 'DESERT PLANET', theme: 'dune', checkpoints: 10, seed: 231, build: 'path10', offline: true,
    tagline: 'Leap the crests of a sea of dunes, thread a slot canyon into a temple carved in the rock, race blind through a sandstorm and dodge the great sandworm.',
    path: { x: 0, z: 0, y: 22, heading: 0, w: 36, h: 22, turns: 360, maxBank: 18, segs: [
      { s: 280, tag: 'start' },
      { s: 80, y: 28, w: 40, h: 24, tag: 'dunes' },
      { turn: 90, r: 600, y: 34, tag: 'dunes' },
      { s: 200, y: 48, tag: 'dunes' },
      { s: 70, y: 20, tag: 'jump1' }, { s: 200, y: 42, tag: 'jump1' },
      { s: 160, y: 54, tag: 'dunes' },
      { s: 75, y: 22, tag: 'jump2' }, { s: 210, y: 46, tag: 'jump2' },
      { turn: -28, r: 500, y: 40, tag: 'dunes' }, { turn: 28, r: 500, y: 48, tag: 'dunes' },
      { s: 140, y: 60, w: 20, h: 16, tag: 'rim' },
      // V25: the canyon is a slot cut into the sandstone massif, entered at its head on the plateau (a dry wash that cuts in
      // ever deeper as its floor falls), with the temple carved into the rock where it is deepest, and its mouth in the
      // massif's cliff at the foot of the dunes: the floor falls all the way, from the plateau (44 m) to the sand (6 m)
      { s: 160, y: 50, w: 12, h: 12, bank: 0, tag: 'wash' },
      { turn: -28, r: 190, y: 46.38, w: 10, h: 11.5, bank: 0, tag: 'slot' },
      { s: 30, y: 46.01, tag: 'slot' },
      { turn: 36, r: 180, y: 44.64, bank: 0, tag: 'slot' },
      { s: 30, y: 44.28, tag: 'slot' },
      { turn: -32, r: 180, y: 43.06, bank: 0, tag: 'slot' },
      { s: 40, y: 42.58, tag: 'slot' },
      { turn: 40, r: 190, y: 40.98, bank: 0, tag: 'slot' },
      { s: 30, y: 40.61, tag: 'slot' },
      { turn: -36, r: 180, y: 39.24, bank: 0, tag: 'slot' },
      { s: 30, y: 38.88, tag: 'slot' },
      { turn: 26, r: 190, y: 37.84, bank: 0, tag: 'slot' },
      { s: 34, y: 29.84, tag: 'pouroff' }, // a dry waterfall: the floor drops 8 m
      { turn: -36, r: 180, y: 28.47, bank: 0, tag: 'slot' },
      { s: 30, y: 28.11, tag: 'slot' },
      { turn: 40, r: 190, y: 26.5, bank: 0, tag: 'slot' },
      { s: 60, y: 27, w: 26, h: 13, tag: 'plaza' }, { s: 60, tag: 'plaza' }, // the slot opens into a sunlit court before the temple's facade
      { s: 14, tag: 'portal' }, // through the facade's portico
      { s: 160, tag: 'hall' }, // the great hall, its roof on two rows of columns
      { s: 30, w: 15, tag: 'apse' }, // its walls close in toward the sanctuary
      { turn: 90, r: 85, bank: 0, tag: 'sanctum' }, // the ambulatory round the sanctuary
      { s: 12, y: 23.5, w: 8, h: 9.5, tag: 'passage' }, { s: 98, y: 21.5, tag: 'passage' },
      { s: 10, y: 26, w: 16, h: 16, tag: 'gorge' }, { turn: -40, r: 200, y: 24.5, bank: 0, tag: 'gorge' }, { s: 60, y: 23.5, tag: 'gorge' }, { turn: 30, r: 220, y: 22.5, bank: 0, tag: 'gorge' }, { s: 60, y: 22, tag: 'gorge' },
      { s: 95, y: 54, w: 36, h: 24, tag: 'storm' }, { s: 95, y: 36, tag: 'storm' }, { s: 95, y: 50, tag: 'storm' },
      { turn: 90, free: 'turn', r: 650, y: 40, tag: 'storm' },
      { s: 200, y: 56, tag: 'storm' },
      { s: 75, y: 24, tag: 'jump3' }, { s: 210, y: 46, tag: 'jump3' },
      { turn: -35, r: 600, y: 36, tag: 'storm' }, { turn: 35, r: 600, y: 44, tag: 'storm' },
      { s: 300, free: 'len', y: 32, w: 40, h: 26, tag: 'worm' },
      { turn: 90, r: 400, y: 24, w: 36, h: 22, tag: 'home' }, { s: 200, free: 'len', y: 22, tag: 'home' },
    ] },
    sky: { leaps: ['jump1', 'jump2', 'jump3'] },
    storm: { tag: 'storm', ramp: 260 }, // the sandstorm (drawn only: dune.js thickens the air over the storm's section, ramping in and out over `ramp` m)
    populate(t, rng) {
      checkpoints(t, this.checkpoints);
      const I = (tag, f) => along(t, tag, f), W = i => t.w[i], H = i => t.h[i];
      // V25: the speed a pilot can hold through the slot and the temple (the AI's corner speed, src/sim/ai.js): a ship carried
      // much faster through its bends slides across it into the outer wall before it has turned (the slot is 20 m wide)
      t.aiCap = new Float32Array(t.N).fill(Infinity);
      for (const [tag, v] of [['wash', 150], ['slot', 128], ['pouroff', 128], ['plaza', 150], ['portal', 140], ['hall', 140], ['apse', 130], ['sanctum', 120], ['passage', 125], ['gorge', 150]]) for (const i of tagged(t, tag)) t.aiCap[i] = v;
      // V25: the slot: a log jammed across it by a flash flood, boulders fallen to its floor
      lintel(t, I('slot', 0.4), 0.3 * H(I('slot', 0.4)), 1.1, 'log');
      { const i = I('pouroff', 0.99) + 3, r = 2.8; t.addObstacle({ type: 'sphere', kind: 'block', i: t.wrapIdx(i), x: -(W(i) - r * 0.7), y: -H(i) + r * 0.75, r, spin: 0, seed: Math.floor(rng() * 1e6) }); } // fallen down the dry falls, against the wall
      // the temple's great hall: two rows of five columns, and a column fallen across its floor
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const i = I('hall', 0.1 + k * 0.2); column(t, i, s * 0.62 * W(i), 2.4, 'column'); }
      lintel(t, I('hall', 0.6), -H(I('hall', 0.6)) + 2.4, 2.4, 'fallen');
      // the gorge: blocks fallen from its cliffs
      [[0.3, 1, 4.5]].forEach(([f, side, r]) => { const i = I('gorge', f); t.addObstacle({ type: 'sphere', kind: 'block', i, x: side * (W(i) - r * 0.7), y: -H(i) + r * 0.75, r, spin: 0, seed: Math.floor(rng() * 1e6) }); }); // against its walls
      // half-buried ruins out in the dunes and the storm: the tops of old columns standing out of the sand
      column(t, I('dunes', 0.18), -0.55 * W(I('dunes', 0.18)), 2.2, 'column');
      column(t, I('storm', 0.62), 0.5 * W(I('storm', 0.62)), 2.2, 'column');
      pads(t, [I('start', 0.6), I('dunes', 0.32), I('jump1', 0.05), I('jump2', 0.05), I('rim', 0.4), I('wash', 0.5), I('plaza', 0.3), I('hall', 0.5), I('gorge', 0.48), I('storm', 0.3), I('jump3', 0.05), I('worm', 0.12), I('home', 0.5)]);
      cells(t, [I('dunes', 0.08), I('dunes', 0.6), I('slot', 0.33), I('gorge', 0.2), I('storm', 0.12), I('storm', 0.85), I('worm', 0.62)], rng);
      // the leaps over the crests (sky.js) and the sandworm (front.js)
      skyField(t, this.sky);
      const worms = [[0.26, 1], [0.52, -1], [0.78, 1]].map(([f, side], k) => { const i = I('worm', f);
        return { i, side, r: 13, n: 22, sp: 9, X: W(i) + 18, peak: H(i) + 8, lead: 60, rise: 2.8, warn: 1.8, period: rng.range(15, 18), phase: k * 5.3 + rng.range(0, 2) }; }); // out of the sand just beyond one side, up through the corridor, arching over its middle (45 m clear under its belly there), down through the other side
      frontField(t, { worms });
    },
  },
];
