// GALACTIC RUSH V24 — Atlantis, the city under the sea.
//   the course: the sixteenth, online among V24 games (older games keep the courses they know); the start on the sea's
//     surface; a vertical shaft down, the abyssal tube, Pressure Lock Alpha; the city crossed once in a corridor 560 m
//     wide and 120 m high over more than 3 km; Pressure Lock Omega, the glass spiral and the lift, a second vertical
//     shaft, back up to the surface: two different tubes;
//   the path builder's dives (pathtrack10.js): vertical, smooth, with frames that stay level across the shaft;
//   the city's solid parts: towers and transit tubes collide as true cylinders (race.js, flag exact), domes as spheres;
//   the locks' flood jets (front.js, kind 'jet'): water, which shoves a ship aside and slows it, never stops it dead;
//   the submarines drawn on their spheres; the cargo submarines never in the corridor; the two media (air, sea);
//   AI fields finish full races with few wrecks; its collision audit (tests/v24-atlantis-audit.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getTrack, TRACK_DEFS, SOLO_DEFS } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';
import { FRONT, jetAt, frontHit, frontObs } from '../src/sim/front.js';
import { diveRun } from '../src/sim/pathtrack10.js';
import { AI_ROSTER, SIM_DT } from '../src/config.js';
import { ATLANTIS } from '../src/sim/tracks-v24.js';
import { ALL_TRACKS, ONLINE_TRACKS, knownCourses, commonCourses } from '../server/maps.mjs';
import { createProfile } from '../src/progress/profile.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const A = getTrack('atlantis2'), adef = TRACK_DEFS.find(d => d.id === 'atlantis2'); // V25's Atlantis (its pad and its submarines changed: tests/v25.test.js)
const ids = tag => A.tags.get(tag) || [];
const fake = () => new Proxy(function () {}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : fake(), apply: () => fake() });
globalThis.document = globalThis.document || { createElement: () => ({ width: 256, height: 256, getContext: () => fake() }) };
const mockGfx = () => ({ P: {}, cfg: {}, w: 960, h: 540, prog: (vs, fs) => ({ u: {}, fs }), mesh: (g, n = 0) => ({ count: g.idx.length, geo: g, inst: n, data: n ? new Float32Array(n * 20) : null }), uploadInstances() {}, setInstance() {}, texture: () => ({}), dataTexture: () => ({}), bakeCube: () => ({}) });
let builtOnce = null;
const built = async () => { if (builtOnce) return builtOnce; await import(pathToFileURL(root + 'src/render/courses/all.js')); const { buildCourse } = await import(pathToFileURL(root + 'src/render/courses/index.js')); const gfx = mockGfx(); return (builtOnce = { gfx, course: buildCourse(gfx, A) }); };
const fxStub = new Proxy(function () {}, { get: () => fxStub, apply: () => undefined });
const camAt = (i, x = 0, y = 0) => ({ pos: A.pointAt(i, x, y), fwd: A.tan[i].clone(), up: A.nrm[i].clone(), fov: 66 });

// ------------------------------------------------------------------------------------------------ the course
test('Atlantis: the sixteenth course, online among V24 games; older games keep the courses they know', () => {
  assert.equal(TRACK_DEFS.at(-2).id, 'atlantis2'); assert.equal(SOLO_DEFS.at(-2).id, 'atlantis2'); assert.equal(adef.name, 'Atlantis'); assert.equal(adef.offline, true); assert.equal(adef.theme, 'atlantis'); assert.ok(adef.tagline.length > 60);
  assert.equal(TRACK_DEFS.length, 17); assert.ok(createProfile(1).stats.byTrack.atlantis2, 'the career keeps statistics for it');
  assert.ok(ONLINE_TRACKS.includes('atlantis2') && !ALL_TRACKS.includes('atlantis2'));
  assert.deepEqual(knownCourses(TRACK_DEFS.map(d => d.id)), ONLINE_TRACKS.filter(id => TRACK_DEFS.some(d => d.id === id)), 'a V25 game knows all of its own');
  const v23 = TRACK_DEFS.map(d => d.id).filter(id => !['atlantis2', 'cruiser', 'dune2'].includes(id)).concat('dune');
  assert.ok(!knownCourses(v23).includes('atlantis2'), 'a V23 game does not know it'); assert.ok(!commonCourses([ONLINE_TRACKS, knownCourses(v23)]).includes('atlantis2'), 'a field with a V23 game never races it'); assert.ok(knownCourses(v23).includes('dune'), 'a V23 game still races its own Dune Expanse online');
});

