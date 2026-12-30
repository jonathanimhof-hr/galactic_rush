// GALACTIC RUSH V13 — Battle Royale: the round's rules, simulated in Node (src/br/round.js on the Neon Spire arena).
// Determinism, the thrust (no automatic forward flight), elimination and the winner, kill attribution, the field's edge,
// the zone, spawn protection, the cannon's heat, stun and its immunity, shields and shield cells, bolts that end on
// buildings, traffic that moves only with the round's clock, and V13's own save keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getArena } from '../src/br/arena.js';
import { World } from '../src/br/collide.js';
import { BattleRound, RULES, NOCTRL } from '../src/br/round.js';
import { brPilots } from '../src/br/field.js';
import { createShipState, stepFlight, shipAxes } from '../src/sim/flight.js';
import { shipById, SIM_DT } from '../src/config.js';
import { Vec3, Quat } from '../src/math.js';
import { v32Key, installSaveKeys, SAVE_KEY } from '../src/savekeys.js';

const A = getArena('spire');
// the same arena without anything to fly into (flight and weapon rules on their own)
function open() { const o = Object.create(A), b = A.bounds; o.world = new World({ minX: b.minX - 200, maxX: b.maxX + 200, minZ: b.minZ - 200, maxZ: b.maxZ + 200 }); o.podLanes = []; o.lanes = []; o.pads = []; return o; }
const ctl = o => ({ ...NOCTRL, ...o });
const run = (rd, secs, c = null) => { const n = Math.round(secs / SIM_DT); for (let k = 0; k < n; k++) rd.step(SIM_DT, typeof c === 'function' ? c(rd) : c); };
const F = new Vec3(), U = new Vec3();
// two ships facing each other at a distance, in open air (a: the player, b: a pilot without AI)
function duel(dist = 120, o = {}) {
  const rd = new BattleRound({ arena: open(), pilots: [{ name: 'A', shipId: 'kestrel', isPlayer: true }, { name: 'B', shipId: 'kestrel', isPlayer: true }], seed: 3, countdown: 0, ...o });
  const [a, b] = rd.racers, p = new Vec3(A.bounds.cx, 0, A.bounds.cz); b.isPlayer = false; b.ai = { update: () => NOCTRL }; // b gets no controls: it only hovers
  a.ship.pos.copy(p).add(new Vec3(0, 0, -dist / 2)); a.ship.quat.identity(); b.ship.pos.copy(p).add(new Vec3(0, 0, dist / 2)); b.ship.quat.setAxisAngle(0, 1, 0, Math.PI);
  for (const r of rd.racers) { r.ship.prevPos.copy(r.ship.pos); r.ship.vel.set(0, 0, 0); r.safe.copy(r.ship.pos); }
  return rd;
}

test('a round is a function of the seed and the controls alone', () => {
  const play = (seed) => { const rd = new BattleRound({ arena: A, pilots: brPilots('ace', { shipId: 'kestrel', def: shipById('kestrel') }), seed, handling: 'relaxed' });
    const script = r => ctl({ thrust: (r.tick % 400) < 300, yaw: Math.sin(r.tick * 0.01) * 0.6, pitch: Math.cos(r.tick * 0.013) * 0.3, fire: r.tick % 90 < 30, boost: r.tick % 600 > 540 });
    run(rd, 40, script); return rd.fingerprint(); };
  const a = play(11), b = play(11), c = play(12);
  assert.equal(a, b, 'the same seed and controls give the same round'); assert.notEqual(a, c, 'another seed gives another round');
});

