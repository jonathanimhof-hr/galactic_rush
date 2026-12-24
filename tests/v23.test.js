// GALACTIC RUSH V23 — every course online; Halo of Vashti reworked; Skyreach Harbour a real town; Dune Expanse.
//   online: every course is raced online among V23 games, older games keep the eight courses every version knows
//     (server/maps.mjs; the tournament itself is tested in tests/mp/server.test.mjs);
//   Halo of Vashti: the start in the carrier's hangar (the grid in its bay, straight and level through it), the battle's
//     hazards (bolts from guns that stand where their muzzles are, flak, fighters shot down), the new fleet;
//   Skyreach: the harbour town (streets, a square, terraced houses, landmarks);
//   Dune Expanse: a 9.8 km lap of fast dunes and a tight canyon; true jumps over three crests; the sandworm (a hazard of
//     front.js: its arc across the corridor, its tapering body, its maw), drawn exactly on its spheres; AI fields finish
//     full races with few wrecks; its collision audit (tests/v23-dune-audit.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getTrack, TRACK_DEFS, SOLO_DEFS } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';
import { FRONT, wormAt, wormArc, wormR, frontSpheres, frontHit, frontObs } from '../src/sim/front.js';
import { AI_ROSTER, SIM_DT } from '../src/config.js';
import { ALL_TRACKS, ONLINE_TRACKS, knownCourses, commonCourses } from '../server/maps.mjs';
import { createProfile } from '../src/progress/profile.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const D = getTrack('dune'), ddef = TRACK_DEFS.find(d => d.id === 'dune'), V = getTrack('vashti');
const fake = () => new Proxy(function () {}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : fake(), apply: () => fake() });
globalThis.document = globalThis.document || { createElement: () => ({ width: 256, height: 256, getContext: () => fake() }) };
const mockGfx = () => ({ P: {}, cfg: {}, w: 960, h: 540, prog: (vs, fs) => ({ u: {}, fs }), mesh: (g, n = 0) => ({ count: g.idx.length, geo: g, inst: n, data: n ? new Float32Array(n * 20) : null }), uploadInstances() {}, setInstance() {}, texture: () => ({}), dataTexture: () => ({}), bakeCube: () => ({}), freeMesh() {} });
const built = async id => { await import(pathToFileURL(root + 'src/render/courses/all.js')); const { buildCourse } = await import(pathToFileURL(root + 'src/render/courses/index.js')); const gfx = mockGfx(); return { gfx, course: buildCourse(gfx, getTrack(id)) }; };
const fxStub = new Proxy(function () {}, { get: () => fxStub, apply: () => undefined });

// ------------------------------------------------------------------------------------------------ online
test('every course is raced online among V23 games; a field with an older game keeps to the eight courses every version knows', () => {
  assert.deepEqual([...ONLINE_TRACKS].sort(), TRACK_DEFS.map(d => d.id).sort()); assert.ok(ONLINE_TRACKS.includes('dune') && ONLINE_TRACKS.includes('vashti'));
  assert.equal(ALL_TRACKS.length, 8); assert.ok(!ALL_TRACKS.includes('dune') && !ALL_TRACKS.includes('vashti'));
  assert.deepEqual(knownCourses(undefined), [...ALL_TRACKS], 'a game that announces nothing (V22 and older) knows the eight');
  assert.deepEqual(knownCourses(TRACK_DEFS.map(d => d.id)), [...ONLINE_TRACKS], 'a V23 game knows them all');
  assert.deepEqual(commonCourses([ONLINE_TRACKS, [...ALL_TRACKS]]), [...ALL_TRACKS], 'a mixed field races the eight');
});

// ------------------------------------------------------------------------------------------------ Halo of Vashti
test('Halo of Vashti: the grid stands in the carrier\'s hangar; the course runs straight and level through it, from its stern 250 m before the line to its bow 440 m after it', () => {
  const stern = V.N - Math.round(250 / V.D), bow = Math.round(440 / V.D);
  for (let i = stern; i <= V.N + bow; i++) { const k = i % V.N; assert.ok(Math.abs(V.pos[k].y - 100) < 1e-6 && Math.abs(V.pos[k].x) < 1e-6, `straight and level at ${k}`); assert.ok(Math.abs(V.bank[k]) < 1e-6, `unbanked at ${k}`); assert.ok(V.w[k] === 26 && V.h[k] === 16, `the bay's corridor at ${k}`); }
  const race = new Race({ track: V, laps: 1, racers: AI_ROSTER.map(a => ({ name: a.name, shipId: a.ship, skill: 0.8 })), seed: 3, handling: 'classic', mode: 'race', countdown: 0 });
  for (const r of race.racers) { const z = r.ship.pos.z; assert.ok(z > -250 && z < 440, `${r.name} starts inside the hangar (z ${z.toFixed(0)})`); }
});

