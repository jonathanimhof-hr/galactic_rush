// GALACTIC RUSH V18 — the eleventh course, Skyreach, the world of floating islands (a 3D path, pathtrack10.js).
//
// The lap leaves Skyreach Harbour on a meadow island, leaps off its edge across the open sky down to a rainforest island,
// dives off that island's edge beside its waterfalls and flies under a hanging island, weaves through a forest of stone
// pillars that rise from the clouds, spirals up round the tallest of them onto an alpine island of pines, snow and a lake,
// leaps down to a red sandstone mesa, plunges more than six hundred metres down past the mesa's cliffs to the cloud sea,
// skims it between floating rocks and climbs back up to the harbour. Over the gaps (the leaps) a ship falls; src/sim/sky.js.
// populate() places the course's obstacles (each one drawn where it collides: src/render/courses/skyreach.js), the boost
// pads and the ion cells, and builds the fall over the leaps (sky.js); nothing here touches the other courses.
//
// offline: true — Skyreach is raced in quick races, championships and time trials. The tournament server keeps picking
// its stages from the eight courses every live version of the game knows (server/maps.mjs).
import { skyField } from './sky.js';

const tagged = (t, tag) => t.tags.get(tag) || [];
const along = (t, tag, f) => { const a = tagged(t, tag); return a[Math.min(a.length - 1, Math.floor(f * a.length))]; };
// sample at fraction f of the k-th segment that carries a tag
const alongSeg = (t, tag, k, f) => { const ids = [...new Set(tagged(t, tag).map(i => t.segIdx[i]))], a = tagged(t, tag).filter(i => t.segIdx[i] === ids[k]); return a[Math.min(a.length - 1, Math.floor(f * a.length))]; };

function checkpoints(t, n) {
  t.cpIdx = []; t.cpS = [];
  for (let k = 0; k < n; k++) { const i = Math.round(k * t.N / n) % t.N; t.cpIdx.push(i); t.cpS.push(i * t.D); }
}
function pads(t, list) { for (const i of list) t.pads.push({ i, x: t.lineX[i], y: t.lineY[i], r: 8 }); }
function cells(t, list, rng) {
  list.forEach((i0, k) => { const side = k % 2 ? -1 : 1;
    for (let j = 0; j < 4; j++) { const i = t.wrapIdx(i0 + j * 5); t.cells.push({ i, x: side * t.w[i] * 0.45 + rng.range(-2, 2), y: t.lineY[i] + rng.range(-0.3, 0.3) * Math.min(6, t.h[i]), ion: j === 3 && k % 3 === 1 }); } });
}
const column = (t, i, x, r, kind) => t.addObstacle({ type: 'vbeam', kind, i: t.wrapIdx(i), x, r });
const lintel = (t, i, y, r, kind) => t.addObstacle({ type: 'hbeam', kind, i: t.wrapIdx(i), y, r });
const rock = (t, i, x, y, r, kind = 'boulder') => t.addObstacle({ type: 'sphere', kind, i: t.wrapIdx(i), x, y, r });