test('thrust: no forward flight without it, the race\'s acceleration with it, turning at rest', () => {
  const rd = new BattleRound({ arena: open(), pilots: [{ name: 'P', shipId: 'kestrel', isPlayer: true }], seed: 1, countdown: 0 }), r = rd.racers[0], s = r.ship, p0 = s.pos.clone();
  run(rd, 3, ctl({}));
  assert.ok(s.pos.dist(p0) < 1e-6 && s.vel.len() < 1e-9, `without thrust it stays where it is (moved ${s.pos.dist(p0)} m)`);
  // the race's flight model with the throttle full, the same controls: the same speeds
  const ref = createShipState(s.def); ref.pos.copy(s.pos); ref.quat.copy(s.quat); ref.throttle = 1; const env = { up: new Vec3(0, 1, 0), tan: null, assist: 0, sens: 1 }, sp = [], spRef = [];
  for (let k = 0; k < 600; k++) { rd.step(SIM_DT, ctl({ thrust: true })); stepFlight(ref, ctl({ thrust: true }), SIM_DT, env); if (k % 60 === 59) { sp.push(s.vel.len()); spRef.push(ref.vel.len()); } }
  sp.forEach((v, k) => assert.ok(Math.abs(v - spRef[k]) < 1e-6, `speed after ${k + 1} s: ${v} vs the race's ${spRef[k]}`));
  assert.ok(Math.abs(s.vel.len() - s.def.maxSpeed) < 0.01 * s.def.maxSpeed, `it reaches maxSpeed (${s.vel.len().toFixed(1)} of ${s.def.maxSpeed})`);
  // let go: it slows down on its normal drag and comes to rest, without falling
  const y = s.pos.y; let t = 0; while (s.vel.len() > 0.05 && t < 60) { rd.step(SIM_DT, ctl({})); t += SIM_DT; }
  assert.ok(s.vel.len() <= 0.05, `released, it comes to rest (after ${t.toFixed(1)} s)`); assert.ok(Math.abs(s.pos.y - y) < 1, 'no gravity: it hovers at its height');
  // at rest it still turns; the boost gives thrust of its own
  shipAxes(s.quat, F, U); const f0 = F.clone(); run(rd, 1, ctl({ yaw: 1 })); shipAxes(s.quat, F, U); assert.ok(f0.dot(F) < 0.9, 'it turns at rest'); assert.ok(s.vel.len() < 0.5, 'turning alone does not move it');
  run(rd, 1, ctl({ boost: true })); assert.ok(s.vel.len() > 60, `boost without thrust accelerates it (${s.vel.len().toFixed(0)} m/s)`);
});

test('elimination, places, the winner and the end of the round', () => {
  const rd = new BattleRound({ arena: A, pilots: brPilots('pro', null).concat([{ name: 'SIX', shipId: 'kestrel', level: brPilots('pro', null)[0].level }]), seed: 5, countdown: 0 });
  run(rd, 0.5); const ev = [];
  for (let k = 0; k < 4; k++) { rd.hurt(rd.racers[k], null, 1000, 'wall'); rd.step(SIM_DT); ev.push(...rd.events.filter(e => e.type === 'eliminated')); rd.events.length = 0; }
  assert.deepEqual(ev.map(e => e.place), [6, 5, 4, 3]); assert.equal(rd.alive, 2); assert.equal(rd.state, 'fighting');
  assert.ok(ev.every(e => e.cause === 'crashed' && !e.by), 'nobody hit them: crashed');
  rd.hurt(rd.racers[4], null, 1000, 'wall'); rd.step(SIM_DT);
  assert.equal(rd.state, 'finished'); assert.equal(rd.winner, rd.racers[5]); assert.ok(rd.events.some(e => e.type === 'roundOver' && e.r === rd.racers[5]));
  const res = rd.results(); assert.deepEqual(res.map(r => r.place), [1, 2, 3, 4, 5, 6]); assert.equal(res[0].name, 'SIX');
  // no respawn: an eliminated ship stays out
  const out = rd.racers[0]; run(rd, 2); assert.equal(out.wrecked, true); assert.equal(out.ship.hull, 0);
});

