// GALACTIC RUSH V16 — the ninth course: Eden Prime, the garden world. Green valleys, lakes, waterfalls, mountains and
// an elegant city: the course leaves the capital along its boulevard, skims a lake past the pillars of an old temple,
// climbs a river valley between rock spires, crosses a gorge on a stone bridge, climbs beside a great waterfall and
// through a curtain of its spray, bores through the mountain in a lit tunnel, sweeps over the highland meadows, winds
// down the terraced gardens of a hill town, passes the piers of an aqueduct and returns to the city over the river.
// A 3D path built by pathtrack10.js (as Verdant Canopy and Orbital Nexus); tracks.js appends it to TRACK_DEFS after the
// eight V2–V10 courses. populate() places checkpoints, boost rings, energy cells and the obstacles with its own seeded
// random stream; nothing here touches the other courses.
//
// offline: true — Eden Prime is raced in quick races, championships and time trials. The tournament server keeps
// picking its stages from the eight courses that every live version of the game knows (server/maps.mjs), so a pilot on
// an older version is never sent to a course that version cannot build.

const tagged = (t, tag) => t.tags.get(tag) || [];
const along = (t, tag, f) => { const a = tagged(t, tag); return a[Math.min(a.length - 1, Math.floor(f * a.length))]; };
// sample at fraction f of the k-th segment that carries a tag
const alongSeg = (t, tag, k, f) => { const ids = [...new Set(tagged(t, tag).map(i => t.segIdx[i]))], a = tagged(t, tag).filter(i => t.segIdx[i] === ids[k]); return a[Math.min(a.length - 1, Math.floor(f * a.length))]; };

// checkpoints evenly spaced along the course; index 0 is the start line
function checkpoints(t, n) {
  t.cpIdx = []; t.cpS = [];
  for (let k = 0; k < n; k++) { const i = Math.round(k * t.N / n) % t.N; t.cpIdx.push(i); t.cpS.push(i * t.D); }
}
// boost rings on the racing line
function pads(t, list) { for (const i of list) t.pads.push({ i, x: t.lineX[i], y: t.lineY[i], r: 8 }); }
// clusters of four energy cells along one side of the corridor (the last of every third cluster carries an ion bolt)
function cells(t, list, rng) {
  list.forEach((i0, k) => { const side = k % 2 ? -1 : 1;
    for (let j = 0; j < 4; j++) { const i = t.wrapIdx(i0 + j * 5); t.cells.push({ i, x: side * t.w[i] * 0.45 + rng.range(-2, 2), y: t.lineY[i] + rng.range(-0.3, 0.3) * Math.min(6, t.h[i]), ion: j === 3 && k % 3 === 1 }); } });
}
const column = (t, i, x, r, kind) => t.addObstacle({ type: 'vbeam', kind, i: t.wrapIdx(i), x, r });
const lintel = (t, i, y, r, kind) => t.addObstacle({ type: 'hbeam', kind, i: t.wrapIdx(i), y, r });

