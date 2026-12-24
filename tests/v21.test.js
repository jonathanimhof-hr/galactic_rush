// GALACTIC RUSH V21 — the reworks of V21 in the simulation and the scene: Ascension's gravity (src/sim/air.js, flight.js;
// its platform drawn at the planet's scale is checked by tests/v19-ascension-audit.mjs, run by tests/v19-ascension.test.js),
// Eden Prime's curtain of falling water felt by the ships that fly through it (src/sim/race.js), and Pelagos's loops
// clear of the narrows deck that stretched through the first one (tests/v21-pelagos-loop.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getTrack, TRACK_DEFS } from '../src/sim/tracks.js';
import { Race, WATER } from '../src/sim/race.js';
import { gravAt, GRAV, airAlt } from '../src/sim/air.js';
import { createShipState, stepFlight, shipAxes } from '../src/sim/flight.js';
import { Vec3, Quat } from '../src/math.js';
import { AI_ROSTER, SIM_DT, SHIPS } from '../src/config.js';

test('gravity at the heights Ascension stands for: 9.81 m/s² at the sea, weaker by the inverse square of the distance to the planet\'s centre, about 7.3 at the station', () => {
  assert.equal(gravAt(0), GRAV.g0); assert.ok(Math.abs(gravAt(500) - GRAV.g0 * (GRAV.R / (GRAV.R + 500)) ** 2) < 1e-12, 'the course stands for true metres below the cloud deck');
  const top = gravAt(2200), h = airAlt(2200); assert.ok(Math.abs(top - 9.81 * (6371000 / (6371000 + h)) ** 2) < 1e-9); assert.ok(top > 7.2 && top < 7.4, `at the station ${top.toFixed(2)} m/s²`);
  const t = getTrack('ascension'); assert.equal(t.air.g.length, t.N); for (let i = 0; i < t.N; i++) assert.ok(Math.abs(t.air.g[i] - gravAt(t.pos[i].y)) < 1e-4);
  for (const d of TRACK_DEFS) if (d.id !== 'ascension') assert.equal(getTrack(d.id).air, undefined, `${d.id} has no air, so its races pass no gravity`);
});

test('gravity against the engine: climbing, a ship settles at v_top·sqrt(1 − g·sin θ / a), diving faster; without env.grav the flight is exactly the old one', () => {
  const ship = SHIPS.find(s => s.id === 'kestrel'), F = new Vec3(), U = new Vec3(), R = new Vec3();
  const run = (deg, grav) => { const s = createShipState(ship), th = deg * Math.PI / 180; s.quat = new Quat().setAxisAngle(1, 0, 0, -th); shipAxes(s.quat, F, U, R); if (Math.sign(F.y) !== Math.sign(th) && deg) s.quat = new Quat().setAxisAngle(1, 0, 0, th);
    shipAxes(s.quat, F, U, R); const sin = F.y, up = new Vec3().copy(U); s.vel.copy(F).scale(120); s.throttle = 1;
    for (let k = 0; k < 120 * 20; k++) stepFlight(s, { pitch: 0, yaw: 0, roll: 0 }, SIM_DT, { up, tan: null, assist: 0, sens: 1, air: 1, grav }); return { v: s.vel.len(), sin }; };
  const level = run(0, undefined).v; assert.ok(Math.abs(level - ship.maxSpeed) < 0.5, `level ${level}`);
  for (const deg of [50, -50, 30, -30]) { const a = run(deg, 9.81), b = run(deg, undefined), want = ship.maxSpeed * Math.sqrt(1 - 9.81 * a.sin / ship.accel);
    assert.ok(Math.abs(b.v - ship.maxSpeed) < 0.5, 'no gravity: top speed whatever the slope');
    assert.ok(Math.abs(a.v - want) < 0.6, `${deg}°: ${a.v.toFixed(2)} m/s, expected ${want.toFixed(2)}`); assert.ok(deg > 0 ? a.v < ship.maxSpeed - 4 : a.v > ship.maxSpeed + 4); }
  // and on the speed itself: with the throttle closed, one step with gravity differs from one without by g·sin θ·dt
  const coast = grav => { const s = createShipState(ship), up = new Vec3(0, 1, 0); s.quat = new Quat().setAxisAngle(1, 0, 0, 0.5); shipAxes(s.quat, F, U, R); s.vel.copy(F).scale(60); s.throttle = 0;
    stepFlight(s, { pitch: 0, yaw: 0, roll: 0 }, 0.05, { up, tan: null, assist: 0, sens: 1, air: 1, grav }); shipAxes(s.quat, F, U, R); return { v: s.vel.dot(F), sin: F.y }; };
  const c1 = coast(9.81), c0 = coast(undefined); assert.ok(Math.abs((c0.v - c1.v) - 9.81 * c1.sin * 0.05) < 1e-6, `coasting: ${(c0.v - c1.v).toFixed(4)} m/s less`);
});

