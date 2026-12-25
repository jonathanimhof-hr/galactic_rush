// GALACTICUS V28 — two special races and Frontline's ground:
//   Paradox (the anomaly zone) and Hyperdrive (the hyperspace tunnel): each one course raced once from its start to its
//     finish (no laps), in its own mode 'special' (Race → Special race), not in the championship, the time trials, the
//     online lists or the menu's background races (src/sim/tracks-v28.js, src/sim/special.js);
//   Frontline: no ground inside the corridor any more (the near ground lowered where it stood over the floor, the land
//     out to the horizon left out under the near ground: as V25 did on Dune Expanse).
// Everything else on every course is checked unchanged against V27 by tests/v28-scenes.mjs (needs V27's tree).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { getTrack, TRACK_DEFS, SOLO_DEFS, SPECIAL_DEFS, ALL_DEFS } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';
import { AI_ROSTER, SIM_DT, CHAMPIONSHIP } from '../src/config.js';
import { Vec3 } from '../src/math.js';
import { ALL_TRACKS, ONLINE_TRACKS } from '../server/maps.mjs';
import { Progression } from '../src/progress/index.js';
import { MemoryStorage } from '../src/progress/store.js';
import { cleanRecords, recordKey, minLap } from '../src/account/rules.js';
import { specialRaceReward, singleRaceReward } from '../src/progress/rewards.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const SP = ['paradox', 'hyperdrive'];
const fake = () => new Proxy(function () {}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : fake(), apply: () => fake() });
globalThis.document = globalThis.document || { createElement: () => ({ width: 256, height: 256, getContext: () => fake() }) };
const mockGfx = () => new Proxy({ P: {}, cfg: {}, w: 960, h: 540, post: {}, mesh: (g, n = 0) => ({ count: g.idx.length, geo: g, inst: n }), texture: () => ({}), dataTexture: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => ({ u: {} })) });
const built = async id => { await import(pathToFileURL(root + 'src/render/courses/all.js')); const { buildCourse } = await import(pathToFileURL(root + 'src/render/courses/index.js')); return buildCourse(mockGfx(), getTrack(id)); };
const verts = function* (it) { const P = it.mesh.geo.pos, s = typeof it.scale === 'number' ? it.scale : 1, v = new Vec3();
  for (let k = 0; k < P.length; k += 3) { v.set(P[k] * s, P[k + 1] * s, P[k + 2] * s); if (it.quat) v.applyQuat(it.quat); if (it.pos) v.add(it.pos); yield v; } };
