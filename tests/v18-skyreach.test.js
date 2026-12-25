// GALACTIC RUSH V18 — the eleventh course, Skyreach: its course data (its sections, the heights it spans, closed and
// smooth), its obstacles (each reaches into the corridor and leaves a passage, none near a checkpoint), the fall over its
// leaps (where it acts, how a falling ship sinks, the islands catching it, a wreck or a respawn ending it, the AI aiming
// above the drop), the other courses untouched by it, the tournament server keeping to the eight courses every live
// version knows, careers saved by V17 (which drops Skyreach's per-course statistics) still accepted, AI fields finishing
// full races on it, and the collision audit (tests/v18-skyreach-audit.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getTrack, TRACK_DEFS } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';
import { SKY, skyFall, skyAim } from '../src/sim/sky.js';
import { AI_ROSTER, SIM_DT } from '../src/config.js';
import { ALL_TRACKS, createMapPicker } from '../server/maps.mjs';
import { loadConfig } from '../server/config.mjs';
import { checkCareer } from '../src/account/rules.js';
import { createProfile } from '../src/progress/profile.js';

const t = getTrack('skyreach'), def = TRACK_DEFS.find(d => d.id === 'skyreach');

test('Skyreach is the eleventh course: floating islands raced offline (quick race, championship, time trial), with its menu texts', () => {
  assert.ok(TRACK_DEFS.length >= 11); assert.equal(TRACK_DEFS[10].id, 'skyreach'); // V19 appends Ascension after it
  assert.equal(def.name, 'Skyreach'); assert.equal(def.theme, 'sky'); assert.equal(def.offline, true); assert.ok(def.short && def.tagline.length > 40);
  assert.ok(createProfile(1).stats.byTrack.skyreach, 'the career keeps statistics for it');
  assert.ok(t.length > 10300 && t.length < 10900, `lap length ${t.length.toFixed(0)} m (V20: the steeper drops lengthen it)`);
  for (const tag of ['start', 'meadow', 'leap1', 'jungle', 'plunge', 'under', 'stone', 'spiral', 'alpine', 'leap2', 'mesa', 'drop', 'clouds', 'rise', 'final']) assert.ok((t.tags.get(tag) || []).length > 10, `section ${tag}`);
});

test('Skyreach spans heights of more than 900 m (V20): from the highland isle down to the cloud sea, abrupt drops and steep climbs', () => {
  let lo = 1e9, hi = -1e9; for (let i = 0; i < t.N; i++) { lo = Math.min(lo, t.pos[i].y); hi = Math.max(hi, t.pos[i].y); }
  assert.ok(hi - lo > 900, `course from ${lo.toFixed(0)} to ${hi.toFixed(0)} m`);
  let down = 0; for (let i = 0; i < t.N; i++) down = Math.max(down, -Math.asin(t.tan[i].y) * 180 / Math.PI); assert.ok(down > 45, `steepest descent ${down.toFixed(1)}°`);
  const y = tag => { const a = t.tags.get(tag); return [t.pos[a[0]].y, t.pos[a[a.length - 1]].y]; };
  assert.ok(y('drop')[0] - y('drop')[1] > 800, 'the long drop off the mesa'); assert.ok(y('plunge')[0] - y('under')[1] > 280, 'the dive off the rainforest island'); assert.ok(y('spiral')[1] - y('spiral')[0] > 600, 'the climb round the Spindle');
  assert.ok(y('leap1')[0] > y('leap1')[1] + 20 && y('leap2')[0] > y('leap2')[1] + 20, 'both leaps land lower than they start');
});

test('Skyreach: closed and continuous, smooth frames everywhere, ten checkpoints in order from the start line', () => {
  for (let i = 0; i < t.N; i++) { const j = t.wrapIdx(i + 1), d = t.pos[i].dist(t.pos[j]); assert.ok(Math.abs(d - t.D) < 0.05, `step ${i}: ${d}`);
    assert.ok(t.tan[i].dot(t.tan[j]) > 0.995, `tangent turns sharply at ${i}`); assert.ok(t.nrm[i].dot(t.nrm[j]) > 0.995, `frame rolls sharply at ${i}`); assert.ok(t.nrm[i].y > 0.6, `no loops: up stays up at ${i}`); }
  assert.equal(t.cpIdx.length, 10); assert.equal(t.cpIdx[0], 0); for (let k = 1; k < 10; k++) assert.ok(t.cpIdx[k] > t.cpIdx[k - 1]);
  assert.ok(t.pads.length >= 8 && t.cells.length >= 20, `${t.pads.length} boost rings, ${t.cells.length} energy cells`);
});

