// GALACTIC RUSH V25 — the Battlecruiser; Dune Expanse and Atlantis reworked.
//   online: the reworked courses race under new ids ('dune2', 'atlantis2'), the Battlecruiser as 'cruiser'; the server
//     keeps the old ids 'dune' and 'atlantis' for V23 and V24 games (server/legacy.mjs), with their lap lengths and
//     checkpoints, so a field of V24 games still races its own Dune Expanse and Atlantis, and a mixed field none of them;
//   Dune Expanse: no ground in the corridor anywhere (the land far out ends where the near ground begins); the canyon a
//     slot 20 m wide whose floor falls all the way from the plateau to the sand (a dry waterfall in it), the temple inside
//     the rock; the sand throws up a spray under a ship skimming it; AI fields finish with few wrecks (tests/v23.test.js);
//   Atlantis: no boost pad on or near the starting grid; thirteen submarines crossing the city;
//   the Battlecruiser: a lap inside the ship (four lift shafts, five decks, tight corridors, nine rooms), its hazards (the
//     bursting conduits, the falling wreckage), AI fields finish full races with few wrecks, its collision audit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getTrack, TRACK_DEFS, SOLO_DEFS } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';
import { AI_ROSTER, SIM_DT } from '../src/config.js';
import { Vec3 } from '../src/math.js';
import { ALL_TRACKS, ONLINE_TRACKS, knownCourses, commonCourses, createMapPicker } from '../server/maps.mjs';
import { LEGACY_COURSES } from '../server/legacy.mjs';
import { trackInfo } from '../server/race.mjs';
import { createProfile } from '../src/progress/profile.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const D = getTrack('dune2'), A = getTrack('atlantis2'), C = getTrack('cruiser'), cdef = TRACK_DEFS.find(d => d.id === 'cruiser');
const fake = () => new Proxy(function () {}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : fake(), apply: () => fake() });
globalThis.document = globalThis.document || { createElement: () => ({ width: 256, height: 256, getContext: () => fake() }) };
const mockGfx = () => ({ P: {}, cfg: {}, w: 960, h: 540, prog: (vs, fs) => ({ u: {}, fs }), mesh: (g, n = 0) => ({ count: g.idx.length, geo: g, inst: n, data: n ? new Float32Array(n * 20) : null }), uploadInstances() {}, setInstance() {}, texture: () => ({}), dataTexture: () => ({}), bakeCube: () => ({}), freeMesh() {}, buildEnv: () => ({}) });
const built = async id => { await import(pathToFileURL(root + 'src/render/courses/all.js')); const { buildCourse } = await import(pathToFileURL(root + 'src/render/courses/index.js')); const gfx = mockGfx(); return { gfx, course: buildCourse(gfx, getTrack(id)) }; };
const floorY = (t, i) => t.pos[i].y - t.nrm[i].y * t.h[i];
const ids = (t, ...tags) => tags.flatMap(tag => t.tags.get(tag) || []).sort((a, b) => a - b);
const V24 = ['foundry', 'belt', 'spire', 'ring', 'pelagos', 'ignara', 'canopy', 'nexus', 'eden', 'cryost', 'skyreach', 'ascension', 'frontline', 'vashti', 'dune', 'atlantis']; // what a V24 game announces

