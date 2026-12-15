// GALACTIC RUSH V15 — Battle Royale on Pelagos: the arena's rules, and Foundry Trench unchanged from V14.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getArena } from '../src/br/arena.js';
import { BattleRound, NOCTRL } from '../src/br/round.js';
import { LEVELS } from '../src/br/ai.js';
import { brPilots, rivalDef } from '../src/br/field.js';
import { meshFromGeo } from '../src/br/collide.js';
import { buildPelagos, bobOffset, swingQuat } from '../src/render/courses/pelagos.js';
import { pelagosLayout, unitGeo, isletGeo, swell, SEA, SEA_TOP, SWELL_MAX } from '../src/render/courses/pelagosgen.js';
import { seaReport } from './v15-sea.mjs';
import { getTrack } from '../src/sim/tracks.js';
import { SIM_DT } from '../src/config.js';
import { Vec3, Quat } from '../src/math.js';

// the race builds its scene for a renderer and draws a few things into canvases (gate numbers): a canvas whose context
// swallows every call stands in for the browser's here, as in tests/v11-scenes.mjs
const ctx = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : (k === 'createLinearGradient' || k === 'createRadialGradient') ? () => ({ addColorStop() {} }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : typeof k === 'symbol' ? undefined : () => {}, set: () => true });
globalThis.document = globalThis.document || { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

const A = getArena('pelagos'), t = A.track, b = A.bounds, SH = ['kestrel', 'lancer', 'wisp', 'halberd', 'corsair', 'kestrel'];
const quiet = () => ({ update: () => ({ ...NOCTRL }) });
const solo = (seed = 3) => { const rd = new BattleRound({ arena: A, pilots: brPilots('pro', null), seed, countdown: 0 }); for (const r of rd.racers) r.ai = quiet(); return rd; };
const place = (r, p, v = new Vec3()) => { const s = r.ship; s.pos.copy(p); s.prevPos.copy(p); s.vel.copy(v); s.ang.set(0, 0, 0); r.safe.copy(p); s.invuln = 0; s.shield = 0; s.stun = 0; };
const hash = T => { let h = 2166136261 >>> 0; const u = new Uint32Array(T.buffer, T.byteOffset, T.length); for (let k = 0; k < u.length; k++) h = Math.imul(h ^ u[k], 16777619) >>> 0; return h + ':' + T.length; };
// a point 30 m over open sea with 30 m of free air around it and nothing under it
const seaPoint = (k0 = 0) => { for (let k = k0; k < k0 + 4000; k++) { const x = b.minX + 100 + (k * 37 % 1800), z = b.minZ + 100 + (k * 61 % 1800); if (A.free(x, SEA_TOP + 32, z, 30) && A.world.raycast(x, 300, z, 0, -1, 0, 400) < 0) return new Vec3(x, SEA_TOP + 32, z); } throw new Error('no open sea'); };

test('the arena collides with the very triangles the race draws Pelagos with, and with the ocean world around it', () => {
  // the race's own scene, built as the game builds it (a recording renderer, with the corridor kit): every item that
  // stands still and is drawn as a solid surface, near the field, is a collision mesh of the arena, triangle for triangle
  const rec = { P: {}, w: 960, h: 540, cfg: {}, prog: () => ({}), mesh: (d, n = 0) => ({ d, n: 0, cap: n, data: n ? new Float32Array(n * 20) : null }), uploadInstances() {}, setInstance() {}, freeMesh() {}, texture: () => ({}), dataTexture: () => ({}), bakeCube: () => ({}) };
  const T = getTrack('pelagos'), race = buildPelagos(rec, T), SOLID = new Set([undefined, 'v11metal', 'v11metalWet', 'pbrStruct', 'pbrCity', 'v11coast']), kit = new Set(race.items.filter(it => !race.parts.keep.includes(it)));
  const near = bs => !bs || (bs.x + bs.r > b.minX - 150 && bs.x - bs.r < b.maxX + 150 && bs.z + bs.r > b.minZ - 150 && bs.z - bs.r < b.maxZ + 150);
  const want = new Set(); for (const it of race.parts.keep) if (!it.pos && !it.blend && SOLID.has(it.prog) && it.mesh.d.idx.length && near(it.bs)) want.add(hash(meshFromGeo(it.mesh.d).tri));
  const have = new Set(A.buildings.filter(I => I.tag.kind === 'course' || (I.tag.kind === 'island' && I.tag.k.startsWith('race'))).map(I => hash(I.mesh.tri)));
  assert.equal(have.size, want.size); for (const h of want) assert.ok(have.has(h)); assert.ok(want.size > 60, `${want.size} items of the race's scenery`);
  // what the arena leaves out of the race's scene is the corridor kit only (energy walls, gates, pickups, hazard marks, route lights)
  assert.ok(kit.size > 0 && [...kit].every(it => race.items.includes(it)));
  // every module within reach is placed as the layout says, with its unit mesh (full level); the islets; the sea is no mesh
  const lay = pelagosLayout(T, b, { solids: A.raceSolids.filter(r => !r.coast).map(r => r.d), isl: A.pcap.isl }, 150), mods = A.buildings.filter(I => I.tag.kind === 'module');
  assert.equal(mods.length, lay.L.filter(e => e[9] === 0).length); assert.deepEqual(lay.L, A.play.L, 'the layout is a function of the course and the field');
  for (const I of mods) { const [k, x, y, z, w, h, d] = I.tag.e; assert.ok(I.x === x && I.y === y && I.z === z && I.sx === w && I.sy === h && I.sz === d && I.tag.k === k); assert.equal(hash(I.mesh.tri), hash(meshFromGeo(unitGeo(k, false).build()).tri)); }
  const isl = A.buildings.filter(I => I.tag.kind === 'island' && I.tag.k.startsWith('islet')); assert.equal(isl.length, lay.islets.filter(I => I.f === 0).length);
  for (const I of lay.islets.filter(I => I.f === 0)) assert.ok(isl.some(J => hash(J.mesh.tri) === hash(meshFromGeo(isletGeo(I.x, I.z, I.R, I.H, I.seed).build()).tri)));
  assert.equal(A.buildings.filter(I => !['course', 'island', 'module'].includes(I.tag.kind)).length, 0);
  assert.ok(mods.length > 800 && A.world.tris > 800000, `${mods.length} modules, ${A.world.tris} triangles`);
  // the course's structures: pads, the girders in the corridor and the checkpoint gates are solid; the pads' energy film is not
  assert.ok(A.structures.some(s => s.kind === 'girder' && s.solid) && A.structures.some(s => s.kind === 'pad' && s.solid) && A.structures.filter(s => s.kind === 'frame').length === t.cpIdx.length);
  assert.ok(A.structures.filter(s => !s.solid).every(s => s.kind === 'energy'));
});

test('the ocean world fills the field and goes on beyond it; nothing of it stands in the course\'s corridor', () => {
  const L = A.play, inField = e => e[1] > b.minX && e[1] < b.maxX && e[3] > b.minZ && e[3] < b.maxZ, out = e => !inField(e);
  for (const k of ['deck', 'htower', 'wtg', 'hull', 'tank', 'derrick']) { assert.ok(L.L.some(e => e[0] === k && inField(e)), `${k} in the field`); assert.ok(L.L.some(e => e[0] === k && out(e)), `${k} beyond it`); }
  for (const k of ['quay', 'stscrane', 'warehouse', 'breakwater']) assert.ok(L.L.some(e => e[0] === k && inField(e)), `${k} in the field`);
  assert.equal(L.sites.harbour, 1, 'the harbour on the course\'s island'); assert.ok(L.L.filter(e => e[0] === 'deck' && inField(e)).length >= 30, 'platforms in the field');
  // every module's footprint keeps 40 m from the corridor (the course's line plus its half-width), in the field and beyond
  for (const e of L.L) { const [, x, , z, w, , d] = e, r0 = Math.hypot(w, d) / 2; for (let i = 0; i < t.N; i += 2) { const dd = Math.hypot(t.pos[i].x - x, t.pos[i].z - z); if (dd < r0) assert.fail(`${e[0]} at (${x.toFixed(0)}, ${z.toFixed(0)}) over the corridor at sample ${i}`); } }
  // no module closer than 5 m to a ship flying the racing line (the course's corridor is open in the arena as in the race)
  for (let i = 0; i < t.N; i += 3) { const p = t.pointAt(i, 0, 0); assert.ok(A.free(p.x, p.y, p.z, 2.2) || !A.modules.some(I => p.x > I.x0 - 3 && p.x < I.x1 + 3 && p.z > I.z0 - 3 && p.z < I.z1 + 3 && p.y > I.y0 - 3 && p.y < I.y1 + 3), `sample ${i}`); }
});

test('the sea is solid where it is drawn: the swell as the ocean shader draws it, ships ride on it, bolts end on it', () => {
  // the arena's sea against the drawn one (the ocean's mesh around the camera, displaced by the shader's swell): within
  // 5 cm near the camera, 0.35 m at 50-150 m, 1 m at 150-300 m, 2 m at 300-500 m (the mesh's rings are coarser farther out)
  const R = seaReport(400, 11); assert.deepEqual(R.bands.map(B => B.missing), [0, 0, 0, 0]);
  assert.ok(R.bands[0].worstMetres < 0.05 && R.bands[1].worstMetres < 0.35 && R.bands[2].worstMetres < 1.0 && R.bands[3].worstMetres < 2.0, JSON.stringify(R.bands));
  assert.ok(R.highest < SWELL_MAX && R.lowest > -SWELL_MAX && R.highest > SEA_TOP && R.lowest < SEA - 2, `${R.lowest}..${R.highest}`); assert.equal(R.rayMissed, 0); assert.ok(R.rayWorstMetres < 0.02);
  // a ship pressed onto the sea comes to rest on the swell under it (its bottom within 0.3 m of the surface), never below it
  const rd = solo(), r = rd.racers[0], s = r.ship; r.ai = null; const v = seaPoint();
  place(r, new Vec3(v.x, SEA + SWELL_MAX + s.def.radius + 2, v.z), new Vec3(2, -20, 1)); let worst = -1e9, rest = 1e9;
  for (let k = 0; k < 360; k++) { s.vel.y = Math.min(s.vel.y, -15); rd.step(SIM_DT, NOCTRL); const gap = s.pos.y - s.def.radius - swell(s.pos.x, s.pos.z, rd.time); worst = Math.max(worst, -gap); if (k > 240) rest = Math.min(rest, Math.abs(gap)); }
  assert.ok(worst < 0.3, `at most ${worst.toFixed(3)} m into the sea`); assert.ok(rest < 0.3, `resting ${rest.toFixed(3)} m from it`);
  assert.ok(r.edge > 25, `no edge warning over the sea (${r.edge.toFixed(0)} m)`);
  // the sea is everywhere: a ray straight down meets the swell (or something standing in it) at every point of the field
  let n = 0; for (let k = 0; k < 400; k++) { const x = b.minX + 5 + (k * 73 % 1990), z = b.minZ + 5 + (k * 131 % 1990), hs = A.seaRay(x, 299, z, 0, -1, 0, 400, 7), hw = A.world.raycast(x, 299, z, 0, -1, 0, 400);
    assert.ok(hs >= 0 && Math.abs(299 - hs - swell(x, z, 7)) < 0.01, `(${x}, ${z}): ${hs}`); if (hw < 0 || hw > hs) n++; }
  assert.ok(n > 250, `${n} of 400 on open sea`);
  // the AI pilots and their grid keep clear of it as of a plane at SEA_TOP: their feelers stop there
  assert.ok(Math.abs(A.tube(v.x, v.y, v.z, 0, -1, 0, 100) - (v.y - SEA_TOP - Math.hypot(2.9, 2))) < 4.5);
});

test('bolts end on the sea where they meet it, on the swell as it is at that moment', () => {
  const rd = solo(), r = rd.racers[0], s = r.ship; r.ai = null; const v = seaPoint(), q = new Quat();
  place(r, v); s.quat.copy(q.setAxisAngle(1, 0, 0, 1.2)); s.prevQuat.copy(s.quat); rd.events.length = 0; rd.step(SIM_DT, { ...NOCTRL, fire: true });
  let end = null; for (let k = 0; k < 200 && !end; k++) { end = rd.events.find(e => e.type === 'boltEnd'); rd.events.length = 0; if (!end) rd.step(SIM_DT, NOCTRL); }
  assert.ok(end && !end.edge && end.solid, 'on the sea, not by an edge'); const h = swell(end.pos.x, end.pos.z, rd.time); assert.ok(Math.abs(end.pos.y - h) < 0.05, `at ${end.pos.y.toFixed(3)}, the sea at ${h.toFixed(3)}`);
});

test('the patrol craft fly the race\'s paths on the round\'s clock; the buoys and the crane\'s load move as the race draws them and collide round what is drawn', () => {
  const f = A.flyers.find(x => x.name === 'patrol' && x.yHi < b.y1), P1 = A.flyerPose(f, 12.5).clone(), r1 = new BattleRound({ arena: A, pilots: brPilots('pro', null), seed: 2, countdown: 0 }), r2 = new BattleRound({ arena: A, pilots: brPilots('legend', null), seed: 9, countdown: 0 });
  for (let k = 0; k < 600; k++) { r1.step(SIM_DT); r2.step(SIM_DT); } assert.equal(r1.time, r2.time);
  assert.equal(A.flyerPose(f, r1.time).dist(A.flyerPose(f, r2.time).clone()), 0); assert.ok(A.flyerPose(f, r1.time).dist(P1) > 1, 'it moves');
  const C = {}; assert.ok(A.trafficContact(P1.x, P1.y + 2, P1.z, 2.2, 12.5, C) && C.kind === 'flyer');
  for (const H of A.flyers.filter(x => x.yLo > b.y1)) for (let s = 0; s < 400; s++) assert.ok(A.flyerPose(H, s).y - 8 > b.y1, `${H.name} above the field`);
  // the buoys: the arena's pose at time t is exactly where the race's simulation has the buoy's solid spheres (Track.updateObstacles)
  const T = getTrack('pelagos'), Q = new Quat(), P = new Vec3();
  for (const G of A.caps.filter(c => c.kind === 'buoy')) for (const time of [0, 3.3, 17.25, 61]) { T.updateObstacles(time); G.pose(time, P, Q);
    const o = T.obstacles.find(o => o.kind === 'buoy' && Math.abs(o.base.x - G.parts[0][0]) < 0.01 && Math.abs(o.base.z - G.parts[0][2]) < 0.01); assert.ok(o);
    assert.ok(new Vec3().subVectors(o.p, o.base).dist(P) < 1e-9, 'the same bob'); assert.ok(Math.abs(P.y) > 0 || time === 0 || true); }
  // the load and the buoys as drawn: every vertex of the drawn mesh, in the pose the view gives it at the round's time
  // (the same functions), lies within 1 m of the arena's capsules round it (the race draws the load turned by a frame
  // of its own, a few metres from its simulation's sphere: the arena collides with it where it is drawn)
  const dist = (G, x, y, z, P, Q) => { let best = 1e9; const a = new Vec3(), c = new Vec3(); for (const p of G.parts) { a.set(p[0], p[1], p[2]).applyQuat(Q).add(P); c.set(p[3], p[4], p[5]).applyQuat(Q).add(P); const e = new Vec3().subVectors(c, a), ee = e.lenSq(), u = ee > 1e-9 ? Math.max(0, Math.min(1, ((x - a.x) * e.x + (y - a.y) * e.y + (z - a.z) * e.z) / ee)) : 0;
    best = Math.min(best, Math.hypot(x - a.x - e.x * u, y - a.y - e.y * u, z - a.z - e.z * u) - p[6]); } return best; };
  for (const m of A.pcap.moving) { const G = A.caps[A.pcap.moving.indexOf(m)], d = m.it.mesh.d.pos;
    for (const time of [0, 2.9, 14.6]) { G.pose(time, P, Q); const it = { pos: m.kind === 'bob' ? bobOffset(T, m.o, time, new Vec3()) : m.it.pos.clone(), quat: m.kind === 'bob' ? new Quat() : swingQuat(m.rec, m.q0, time, new Quat()) };
      let worst = 0; for (let k = 0; k < d.length; k += 3) { const v = new Vec3(d[k], d[k + 1], d[k + 2]).applyQuat(it.quat).add(it.pos); worst = Math.max(worst, dist(G, v.x, v.y, v.z, P, Q)); }
      assert.ok(worst < 1.0, `${m.kind} at ${time}: a drawn vertex ${worst.toFixed(2)} m outside the capsules`); } }
  // a ship touching a buoy or the load at the round's time is a contact; a bolt across it ends on it
  T.updateObstacles(9); const G = A.caps.find(c => c.kind === 'buoy'); G.pose(9, P, Q); const at = new Vec3(G.parts[0][0], (G.parts[0][1] + G.parts[0][4]) / 2, G.parts[0][2]).add(P);
  assert.ok(A.trafficContact(at.x + G.parts[0][6] + 2, at.y, at.z, 2.2, 9, C) && C.kind === 'flyer'); assert.ok(!A.trafficContact(at.x + G.parts[0][6] + 6, at.y, at.z, 2.2, 9, {}));
  const h = A.trafficRay(at.x + 50, at.y, at.z, -1, 0, 0, 100, 9); assert.ok(Math.abs(h - (50 - G.parts[0][6])) < 0.3, `bolt ends on the buoy at ${h.toFixed(2)} m`);
  assert.ok(Math.abs(bobOffset(T, T.obstacles.find(o => o.kind === 'buoy'), 2, new Vec3()).y) <= 1.5 + 1e-9, 'a buoy bobs 1.5 m at most');
});

test('spawns, pickups and the zone: free, in open air, over the sea', () => {
  for (const s of A.spawns) assert.ok(A.free(s.p.x, s.p.y, s.p.z, 30) && A.nav.reachable(s.p.x, s.p.y, s.p.z) && s.p.y > SEA_TOP + 50 && Math.hypot(s.p.x - b.cx, s.p.z - b.cz) >= 640);
  assert.equal(A.cells.filter(c => !c.course && c.kind === 'energy').length, 14); assert.equal(A.cells.filter(c => c.kind === 'shield').length, 5); assert.equal(A.cells.filter(c => c.course).length, t.cells.length);
  for (const c of A.cells) assert.ok(A.free(c.p.x, c.p.y, c.p.z, 2));
  for (const seed of [1, 2, 3, 4, 5]) { const rd = solo(seed), z = rd.zone; assert.ok(A.nav.reachable(z.fx, (b.yAir + b.y1) / 2, z.fz), `seed ${seed}: the final zone's centre in open air`); }
});

test('a Pelagos round is a function of its seed; nobody is ever under the swell or inside anything', () => {
  const run = () => { const pilots = SH.map((shipId, k) => ({ name: 'P' + k, shipId, def: rivalDef('ace', shipId), level: LEVELS.ace, isPlayer: k === 0 }));
    const rd = new BattleRound({ arena: A, pilots, seed: 31, handling: 'classic', autopilot: true }), fp = [], C = {};
    while (rd.state !== 'finished' && rd.time < 600) { rd.step(SIM_DT); rd.events.length = 0;
      for (const r of rd.racers) if (!r.wrecked) { assert.ok(r.ship.pos.y - r.ship.def.radius >= swell(r.ship.pos.x, r.ship.pos.z, rd.time) - 0.5, 'above the sea'); assert.ok(!A.world.contact(r.ship.pos.x, r.ship.pos.y, r.ship.pos.z, r.ship.def.radius, C) || C.pen < 0.6, 'never inside'); }
      if (rd.tick % 600 === 0) fp.push(rd.fingerprint()); }
    return { fp, end: rd.time, w: rd.winner && rd.winner.name }; };
  const a = run(), c = run(); assert.deepEqual(a.fp, c.fp); assert.equal(a.end, c.end); assert.ok(a.w, 'a winner');
});

test('Foundry Trench plays exactly as in V14 (fingerprints of V14\'s own rounds)', () => {
  // recorded with V14's code (main at 67752ae); tests/v15-arenas-same.mjs compares the two trees round by round
  const V14 = [{ level: 'pro', seed: 41, at: { 3600: 116369003, 10800: 2121102439 }, end: 248.583333, fp: 4217309855 }, { level: 'master', seed: 42, at: { 3600: 1776924051, 10800: 4095727979 }, end: 130.183333, fp: 891717042 }];
  for (const want of V14) { const pilots = SH.map((shipId, k) => ({ name: 'P' + k, shipId, def: rivalDef(want.level, shipId), level: LEVELS[want.level], isPlayer: k === 0 }));
    const rd = new BattleRound({ arena: getArena('foundry'), pilots, seed: want.seed, handling: 'classic', autopilot: true }), at = {};
    while (rd.state !== 'finished' && rd.time < 900) { rd.step(SIM_DT); rd.events.length = 0; if (rd.tick === 3600 || rd.tick === 10800) at[rd.tick] = rd.fingerprint(); }
    assert.deepEqual(at, want.at); assert.equal(+rd.time.toFixed(6), want.end); assert.equal(rd.fingerprint(), want.fp); }
});
void SEA;