test('a kill counts for whoever did damage in the last 5 s; otherwise it is the zone or a crash', () => {
  const rd = duel(140), [a, b] = rd.racers; run(rd, 3.2, ctl({})); // past the spawn protection
  rd.step(SIM_DT, ctl({ fire: true })); let hit = null; for (let k = 0; k < 120 && !hit; k++) { rd.step(SIM_DT, ctl({})); hit = rd.events.find(e => e.type === 'ionHit'); rd.events.length = 0; }
  assert.ok(hit && hit.by === a && hit.r === b, 'the bolt hits B'); assert.equal(b.ship.hull, b.hull0 - RULES.boltDamage); assert.equal(a.hits, 1); assert.equal(a.dealt, RULES.boltDamage);
  run(rd, 3, ctl({})); rd.hurt(b, null, 1000, 'zone'); rd.step(SIM_DT, ctl({}));
  assert.equal(b.wrecked, true); assert.equal(b.outBy, a); assert.equal(b.outCause, 'pilot'); assert.equal(a.kills, 1);
  const rd2 = duel(140), [a2, b2] = rd2.racers; run(rd2, 3.2, ctl({})); rd2.hurt(b2, a2, 10, 'bolt'); run(rd2, 5.2, ctl({})); rd2.hurt(b2, null, 1000, 'zone'); rd2.step(SIM_DT, ctl({}));
  assert.equal(b2.outBy, null); assert.equal(b2.outCause, 'zone'); assert.equal(a2.kills, 0);
});

test('the field\'s edge pushes back softly, never damages, never lets a ship far out', () => {
  const rd = new BattleRound({ arena: open(), pilots: [{ name: 'P', shipId: 'lancer', isPlayer: true }], seed: 1, countdown: 0 }), r = rd.racers[0], s = r.ship, b = A.bounds;
  s.pos.set(b.maxX - 20, 0, b.cz); s.prevPos.copy(s.pos); s.quat.setAxisAngle(0, 1, 0, Math.PI / 2); // facing +X, out of the field
  let worst = 0; for (let k = 0; k < 120 * 12; k++) { rd.step(SIM_DT, ctl({ thrust: true })); worst = Math.max(worst, s.pos.x - b.maxX); }
  assert.ok(worst <= RULES.edgeHard + 1e-6, `never more than ${RULES.edgeHard} m out (${worst.toFixed(1)} m)`); assert.ok(worst > 1, 'it does get out a little (soft)');
  assert.equal(s.hull, s.def.hull, 'no damage'); assert.ok(r.edge < 0, 'the HUD knows it is outside');
  run(rd, 8, ctl({})); assert.ok(s.pos.x < b.maxX, `released, it is pushed back in (${(s.pos.x - b.maxX).toFixed(1)} m)`);
});

test('the zone: start after 60 s, stages every 45 s, down to 150 m, rising damage outside, free air at its centre', () => {
  const rd = new BattleRound({ arena: A, pilots: [{ name: 'P', shipId: 'kestrel', isPlayer: true }], seed: 9, countdown: 0 }), Z = RULES.zone, z = {};
  rd.zone.fx !== undefined && Object.assign(z, rd.zone);
  const at = t => rd.zoneAt(t, { ...rd.zone });
  assert.equal(at(30).r, Z.radii[0]); assert.equal(at(30).dps, 0); assert.ok(Math.abs(at(30).next - 30) < 1e-9);
  for (let s = 1; s < Z.radii.length; s++) { const t = Z.start + (s - 1) * Z.every; assert.equal(at(t + Z.shrink + 1).r, Z.radii[s], `stage ${s} radius`); assert.equal(at(t + 1).dps, Z.dps[s], `stage ${s} damage`); assert.ok(at(t + 1).shrinking); }
  for (let s = 2; s < Z.dps.length; s++) assert.ok(Z.dps[s] > Z.dps[s - 1], 'the damage rises with every stage');
  const fin = at(Z.start + 4 * Z.every + Z.shrink + 1); assert.equal(fin.r, 150); assert.ok(Math.hypot(fin.x - rd.zone.fx, fin.z - rd.zone.fz) < 1e-6);
  assert.ok(A.inField(fin.x, 0, fin.z, 150), 'the final zone lies inside the field'); assert.ok(A.nav.reachable(fin.x, (A.bounds.y0 + A.bounds.y1) / 2, fin.z), 'its centre is in free air');
  const b = A.bounds; let free = 0; for (let k = 0; k < 24; k++) { const a = k * 2.399963, rr = 150 * Math.sqrt((k + 0.5) / 24) * 0.9, y = b.y0 + 60 + ((k * 7) % 24) / 24 * (b.y1 - b.y0 - 120); if (A.nav.reachable(fin.x + Math.cos(a) * rr, y, fin.z + Math.sin(a) * rr)) free++; }
  assert.ok(free >= 14, `mostly open air in the final zone (${free} of 24 points over all heights)`);
  // a ship outside loses hull at the stage's rate
  const r = rd.racers[0], o = new Vec3(rd.zone.fx > A.bounds.cx ? A.bounds.minX + 60 : A.bounds.maxX - 60, -100, rd.zone.fz > A.bounds.cz ? A.bounds.minZ + 60 : A.bounds.maxZ - 60);
  const rd2 = new BattleRound({ arena: open(), pilots: [{ name: 'P', shipId: 'halberd', isPlayer: true }, { name: 'Q', shipId: 'kestrel', isPlayer: true }], seed: 9, countdown: 0 }), q = rd2.racers[0];
  run(rd2, Z.start + 2 * Z.every + Z.shrink + 0.5, rr => { q.ship.pos.set(rr.zone.x, -100, rr.zone.z); q.ship.vel.set(0, 0, 0); return ctl({}); }); // held inside until stage 3
  assert.equal(q.ship.hull, q.hull0, 'no damage inside the zone'); run(rd2, 0.5, rr => { q.ship.pos.copy(o); q.ship.vel.set(0, 0, 0); return ctl({}); }); const h0 = q.ship.hull; run(rd2, 2, rr => { q.ship.pos.copy(o); q.ship.vel.set(0, 0, 0); return ctl({}); });
  assert.ok(q.outside, 'it is outside'); assert.ok(Math.abs(h0 - q.ship.hull - 2 * Z.dps[3]) < 0.05, `stage 3: ${Z.dps[3]} hull/s (${(h0 - q.ship.hull).toFixed(2)} in 2 s)`);
});