test('Atlantis: a lap of 9.5 km in one piece: the surface, the descent shaft, the abyssal tube, the locks, the city, the spiral, the lift', () => {
  assert.ok(A.length > 9000 && A.length < 10000, `lap length ${A.length.toFixed(0)} m`);
  for (const tag of ['start', 'intake', 'shaft', 'tube', 'lock', 'gate', 'harbor', 'agora', 'domes', 'old', 'outflow', 'lock2', 'spiral', 'lift', 'arrival', 'home']) assert.ok(ids(tag).length > 10, `section ${tag}`);
  for (let i = 0; i < A.N; i++) { const a = A.pos[i], b = A.pos[(i + 1) % A.N]; assert.ok(a.dist(b) < A.D * 1.05, `continuous at ${i}`); assert.ok(A.tan[i].dot(A.tan[(i + 1) % A.N]) > 0.995, `smooth at ${i}`);
    for (const [u, v] of [[A.tan[i], A.bin[i]], [A.tan[i], A.nrm[i]], [A.bin[i], A.nrm[i]]]) assert.ok(Math.abs(u.dot(v)) < 1e-6, `orthonormal at ${i}`); }
  // the start on the sea: the corridor's floor 2 m over the water; the home straight too
  for (const i of [...ids('start'), ...ids('home')]) assert.ok(Math.abs(A.pos[i].y - A.h[i] - 2) < 1e-6, `floor 2 m above the sea at ${i}`);
  assert.equal(A.cpIdx.length, 10);
});

test('Atlantis: two vertical shafts: straight down 500 m from the surface, straight back up at the end; each bend eases in; right stays level all the way', () => {
  for (const [tag, sign, depth] of [['shaft', -1, 500], ['lift', 1, 390]]) { const list = ids(tag), y0 = A.pos[list[0]].y, y1 = A.pos[list.at(-1)].y;
    assert.ok(Math.abs(y1 - y0) > depth, `${tag}: ${Math.abs(y1 - y0).toFixed(0)} m`); assert.equal(Math.sign(y1 - y0), sign);
    const vertical = list.filter(i => A.tan[i].y * sign > 0.999); assert.ok(vertical.length * A.D > 15, `${tag}: ${(vertical.length * A.D).toFixed(0)} m vertical`);
    for (const i of list) assert.ok(Math.abs(A.bin[i].y) < 1e-6, `${tag}: right stays level at ${i}`);
    // the bend's curvature eases in: no jump between neighbouring samples, the steepest no tighter than its radius
    const k = list.map(i => A.kAbs[i]); for (let n = 1; n < k.length; n++) assert.ok(Math.abs(k[n] - k[n - 1]) < 0.0012, `${tag}: curvature eases at ${list[n]}`);
    assert.ok(Math.max(...k) < 1 / 130, `${tag}: tightest bend ${(1 / Math.max(...k)).toFixed(0)} m`); }
  assert.ok(Math.abs(diveRun(150, 100) - 201.13) < 0.01, 'a bend of 150 m eased over 100 m runs 201 m forward');
  // two different tubes: the descent comes down 300 m north of the line, the lift comes up 230 m south of it, the glass spiral turns five quarters before it
  const sx = A.pos[ids('shaft')[0]], lx = A.pos[ids('lift').at(-1)]; assert.ok(sx.z > 250 && lx.z < -150, `descent at z ${sx.z.toFixed(0)}, lift at z ${lx.z.toFixed(0)}`);
  const turn = A.segs.filter(s => s.tag === 'spiral' && s.turn).reduce((a, s) => a + s.turn, 0); assert.equal(turn, 450);
  const sp = ids('spiral'), climb = A.pos[sp.at(-1)].y - A.pos[sp[0]].y; assert.ok(climb > 100, `the spiral climbs ${climb.toFixed(0)} m`);
});

test('Atlantis: the city is crossed once in a corridor 560 m wide and 120 m high over more than 3 km, flat through its curves', () => {
  const city = ['harbor', 'agora', 'domes', 'old'].flatMap(ids);
  assert.ok(city.length * A.D > 3000, `${(city.length * A.D).toFixed(0)} m`); assert.ok(city.every(i => A.w[i] === ATLANTIS.CITY_W && A.h[i] === ATLANTIS.CITY_H), '560 by 120 m');
  assert.ok(city.every(i => Math.abs(A.pos[i].y - ATLANTIS.DEPTH) < 1e-6 && Math.abs(A.nrm[i].y - 1) < 1e-9), 'level and unbanked: its towers stand upright');
  const O = A.obstacles, kinds = k => O.filter(o => o.kind === k).length;
  assert.equal(kinds('pillar'), 2); assert.equal(kinds('tower'), 18); assert.ok(kinds('dome') >= 10, `${kinds('dome')} domes`); assert.equal(kinds('transit'), 3); assert.equal(kinds('column'), 4);
  for (const o of O.filter(q => q.kind === 'dome')) { const top = o.p.y + o.r - (A.pos[o.i].y - A.h[o.i]); assert.ok(Math.abs(top - o.cap) < 1e-6 && o.cap > 20, 'a dome rises from under the floor'); }
  assert.equal(A.traffic.filter(l => l.kind === 'sub').length, 13); // V25: thirteen (V24 had five)
});

