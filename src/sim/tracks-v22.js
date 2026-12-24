// GALACTIC RUSH V22 — Halo of Vashti, the new route (a 3D path, pathtrack10.js). Reworked in V23.
//
// V23: the lap starts in the hangar of the carrier: the grid stands in its flight bay, the race launches out of the bow
// under the overhanging prow and the lap ends flying back in through the stern between its engines. Then the battle
// line, where enemy corvettes beside the course and flak fire across it; the orbital drydock where a tender lies in its
// cradle; the climb to the flagship and the run along its belly through its halo ring, where enemy boarding pods
// clamped to the ring fire at its hull; the plunge through a gap in the ring and the run beneath it under a ceiling of
// ice (passing under the second half of the lap); the climb back through the ring into the graveyard, where the course
// flies between the two halves of an enemy cruiser broken in two, its last guns still firing across the gap; then
// ring surfing back to the carrier. Where the two halves of the eight cross, one runs 138 m above the other, with the
// ring between them.
// populate() places the obstacles (each one drawn where it collides: src/render/courses/vashti.js), the boost pads, the
// energy cells and the battle's hazards (front.js, the system of Frontline: bolts, flak, crashing fighters).
//
// V23: every course is raced online among V23 games (server/maps.mjs): there this route takes the place of the classic
// one (id 'ring', tracks.js), which older versions still race. offline: true keeps it out of the eight courses every
// version knows.
import { frontField } from './front.js';
const tagged = (t, tag) => t.tags.get(tag) || [];
const along = (t, tag, f) => { const a = tagged(t, tag); return a[Math.min(a.length - 1, Math.floor(f * a.length))]; };
function pads(t, list) { for (const i of list) t.pads.push({ i, x: t.lineX[i], y: t.lineY[i], r: 8 }); }
function cells(t, list, rng) {
  list.forEach((i0, k) => { const side = k % 2 ? -1 : 1;
    for (let j = 0; j < 4; j++) { const i = t.wrapIdx(i0 + j * 5); t.cells.push({ i, x: side * t.w[i] * 0.45 + rng.range(-2, 2), y: t.lineY[i] + rng.range(-0.3, 0.3) * Math.min(6, t.h[i]), ion: j === 3 && k % 3 === 1 }); } });
}
function checkpoints(t, n) { t.cpIdx = []; t.cpS = []; for (let k = 0; k < n; k++) { const i = Math.round(k * t.N / n) % t.N; t.cpIdx.push(i); t.cpS.push(i * t.D); } }
const column = (t, i, x, r, kind) => t.addObstacle({ type: 'vbeam', kind, i: t.wrapIdx(i), x, r });
const lintel = (t, i, y, r, kind) => t.addObstacle({ type: 'hbeam', kind, i: t.wrapIdx(i), y, r });
// a drifting block of ice or a piece of wreckage: a sphere, some of them swaying across the corridor
function drifter(t, rng, i, fx, fy, r, kind, moving) {
  i = t.wrapIdx(i); const w = t.w[i], h = t.h[i], mx = w - r - 6, my = h - r - 6, x = fx * mx, y = fy * my;
  const o = { type: 'sphere', kind, i, x, y, r, spin: rng.range(-0.5, 0.5), seed: Math.floor(rng() * 1e6) };
  if (moving) o.move = { ax: Math.min(rng.range(4, 8), mx - Math.abs(x)), ay: Math.min(rng.range(2, 5), my - Math.abs(y)), w: rng.range(0.25, 0.45), ph: rng.range(0, 6.28) };
  t.addObstacle(o);
}

// where the carrier lies (src/render/courses/vashti.js draws it there): its hangar's axis is the course's centre line
// through the bay; the stern opening is CARRIER_STERN metres before the start line, the bow opening BAY metres after it
export const VASHTI = Object.freeze({ BAY: 440, CARRIER_STERN: 250 });