test('on Ascension the AI field climbs slower than it dives, and finishes full races in both handling modes with few wrecks', () => {
  const t = getTrack('ascension');
  for (const handling of ['classic', 'relaxed']) { const racers = AI_ROSTER.map((a, k) => ({ name: a.name, shipId: a.ship, skill: 0.75 + k * 0.04 }));
    const race = new Race({ track: t, laps: 2, racers, seed: 5, handling, mode: 'race', countdown: 0 }); let wrecks = 0; const v = { up: [0, 0], down: [0, 0] };
    for (let k = 0; k < 120 * 420 && race.state !== 'finished'; k++) { race.step(SIM_DT, null); for (const e of race.events) if (e.type === 'explode') wrecks++; race.events.length = 0;
      for (const r of race.racers) { if (r.wrecked || r.finished) continue; const sy = t.tan[r.ti].y; if (sy > 0.5) { v.up[0] += r.ship.vel.len(); v.up[1]++; } else if (sy < -0.5) { v.down[0] += r.ship.vel.len(); v.down[1]++; } } }
    assert.ok(race.racers.every(r => r.finished), `${handling}: all finish`); assert.ok(wrecks <= 10, `${handling}: ${wrecks} wrecks`);
    const up = v.up[0] / v.up[1], down = v.down[0] / v.down[1]; assert.ok(down > up * 1.03, `${handling}: climbing ${(up * 3.6).toFixed(0)} km/h, diving ${(down * 3.6).toFixed(0)} km/h`); }
});

test('Eden Prime: flying through the curtain of falling water costs 1.5 % of the speed and pushes the ship down 0.8 m/s, once per pass; it stays soft', () => {
  const t = getTrack('eden'), z = t.soft.find(s => s.kind === 'spray'); assert.ok(z, 'the curtain');
  for (const d of TRACK_DEFS) if (d.id !== 'eden') assert.ok(!(getTrack(d.id).soft || []).some(s => s.kind === 'spray'), `${d.id} has no water curtain`);
  const pass = withWater => { const race = new Race({ track: t, laps: 1, racers: [{ name: 'P1', shipId: 'kestrel', isPlayer: true }], seed: 1, countdown: 0, handling: 'classic', mode: 'race' }), r = race.racers[0];
    race.state = 'racing'; const i = z.i - 1; t.pointAt(i, 0, 0, r.ship.pos); r.ship.prevPos.copy(r.ship.pos); r.ti = i; r.s = i * t.D + 2.5; r.ship.quat = new Quat(); { const T = t.tan[z.i]; r.ship.vel.set(T.x * 150, T.y * 150, T.z * 150); }
    const kind = z.kind; if (!withWater) z.kind = 'none'; const ev = [], vels = [];
    try { for (let k = 0; k < 12; k++) { race.step(SIM_DT, { pitch: 0, yaw: 0, roll: 0 }); vels.push(r.ship.vel.clone()); ev.push(...race.events.filter(e => e.type === 'splash')); race.events.length = 0; } } finally { z.kind = kind; }
    return { ev, vels, hull: r.ship.hull }; };
  const a = pass(true), b = pass(false); assert.equal(a.ev.length, 1, 'one splash'); assert.equal(b.ev.length, 0);
  const k = a.vels.findIndex((v, n) => v.dist(b.vels[n]) > 1e-9); assert.ok(k >= 0, 'the water changed the ship\'s motion');
  const va = a.vels[k], vb = b.vels[k]; assert.ok(Math.abs(va.x - vb.x * WATER.keep) < 1e-6 && Math.abs(va.z - vb.z * WATER.keep) < 1e-6, 'speed kept: 98.5 %');
  assert.ok(Math.abs(va.y - (vb.y * WATER.keep - WATER.push)) < 1e-6, 'pushed down'); assert.equal(a.hull, b.hull, 'no damage');
});

test('Pelagos: nothing drawn in the corridor through its loops (the narrows deck spans only the narrows again)', () => {
  const out = execFileSync(process.execPath, [fileURLToPath(new URL('./v21-pelagos-loop.mjs', import.meta.url))], { encoding: 'utf8', maxBuffer: 1 << 24 });
  assert.match(out, /loop check passed/, out);
});