// where an obstacle is solid in the cross-section of its own sample: [x, y, r]
const solidAt = o => { if (o.type === 'sphere') return [[o.x, o.y, o.r]]; const pts = []; for (let f = -1.2; f <= 1.2; f += 0.05) pts.push(o.type === 'vbeam' ? [o.x, f * t.h[o.i], o.r] : [f * t.w[o.i], o.y, o.r]); return pts; };
test('Skyreach: every obstacle reaches into the corridor, leaves a passage and keeps clear of the checkpoints', () => {
  const SHIP_R = 1.6, MARGIN = 2.5, KINDS = ['crane', 'menhir', 'trunk', 'log', 'needle', 'root', 'rockbridge', 'pine', 'erratic', 'shard', 'hoodoo', 'arch', 'mooring', 'light'];
  assert.deepEqual([...new Set(t.obstacles.map(o => o.kind))].sort(), [...KINDS].sort());
  assert.ok(t.obstacles.every(o => !o.move), 'nothing moves');
  const sd = (a, b) => Math.abs(((a - b) % t.N + t.N * 1.5) % t.N - t.N / 2);
  for (const o of t.obstacles) {
    for (const c of t.cpIdx) assert.ok(sd(o.i, c) > 2, `${o.kind} at ${o.i} stands ${sd(o.i, c)} samples from the checkpoint at ${c}`);
    assert.ok(solidAt(o).some(([x, y, r]) => Math.abs(x) < t.w[o.i] + r && Math.abs(y) < t.h[o.i] + r), `${o.kind} at ${o.i} reaches into the corridor`);
    const near = t.obstacles.filter(p => sd(p.i, o.i) <= 2).flatMap(solidAt); let free = 0;
    for (let x = -t.w[o.i] + SHIP_R + 0.5; x <= t.w[o.i] - SHIP_R - 0.5; x += 1) for (let y = -t.h[o.i] + SHIP_R + 0.5; y <= t.h[o.i] - SHIP_R - 0.5; y += 1) if (near.every(([sx, sy, r]) => Math.hypot(x - sx, y - sy) > r + SHIP_R + MARGIN)) free++;
    assert.ok(free >= 200, `${o.kind} at ${o.i}: only ${free} m² of the cross-section is free`);
  }
  const er = t.obstacles.find(o => o.kind === 'erratic'); assert.ok(er.y - er.r < -t.h[er.i] + 0.01, 'the erratic boulder rests on the ground (the corridor\'s floor)');
});

test('Skyreach: the fall acts over the two leaps only, ramped in and out at their ends', () => {
  const f = t.sky.fall, leap = new Set([...t.tags.get('leap1'), ...t.tags.get('leap2')]);
  for (let i = 0; i < t.N; i++) { if (!leap.has(i)) assert.equal(f[i], 0, `no fall at ${i}`); else assert.ok(f[i] >= 0 && f[i] <= 1); }
  for (const tag of ['leap1', 'leap2']) { const a = t.tags.get(tag), mid = a.slice(Math.ceil(SKY.ramp / t.D), a.length - Math.ceil(SKY.ramp / t.D));
    assert.ok(mid.length > 40 && mid.every(i => f[i] === 1), `${tag}: full fall over its middle`); assert.ok(f[a[0]] < 0.01 && f[a[a.length - 1]] < 0.01, `${tag}: ramped at its ends`); }
  assert.deepEqual(t.sky.leaps.map(l => l.tag), ['leap1', 'leap2']);
});

test('Skyreach: over a leap a ship falls faster and faster; an island catches it; a wreck or a respawn ends the fall', () => {
  const race = new Race({ track: t, laps: 1, racers: [{ name: 'P1', shipId: 'kestrel', isPlayer: true }], countdown: 0, seed: 3 }), r = race.racers[0], a = t.tags.get('leap1'), i = a[Math.floor(a.length / 2)];
  r.ti = i; t.pointAt(i, 0, 0, r.ship.pos); const y0 = r.ship.pos.y, vel = r.ship.vel.clone();
  for (let k = 0; k < 120; k++) skyFall(t, race, r, SIM_DT); // one second over the gap
  assert.ok(Math.abs(r.fallV - SKY.g) < 1e-6, `fall speed after one second: ${r.fallV}`);
  assert.ok(Math.abs(y0 - r.ship.pos.y - 0.5 * SKY.g) < 0.2, `fallen ${(y0 - r.ship.pos.y).toFixed(2)} m in one second`);
  assert.ok(r.ship.vel.dist(vel) < 1e-9, 'the fall moves the ship, not its velocity');
  r.ti = t.tags.get('jungle')[60]; for (let k = 0; k < 60; k++) skyFall(t, race, r, SIM_DT); assert.ok(r.fallV < SKY.g * 0.05, `caught by the island: ${r.fallV}`);
  r.ti = i; for (let k = 0; k < 60; k++) skyFall(t, race, r, SIM_DT); assert.ok(r.fallV > 5); r.wrecked = true; skyFall(t, race, r, SIM_DT); assert.equal(r.fallV, 0, 'a wreck ends the fall');
  r.wrecked = false; for (let k = 0; k < 60; k++) skyFall(t, race, r, SIM_DT); assert.ok(r.fallV > 5); r.resp = (r.resp || 0) + 1; skyFall(t, race, r, SIM_DT); assert.ok(r.fallV < 0.5, 'a respawn ends it');
  // the AI aims above its aim point by the drop it will meet on the way
  r.fallV = 0; t.pointAt(i - 30, 0, 0, r.ship.pos); r.ship.vel.copy(t.tan[i]).scale(150); assert.ok(skyAim(t, r, i, r.ship) > 0.5, 'aims above the drop over the gap');
  const j = t.tags.get('mesa')[80]; t.pointAt(j - 20, 0, 0, r.ship.pos); assert.equal(skyAim(t, r, j, r.ship), 0, 'and straight elsewhere');
});

