// GALACTIC RUSH V20 — the thirteenth course, Frontline (a planetary invasion): its course data (its sections, closed and
// smooth, ten checkpoints), its obstacles (each reaches into the corridor and leaves a passage, none near a checkpoint),
// its invasion zone (src/sim/front.js: artillery strikes, dropships and falling wreckage, each a function of the race
// clock, so a lap meets them differently every time and a race replays the same; a blast strikes a ship once, costs
// speed and hull, not under a shield; the AI sees them coming), its laser fences and drones, the other courses untouched
// by it, the tournament server keeping to the eight courses every live version knows, careers saved by V19 (which drops
// Frontline's per-course statistics) still accepted, AI fields finishing full races on it, and the collision audit
// (tests/v20-frontline-audit.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getTrack, TRACK_DEFS } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';
import { FRONT, shellAt, wreckAt, dropAt, frontSpheres, frontHit, frontObs } from '../src/sim/front.js';
import { AI_ROSTER, SIM_DT } from '../src/config.js';
import { ALL_TRACKS, createMapPicker } from '../server/maps.mjs';
import { loadConfig } from '../server/config.mjs';
import { checkCareer } from '../src/account/rules.js';
import { createProfile } from '../src/progress/profile.js';

const t = getTrack('frontline'), def = TRACK_DEFS.find(d => d.id === 'frontline'), F = t.front;
const sd = (a, b) => Math.abs(((a - b) % t.N + t.N * 1.5) % t.N - t.N / 2);

test('Frontline is the thirteenth course: a planetary invasion raced offline (quick race, championship, time trial), with its menu texts', () => {
  assert.equal(TRACK_DEFS.length, 17); assert.equal(TRACK_DEFS[12].id, 'frontline'); // V22 appended Halo of Vashti's new route, V23 Dune Expanse, V24 Atlantis, V25 the Battlecruiser
  assert.equal(def.name, 'Frontline'); assert.equal(def.theme, 'front'); assert.equal(def.offline, true); assert.ok(def.short && def.tagline.length > 40);
  assert.ok(createProfile(1).stats.byTrack.frontline, 'the career keeps statistics for it');
  assert.ok(t.length > 8200 && t.length < 8800, `lap length ${t.length.toFixed(0)} m`);
  for (const tag of ['start', 'base', 'breach', 'nomans', 'lz', 'wreck', 'ridge', 'citadel', 'descent', 'river', 'final']) assert.ok((t.tags.get(tag) || []).length > 20, `section ${tag}`);
  let lo = 1e9, hi = -1e9; for (let i = 0; i < t.N; i++) { lo = Math.min(lo, t.pos[i].y); hi = Math.max(hi, t.pos[i].y); }
  assert.ok(hi - lo > 140, `Gun Ridge and the citadel stand ${(hi - lo).toFixed(0)} m above the plain`);
});

test('Frontline: closed and continuous, smooth frames everywhere, ten checkpoints in order from the start line', () => {
  for (let i = 0; i < t.N; i++) { const j = t.wrapIdx(i + 1), d = t.pos[i].dist(t.pos[j]); assert.ok(Math.abs(d - t.D) < 0.05, `step ${i}: ${d}`);
    assert.ok(t.tan[i].dot(t.tan[j]) > 0.995, `tangent turns sharply at ${i}`); assert.ok(t.nrm[i].dot(t.nrm[j]) > 0.995, `frame rolls sharply at ${i}`); assert.ok(t.nrm[i].y > 0.8, `up stays up at ${i}`); }
  assert.equal(t.cpIdx.length, 10); assert.equal(t.cpIdx[0], 0); for (let k = 1; k < 10; k++) assert.ok(t.cpIdx[k] > t.cpIdx[k - 1]);
  assert.ok(t.pads.length >= 8 && t.cells.length >= 20, `${t.pads.length} boost rings, ${t.cells.length} energy cells`);
});