// ------------------------------------------------------------------------------------------------ online
test('online: the reworked courses race under new ids; the old ids stay for V23 and V24 games, with their own lap lengths and checkpoints', () => {
  for (const id of ['dune2', 'atlantis2', 'cruiser']) { assert.ok(ONLINE_TRACKS.includes(id) && !ALL_TRACKS.includes(id), id); assert.equal(TRACK_DEFS.find(d => d.id === id).offline, true, id); }
  assert.ok(!TRACK_DEFS.some(d => d.id === 'dune' || d.id === 'atlantis'), 'V25 builds neither of the old courses');
  assert.deepEqual(Object.keys(LEGACY_COURSES), ['dune', 'atlantis']); for (const id of ['dune', 'atlantis']) assert.ok(ONLINE_TRACKS.includes(id), id);
  const v24 = knownCourses(V24), v25 = knownCourses(TRACK_DEFS.map(d => d.id));
  assert.ok(v24.includes('dune') && v24.includes('atlantis') && !v24.includes('dune2') && !v24.includes('cruiser'), 'a V24 game races its own two');
  assert.ok(v25.includes('dune2') && v25.includes('atlantis2') && v25.includes('cruiser') && !v25.includes('dune'), 'a V25 game races its own three');
  const mixed = commonCourses([v24, v25]); for (const id of ['dune', 'dune2', 'atlantis', 'atlantis2', 'cruiser']) assert.ok(!mixed.includes(id), `a mixed field never races ${id}`);
  const pick = createMapPicker({ rng: n => n - 1 }); for (let k = 0; k < 20; k++) assert.ok(mixed.includes(pick.pick([], mixed)));
  // the server measures an old course with its own numbers (V24's: 9.93 km and 9.50 km, ten checkpoints)
  const d = trackInfo('dune'), a = trackInfo('atlantis'); assert.equal(d.name, 'Dune Expanse'); assert.ok(Math.abs(d.L - 9931.83) < 0.01 && d.M === 10); assert.ok(Math.abs(a.L - 9495.98) < 0.01 && a.M === 10);
  const d2 = trackInfo('dune2'); assert.equal(d2.L, D.length); assert.notEqual(d2.L, d.L);
});

// ------------------------------------------------------------------------------------------------ Dune Expanse
test('Dune Expanse: the land far out ends where the near ground begins (V23 laid it under the course, where it stood up through the corridor)', async () => {
  const { course } = await built('dune2'), far = course.items.find(it => it.tag === 'far land').mesh.geo, [x0, z0, x1, z1] = course.W.nearBox;
  let inside = 0; for (let f = 0; f < far.idx.length; f += 3) { const vs = [0, 1, 2].map(k => far.idx[f + k]); if (vs.every(v => far.pos[v * 3] > x0 + 1 && far.pos[v * 3] < x1 - 1 && far.pos[v * 3 + 2] > z0 + 1 && far.pos[v * 3 + 2] < z1 - 1)) inside++; }
  assert.equal(inside, 0, `${inside} triangles of the far land inside the near ground`);
});
test('Dune Expanse: a slot 20 m wide, its floor falling all the way from the plateau to the sand, a dry waterfall in it; the temple inside the rock', () => {
  const canyon = ids(D, 'wash', 'slot', 'pouroff', 'plaza', 'portal', 'hall', 'apse', 'sanctum', 'passage', 'gorge'), f0 = floorY(D, canyon[0]), f1 = floorY(D, canyon.at(-1));
  assert.ok(f0 > 40 && f1 < 8, `from ${f0.toFixed(1)} m down to ${f1.toFixed(1)} m`);
  let low = Infinity; for (const i of canyon) { const f = floorY(D, i); assert.ok(f < low + 1.6, `the floor never climbs (at ${i}: ${f.toFixed(1)} m, already down to ${low.toFixed(1)} m)`); low = Math.min(low, f); } // (where the corridor's height changes, its floor wavers by a metre or so)
  const slot = ids(D, 'slot'); for (const i of slot.slice(25)) assert.ok(D.w[i] <= 10.01, `the slot 20 m wide at ${i}`); // (past its first bend, where the wash narrows into it)
  const po = ids(D, 'pouroff'), drop = floorY(D, po[0] - 1) - floorY(D, po.at(-1) + 1); assert.ok(drop > 6, `the dry falls drop ${drop.toFixed(1)} m`);
  for (const i of ids(D, 'hall')) assert.ok(D.w[i] >= 25.9, 'the great hall 52 m wide');
  assert.ok(D.obstacles.filter(o => o.kind === 'column').length >= 10 && D.obstacles.some(o => o.kind === 'log') && D.obstacles.some(o => o.kind === 'fallen'));
  assert.ok(D.length <= 10000, `lap length ${D.length.toFixed(0)} m`);
});
test('Dune Expanse: a ship skimming the sand throws it up; one flying high does not', async () => {
  const { course } = await built('dune2'), i = D.tags.get('worm')[100], r = { id: 0, ti: i, ly: 0, wrecked: false, ship: { pos: D.pointAt(i, 0, -D.h[i] + 3.2), vel: new Vec3(0, 0, 120), def: { radius: 2.5 } } };
  let n = 0; const fx = new Proxy({}, { get: (o, k) => k === 'spawn' ? (...a) => { if (a[16] === 13.5) n++; } /* the spray's grains (they fall back: gravity 13.5) */ : k === 'bbHaze' || k === 'bbAdd' ? { add() {} } : () => {} });
  const race = { racers: [r], time: 1, state: 'racing', player: r }, cam = { pos: D.pointAt(i, 0, 0).add(new Vec3(0, 10, 0)) };
  r.ly = -D.h[i] + 3.2; for (let k = 0; k < 30; k++) course.update(1 / 60, k / 60, race, fx, cam); const low = n;
  n = 0; r.ly = 5; r.ship.pos = D.pointAt(i, 0, 5); for (let k = 0; k < 30; k++) course.update(1 / 60, 1 + k / 60, race, fx, cam); const high = n;
  assert.ok(low > 20 && high === 0, `spray: ${low} grains skimming, ${high} high up`);
});

