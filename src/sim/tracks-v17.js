// GALACTIC RUSH V17 — the tenth course: Cryost, the ice world. Glaciers, frozen seas, blizzards and giant crevasses:
// the course leaves Frostgate Station on the ice shelf, skims the frozen sea between icebergs locked in the ice, enters
// the glacier at its calving front and climbs through a tunnel of blue ice under it, comes out into the floor of a
// giant crevasse, climbs the icefall between seracs onto the high plateau, crosses it in a blizzard (strong gusting
// crosswinds, the visibility down to a few hundred metres), drops past a frozen waterfall and runs down the glacier and
// the ice shelf back to the station.
// A 3D path built by pathtrack10.js (as Verdant Canopy, Orbital Nexus and Eden Prime); tracks.js appends it to
// TRACK_DEFS after the nine courses. populate() places checkpoints, boost rings, energy cells, the obstacles and the
// ice panes, and builds the course's wind and visibility (src/sim/cryo.js); nothing here touches the other courses.
//
// offline: true — Cryost is raced in quick races, championships and time trials. The tournament server keeps picking
// its stages from the eight courses every live version of the game knows (server/maps.mjs).
import { cryoField } from './cryo.js';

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
// an icicle hanging from the corridor's roof: a chain of spheres along the corridor's up axis, thick at the top and
// tapering to its tip (tip: fraction of the half-height from the centre line, negative below it)
function icicle(t, i, x, tip, r0) {
  i = t.wrapIdx(i); const h = t.h[i], top = h + r0 * 0.5, n = Math.max(3, Math.ceil((top - tip * h) / (r0 * 0.9)));
  for (let k = 0; k < n; k++) { const u = k / (n - 1), y = top + (tip * h - top) * u, r = r0 * (1 - 0.62 * u); t.addObstacle({ type: 'sphere', kind: 'icicle', i, x, y, r }); }
}
// an ice pane across the corridor: fractions of the half-width and half-height it covers
const pane = (t, i, x0, x1, y0, y1, kind) => t.panes.push({ i: t.wrapIdx(i), x0, x1, y0, y1, kind });