const solidAt = o => { if (o.type === 'sphere') return [[o.x, o.y, o.r]]; const pts = []; for (let f = -1.2; f <= 1.2; f += 0.05) pts.push(o.type === 'vbeam' ? [o.x, f * t.h[o.i], o.r] : [f * t.w[o.i], o.y, o.r]); return pts; };
test('Frontline: every obstacle reaches into the corridor, leaves a passage and keeps clear of the checkpoints', () => {
  const SHIP_R = 1.6, MARGIN = 2.5, KINDS = ['gantry', 'aamast', 'pylon', 'dronewreck', 'beacon', 'strut', 'periscope', 'crane', 'gridpylon', 'bridge', 'flak'];
  assert.deepEqual([...new Set(t.obstacles.map(o => o.kind))].sort(), [...KINDS].sort());
  assert.ok(t.obstacles.every(o => !o.move), 'the static obstacles stand still (what moves is the invasion zone)');
  for (const o of t.obstacles) {
    for (const c of t.cpIdx) assert.ok(sd(o.i, c) > 2, `${o.kind} at ${o.i} stands ${sd(o.i, c)} samples from the checkpoint at ${c}`);
    assert.ok(solidAt(o).some(([x, y, r]) => Math.abs(x) < t.w[o.i] + r && Math.abs(y) < t.h[o.i] + r), `${o.kind} at ${o.i} reaches into the corridor`);
    const near = t.obstacles.filter(p => sd(p.i, o.i) <= 2).flatMap(solidAt); let free = 0;
    for (let x = -t.w[o.i] + SHIP_R + 0.5; x <= t.w[o.i] - SHIP_R - 0.5; x += 1) for (let y = -t.h[o.i] + SHIP_R + 0.5; y <= t.h[o.i] - SHIP_R - 0.5; y += 1) if (near.every(([sx, sy, r]) => Math.hypot(x - sx, y - sy) > r + SHIP_R + MARGIN)) free++;
    assert.ok(free >= 200, `${o.kind} at ${o.i}: only ${free} m² of the cross-section is free`);
  }
});

test('the invasion zone: fifteen artillery sites, six falls of wreckage and three dropships, all in the corridor, none on a checkpoint (V22 adds strafing runs, crashing fighters and laser bolts: tests/v22.test.js)', () => {
  const art = F.shells.filter(o => o.strafe == null), fall = F.wrecks.filter(o => !o.crash);
  assert.equal(art.length, 15); assert.equal(fall.length, 6); assert.equal(F.drops.length, 3); assert.equal(F.all.length, 62);
  assert.deepEqual(F.all.map(([, o]) => o.id), [...Array(62).keys()], 'each has its own number');
  for (const [kind, o] of F.all.filter(([k, o]) => (k === 'shell' && o.strafe == null) || (k === 'wreck' && !o.crash) || k === 'drop')) {
    assert.ok(Math.abs(o.x) < t.w[o.i], `${kind} at ${o.i} lies inside the corridor's width`);
    for (const c of t.cpIdx) assert.ok(sd(o.i, c) > 2, `${kind} at ${o.i} is ${sd(o.i, c)} samples from the checkpoint at ${c}`);
    assert.ok(o.period > 5 && o.phase >= 0, `${kind} at ${o.i}: period ${o.period}`);
  }
  const inTag = (o, tag) => t.tags.get(tag).includes(o.i);
  assert.equal(art.filter(o => inTag(o, 'nomans')).length, 11, 'most strikes fall on no man\'s land');
  assert.ok(F.drops.every(o => inTag(o, 'lz')), 'the dropships land in the landing zone'); assert.ok(fall.every(o => inTag(o, 'wreck') || inTag(o, 'ridge')), 'wreckage falls on the crash site and Gun Ridge');
  assert.equal(t.lasers.length, 4); assert.ok(t.lasers.every(g => t.tags.get('citadel').includes(g.i)), 'the citadel\'s laser fences');
  assert.equal(t.traffic.length, 3); assert.ok(t.traffic.every(l => l.kind === 'drone' && t.tags.get('nomans').includes(l.i)), 'drones cross no man\'s land');
});

test('an artillery strike: the marker for 1.8 s, then a blast growing to its radius for 0.9 s, then quiet until its next shell', () => {
  const o = F.shells[3], t0 = o.period * 5 - o.phase; // a shell's cycle starts here
  assert.equal(shellAt(o, t0 + 0.01).state, 1); assert.ok(Math.abs(shellAt(o, t0 + 0.9).k - 0.5) < 1e-9);
  assert.equal(shellAt(o, t0 + FRONT.warn - 0.01).state, 1); const b = shellAt(o, t0 + FRONT.warn + 0.01); assert.equal(b.state, 2); assert.ok(b.rad > 0.4 * o.r && b.rad < 0.6 * o.r);
  assert.ok(Math.abs(shellAt(o, t0 + FRONT.warn + FRONT.blast * 0.6).rad - o.r) < 1e-9, 'full size');
  assert.equal(shellAt(o, t0 + FRONT.warn + FRONT.blast + 0.01).state, 0); assert.equal(shellAt(o, t0 + o.period - 0.01).state, 0); assert.equal(shellAt(o, t0 + o.period + 0.01).state, 1);
  assert.deepEqual(frontSpheres(t, 'shell', o, t0 + 1), [], 'the marker is not solid');
  const s = frontSpheres(t, 'shell', o, t0 + 2.2); assert.equal(s.length, 1); assert.equal(s[0].blast, true); assert.equal(s[0].x, o.x); assert.equal(s[0].y, o.y);
  assert.ok(o.y - o.r < -t.h[o.i] + 1, 'the shell lands on the floor');
});