export const V16_TRACKS = [
  {
    id: 'eden', name: 'Eden Prime', short: 'GARDEN WORLD', theme: 'garden', checkpoints: 10, seed: 131, build: 'path10', offline: true,
    tagline: 'Race green valleys and a mirror lake, cross a gorge on a stone bridge, climb a great waterfall, bore through the mountain and return through terraced gardens to an elegant city.',
    path: { x: 0, z: 0, y: 30, heading: 0, w: 26, h: 16, turns: -360, maxBank: 22, segs: [
      { s: 300, tag: 'start' },
      { turn: -55, r: 208, y: 36, tag: 'city' },
      { s: 94, tag: 'city' },
      { turn: 45, r: 176, y: 26, tag: 'city' },
      { s: 172, y: 20, h: 12, tag: 'lake' },
      { turn: -30, r: 480, y: 19, tag: 'lake' },
      { s: 187, y: 19, tag: 'lake' },
      { turn: 20, r: 320, y: 22, tag: 'lake' },
      { s: 125, y: 32, w: 24, h: 15, tag: 'valley' },
      { turn: -40, r: 208, y: 42, tag: 'valley' },
      { turn: 60, r: 192, y: 52, tag: 'valley' },
      { s: 109, y: 58, tag: 'valley' },
      { turn: -60, r: 240, y: 64, tag: 'valley' },
      { s: 320, y: 70, tag: 'bridge' },
      { turn: -120, r: 152, y: 118, tag: 'falls' },
      { s: 156, y: 160, tag: 'falls' },
      { s: 240, y: 185, w: 18, h: 13, tunnel: true, tag: 'tunnel' },
      { turn: 40, r: 256, y: 200, tunnel: true, tag: 'tunnel' },
      { s: 160, y: 210, tunnel: true, tag: 'tunnel' },
      { s: 86, y: 214, w: 24, h: 15, tag: 'portal' },
      { turn: -40, r: 320, y: 220, w: 28, h: 16, tag: 'highlands' },
      { s: 420, y: 210, tag: 'highlands' },
      { turn: -50, r: 256, y: 190, tag: 'highlands' },
      { s: 125, y: 160, w: 24, h: 15, tag: 'terraces' },
      { turn: 70, r: 144, y: 125, tag: 'terraces' },
      { turn: -80, r: 144, y: 95, tag: 'terraces' },
      { s: 172, y: 72, tag: 'terraces' },
      { s: 160, y: 58, tag: 'descent' },
      { turn: 30, r: 320, y: 52, tag: 'descent' },
      { turn: -30, r: 320, y: 46, tag: 'descent' },
      { s: 200, free: 'len', y: 40, tag: 'descent' },
      { turn: -90, r: 260, free: 'turn', y: 34, w: 26, h: 16, tag: 'final' },
      { s: 250, free: 'len', y: 30, tag: 'final' },
    ] },
    populate(t, rng) {
      t.soft = [];
      checkpoints(t, this.checkpoints);
      const I = (tag, f) => along(t, tag, f), S = (tag, k, f) => alongSeg(t, tag, k, f), W = i => t.w[i], H = i => t.h[i];
      // The columns, pillars, spires and stones stand at 0.55 of the half-width on the side the racing line leaves free
      // there (measured: AI fields of every skill in both handling modes, tests/v16-eden.test.js), so a pilot on the line
      // flies past them and one who strays wide has to dodge.
      // ---- the city: an ancient tree kept standing in the boulevard in each bend (their trunks lean with the banked
      // corridor), a glass sky bridge between two towers across the straight between them
      column(t, 111, -0.55 * W(111), 2.4, 'tree');
      lintel(t, 137, 0.45 * H(137), 2.0, 'skybridge');
      column(t, 171, 0.55 * W(171), 2.4, 'tree');
      // ---- the lake: two pillars of a drowned temple standing out of the water
      column(t, 190, 0.55 * W(190), 3.0, 'pillar'); column(t, 360, 0.55 * W(360), 3.0, 'pillar');
      // ---- the valley: rock spires on the river's banks, and a natural rock arch over the course
      column(t, 420, -0.55 * W(420), 3.2, 'spire'); column(t, 471, 0.55 * W(471), 3.2, 'spire');
      { const i = S('valley', 4, 0.45); lintel(t, i, 0.5 * H(i), 2.6, 'rockarch'); }
      // ---- the gorge bridge: the lintels of its two gate towers over the deck
      for (const f of [0.1, 0.9]) { const i = I('bridge', f); lintel(t, i, 0.5 * H(i), 1.8, 'lintel'); }
      // ---- the great falls: the sheet of the second fall across the course, 16 m before the tunnel's mouth (never solid;
      //      V22: a real waterfall from the cliff top over the mouth, its water crossing the corridor here: eden.js)
      { const i = t.wrapIdx(I('tunnel', 0) - 4); t.soft.push({ i, x0: -W(i), x1: W(i), y0: -H(i), y1: H(i), kind: 'spray' }); }
      // ---- the tunnel: three arched ribs across the bore, low, high, low
      for (const [f, y] of [[0.22, -0.4], [0.5, 0.4], [0.78, -0.4]]) { const i = I('tunnel', f); lintel(t, i, y * H(i), 2.2, 'rib'); }
      // ---- the highlands: three standing stones on the meadow
      column(t, 999, -0.55 * W(999), 3.0, 'menhir'); column(t, 1080, 0.55 * W(1080), 3.0, 'menhir'); column(t, 1128, -0.55 * W(1128), 3.0, 'menhir');
      // ---- the terraced gardens: a statue column on a garden terrace
      column(t, 1232, 0.55 * W(1232), 2.4, 'statue');
      // ---- the descent: a pier of the aqueduct that crosses the course on arches (its channel high over the corridor)
      column(t, 1352, 0.55 * W(1352), 2.8, 'pier');
      // ---- the final straight: a column of the city gate
      column(t, 1770, 0.55 * W(1770), 2.4, 'column');
      pads(t, [I('start', 0.6), S('lake', 2, 0.25), S('valley', 3, 0.2), I('bridge', 0.5), S('falls', 1, 0.2), I('portal', 0.5), S('highlands', 1, 0.5), S('descent', 3, 0.5), S('final', 1, 0.35)]);
      cells(t, [S('lake', 0, 0.3), S('valley', 0, 0.5), I('tunnel', 0.36), S('highlands', 1, 0.86), S('terraces', 3, 0.3), S('descent', 3, 0.15)], rng);
    },
  },
];