export const V18_TRACKS = [
  {
    id: 'skyreach', name: 'Skyreach', short: 'SKY ISLANDS', theme: 'sky', checkpoints: 10, seed: 181, build: 'path10', offline: true,
    tagline: 'Leap from island to island high above the clouds, dive under a hanging island, weave through pillars of stone and plunge six hundred metres to the cloud sea.',
    path: { x: 0, z: 0, y: 210, heading: 0, w: 26, h: 14, turns: -360, maxBank: 24, segs: [
      { s: 250, tag: 'start' },
      { turn: -30, r: 320, y: 211, tag: 'meadow' }, { s: 60, y: 212.5, tag: 'meadow' }, { turn: 40, r: 300, y: 217, tag: 'meadow' }, { s: 90, y: 220, tag: 'meadow' },
      { s: 70, y: 219.5, w: 28, h: 22, tag: 'leap1' }, { s: 70, y: 215.2, tag: 'leap1' }, { s: 70, y: 207, tag: 'leap1' }, { s: 70, y: 195, tag: 'leap1' },
      { s: 80, y: 182, w: 26, h: 14, tag: 'jungle' }, { turn: -50, r: 260, y: 160, tag: 'jungle' }, { s: 50, y: 156, tag: 'jungle' }, { turn: 40, r: 240, y: 150, tag: 'jungle' }, { s: 40, y: 148, tag: 'jungle' },
      { s: 80, y: 143, w: 26, h: 16, tag: 'plunge' }, { s: 80, y: 132, tag: 'plunge' }, { s: 80, y: 114, tag: 'plunge' }, { s: 80, y: 89, tag: 'plunge' }, { s: 80, y: 60, tag: 'plunge' },
      { turn: 40, r: 340, y: 2, h: 14, tag: 'under' }, { s: 120, y: -16, tag: 'under' },
      { turn: -40, r: 300, y: -28, w: 26, h: 16, tag: 'stone' }, { turn: 45, r: 280, y: -30, tag: 'stone' }, { turn: -35, r: 300, y: -22, tag: 'stone' }, { s: 60, y: -14, tag: 'stone' },
      { turn: -62, r: 330, y: 64, w: 24, h: 14, tag: 'spiral' }, { turn: -62, r: 330, y: 186, tag: 'spiral' }, { turn: -62, r: 330, y: 330, tag: 'spiral' },
      { s: 100, y: 364, w: 26, h: 14, tag: 'alpine' }, { turn: 40, r: 300, y: 410, tag: 'alpine' }, { s: 120, y: 427, tag: 'alpine' }, { turn: -40, r: 320, y: 438, tag: 'alpine' }, { s: 80, y: 440, tag: 'alpine' },
      { s: 75, y: 437.8, w: 28, h: 22, tag: 'leap2' }, { s: 75, y: 431.2, tag: 'leap2' }, { s: 75, y: 420.2, tag: 'leap2' }, { s: 75, y: 405, tag: 'leap2' },
      { s: 100, y: 386, w: 26, h: 14, tag: 'mesa' }, { turn: 30, r: 300, y: 368, tag: 'mesa' }, { s: 160, y: 357, tag: 'mesa' }, { turn: -30, r: 300, y: 352, tag: 'mesa' }, { s: 80, y: 351, tag: 'mesa' },
      { s: 110, y: 345, w: 26, h: 16, tag: 'drop' }, { s: 110, y: 330, tag: 'drop' }, { s: 110, y: 304, tag: 'drop' }, { s: 110, y: 268, tag: 'drop' }, { s: 150, y: 210, tag: 'drop' }, { s: 120, y: 160, tag: 'drop' }, { s: 200, y: 80, tag: 'drop' }, { s: 200, y: 0, tag: 'drop' }, { s: 150, y: -56, tag: 'drop' },
      { s: 300, y: -114, h: 14, tag: 'clouds' }, { s: 300, y: -138, tag: 'clouds' }, { turn: -45, r: 380, y: -146, tag: 'clouds' }, { s: 100, y: -146, tag: 'clouds' }, { turn: -35, r: 360, y: -140, tag: 'clouds' },
      { s: 300, free: 'len', y: -70, w: 26, h: 14, tag: 'rise' }, { turn: -90, r: 300, free: 'turn', y: 150, tag: 'rise' }, { s: 200, free: 'len', y: 210, h: 14, tag: 'final' },
    ] },
    sky: { leaps: ['leap1', 'leap2'] },
    populate(t, rng) {
      t.soft = [];
      checkpoints(t, this.checkpoints);
      const I = (tag, f) => along(t, tag, f), S = (tag, k, f) => alongSeg(t, tag, k, f), W = i => t.w[i], H = i => t.h[i];
      // The obstacles stand where the AI's racing lines leave room (measured: AI fields of every skill in both handling
      // modes on the course without them), at 0.55 of the half-width, so a pilot on the line flies past and one who strays
      // has to dodge. Each is a real thing of the place it stands in (skyreach.js draws it exactly where it collides).
      // ---- Skyreach Harbour: a crane's boom over the quay
      { const i = 8; lintel(t, i, 0.5 * H(i), 1.6, 'crane'); }
      // ---- the meadow: a standing stone
      column(t, 100, -0.55 * W(100), 2.6, 'menhir');
      // ---- the rainforest: two giant trunks, a fallen tree across the course
      column(t, 326, -0.55 * W(326), 2.6, 'trunk');
      { const i = S('jungle', 2, 0.5); lintel(t, i, -0.4 * H(i), 2.2, 'log'); }
      column(t, 390, 0.55 * W(390), 2.6, 'trunk');
      // ---- over the falls: a spire of rock at the bottom of the dive
      column(t, 500, -0.55 * W(500), 3.0, 'needle');
      // ---- under the Hanging Isle: strands of its roots hanging down through the course
      column(t, 518, -0.55 * W(518), 1.8, 'root');
      column(t, 560, 0.55 * W(560), 1.8, 'root');
      // ---- the stone forest: needles of rock, a natural bridge of stone over the course
      column(t, 630, -0.55 * W(630), 3.2, 'needle');
      { const i = S('stone', 1, 0.45); lintel(t, i, 0.5 * H(i), 2.6, 'rockbridge'); }
      column(t, 708, 0.55 * W(708), 3.0, 'needle');
      column(t, 756, -0.55 * W(756), 3.0, 'needle');
      // ---- the climb round the Spindle: a needle at its foot
      column(t, 800, -0.55 * W(800), 3.0, 'needle');
      // ---- the highland isle: a pine on the course, an erratic boulder resting on the meadow
      column(t, 1100, 0.55 * W(1100), 1.8, 'pine');
      { const i = 1190; rock(t, i, -0.55 * W(i), -H(i) + 3.5, 4.0, 'erratic'); }
      // ---- the great leap: rocks floating in the gap
      { const i = 1270; rock(t, i, 0.6 * W(i), 0, 4.0, 'shard'); }
      { const i = 1300; rock(t, i, -0.55 * W(i), -0.1 * H(i), 4.0, 'shard'); }
      // ---- the mesa: hoodoos, a sandstone arch over the course near its edge
      column(t, 1350, 0.55 * W(1350), 3.2, 'hoodoo');
      column(t, 1440, -0.55 * W(1440), 3.0, 'hoodoo');
      { const i = 1460; lintel(t, i, 0.5 * H(i), 2.5, 'arch'); }
      // ---- the long drop and the cloud sea: floating rocks
      { const i = 1560; rock(t, i, 0.55 * W(i), 0, 4.0, 'shard'); }
      { const i = 1700; rock(t, i, -0.55 * W(i), 0, 4.0, 'shard'); }
      { const i = 1880; rock(t, i, 0.55 * W(i), 0, 4.5, 'shard'); }
      { const i = 1960; rock(t, i, -0.55 * W(i), 0, 4.5, 'shard'); }
      { const i = 2040; rock(t, i, -0.55 * W(i), 0, 4.0, 'shard'); }
      // ---- the climb home: floating rocks; on the island again, a mooring mast and the harbour's light
      { const i = 2160; rock(t, i, 0.55 * W(i), 0, 4.0, 'shard'); }
      { const i = 2240; rock(t, i, -0.55 * W(i), 0, 4.0, 'shard'); }
      column(t, 2420, 0.55 * W(2420), 2.0, 'mooring');
      column(t, 2500, 0.55 * W(2500), 2.0, 'light');
      pads(t, [I('start', 0.3), I('meadow', 0.93), I('jungle', 0.5), S('stone', 0, 0.3), I('spiral', 0.08), I('alpine', 0.95), I('mesa', 0.6), I('clouds', 0.4), I('rise', 0.3)]);
      cells(t, [I('meadow', 0.4), I('jungle', 0.75), I('under', 0.5), I('alpine', 0.5), I('mesa', 0.3), I('clouds', 0.7)], rng);
      skyField(t, this.sky);
    },
  },
];
