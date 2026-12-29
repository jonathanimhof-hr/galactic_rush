// GALACTIC RUSH V22 — the reworks of three courses:
//   Halo of Vashti: the new route (a figure of eight through the ring of the gas giant: the carrier, the drydock, the
//     flagship's halo, a plunge through the ring, a run beneath it), raced offline in the menus' place of the classic
//     route, which stays unchanged for the tournament server; both draw the ring's blocks with the guarded rock shader
//     (no NaN pixels: the black dots that bloom drew as white halos); careers saved by V21 still accepted; AI fields
//     finish full races on it; its collision audit (tests/v22-vashti-audit.mjs);
//   Eden Prime: the water the course flies through is a real waterfall pouring over the cliff above the tunnel's mouth,
//     crossing the corridor where the simulation feels it; no drops on the lens any more;
//   Frontline: laser bolts fired across the corridor from beside it (a function of the race clock; a bolt strikes once
//     per shot, not through a shield; the AI dodges them by height), strafing runs (rows of impacts walking along the
//     course), fighters crashing into the corridor; AI fields still finish with few wrecks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { getTrack, TRACK_DEFS, SOLO_DEFS, CLASSIC } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';
import { FRONT, boltAt, frontSpheres, frontHit, frontObs } from '../src/sim/front.js';
import { AI_ROSTER, SIM_DT } from '../src/config.js';
import { ALL_TRACKS } from '../server/maps.mjs';
import { checkCareer } from '../src/account/rules.js';
import { createProfile } from '../src/progress/profile.js';

const V = getTrack('vashti'), vdef = TRACK_DEFS.find(d => d.id === 'vashti');
const sd = (t, a, b) => Math.abs(((a - b) % t.N + t.N * 1.5) % t.N - t.N / 2);
const root = fileURLToPath(new URL('..', import.meta.url));

// a recording renderer: the course builders run in Node (meshes keep their triangles)
const fake = () => new Proxy(function () {}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : fake(), apply: () => fake() });
globalThis.document = globalThis.document || { createElement: () => ({ width: 256, height: 256, getContext: () => fake() }) };
const mockGfx = () => ({ P: {}, cfg: {}, w: 960, h: 540, prog: (vs, fs) => ({ u: {}, fs }), mesh: (g, n = 0) => ({ count: g.idx.length, geo: g, inst: n, data: n ? new Float32Array(n * 20) : null }), uploadInstances() {}, setInstance() {}, texture: () => ({}), dataTexture: () => ({}), bakeCube: () => ({}) });
const built = async id => { await import(pathToFileURL(root + 'src/render/courses/all.js')); const { buildCourse } = await import(pathToFileURL(root + 'src/render/courses/index.js')); const gfx = mockGfx(); return { gfx, course: buildCourse(gfx, getTrack(id)) }; };

// ------------------------------------------------------------------------------------------------ Halo of Vashti
test('Halo of Vashti: the new route is offline and takes the classic route\'s place in the menus; the classic route stays for the tournaments (V23: and for older games online)', () => {
  assert.equal(TRACK_DEFS.at(-4).id, 'vashti'); assert.equal(vdef.name, 'Halo of Vashti'); assert.equal(vdef.offline, true); assert.ok(vdef.short && vdef.tagline.length > 40 && vdef.theme === 'vashti'); // V23 appended Dune Expanse after it, V24 Atlantis
  assert.ok(CLASSIC.has('ring')); assert.deepEqual(SOLO_DEFS.map(d => d.id), TRACK_DEFS.filter(d => d.id !== 'vashti').map(d => d.id === 'ring' ? 'vashti' : d.id), 'the menus list the new route fourth, where the classic one was');
  assert.ok(ALL_TRACKS.includes('ring') && !ALL_TRACKS.includes('vashti') && ALL_TRACKS.length === 8, 'the tournament server keeps the classic route every live version races');
  assert.ok(createProfile(1).stats.byTrack.vashti && createProfile(1).stats.byTrack.ring, 'the career keeps statistics for both routes');
});

