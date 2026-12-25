// GALACTICUS V28 — the special races: two courses raced once from a start to a finish (no laps), offered under Race →
// Special race only (not in quick races, championships, time trials or online). Both are 3D paths (pathtrack10.js);
// special.js turns them into sprints: the course is still a closed path for the simulation, but its last part, far
// away and never drawn, only leads back to the start; the finish line lies before it, with a run-out beyond.
//
// Paradox — the anomaly zone. A region where reality seems to come apart. From a shattered plain the course climbs and
// rolls over onto its back: the land hangs upside down above it (the islands' meadows and forests overhead, their
// waterfalls falling up), and the course runs on under them, inverted, before it rolls back. Through the first gate of
// light the world is a void of floating stairs and arches at every angle; the course twists once round its own axis
// through a tube of rings and drops down a shaft through an impossible tower. Through the second gate it skims a
// mirror lake whose reflections do not agree with the world above it, climbs, and through the third gate it is back
// over the plain, where the finish lies.
//
// Hyperdrive — a race through an artificial hyperspace tunnel, straight ahead. From a launch rail in open space the
// field flies through the gate ring and is catapulted into the tunnel at more than four times its top speed (the
// hyper field: special.js); fourteen kilometres on, through the exit ring, it is braked back to normal speed in
// another star system and races the last stretch to the finish.
import { diveRun } from './pathtrack10.js';
import { hyperField } from './special.js';

const tagged = (t, tag) => t.tags.get(tag) || [];
const along = (t, tag, f) => { const a = tagged(t, tag); return a[Math.min(a.length - 1, Math.max(0, Math.floor(f * a.length)))]; };
function pads(t, list) { for (const i of list) t.pads.push({ i, x: t.lineX[i], y: t.lineY[i], r: 7 }); }
function cells(t, list, rng) {
  list.forEach((i0, k) => { const side = k % 2 ? -1 : 1;
    for (let j = 0; j < 4; j++) { const i = t.wrapIdx(i0 + j * 5); t.cells.push({ i, x: side * t.w[i] * 0.4 + rng.range(-1, 1), y: t.lineY[i] + rng.range(-0.3, 0.3) * Math.min(4, t.h[i]), ion: j === 3 && k % 3 === 1 }); } });
}
// the hidden way back: down out of sight, round in four quarter turns and up again onto the start's approach
const RETURN = (r, deep, approach) => [
  { turn: 90, r, bank: 0, y: deep, tag: 'hidden' }, { s: 1000, free: 'len', min: 100, y: deep, tag: 'hidden' },
  { turn: 90, r, bank: 0, y: deep, tag: 'hidden' }, { s: 1000, free: 'len', min: 100, y: deep, tag: 'hidden' },
  { turn: 90, r, bank: 0, y: deep, tag: 'hidden' }, { s: approach.west, y: deep, tag: 'hidden' },
  { turn: 90, free: 'turn', r, bank: 0, y: 0, tag: 'hidden' },
  { s: approach.s, y: 0, w: approach.w, h: approach.h, tag: 'approach' }, // onto the start's approach: the grid stands on its end
];
export const PARADOX_ZONES = Object.freeze(['dusk', 'void', 'mirror']); // the three worlds (special.js zoneAt)
const DROP = { R: 60, ramp: 30 }, DROP_S = 2 * diveRun(DROP.R, DROP.ramp);

