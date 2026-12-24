// GALACTIC RUSH V17 — the tenth course, Cryost: its course data, its obstacles (each reaches into the corridor and leaves
// a passage, none near a checkpoint), its wind (zones, gusts, the drift it gives a ship, the AI aiming upwind), its
// blowing snow, its ice panes (an intact pane breaks for the ship that flies through it, costs it speed and a little
// hull, lets the ships behind through and freezes over again), the other courses untouched by any of it, the tournament
// server keeping to the eight courses every live version knows, careers saved by V16 (which drops Cryost's per-course
// statistics) still accepted, AI fields finishing full races on it, and the collision audit (tests/v17-cryost-audit.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getTrack, TRACK_DEFS } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';
import { CRYO, gust, windAt, cryoWind, cryoIce, cryoAim, paneIntact } from '../src/sim/cryo.js';
import { AI_ROSTER, SIM_DT } from '../src/config.js';
import { ALL_TRACKS, createMapPicker } from '../server/maps.mjs';
import { loadConfig } from '../server/config.mjs';
import { checkCareer } from '../src/account/rules.js';
import { createProfile } from '../src/progress/profile.js';

const t = getTrack('cryost'), def = TRACK_DEFS.find(d => d.id === 'cryost'), tagOf = i => [...t.tags].find(([, v]) => v.includes(i))?.[0];

test('Cryost is the tenth course: an ice world raced offline (quick race, championship, time trial), with its menu texts', () => {
  assert.ok(TRACK_DEFS.length >= 10); assert.equal(TRACK_DEFS[9].id, 'cryost'); // V18 appends Skyreach after it
  assert.equal(def.name, 'Cryost'); assert.equal(def.theme, 'ice'); assert.equal(def.offline, true); assert.ok(def.short && def.tagline.length > 40);
  assert.ok(createProfile(1).stats.byTrack.cryost, 'the career keeps statistics for it');
  assert.ok(t.length > 7200 && t.length < 7800, `lap length ${t.length.toFixed(0)} m`);
  for (const tag of ['start', 'station', 'frozen', 'snout', 'tunnel', 'crevasse', 'icefall', 'storm', 'falls', 'descent', 'final']) assert.ok((t.tags.get(tag) || []).length > 10, `section ${tag}`);
  const tun = t.tunnel.reduce((a, b) => a + b, 0); assert.ok(tun * t.D > 600, `a tunnel under the glacier (${tun * t.D} m)`);
});

test('Cryost: closed and continuous, smooth frames everywhere, ten checkpoints in order from the start line', () => {
  for (let i = 0; i < t.N; i++) { const j = t.wrapIdx(i + 1), d = t.pos[i].dist(t.pos[j]); assert.ok(Math.abs(d - t.D) < 0.05, `step ${i}: ${d}`);
    assert.ok(t.tan[i].dot(t.tan[j]) > 0.995, `tangent turns sharply at ${i}`); assert.ok(t.nrm[i].dot(t.nrm[j]) > 0.995, `frame rolls sharply at ${i}`); assert.ok(t.nrm[i].y > 0.9, `no loops: up stays up at ${i}`); }
  assert.equal(t.cpIdx.length, 10); assert.equal(t.cpIdx[0], 0); for (let k = 1; k < 10; k++) assert.ok(t.cpIdx[k] > t.cpIdx[k - 1]);
  assert.ok(t.pads.length >= 8 && t.cells.length >= 20, `${t.pads.length} boost rings, ${t.cells.length} energy cells`);
});

