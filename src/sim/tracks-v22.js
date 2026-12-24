// GALACTIC RUSH V22 — Halo of Vashti, the new route (a 3D path, pathtrack10.js).
//
// The lap is a figure of eight through the ring of the gas giant Vashti. It leaves the fleet's anchorage along the
// flank of the carrier, threads the orbital drydock where a tender lies in its cradle, climbs to the flagship and flies
// the length of its belly through the great halo ring round its hull, then plunges through a gap in the ring, races
// beneath it under a ceiling of ice (passing under the second half of the lap), climbs back through the ring past the
// wrecks of the last battle and skims its surface back to the carrier. Where the two halves of the eight cross, one
// runs 140 m above the other, with the ring between them.
// populate() places the obstacles (each one drawn where it collides: src/render/courses/vashti.js), the boost pads
// and the ion cells.
//
// The classic route (id 'ring', tracks.js) is unchanged: the tournament server keeps picking its stages from the
// eight courses every live version of the game knows (server/maps.mjs), and those versions race the classic route.
// offline: true — this route is raced in quick races, championships and time trials.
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

export const V22_TRACKS = [
  {
    id: 'vashti', name: 'Halo of Vashti', short: 'GAS GIANT RING', theme: 'vashti', checkpoints: 10, seed: 221, build: 'path10', offline: true,
    tagline: 'A figure of eight through the ring of a gas giant: the carrier, the drydock, the flagship\'s halo, a plunge through the ring and a run beneath it.',
    path: { x: 0, z: 0, y: 100, heading: 0, w: 34, h: 22, turns: 0, maxBank: 16, segs: [
      { s: 360, tag: 'deck' },
      { turn: 90, r: 360, y: 105, tag: 'deck' },
      { s: 120, y: 105, w: 26, h: 17, tag: 'yard' }, { s: 460, y: 105, tag: 'yard' }, { s: 80, y: 110, w: 28, h: 19, tag: 'yard' },
      { turn: 90, r: 340, y: 190, w: 26, h: 18, tag: 'climb' },
      { s: 760, y: 200, tag: 'halo' },
      { turn: 45, r: 380, y: 160, w: 34, h: 22, tag: 'halo' },
      { s: 460, y: -78, tag: 'dive' }, { s: 300, free: 'len', y: -80, tag: 'cross' },
      { turn: -135, r: 380, y: -85, tag: 'under' }, { s: 300, y: -85, tag: 'under' }, { turn: -90, r: 340, y: -80, tag: 'under' },
      { s: 340, y: 50, tag: 'rise' },
      { turn: -45, free: 'turn', r: 380, y: 72, tag: 'wreck' }, { s: 240, y: 66, tag: 'wreck' },
      { s: 300, free: 'len', y: 58, tag: 'surf' },
      { turn: 45, r: 420, y: 100, tag: 'home' },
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
      [[0.35, 0.5, 0.3, 6], [0.7, -0.45, -0.4, 5]].forEach(([f, x, y, r]) => drifter(t, rng, I('cross', f), x, y, r, 'ice', true));
      // the wrecks of the last battle: tumbling wreckage
      [[0.15, 0.5, 0.2, 5], [0.38, -0.55, -0.3, 6], [0.6, 0.3, 0.55, 4.5], [0.82, -0.4, 0.1, 5.5]].forEach(([f, x, y, r]) => drifter(t, rng, I('wreck', f), x, y, r, 'debris', true));
      // over the ring: blocks of ice thrown up from its surface
      [[0.25, -0.5, -0.5, 5], [0.6, 0.55, -0.45, 6]].forEach(([f, x, y, r]) => drifter(t, rng, I('surf', f), x, y, r, 'ice', false));
      pads(t, [I('deck', 0.2), I('yard', 0.6), I('climb', 0.5), I('halo', 0.25), I('halo', 0.55), I('dive', 0.5), I('under', 0.25), I('under', 0.66), I('rise', 0.5), I('surf', 0.4), I('home', 0.5)]);
      cells(t, [I('deck', 0.6), I('climb', 0.2), I('halo', 0.4), I('cross', 0.15), I('under', 0.45), I('wreck', 0.5), I('surf', 0.8)], rng);
    },
  },
];