test('Halo of Vashti: the battle crosses the course: ten bolts (corvettes, boarding pods, the broken cruiser\'s guns), five flak sites, three fighters shot down; every gun stands where its bolt starts', async () => {
  const F = V.front; assert.equal(F.bolts.length, 10); assert.equal(F.shells.length, 5); assert.equal(F.wrecks.length, 3);
  assert.deepEqual([...new Set(F.bolts.map(b => b.gun))].sort(), ['corvette', 'pod', 'wreck']); for (const b of F.bolts) assert.ok(b.out >= 30 && b.out <= 46, 'each gun beyond the corridor\'s side');
  const { course } = await built('vashti'), guns = course.items.filter(it => it.tag === 'structures' && it.mesh && it.mesh.geo);
  for (const b of F.bolts) { const m = V.pointAt(b.i, b.side * (V.w[b.i] + b.out), b.y); let best = 1e9;
    for (const it of guns) { const p = it.mesh.geo.pos; for (let k = 0; k < p.length; k += 3) best = Math.min(best, Math.hypot(p[k] - m.x, p[k + 1] - m.y, p[k + 2] - m.z)); }
    assert.ok(best < 3, `a gun at the muzzle of the bolt at ${b.i} (${best.toFixed(2)} m)`); }
});

// ------------------------------------------------------------------------------------------------ Skyreach
test('Skyreach Harbour is a town: more than a hundred and twenty houses along streets round a square, with its landmarks', async () => {
  const { course } = await built('skyreach'); assert.ok(course.W.buildings > 120, `${course.W.buildings} buildings`);
  const town = course.items.filter(it => it.tag === 'station' && it.prog === 'e16stone'); assert.equal(town.length, 1); assert.ok(town[0].mesh.geo.idx.length / 3 > 20000, 'one mesh of the whole town');
});

// ------------------------------------------------------------------------------------------------ Dune Expanse
test('Dune Expanse: the fifteenth course, offline in older versions, online among V23 games; a lap of 9.9 km, no more than 10', () => {
  assert.equal(TRACK_DEFS.at(-2).id, 'dune'); assert.equal(SOLO_DEFS.at(-2).id, 'dune'); /* V24 appends Atlantis after it */ assert.equal(ddef.name, 'Dune Expanse'); assert.equal(ddef.offline, true); assert.ok(ddef.short && ddef.tagline.length > 40 && ddef.theme === 'dune');
  assert.ok(createProfile(1).stats.byTrack.dune, 'the career keeps statistics for it');
  assert.ok(D.length > 9600 && D.length <= 10000, `lap length ${D.length.toFixed(0)} m`);
  for (const tag of ['start', 'dunes', 'jump1', 'jump2', 'rim', 'descent', 'canyon', 'temple', 'arches', 'climb', 'storm', 'jump3', 'worm', 'home']) assert.ok((D.tags.get(tag) || []).length > 20, `section ${tag}`);
  for (let i = 0; i < D.N; i++) { const a = D.pos[i], b = D.pos[(i + 1) % D.N]; assert.ok(a.dist(b) < D.D * 1.05, `continuous at ${i}`); assert.ok(D.tan[i].dot(D.tan[(i + 1) % D.N]) > 0.99, `smooth at ${i}`); }
  assert.equal(D.cpIdx.length, 10);
});

test('Dune Expanse: the canyon is narrow and winding, the dunes wide and sweeping; a steep dive into the canyon, a steep climb out', () => {
  const ids = tag => D.tags.get(tag), maxK = list => list.reduce((m, i) => Math.max(m, Math.abs(D.kLat[i])), 0);
  const canyon = [...ids('canyon'), ...ids('temple'), ...ids('arches')], dunes = [...ids('dunes'), ...ids('storm'), ...ids('worm')];
  assert.ok(canyon.every(i => D.w[i] <= 23.01), 'the canyon\'s corridor 46 m wide'); assert.ok(1 / maxK(canyon) < 170, `its tightest bend ${(1 / maxK(canyon)).toFixed(0)} m`);
  assert.ok(dunes.every(i => D.w[i] >= 35.9), 'the dunes\' corridor 72 to 80 m wide'); assert.ok(1 / maxK(dunes) > 450, `the dunes\' tightest arc ${(1 / maxK(dunes)).toFixed(0)} m`);
  const slope = tag => ids(tag).reduce((m, i) => Math.max(m, Math.asin(Math.abs(D.tan[i].y)) * 180 / Math.PI), 0);
  assert.ok(slope('descent') > 28 && slope('climb') > 24, `dive ${slope('descent').toFixed(0)} deg, climb ${slope('climb').toFixed(0)} deg`);
  const rim = D.pos[ids('rim').at(-1)].y, floor = Math.min(...canyon.map(i => D.pos[i].y)); assert.ok(rim - floor > 120, `${(rim - floor).toFixed(0)} m down`);
});