test('spawn protection: 3 s in which hits do no damage', () => {
  const rd = duel(100), [a, b] = rd.racers; rd.step(SIM_DT, ctl({ fire: true })); const ev = []; for (let k = 0; k < 60; k++) { rd.step(SIM_DT, ctl({})); ev.push(...rd.events); rd.events.length = 0; }
  assert.ok(ev.some(e => e.type === 'shieldBlock' && e.r === b), 'the bolt is blocked'); assert.equal(b.ship.hull, b.hull0); assert.ok(b.ship.invuln > 0 && b.ship.invuln <= RULES.spawnProtect);
  run(rd, RULES.spawnProtect, ctl({})); assert.equal(b.ship.invuln, 0); rd.step(SIM_DT, ctl({ fire: true })); run(rd, 0.5, ctl({})); assert.equal(b.ship.hull, b.hull0 - RULES.boltDamage, 'after it, a hit counts');
});

test('the cannon: 0.6 s between shots, overheats after about 8 shots in a row, then 2.5 s to cool', () => {
  const rd = duel(400), a = rd.racers[0], shots = []; let over = -1;
  for (let k = 0; k < 120 * 12; k++) { rd.step(SIM_DT, ctl({ fire: true })); for (const e of rd.events) { if (e.type === 'fire' && e.r === a) shots.push(rd.time); if (e.type === 'overheat' && over < 0) over = rd.time; } rd.events.length = 0; }
  const before = shots.filter(t => t <= over + 1e-9);
  assert.equal(before.length, 8, `overheats on shot ${before.length}`); for (let k = 1; k < before.length; k++) assert.ok(Math.abs(before[k] - before[k - 1] - RULES.fireRate) < SIM_DT * 1.01, 'fire rate 0.6 s');
  const next = shots.find(t => t > over + 1e-9); assert.ok(next - over >= RULES.overheat - 1e-9 && next - over < RULES.overheat + 0.1, `the next shot ${(next - over).toFixed(2)} s after the overheat`);
});