// where an obstacle is solid in the cross-section of its own sample: [x, y, r]
const solidAt = o => { if (o.type === 'sphere') return [[o.x, o.y, o.r]]; const pts = []; for (let f = -1.2; f <= 1.2; f += 0.05) pts.push(o.type === 'vbeam' ? [o.x, f * t.h[o.i], o.r] : [f * t.w[o.i], o.y, o.r]); return pts; };
test('Cryost: every obstacle reaches into the corridor, leaves a passage and keeps clear of the checkpoints and the panes', () => {
  const SHIP_R = 1.6, MARGIN = 2.5, KINDS = ['gantry', 'mast', 'berg', 'icicle', 'icecolumn', 'snowbridge', 'serac', 'pillar', 'icefall', 'icearch', 'radar'];
  assert.deepEqual([...new Set(t.obstacles.map(o => o.kind))].sort(), [...KINDS].sort());
  assert.ok(t.obstacles.every(o => !o.move), 'nothing moves');
  const sd = (a, b) => Math.abs(((a - b) % t.N + t.N * 1.5) % t.N - t.N / 2);
  for (const o of t.obstacles) {
    for (const c of t.cpIdx) assert.ok(sd(o.i, c) > 2, `${o.kind} at ${o.i} stands ${sd(o.i, c)} samples from the checkpoint at ${c}`);
    for (const p of t.cryo.panes) assert.ok(sd(o.i, p.i) > 4, `${o.kind} at ${o.i} stands next to the ${p.kind} pane at ${p.i}`);
    assert.ok(solidAt(o).some(([x, y, r]) => Math.abs(x) < t.w[o.i] + r && Math.abs(y) < t.h[o.i] + r), `${o.kind} at ${o.i} reaches into the corridor`);
    const near = t.obstacles.filter(p => sd(p.i, o.i) <= 2).flatMap(solidAt); let free = 0;
    for (let x = -t.w[o.i] + SHIP_R + 0.5; x <= t.w[o.i] - SHIP_R - 0.5; x += 1) for (let y = -t.h[o.i] + SHIP_R + 0.5; y <= t.h[o.i] - SHIP_R - 0.5; y += 1) if (near.every(([sx, sy, r]) => Math.hypot(x - sx, y - sy) > r + SHIP_R + MARGIN)) free++;
    assert.ok(free >= 200, `${o.kind} at ${o.i}: only ${free} m² of the cross-section is free`);
  }
  // the icicles hang from the roof down to the centre line, thick at the top, tapering, their spheres overlapping
  const chains = new Map(); for (const o of t.obstacles) if (o.type === 'sphere') { const k = o.i + ':' + o.x; if (!chains.has(k)) chains.set(k, []); chains.get(k).push(o); }
  assert.equal(chains.size, 3);
  for (const ch of chains.values()) { ch.sort((a, b) => b.y - a.y); assert.ok(ch[0].y >= t.h[ch[0].i] - 0.01, 'from the roof'); assert.ok(ch[ch.length - 1].y < 1.5, 'down to the centre line');
    for (let k = 1; k < ch.length; k++) assert.ok(ch[k - 1].y - ch[k].y <= 0.62 * ch[k - 1].r + 1e-9, 'each sphere overlaps the one above it'); }
});

test('Cryost: the wind blows in its zones, in gusts, across the course; elsewhere none', () => {
  const c = t.cryo; let maxCross = 0;
  for (let i = 0; i < t.N; i++) { const tag = tagOf(i);
    if (['tunnel', 'crevasse', 'start', 'final'].includes(tag)) assert.equal(c.speed[i], 0, `no wind at ${i} (${tag})`);
    if (tag === 'storm') assert.ok(c.speed[i] > 47.5, `the plateau's full wind at ${i} (V20: 48 m/s at the gusts' peak)`);
    for (const time of [0, 3.7, 11.2, 40]) { const w = windAt(t, i, time); assert.ok(Math.abs(w) <= c.speed[i] + 1e-6); maxCross = Math.max(maxCross, Math.abs(w)); } }
  assert.ok(maxCross > 40 && maxCross <= 48, `strongest drift across the course ${maxCross.toFixed(1)} m/s`);
  for (let k = 0; k < 2000; k++) { const g = gust(t, k % t.N, k * 0.173); assert.ok(g >= 0.1 - 1e-9 && g <= 1 + 1e-9, `gust ${g}`); }
  // the drift: the wind moves the ship sideways along the course's binormal by its speed times the step
  const race = new Race({ track: t, laps: 1, racers: [{ name: 'P1', shipId: 'kestrel', isPlayer: true }], countdown: 0, seed: 3 }), r = race.racers[0], i = t.tags.get('storm')[100];
  r.ti = i; t.pointAt(i, 0, 0, r.ship.pos); race.time = 5; const before = r.ship.pos.clone(), w = windAt(t, i, race.time); cryoWind(t, race, r, SIM_DT);
  const moved = r.ship.pos.clone().sub(before); assert.ok(Math.abs(moved.dot(t.bin[i]) - w * SIM_DT) < 1e-9 && Math.abs(moved.dot(t.tan[i])) < 1e-9, 'drift along the binormal only');
  // the AI aims upwind by the drift it will meet on the way to its aim point
  r.ship.vel.copy(t.tan[i]).scale(150); r.ship.pos.copy(t.pos[t.wrapIdx(i - 20)]); assert.ok(Math.sign(cryoAim(t, race, i, r.ship)) === Math.sign(w) && Math.abs(cryoAim(t, race, i, r.ship)) > 0);
});