test('wreckage falls from above the corridor to its floor and bursts there; a dropship comes down, sets down on the floor and lifts off again', () => {
  for (const o of F.wrecks) { const t0 = o.period * 3 - o.phase, h = t.h[o.i];
    const a = wreckAt(t, o, t0 + 0.001), m = wreckAt(t, o, t0 + o.fall * 0.7), z = wreckAt(t, o, t0 + o.fall + 0.1);
    assert.ok(a.state === 1 && a.y - o.r > h, 'it starts above the corridor'); assert.ok(m.state === 1 && m.y < a.y); assert.ok(z.state === 2 && Math.abs(z.y - (-h + 0.6 * o.r)) < 1e-9, 'it bursts on the floor');
    assert.ok(frontSpheres(t, 'wreck', o, t0 + o.fall * 0.7)[0].blast === false && frontSpheres(t, 'wreck', o, t0 + o.fall + 0.1)[0].blast === true);
    assert.equal(wreckAt(t, o, t0 + o.fall + FRONT.wreckBlast + 0.01).state, 0); }
  for (const o of F.drops) { const t0 = o.period * 2 - o.phase, h = t.h[o.i], R = Math.max(...o.parts.map(p => p.r));
    const top = dropAt(t, o, t0 + 0.001), mid = dropAt(t, o, t0 + o.down * 0.5), down = dropAt(t, o, t0 + o.down + 1), lift = dropAt(t, o, t0 + o.down + o.stay + o.up * 0.5), away = dropAt(t, o, t0 + o.down + o.stay + o.up + 0.1);
    assert.ok(top.state === 1 && top.y - R > h + 100, 'it comes from high above'); assert.ok(mid.state === 1 && mid.y < top.y);
    assert.ok(down.state === 2 && Math.abs(down.y - R - (-h + 0.4)) < 1e-9, 'its keel sets down 0.4 m above the floor'); assert.ok(lift.state === 3 && lift.y > down.y);
    assert.equal(away.state, 0); assert.deepEqual(frontSpheres(t, 'drop', o, t0 + o.down + o.stay + o.up + 0.1), [], 'away: nothing to hit');
    const sp = frontSpheres(t, 'drop', o, t0 + o.down + 1); assert.equal(sp.length, o.parts.length); assert.ok(sp.every(s => !s.blast));
    assert.ok(Math.abs(o.x) + R < t.w[o.i] && Math.abs(o.x) - R > -t.w[o.i] + 0.5 && t.w[o.i] - (Math.abs(o.x) + R) >= 0, 'landed, it fills one side and leaves the other'); }
});

test('the invasion zone is a function of the race clock: every lap meets it differently, a race replays the same', () => {
  const snap = time => F.all.map(([kind, o]) => JSON.stringify(frontSpheres(t, kind, o, time)));
  assert.deepEqual(snap(123.4), snap(123.4));
  let same = 0; for (let k = 0; k < 20; k++) { const a = snap(60 + k * 3.7), b = snap(60 + k * 3.7 + 55); if (JSON.stringify(a) === JSON.stringify(b)) same++; }
  assert.ok(same <= 2, `${same} of 20 moments a lap (55 s) later look the same`);
  // two races with the same seed and inputs end identically
  const run = () => { const racers = AI_ROSTER.slice(0, 4).map((a, k) => ({ name: a.name, shipId: a.ship, skill: 0.7 + k * 0.05 }));
    const race = new Race({ track: t, laps: 1, racers, seed: 3, handling: 'classic', mode: 'race', countdown: 0 }); let blasts = 0;
    for (let k = 0; k < 120 * 90; k++) { race.step(SIM_DT, null); for (const e of race.events) if (e.type === 'blast') blasts++; race.events.length = 0; }
    return { blasts, end: race.racers.map(r => [r.s.toFixed(6), r.ship.hull.toFixed(6), r.ship.pos.x.toFixed(6)]) }; };
  assert.deepEqual(run(), run());
});