test('stun 0.35 s per hit, then 1.5 s of immunity; shield charges and shield cells', () => {
  const rd = duel(100), [a, b] = rd.racers; run(rd, 3.2, ctl({})); rd.step(SIM_DT, ctl({ fire: true })); let k = 0; while (b.ship.hull === b.hull0 && k++ < 120) rd.step(SIM_DT, ctl({}));
  assert.ok(Math.abs(b.ship.stun - RULES.stun) < 0.02, `stunned ${b.ship.stun.toFixed(2)} s`); run(rd, 0.62, ctl({})); rd.step(SIM_DT, ctl({ fire: true })); k = 0; const h = b.ship.hull; while (b.ship.hull === h && k++ < 120) rd.step(SIM_DT, ctl({}));
  assert.equal(b.ship.hull, h - RULES.boltDamage, 'the second hit does damage'); assert.equal(b.ship.stun, 0, 'but does not stun again inside the immunity');
  // shields: two charges, 3 s each; a shield cell gives one back, never more than two
  const rd2 = duel(100), p = rd2.racers[0]; rd2.step(SIM_DT, ctl({ shield: true })); assert.equal(p.shieldCharges, 1); assert.ok(p.ship.shield > 2.9);
  run(rd2, 3.1, ctl({})); rd2.step(SIM_DT, ctl({ shield: true })); rd2.step(SIM_DT, ctl({ shield: true })); assert.equal(p.shieldCharges, 0, 'no charge left');
  const cell = rd2.cells.find(c => c.kind === 'shield'); p.ship.pos.copy(cell.p); rd2.step(SIM_DT, ctl({})); assert.equal(p.shieldCharges, 1); assert.equal(cell.active, false); p.ship.pos.y += 40;
  run(rd2, RULES.shieldCellRespawn + 0.1, ctl({})); assert.equal(cell.active, true, 'the cell comes back'); p.shieldCharges = 2; p.ship.pos.copy(cell.p); rd2.step(SIM_DT, ctl({})); assert.equal(p.shieldCharges, 2); assert.equal(cell.active, true, 'a full ship leaves it');
});

test('bolts end on buildings, where the building is', () => {
  const rd = new BattleRound({ arena: A, pilots: [{ name: 'P', shipId: 'kestrel', isPlayer: true }], seed: 2, countdown: 0 }), r = rd.racers[0], s = r.ship, out = {}; let n = 0;
  for (const I of A.buildings.filter((I, k) => k % 23 === 0).slice(0, 30)) { // aim at the side of a building from 60 m
    const c = new Vec3((I.x0 + I.x1) / 2, Math.min(I.y1 - 5, A.bounds.y0 + 80), (I.z0 + I.z1) / 2), d = new Vec3(1, 0, 0.3).normalize(), from = c.clone().addScaled(d, -Math.max(I.x1 - I.x0, I.z1 - I.z0) - 60);
    const hit = A.world.raycast(from.x, from.y, from.z, d.x, d.y, d.z, 400, out); if (hit < 3 || !A.free(from.x, from.y, from.z, 3) || !A.inField(from.x, from.y, from.z, 60)) continue;
    s.pos.copy(from); s.prevPos.copy(from); s.vel.set(0, 0, 0); s.quat.setAxisAngle(0, 1, 0, Math.atan2(d.x, d.z)); r.fireCd = 0; r.overheat = 0; r.heat = 0; rd.events.length = 0;
    rd.step(SIM_DT, ctl({ fire: true })); let end = rd.events.find(e => e.type === 'boltEnd'); for (let k = 0; k < 200 && !end; k++) { rd.step(SIM_DT, ctl({})); end = rd.events.find(e => e.type === 'boltEnd'); }
    assert.ok(end && end.solid, 'the bolt ends on something solid'); const want = from.clone().addScaled(d, hit); assert.ok(end.pos.dist(want) < 4, `where the building is (${end.pos.dist(want).toFixed(2)} m off)`); n++; }
  assert.ok(n >= 6, `${n} buildings shot`);
});

