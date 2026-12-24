// GALACTIC RUSH V20 — the thirteenth course, Frontline, a planetary invasion (a 3D path, pathtrack10.js).
//
// The lap starts on the runway of Bastion, a forward base under attack, runs through the breach blown in the great
// defensive wall, across no man's land (craters, burning wrecks, artillery strikes, combat drones), past the landing zone
// where the invaders' dropships set down their troops, through the torn hull of a capital ship that crashed in the
// battle, climbs Gun Ridge past the defenders' giant artillery, threads the citadel's defence grid and dives back down
// across the river valley to the base. Overhead the fleets fight it out.
// Its system (src/sim/front.js) is the invasion zone's obstacles that keep changing with the race clock: artillery
// strikes (a target marker, then the blast), dropships landing in the course and lifting off again, wreckage falling
// from the battle; with them the defence grid's laser gates and the drones crossing no man's land (the game's own laser
// gates and traffic lanes). populate() places the course's obstacles (each one drawn where it collides:
// src/render/courses/frontline.js), the boost pads, the ion cells and the invasion zone; nothing here touches the other
// courses.
//
// offline: true — Frontline is raced in quick races, championships and time trials. The tournament server keeps
// picking its stages from the eight courses every live version of the game knows (server/maps.mjs).
import { frontField } from './front.js';

const tagged = (t, tag) => t.tags.get(tag) || [];
const along = (t, tag, f) => { const a = tagged(t, tag); return a[Math.min(a.length - 1, Math.floor(f * a.length))]; };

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
const sphere = (t, i, x, y, r, kind) => t.addObstacle({ type: 'sphere', kind, i: t.wrapIdx(i), x, y, r });