test('a blast strikes a ship once: it is thrown out, loses speed and 10 hull (none under a shield), and the next shell strikes again', () => {
  const race = new Race({ track: t, laps: 1, racers: [{ name: 'P1', shipId: 'kestrel', isPlayer: true }], seed: 1, handling: 'classic', mode: 'race', countdown: 0 });
  const r = race.racers[0], o = F.shells[5], t0 = o.period * 4 - o.phase + FRONT.warn + FRONT.blast * 0.5;
  const place = time => { race.time = time; race.events.length = 0; t.pointAt(o.i, o.x + 1, o.y + 1, r.ship.pos); r.s = o.i * t.D; r.ship.vel.set(t.tan[o.i].x * 100, t.tan[o.i].y * 100, t.tan[o.i].z * 100); };
  place(t0); const hull = r.ship.hull; frontHit(t, race, r);
  assert.equal(race.events.filter(e => e.type === 'blast').length, 1); assert.equal(race.events[0].kind, 'shell'); assert.equal(race.events[0].r, r);
  assert.ok(Math.abs(r.ship.hull - (hull - FRONT.hull)) < 1e-9, `hull ${hull} → ${r.ship.hull}`); assert.ok(r.ship.vel.len() < 100 * FRONT.keep + 1e-6 + 5, `speed ${r.ship.vel.len().toFixed(1)}`);
  const c = t.pointAt(o.i, o.x, o.y); assert.ok(r.ship.pos.dist(c) >= shellAt(o, t0).rad - 1e-6, 'thrown out of the fireball'); assert.ok(race.events[0].pos.dist(c) < 1e-9, 'the event names the blast\'s centre');
  place(t0 + 0.1); const h2 = r.ship.hull; frontHit(t, race, r); assert.equal(race.events.filter(e => e.type === 'blast').length, 0, 'the same blast strikes once'); assert.equal(r.ship.hull, h2);
  place(t0 + o.period); const h3 = r.ship.hull; frontHit(t, race, r); assert.equal(race.events.filter(e => e.type === 'blast').length, 1, 'the next shell strikes again'); assert.ok(r.ship.hull < h3);
  place(t0 + 2 * o.period); r.ship.shield = 3; const h4 = r.ship.hull; frontHit(t, race, r); assert.equal(r.ship.hull, h4, 'a shield keeps the hull'); assert.equal(race.events.filter(e => e.type === 'blast').length, 1);
  // a landed dropship is solid, but no blast
  const d = F.drops[0], td = d.period * 3 - d.phase + d.down + 1, st = dropAt(t, d, td); race.time = td; race.events.length = 0; r.ship.shield = 0;
  t.pointAt(d.i, d.x, st.y + 1, r.ship.pos); r.s = d.i * t.D; const hd = r.ship.hull; frontHit(t, race, r);
  assert.equal(race.events.filter(e => e.type === 'blast').length, 0); assert.ok(r.ship.pos.dist(t.pointAt(d.i, d.x, st.y)) >= d.parts[1].r - 1e-6, 'pushed out of the hull'); assert.ok(r.ship.hull <= hd);
  // the marker before the shell lands is harmless
  race.time = o.period * 6 - o.phase + 1; race.events.length = 0; t.pointAt(o.i, o.x, o.y, r.ship.pos); r.s = o.i * t.D; const p0 = r.ship.pos.clone(); frontHit(t, race, r); assert.ok(r.ship.pos.dist(p0) < 1e-9 && !race.events.length);
});

test('the AI sees the invasion zone coming: a shell about to land and a dropship coming down are obstacles where they will be', () => {
  const o = F.shells[0], obs = [], i0 = t.wrapIdx(o.i - 25), di = t.deltaS(i0 * t.D, o.i * t.D), race = { time: 0 };
  const cyc = o.period * 7 - o.phase; race.time = cyc + FRONT.warn - di / 150; frontObs(t, race, i0, d => d / 150, obs); // it lands as the pilot gets there
  assert.ok(obs.some(b => b.i === o.i && b.r === o.r + 2 && b.x === o.x), 'the shell\'s blast is avoided');
  obs.length = 0; race.time = cyc + FRONT.warn + FRONT.blast + 0.5 - di / 150; frontObs(t, race, i0, d => d / 150, obs); assert.ok(!obs.some(b => b.i === o.i), 'quiet again by then: nothing to avoid');
  const d = F.drops[1], j0 = t.wrapIdx(d.i - 30), dj = t.deltaS(j0 * t.D, d.i * t.D); obs.length = 0; race.time = d.period * 2 - d.phase + d.down + 1 - dj / 150; frontObs(t, race, j0, x => x / 150, obs);
  assert.equal(obs.filter(b => b.i === d.i).length, d.parts.length, 'a landed dropship is three obstacles');
});