test('traffic moves only with the round\'s clock', () => {
  // two rounds with different histories: at the same clock the traffic is in the same place, to the bit
  const mk = () => new BattleRound({ arena: A, pilots: brPilots('pro', null), seed: 2, countdown: 0 }), r1 = mk(), r2 = new BattleRound({ arena: A, pilots: brPilots('legend', null), seed: 8, countdown: 0 });
  run(r1, 7.5); run(r2, 7.5); assert.equal(r1.time, r2.time);
  for (const L of A.lanes) for (let k = 0; k < L.n; k++) { const P1 = [0, 0, 0], P2 = [0, 0, 0]; A.vehiclePos(L, k, r1.time, P1); A.vehiclePos(L, k, r2.time, P2); assert.deepEqual(P1, P2); }
  for (const pl of A.podLanes) for (let k = 0; k < pl.lane.n; k++) { const q = new Vec3(), q2 = new Vec3(); A.podPos(pl, k, r1.time, q); A.podPos(pl, k, r2.time, q2); assert.equal(q.dist(q2), 0); }
  // and a contact with a vehicle depends on the clock only: the same query gives the same answer before and after other queries
  const L = A.lanes[0], P = [0, 0, 0]; A.vehiclePos(L, 0, 3.25, P); const c1 = {}, c2 = {}; A.trafficContact(P[0], P[1] + 1, P[2], 2.2, 3.25, c1); A.trafficContact(P[0] + 50, P[1], P[2], 2.2, 9, {}); A.trafficContact(P[0], P[1] + 1, P[2], 2.2, 3.25, c2);
  assert.ok(c1.pen > 0); assert.deepEqual(c1, c2);
});

