// GALACTIC RUSH V14 — Battle Royale on Foundry Trench: the arena's rules, and Neon Spire unchanged from V13.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getArena } from '../src/br/arena.js';
import { BattleRound, NOCTRL } from '../src/br/round.js';
import { LEVELS } from '../src/br/ai.js';
import { brPilots, rivalDef } from '../src/br/field.js';
import { meshFromGeo } from '../src/br/collide.js';
import { trenchGeometry } from '../src/render/courses/trench.js';
import { getTrack } from '../src/sim/tracks.js';
import { SIM_DT } from '../src/config.js';
import { Vec3, Quat } from '../src/math.js';

const A = getArena('foundry'), t = A.track, b = A.bounds, SH = ['kestrel', 'lancer', 'wisp', 'halberd', 'corsair', 'kestrel'];
const quiet = () => ({ update: () => ({ ...NOCTRL }) });
const solo = (seed = 3) => { const rd = new BattleRound({ arena: A, pilots: brPilots('pro', null), seed, countdown: 0 }); for (const r of rd.racers) r.ai = quiet(); return rd; };
const place = (r, p, v = new Vec3()) => { const s = r.ship; s.pos.copy(p); s.prevPos.copy(p); s.vel.copy(v); s.ang.set(0, 0, 0); r.safe.copy(p); s.invuln = 0; s.shield = 0; s.stun = 0; };
const hash = T => { let h = 2166136261 >>> 0; const u = new Uint32Array(T.buffer, T.byteOffset, T.length); for (let k = 0; k < u.length; k++) h = Math.imul(h ^ u[k], 16777619) >>> 0; return h + ':' + T.length; };
const voidPoint = () => { for (let k = 0; k < 4000; k++) { const x = b.minX + 100 + (k * 37 % 1800), z = b.minZ + 100 + (k * 61 % 1800); if (A.deckAt(x, z) === 0 && A.free(x, A.def.deck + 40, z, 30)) return new Vec3(x, A.def.deck + 40, z); } throw new Error('no void point'); };

test('the arena collides with the very geometry the race draws the course from', () => {
  // the collision meshes are exactly what the collision builder makes of trenchGeometry()'s geometry (a fresh call)
  const G = trenchGeometry(getTrack('foundry')), want = new Set();
  for (const v of G.ch.m.values()) if (v.geo.i.length) want.add(hash(meshFromGeo(v.geo.build()).tri));
  for (const v of G.spans.m.values()) if (v.geo.i.length) want.add(hash(meshFromGeo(v.geo.build()).tri));
  for (const g of [G.big, G.bigLit, G.lampG, G.lava]) want.add(hash(meshFromGeo(g.build()).tri));
  const have = new Set(A.buildings.map(I => hash(I.mesh.tri)));
  assert.equal(have.size, want.size); for (const h of want) assert.ok(have.has(h));
  assert.ok(A.buildings.length > 100 && A.world.tris > 400000, `${A.buildings.length} meshes, ${A.world.tris} triangles`);
  // the laser emitters, girders and pads are solid; the pads' energy film and the laser beams are not
  assert.ok(A.structures.some(s => s.kind === 'emitter' && s.solid) && A.structures.some(s => s.kind === 'girder' && s.solid) && A.structures.some(s => s.kind === 'pad' && s.solid));
  assert.ok(A.structures.filter(s => !s.solid).every(s => s.kind === 'energy'));
});