test('Skyreach\'s fall leaves every other course alone (V23: Dune Expanse\'s crests use it too)', () => {
  for (const d of TRACK_DEFS) { if (d.id === 'skyreach' || d.id === 'dune2') continue; const o = getTrack(d.id); assert.equal(o.sky, undefined, d.id); }
  assert.deepEqual(getTrack('dune2').sky.leaps.map(l => l.tag), ['jump1', 'jump2', 'jump3'], 'Dune Expanse leaps only over its three crests');
});

test('the tournament server keeps to the eight courses every live version knows for a field with an older game (Eden Prime, Cryost and Skyreach are offline; V23 races them online among V23 games)', () => {
  assert.equal(ALL_TRACKS.length, 8); assert.ok(!ALL_TRACKS.includes('skyreach') && !ALL_TRACKS.includes('cryost') && !ALL_TRACKS.includes('eden'));
  const picker = createMapPicker({ rng: n => n - 1 }); const seen = new Set(); let ex = [];
  for (let k = 0; k < 40; k++) { const id = picker.pick(ex); seen.add(id); ex = ex.length >= 7 ? [] : [...ex, id]; }
  assert.ok(!seen.has('skyreach')); assert.equal(seen.size, 8);
  const lc = loadConfig({ ELIGIBLE_TRACKS: 'skyreach,canopy', TOKEN_SECRET: 'x'.repeat(40) }), cfg = lc.cfg || lc; assert.deepEqual(cfg.eligibleTracks, ['skyreach', 'canopy'], 'V23: a configured course is eligible'); { const pk = createMapPicker({ eligible: cfg.eligibleTracks, rng: n => 0 }); for (let k = 0; k < 5; k++) assert.equal(pk.pick([]), 'canopy', 'but a field with an older game (the default) never races it'); assert.equal(createMapPicker({ eligible: cfg.eligibleTracks, rng: n => 0 }).pick([], cfg.eligibleTracks), 'skyreach', 'a field of V23 games may'); }
});

test('a career saved by V17 (it drops Skyreach\'s statistics but keeps the totals) is accepted', () => {
  const p = createProfile(1);
  const race = (track, mode) => { p.stats.races++; p.stats.byMode[mode].races++; if (mode !== 'trial') p.stats.byDiff.pro.races++; p.stats.byTrack[track].races++; };
  race('skyreach', 'quick'); race('skyreach', 'trial'); race('cryost', 'quick'); race('foundry', 'quick');
  assert.ok(checkCareer(JSON.parse(JSON.stringify(p))).ok, 'as V18 saves it');
  const v17 = JSON.parse(JSON.stringify(p)); delete v17.stats.byTrack.skyreach; // V17 knows ten courses
  const r = checkCareer(v17); assert.ok(r.ok, r.problems.join('; ')); assert.equal(r.profile.stats.races, 4); assert.equal(r.profile.stats.byTrack.skyreach.races, 0);
});

test('Skyreach: AI fields finish full races in both handling modes, with few wrecks, and fall over the leaps', () => {
  for (const handling of ['classic', 'relaxed']) for (const skill of [0.55, 0.95]) {
    const racers = AI_ROSTER.map((a, k) => ({ name: a.name, shipId: a.ship, skill: skill + k * 0.01 }));
    const race = new Race({ track: t, laps: 2, racers, seed: 7, handling, mode: 'race', countdown: 0 }); let wrecks = 0, fell = 0;
    for (let k = 0; k < 120 * 420 && race.state !== 'finished'; k++) { race.step(SIM_DT, null); for (const e of race.events) if (e.type === 'explode') wrecks++; race.events.length = 0; for (const r of race.racers) fell = Math.max(fell, r.fallV || 0); }
    assert.ok(race.racers.every(r => r.finished), `${handling} ${skill}: ${race.racers.filter(r => !r.finished).length} did not finish`);
    assert.ok(wrecks <= 10, `${handling} ${skill}: ${wrecks} wrecks in a field of six over two laps`); assert.ok(fell > 20, `${handling} ${skill}: fastest fall ${fell.toFixed(1)} m/s`);
  }
});

test('Skyreach collides where it is drawn: no solid scenery in the corridor but its obstacles, every obstacle drawn where it collides, no tree in the corridor', () => {
  const out = execFileSync(process.execPath, [fileURLToPath(new URL('./v18-skyreach-audit.mjs', import.meta.url))], { encoding: 'utf8', maxBuffer: 1 << 24 });
  assert.match(out, /collision audit passed/, out);
});