test('Halo of Vashti: a closed figure of eight; its two halves cross 130 m or more apart with the ring between them; it plunges through the ring and climbs back through it', () => {
  assert.ok(V.length > 8300 && V.length < 9100, `lap length ${V.length.toFixed(0)} m`);
  for (const tag of ['bay', 'launch', 'line', 'yard', 'climb', 'halo', 'dive', 'cross', 'under', 'rise', 'wreck', 'surf', 'home', 'stern']) assert.ok((V.tags.get(tag) || []).length > 20, `section ${tag}`); // V23: the carrier's bay and stern, the battle line
  for (let i = 0; i < V.N; i++) { const a = V.pos[i], b = V.pos[(i + 1) % V.N]; assert.ok(a.dist(b) < V.D * 1.05, `continuous at ${i}`); assert.ok(V.tan[i].dot(V.tan[(i + 1) % V.N]) > 0.995, `smooth at ${i}`); }
  // where the plan crosses itself: the corridors one above the other, the ring's slab (y -30..30) between them
  let best = { d: 1e9 }; for (let i = 0; i < V.N; i += 2) for (let j = i + 300; j < V.N; j += 2) { if (V.N - j + i < 300) continue; const a = V.pos[i], b = V.pos[j], d = Math.hypot(a.x - b.x, a.z - b.z); if (d < best.d) best = { d, i, j }; }
  const lo = Math.min(V.pos[best.i].y, V.pos[best.j].y), hi = Math.max(V.pos[best.i].y, V.pos[best.j].y), hLo = V.h[V.pos[best.i].y < V.pos[best.j].y ? best.i : best.j], hHi = V.h[V.pos[best.i].y < V.pos[best.j].y ? best.j : best.i];
  assert.ok(best.d < 10, `the halves cross (${best.d.toFixed(1)} m apart in plan)`); assert.ok(hi - lo > 130, `${(hi - lo).toFixed(0)} m apart`); assert.ok(lo + hLo < -30 && hi - hHi > 30, 'the lower corridor runs under the ring, the upper one over it');
  const above = i => V.pos[i].y - V.h[i] > 30, below = i => V.pos[i].y + V.h[i] < -30; let crossings = 0, prev = above(0) ? 1 : below(0) ? -1 : 0;
  for (let i = 1; i <= V.N; i++) { const s = above(i % V.N) ? 1 : below(i % V.N) ? -1 : 0; if (s && prev && s !== prev) crossings++; if (s) prev = s; }
  assert.equal(crossings, 2, 'down through the ring once and back up once');
  assert.equal(V.cpIdx.length, 10); for (let k = 1; k < 10; k++) assert.ok(V.cpIdx[k] > V.cpIdx[k - 1]);
});

test('Halo of Vashti: its obstacles lie in the corridor, leave a passage and keep clear of the checkpoints; boost pads and cells in every half', () => {
  assert.equal(V.obstacles.length, 22); assert.equal(V.obstacles.filter(o => o.type === 'sphere').length, 19); // V23: two more blocks of ice beneath the ring
  for (const o of V.obstacles) { for (const c of V.cpIdx) assert.ok(sd(V, o.i, c) > 2, `${o.kind} at ${o.i} near the checkpoint at ${c}`);
    if (o.type === 'sphere') { assert.ok(Math.abs(o.x) + o.r < V.w[o.i] && Math.abs(o.y) + o.r < V.h[o.i], `${o.kind} at ${o.i} inside the corridor`); const free = Math.max(V.w[o.i] - Math.abs(o.x) - o.r, V.h[o.i] - Math.abs(o.y) - o.r); assert.ok(free > 8, `a passage beside ${o.kind} at ${o.i} (${free.toFixed(1)} m)`); if (o.move) assert.ok(Math.abs(o.x) + o.move.ax + o.r < V.w[o.i], `${o.kind} at ${o.i} sways within the corridor`); }
    else assert.ok(o.r < 3 && (o.type === 'hbeam' ? Math.abs(o.y) < V.h[o.i] : Math.abs(o.x) < V.w[o.i])); }
  assert.ok(V.pads.length >= 10 && V.cells.length >= 24);
});

