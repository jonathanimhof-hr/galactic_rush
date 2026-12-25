// GALACTIC RUSH V25 — the Battlecruiser, a course inside a warship of the Imperium under attack by a rebel fleet (a 3D path,
// pathtrack10.js, with V24's vertical shafts).
//
// The lap never leaves the ship. It starts in the main hangar on the port flank, whose mouth stands open to space: the
// battle outside fills it. It leaves the hangar by its forward blast door into the gun deck's corridors (tight: 18 m wide,
// 15 m high, bends of 70 m one after another, a ramp up), drops down a lift shaft 100 m to the reactor deck, runs a quarter
// of the way round the reactor's core in its chamber (its conduits overloading and bursting), threads the coolant
// conduits (15 m square, S-bends), climbs a lift shaft to the hangar deck again and crosses the starboard hangar, whose
// outer door has been blown in: through the hole the rebel corvettes and fighters fly past, burning wreckage falls from
// its torn roof, wrecked fighters lie across its floor. Out of it, up two ramps to the troop deck and through its
// assembly hall (two rows of pillars), down a lift shaft 130 m to the engine deck, across the stern past the engines'
// cores (their power couplings bursting), forward along the ship's spine, the long corridor down its middle, and up the
// last lift shaft into the main hangar again from astern, where the finish line is. Many changes of direction, five
// changes of deck (from 100 m below the hangar deck to 30 m above it).
// The corridors are much narrower than the pilots' habit on open courses, so the AI pilots hold the speed a ship can
// carry through them (t.aiCap, src/sim/ai.js, as on Dune Expanse's slot). The bursting conduits and couplings are shells of
// front.js (an explosion at a point of the corridor after its warning glow), the falling wreckage its wrecks.
// offline: true keeps it out of the eight courses every version knows; V25 games race it online among themselves
// (server/maps.mjs).
import { frontField } from './front.js';
import { diveRun } from './pathtrack10.js';

const tagged = (t, tag) => t.tags.get(tag) || [];
const along = (t, tag, f) => { const a = tagged(t, tag); return a[Math.min(a.length - 1, Math.floor(f * a.length))]; };
function pads(t, list) { for (const i of list) t.pads.push({ i, x: t.lineX[i], y: t.lineY[i], r: 7 }); }
function cells(t, list, rng) {
  list.forEach((i0, k) => { const side = k % 2 ? -1 : 1;
    for (let j = 0; j < 4; j++) { const i = t.wrapIdx(i0 + j * 4); t.cells.push({ i, x: side * t.w[i] * 0.4 + rng.range(-1, 1), y: t.lineY[i] + rng.range(-0.3, 0.3) * Math.min(4, t.h[i]), ion: j === 3 && k % 3 === 1 }); } });
}
function checkpoints(t, n) { t.cpIdx = []; t.cpS = []; for (let k = 0; k < n; k++) { const i = Math.round(k * t.N / n) % t.N; t.cpIdx.push(i); t.cpS.push(i * t.D); } }
const LIFT = { R: 40, ramp: 25 }, LIFT_S = 2 * diveRun(LIFT.R, LIFT.ramp);
// the corridor sizes: tight decks and conduits, the rooms
export const CRUISER = Object.freeze({ DECK: [9, 7.5], CONDUIT: [7.5, 7.5], HANGAR: [46, 20], REACTOR: [26, 18], HALL: [24, 12], BATTERY: [20, 13], CARGO: [28, 15], ENGINE: [24, 16], SPINE: [12, 9], SHIELD: [22, 15], LIFT: [10, 12], CORE: 34 });
const [dw, dh] = CRUISER.DECK, [cw, ch] = CRUISER.CONDUIT, [lw, lh] = CRUISER.LIFT;

