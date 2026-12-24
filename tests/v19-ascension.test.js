// GALACTIC RUSH V19 — the twelfth course, Ascension: its course data (its sections, a climb of more than 2,100 m up
// the tether and the dive back, closed and smooth, steeper than any course before it), its obstacles (each reaches into
// the corridor and leaves a passage, none near a checkpoint), its thin air (the height each part stands for, the air's
// density along the lap, a ship carrying more speed and gripping less where the air is thin, no effect without it),
// the other courses untouched by it, the tournament server keeping to the eight courses every live version knows,
// careers saved by V18 (which drops Ascension's per-course statistics) still accepted, AI fields finishing full races on
// it, and the collision audit (tests/v19-ascension-audit.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getTrack, TRACK_DEFS } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';
import { AIR, airAlt, airRho, KARMAN_Y } from '../src/sim/air.js';
import { createShipState, stepFlight } from '../src/sim/flight.js';
import { Vec3 } from '../src/math.js';
import { AI_ROSTER, SIM_DT, SHIPS } from '../src/config.js';
import { ALL_TRACKS, createMapPicker } from '../server/maps.mjs';
import { loadConfig } from '../server/config.mjs';
import { checkCareer } from '../src/account/rules.js';
import { createProfile } from '../src/progress/profile.js';

const t = getTrack('ascension'), def = TRACK_DEFS.find(d => d.id === 'ascension');

test('Ascension is the twelfth course: a space elevator raced offline (quick race, championship, time trial), with its menu texts', () => {
  assert.ok(TRACK_DEFS.length >= 12); assert.equal(TRACK_DEFS[11].id, 'ascension'); // V20 appends Frontline after it
  assert.equal(def.name, 'Ascension'); assert.equal(def.theme, 'lift'); assert.equal(def.offline, true); assert.ok(def.short && def.tagline.length > 40);
  assert.ok(createProfile(1).stats.byTrack.ascension, 'the career keeps statistics for it');
  assert.ok(t.length > 9500 && t.length < 10200, `lap length ${t.length.toFixed(0)} m`);
  for (const tag of ['start', 'anchor', 'lift', 'clouds', 'thin', 'edge', 'apex', 'gateway', 'dive', 'reentry', 'sea', 'final']) assert.ok((t.tags.get(tag) || []).length > 20, `section ${tag}`);
});

test('Ascension is extremely vertical: a climb of more than 2,100 m round the tether and a dive back down, slopes past 45°', () => {
  let lo = 1e9, hi = -1e9, upMax = 0, downMax = 0; for (let i = 0; i < t.N; i++) { lo = Math.min(lo, t.pos[i].y); hi = Math.max(hi, t.pos[i].y); const s = Math.asin(t.tan[i].y) * 180 / Math.PI; upMax = Math.max(upMax, s); downMax = Math.max(downMax, -s); }
  assert.ok(lo < 30 && hi > 2150, `course from ${lo.toFixed(0)} to ${hi.toFixed(0)} m`);
  assert.ok(upMax > 45 && downMax > 45, `steepest climb ${upMax.toFixed(1)}°, steepest descent ${downMax.toFixed(1)}°`);
  const y = tag => { const a = t.tags.get(tag); return [t.pos[a[0]].y, t.pos[a[a.length - 1]].y]; };
  assert.ok(y('edge')[1] - y('lift')[0] > 2100, 'the climb from the anchor to the edge of space');
  assert.ok(y('dive')[0] - y('reentry')[1] > 1950, 'the dive back to the sea');
  // both spirals turn round the same axis, the tether: the inner one climbs, the outer one dives
  // (the turns' radii are plan radii: the centre lies that far to the left of the course's horizontal direction)
  const axis = tag => { let x = 0, z = 0; const a = t.tags.get(tag); for (const i of a) { const r = tag === 'clouds' || tag === 'thin' ? 240 : 460, l = Math.hypot(t.tan[i].x, t.tan[i].z); x += t.pos[i].x + t.tan[i].z / l * r; z += t.pos[i].z - t.tan[i].x / l * r; } return [x / a.length, z / a.length]; };
  const [ax, az] = axis('clouds'), [bx, bz] = axis('reentry'); assert.ok(Math.hypot(ax - bx, az - bz) < 2, `the spirals' axes ${Math.hypot(ax - bx, az - bz).toFixed(1)} m apart`);
});