test('the deck map: the trench, the rim deck around it, the energy floor beyond', () => {
  let trench = 0, deck = 0;
  for (let i = 0; i < t.N; i += 7) for (const s of [-1, 1]) {
    const a = t.pointAt(i, s * (t.w[i] - 3), 0), c = t.pointAt(i, s * (t.w[i] + 12), t.h[i]);
    assert.equal(A.deckAt(a.x, a.z), 2, `sample ${i}: the corridor is trench`); assert.ok(A.trenchSample(a.x, a.z) >= 0); trench++;
    if (A.deckAt(c.x, c.z) === 1) deck++; }
  assert.ok(deck > trench * 0.6, `rim deck beside the trench: ${deck} of ${trench}`);
  const v = voidPoint(); assert.equal(A.deckAt(v.x, v.z), 0); assert.equal(A.floorY(v.x, v.z), A.def.deck);
  const i = 500, p = t.pointAt(i, 0, 0); assert.ok(A.floorY(p.x, p.z) < t.pointAt(i, 0, -t.h[i]).y, 'in the trench the floor is the slag under the floor plates');
  assert.ok(A.inTrench(p.x, p.y, p.z) && !A.inTrench(v.x, v.y, v.z));
});

test('the energy floor beyond the rim deck holds a ship like a surface, without damage; in the trench a ship flies below the deck', () => {
  const rd = solo(), r = rd.player || rd.racers[0], s = r.ship; r.ai = null; const v = voidPoint();
  place(r, v, new Vec3(30, -260, 10)); const hull = s.hull; let low = 1e9;
  for (let k = 0; k < 240; k++) { rd.step(SIM_DT, NOCTRL); low = Math.min(low, s.pos.y); }
  assert.ok(low >= A.def.deck + s.def.radius - 1e-9, `lowest ${low.toFixed(3)}`); assert.equal(s.hull, hull, 'no damage from the floor');
  assert.ok(r.edge < 25, 'close to the energy floor: the edge warning');
  // in the trench: well below the deck, and no edge warning from the field's box below the trench
  const i = 300, p = t.pointAt(i, 0, -t.h[i] * 0.3); place(r, p); rd.step(SIM_DT, NOCTRL);
  assert.ok(s.pos.y < A.def.deck - 5 && Math.abs(s.pos.y - p.y) < 0.5, `in the trench at ${s.pos.y.toFixed(1)}`); assert.ok(r.edge > 70, `edge ${r.edge.toFixed(0)} m`);
});

test('bolts end at the energy floor; the rim deck and the trench stop them where they are', () => {
  const rd = solo(), r = rd.racers[0], s = r.ship; r.ai = null; const v = voidPoint(), q = new Quat();
  place(r, v); s.quat.copy(q.setAxisAngle(1, 0, 0, 1.2)); s.prevQuat.copy(s.quat); rd.events.length = 0; rd.step(SIM_DT, { ...NOCTRL, fire: true });
  let end = null; for (let k = 0; k < 200 && !end; k++) { end = rd.events.find(e => e.type === 'boltEnd'); rd.events.length = 0; if (!end) rd.step(SIM_DT, NOCTRL); }
  assert.ok(end && end.edge, 'absorbed by the floor'); assert.ok(Math.abs(end.pos.y - A.def.deck) < 6, `at ${end.pos.y.toFixed(1)}`);
});