test('Dune Expanse: three crests are true jumps (Skyreach\'s fall): over each a fast ship leaves the sand and lands on the next dune\'s slope', () => {
  assert.deepEqual(D.sky.leaps.map(l => l.tag), ['jump1', 'jump2', 'jump3']);
  for (const l of D.sky.leaps) { assert.ok(D.sky.fall[l.i0 + Math.floor(l.n / 2)] === 1, `${l.tag} falls in its middle`); const drop = D.pos[l.i0].y - Math.min(...D.tags.get(l.tag).map(i => D.pos[i].y)); assert.ok(drop > 20, `${l.tag}: the slip face drops ${drop.toFixed(0)} m`); }
  // a field of AI pilots: somewhere over the jumps they fly well clear of the sand under them
  const race = new Race({ track: D, laps: 1, racers: AI_ROSTER.map(a => ({ name: a.name, shipId: a.ship, skill: 0.95 })), seed: 5, handling: 'classic', mode: 'race', countdown: 0 }), jump = new Set(D.sky.leaps.flatMap(l => D.tags.get(l.tag)));
  let air = 0; for (let k = 0; k < 120 * 140 && race.state !== 'finished'; k++) { race.step(SIM_DT, null); race.events.length = 0;
    for (const r of race.racers) { if (!jump.has(r.ti)) continue; const p = r.ship.pos, i = r.ti, up = D.nrm[i], h = (p.x - D.pos[i].x) * up.x + (p.y - D.pos[i].y) * up.y + (p.z - D.pos[i].z) * up.z + D.h[i]; air = Math.max(air, h); } }
  assert.ok(air > 12, `the highest a pilot flew over the sand in a jump: ${air.toFixed(1)} m`);
});

test('the sandworm: the sand trembles, then it breaks out on one side, arcs across and over the corridor and dives back in; its body tapers to its tail', () => {
  const W = D.front.worms; assert.equal(W.length, 3); assert.deepEqual(W.map(o => o.side), [1, -1, 1]);
  for (const o of W) { assert.ok(D.tags.get('worm').includes(o.i)); assert.ok(o.X > D.w[o.i] + 10 && o.peak > D.h[o.i], 'it breaks out beyond the corridor\'s side and arcs above its roof');
    const T = 100 * o.period - o.phase; assert.equal(wormAt(o, T + 0.5).state, 1); assert.equal(wormAt(o, T + o.warn + 1).state, 2); assert.equal(wormAt(o, T + o.warn + o.dur + 0.5).state, 0);
    let inside = 0, maxN = 0; for (let s = 0; s <= o.dur; s += 0.1) { const sp = frontSpheres(D, 'worm', o, T + o.warn + s); maxN = Math.max(maxN, sp.length); inside += sp.filter(q => Math.abs(q.x) < D.w[o.i] && Math.abs(q.y) < D.h[o.i]).length > 0 ? 1 : 0; }
    assert.equal(maxN, o.n, 'its whole body out at the top of the arc'); assert.ok(inside > 10, 'its body crosses the corridor');
    const a = wormArc(D, o, 0), b = wormArc(D, o, 1), c = wormArc(D, o, 0.5); assert.ok(a.y < -D.h[o.i] - o.r && b.y < -D.h[o.i] - o.r, 'in the sand at both ends'); assert.ok(Math.sign(a.x) === o.side && Math.sign(b.x) === -o.side); assert.ok(Math.abs(c.y - o.peak) < 1e-9);
    assert.equal(wormR(o, 0), o.r); assert.ok(Math.abs(wormR(o, o.n - 1) - 0.6 * o.r) < 1e-9); }
});