export const V22_TRACKS = [
  {
    id: 'vashti', name: 'Halo of Vashti', short: 'GAS GIANT RING', theme: 'vashti', checkpoints: 10, seed: 223, build: 'path10', offline: true,
    tagline: 'Launch from a carrier into a fleet battle in the ring of a gas giant: the drydock, the flagship\'s halo, a plunge through the ring, the broken cruiser.',
    path: { x: 0, z: 0, y: 100, heading: 0, w: 26, h: 16, turns: 0, maxBank: 16, segs: [
      { s: 440, tag: 'bay' },
      { s: 240, w: 34, h: 22, tag: 'launch' },
      { turn: 90, r: 360, y: 108, tag: 'line' },
      { s: 120, y: 105, w: 26, h: 17, tag: 'yard' }, { s: 460, y: 105, tag: 'yard' }, { s: 80, y: 110, w: 28, h: 19, tag: 'yard' },
      { turn: 90, r: 340, y: 190, w: 26, h: 18, tag: 'climb' },
      { s: 760, y: 200, tag: 'halo' },
      { turn: 45, r: 380, y: 160, w: 34, h: 22, tag: 'halo' },
      { s: 460, y: -78, tag: 'dive' }, { s: 300, free: 'len', y: -80, tag: 'cross' },
      { turn: -135, r: 340, y: -85, tag: 'under' }, { s: 160, y: -85, tag: 'under' }, { turn: -90, r: 320, y: -80, tag: 'under' },
      { s: 340, y: 50, tag: 'rise' },
      { turn: -45, free: 'turn', r: 380, y: 72, tag: 'wreck' }, { s: 300, y: 66, tag: 'wreck' },
      { s: 300, free: 'len', y: 58, tag: 'surf' },
      { turn: 45, r: 420, y: 100, w: 26, h: 16, tag: 'home' },
      { s: 330, y: 100, tag: 'stern' },
    ] },
    populate(t, rng) {
      checkpoints(t, this.checkpoints);
      const I = (tag, f) => along(t, tag, f), W = i => t.w[i], H = i => t.h[i];
      // the drydock: girders of its frames across the corridor (vashti.js draws them as part of the frames)
      { const i = I('yard', 0.3); lintel(t, i, 0.5 * H(i), 1.6, 'girder'); }
      { const i = I('yard', 0.55); column(t, i, -0.55 * W(i), 2.2, 'strut'); }
      { const i = I('yard', 0.8); lintel(t, i, -0.45 * H(i), 1.6, 'girder'); }
      // beneath the ring: blocks of ice fallen out of it, some drifting across
      [[0.1, -0.5, 0.2, 7], [0.2, 0.55, -0.4, 5], [0.31, 0.1, 0.6, 6], [0.42, -0.6, -0.3, 8], [0.52, 0.5, 0.4, 5], [0.62, -0.2, -0.6, 6], [0.72, 0.6, 0.1, 7], [0.82, -0.5, 0.5, 5], [0.92, 0.3, -0.5, 6]]
        .forEach(([f, x, y, r], k) => drifter(t, rng, I('under', f), x, y, r, 'ice', k % 2 === 0));
      [[0.2, 0.5, 0.3, 6], [0.45, -0.45, -0.4, 5], [0.7, 0.2, 0.5, 7], [0.88, -0.5, 0.1, 5]].forEach(([f, x, y, r]) => drifter(t, rng, I('cross', f), x, y, r, 'ice', true));
      // the graveyard: tumbling wreckage before and after the broken cruiser
      [[0.08, 0.5, 0.2, 5], [0.2, -0.55, -0.3, 6], [0.34, 0.3, 0.55, 4.5], [0.98, -0.4, 0.1, 5.5]].forEach(([f, x, y, r]) => drifter(t, rng, I('wreck', f), x, y, r, 'debris', true));
      // over the ring: blocks of ice thrown up from its surface
      [[0.25, -0.5, -0.5, 5], [0.6, 0.55, -0.45, 6]].forEach(([f, x, y, r]) => drifter(t, rng, I('surf', f), x, y, r, 'ice', false));
      pads(t, [I('bay', 0.55), I('line', 0.5), I('yard', 0.6), I('climb', 0.5), I('halo', 0.25), I('halo', 0.62), I('dive', 0.5), I('cross', 0.6), I('under', 0.25), I('under', 0.66), I('rise', 0.5), I('wreck', 0.56), I('surf', 0.4), I('home', 0.5)]);
      cells(t, [I('launch', 0.4), I('climb', 0.2), I('halo', 0.42), I('cross', 0.15), I('under', 0.45), I('wreck', 0.75), I('surf', 0.8)], rng);
      // ---- the battle (front.js): bolts fired across the corridor, flak bursting in it, fighters shot down crashing through it
      const bolts = [], shells = [], wrecks = [];
      // the battle line: two enemy corvettes hold station on the outside of the turn, 46 m beside the corridor, two guns each
      [['line', 0.2, 0.35], ['line', 0.26, -0.3], ['line', 0.62, -0.25], ['line', 0.68, 0.4]].forEach(([tag, f, yk]) => { const i = I(tag, f); bolts.push({ i, side: -1, y: yk * H(i), r: 1.8, speed: 140, out: 46, period: rng.range(5.5, 7.5), phase: rng.range(0, 8), gun: 'corvette' }); });
      // flak bursting in the corridor along the launch and the battle line
      [['launch', 0.55], ['launch', 0.85], ['line', 0.1], ['line', 0.42], ['line', 0.85]].forEach(([tag, f], k) => { const i = I(tag, f);
        shells.push({ i, x: (k % 3 - 1) * 0.45 * W(i) + rng.range(-3, 3), y: ((k * 7) % 5 - 2) * 0.2 * H(i), r: 8, period: rng.range(7, 10), phase: rng.range(0, 10), flak: true }); });
      // the flagship's halo: enemy boarding pods clamped to the inside of its ring fire at its hull, across the corridor
      // (from its right: vashti.js stands each pod on the ring where its muzzle is)
      { const hA = tagged(t, 'halo'), iR = hA[95]; [[-16, -0.35], [0, 0.1], [16, -0.15]].forEach(([d, yk]) => { const i = t.wrapIdx(iR + d); bolts.push({ i, side: 1, y: yk * H(i), r: 1.8, speed: 150, out: 30, period: rng.range(5, 7), phase: rng.range(0, 7), gun: 'pod' }); }); }
      // the broken cruiser (the second half of the graveyard, its straight): its last guns, on the torn faces of both halves, fire across the gap
      [[0.66, 1, -0.2], [0.75, -1, 0.3], [0.84, 1, 0.15]].forEach(([f, side, yk]) => { const i = I('wreck', f); bolts.push({ i, side, y: yk * H(i), r: 1.8, speed: 140, out: 40, period: rng.range(5.5, 7.5), phase: rng.range(0, 8), gun: 'wreck' }); });
      // fighters shot down in the dogfights round the course, tumbling through the corridor and bursting
      [['line', 0.55], ['yard', 0.1], ['surf', 0.62]].forEach(([tag, f], k) => { const i = I(tag, f);
        wrecks.push({ i, x: (k % 2 ? -1 : 1) * rng.range(3, 0.45 * W(i)), r: 4, blast: 10, fall: 2.2, period: rng.range(10, 14), phase: rng.range(0, 12), crash: true }); });
      frontField(t, { shells, wrecks, bolts });
    },
  },
];