test('the ring\'s blocks of both routes are drawn with the guarded rock shader (attributes extrapolated out of range under MSAA turned pixels NaN)', async () => {
  const src = readFileSync(root + 'src/render/gfx.js', 'utf8'); assert.ok(/#ifdef SAFE_ATTR[\s\S]*pow\((max|clamp)\(vC\.rgb, 0\.[\s\S]*clamp\(rough, 0\., 1\.\)[\s\S]*#endif/.test(src), 'the guard in the PBR shader'); // (V31 clamps the colour above too)
  for (const id of ['ring', 'vashti']) { const { gfx, course } = await built(id); const blocks = course.items.filter(it => it.mesh && it.mesh.inst && it.prog && /Rock/.test(it.prog));
    assert.ok(blocks.length >= 9, id); assert.ok(blocks.every(it => it.prog === 'pbrRockSafe'), `${id}: ${[...new Set(blocks.map(b => b.prog))]}`); assert.ok(/#define SAFE_ATTR/.test(gfx.P.pbrRockSafe.fs), `${id}: the variant defines SAFE_ATTR`); }
});

test('Halo of Vashti: the fleet (V23: realistic hulls from src/render/fleetkit.js): the carrier round the start, the halo-class flagship whose ring the course passes through, the tender beside the drydock', async () => {
  const { course } = await built('vashti'), fleet = course.items.filter(it => it.tag === 'fleet' && it.pos);
  assert.ok(fleet.length >= 20, `${fleet.length} fleet items (two levels of detail per ship)`);
  const carrier = fleet.find(it => it.pos.dist(V.pos[0].clone().addScaled(V.tan[0], 170).addScaled(V.nrm[0], 30)) < 0.01); assert.ok(carrier, 'the carrier: its hangar\'s axis on the course through the bay');
  assert.ok(course.blocks.reduce((a, S) => a + S.n, 0) > 8000, 'the ring is thousands of blocks');
});

test('a career saved by V21 (it knows no new route of Halo of Vashti) is accepted', () => {
  const p = createProfile(1); p.stats.races += 2; p.stats.byMode.quick.races += 2; p.stats.byDiff.pro.races += 2; p.stats.byTrack.vashti.races++; p.stats.byTrack.ring.races++;
  assert.ok(checkCareer(JSON.parse(JSON.stringify(p))).ok, 'as V22 saves it');
  const v21 = JSON.parse(JSON.stringify(p)); delete v21.stats.byTrack.vashti;
  const r = checkCareer(v21); assert.ok(r.ok, r.problems.join('; ')); assert.equal(r.profile.stats.races, 2); assert.equal(r.profile.stats.byTrack.vashti.races, 0); assert.equal(r.profile.stats.byTrack.ring.races, 1);
});

test('Halo of Vashti: AI fields finish full races in both handling modes, with few wrecks', () => {
  for (const handling of ['classic', 'relaxed']) for (const skill of [0.55, 0.95]) {
    const racers = AI_ROSTER.map((a, k) => ({ name: a.name, shipId: a.ship, skill: skill + k * 0.01 }));
    const race = new Race({ track: V, laps: 2, racers, seed: 7, handling, mode: 'race', countdown: 0 }); let wrecks = 0;
    for (let k = 0; k < 120 * 300 && race.state !== 'finished'; k++) { race.step(SIM_DT, null); for (const e of race.events) if (e.type === 'explode') wrecks++; race.events.length = 0; }
    assert.ok(race.racers.every(r => r.finished), `${handling} ${skill}: ${race.racers.filter(r => !r.finished).length} did not finish`);
    assert.ok(wrecks <= 10, `${handling} ${skill}: ${wrecks} wrecks in a field of six over two laps`);
  }
});

test('Halo of Vashti collides where it is drawn (tests/v22-vashti-audit.mjs)', () => {
  const out = execFileSync(process.execPath, [root + 'tests/v22-vashti-audit.mjs'], { encoding: 'utf8', timeout: 600000 });
  assert.match(out, /PASS/);
});

// ------------------------------------------------------------------------------------------------ Eden Prime
test('Eden Prime: the water the course flies through is a waterfall from the cliff above the tunnel\'s mouth, crossing the corridor where it is felt', async () => {
  const E = getTrack('eden'), z = E.soft.find(s => s.kind === 'spray'), mouth = E.tags.get('tunnel')[0]; assert.equal(z.i, mouth - 4, 'four samples (16 m) before the tunnel');
  const { course } = await built('eden'), A = course.W.archAt; assert.equal(A.i, z.i);
  assert.ok(A.top.y - E.pos[z.i].y > 60, `the lip ${(A.top.y - E.pos[z.i].y).toFixed(0)} m above the course`); assert.ok(A.top.y - A.base.y > 120, `a ${(A.top.y - A.base.y).toFixed(0)} m fall`);
  assert.ok(Math.abs(A.base.y - course.W.hAt(A.base.x, A.base.z)) < 1, 'its foot on the ground');
  const it = course.items.find(x => x.tag === 'falls'), g = it.mesh.geo, loc = {}; const hits = [];
  for (let k = 0; k < g.pos.length; k += 3) { const p = { x: g.pos[k], y: g.pos[k + 1], z: g.pos[k + 2] }; if (Math.hypot(p.x - E.pos[z.i].x, p.z - E.pos[z.i].z) > 90) continue; E.locate(p, z.i, loc, 20); if (Math.abs(loc.x) < E.w[loc.i] && Math.abs(loc.y) < E.h[loc.i] && Math.abs(loc.along) < 4) hits.push(loc.s / E.D); }
  assert.ok(hits.length > 50, 'its sheet spans the corridor'); assert.ok(Math.min(...hits) > z.i - 6 && Math.max(...hits) < z.i + 4, `crossing the corridor at samples ${Math.min(...hits).toFixed(1)}..${Math.max(...hits).toFixed(1)}`);
  // its water clears the cliff, the tunnel's portal and the corridor's roof all the way down
  let clipped = 0; for (let k = 0; k < g.pos.length; k += 3) { const x = g.pos[k], y = g.pos[k + 1], zz = g.pos[k + 2]; if (Math.hypot(x - A.top.x, zz - A.top.z) > 120 || Math.abs(x - A.top.x) > 62) continue; if (y < course.W.hAt(x, zz) - 0.5 && y > A.base.y + 16) clipped++; } // above its last 16 m, where it lands on the sloping valley floor; this fall only (the Great Falls pour 150 m to the west)
  assert.equal(clipped, 0, 'no part of the fall inside the mountain');
});

test('Eden Prime: no drops on the lens any more (V21\'s lens water is gone)', () => {
  const src = readFileSync(root + 'src/racefx.js', 'utf8'); assert.ok(!/lensWater|lensFrame|id = 'lens'/.test(src));
  const eden = readFileSync(root + 'src/render/courses/eden.js', 'utf8'); assert.ok(!/strings of water/.test(eden), 'no falling specks through the corridor either');
});

// ------------------------------------------------------------------------------------------------ Frontline
const t = getTrack('frontline'), F = t.front;

test('Frontline: ten laser bolts fired across the corridor from emplacements beside it, at heights a pilot can dodge; four strafing runs; four crashing fighters', () => {
  assert.equal(F.bolts.length, 10); assert.equal(F.shells.filter(o => o.strafe != null).length, 24); assert.equal(F.wrecks.filter(o => o.crash).length, 4);
  for (const o of F.bolts) { assert.ok(Math.abs(o.y) <= 0.41 * t.h[o.i], `bolt at ${o.i} at ${o.y.toFixed(1)} m: room above or below it`); assert.ok(o.side === 1 || o.side === -1); assert.ok(o.period > 5 && o.speed > 80 && o.r < 2.5);
    for (const c of t.cpIdx) assert.ok(sd(t, o.i, c) > 2, `bolt at ${o.i} near the checkpoint at ${c}`); }
  const lines = []; for (const o of F.shells) if (o.strafe != null) (lines[o.strafe] = lines[o.strafe] || []).push(o);
  for (const L of lines) { assert.equal(L.length, 6); for (let k = 1; k < 6; k++) { assert.ok(Math.abs(t.deltaS(L[k - 1].i * t.D, L[k].i * t.D) - 3 * t.D) < 1e-6, 'impacts 12 m apart'); assert.ok(Math.abs(L[k].phase - (L[k - 1].phase - 0.12)) < 1e-9, 'walking along the course'); assert.equal(L[k].period, L[0].period); }
    for (const o of L) assert.ok(Math.abs(o.x) + o.r < t.w[o.i] + 1e-9); }
  for (const o of F.wrecks.filter(o => o.crash)) assert.ok(Math.abs(o.x) + o.r < t.w[o.i] && o.blast > o.r);
});

test('a laser bolt: the emplacement charges for 1.1 s, then the bolt crosses from wall to wall in its row; quiet until the next shot', () => {
  const o = F.bolts[2], w = t.w[o.i], t0 = o.period * 6 - o.phase, fly = 2 * (w + FRONT.boltOut) / o.speed;
  assert.equal(boltAt(t, o, t0 + 0.5).state, 1); assert.equal(frontSpheres(t, 'bolt', o, t0 + 0.5).length, 0, 'charging is harmless');
  const a = boltAt(t, o, t0 + FRONT.boltWarn + 0.01), b = boltAt(t, o, t0 + FRONT.boltWarn + fly * 0.5), c = boltAt(t, o, t0 + FRONT.boltWarn + fly - 0.01);
  assert.ok(a.state === 2 && Math.abs(a.x - o.side * (w + FRONT.boltOut)) < 2, 'out of its muzzle'); assert.ok(Math.abs(b.x) < 0.5, 'mid-corridor half way'); assert.ok(Math.abs(c.x + o.side * (w + FRONT.boltOut)) < 2, 'at the far wall');
  assert.equal(boltAt(t, o, t0 + FRONT.boltWarn + fly + 0.05).state, 0);
  const s = frontSpheres(t, 'bolt', o, t0 + FRONT.boltWarn + fly * 0.3); assert.equal(s.length, 1); assert.equal(s[0].y, o.y); assert.equal(s[0].r, o.r); assert.ok(s[0].blast);
});

test('a laser bolt strikes a ship once per shot: knocked aside, 16 % of its speed and 7 hull (none under a shield)', () => {
  const race = new Race({ track: t, laps: 1, racers: [{ name: 'P1', shipId: 'kestrel', isPlayer: true }], seed: 1, handling: 'classic', mode: 'race', countdown: 0 });
  const r = race.racers[0], o = F.bolts[4], fly = 2 * (t.w[o.i] + FRONT.boltOut) / o.speed, t0 = o.period * 5 - o.phase + FRONT.boltWarn + fly * 0.5;
  const place = time => { race.time = time; race.events.length = 0; const st = boltAt(t, o, time); t.pointAt(o.i, st.x + 0.5, o.y + 0.5, r.ship.pos); r.s = o.i * t.D; r.ship.vel.set(t.tan[o.i].x * 100, t.tan[o.i].y * 100, t.tan[o.i].z * 100); };
  place(t0); const hull = r.ship.hull; frontHit(t, race, r);
  const ev = race.events.filter(e => e.type === 'blast'); assert.equal(ev.length, 1); assert.equal(ev[0].kind, 'bolt');
  assert.ok(Math.abs(r.ship.hull - (hull - FRONT.boltHull)) < 1e-9, `hull ${hull} → ${r.ship.hull}`); assert.ok(r.ship.vel.len() < 100 * FRONT.boltKeep + 6, `speed ${r.ship.vel.len().toFixed(1)}`);
  place(t0 + 0.02); const h2 = r.ship.hull; frontHit(t, race, r); assert.equal(r.ship.hull, h2, 'the same bolt strikes once');
  place(t0 + o.period); r.ship.shield = 3; const h3 = r.ship.hull; frontHit(t, race, r); assert.equal(r.ship.hull, h3, 'a shield keeps the hull'); assert.equal(race.events.filter(e => e.type === 'blast').length, 1);
});

test('the AI sees a bolt coming: while the gun charges and the bolt flies, its row is an obstacle across the corridor', () => {
  const o = F.bolts[1], i0 = t.wrapIdx(o.i - 25), di = t.deltaS(i0 * t.D, o.i * t.D), cyc = o.period * 7 - o.phase, obs = [];
  frontObs(t, { time: cyc + FRONT.boltWarn + 0.1 - di / 150 }, i0, d => d / 150, obs); const row = obs.filter(b => b.i === o.i);
  assert.equal(row.length, 4); assert.ok(row.every(b => b.y === o.y)); assert.ok(Math.min(...row.map(b => b.x - b.r)) < -t.w[o.i] + 1 && Math.max(...row.map(b => b.x + b.r)) > t.w[o.i] - 1, 'across the whole width');
  obs.length = 0; frontObs(t, { time: cyc - 2 - di / 150 }, i0, d => d / 150, obs); assert.ok(!obs.some(b => b.i === o.i), 'nothing to dodge between shots');
});