test('laser gates: the race\'s rule, on the round\'s clock, in the gate\'s half only, not through a shield', () => {
  const L = A.lasers[0]; assert.ok(A.lasers.length === t.lasers.length && A.lasers.length > 0);
  const on = L.phase >= 0 ? (L.period - L.phase % L.period) % L.period + 0.2 : 0.2, off = on + L.on + 0.2; // round times when it is on and off
  assert.ok(A.laserOn(L, on) && !A.laserOn(L, off));
  const cross = (time, x, y, shield) => { const rd = solo(), r = rd.racers[0], s = r.ship; r.ai = null; rd.time = time - SIM_DT;
    const a = t.pointAt(L.i - 1, x, y), c = t.pointAt(L.i + 1, x, y); place(r, a, new Vec3().subVectors(c, a).scale(1 / SIM_DT / 1.2)); s.prevPos.copy(a); if (shield) s.shield = 2;
    s.pos.lerpVectors(a, c, 0.9); const hull = s.hull; rd.events.length = 0; rd.laserGates(r); return { lost: hull - s.hull, hit: rd.events.some(e => e.type === 'laserHit'), stun: s.stun }; };
  const half = { L: [-L.w / 2, 0], R: [L.w / 2, 0], T: [0, L.h / 2], B: [0, -L.h / 2] }[L.side], other = half.map(v => -v);
  const rdT = solo(); rdT.time = on; // (laserGates uses the round's clock)
  let r1 = cross(on, ...half); assert.equal(r1.lost, 16); assert.ok(r1.hit && r1.stun > 0);
  r1 = cross(off, ...half); assert.equal(r1.lost, 0); assert.ok(!r1.hit);
  r1 = cross(on, ...other); assert.equal(r1.lost, 0, 'the other half is open');
  r1 = cross(on, ...half, true); assert.equal(r1.lost, 0); assert.ok(r1.hit, 'a shielded ship goes through unharmed');
  // a ship knocked out by a laser with nobody's damage in its last 5 s counts as crashed
  const rd = solo(), r = rd.racers[0]; r.ai = null; r.ship.hull = 10; rd.hurt(r, null, 16, 'laser'); rd.eliminate(); assert.equal(r.outCause, 'crashed');
});

test('the movers are traffic on the round\'s clock and collide where they are drawn', () => {
  const f = A.flyers.find(x => x.name === 'patrol'), P1 = A.flyerPose(f, 12.5).clone(), r1 = new BattleRound({ arena: A, pilots: brPilots('pro', null), seed: 2, countdown: 0 }), r2 = new BattleRound({ arena: A, pilots: brPilots('legend', null), seed: 9, countdown: 0 });
  for (let k = 0; k < 600; k++) { r1.step(SIM_DT); r2.step(SIM_DT); } assert.equal(r1.time, r2.time);
  const p1 = A.flyerPose(f, r1.time).clone(), p2 = A.flyerPose(f, r2.time).clone(); assert.equal(p1.dist(p2), 0); assert.ok(p1.dist(P1) > 1, 'it moves');
  // a ship where the patrol craft is: a contact; a bolt along its path ends on it
  const C = {}; assert.ok(A.trafficContact(P1.x, P1.y + 2, P1.z, 2.2, 12.5, C) && C.kind === 'flyer');
  assert.ok(!A.trafficContact(P1.x, P1.y + 40, P1.z, 2.2, 12.5, {}));
  const h = A.trafficRay(P1.x, P1.y + 60, P1.z, 0, -1, 0, 120, 12.5); assert.ok(h > 50 && h < 60, `bolt hits its top at ${h.toFixed(2)} m`);
  // the haulers stay above the field: their lowest point over a whole line is above the ceiling
  for (const H of A.flyers.filter(x => x.name === 'hauler')) for (let s = 0; s < 400; s += 1) assert.ok(A.flyerPose(H, s).y - 10 > b.y1);
});

test('routes into, along and out of the trench run inside the corridor and end at the goal', () => {
  const up = new Vec3(b.cx, 120, b.cz), i = 640, low = t.pointAt(i, t.lineX[i], t.lineY[i]);
  const down = A.route(up.x, up.y, up.z, low.x, low.y, low.z); assert.ok(down && down.length > 2); assert.ok(down[down.length - 1].dist(low) < 1e-6);
  const inside = down.filter(q => A.inTrench(q.x, q.y, q.z)); assert.ok(inside.length >= 1);
  for (const q of inside) assert.ok(A.free(q.x, q.y, q.z, 2.5), 'trench waypoints in free air');
  const back = A.route(low.x, low.y, low.z, up.x, up.y, up.z); assert.ok(back && back.some(q => q.y > A.def.deck + 20), 'out of the top');
  const j = (i + 300) % t.N, far = t.pointAt(j, t.lineX[j], t.lineY[j]), along = A.route(low.x, low.y, low.z, far.x, far.y, far.z);
  assert.ok(along.every(q => A.inTrench(q.x, q.y, q.z)), 'along: all in the trench'); assert.ok(along.length > 20);
  // every opening the routes use is open overhead
  for (let k = 0; k < t.N; k++) if (A.open[k]) { const p = t.pointAt(k, 0, 0); assert.ok(A.world.raycast(p.x, p.y, p.z, 0, 1, 0, A.def.deck + 30 - p.y) < 0 || !A.free(p.x, p.y, p.z, 2), `sample ${k}`); }
});