test('Atlantis: towers and transit tubes collide as true cylinders round their axes, also far off the centre of the city\'s curves', () => {
  const o = A.obstacles.filter(q => q.kind === 'tower' && ids('harbor').includes(q.i)).sort((a, b) => Math.abs(b.x) - Math.abs(a.x))[0];
  assert.ok(Math.abs(o.x) > 150, 'a tower far off the centre of a curve'); assert.ok(o.exact && o.axisP.dist(A.pointAt(o.i, o.x, 0)) < 1e-9);
  for (const th of [0, 1.3, 2.6, 4]) { const race = new Race({ track: A, laps: 1, racers: [{ name: 'P1', shipId: 'kestrel', isPlayer: true }], seed: 1, handling: 'classic', mode: 'race', countdown: 0 }), r = race.racers[0], rad = r.ship.def.radius;
    const dir = A.tan[o.i].clone().scale(Math.cos(th)).addScaled(A.bin[o.i], Math.sin(th)), p = o.axisP.clone().addScaled(dir, o.r + rad - 1); r.ship.pos.copy(p); r.ship.vel.copy(dir).scale(-30); r.ti = o.i;
    race.collideTrack(r); const d = r.ship.pos.clone().sub(o.axisP); d.addScaled(o.axisD, -d.dot(o.axisD)); assert.ok(Math.abs(d.len() - (o.r + rad)) < 1e-6, `pushed out to the cylinder at ${th}`); }
});

test('the flood jets: the nozzle gurgles, the water crosses the lock from wall to wall, stands, its tail follows; a ship in it is shoved aside and slowed, once per jet', () => {
  const J = A.front.jets; assert.equal(J.length, 5); assert.ok(J.every(o => ids('lock').includes(o.i) || ids('lock2').includes(o.i)));
  const o = J[0], T = 100 * o.period - o.phase, w = A.w[o.i];
  assert.equal(jetAt(A, o, T + 0.3).state, 1); const fly = 2 * (w + o.out) / o.speed;
  const half = jetAt(A, o, T + FRONT.jetWarn + fly * 0.5); assert.equal(half.state, 2); assert.ok(Math.abs(Math.abs(half.x1 - half.x0) - (w + o.out)) < 1e-6, 'its front half way across');
  const full = jetAt(A, o, T + FRONT.jetWarn + fly + o.hold * 0.5); assert.ok(Math.abs(Math.abs(full.x1 - full.x0) - 2 * (w + o.out)) < 1e-6, 'wall to wall');
  assert.equal(jetAt(A, o, T + FRONT.jetWarn + 2 * fly + o.hold + 0.1).state, 0);
  const race = new Race({ track: A, laps: 1, racers: [{ name: 'P1', shipId: 'kestrel', isPlayer: true }], seed: 1, handling: 'classic', mode: 'race', countdown: 0 }), r = race.racers[0];
  race.time = T + FRONT.jetWarn + fly + o.hold * 0.5; r.ship.pos.copy(A.pointAt(o.i, 0, o.y)); r.s = o.i * A.D; r.lx = 0; r.ly = o.y; r.ship.vel.copy(A.tan[o.i]).scale(150); const hull = r.ship.hull;
  frontHit(A, race, r); const v = r.ship.vel; assert.ok(Math.abs(v.dot(A.tan[o.i]) - 150 * FRONT.jetKeep) < 1e-6, 'slowed'); assert.ok(Math.abs(v.dot(A.bin[o.i]) + o.side * FRONT.jetPush) < 1e-6, 'shoved along with the water');
  assert.equal(r.ship.hull, hull - FRONT.jetHull); const before = v.clone(); frontHit(A, race, r); assert.ok(r.ship.vel.dist(before) < 1e-9 && r.ship.hull === hull - FRONT.jetHull, 'once per jet');
  const obs = []; frontObs(A, { time: race.time - 0.4 }, A.wrapIdx(o.i - 25), di => di / 150, obs); assert.ok(obs.length >= 4 && obs.every(b => b.y === o.y), 'the AI sees it coming, at its height');
});