test('Frontline\'s invasion zone leaves every other course alone (V23: Halo of Vashti\'s battle and Dune Expanse\'s sandworm use it too; V24: Atlantis\'s flood jets)', () => {
  for (const d of TRACK_DEFS) { if (['frontline', 'vashti', 'dune2', 'atlantis2', 'cruiser'].includes(d.id)) continue; const o = getTrack(d.id); assert.equal(o.front, undefined, d.id);
    const race = new Race({ track: o, laps: 1, racers: [{ name: 'A', shipId: 'kestrel', skill: 0.8 }], seed: 1, handling: 'classic', mode: 'race', countdown: 0 }); assert.equal(race.front, null, d.id); }
});

test('the tournament server keeps to the eight courses every live version knows for a field with an older game (Eden Prime, Cryost, Skyreach, Ascension and Frontline are offline; V23 races them online among V23 games)', () => {
  assert.equal(ALL_TRACKS.length, 8); for (const id of ['frontline', 'ascension', 'skyreach', 'cryost', 'eden']) assert.ok(!ALL_TRACKS.includes(id), id);
  const picker = createMapPicker({ rng: n => n - 1 }); const seen = new Set(); let ex = [];
  for (let k = 0; k < 40; k++) { const id = picker.pick(ex); seen.add(id); ex = ex.length >= 7 ? [] : [...ex, id]; }
  assert.ok(!seen.has('frontline')); assert.equal(seen.size, 8);
  const lc = loadConfig({ ELIGIBLE_TRACKS: 'frontline,canopy', TOKEN_SECRET: 'x'.repeat(40) }), cfg = lc.cfg || lc; assert.deepEqual(cfg.eligibleTracks, ['frontline', 'canopy'], 'V23: a configured course is eligible'); { const pk = createMapPicker({ eligible: cfg.eligibleTracks, rng: n => 0 }); for (let k = 0; k < 5; k++) assert.equal(pk.pick([]), 'canopy', 'but a field with an older game (the default) never races it'); assert.equal(createMapPicker({ eligible: cfg.eligibleTracks, rng: n => 0 }).pick([], cfg.eligibleTracks), 'frontline', 'a field of V23 games may'); }
});

test('a career saved by V19 (it drops Frontline\'s statistics but keeps the totals) is accepted', () => {
  const p = createProfile(1);
  const race = (track, mode) => { p.stats.races++; p.stats.byMode[mode].races++; if (mode !== 'trial') p.stats.byDiff.pro.races++; p.stats.byTrack[track].races++; };
  race('frontline', 'quick'); race('frontline', 'trial'); race('ascension', 'quick'); race('foundry', 'quick');
  assert.ok(checkCareer(JSON.parse(JSON.stringify(p))).ok, 'as V20 saves it');
  const v19 = JSON.parse(JSON.stringify(p)); delete v19.stats.byTrack.frontline; // V19 knows twelve courses
  const r = checkCareer(v19); assert.ok(r.ok, r.problems.join('; ')); assert.equal(r.profile.stats.races, 4); assert.equal(r.profile.stats.byTrack.frontline.races, 0);
});

test('Frontline: AI fields finish full races in both handling modes, with few wrecks', () => {
  for (const handling of ['classic', 'relaxed']) for (const skill of [0.55, 0.95]) {
    const racers = AI_ROSTER.map((a, k) => ({ name: a.name, shipId: a.ship, skill: skill + k * 0.01 }));
    const race = new Race({ track: t, laps: 2, racers, seed: 7, handling, mode: 'race', countdown: 0 }); let wrecks = 0;
    for (let k = 0; k < 120 * 300 && race.state !== 'finished'; k++) { race.step(SIM_DT, null); for (const e of race.events) if (e.type === 'explode') wrecks++; race.events.length = 0; }
    assert.ok(race.racers.every(r => r.finished), `${handling} ${skill}: ${race.racers.filter(r => !r.finished).length} did not finish`);
    assert.ok(wrecks <= 10, `${handling} ${skill}: ${wrecks} wrecks in a field of six over two laps`);
  }
});

test('Frontline collides where it is drawn: no solid scenery in the corridor but its obstacles, every obstacle and moving hazard drawn where it collides, troops and fleets out of the corridor', () => {
  const out = execFileSync(process.execPath, [fileURLToPath(new URL('./v20-frontline-audit.mjs', import.meta.url))], { encoding: 'utf8', maxBuffer: 1 << 24 });
  assert.match(out, /collision audit passed/, out);
});