test("V32 keeps its own save keys: V31's saves (else V30's, V29's, V28's, V27's, V26's, V25's, V24's, V23's, V22's, V21's, V20's, V19's, V18's, V17's, V16's, V15's, V14's, V13's, V12's) are copied once, and none is ever written", () => {
  assert.equal(v32Key('galactic-rush.v12'), 'galactic-rush.v32'); assert.equal(v32Key('galactic-rush.profile.v12.bak'), 'galactic-rush.profile.v32.bak');
  assert.equal(v32Key('galactic-rush.v12.acct.u1.career'), 'galactic-rush.v32.acct.u1.career'); assert.equal(v32Key('galactic-rush.mp'), 'galactic-rush.v32.mp'); assert.equal(v32Key('galactic-rush.mp.session'), 'galactic-rush.v32.mp.session');
  assert.equal(v32Key('galactic-rush.v1'), 'galactic-rush.v1'); assert.equal(v32Key('galactic-rush.profile'), 'galactic-rush.profile'); assert.equal(v32Key(SAVE_KEY), SAVE_KEY); assert.equal(v32Key('galactic-rush.v32.br'), 'galactic-rush.v32.br');
  for (const v of [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]) assert.equal(v32Key(`galactic-rush.v${v}`), `galactic-rush.v${v}`, `V${v}'s keys are never V32's`);
  const mkStorage = () => class Storage { constructor(o) { this.m = new Map(Object.entries(o)); this.writes = []; } get length() { return this.m.size; } key(i) { return [...this.m.keys()][i] ?? null; }
    getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.writes.push(k); this.m.set(k, String(v)); } removeItem(k) { this.writes.push('-' + k); this.m.delete(k); } }, Storage = mkStorage();
  // a browser with V12's to V31's saves: V31's are the newest and win; what only an older version saved comes from the newest that saved it
  const ls = new Storage({ 'galactic-rush.v12': '{"best":1}', 'galactic-rush.profile.v12': '{"p":12}', 'galactic-rush.mp': '{"name":"ACE"}', 'galactic-rush.v1': '{"old":1}',
    'galactic-rush.v13': '{"best":13}', 'galactic-rush.profile.v13': '{"p":13}', 'galactic-rush.v13.mp': '{"name":"V13ACE"}', 'galactic-rush.v13.br': '{"rounds":4}', 'galactic-rush.v13.v12-copied': '{}',
    'galactic-rush.v14': '{"best":14}', 'galactic-rush.profile.v14': '{"p":14}', 'galactic-rush.v14.br': '{"rounds":9}', 'galactic-rush.v14.v13-copied': '{}',
    'galactic-rush.v15': '{"best":15}', 'galactic-rush.profile.v15': '{"p":15}', 'galactic-rush.v15.br': '{"rounds":11}', 'galactic-rush.v15.v14-copied': '{}',
    'galactic-rush.v16': '{"best":16}', 'galactic-rush.profile.v16': '{"p":16}', 'galactic-rush.v16.v15-copied': '{}',
    'galactic-rush.v17': '{"best":17}', 'galactic-rush.profile.v17': '{"p":17}', 'galactic-rush.v17.v16-copied': '{}', 'galactic-rush.v17.br': '{"rounds":12}',
    'galactic-rush.v18': '{"best":18}', 'galactic-rush.profile.v18': '{"p":18}', 'galactic-rush.v18.v17-copied': '{}', 'galactic-rush.v18.br': '{"rounds":13}',
    'galactic-rush.v19': '{"best":19}', 'galactic-rush.profile.v19': '{"p":19}', 'galactic-rush.v19.v18-copied': '{}', 'galactic-rush.v19.br': '{"rounds":14}',
    'galactic-rush.v20': '{"best":20}', 'galactic-rush.profile.v20': '{"p":20}', 'galactic-rush.v20.v19-copied': '{}', 'galactic-rush.v20.br': '{"rounds":15}',
    'galactic-rush.v21': '{"best":21}', 'galactic-rush.profile.v21': '{"p":21}', 'galactic-rush.v21.v20-copied': '{}', 'galactic-rush.v21.br': '{"rounds":16}',
    'galactic-rush.v22': '{"best":22}', 'galactic-rush.profile.v22': '{"p":22}', 'galactic-rush.v22.v21-copied': '{}', 'galactic-rush.v22.br': '{"rounds":17}',
    'galactic-rush.v23': '{"best":23}', 'galactic-rush.profile.v23': '{"p":23}', 'galactic-rush.v23.v22-copied': '{}', 'galactic-rush.v23.br': '{"rounds":18}',
    'galactic-rush.v24': '{"best":24}', 'galactic-rush.profile.v24': '{"p":24}', 'galactic-rush.v24.v23-copied': '{}', 'galactic-rush.v24.br': '{"rounds":19}',
    'galactic-rush.v25': '{"best":25}', 'galactic-rush.profile.v25': '{"p":25}', 'galactic-rush.v25.v24-copied': '{}', 'galactic-rush.v25.br': '{"rounds":20}',
    'galactic-rush.v26': '{"best":26}', 'galactic-rush.profile.v26': '{"p":26}', 'galactic-rush.v26.v25-copied': '{}', 'galactic-rush.v26.br': '{"rounds":21}',
    'galactic-rush.v27': '{"best":27}', 'galactic-rush.profile.v27': '{"p":27}', 'galactic-rush.v27.v26-copied': '{}', 'galactic-rush.v27.br': '{"rounds":22}',
    'galactic-rush.v28': '{"best":28}', 'galactic-rush.profile.v28': '{"p":28}', 'galactic-rush.v28.v27-copied': '{}', 'galactic-rush.v28.br': '{"rounds":23}',
    'galactic-rush.v29': '{"best":29}', 'galactic-rush.profile.v29': '{"p":29}', 'galactic-rush.v29.v28-copied': '{}', 'galactic-rush.v29.br': '{"rounds":24}',
    'galactic-rush.v30': '{"best":30}', 'galactic-rush.profile.v30': '{"p":30}', 'galactic-rush.v30.v29-copied': '{}', 'galactic-rush.v30.br': '{"rounds":25}',
    'galactic-rush.v31': '{"best":31}', 'galactic-rush.profile.v31': '{"p":31}', 'galactic-rush.v31.v30-copied': '{}', 'galactic-rush.v31.br': '{"rounds":26}',
    'galactic-rush.v12.acct.u1.career': '{"c":12}', 'galactic-rush.v14.acct.u1.career': '{"c":14}' });
  const g = { Storage, localStorage: ls }; assert.equal(installSaveKeys(g), true);
  assert.equal(ls.m.get('galactic-rush.v32'), '{"best":31}'); assert.equal(ls.m.get('galactic-rush.profile.v32'), '{"p":31}'); assert.equal(ls.m.get('galactic-rush.v32.mp'), '{"name":"V13ACE"}', 'only V13 had it (V31 to V14 had none)');
  assert.equal(ls.m.get('galactic-rush.v32.br'), '{"rounds":26}', 'V31 had it'); assert.equal(ls.m.get('galactic-rush.v32.acct.u1.career'), '{"c":14}', 'V14 had it (V31 to V15 had none), V14\'s beats V12\'s');
  assert.ok(['v12', 'v13', 'v14', 'v15', 'v16', 'v17', 'v18', 'v19', 'v20', 'v21', 'v22', 'v23', 'v24', 'v25', 'v26', 'v27', 'v28', 'v29', 'v30'].every(v => !ls.m.has(`galactic-rush.v32.${v}-copied`)), 'the older versions\' own markers are not copied');
  const before = ls.writes.length;
  ls.setItem('galactic-rush.v12', '{"best":2}'); ls.setItem('galactic-rush.profile.v12', '{"p":32}'); ls.removeItem('galactic-rush.mp');
  for (const v of [31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13]) assert.equal(ls.m.get(`galactic-rush.v${v}`), `{"best":${v}}`, `V${v}'s own record stays`); assert.equal(ls.m.get('galactic-rush.v12'), '{"best":1}', 'V12\'s own record stays');
  assert.equal(ls.m.get('galactic-rush.profile.v31'), '{"p":31}'); assert.equal(ls.m.get('galactic-rush.profile.v30'), '{"p":30}'); assert.equal(ls.m.get('galactic-rush.profile.v29'), '{"p":29}'); assert.equal(ls.m.get('galactic-rush.profile.v28'), '{"p":28}'); assert.equal(ls.m.get('galactic-rush.profile.v27'), '{"p":27}'); assert.equal(ls.m.get('galactic-rush.profile.v26'), '{"p":26}'); assert.equal(ls.m.get('galactic-rush.profile.v25'), '{"p":25}'); assert.equal(ls.m.get('galactic-rush.profile.v24'), '{"p":24}'); assert.equal(ls.m.get('galactic-rush.profile.v23'), '{"p":23}'); assert.equal(ls.m.get('galactic-rush.profile.v22'), '{"p":22}'); assert.equal(ls.m.get('galactic-rush.profile.v21'), '{"p":21}'); assert.equal(ls.m.get('galactic-rush.profile.v20'), '{"p":20}'); assert.equal(ls.m.get('galactic-rush.profile.v19'), '{"p":19}'); assert.equal(ls.m.get('galactic-rush.profile.v18'), '{"p":18}'); assert.equal(ls.m.get('galactic-rush.profile.v17'), '{"p":17}'); assert.equal(ls.m.get('galactic-rush.v13.mp'), '{"name":"V13ACE"}'); assert.equal(ls.m.get('galactic-rush.mp'), '{"name":"ACE"}');
  assert.equal(ls.getItem('galactic-rush.v12'), '{"best":2}', 'V32 reads its own');
  assert.ok(!ls.writes.some(k => /v(1[2-9]|2[0-9]|3[01])(\.|$)|profile\.v(1[2-9]|2[0-9]|3[01])|^-?galactic-rush\.mp$/.test(k)), `no write to a V12-V31 key: ${ls.writes}`); assert.ok(ls.writes.length > before);
  // the copy happens once: a later V31 save does not overwrite V32's
  const S2 = mkStorage(), ls2 = new S2({ 'galactic-rush.v31': 'a' }), g2 = { Storage: S2, localStorage: ls2 };
  installSaveKeys(g2); assert.equal(ls2.m.get('galactic-rush.v32'), 'a'); ls2.m.set('galactic-rush.v31', 'b'); assert.equal(installSaveKeys(g2), false, 'installed once'); assert.equal(ls2.getItem('galactic-rush.v12'), 'a');
  // without V31's saves, V30's are copied
  const S3 = mkStorage(), ls3 = new S3({ 'galactic-rush.v30': 'x', 'galactic-rush.v29': 'y' }); installSaveKeys({ Storage: S3, localStorage: ls3 }); assert.equal(ls3.m.get('galactic-rush.v32'), 'x');
});