test('the submarines are drawn on their collision spheres at every moment, inside a sub pen while their lane wraps round; the cargo submarines never enter the corridor', async () => {
  const { course } = await built(), subs = course.items.filter(it => it.tag === 'submarine'), lanes = A.traffic.filter(l => l.kind === 'sub'), cargo = course.items.filter(it => it.tag === 'cargo submarine');
  assert.equal(subs.length, lanes.length); assert.ok(cargo.length >= 4); let shown = 0; const loc = {}, S = ATLANTIS.SUB;
  for (let T = 0; T < 120; T += 0.7) { const race = { state: 'racing', time: T, racers: [], events: [], projectiles: [], laserActive: () => false };
    course.update(0.016, T, race, fxStub, camAt(ids('agora')[10]), null);
    lanes.forEach((l, k) => { const it = subs[k], xs = Array.from({ length: l.n }, (_, j) => A.trafficCarX(l, j, T)), mid = xs.reduce((a, b) => a + b, 0) / l.n;
      if (!it.visible) { assert.ok(Math.max(...xs) - Math.min(...xs) > (S.n - 1) * S.sp + 1 || Math.abs(mid) > A.w[l.i] + 55, 'hidden only in a pen'); return; } shown++;
      assert.ok(A.pointAt(l.i, mid, l.y).dist(it.pos) < 1e-6, 'on the middle of its spheres');
      const fwd = A.bin[l.i].clone().scale(l.dir), axis = new (A.pos[0].constructor)(0, 0, 1).applyQuat(it.quat); assert.ok(axis.dot(fwd) > 0.9999, 'along its row of spheres, nose first'); });
    for (const it of cargo) { const n = A.nearestIndex(it.pos); A.locate(it.pos, n, loc, 20); const i = loc.i; assert.ok(Math.abs(loc.y) > A.h[i] + 15 || Math.abs(loc.x) > A.w[i] + 60 || Math.abs(loc.along) > 30, `a cargo submarine near the corridor at ${i} (${loc.x.toFixed(0)}, ${loc.y.toFixed(0)})`); } }
  assert.ok(shown > 300, `${shown} submarine positions checked`);
});

test('Atlantis: two media: the sky above the sea; under it the water\'s light and fog, thick in the open sea, thin in the dry tubes', async () => {
  const { course } = await built(), race = { state: 'racing', time: 1, racers: [], events: [], projectiles: [], laserActive: () => false }, envAt = (i, x = 0, n = 200) => { for (let k = 0; k < n; k++) course.update(0.05, k * 0.05, race, fxStub, camAt(i, x, 0), null); return { ...course.env }; };
  const air = envAt(ids('start')[20], 0, 5), shaft = envAt(ids('shaft')[Math.floor(ids('shaft').length / 2)]), city = envAt(ids('agora')[20]), tube = envAt(ids('tube')[60]);
  assert.equal(air.sky, 'atmo'); assert.ok(air.fog < 0.0003, 'clear air over the sea');
  assert.ok(city.fog > 0.0025 && tube.fog < 0.0016 && shaft.fog < 0.0016, `fog: city ${city.fog}, tube ${tube.fog}, shaft ${shaft.fog}`);
  assert.ok(city.sunCol[0] < air.sunCol[0] * 0.3 && city.sunCol[2] > city.sunCol[0] * 2, 'the deep light blue: the red absorbed first');
  assert.ok(course.items.find(it => it.tag === 'water').visible && !course.items.find(it => it.tag === 'sky').visible, 'under water the open water round the camera, no sky');
});

test('Atlantis: AI fields finish full races in both handling modes, with few wrecks', () => {
  for (const handling of ['classic', 'relaxed']) for (const skill of [0.55, 0.95]) {
    const racers = AI_ROSTER.map((a, k) => ({ name: a.name, shipId: a.ship, skill: skill + k * 0.01 }));
    const race = new Race({ track: A, laps: 2, racers, seed: 7, handling, mode: 'race', countdown: 0 }); let wrecks = 0;
    for (let k = 0; k < 120 * 300 && race.state !== 'finished'; k++) { race.step(SIM_DT, null); for (const e of race.events) if (e.type === 'explode') wrecks++; race.events.length = 0; }
    assert.ok(race.racers.every(r => r.finished), `${handling} ${skill}: ${race.racers.filter(r => !r.finished).length} did not finish`);
    assert.ok(wrecks <= 10, `${handling} ${skill}: ${wrecks} wrecks in a field of six over two laps`);
  }
});

test('Atlantis collides where it is drawn (tests/v24-atlantis-audit.mjs)', () => {
  const out = execFileSync(process.execPath, [root + 'tests/v24-atlantis-audit.mjs'], { encoding: 'utf8', timeout: 600000 });
  assert.match(out, /PASS/);
});