test('Cryost: blowing snow cuts the visibility on the plateau and only in the storm zones', () => {
  for (let i = 0; i < t.N; i++) { const tag = tagOf(i), v = t.cryo.vis[i]; assert.ok(v >= 0 && v <= 1);
    if (tag === 'storm') assert.equal(v, 1, `whiteout at ${i}`); if (['frozen', 'tunnel', 'crevasse', 'station', 'descent'].includes(tag)) assert.equal(v, 0, `clear at ${i} (${tag})`); }
});

test('Cryost: an intact pane breaks for the ship that flies through it, lets the ships behind through and freezes over again', () => {
  const race = new Race({ track: t, laps: 1, racers: [{ name: 'A', shipId: 'kestrel', isPlayer: true }, { name: 'B', shipId: 'lancer' }, { name: 'C', shipId: 'wisp' }], countdown: 0, seed: 5 });
  const panes = t.cryo.panes, k = panes.findIndex(p => p.kind === 'membrane'), pn = panes[k], [a, b, cR] = race.racers;
  const cross = (r, lx, ly) => { r.s = pn.i * t.D + 0.6; r.dsStep = 1.2; r.lx = lx; r.ly = ly; r.ti = pn.i; t.pointAt(pn.i, lx, ly, r.ship.pos); };
  race.time = 30; a.ship.vel.copy(t.tan[pn.i]).scale(160); const hull = a.ship.hull; race.events.length = 0;
  cross(a, 0, 0); cryoIce(t, race, a);
  assert.equal(race.events.filter(e => e.type === 'iceBreak').length, 1); assert.ok(Math.abs(a.ship.vel.len() - 160 * CRYO.keep) < 1e-6, 'a fifth of its speed lost'); assert.equal(a.ship.hull, hull - CRYO.hull);
  assert.ok(!paneIntact(race, k));
  b.ship.vel.copy(t.tan[pn.i]).scale(160); cross(b, 3, -2); race.events.length = 0; cryoIce(t, race, b);
  assert.equal(race.events.length, 0, 'the ship behind flies through the hole'); assert.ok(Math.abs(b.ship.vel.len() - 160) < 1e-6);
  race.time = 30 + CRYO.refreeze - 0.01; assert.ok(!paneIntact(race, k)); race.time = 30 + CRYO.refreeze; assert.ok(paneIntact(race, k), 'frozen over again');
  cR.ship.shield = 2; const ch = cR.ship.hull; cross(cR, 0, 0); cryoIce(t, race, cR); assert.equal(cR.ship.hull, ch, 'a shield keeps the hull'); assert.ok(!paneIntact(race, k));
  // a pane over part of the corridor breaks only for a ship that meets it
  const kc = panes.findIndex(p => p.kind === 'curtain'), pc = panes[kc]; race.time = 200; race.events.length = 0;
  const d = race.racers[0]; d.s = pc.i * t.D + 0.6; d.dsStep = 1.2; d.lx = 0; d.ly = -0.6 * t.h[pc.i]; d.ti = pc.i; cryoIce(t, race, d); assert.equal(race.events.length, 0, 'under the curtain');
  d.ly = 0.6 * t.h[pc.i]; cryoIce(t, race, d); assert.equal(race.events.length, 1, 'into the curtain');
  assert.deepEqual(panes.map(p => p.kind).sort(), ['curtain', 'icebridge', 'membrane', 'ridge', 'spray']);
});