export const V17_TRACKS = [
  {
    id: 'cryost', name: 'Cryost', short: 'ICE WORLD', theme: 'ice', checkpoints: 10, seed: 173, build: 'path10', offline: true,
    tagline: 'Skim the frozen sea, climb through a tunnel of blue ice under the glacier and a giant crevasse, cross the plateau in a blizzard and smash through ice that breaks.',
    path: { x: 0, z: 0, y: 22, heading: 0, w: 26, h: 16, turns: -360, maxBank: 22, segs: [
      { s: 300, tag: 'start' },
      { turn: 25, r: 260, y: 22, tag: 'station' }, { s: 100, y: 19, tag: 'station' }, { turn: -25, r: 260, y: 16, tag: 'station' },
      { s: 200, y: 14, h: 12, tag: 'frozen' }, { turn: -20, r: 600, y: 14, tag: 'frozen' }, { s: 150, y: 14, tag: 'frozen' }, { turn: 20, r: 500, y: 14, tag: 'frozen' }, { s: 100, y: 15, tag: 'frozen' },
      { turn: -70, r: 260, y: 18, w: 24, h: 14, tag: 'snout' }, { s: 80, y: 21, tag: 'snout' },
      { s: 200, y: 27, w: 20, h: 13, tunnel: true, tag: 'tunnel' }, { turn: -30, r: 300, y: 35, tunnel: true, tag: 'tunnel' }, { s: 140, y: 44, tunnel: true, tag: 'tunnel' },
      { turn: 35, r: 280, y: 52, tunnel: true, tag: 'tunnel' }, { s: 60, y: 56, tunnel: true, tag: 'tunnel' },
      { s: 160, y: 62, w: 22, h: 15, tag: 'crevasse' }, { turn: -40, r: 360, y: 74, tag: 'crevasse' }, { s: 120, y: 88, tag: 'crevasse' },
      { turn: -45, r: 220, y: 125, w: 24, tag: 'icefall' }, { s: 160, y: 170, tag: 'icefall' }, { turn: 20, r: 260, y: 192, tag: 'icefall' },
      { s: 150, y: 205, w: 28, h: 16, tag: 'storm' }, { turn: -50, r: 400, y: 215, tag: 'storm' }, { s: 250, y: 220, tag: 'storm' }, { turn: -30, r: 420, y: 218, tag: 'storm' }, { s: 150, y: 214, tag: 'storm' },
      { turn: -25, r: 300, y: 200, w: 24, h: 15, tag: 'falls' }, { s: 280, y: 130, tag: 'falls' },
      { turn: 25, r: 300, y: 105, tag: 'descent' }, { s: 150, y: 85, tag: 'descent' }, { turn: -30, r: 300, y: 64, tag: 'descent' },
      { s: 160, y: 52, tag: 'descent' }, { turn: 20, r: 380, y: 44, tag: 'descent' }, { turn: -20, r: 380, y: 38, tag: 'descent' }, { s: 100, free: 'len', y: 32, tag: 'descent' },
      { turn: -110, r: 280, free: 'turn', y: 26, w: 26, h: 16, tag: 'final' }, { s: 200, free: 'len', y: 22, tag: 'final' },
    ] },
    // the wind (dir: where it blows to, in plan: 0 = +z, 90 = +x; speed m/s at its gusts' peak) and the blowing snow
    cryo: {
      wind: [{ tag: 'frozen', speed: 7, dir: 70 }, { tag: 'icefall', from: 0.3, speed: 11, dir: 200 }, { tag: 'storm', speed: 19, dir: 250 }, { tag: 'falls', to: 0.5, speed: 12, dir: 250 }],
      storm: [{ tag: 'icefall', from: 0.7, k: 0.35 }, { tag: 'storm', k: 1 }, { tag: 'falls', to: 0.35, k: 0.45 }],
    },
    populate(t, rng) {
      t.soft = []; t.panes = [];
      checkpoints(t, this.checkpoints);
      const I = (tag, f) => along(t, tag, f), S = (tag, k, f) => alongSeg(t, tag, k, f), W = i => t.w[i], H = i => t.h[i];
      // The upright obstacles and the icicles stand where the AI's racing lines leave room (measured: AI fields of every
      // skill in both handling modes), at 0.55 (icicles 0.45) of the half-width, so a pilot on the line flies past and
      // one who strays has to dodge.
      // ---- the station: a fuel line bridge over the start straight, an antenna mast in the first bend
      { const i = I('start', 0.55); lintel(t, i, 0.5 * H(i), 1.6, 'gantry'); }
      column(t, 104, 0.55 * W(104), 2.2, 'mast');
      // ---- the frozen sea: ice spires of icebergs frozen into the sea ice, and a pressure ridge heaved up across it
      column(t, 239, -0.55 * W(239), 3.0, 'berg');
      { const i = S('frozen', 2, 0.6); pane(t, i, -1, 1, -1, -0.35, 'ridge'); }
      column(t, 333, 0.55 * W(333), 3.0, 'berg');
      // ---- the glacier tunnel: icicles from the roof, a membrane of ice across the whole bore, a curtain of ice over
      // its upper part, an ice column
      icicle(t, 486, 0.45 * W(486), 0.05, 2.2);
      pane(t, 515, -1, 1, -1, 1, 'membrane');
      icicle(t, 549, -0.45 * W(549), 0.05, 2.2);
      pane(t, 580, -1, 1, 0.1, 1, 'curtain');
      column(t, 612, 0.55 * W(612), 2.6, 'icecolumn');
      icicle(t, 634, 0.45 * W(634), 0.05, 2.2);
      // ---- the crevasse: two snow bridges across its walls, and a thin bridge of ice over the course
      { const i = S('crevasse', 0, 0.5); lintel(t, i, 0.4 * H(i), 2.4, 'snowbridge'); }
      { const i = S('crevasse', 1, 0.6); pane(t, i, -1, 1, 0.25, 1, 'icebridge'); }
      { const i = S('crevasse', 2, 0.6); lintel(t, i, -0.35 * H(i), 2.4, 'snowbridge'); }
      // ---- the icefall: seracs, towers of glacier ice, on alternate sides
      column(t, 818, -0.55 * W(818), 3.2, 'serac'); column(t, 890, 0.55 * W(890), 3.2, 'serac');
      // ---- the plateau in the blizzard: ice pillars carved by the wind, each with a warning beacon
      column(t, 952, -0.55 * W(952), 3.0, 'pillar'); column(t, 1123, -0.55 * W(1123), 3.0, 'pillar');
      // ---- the frozen falls: an ice column of the frozen waterfall, and a curtain of frozen spray across the course
      column(t, 1173, 0.55 * W(1173), 2.8, 'icefall');
      { const i = S('falls', 1, 0.45); pane(t, i, -1, 1, -1, 1, 'spray'); }
      // ---- the descent: seracs on the glacier tongue, an ice arch over the course
      column(t, 1308, 0.55 * W(1308), 3.0, 'serac');
      { const i = S('descent', 3, 0.5); lintel(t, i, 0.45 * H(i), 2.4, 'icearch'); }
      column(t, 1457, 0.55 * W(1457), 3.0, 'serac');
      // ---- the final straight: the station's radar mast
      column(t, 1828, 0.55 * W(1828), 2.2, 'radar');
      pads(t, [I('start', 0.25), S('frozen', 0, 0.4), S('frozen', 2, 0.2), I('snout', 0.8), S('crevasse', 0, 0.2), S('icefall', 1, 0.15), S('storm', 2, 0.5), S('falls', 1, 0.8), S('descent', 1, 0.2), S('final', 1, 0.75)]);
      cells(t, [S('frozen', 1, 0.2), I('tunnel', 0.2), S('crevasse', 2, 0.2), S('storm', 0, 0.4), S('storm', 4, 0.3), S('descent', 2, 0.4)], rng);
      cryoField(t, this.cryo);
    },
  },
];