export const V25_TRACKS = [
  {
    id: 'cruiser', name: 'Battlecruiser', short: 'IMPERIAL MIGHT', theme: 'cruiser', checkpoints: 10, seed: 251, build: 'path10', offline: true,
    tagline: 'Race through a warship under attack: tight corridors, lift shafts, the reactor, a hangar blown open to the battle, the engines.',
    path: { x: 0, z: 0, y: 20, heading: 0, w: 46, h: 20, turns: 360, maxBank: 0, segs: [
      { s: 200, tag: 'hangar' }, // the main hangar (start): its floor at 0, its mouth open to space on the left
      { s: 60, y: dh, w: dw, h: dh, tag: 'gate' }, // its forward blast door, the passage beyond narrowing to the deck's corridor
      { turn: -90, r: 90, bank: 0, tag: 'deck' }, { s: 40, tag: 'deck' }, { turn: 90, r: 90, bank: 0, tag: 'deck' },
      { s: 60, y: dh + 12, tag: 'ramp' }, // up a ramp, 12 m
      { turn: 90, r: 90, bank: 0, tag: 'deck' }, { turn: -90, r: 90, bank: 0, tag: 'deck' }, { s: 40, w: lw, h: lh, y: 12 + lh, tag: 'lift1' },
      { s: LIFT_S, dive: LIFT.R, ramp: LIFT.ramp, y: -100 + lh, tag: 'lift1' }, // down 112 m to the reactor deck
      { s: 50, y: -100 + 18, h: CRUISER.REACTOR[1], tag: 'lift1' }, { s: 8, w: CRUISER.REACTOR[0], tag: 'reactor' },
      { turn: 90, r: 140, bank: 0, y: -94 + 18, tag: 'reactor' }, // a quarter of the way round the core, rising 6 m
      { s: 60, y: -94 + ch, w: cw, h: ch, tag: 'conduit' }, // into the coolant conduits, and down them
      { turn: -45, r: 100, bank: 0, y: -101 + ch, tag: 'conduit' }, { turn: 45, r: 100, bank: 0, y: -108 + ch, tag: 'conduit' }, { s: 40, tag: 'conduit' }, { turn: 45, r: 100, bank: 0, tag: 'conduit' }, { turn: -45, r: 100, bank: 0, tag: 'conduit' },
      { s: 30, w: lw, h: lh, y: -108 + lh, tag: 'lift2' },
      { s: LIFT_S, dive: LIFT.R, ramp: LIFT.ramp, y: lh, tag: 'lift2' }, // up 108 m to the hangar deck
      { s: 20, w: dw, h: dh, y: dh, tag: 'deck2' }, { turn: 90, r: 90, bank: 0, tag: 'deck2' },
      { s: 80, h: 20, y: 20, tag: 'deck2' }, { s: 8, w: 40, tag: 'hangar2' }, { s: 460, tag: 'hangar2' }, // the starboard hangar, blown open
      { s: 60, w: dw, h: dh, y: dh, tag: 'gate2' },
      { turn: -90, r: 90, bank: 0, tag: 'deck3' }, { s: 50, y: dh + 15, tag: 'ramp2' }, { turn: 90, r: 90, bank: 0, y: dh + 22, tag: 'deck3' }, { s: 50, y: dh + 30, tag: 'ramp2' },
      { s: 50, h: CRUISER.HALL[1], y: 30 + CRUISER.HALL[1], tag: 'deck3' }, { s: 8, w: CRUISER.HALL[0], tag: 'hall' }, { s: 440, tag: 'hall' }, // the troop deck's assembly hall
      { s: 30, w: dw, h: dh, y: 30 + dh, tag: 'deck6' }, { turn: -90, r: 100, bank: 0, tag: 'deck6' },
      { s: 50, h: CRUISER.BATTERY[1], y: 30 + CRUISER.BATTERY[1], tag: 'deck6' }, { s: 8, w: CRUISER.BATTERY[0], tag: 'battery' }, { s: 420, tag: 'battery' }, // the gun deck: the breeches of the batteries firing
      { s: 30, w: dw, h: dh, y: 30 + dh, tag: 'deck7' }, { turn: 90, r: 100, bank: 0, tag: 'deck7' },
      { s: 50, h: CRUISER.CARGO[1], y: 30 + CRUISER.CARGO[1], tag: 'deck7' }, { s: 8, w: CRUISER.CARGO[0], tag: 'cargo' }, { turn: -30, r: 300, bank: 0, y: 25 + CRUISER.CARGO[1], tag: 'cargo' }, { turn: 30, r: 300, bank: 0, y: 20 + CRUISER.CARGO[1], tag: 'cargo' }, // the cargo hold, down its ramps
      { s: 30, w: lw, h: lh, y: 20 + lh, tag: 'lift3' },
      { s: LIFT_S, dive: LIFT.R, ramp: LIFT.ramp, y: -100 + lh, tag: 'lift3' }, // down 120 m to the engine deck
      { s: 20, w: dw, h: dh, y: -100 + dh, tag: 'deck5' }, { turn: 90, r: 90, bank: 0, tag: 'deck5' },
      { s: 50, h: CRUISER.ENGINE[1], y: -100 + 16, tag: 'deck5' }, { s: 8, w: CRUISER.ENGINE[0], tag: 'engine' }, { s: 300, free: 'len', min: 200, tag: 'engine' }, // across the stern, past the engines
      { s: 30, w: CRUISER.SPINE[0], h: CRUISER.SPINE[1], y: -100 + 9, tag: 'spine' },
      { turn: 90, free: 'turn', r: 120, bank: 0, tag: 'spine' }, { s: 100, tag: 'spine' }, { turn: -20, r: 400, bank: 0, tag: 'spine' }, { turn: 20, r: 400, bank: 0, y: -110 + 9, tag: 'spine' }, // forward along the ship's spine
      { s: 50, h: CRUISER.SHIELD[1], y: -110 + CRUISER.SHIELD[1], tag: 'spine' }, { s: 8, w: CRUISER.SHIELD[0], tag: 'shield' }, { turn: -60, r: 150, bank: 0, tag: 'shield' }, { turn: 60, r: 150, bank: 0, tag: 'shield' }, // round the shield generator
      { s: 30, w: lw, h: lh, y: -110 + lh, tag: 'lift4' },
      { s: LIFT_S, dive: LIFT.R, ramp: LIFT.ramp, y: lh, tag: 'lift4' }, // up 110 m to the hangar deck
      { s: 50, w: dw, h: dh, y: dh, tag: 'aft' },
      { s: 80, h: 20, y: 20, tag: 'aft' }, { s: 8, w: 46, tag: 'hangar' }, { s: 200, free: 'len', min: 120, tag: 'hangar' }, // into the main hangar from astern: the home straight
    ] },
    populate(t, rng) {
      checkpoints(t, this.checkpoints);
      const I = (tag, f) => along(t, tag, f), W = i => t.w[i], H = i => t.h[i];
      // obstacles: the starboard hangar's wreckage (a fighter crashed on its deck, a gantry fallen across it, blocks of the
      // torn roof), the assembly hall's pillars, coolant mains across the engine room
      const sphere = (i, x, y, r, kind) => t.addObstacle({ type: 'sphere', kind, i: t.wrapIdx(i), x, y, r, spin: 0, seed: Math.floor(rng() * 1e6) });
      { const i = I('hangar2', 0.3); for (let k = 0; k < 3; k++) sphere(i + k * 3, -0.45 * W(i) + k * 3.2, -H(i) + 4.2, 4.2, 'fighter'); } // a crashed fighter: its hull broken in three
      t.addObstacle({ type: 'hbeam', kind: 'gantry', i: I('hangar2', 0.55), y: 0.35 * H(I('hangar2', 0.55)), r: 1.8 });
      [[0.72, 0.5, 3.6], [0.85, -0.3, 3]].forEach(([f, x, r]) => { const i = I('hangar2', f); sphere(i, x * W(i), -H(i) + r * 0.8, r, 'debris'); });
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const i = I('hall', 0.15 + k * 0.23); t.addObstacle({ type: 'vbeam', kind: 'pillar', i, x: s * 0.64 * W(i), r: 2 }); }
      for (const f of [0.35, 0.7]) { const i = I('engine', f); t.addObstacle({ type: 'hbeam', kind: 'main', i, y: 0.45 * H(i), r: 1.6 }); }
      pads(t, [I('hangar', 0.25), I('deck', 0.5), I('reactor', 0.5), I('hangar2', 0.12), I('hall', 0.05), I('engine', 0.15), I('spine', 0.45), I('aft', 0.5)]);
      cells(t, [I('deck', 0.3), I('reactor', 0.75), I('hangar2', 0.45), I('hall', 0.6), I('engine', 0.55), I('spine', 0.75)], rng);
      // the speed a pilot can hold through the tight sections (src/sim/ai.js)
      t.aiCap = new Float32Array(t.N).fill(Infinity);
      for (const [tag, v] of [['gate', 110], ['deck', 88], ['ramp', 95], ['lift1', 66], ['reactor', 115], ['conduit', 88], ['deck2', 92], ['lift2', 66], ['gate2', 110], ['deck3', 92], ['ramp2', 95], ['hall', 135], ['deck6', 100], ['battery', 140], ['deck7', 100], ['cargo', 125], ['deck4', 100], ['lift3', 66], ['deck5', 95], ['engine', 150], ['spine', 130], ['shield', 120], ['deck8', 100], ['lift4', 66], ['aft', 110]]) for (const i of tagged(t, tag)) t.aiCap[i] = v;
      // the battle's damage (front.js): conduits and couplings that overload and burst after their warning glow; burning
      // wreckage falling through the starboard hangar's torn roof
      const shell = (tag, f, x, y, r, period, k) => { const i = I(tag, f); return { i, x: x * W(i), y: y * H(i), r, period, phase: k * 1.37 + rng.range(0, period) }; };
      const shells = [shell('deck', 0.22, 0.8, 0.6, 4.5, 5.2, 0), shell('deck', 0.78, -0.8, -0.3, 4.5, 5.8, 1),
        shell('reactor', 0.3, -0.7, 0.2, 9, 4.6, 2), shell('reactor', 0.55, 0.65, -0.4, 9, 5.1, 3), shell('reactor', 0.8, -0.6, 0.5, 9, 4.3, 4),
        shell('engine', 0.25, 0.7, -0.3, 8, 4.8, 5), shell('engine', 0.5, -0.7, 0.4, 8, 5.4, 6), shell('engine', 0.8, 0.65, 0.2, 8, 4.4, 7),
        shell('spine', 0.3, -0.8, 0.5, 4.5, 5.6, 8), shell('spine', 0.65, 0.8, -0.5, 4.5, 6.1, 9)];
      const wrecks = [0.4, 0.66].map((f, k) => { const i = I('hangar2', f); return { i, x: (k ? -0.3 : 0.35) * W(i), r: 3, blast: 7, fall: 1.6, period: rng.range(6, 8), phase: rng.range(0, 6) }; }); // through a hole torn in the roof over each
      frontField(t, { shells, wrecks });
    },
  },
];