export const V20_TRACKS = [
  {
    id: 'frontline', name: 'Frontline', short: 'PLANETARY INVASION', theme: 'front', checkpoints: 10, seed: 201, build: 'path10', offline: true,
    tagline: 'Race through a planetary invasion: artillery strikes, landing dropships and falling wreckage under a sky full of battling capital ships.',
    path: { x: 0, z: 0, y: 20, heading: 0, w: 26, h: 14, turns: -360, maxBank: 14, segs: [
      { s: 260, tag: 'start' },
      { turn: -30, r: 340, y: 20, tag: 'base' }, { s: 160, y: 21, tag: 'base' }, { turn: 30, r: 320, y: 22, tag: 'base' },
      { s: 200, y: 22, tag: 'breach' },
      { s: 200, y: 19, tag: 'nomans' }, { turn: 25, r: 420, y: 18, tag: 'nomans' }, { s: 160, y: 19, tag: 'nomans' }, { turn: -25, r: 420, y: 20, tag: 'nomans' }, { s: 100, y: 19, tag: 'nomans' },
      { turn: -90, r: 380, y: 20, tag: 'nomans' }, { s: 560, y: 19, tag: 'nomans' },
      { turn: 30, r: 320, y: 20, tag: 'lz' }, { s: 260, y: 20, tag: 'lz' }, { turn: -30, r: 320, y: 20, tag: 'lz' }, { s: 120, y: 20, tag: 'lz' },
      { turn: -90, r: 320, y: 22, tag: 'lz' },
      { s: 220, y: 24, tag: 'wreck' }, { s: 220, free: 'len', y: 26, tag: 'wreck' }, { s: 220, y: 28, tag: 'wreck' },
      { turn: -45, r: 320, y: 60, tag: 'ridge' }, { s: 320, y: 130, tag: 'ridge' }, { turn: 45, r: 320, y: 164, tag: 'ridge' }, { s: 200, y: 170, tag: 'ridge' },
      { s: 320, y: 172, tag: 'citadel' }, { turn: -90, r: 280, y: 175, tag: 'citadel' }, { s: 160, y: 175, tag: 'citadel' },
      { s: 180, y: 140, tag: 'descent' }, { turn: 30, r: 340, y: 74, tag: 'descent' }, { s: 180, y: 32, tag: 'descent' }, { turn: -30, r: 340, y: 22, tag: 'descent' },
      { s: 200, free: 'len', y: 20, tag: 'river' },
      { turn: -90, r: 320, free: 'turn', y: 20, tag: 'final' }, { s: 200, y: 20, tag: 'final' },
    ] },
    populate(t, rng) {
      checkpoints(t, this.checkpoints);
      const I = (tag, f) => along(t, tag, f), W = i => t.w[i], H = i => t.h[i];
      // ---- the static obstacles, each a real thing of the place it stands in (frontline.js draws it where it collides).
      // They stand where the AI's racing lines leave room (measured: AI fields of every skill in both handling modes on
      // the course without them), most at 0.55 of the half-width, so a pilot on the line flies past and one who strays
      // has to dodge. (The crashed ship's ribs, the giant gun's barrel and the wall's rubble stay outside the corridor.)
      // Bastion: a refuelling gantry over the runway, an anti-aircraft gun's mast beside the taxiway
      { const i = I('start', 0.55); lintel(t, i, 0.5 * H(i), 1.6, 'gantry'); }
      { const i = I('base', 0.29); column(t, i, -0.55 * W(i), 2.4, 'aamast'); }
      // no man's land: a ruined signal pylon, two combat drones shot down (spherical, as the ones crossing it)
      { const i = I('nomans', 0.16); column(t, i, 0.55 * W(i), 2.2, 'pylon'); }
      { const i = I('nomans', 0.34); sphere(t, i, -0.55 * W(i), -H(i) + 3.5, 4.5, 'dronewreck'); }
      { const i = I('nomans', 0.92); sphere(t, i, 0.55 * W(i), -H(i) + 3.5, 4.5, 'dronewreck'); }
      // the landing zone: beacon masts at its pads
      { const i = I('lz', 0.09); column(t, i, 0.55 * W(i), 1.8, 'beacon'); }
      { const i = I('lz', 0.43); column(t, i, -0.55 * W(i), 1.8, 'beacon'); }
      // the crashed capital ship: broken struts of its frame standing in the course
      { const i = I('wreck', 0.27); column(t, i, 0.55 * W(i), 2.6, 'strut'); }
      { const i = I('wreck', 0.73); column(t, i, -0.55 * W(i), 2.6, 'strut'); }
      // Gun Ridge: a battery's ammunition crane, a bunker's periscope mast
      { const i = I('ridge', 0.17); column(t, i, -0.55 * W(i), 2.4, 'periscope'); }
      { const i = I('ridge', 0.7); column(t, i, 0.55 * W(i), 2.4, 'crane'); }
      // the citadel: pylons of its defence grid
      { const i = I('citadel', 0.15); column(t, i, -0.55 * W(i), 2.2, 'gridpylon'); }
      { const i = I('citadel', 0.75); column(t, i, -0.55 * W(i), 2.2, 'gridpylon'); }
      // the river valley: a span of the ruined bridge; back at Bastion a flak tower's mast
      { const i = I('descent', 0.67); lintel(t, i, 0.45 * H(i), 2.2, 'bridge'); }
      { const i = I('final', 0.48); column(t, i, -0.55 * W(i), 2.2, 'flak'); }
      // ---- the citadel's defence grid: laser fences across halves of the corridor, switching on and off
      [['citadel', 0.3, 'L', 0], ['citadel', 0.42, 'R', 0.9], ['citadel', 0.62, 'T', 0.5], ['citadel', 0.78, 'B', 1.3]].forEach(([tag, f, side, ph]) => t.lasers.push({ i: I(tag, f), side, period: 3.2, on: 1.5, phase: ph }));
      // ---- combat drones crossing no man's land (the game's traffic lanes): spherical drones in loose rows
      [[0.3, 1, 28, 0.25], [0.62, -1, 32, -0.3], [0.8, 1, 26, 0.1]].forEach(([f, dir, speed, yk], k) => { const i = I('nomans', f), span = t.w[i] + 70;
        t.traffic.push({ i, y: yk * t.h[i], dir, speed, spacing: span, phase: rng.range(0, span), n: 2, r: 3, seed: 2000 + k, kind: 'drone' }); });
      pads(t, [I('start', 0.3), I('breach', 0.2), I('nomans', 0.38), I('nomans', 0.72), I('lz', 0.5), I('wreck', 0.4), I('ridge', 0.3), I('citadel', 0.52), I('descent', 0.3), I('final', 0.5)]);
      cells(t, [I('base', 0.6), I('nomans', 0.2), I('nomans', 0.55), I('lz', 0.65), I('wreck', 0.62), I('ridge', 0.45), I('descent', 0.6)], rng);
      // ---- the invasion zone (front.js): where and how often each strike, dropship and piece of wreckage comes
      const shells = [], wrecks = [], drops = [];
      [0.07, 0.18, 0.28, 0.36, 0.44, 0.52, 0.6, 0.68, 0.76, 0.85, 0.95].forEach((f, k) => { const i = I('nomans', f);
        shells.push({ i, x: (k % 3 - 1) * 0.5 * W(i) + rng.range(-3, 3), y: -H(i) + 2.5, r: 9, period: rng.range(6.5, 10.5), phase: rng.range(0, 10) }); });
      [['breach', 0.25], ['lz', 0.35], ['lz', 0.9], ['descent', 0.75]].forEach(([tag, f], k) => { const i = I(tag, f); shells.push({ i, x: (k % 2 ? 1 : -1) * 0.4 * W(i), y: -H(i) + 2.5, r: 9, period: rng.range(7, 11), phase: rng.range(0, 10) }); });
      [['wreck', 0.16], ['wreck', 0.36], ['wreck', 0.64], ['wreck', 0.9], ['ridge', 0.18], ['ridge', 0.5]].forEach(([tag, f], k) => { const i = I(tag, f);
        wrecks.push({ i, x: (k % 2 ? 1 : -1) * rng.range(4, 0.55 * W(i)), r: 3.5, blast: 7, fall: 1.4, period: rng.range(8, 12.5), phase: rng.range(0, 12) }); });
      const hull = [{ z: -9, r: 5.5 }, { z: 0, r: 7 }, { z: 9, r: 5.5 }];
      [[0.08, 1], [0.42, -1], [0.66, 1]].forEach(([f, side]) => { const i = I('lz', f); drops.push({ i, x: side * 0.55 * W(i), parts: hull, down: 4.5, stay: 5, up: 3.5, period: rng.range(19, 24), phase: rng.range(0, 20) }); });
      // V22: more action. Strafing runs: fighters rake the course, a row of six impacts 12 m apart walking along it (each
      // impact a shell with its marker); fighters shot down crash into the corridor (wreckage that falls longer and bursts
      // wider); laser bolts fired straight across the corridor from gun emplacements beside it, at the heights a pilot
      // can still dodge (src/sim/front.js)
      [['nomans', 0.2, -1], ['nomans', 0.66, 1], ['lz', 0.2, 1], ['river', 0.35, -1]].forEach(([tag, f, dir], line) => { const i0 = I(tag, f), period = rng.range(12, 16), ph = rng.range(0, 12);
        for (let k = 0; k < 6; k++) { const i = t.wrapIdx(i0 + k * 3), x = dir * (-0.42 + 0.168 * k) * W(i); shells.push({ i, x, y: -H(i) + 2.5, r: 5, period, phase: ph - k * 0.12, strafe: line }); } });
      [['nomans', 0.27], ['lz', 0.62], ['river', 0.7], ['final', 0.25]].forEach(([tag, f], k) => { const i = I(tag, f);
        wrecks.push({ i, x: (k % 2 ? -1 : 1) * rng.range(3, 0.45 * W(i)), r: 4, blast: 10, fall: 2.2, period: rng.range(10, 14), phase: rng.range(0, 12), crash: true }); });
      const bolts = [];
      [['breach', 0.6, 1, -0.3], ['nomans', 0.12, -1, 0.3], ['nomans', 0.48, 1, -0.4], ['nomans', 0.86, -1, 0.1], ['lz', 0.78, 1, 0.35], ['ridge', 0.35, -1, -0.2], ['ridge', 0.85, 1, 0.4], ['descent', 0.5, -1, 0], ['river', 0.55, 1, -0.35], ['final', 0.7, -1, 0.3]]
        .forEach(([tag, f, side, yk]) => { const i = I(tag, f); bolts.push({ i, side, y: yk * H(i), r: 1.8, speed: 120, period: rng.range(5.5, 8), phase: rng.range(0, 8) }); });
      frontField(t, { shells, wrecks, drops, bolts });
    },
  },
];