test('the sandworm\'s maw costs speed and hull once per breach (not under a shield); its body throws a ship off without damage', () => {
  const o = D.front.worms[0], T = 100 * o.period - o.phase + o.warn + o.rise * 0.5;
  for (const head of [true, false]) { const race = new Race({ track: D, laps: 1, racers: [{ name: 'P1', shipId: 'kestrel', isPlayer: true }], seed: 1, handling: 'classic', mode: 'race', countdown: 0 }), r = race.racers[0];
    race.time = T; const sp = frontSpheres(D, 'worm', o, T), q = head ? sp[0] : sp[3], c = D.pointAt(o.i, q.x, q.y); c.addScaled(D.tan[o.i], q.z);
    r.s = o.i * D.D; r.ship.pos.copy(c).addScaled(D.nrm[o.i], q.r * 0.5); r.ship.vel.set(0, 0, 80); const hull = r.ship.hull;
    frontHit(D, race, r); assert.ok(r.ship.pos.dist(c) >= q.r + r.ship.def.radius - 1e-6, 'pushed out of the body');
    if (head) { assert.ok(Math.abs(r.ship.vel.len() - 80 * FRONT.keep) < 1e-6 && r.ship.hull === hull - FRONT.hull, 'the maw: speed and hull'); const v = r.ship.vel.len(); frontHit(D, race, r); assert.ok(Math.abs(r.ship.vel.len() - v) < 1e-6, 'once per breach'); }
    else assert.equal(r.ship.hull, hull, 'the body: no damage'); }
});

test('the AI sees the sandworm coming: its body where it will be when the pilot gets there', () => {
  const o = D.front.worms[1], T = 100 * o.period - o.phase + o.warn + o.rise * 0.4, race = { time: T - 0.5 }, obs = [];
  frontObs(D, race, D.wrapIdx(o.i - 30), di => di / 120, obs); assert.ok(obs.length > 3, `${obs.length} spheres ahead`); assert.ok(obs.every(b => b.r > 10 && Math.abs(b.y) <= D.h[o.i] + b.r));
});

test('the sandworm is drawn exactly on its spheres, at every moment of a breach', async () => {
  const { course } = await built('dune'), segs = course.items.filter(it => it.tag === 'sandworm' && !it.sx || it.tag === 'sandworm' && it.sz === 1), o = D.front.worms[0], idx = D.front.worms.indexOf(o);
  const mine = course.items.filter(it => it.tag === 'sandworm').slice(idx * (o.n + 1), idx * (o.n + 1) + o.n); assert.equal(mine.length, o.n); void segs;
  for (const s of [0.4, 1.4, 2.6, 3.6]) { const T = 100 * o.period - o.phase + o.warn + s, race = { state: 'racing', time: T, racers: [], events: [], projectiles: [], laserActive: () => false };
    course.update(0.016, T, race, fxStub, { pos: D.pos[o.i].clone().addScaled(D.nrm[o.i], 200), fwd: D.tan[o.i].clone(), up: D.nrm[o.i].clone(), fov: 66 }, null);
    const sp = frontSpheres(D, 'worm', o, T); let shown = 0;
    for (let k = 0; k < o.n; k++) { const it = mine[k], a = (s / o.rise) - k * o.da; if (!it.visible) continue; shown++; assert.ok(a >= 0 && a <= 1, 'only what is out of the sand');
      const q = sp.find(p => Math.abs(p.r - wormR(o, k)) < 1e-9 && D.pointAt(o.i, p.x, p.y).addScaled(D.tan[o.i], p.z).dist(it.pos) < 1e-6); assert.ok(q, `segment ${k} on its sphere at ${s} s`);
      assert.ok(Math.abs(it.sx * o.r - wormR(o, k)) < 1e-9, `segment ${k}: its swell the sphere's radius`); }
    assert.ok(shown > 0, `something of it out at ${s} s`); }
});

test('Dune Expanse: AI fields finish full races in both handling modes, with few wrecks', () => {
  for (const handling of ['classic', 'relaxed']) for (const skill of [0.55, 0.95]) {
    const racers = AI_ROSTER.map((a, k) => ({ name: a.name, shipId: a.ship, skill: skill + k * 0.01 }));
    const race = new Race({ track: D, laps: 2, racers, seed: 7, handling, mode: 'race', countdown: 0 }); let wrecks = 0;
    for (let k = 0; k < 120 * 300 && race.state !== 'finished'; k++) { race.step(SIM_DT, null); for (const e of race.events) if (e.type === 'explode') wrecks++; race.events.length = 0; }
    assert.ok(race.racers.every(r => r.finished), `${handling} ${skill}: ${race.racers.filter(r => !r.finished).length} did not finish`);
    assert.ok(wrecks <= 10, `${handling} ${skill}: ${wrecks} wrecks in a field of six over two laps`);
  }
});

test('Dune Expanse collides where it is drawn (tests/v23-dune-audit.mjs)', () => {
  const out = execFileSync(process.execPath, [root + 'tests/v23-dune-audit.mjs'], { encoding: 'utf8', timeout: 600000 });
  assert.match(out, /PASS/);
});
