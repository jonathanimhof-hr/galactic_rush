// GALACTIC RUSH V19 — the twelfth course, Ascension, the space elevator (a 3D path, pathtrack10.js).
//
// The lap leaves Anchor Station, the elevator's floating platform on the equatorial sea, spirals up round the tether
// (the inner spiral, 240 m from its axis, at up to 52 degrees) through the clouds, the stratosphere and the edge of
// space to Apex Station, flies under its habitat ring and through its docking tunnel onto the outer spiral (460 m out)
// and dives back down through the air to the sea and the platform. The air thins with the height the course stands
// for (src/sim/air.js): faster in the vacuum, less grip. populate() places the obstacles (each one drawn where it
// collides: src/render/courses/liftparts.js), the boost pads and the ion cells, and builds the air.
//
// offline: true — Ascension is raced in quick races, championships and time trials; the tournament server keeps
// picking its stages from the eight courses every live version of the game knows (server/maps.mjs).
import { airField } from './air.js';
const tagged = (t, tag) => t.tags.get(tag) || [];
const along = (t, tag, f) => { const a = tagged(t, tag); return a[Math.min(a.length - 1, Math.floor(f * a.length))]; };
function pads(t, list) { for (const i of list) t.pads.push({ i, x: t.lineX[i], y: t.lineY[i], r: 8 }); }
function cells(t, list, rng) {
  list.forEach((i0, k) => { const side = k % 2 ? -1 : 1;
    for (let j = 0; j < 4; j++) { const i = t.wrapIdx(i0 + j * 5); t.cells.push({ i, x: side * t.w[i] * 0.45 + rng.range(-2, 2), y: t.lineY[i] + rng.range(-0.3, 0.3) * Math.min(6, t.h[i]), ion: j === 3 && k % 3 === 1 }); } });
}
const column = (t, i, x, r, kind) => t.addObstacle({ type: 'vbeam', kind, i: t.wrapIdx(i), x, r });
const lintel = (t, i, y, r, kind) => t.addObstacle({ type: 'hbeam', kind, i: t.wrapIdx(i), y, r });
const ball = (t, i, x, y, r, kind) => t.addObstacle({ type: 'sphere', kind, i: t.wrapIdx(i), x, y, r });
function checkpoints(t, n) { t.cpIdx = []; t.cpS = []; for (let k = 0; k < n; k++) { const i = Math.round(k * t.N / n) % t.N; t.cpIdx.push(i); t.cpS.push(i * t.D); } }

export const V19_TRACKS = [
  {
    id: 'ascension', name: 'Ascension', short: 'SPACE ELEVATOR', theme: 'lift', checkpoints: 10, seed: 191, build: 'path10', offline: true,
    tagline: 'Race up the tether of a space elevator from an ocean anchor through the clouds to the edge of space and an orbital station, then dive back down.',
    path: { x: 0, z: 0, y: 22, heading: 0, w: 26, h: 14, turns: -1440, maxBank: 24, segs: [
      { s: 100, tag: 'start' },
      { turn: -90, r: 300, y: 26, tag: 'anchor' }, { s: 80, y: 30, tag: 'anchor' },
      { turn: -90, r: 240, y: 85, tag: 'lift' }, { turn: -90, r: 240, y: 280, tag: 'lift' }, { turn: -90, r: 240, y: 580, tag: 'clouds' }, { turn: -90, r: 240, y: 980, tag: 'clouds' },
      { turn: -90, r: 240, y: 1440, tag: 'thin' }, { turn: -90, r: 240, y: 1840, tag: 'edge' }, { turn: -90, r: 240, y: 2080, tag: 'edge' }, { turn: -90, r: 240, y: 2190, tag: 'edge' },
      { turn: -60, r: 240, y: 2200, tag: 'apex' },
      { turn: 6, r: 280, y: 2200, tag: 'gateway' }, { s: 120, y: 2198, tag: 'gateway' }, { turn: -104, r: 280, y: 2180, tag: 'gateway' },
      { turn: -90, r: 460, y: 2063, tag: 'dive' }, { turn: -90, r: 460, y: 1535, tag: 'dive' }, { turn: -90, r: 460, y: 769, tag: 'reentry' }, { turn: -45, r: 460, y: 432, tag: 'reentry' }, { turn: -45, r: 460, y: 179, tag: 'reentry' },
      { s: 300, free: 'len', y: 119, w: 26, h: 14, tag: 'sea' }, { turn: -90, r: 300, free: 'turn', y: 25, tag: 'final' }, { s: 200, free: 'len', y: 22, tag: 'final' },
    ] },
    populate(t, rng) {
      t.soft = [];
      checkpoints(t, this.checkpoints);
      const I = (tag, f) => along(t, tag, f), W = i => t.w[i], H = i => t.h[i];
      // The obstacles stand where the AI's racing lines leave room (measured: AI fields of every skill in both handling
      // modes on the course without them), mostly at 0.55 of the half-width; each is a real part of the elevator, the
      // station or the sky round them (src/render/courses/liftparts.js draws it exactly where it collides).
      // ---- Anchor Station: a crane's boom over the start, a radio mast at the foot of the tether
      { const i = 10; lintel(t, i, 0.5 * H(i), 1.6, 'crane'); }
      column(t, 199, -0.55 * W(199), 2.4, 'mast');
      // ---- the climb: service booms of the waystations reaching out across the course, high up in it
      { const i = I('clouds', 0.62); lintel(t, i, 0.55 * H(i), 2.0, 'boom'); }
      column(t, 678, 0.55 * W(678), 2.0, 'antenna');
      { const i = I('edge', 0.18); lintel(t, i, 0.55 * H(i), 2.0, 'boom'); }
      // ---- the edge of space: satellites
      ball(t, 1018, -0.55 * W(1018), 0, 4.0, 'satellite');
      ball(t, 1098, -0.55 * W(1098), 0, 4.0, 'satellite');
      // ---- Apex Station: a strut hanging from the ring, columns in the docking tunnel
      column(t, 1159, -0.55 * W(1159), 2.4, 'strut');
      column(t, 1222, 0.55 * W(1222), 2.2, 'column');
      column(t, 1254, -0.55 * W(1254), 2.2, 'column');
      // ---- the descent: weather balloons
      ball(t, 1800, 0.55 * W(1800), 0, 5.0, 'balloon');
      ball(t, 1857, -0.55 * W(1857), 0, 4.5, 'balloon');
      ball(t, 1950, 0.55 * W(1950), 0, 5.0, 'balloon');
      ball(t, 2125, -0.55 * W(2125), 0, 4.5, 'balloon');
      ball(t, 2200, 0.55 * W(2200), 0, 5.0, 'balloon');
      ball(t, 2272, 0.55 * W(2272), 0, 4.5, 'balloon');
      // ---- home: light masts on the platform
      column(t, 2320, 0.55 * W(2320), 2.0, 'light');
      column(t, 2400, -0.55 * W(2400), 2.0, 'light');
      pads(t, [I('start', 0.3), I('lift', 0.1), I('clouds', 0.5), I('thin', 0.5), I('apex', 0.5), I('dive', 0.3), I('reentry', 0.5), I('final', 0.4)]);
      cells(t, [I('lift', 0.5), I('clouds', 0.8), I('edge', 0.5), I('gateway', 0.5), I('dive', 0.6), I('reentry', 0.8)], rng);
      airField(t);
    },
  },
];