test('spawns, pickups and the zone: free, in open air, above the deck', () => {
  for (const s of A.spawns) { assert.ok(A.free(s.p.x, s.p.y, s.p.z, 30) && A.nav.reachable(s.p.x, s.p.y, s.p.z) && !A.inTrench(s.p.x, s.p.y, s.p.z) && s.p.y > A.def.deck + 50); }
  assert.equal(A.cells.filter(c => !c.course && c.kind === 'energy').length, 14); assert.equal(A.cells.filter(c => c.kind === 'shield').length, 5); assert.equal(A.cells.filter(c => c.course).length, t.cells.length);
  for (const c of A.cells) assert.ok(A.free(c.p.x, c.p.y, c.p.z, 2));
  for (const seed of [1, 2, 3, 4, 5]) { const rd = solo(seed), z = rd.zone; assert.ok(A.nav.reachable(z.fx, (b.yAir + b.y1) / 2, z.fz), `seed ${seed}: the final zone's centre in open air`); }
});

test('a Foundry Trench round is a function of its seed; nobody is ever below the floor', () => {
  const run = () => { const pilots = SH.map((shipId, k) => ({ name: 'P' + k, shipId, def: rivalDef('ace', shipId), level: LEVELS.ace, isPlayer: k === 0 }));
    const rd = new BattleRound({ arena: A, pilots, seed: 31, handling: 'classic', autopilot: true }), fp = [];
    while (rd.state !== 'finished' && rd.time < 600) { rd.step(SIM_DT); rd.events.length = 0;
      for (const r of rd.racers) if (!r.wrecked) assert.ok(r.ship.pos.y >= A.floorY(r.ship.pos.x, r.ship.pos.z) + r.ship.def.radius - 1e-6, 'above the floor');
      if (rd.tick % 600 === 0) fp.push(rd.fingerprint()); }
    return { fp, end: rd.time, w: rd.winner && rd.winner.name }; };
  const a = run(), c = run(); assert.deepEqual(a.fp, c.fp); assert.equal(a.end, c.end); assert.ok(a.w, 'a winner');
});

test('Neon Spire plays exactly as in V13 (fingerprints of V13\'s own rounds)', () => {
  // recorded with V13's code (main at 75edb63); tests/v14-spire-same.mjs compares the two trees round by round
  const V13 = [{ level: 'ace', seed: 21, at: { 3600: 1036528097, 10800: 227025919 }, end: 227.4, fp: 3430356814 }, { level: 'legend', seed: 22, at: { 3600: 1830194729, 10800: 1200289047 }, end: 113.133333, fp: 954155524 }];
  for (const want of V13) { const pilots = SH.map((shipId, k) => ({ name: 'P' + k, shipId, def: rivalDef(want.level, shipId), level: LEVELS[want.level], isPlayer: k === 0 }));
    const rd = new BattleRound({ arena: getArena('spire'), pilots, seed: want.seed, handling: 'classic', autopilot: true }), at = {};
    while (rd.state !== 'finished' && rd.time < 900) { rd.step(SIM_DT); rd.events.length = 0; if (rd.tick === 3600 || rd.tick === 10800) at[rd.tick] = rd.fingerprint(); }
    assert.deepEqual(at, want.at); assert.equal(+rd.time.toFixed(6), want.end); assert.equal(rd.fingerprint(), want.fp); }
});
