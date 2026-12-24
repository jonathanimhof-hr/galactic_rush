// GALACTIC RUSH V18 — the eleventh course, Skyreach, the world of floating islands (a 3D path, pathtrack10.js).
// V20: its heights made more extreme and abrupt (the same plan): a dive of 300 m off the rainforest island's edge (up to
// 34°), the stone forest and the cloud sea far lower, a steeper climb to the highland isle at 600 m, and a drop of 837 m
// off the mesa's edge to the cloud sea (up to 47°). The two drops follow a profile steep straight after the edge and
// easing out over a long pull-out, so that a ship at full speed can follow them (at most 129 m/s² pushing down over the
// edges, 96 m/s² pulling out, measured on the centre line at 170 m/s). The obstacles stand at the same places of their
// sections as before.
//
// The lap leaves Skyreach Harbour on a meadow island, leaps off its edge across the open sky down to a rainforest island,
// dives off that island's edge beside its waterfalls and flies under a hanging island, weaves through a forest of stone
// pillars that rise from the clouds, spirals up round the tallest of them onto an alpine island of pines, snow and a lake,
// leaps down to a red sandstone mesa, plunges more than eight hundred metres down past the mesa's cliffs to the cloud sea (V20),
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
    tagline: 'Leap from island to island high above the clouds, dive off their edges, weave through pillars of stone and plunge eight hundred metres to the cloud sea.',
    path: { x: 0, z: 0, y: 210, heading: 0, w: 26, h: 14, turns: -360, maxBank: 24, segs: [
      { s: 250, tag: 'start' },
      { turn: -30, r: 320, y: 211, tag: 'meadow' }, { s: 60, y: 212.5, tag: 'meadow' }, { turn: 40, r: 300, y: 217, tag: 'meadow' }, { s: 90, y: 220, tag: 'meadow' },
      { s: 70, y: 219.5, w: 28, h: 22, tag: 'leap1' }, { s: 70, y: 215.2, tag: 'leap1' }, { s: 70, y: 207, tag: 'leap1' }, { s: 70, y: 195, tag: 'leap1' },
      { s: 80, y: 182, w: 26, h: 14, tag: 'jungle' }, { turn: -50, r: 260, y: 160, tag: 'jungle' }, { s: 50, y: 156, tag: 'jungle' }, { turn: 40, r: 240, y: 150, tag: 'jungle' }, { s: 40, y: 148, tag: 'jungle' },
      { s: 80, y: 142.9, w: 26, h: 18, tag: 'plunge' }, { s: 80, y: 122.9, tag: 'plunge' }, { s: 80, y: 87.6, tag: 'plunge' }, { s: 80, y: 40.9, tag: 'plunge' }, { s: 80, y: -10.9, tag: 'plunge' },
      { turn: 40, r: 340, y: -134, h: 14, tag: 'under' }, { s: 120, y: -152, tag: 'under' },
      { turn: -40, r: 300, y: -162, w: 26, h: 16, tag: 'stone' }, { turn: 45, r: 280, y: -166, tag: 'stone' }, { turn: -35, r: 300, y: -160, tag: 'stone' }, { s: 60, y: -150, tag: 'stone' },
      { turn: -62, r: 330, y: 40, w: 24, h: 14, tag: 'spiral' }, { turn: -62, r: 330, y: 282, tag: 'spiral' }, { turn: -62, r: 330, y: 515, tag: 'spiral' },
      { s: 100, y: 548, w: 26, h: 14, tag: 'alpine' }, { turn: 40, r: 300, y: 580, tag: 'alpine' }, { s: 120, y: 593, tag: 'alpine' }, { turn: -40, r: 320, y: 600, tag: 'alpine' }, { s: 80, y: 602, tag: 'alpine' },
      { s: 75, y: 599.8, w: 28, h: 22, tag: 'leap2' }, { s: 75, y: 593.2, tag: 'leap2' }, { s: 75, y: 582.2, tag: 'leap2' }, { s: 75, y: 567, tag: 'leap2' },
      { s: 100, y: 548, w: 26, h: 14, tag: 'mesa' }, { turn: 30, r: 300, y: 530, tag: 'mesa' }, { s: 160, y: 519, tag: 'mesa' }, { turn: -30, r: 300, y: 514, tag: 'mesa' }, { s: 80, y: 513, tag: 'mesa' },
      { s: 110, y: 494.4, w: 26, h: 18, tag: 'drop' }, { s: 110, y: 438.4, tag: 'drop' }, { s: 110, y: 352.3, tag: 'drop' }, { s: 110, y: 246.1, tag: 'drop' }, { s: 150, y: 88.1, tag: 'drop' }, { s: 120, y: -34.5, tag: 'drop' }, { s: 200, y: -202.9, h: 16, tag: 'drop' }, { s: 200, y: -301.9, tag: 'drop' }, { s: 150, y: -324, tag: 'drop' },
      { s: 300, y: -334, h: 14, tag: 'clouds' }, { s: 300, y: -342, tag: 'clouds' }, { turn: -45, r: 380, y: -344, tag: 'clouds' }, { s: 100, y: -344, tag: 'clouds' }, { turn: -35, r: 360, y: -338, tag: 'clouds' },
      { s: 300, free: 'len', y: -236, w: 26, h: 14, tag: 'rise' }, { turn: -90, r: 300, free: 'turn', y: 124, tag: 'rise' }, { s: 200, free: 'len', y: 210, h: 14, tag: 'final' },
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
      { const i = I('start', 0.127); lintel(t, i, 0.5 * H(i), 1.6, 'crane'); }
      // ---- the meadow: a standing stone
      column(t, I('meadow', 0.28), -0.55 * W(I('meadow', 0.28)), 2.6, 'menhir');
      // ---- the rainforest: two giant trunks, a fallen tree across the course
      column(t, I('jungle', 0.43), -0.55 * W(I('jungle', 0.43)), 2.6, 'trunk');
      { const i = S('jungle', 2, 0.5); lintel(t, i, -0.4 * H(i), 2.2, 'log'); }
      column(t, I('jungle', 0.88), 0.55 * W(I('jungle', 0.88)), 2.6, 'trunk');
      // ---- over the falls: a spire of rock at the bottom of the dive
      column(t, I('plunge', 0.903), -0.55 * W(I('plunge', 0.903)), 3.0, 'needle');
      // ---- under the Hanging Isle: strands of its roots hanging down through the course
      column(t, I('under', 0.088), -0.55 * W(I('under', 0.088)), 1.8, 'root');
      column(t, I('under', 0.549), 0.55 * W(I('under', 0.549)), 1.8, 'root');
      // ---- the stone forest: needles of rock, a natural bridge of stone over the course
      column(t, I('stone', 0.172), -0.55 * W(I('stone', 0.172)), 3.2, 'needle');
      { const i = S('stone', 1, 0.45); lintel(t, i, 0.5 * H(i), 2.6, 'rockbridge'); }
      column(t, I('stone', 0.633), 0.55 * W(I('stone', 0.633)), 3.0, 'needle');
      column(t, I('stone', 0.917), -0.55 * W(I('stone', 0.917)), 3.0, 'needle');
      // ---- the climb round the Spindle: a needle at its foot
      column(t, I('spiral', 0.106), -0.55 * W(I('spiral', 0.106)), 3.0, 'needle');
      // ---- the highland isle: a pine on the course, an erratic boulder resting on the meadow
      column(t, I('alpine', 0.258), 0.55 * W(I('alpine', 0.258)), 1.8, 'pine');
      { const i = I('alpine', 0.742); rock(t, i, -0.55 * W(i), -H(i) + 3.5, 4.0, 'erratic'); }
      // ---- the great leap: rocks floating in the gap
      { const i = I('leap2', 0.421); rock(t, i, 0.6 * W(i), 0, 4.0, 'shard'); }
      { const i = I('leap2', 0.816); rock(t, i, -0.55 * W(i), -0.1 * H(i), 4.0, 'shard'); }
      // ---- the mesa: hoodoos, a sandstone arch over the course near its edge
      column(t, I('mesa', 0.22), 0.55 * W(I('mesa', 0.22)), 3.2, 'hoodoo');
      column(t, I('mesa', 0.768), -0.55 * W(I('mesa', 0.768)), 3.0, 'hoodoo');
      { const i = I('mesa', 0.89); lintel(t, i, 0.5 * H(i), 2.5, 'arch'); }
      // ---- the long drop and the cloud sea: floating rocks
      { const i = I('drop', 0.246); rock(t, i, 0.55 * W(i), 0, 4.0, 'shard'); }
      { const i = I('drop', 0.667); rock(t, i, -0.55 * W(i), 0, 4.0, 'shard'); }
      { const i = I('clouds', 0.225); rock(t, i, 0.55 * W(i), 0, 4.5, 'shard'); }
      { const i = I('clouds', 0.485); rock(t, i, -0.55 * W(i), 0, 4.5, 'shard'); }
      { const i = I('clouds', 0.746); rock(t, i, -0.55 * W(i), 0, 4.0, 'shard'); }
      // ---- the climb home: floating rocks; on the island again, a mooring mast and the harbour's light
      { const i = I('rise', 0.179); rock(t, i, 0.55 * W(i), 0, 4.0, 'shard'); }
      { const i = I('rise', 0.519); rock(t, i, -0.55 * W(i), 0, 4.0, 'shard'); }
      column(t, I('final', 0.372), 0.55 * W(I('final', 0.372)), 2.0, 'mooring');
      column(t, I('final', 0.817), 0.55 * W(I('final', 0.817)), 2.0, 'light');
      pads(t, [I('start', 0.3), I('meadow', 0.93), I('jungle', 0.5), S('stone', 0, 0.3), I('spiral', 0.08), I('alpine', 0.95), I('mesa', 0.6), I('clouds', 0.4), I('rise', 0.3)]);
      cells(t, [I('meadow', 0.4), I('jungle', 0.75), I('under', 0.5), I('alpine', 0.5), I('mesa', 0.3), I('clouds', 0.7)], rng);
      skyField(t, this.sky);
    },
  },
];