test('Cryost\'s systems leave every other course alone', () => {
  for (const d of TRACK_DEFS) { if (d.id === 'cryost') continue; const o = getTrack(d.id); assert.equal(o.cryo, undefined, d.id);
    const race = new Race({ track: o, laps: 1, racers: [{ name: 'P1', shipId: 'kestrel', isPlayer: true }], countdown: 0, seed: 1 }); assert.equal(race.cryo, null, d.id); }
});

test('the tournament server keeps to the eight courses every live version knows for a field with an older game (Eden Prime and Cryost are offline; V23 races them online among V23 games)', () => {
  assert.equal(ALL_TRACKS.length, 8); assert.ok(!ALL_TRACKS.includes('cryost') && !ALL_TRACKS.includes('eden'));
  const picker = createMapPicker({ rng: n => n - 1 }); const seen = new Set(); let ex = [];
  for (let k = 0; k < 40; k++) { const id = picker.pick(ex); seen.add(id); ex = ex.length >= 7 ? [] : [...ex, id]; }
  assert.ok(!seen.has('cryost')); assert.equal(seen.size, 8);
  const lc = loadConfig({ ELIGIBLE_TRACKS: 'cryost,canopy', TOKEN_SECRET: 'x'.repeat(40) }), cfg = lc.cfg || lc; assert.deepEqual(cfg.eligibleTracks, ['cryost', 'canopy'], 'V23: a configured course is eligible'); { const pk = createMapPicker({ eligible: cfg.eligibleTracks, rng: n => 0 }); for (let k = 0; k < 5; k++) assert.equal(pk.pick([]), 'canopy', 'but a field with an older game (the default) never races it'); assert.equal(createMapPicker({ eligible: cfg.eligibleTracks, rng: n => 0 }).pick([], cfg.eligibleTracks), 'cryost', 'a field of V23 games may'); }
});

test('a career saved by V16 (it drops Cryost\'s statistics but keeps the totals) is accepted', () => {
  const p = createProfile(1);
  const race = (track, mode) => { p.stats.races++; p.stats.byMode[mode].races++; if (mode !== 'trial') p.stats.byDiff.pro.races++; p.stats.byTrack[track].races++; };
  race('cryost', 'quick'); race('cryost', 'trial'); race('eden', 'quick'); race('foundry', 'quick');
  assert.ok(checkCareer(JSON.parse(JSON.stringify(p))).ok, 'as V17 saves it');
  const v16 = JSON.parse(JSON.stringify(p)); delete v16.stats.byTrack.cryost; // V16 knows nine courses
  const r = checkCareer(v16); assert.ok(r.ok, r.problems.join('; ')); assert.equal(r.profile.stats.races, 4); assert.equal(r.profile.stats.byTrack.cryost.races, 0);
});

test('Cryost: AI fields finish full races in both handling modes, with few wrecks, and break the panes as they go', () => {
  for (const handling of ['classic', 'relaxed']) for (const skill of [0.55, 0.95]) {
    const racers = AI_ROSTER.map((a, k) => ({ name: a.name, shipId: a.ship, skill: skill + k * 0.01 }));
    const race = new Race({ track: t, laps: 2, racers, seed: 7, handling, mode: 'race', countdown: 0 }); let wrecks = 0, breaks = 0;
    for (let k = 0; k < 120 * 420 && race.state !== 'finished'; k++) { race.step(SIM_DT, null); for (const e of race.events) { if (e.type === 'explode') wrecks++; if (e.type === 'iceBreak') breaks++; } race.events.length = 0; }
    assert.ok(race.racers.every(r => r.finished), `${handling} ${skill}: ${race.racers.filter(r => !r.finished).length} did not finish`);
    assert.ok(wrecks <= 10, `${handling} ${skill}: ${wrecks} wrecks in a field of six over two laps`); assert.ok(breaks >= 6, `${handling} ${skill}: ${breaks} panes broken`);
  }
});

test('Cryost collides where it is drawn: no solid scenery in the corridor but its obstacles, every obstacle and every pane drawn where it acts', () => {
  const out = execFileSync(process.execPath, [fileURLToPath(new URL('./v17-cryost-audit.mjs', import.meta.url))], { encoding: 'utf8', maxBuffer: 1 << 24 });
  assert.match(out, /collision audit passed/, out);
});