test('Ascension: closed and continuous, smooth frames everywhere, ten checkpoints in order from the start line', () => {
  for (let i = 0; i < t.N; i++) { const j = t.wrapIdx(i + 1), d = t.pos[i].dist(t.pos[j]); assert.ok(Math.abs(d - t.D) < 0.05, `step ${i}: ${d}`);
    assert.ok(t.tan[i].dot(t.tan[j]) > 0.995, `tangent turns sharply at ${i}`); assert.ok(t.nrm[i].dot(t.nrm[j]) > 0.995, `frame rolls sharply at ${i}`); assert.ok(t.nrm[i].y > 0.5, `no loops: up stays up at ${i}`); }
  assert.equal(t.cpIdx.length, 10); assert.equal(t.cpIdx[0], 0); for (let k = 1; k < 10; k++) assert.ok(t.cpIdx[k] > t.cpIdx[k - 1]);
  assert.ok(t.pads.length >= 8 && t.cells.length >= 20, `${t.pads.length} boost rings, ${t.cells.length} energy cells`);
});

// where an obstacle is solid in the cross-section of its own sample: [x, y, r]
const solidAt = o => { if (o.type === 'sphere') return [[o.x, o.y, o.r]]; const pts = []; for (let f = -1.2; f <= 1.2; f += 0.05) pts.push(o.type === 'vbeam' ? [o.x, f * t.h[o.i], o.r] : [f * t.w[o.i], o.y, o.r]); return pts; };
test('Ascension: every obstacle reaches into the corridor, leaves a passage and keeps clear of the checkpoints', () => {
  const SHIP_R = 1.6, MARGIN = 2.5, KINDS = ['crane', 'mast', 'boom', 'antenna', 'satellite', 'strut', 'column', 'balloon', 'light'];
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
});

test('Ascension\'s air: the heights it stands for (true metres to the cloud deck, ~1,000 km at the station) and its density along the lap', () => {
  assert.equal(airAlt(22), 22); assert.equal(airAlt(700), 700); assert.ok(airAlt(701) > 700 && airAlt(701) < 705, 'continuous at the cloud deck');
  const top = airAlt(2200); assert.ok(top > 9.5e5 && top < 1.05e6, `the station stands for ${(top / 1000).toFixed(0)} km`);
  assert.ok(Math.abs(airAlt(KARMAN_Y) - 1e5) < 1, 'the edge of space (100 km) at its course height');
  assert.ok(Math.abs(airRho(AIR.deck) - Math.exp(-700 / 8500)) < 1e-9);
  const rho = t.air.rho; assert.equal(rho.length, t.N); assert.ok(rho[0] > 0.99, `at the start ${rho[0]}`);
  for (let i = 0; i < t.N; i++) { assert.ok(rho[i] >= 0 && rho[i] <= 1); assert.ok(Math.abs(rho[i] - airRho(t.pos[i].y)) < 1e-6); }
  const vac = [...rho].filter(r => r < 1e-4).length, above = t.pos.filter(p => p.y > KARMAN_Y).length;
  assert.ok(vac > 600 && above > 400, `${vac} samples in vacuum, ${above} above the edge of space`);
  for (const tag of ['apex', 'gateway']) assert.ok(t.tags.get(tag).every(i => rho[i] < 1e-6), `no air at ${tag}`);
  const edge = t.tags.get('edge'); assert.ok(rho[edge[0]] < 0.1 && rho[edge[edge.length - 1]] < 1e-6, 'the edge of space: from the last tenth of the air into none');
  for (const tag of ['start', 'anchor', 'sea', 'final']) assert.ok(t.tags.get(tag).every(i => rho[i] > 0.9), `full air at ${tag}`);
});

test('thin air carries a ship faster and grips less; without env.air (every other course) nothing changes', () => {
  const ship = SHIPS.find(s => s.id === 'kestrel'), up = new Vec3(0, 1, 0), tan = new Vec3(0, 0, 1);
  const run = (air, yaw) => { const s = createShipState(ship); s.vel.set(0, 0, 60); for (let k = 0; k < 120 * 20; k++) stepFlight(s, { pitch: 0, yaw: k < 120 * 12 ? 0 : yaw, roll: 0 }, SIM_DT, { up, tan, assist: 0, sens: 1, air }); return s; };
  const sea = run(1, 0), vac = run(0, 0), none = run(undefined, 0);
  assert.ok(Math.abs(vac.vel.len() / sea.vel.len() - (1 + AIR.speed)) < 0.01, `top speed in vacuum ${vac.vel.len().toFixed(1)} vs ${sea.vel.len().toFixed(1)} m/s at the sea`);
  assert.ok(Math.abs(none.vel.len() - sea.vel.len()) < 1e-9 && none.pos.dist(sea.pos) < 1e-9, 'air = 1 is exactly the old flight');
  // a hard turn: in vacuum the ship keeps more of its sideways motion (it drifts wide)
  const turn = air => { const s = createShipState(ship); s.vel.set(0, 0, 150); let slip = 0; for (let k = 0; k < 120; k++) { stepFlight(s, { pitch: 0, yaw: 1, roll: 0 }, SIM_DT, { up, tan, assist: 0, sens: 1, air }); slip = Math.max(slip, s.slip); } return slip; };
  assert.ok(turn(0) > turn(1) * 1.2, `slip in vacuum ${turn(0).toFixed(3)} vs ${turn(1).toFixed(3)} at the sea`);
  assert.equal(turn(undefined), turn(1));
});