const nearest = (t, p) => { let b = 0, bd = Infinity; for (let i = 0; i < t.N; i += 2) { const q = t.pos[i], d = (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
const race = (id, o = {}) => { const t = getTrack(id), racers = AI_ROSTER.map((a, k) => ({ name: a.name, shipId: a.ship, skill: (o.skill ?? 0.9) + k * 0.01 }));
  return { t, r: new Race({ track: t, laps: o.laps ?? 1, racers, seed: o.seed ?? 7, handling: o.handling ?? 'classic', mode: 'race', countdown: 0 }) }; };

// ------------------------------------------------------------------------------------------------ the special races
test('two special courses, raced only as special races: not in the championship, the time trials, the background races or online', () => {
  assert.deepEqual(SPECIAL_DEFS.map(d => d.id), SP);
  for (const id of SP) {
    assert.ok(!TRACK_DEFS.some(d => d.id === id) && !SOLO_DEFS.some(d => d.id === id), `${id} is not one of the sixteen courses`);
    assert.ok(!ALL_TRACKS.includes(id) && !ONLINE_TRACKS.includes(id), `${id} is not raced online`);
    assert.ok(!CHAMPIONSHIP.includes(id));
    assert.ok(ALL_DEFS.some(d => d.id === id), `${id} has its records and statistics with the rest`);
    const d = SPECIAL_DEFS.find(q => q.id === id); assert.ok(d.special && d.pay > 0 && d.sprint && d.tagline);
  }
  assert.equal(SOLO_DEFS.length, 16, 'the sixteen courses of the menus, as in V27'); assert.equal(TRACK_DEFS.length, 17, 'and the old Halo kept for online games, as in V27');
  const ui = readFileSync(root + 'src/ui.js', 'utf8'), main = readFileSync(root + 'src/main.js', 'utf8');
  assert.match(ui, /data-act="special" data-arg="\$\{d\.id\}"/, 'the Special race section lists the courses');
  assert.match(main, /case 'special':/, 'and starts them');
  assert.match(main, /o\.mode === 'special' \? 1 : o\.laps/, 'one lap: start to finish');
});

test('a sprint: the race from the start line to the finish, the run-out and the approach drawn, the way back hidden far below', () => {
  for (const id of SP) {
    const t = getTrack(id), S = t.sprint;
    assert.ok(S && S.F > 1000 && S.end > S.F && S.approach0 > S.end, id);
    for (let i = 0; i < t.N; i++) assert.equal(!!S.hidden[i], i > S.end && i < S.approach0, `${id}: sample ${i}`);
    for (const i of t.cpIdx) assert.ok(i >= 0 && i < S.F, `${id}: checkpoint ${i} in the race`);
    assert.equal(t.cpIdx[0], 0);
    let low = Infinity; for (let i = S.end + 400; i < S.approach0 - 400; i++) low = Math.min(low, t.pos[i].y);
    assert.ok(low < -2000, `${id}: the way back runs ${low.toFixed(0)} m deep`);
    assert.ok(Math.abs(S.dist - S.F * t.D) < 1e-6 && S.dist > 9000 && S.dist < 18000, `${id}: ${(S.dist / 1000).toFixed(2)} km`);
  }
  const P = getTrack('paradox').sprint;
  assert.deepEqual(P.zoneNames, ['dusk', 'void', 'mirror', 'dusk']);
  const t = getTrack('paradox'), first = tag => t.tags.get(tag)[0];
  assert.equal(P.zones[first('start')], 0); assert.equal(P.zones[first('gateA')], 1); assert.equal(P.zones[first('gateB')], 2); assert.equal(P.zones[first('gateC')], 3); assert.equal(P.zones[P.approach0], 0);
  // flown upside down over the hanging land, a full roll through the twist, straight down the drop
  const inv = t.tags.get('inverted'); assert.ok(inv.every(i => t.nrm[i].y < -0.99), 'the inverted section');
  assert.ok(t.tags.get('drop').some(i => t.tan[i].y < -0.99), 'the drop shaft');
});

test('a sprint race: all five rivals finish at the finish line, nobody flies the hidden way back', () => {
  for (const id of SP) {
    const { t, r } = race(id); let hidden = 0;
    for (let k = 0; k < 240 / SIM_DT && !r.racers.every(x => x.finished); k++) { r.step(SIM_DT, null); r.events.length = 0; for (const x of r.racers) if (!x.finished && t.sprint.hidden[x.ti]) hidden++; }
    const fin = r.racers.filter(x => x.finished);
    assert.equal(fin.length, 5, `${id}: ${fin.length} of 5 finished`);
    assert.equal(hidden, 0, `${id}: steps on the hidden way before the finish`);
    const times = fin.map(x => x.finishTime).sort((a, b) => a - b); assert.ok(times[0] > 20 && times[4] < 200, `${id}: ${times.map(x => x.toFixed(1)).join(' ')}`);
  }
});

test('the menu\'s background race on a sprint (laps > 1): a racer past the finish is put back on the grid', () => {
  const { t, r } = race('hyperdrive', { laps: 3 }); let back = 0;
  const prev = r.racers.map(x => x.ti);
  for (let k = 0; k < 200 / SIM_DT; k++) { r.step(SIM_DT, null); r.events.length = 0;
    r.racers.forEach((x, j) => { if (prev[j] > t.sprint.F - 200 && prev[j] <= t.sprint.end && (x.ti >= t.sprint.approach0 || x.ti < 200)) back++; assert.ok(!t.sprint.hidden[x.ti], 'never on the hidden way'); prev[j] = x.ti; });
    if (back >= 3) break; }
  assert.ok(back >= 3, `${back} racers taken back to the grid`);
});

test('Hyperdrive: through the gate ring the field is catapulted far past top speed, and brought back at the exit', () => {
  const t = getTrack('hyperdrive'), h = t.tags.get('hyper');
  assert.equal(t.hyperK, 4.2); assert.equal(t.hyper[h[0]], 1); assert.equal(t.hyper[0], 1);
  assert.ok(Math.abs(t.hyper[h[Math.floor(h.length / 2)]] - 4.2) < 1e-6);
  const { r } = race('hyperdrive', { skill: 0.95 }); let rail = 0, hyper = 0;
  for (let k = 0; k < 120 / SIM_DT && !r.racers.every(x => x.finished); k++) { r.step(SIM_DT, null); r.events.length = 0;
    for (const x of r.racers) { const v = x.ship.vel.len(); if (x.ti < h[0]) rail = Math.max(rail, v); else if (t.hyper[x.ti] > 4) hyper = Math.max(hyper, v); } }
  assert.ok(hyper > rail * 2, `top speed ${(rail * 3.6).toFixed(0)} km/h on the rail, ${(hyper * 3.6).toFixed(0)} km/h in hyperspace`);
  // a lower bound on a race's time for the accounts' checks counts the hyper section as flown at its top multiple
  const L = t.checkLength; assert.ok(L < t.sprint.dist && Math.abs(L - (t.sprint.dist - h.length * t.D + h.length * t.D / 4.2)) < 1e-6);
  const issues = [], key = recordKey('hyperdrive', 'classic'), lengthOf = id => { const q = getTrack(id); return q.checkLength ?? q.length; };
  assert.ok(cleanRecords({ [key]: { lap: 41.2, ship: 'kestrel' } }, lengthOf, issues)[key], 'a real time is kept');
  assert.ok(!cleanRecords({ [key]: { lap: minLap(L) - 1, ship: 'kestrel' } }, lengthOf, issues)[key], 'an impossible one dropped');
  const server = readFileSync(root + 'server/account/players.mjs', 'utf8'); assert.match(server, /t\.checkLength \?\? t\.length/, 'the server measures it the same way');
});

test('a special race pays as a single race scaled by the course\'s factor, in its own mode', () => {
  let clock = 1_700_000_000_000; const P = new Progression(new MemoryStorage(), { now: () => (clock += 1000) });
  const run = o => P.completeRace({ finished: true, raceId: P.newRaceId(), mode: 'special', track: 'paradox', diff: 'pro', laps: 1, ship: 'kestrel', place: 1, field: 6, time: 70, ...o });
  const a = run(); assert.ok(a.ok, JSON.stringify(a));
  const exp = specialRaceReward({ diff: 'pro', pay: SPECIAL_DEFS[0].pay, place: 1 }); assert.ok(exp.credits > 0);
  assert.ok(exp.credits < singleRaceReward({ diff: 'pro', laps: 3, place: 1 }).credits, 'one run of 10 km pays less than a three-lap race');
  assert.equal(P.p.stats.byMode.special.races, 1); assert.equal(P.p.stats.byTrack.paradox.races, 1);
  assert.equal(run({ mode: 'quick' }).code, 'bad-race', 'a special course is not a quick race');
  assert.equal(run({ track: 'foundry' }).code, 'bad-race', 'a quick-race course is not a special race');
});

// ------------------------------------------------------------------------------------------------ the scenery
async function clearOfCorridor(id, solid) {
  const t = getTrack(id), c = await built(id), loc = {}; let n = 0, inside = 0, hint = 0; const ex = [];
  for (const it of c.items) { if (!solid(it) || !it.mesh || !it.mesh.geo) continue; let first = true;
    for (const v of verts(it)) { if (first) { hint = nearest(t, v); first = false; } t.locate(v, hint, loc, 40); hint = loc.i; if (t.sprint.hidden[loc.i]) continue; n++;
      if (Math.abs(loc.x) < t.w[loc.i] - 0.05 && Math.abs(loc.y) < t.h[loc.i] - 0.05 && Math.abs(loc.along) < t.D) { inside++; if (ex.length < 5) ex.push(`${it.tag}@${loc.i}`); } } }
  return { c, t, n, inside, ex };
}
test('Paradox: its scenery stands clear of the corridor; its shards and cubes are drawn on their collision spheres', async () => {
  const SOLID = new Set(['gate', 'portal', 'twist', 'tower', 'stairs', 'moon gate', 'hanging land', 'hanging rock', 'plain', 'plain rock', 'finish', 'mirror world', 'reflection', 'monolith', 'giant ring']);
  const { c, t, n, inside, ex } = await clearOfCorridor('paradox', it => SOLID.has(it.tag));
  assert.ok(n > 300000, `${n} vertices`); assert.equal(inside, 0, ex.join(', '));
  for (const o of t.obstacles) { const its = c.items.filter(it => it.pos === o.p); assert.ok(its.length >= 1, `obstacle ${o.kind} at ${o.i} drawn`);
    for (const it of its) for (const v of verts(it)) assert.ok(v.dist(o.p) <= o.r * 1.06 + 1e-6, `${o.kind}: drawn ${(v.dist(o.p) - o.r).toFixed(2)} m outside its sphere`); }
  // the three worlds, the gates between them, the land hanging over the inverted section
  for (const tag of ['gate', 'membrane', 'hanging land', 'falls', 'stairs', 'twist', 'tower', 'lake', 'reflection', 'abyss', 'plain']) assert.ok(c.items.some(it => it.tag === tag), tag);
  assert.ok(c.W && Object.keys(c.W.presets).join() === 'dusk,void,mirror');
});
test('Hyperdrive: the rails, the stations, the gate rings, the tunnel and the finish stand clear of the corridor', async () => {
  const SOLID = new Set(['rail', 'ring', 'station', 'tunnel', 'finish']);
  const { n, inside, ex, c } = await clearOfCorridor('hyperdrive', it => SOLID.has(it.tag) && it.prog !== 'c25glow' && it.blend !== 'add');
  assert.ok(n > 100000, `${n} vertices`); assert.equal(inside, 0, ex.join(', '));
  assert.ok(c.W && Object.keys(c.W.presets).join() === 'origin,dest');
});

// ------------------------------------------------------------------------------------------------ Frontline
test('Frontline: no ground in the corridor (the near ground and the land out to the horizon, sampled every half metre)', () => {
  const out = execFileSync(process.execPath, ['--max-old-space-size=6000', root + 'tests/v28-frontline-ground-audit.mjs'], { encoding: 'utf8', timeout: 1500000 }); assert.match(out, /PASS/);
});

// ------------------------------------------------------------------------------------------------ the release
test('V28 beside V27: its own saves, title and files; V27 kept byte for byte under /v27/', () => {
  const build = readFileSync(root + 'build.mjs', 'utf8'), keys = readFileSync(root + 'src/savekeys.js', 'utf8'), pages = readFileSync(root + '.github/workflows/pages.yml', 'utf8');
  assert.match(build, /Galacticus V28/); assert.match(build, /galacticus-v28\.html/);
  assert.match(keys, /galactic-rush\.v28/); assert.match(readFileSync(root + 'src/input.js', 'utf8'), /'galactic-rush\.v28'/);
  assert.match(pages, /dist\/site-v27/);
  const h = f => createHash('sha256').update(readFileSync(root + f)).digest('hex').slice(0, 16);
  assert.equal(h('dist/site-v27/index.html'), 'eed2eaa5cf250857'); assert.equal(h('dist/site-v27/config.js'), '60d01698b36777d7');
});
