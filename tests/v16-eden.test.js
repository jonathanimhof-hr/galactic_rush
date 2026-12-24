// GALACTIC RUSH V16 — the ninth course, Eden Prime: its course data, its obstacles (each reaches into the corridor and
// leaves a passage at every moment, none near a checkpoint), the fall across the course (soft: no collision), the
// tournament server keeping to the eight courses every live version knows, careers saved by V15 (which drops Eden's
// per-course statistics) still accepted, AI fields finishing full races on it, and the collision audit (drawn where it
// collides, tests/v16-eden-audit.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getTrack, TRACK_DEFS } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';
import { AI_ROSTER, SIM_DT } from '../src/config.js';
import { ALL_TRACKS, createMapPicker } from '../server/maps.mjs';
import { loadConfig } from '../server/config.mjs';
import { checkCareer } from '../src/account/rules.js';
import { createProfile } from '../src/progress/profile.js';

const t = getTrack('eden'), def = TRACK_DEFS.find(d => d.id === 'eden');

test('Eden Prime is the ninth course: a garden world raced offline (quick race, championship, time trial), with its menu texts', () => {
  assert.ok(TRACK_DEFS.length >= 9); assert.equal(TRACK_DEFS[8].id, 'eden'); // V17 appends Cryost after it
  assert.equal(def.name, 'Eden Prime'); assert.equal(def.theme, 'garden'); assert.equal(def.offline, true); assert.ok(def.short && def.tagline.length > 40);
  assert.ok(createProfile(1).stats.byTrack.eden, 'the career keeps statistics for it');
  assert.ok(t.length > 7000 && t.length < 7700, `lap length ${t.length.toFixed(0)} m`);
  for (const tag of ['start', 'city', 'lake', 'valley', 'bridge', 'falls', 'tunnel', 'portal', 'highlands', 'terraces', 'descent', 'final']) assert.ok((t.tags.get(tag) || []).length > 10, `section ${tag}`);
  const tun = t.tunnel.reduce((a, b) => a + b, 0); assert.ok(tun * t.D > 500, `a tunnel through the mountain (${tun * t.D} m)`);
});

test('Eden Prime: closed and continuous, smooth frames everywhere, ten checkpoints in order from the start line', () => {
  for (let i = 0; i < t.N; i++) { const j = t.wrapIdx(i + 1), d = t.pos[i].dist(t.pos[j]); assert.ok(Math.abs(d - t.D) < 0.05, `step ${i}: ${d}`);
    assert.ok(t.tan[i].dot(t.tan[j]) > 0.995, `tangent turns sharply at ${i}`); assert.ok(t.nrm[i].dot(t.nrm[j]) > 0.995, `frame rolls sharply at ${i}`); assert.ok(t.nrm[i].y > 0.9, `no loops: up stays up at ${i}`); }
  assert.equal(t.cpIdx.length, 10); assert.equal(t.cpIdx[0], 0); for (let k = 1; k < 10; k++) assert.ok(t.cpIdx[k] > t.cpIdx[k - 1]);
  assert.ok(t.pads.length >= 8 && t.cells.length >= 20, `${t.pads.length} boost rings, ${t.cells.length} energy cells`);
});

// where an obstacle is solid in the cross-section of its own sample: [x, y, r]
const solidAt = (o) => { const pts = []; for (let f = -1.2; f <= 1.2; f += 0.05) pts.push(o.type === 'vbeam' ? [o.x, f * t.h[o.i], o.r] : [f * t.w[o.i], o.y, o.r]); return pts; };
test('Eden Prime: every obstacle reaches into the corridor, leaves a passage and keeps clear of the checkpoints', () => {
  const SHIP_R = 1.6, MARGIN = 2.5, KINDS = ['tree', 'skybridge', 'pillar', 'spire', 'rockarch', 'lintel', 'rib', 'menhir', 'statue', 'pier', 'column'];
  assert.deepEqual([...new Set(t.obstacles.map(o => o.kind))].sort(), [...KINDS].sort());
  assert.ok(t.obstacles.every(o => !o.move), 'nothing moves: every obstacle is stone, rock or wood');
  for (const o of t.obstacles) {
    for (const c of t.cpIdx) { const d = Math.abs(((o.i - c) % t.N + t.N * 1.5) % t.N - t.N / 2); assert.ok(d > 2, `${o.kind} at ${o.i} stands ${d} samples from the checkpoint at ${c}`); }
    assert.ok(solidAt(o).some(([x, y, r]) => Math.abs(x) < t.w[o.i] + r && Math.abs(y) < t.h[o.i] + r), `${o.kind} at ${o.i} reaches into the corridor`);
    const near = t.obstacles.filter(p => Math.abs(((p.i - o.i) % t.N + t.N * 1.5) % t.N - t.N / 2) <= 2).flatMap(solidAt); let free = 0;
    for (let x = -t.w[o.i] + SHIP_R + 0.5; x <= t.w[o.i] - SHIP_R - 0.5; x += 1) for (let y = -t.h[o.i] + SHIP_R + 0.5; y <= t.h[o.i] - SHIP_R - 0.5; y += 1) if (near.every(([sx, sy, r]) => Math.hypot(x - sx, y - sy) > r + SHIP_R + MARGIN)) free++;
    assert.ok(free >= 200, `${o.kind} at ${o.i}: only ${free} m² of the cross-section is free`);
  }
});