// ------------------------------------------------------------------------------------------------ Atlantis
test('Atlantis: no boost pad on or near the starting grid (V24\'s stood in its last row); thirteen submarines cross the city', () => {
  const slots = []; for (let row = 0; row < 3; row++) slots.push(A.wrapIdx(-5 - row * 6));
  const near = Math.min(...A.pads.flatMap(p => slots.map(g => Math.abs(((p.i - g) % A.N + A.N * 1.5) % A.N - A.N / 2) * A.D))); assert.ok(near > 100, `nearest pad ${near.toFixed(0)} m from a grid row`);
  const subs = A.traffic.filter(l => l.kind === 'sub'); assert.equal(subs.length, 13); assert.ok(new Set(subs.map(l => A.tags && [...A.tags].find(([, v]) => v.includes(l.i))[0])).size >= 4, 'in every district');
});

// ------------------------------------------------------------------------------------------------ the Battlecruiser
test('the Battlecruiser: the seventeenth course, offline in older versions, online among V25 games, with its menu texts', () => {
  assert.equal(TRACK_DEFS.at(-1).id, 'cruiser'); assert.equal(SOLO_DEFS.at(-1).id, 'cruiser'); assert.equal(TRACK_DEFS.length, 17);
  assert.equal(cdef.name, 'Battlecruiser'); assert.equal(cdef.offline, true); assert.equal(cdef.theme, 'cruiser'); assert.ok(cdef.short && cdef.tagline.length > 60);
  assert.ok(createProfile(1).stats.byTrack.cruiser, 'the career keeps statistics for it');
  assert.ok(C.length > 7500 && C.length < 9000, `lap ${C.length.toFixed(0)} m`); assert.equal(C.cpIdx.length, 10);
  for (let i = 0; i < C.N; i++) { const a = C.pos[i], b = C.pos[(i + 1) % C.N]; assert.ok(a.dist(b) < C.D * 1.05, `continuous at ${i}`); assert.ok(C.tan[i].dot(C.tan[(i + 1) % C.N]) > 0.98, `smooth at ${i}`); }
});
test('the Battlecruiser: tight corridors and rooms, many changes of direction, four lift shafts across five decks', () => {
  for (const tag of ['hangar', 'gate', 'deck', 'lift1', 'reactor', 'conduit', 'lift2', 'hangar2', 'hall', 'battery', 'cargo', 'lift3', 'engine', 'spine', 'shield', 'lift4', 'aft']) assert.ok((C.tags.get(tag) || []).length > 5, `section ${tag}`);
  for (const i of ids(C, 'deck')) if (C.w[i] < 10) assert.ok(C.w[i] === 9 || C.w[i] < 9.01, 'the decks\' corridors 18 m wide');
  const turns = C.segs.filter(s => s.turn).length, bends = C.segs.filter(s => s.turn && Math.abs(s.turn) >= 45 && s.r <= 100).length; assert.ok(turns >= 20 && bends >= 12, `${turns} bends, ${bends} sharp`);
  for (const lift of ['lift1', 'lift2', 'lift3', 'lift4']) { const l = ids(C, lift), dy = Math.max(...l.map(i => C.pos[i].y)) - Math.min(...l.map(i => C.pos[i].y)); assert.ok(dy > 95, `${lift} ${dy.toFixed(0)} m`);
    assert.ok(l.some(i => Math.abs(C.tan[i].y) > 0.99), `${lift} runs straight up or down`); }
  const floors = new Set(ids(C, 'hangar', 'deck', 'reactor', 'conduit', 'hall', 'battery', 'cargo', 'engine', 'spine', 'shield').map(i => Math.round(floorY(C, i) / 10) * 10)); assert.ok(floors.size >= 5, `${floors.size} decks`);
  const span = Math.max(...C.pos.map(p => p.y)) - Math.min(...C.pos.map(p => p.y)); assert.ok(span > 140, `${span.toFixed(0)} m from the lowest deck to the highest`);
});
test('the Battlecruiser: conduits that overload and burst, wreckage falling through the torn roof of the starboard hangar; the AI sees them coming', () => {
  const F = C.front; assert.equal(F.shells.length, 10); assert.equal(F.wrecks.length, 2); assert.ok(F.wrecks.every(o => (C.tags.get('hangar2') || []).includes(o.i)));
  assert.ok(F.shells.every(o => Math.abs(o.x) > 0.5 * C.w[o.i]), 'every site beside the racing line, so it can be dodged');
  assert.ok(C.aiCap && C.aiCap.some(v => v < 100) && C.aiCap.some(v => v === Infinity), 'the AI holds the speed a ship can carry through the tight corridors');
  for (const d of TRACK_DEFS) if (!['dune2', 'cruiser'].includes(d.id)) assert.equal(getTrack(d.id).aiCap, undefined, `${d.id} has no speed cap`);
});
test('the Battlecruiser: AI fields finish full races in both handling modes, with few wrecks', () => {
  for (const handling of ['classic', 'relaxed']) for (const skill of [0.55, 0.95]) {
    const racers = AI_ROSTER.map((a, k) => ({ name: a.name, shipId: a.ship, skill: skill + k * 0.01 }));
    const race = new Race({ track: C, laps: 2, racers, seed: 7, handling, mode: 'race', countdown: 0 }); let wrecks = 0;
    for (let k = 0; k < 120 * 300 && race.state !== 'finished'; k++) { race.step(SIM_DT, null); for (const e of race.events) if (e.type === 'explode') wrecks++; race.events.length = 0; }
    assert.ok(race.racers.every(r => r.finished), `${handling} ${skill}: ${race.racers.filter(r => !r.finished).length} did not finish`);
    assert.ok(wrecks <= 10, `${handling} ${skill}: ${wrecks} wrecks in a field of six over two laps`);
  }
});
test('the Battlecruiser: the interior is built, the battle outside, the hazards drawn where they are', async () => {
  const { course } = await built('cruiser'), W = course.W, tags = new Set(course.items.map(it => it.tag));
  for (const tg of ['interior', 'fittings', 'energy', 'field', 'hull', 'fleet', 'fighters', 'guns', 'containers', 'parked', 'obstacles', 'beams', 'fireballs']) assert.ok(tags.has(tg), tg);
  assert.ok(W.stats.rows > C.N * 0.95 && W.stats.bulkheads >= 20, `${W.stats.rows} cross-sections, ${W.stats.bulkheads} bulkheads`);
  assert.ok(W.stats.parked >= 10 && W.stats.guns >= 5 && W.stats.containers >= 40 && W.stats.engines >= 5, JSON.stringify(W.stats));
  assert.ok(W.fires && W.fires.length >= 10, 'the starboard hangar burns');
});
test('the Battlecruiser collides where it is drawn (tests/v25-cruiser-audit.mjs)', () => {
  const out = execFileSync(process.execPath, [root + 'tests/v25-cruiser-audit.mjs'], { encoding: 'utf8', timeout: 900000 });
  assert.match(out, /PASS/);
});