export const V28_SPECIALS = [
  {
    id: 'paradox', name: 'Paradox', short: 'ANOMALY ZONE', theme: 'paradox', checkpoints: 10, seed: 281, build: 'path10', special: true, pay: 0.65,
    tagline: 'An anomaly zone where reality comes apart: land hanging upside down, space that twists, gates into other worlds.',
    sprint: { finish: 'runout', zones: [['start', 'dusk'], ['gateA', 'void'], ['gateB', 'mirror'], ['gateC', 'dusk']] },
    path: { x: 0, z: 0, y: 0, heading: 0, w: 30, h: 18, turns: 360, maxBank: 18, segs: [
      { s: 520, tag: 'start' }, // the shattered plain: the start line where this begins
      { turn: 55, r: 320, tag: 'plain' }, { s: 260, tag: 'plain' }, { turn: -35, r: 360, tag: 'plain' },
      { s: 520, y: 160, tag: 'rise' }, // up off the plain toward the land hanging in the sky
      { s: 340, roll: 180, tag: 'flip' }, // the world turns over
      { turn: -80, r: 380, bank: 0, tag: 'inverted' }, { s: 380, tag: 'inverted' }, { turn: 65, r: 330, bank: 0, tag: 'inverted' }, { s: 240, tag: 'inverted' },
      { s: 340, roll: -180, tag: 'unflip' }, // and back
      { s: 160, y: 185, tag: 'gateA' }, // the first gate: into the void
      { turn: -110, r: 300, y: 215, tag: 'stairs' }, { s: 260, tag: 'stairs' }, { turn: 70, r: 280, y: 235, tag: 'stairs' },
      { s: 640, roll: 360, w: 26, h: 18, tag: 'twist' }, // once round the course's own axis, through a tube of rings
      { s: 140, tag: 'tower' }, { s: DROP_S, dive: DROP.R, ramp: DROP.ramp, y: -60, w: 22, h: 18, tag: 'drop' }, // down a shaft through the impossible tower
      { s: 120, w: 30, h: 18, tag: 'gateB' }, // the second gate: onto the mirror lake
      { turn: 85, r: 420, y: -66, tag: 'mirror' }, { s: 700, tag: 'mirror' }, { turn: -70, r: 420, tag: 'mirror' }, { s: 300, tag: 'mirror' },
      { s: 380, y: 30, tag: 'climb' },
      { s: 160, y: 40, tag: 'gateC' }, // the third gate: back over the plain
      { turn: 100, r: 360, y: 10, tag: 'home' }, { s: 380, y: 0, tag: 'home' },
      { s: 700, tag: 'runout' }, // the finish line where this begins
      ...RETURN(700, -2600, { west: 5200, s: 1400, w: 30, h: 18 }),
    ] },
    populate(t, rng) {
      const I = (tag, f) => along(t, tag, f), W = i => t.w[i], H = i => t.h[i];
      // floating shards of the broken world: rock and crystal hanging in the corridor
      const sphere = (i, x, y, r, kind) => t.addObstacle({ type: 'sphere', kind, i: t.wrapIdx(i), x, y, r, spin: rng.range(-0.4, 0.4), seed: Math.floor(rng() * 1e6), ...(kind === 'shardMove' ? { move: { ax: 0, ay: Math.min(5, H(i) - Math.abs(y) - r - 3), w: rng.range(0.4, 0.7), ph: rng.range(0, 6.28) } } : {}) });
      [[0.35, 0.45, 0.2, 4], [0.7, -0.5, -0.1, 3.5]].forEach(([f, x, y, r]) => { const i = I('plain', f); sphere(i, x * W(i), y * H(i), r, 'shard'); });
      [[0.3, -0.35, 0.1, 3.5], [0.62, 0.4, -0.25, 4]].forEach(([f, x, y, r]) => { const i = I('inverted', f); sphere(i, x * W(i), y * H(i), r, 'shardMove'); });
      [[0.25, 0.4, 0, 4], [0.55, -0.45, 0.2, 3.5], [0.85, 0.2, -0.3, 3]].forEach(([f, x, y, r]) => { const i = I('stairs', f); sphere(i, x * W(i), y * H(i), r, 'cube'); });
      [[0.3, 0.5, 0, 3.5], [0.6, -0.4, 0, 3.5]].forEach(([f, x, y, r]) => { const i = I('mirror', f); sphere(i, x * W(i), y * H(i), r, 'shardMove'); });
      pads(t, [I('start', 0.6), I('plain', 0.55), I('inverted', 0.4), I('stairs', 0.45), I('mirror', 0.3), I('mirror', 0.75), I('home', 0.6)]);
      cells(t, [I('plain', 0.2), I('inverted', 0.75), I('stairs', 0.7), I('mirror', 0.5), I('climb', 0.4)], rng);
    },
  },
  {
    id: 'hyperdrive', name: 'Hyperdrive', short: 'HYPERSPACE', theme: 'hyper', checkpoints: 8, seed: 283, build: 'path10', special: true, pay: 0.5,
    tagline: 'Straight ahead through an artificial hyperspace tunnel: through the gate ring, catapulted far past top speed, out at the other end.',
    sprint: { finish: 'runout', hyper: { tag: 'hyper', k: 4.2, up: 360, down: 480 } },
    path: { x: 0, z: 0, y: 0, heading: 0, w: 34, h: 18, turns: 360, maxBank: 0, segs: [
      { s: 700, tag: 'launch' }, // the launch rail: the start line where this begins
      { s: 1100, w: 40, h: 22, tag: 'launch' },
      { s: 240, tag: 'ringIn' }, // the gate ring
      { s: 14000, w: 46, h: 30, tunnel: true, tag: 'hyper' }, // hyperspace
      { s: 240, w: 40, h: 22, tag: 'ringOut' }, // the exit ring
      { s: 1500, w: 34, h: 18, tag: 'arrive' }, // another star system
      { s: 1100, tag: 'runout' }, // the finish line where this begins
      ...RETURN(1600, -3000, { west: 7000, s: 2000, w: 34, h: 18 }),
    ] },
    populate(t, rng) {
      const I = (tag, f) => along(t, tag, f);
      pads(t, [I('launch', 0.3), I('launch', 0.62), I('launch', 0.85), I('arrive', 0.3), I('arrive', 0.7)]);
      cells(t, [I('launch', 0.45), I('launch', 0.75), I('arrive', 0.5)], rng);
      // a few beacon pylons on the launch rail and in the arrival lane, to thread
      for (const [tag, f, x] of [['launch', 0.53, -0.45], ['launch', 0.57, 0.45], ['arrive', 0.42, 0], ['arrive', 0.58, -0.5], ['arrive', 0.6, 0.5]]) { const i = I(tag, f); t.addObstacle({ type: 'vbeam', kind: 'pylon', i, x: x * t.w[i], r: 2.4 }); }
      hyperField(t, this.sprint.hyper);
    },
  },
];