test('Eden Prime: the fall across the climb to the tunnel is soft (no collision there)', () => {
  assert.equal(t.soft.length, 1); const s = t.soft[0];
  assert.ok(!t.obstacles.some(o => Math.abs(o.i - s.i) <= 4), 'no obstacle where the curtain falls');
  const race = new Race({ track: t, laps: 1, racers: [{ name: 'P1', shipId: 'kestrel', isPlayer: true }], autopilot: true, countdown: 0, seed: 2 }), r = race.racers[0]; let hits = 0, passed = false;
  for (let k = 0; k < 120 * 120 && !passed; k++) { race.step(SIM_DT, { pitch: 0, yaw: 0, roll: 0 }); for (const e of race.events) if (e.type === 'hit' && e.r === r && Math.abs(r.ti - s.i) < 6) hits++; race.events.length = 0; if (r.ti > s.i + 10 && r.ti < s.i + 60) passed = true; }
  assert.ok(passed, 'the ship flew through the curtain'); assert.equal(hits, 0, 'nothing was hit there');
});

test('the tournament server keeps to the eight courses every live version knows for a field with an older game (Eden Prime is offline; V23 races them online among V23 games)', () => {
  assert.equal(ALL_TRACKS.length, 8); assert.ok(!ALL_TRACKS.includes('eden'));
  const picker = createMapPicker({ rng: n => n - 1 }); const seen = new Set(); let ex = [];
  for (let k = 0; k < 40; k++) { const id = picker.pick(ex); seen.add(id); ex = ex.length >= 7 ? [] : [...ex, id]; }
  assert.ok(!seen.has('eden')); assert.equal(seen.size, 8);
  const lc = loadConfig({ ELIGIBLE_TRACKS: 'eden,canopy', TOKEN_SECRET: 'x'.repeat(40) }), cfg = lc.cfg || lc; assert.deepEqual(cfg.eligibleTracks, ['eden', 'canopy'], 'V23: a configured course is eligible'); { const pk = createMapPicker({ eligible: cfg.eligibleTracks, rng: n => 0 }); for (let k = 0; k < 5; k++) assert.equal(pk.pick([]), 'canopy', 'but a field with an older game (the default) never races it'); assert.equal(createMapPicker({ eligible: cfg.eligibleTracks, rng: n => 0 }).pick([], cfg.eligibleTracks), 'eden', 'a field of V23 games may'); }
});

test('a career saved by V15 (it drops Eden Prime\'s statistics but keeps the totals) is accepted; one that adds up to more races still is not', () => {
  const p = createProfile(1);
  const race = (track, mode) => { p.stats.races++; p.stats.byMode[mode].races++; if (mode !== 'trial') p.stats.byDiff.pro.races++; p.stats.byTrack[track].races++; };
  race('eden', 'quick'); race('eden', 'quick'); race('canopy', 'quick'); race('foundry', 'trial');
  assert.ok(checkCareer(JSON.parse(JSON.stringify(p))).ok, 'as V16 saves it');
  const v15 = JSON.parse(JSON.stringify(p)); delete v15.stats.byTrack.eden; // V15 knows only eight courses
  const r = checkCareer(v15); assert.ok(r.ok, r.problems.join('; ')); assert.equal(r.profile.stats.races, 4); assert.equal(r.profile.stats.byTrack.eden.races, 0);
  const bad = JSON.parse(JSON.stringify(p)); bad.stats.byTrack.canopy.races += 3;
  assert.ok(!checkCareer(bad).ok, 'more races on the courses than in the totals');
});

test('Eden Prime: AI fields finish full races in both handling modes, with few wrecks', () => {
  for (const handling of ['classic', 'relaxed']) for (const skill of [0.55, 0.95]) {
    const racers = AI_ROSTER.map((a, k) => ({ name: a.name, shipId: a.ship, skill: skill + k * 0.01 }));
    const race = new Race({ track: t, laps: 2, racers, seed: 7, handling, mode: 'race', countdown: 0 }); let wrecks = 0;
    for (let k = 0; k < 120 * 420 && race.state !== 'finished'; k++) { race.step(SIM_DT, null); for (const e of race.events) if (e.type === 'explode') wrecks++; race.events.length = 0; }
    assert.ok(race.racers.every(r => r.finished), `${handling} ${skill}: ${race.racers.filter(r => !r.finished).length} did not finish`);
    assert.ok(wrecks <= 10, `${handling} ${skill}: ${wrecks} wrecks in a field of six over two laps`);
  }
});

test('Eden Prime collides where it is drawn: no solid scenery in the corridor but its obstacles, every obstacle drawn, no tree in the corridor', () => {
  const out = execFileSync(process.execPath, [fileURLToPath(new URL('./v16-eden-audit.mjs', import.meta.url))], { encoding: 'utf8', maxBuffer: 1 << 24 });
  assert.match(out, /collision audit passed/, out);
});