test('Ascension\'s air leaves every other course alone', () => {
  for (const d of TRACK_DEFS) { if (d.id === 'ascension') continue; const o = getTrack(d.id); assert.equal(o.air, undefined, d.id); }
});

test('the tournament server keeps to the eight courses every live version knows for a field with an older game (Eden Prime, Cryost, Skyreach and Ascension are offline; V23 races them online among V23 games)', () => {
  assert.equal(ALL_TRACKS.length, 8); for (const id of ['ascension', 'skyreach', 'cryost', 'eden']) assert.ok(!ALL_TRACKS.includes(id), id);
  const picker = createMapPicker({ rng: n => n - 1 }); const seen = new Set(); let ex = [];
  for (let k = 0; k < 40; k++) { const id = picker.pick(ex); seen.add(id); ex = ex.length >= 7 ? [] : [...ex, id]; }
  assert.ok(!seen.has('ascension')); assert.equal(seen.size, 8);
  const lc = loadConfig({ ELIGIBLE_TRACKS: 'ascension,canopy', TOKEN_SECRET: 'x'.repeat(40) }), cfg = lc.cfg || lc; assert.deepEqual(cfg.eligibleTracks, ['ascension', 'canopy'], 'V23: a configured course is eligible'); { const pk = createMapPicker({ eligible: cfg.eligibleTracks, rng: n => 0 }); for (let k = 0; k < 5; k++) assert.equal(pk.pick([]), 'canopy', 'but a field with an older game (the default) never races it'); assert.equal(createMapPicker({ eligible: cfg.eligibleTracks, rng: n => 0 }).pick([], cfg.eligibleTracks), 'ascension', 'a field of V23 games may'); }
});

test('a career saved by V18 (it drops Ascension\'s statistics but keeps the totals) is accepted', () => {
  const p = createProfile(1);
  const race = (track, mode) => { p.stats.races++; p.stats.byMode[mode].races++; if (mode !== 'trial') p.stats.byDiff.pro.races++; p.stats.byTrack[track].races++; };
  race('ascension', 'quick'); race('ascension', 'trial'); race('skyreach', 'quick'); race('foundry', 'quick');
  assert.ok(checkCareer(JSON.parse(JSON.stringify(p))).ok, 'as V19 saves it');
  const v18 = JSON.parse(JSON.stringify(p)); delete v18.stats.byTrack.ascension; // V18 knows eleven courses
  const r = checkCareer(v18); assert.ok(r.ok, r.problems.join('; ')); assert.equal(r.profile.stats.races, 4); assert.equal(r.profile.stats.byTrack.ascension.races, 0);
});

test('Ascension: AI fields finish full races in both handling modes, with few wrecks', () => {
  for (const handling of ['classic', 'relaxed']) for (const skill of [0.55, 0.95]) {
    const racers = AI_ROSTER.map((a, k) => ({ name: a.name, shipId: a.ship, skill: skill + k * 0.01 }));
    const race = new Race({ track: t, laps: 2, racers, seed: 7, handling, mode: 'race', countdown: 0 }); let wrecks = 0, maxY = 0;
    for (let k = 0; k < 120 * 420 && race.state !== 'finished'; k++) { race.step(SIM_DT, null); for (const e of race.events) if (e.type === 'explode') wrecks++; race.events.length = 0; for (const r of race.racers) maxY = Math.max(maxY, r.ship.pos.y); }
    assert.ok(race.racers.every(r => r.finished), `${handling} ${skill}: ${race.racers.filter(r => !r.finished).length} did not finish`);
    assert.ok(wrecks <= 10, `${handling} ${skill}: ${wrecks} wrecks in a field of six over two laps`); assert.ok(maxY > 2150, `${handling} ${skill}: up to ${maxY.toFixed(0)} m`);
  }
});

test('Ascension collides where it is drawn: no solid scenery in the corridor but its obstacles, every obstacle drawn where it collides, the climbers out of the corridor', () => {
  const out = execFileSync(process.execPath, [fileURLToPath(new URL('./v19-ascension-audit.mjs', import.meta.url))], { encoding: 'utf8', maxBuffer: 1 << 24 });
  assert.match(out, /collision audit passed/, out);
});
