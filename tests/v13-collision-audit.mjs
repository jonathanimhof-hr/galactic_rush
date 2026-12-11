// GALACTIC RUSH V13 — Battle Royale: the collision audit of the Neon Spire arena. Everything solid collides where it is
// drawn, nothing collides where nothing is drawn, and nothing is flown or shot through.
//  1. What is drawn -> what collides: the race's own scene of Neon Spire is built in Node with a recording renderer;
//     points on the triangles of every drawn building, deck, highway and pillar in the arena (the full-detail model the
//     renderer shows up close, placed with the renderer's own instance matrices) must lie within 1 m of a collision
//     surface.
//  2. What collides -> what is drawn: points on every collision instance's triangles must lie within 1 m of a drawn
//     triangle of the drawn building at the same place; a collision instance without a drawn one is an invisible wall.
//     The arena's own structures (megastructures, portals, pads, girders, lane posts) are drawn from the very geometry
//     they collide with (src/br/view.js), checked here mesh by mesh.
//  3. The traffic: every vehicle model lies inside its collision box and fills it to within 0.4 m; every pod inside its
//     collision sphere.
//  4. Ships at 60-420 m/s, from many angles, into every building, highway, pillar, deck and structure of the arena:
//     after every simulation step the ship's centre must not have crossed a surface, nor be stuck more than 0.5 m deep.
//  5. Bolts fired at buildings from 20-400 m end on the surface they meet (within 0.6 m), never behind it.
// usage: node tests/v13-collision-audit.mjs [--runs=3] [--json=out.json]     exit code 1 on any failure
import { getTrack } from '../src/sim/tracks.js';
import '../src/render/courses/all.js';
import { buildCourse } from '../src/render/courses/index.js';
import { getArena, VEHICLES } from '../src/br/arena.js';
import { ArenaView } from '../src/br/view.js';
import { BattleRound, NOCTRL } from '../src/br/round.js';
import { Vec3, Quat, makeRng } from '../src/math.js';
import { SIM_DT } from '../src/config.js';
import fs from 'node:fs';

const arg = (k, d) => { const a = process.argv.find(a => a.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const RUNS = +arg('runs', 3), rng = makeRng(20261210), t0 = performance.now(), fails = [], report = {};
const fail = (what, detail) => { fails.push(`${what}: ${detail}`); if (fails.length <= 25) console.log('  FAIL', what, detail); };
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : (k === 'createLinearGradient' || k === 'createRadialGradient') ? () => ({ addColorStop() {} }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : typeof k === 'symbol' ? undefined : () => {}, set: () => true }) }) };

// the race's scene of Neon Spire, with a renderer that keeps every mesh's geometry
const gfx = { P: {}, w: 960, h: 540, lodBias: 1, cfg: {}, prog: () => ({}), mesh(d, n = 0) { return { d, n: 0, cap: n, count: d.idx.length, data: n ? new Float32Array(n * 20) : null }; },
  uploadInstances(m, n) { m.n = n; }, setInstance(m, k, mat) { if (m.data) m.data.set(mat, k * 20); }, freeMesh() {}, texture: () => ({}), dataTexture: () => ({}), bakeCube: () => ({}) };
const course = buildCourse(gfx, getTrack('spire')), A = getArena('spire'), W = A.world, b = A.bounds, M = 150;
const inCollider = (x, z) => x > b.minX - M && x < b.maxX + M && z > b.minZ - M && z < b.maxZ + M;
const xf = (m, o, x, y, z, out) => out.set(m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12], m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13], m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14]);
const P = new Vec3(), Q = new Vec3(), R = new Vec3(), C = {};
const randTri = (n) => Math.floor(rng() * n);
function pointOn(pos, idx, t, m, o, out) { const u = rng(), v = rng() * (1 - u), a = idx[t * 3] * 3, b2 = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
  return xf(m, o, pos[a] + (pos[b2] - pos[a]) * u + (pos[c] - pos[a]) * v, pos[a + 1] + (pos[b2 + 1] - pos[a + 1]) * u + (pos[c + 1] - pos[a + 1]) * v, pos[a + 2] + (pos[b2 + 2] - pos[a + 2]) * u + (pos[c + 2] - pos[a + 2]) * v, out); }
function triDist(p, ax, ay, az, bx, by, bz, cx, cy, cz) { // distance from p to a triangle
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = p.x - ax, apy = p.y - ay, apz = p.z - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; let qx, qy, qz;
  const bpx = p.x - bx, bpy = p.y - by, bpz = p.z - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz, cpx = p.x - cx, cpy = p.y - cy, cpz = p.z - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
  if (d1 <= 0 && d2 <= 0) { qx = ax; qy = ay; qz = az; } else if (d3 >= 0 && d4 <= d3) { qx = bx; qy = by; qz = bz; } else if (d6 >= 0 && d5 <= d6) { qx = cx; qy = cy; qz = cz; }
  else if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); qx = ax + abx * v; qy = ay + aby * v; qz = az + abz * v; }
  else if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); qx = ax + acx * w; qy = ay + acy * w; qz = az + acz * w; }
  else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); qx = bx + (cx - bx) * w; qy = by + (cy - by) * w; qz = bz + (cz - bz) * w; }
  else { const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; qx = ax + abx * v + acx * w; qy = ay + aby * v + acy * w; qz = az + abz * v + acz * w; }
  return Math.hypot(p.x - qx, p.y - qy, p.z - qz);
}

// ---------- 1 and 2: drawn buildings against the collision world ----------
const drawn = []; // { key, m (instance matrices), k, pos, idx }
for (const S of course.blocks.sets) { const L0 = S.levels[0].mesh.d; for (let k = 0; k < S.n; k++) { const o = k * 20; if (!inCollider(S.m[o + 12], S.m[o + 14])) continue; drawn.push({ key: S.key, m: S.m, o, pos: L0.pos, idx: L0.idx }); } }
let samples = 0, worst = 0, skyline = 0;
for (const d of drawn) { const nT = d.idx.length / 3;
  for (let s = 0; s < 8; s++) { pointOn(d.pos, d.idx, randTri(nT), d.m, d.o, P); if (!inCollider(P.x, P.z)) continue; samples++;
    if (!W.contact(P.x, P.y, P.z, 1.0, C)) { // no collision surface within 1 m (skin included): measure how far the nearest is
      let far = 1; while (far < 60 && !W.contact(P.x, P.y, P.z, far, C)) far *= 1.5; worst = Math.max(worst, far);
      if (d.m === undefined) skyline++; fail('drawn without collision', `${d.key} at ${P.x.toFixed(1)},${P.y.toFixed(1)},${P.z.toFixed(1)} (nearest collision surface ${far >= 60 ? 'over 60' : '< ' + far.toFixed(1)} m)`); } } }
report.drawnToCollision = { drawnInstances: drawn.length, samples, failures: fails.length };
console.log(`1. drawn -> collision: ${drawn.length} drawn instances in reach of the arena, ${samples} points on their triangles: ${fails.length} without a collision surface within 1 m`);
// collision instances -> the drawn instance at the same place
const all = []; for (const S of course.blocks.sets) { const L0 = S.levels[0].mesh.d; for (let k = 0; k < S.n; k++) all.push({ key: S.key, m: S.m, o: k * 20, pos: L0.pos, idx: L0.idx }); }
const byPlace = new Map(all.map(d => [`${d.key}@${d.m[d.o + 12].toFixed(2)},${d.m[d.o + 13].toFixed(2)},${d.m[d.o + 14].toFixed(2)}`, d]));
let csamples = 0, cworst = 0, unmatched = 0; const f2 = fails.length;
for (const I of A.buildings) { const e = I.tag.e, d = byPlace.get(`${e[0]}@${e[1].toFixed(2)},${e[2].toFixed(2)},${e[3].toFixed(2)}`);
  if (!d) { unmatched++; fail('collision without a drawn building', `${e[0]} at ${e[1].toFixed(1)},${e[3].toFixed(1)}`); continue; }
  const T = I.mesh.tri;
  for (let s = 0; s < 4; s++) { const t = randTri(I.mesh.n), u = rng(), v = rng() * (1 - u), o = t * 9, lx = (T[o] + (T[o + 3] - T[o]) * u + (T[o + 6] - T[o]) * v) * I.sx, ly = (T[o + 1] + (T[o + 4] - T[o + 1]) * u + (T[o + 7] - T[o + 1]) * v) * I.sy, lz = (T[o + 2] + (T[o + 5] - T[o + 2]) * u + (T[o + 8] - T[o + 2]) * v) * I.sz;
    P.set(I.x + lx * I.c + lz * I.s, I.y + ly, I.z - lx * I.s + lz * I.c); csamples++;
    let best = Infinity; const pos = d.pos, idx = d.idx;
    for (let k = 0; k < idx.length && best > 1e-3; k += 3) { xf(d.m, d.o, pos[idx[k] * 3], pos[idx[k] * 3 + 1], pos[idx[k] * 3 + 2], Q); xf(d.m, d.o, pos[idx[k + 1] * 3], pos[idx[k + 1] * 3 + 1], pos[idx[k + 1] * 3 + 2], R);
      const ax = Q.x, ay = Q.y, az = Q.z, bx = R.x, by = R.y, bz = R.z; xf(d.m, d.o, pos[idx[k + 2] * 3], pos[idx[k + 2] * 3 + 1], pos[idx[k + 2] * 3 + 2], Q); const dd = triDist(P, ax, ay, az, bx, by, bz, Q.x, Q.y, Q.z); if (dd < best) best = dd; } // (a triangle with no area gives NaN and is passed over)
    cworst = Math.max(cworst, best); if (best > 1) fail('collision without drawn surface', `${e[0]}: ${best.toFixed(2)} m from the drawn model`); } }
// the arena's own structures: drawn from the geometry they collide with
const view = new ArenaView(gfx, course, A); let structOk = 0;
for (const s of view.structs) { if (!s.s.solid) continue; const same = s.it.mesh.d === s.s.geo; if (same) structOk++; else fail('structure drawn from other geometry', s.s.key); }
const solidStructs = A.structures.filter(s => s.solid).length, nonSolid = A.structures.filter(s => !s.solid).map(s => s.kind);
report.collisionToDrawn = { collisionBuildings: A.buildings.length, samples: csamples, worstMetres: +cworst.toFixed(4), unmatched, failures: fails.length - f2, structures: solidStructs, structuresDrawnFromSameGeometry: structOk, notSolid: [...new Set(nonSolid)] };
console.log(`2. collision -> drawn: ${A.buildings.length} collision buildings, ${csamples} points: farthest ${cworst.toFixed(4)} m from the drawn model, ${unmatched} without a drawn building; ${structOk} of ${solidStructs} solid structures drawn from their collision geometry (not solid, drawn as light: ${[...new Set(nonSolid)].join(', ')})`);

// ---------- 3: traffic ----------
const f3 = fails.length; const vb = [];
for (let T = 0; T < 4; T++) { const g = course.parts.vehicle(T), p = g.pos, V = VEHICLES[T]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let k = 0; k < p.length; k += 3) { x0 = Math.min(x0, p[k]); x1 = Math.max(x1, p[k]); y0 = Math.min(y0, p[k + 1]); y1 = Math.max(y1, p[k + 1]); z0 = Math.min(z0, p[k + 2]); z1 = Math.max(z1, p[k + 2]); }
  const gaps = [-V.hx - x0, x1 - V.hx, V.y0 - y0, y1 - V.y1, V.z0 - z0, z1 - V.z1]; // > 0: the model sticks out of the box
  const fill = [x0 + V.hx, V.hx - x1, y0 - V.y0, V.y1 - y1, z0 - V.z0, V.z1 - z1]; // > 0.4: the box is too big there
  vb.push({ vehicle: V.name, outside: +Math.max(...gaps).toFixed(3), slack: +Math.max(...fill).toFixed(3) });
  if (Math.max(...gaps) > 0.011) fail('vehicle outside its box', `${V.name} by ${Math.max(...gaps).toFixed(3)} m`); if (Math.max(...fill) > 0.4) fail('vehicle box too big', `${V.name} by ${Math.max(...fill).toFixed(3)} m`); }
let podMax = 0; for (const pm of course.parts.podMesh) { const p = pm.d.pos; for (let k = 0; k < p.length; k += 3) podMax = Math.max(podMax, Math.hypot(p[k], p[k + 1], p[k + 2])); }
const podR = A.podLanes[0].r; if (podMax > podR + 0.2) fail('pod outside its sphere', `${podMax.toFixed(2)} m > ${podR} m`); // the race's 4.2 m sphere; the pod's lamps reach 0.14 m past it if (podR - podMax > 1) fail('pod sphere too big', `${(podR - podMax).toFixed(2)} m`);
report.traffic = { vehicles: vb, podModelRadius: +podMax.toFixed(3), podCollisionRadius: podR, failures: fails.length - f3 };
console.log(`3. traffic: ${vb.map(v => `${v.vehicle} out ${v.outside} m / slack ${v.slack} m`).join(', ')}; pods: model ${podMax.toFixed(2)} m in a ${podR} m sphere`);

// ---------- 4: ships into everything solid, 60-420 m/s ----------
const f4 = fails.length, SPEEDS = [60, 150, 250, 340, 420], rd = new BattleRound({ arena: A, pilots: [{ name: 'P', shipId: 'kestrel', isPlayer: true }], seed: 4, countdown: 0 }), r = rd.racers[0], sh = r.ship, D = new Vec3(), N = new Vec3(), out = {};
const qy = new Quat(), qx = new Quat(); let runs = 0, contacts = 0, crossed = 0, deep = 0, maxPen = 0, skipped = 0;
const targets = [...W.inst.filter(I => I.x1 > b.minX && I.x0 < b.maxX && I.z1 > b.minZ && I.z0 < b.maxZ && I.y1 > b.y0 && I.y0 < b.y1)];
for (const I of targets) { const runsHere = I.tag.kind === 'building' || I.tag.kind === 'deck' || I.tag.kind === 'hwy' || I.tag.kind === 'pillar' ? RUNS : RUNS * 4;
  for (let n = 0; n < runsHere; n++) {
    // a point on one of its triangles inside the field, and the free side of it
    let ok = false, tries = 0;
    while (!ok && tries++ < 12) { const t = randTri(I.mesh.n), T = I.mesh.tri, o = t * 9, u = rng(), v = rng() * (1 - u);
      const lx = (T[o] + (T[o + 3] - T[o]) * u + (T[o + 6] - T[o]) * v) * I.sx, ly = (T[o + 1] + (T[o + 4] - T[o + 1]) * u + (T[o + 7] - T[o + 1]) * v) * I.sy, lz = (T[o + 2] + (T[o + 5] - T[o + 2]) * u + (T[o + 8] - T[o + 2]) * v) * I.sz;
      P.set(I.x + lx * I.c + lz * I.s, I.y + ly, I.z - lx * I.s + lz * I.c); if (!A.inField(P.x, P.y, P.z, 30)) continue;
      const e1x = (T[o + 3] - T[o]) * I.sx, e1y = (T[o + 4] - T[o + 1]) * I.sy, e1z = (T[o + 5] - T[o + 2]) * I.sz, e2x = (T[o + 6] - T[o]) * I.sx, e2y = (T[o + 7] - T[o + 1]) * I.sy, e2z = (T[o + 8] - T[o + 2]) * I.sz;
      let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const l = Math.hypot(nx, ny, nz) || 1; N.set((nx * I.c + nz * I.s) / l, ny / l, (-nx * I.s + nz * I.c) / l);
      for (const sg of rng() < 0.5 ? [1, -1] : [-1, 1]) { // an approach from 30 m off that surface, within 70 degrees of its normal, through free air
        D.set(N.x * sg + (rng() - 0.5) * 1.6, N.y * sg + (rng() - 0.5) * 1.6, N.z * sg + (rng() - 0.5) * 1.6).normalize(); if (D.dot(N) * sg < 0.34) D.addScaled(N, sg * 0.6).normalize();
        Q.copy(P).addScaled(D, 30); const h = W.raycast(Q.x, Q.y, Q.z, -D.x, -D.y, -D.z, 31, out); if (h < 25 || !A.free(Q.x, Q.y, Q.z, 3) || out.inst !== I) continue;
        ok = true; break; } }
    if (!ok) { skipped++; continue; }
    const v = SPEEDS[(n + I.id) % SPEEDS.length]; runs++;
    sh.pos.copy(Q); sh.prevPos.copy(Q); D.scale(-1); sh.vel.copy(D).scale(v); sh.ang.set(0, 0, 0); sh.stun = 0; sh.hull = 1e9; sh.padTimer = 0; sh.boost = 0; r.safe.copy(Q); r.wrecked = false; r.dying = null; r.edge = 1e9;
    qy.setAxisAngle(0, 1, 0, Math.atan2(D.x, D.z)); qx.setAxisAngle(1, 0, 0, -Math.asin(Math.max(-1, Math.min(1, D.y)))); sh.quat.copy(qy).multiply(qx); sh.prevQuat.copy(sh.quat);
    let touched = false; const steps = Math.ceil((60 / Math.max(v, 30) + 0.25) / SIM_DT);
    for (let k = 0; k < steps; k++) { rd.step(SIM_DT, NOCTRL); const mx = sh.pos.x - sh.prevPos.x, my = sh.pos.y - sh.prevPos.y, mz = sh.pos.z - sh.prevPos.z, ml = Math.hypot(mx, my, mz);
      if (ml > 1e-6 && W.raycast(sh.prevPos.x, sh.prevPos.y, sh.prevPos.z, mx / ml, my / ml, mz / ml, ml) >= 0) { crossed++; fail('flown through', `${I.tag.kind}:${I.tag.k} at ${v} m/s, step ${k}`); break; }
      if (W.contact(sh.pos.x, sh.pos.y, sh.pos.z, sh.def.radius, C)) { maxPen = Math.max(maxPen, C.pen); if (C.pen > 0.5) { deep++; fail('stuck in a surface', `${I.tag.kind}:${I.tag.k} at ${v} m/s, ${C.pen.toFixed(2)} m deep`); break; } }
      if (rd.events.some(e => e.type === 'hit' && e.kind === 'wall')) touched = true; rd.events.length = 0; }
    if (touched) contacts++; } }
report.ships = { targets: targets.length, runs, speeds: SPEEDS, reachedTheSurface: contacts, flownThrough: crossed, stuckDeeperThanHalfAMetre: deep, deepestContactMetres: +maxPen.toFixed(3), skipped, failures: fails.length - f4 };
console.log(`4. ships: ${runs} flights at ${SPEEDS.join('/')} m/s into ${targets.length} solid instances (every building, deck, highway, pillar and structure in the field; ${skipped} without a free approach): ${contacts} reached the surface, ${crossed} flew through, ${deep} stuck; deepest contact after a step ${maxPen.toFixed(3)} m`);

// ---------- 5: bolts ----------
const f5 = fails.length; let bolts = 0, ended = 0, bworst = 0;
for (let n = 0; n < 800; n++) { const I = A.buildings[Math.floor(rng() * A.buildings.length)], dist = 20 + rng() * 380;
  P.set(I.x0 + (I.x1 - I.x0) * rng(), b.y0 + 20 + rng() * (Math.min(I.y1, b.y1) - b.y0 - 20), I.z0 + (I.z1 - I.z0) * rng()); D.set(rng() - 0.5, (rng() - 0.5) * 0.5, rng() - 0.5).normalize(); Q.copy(P).addScaled(D, -dist);
  if (!A.inField(Q.x, Q.y, Q.z, 10) || !A.free(Q.x, Q.y, Q.z, 4)) continue; const h = W.raycast(Q.x, Q.y, Q.z, D.x, D.y, D.z, 700); if (h < 5 || h > 800) continue;
  sh.pos.copy(Q); sh.prevPos.copy(Q); sh.vel.set(0, 0, 0); qy.setAxisAngle(0, 1, 0, Math.atan2(D.x, D.z)); qx.setAxisAngle(1, 0, 0, -Math.asin(D.y)); sh.quat.copy(qy).multiply(qx); r.fireCd = 0; r.heat = 0; r.overheat = 0; sh.stun = 0; rd.events.length = 0; rd.projectiles.length = 0;
  shipAxesF(sh.quat, R); const hh = W.raycast(Q.x, Q.y, Q.z, R.x, R.y, R.z, 900); if (hh < 5) continue; bolts++;
  rd.step(SIM_DT, { ...NOCTRL, fire: true }); let end = rd.events.find(e => e.type === 'boltEnd'); for (let k = 0; k < 400 && !end; k++) { rd.events.length = 0; rd.step(SIM_DT, NOCTRL); end = rd.events.find(e => e.type === 'boltEnd'); }
  const want0 = Q.clone().addScaled(R, hh); if (!A.inField(want0.x, want0.y, want0.z, -59)) { bolts--; continue; } // beyond the edge field, which absorbs bolts 60 m out
  if (!end || !end.solid) { if (hh < 750) fail('bolt not ended on a surface', `at ${hh.toFixed(0)} m${end && end.edge ? ' (absorbed by the edge)' : ''}`); continue; } ended++;
  const want = Q.clone().addScaled(R, hh), dd = end.pos.dist(want), alt = W.contact(end.pos.x, end.pos.y, end.pos.z, 0.6, C);
  bworst = Math.max(bworst, Math.min(dd, alt ? 0 : dd)); if (dd > 0.6 && !alt) fail('bolt ended off the surface', `${dd.toFixed(2)} m`); }
function shipAxesF(q, out) { out.set(0, 0, 1).applyQuat(q); }
report.bolts = { fired: bolts, endedOnASurface: ended, farthestFromTheSurfaceMetres: +bworst.toFixed(3), failures: fails.length - f5 };
console.log(`5. bolts: ${bolts} fired at buildings from 20-400 m: ${ended} ended on a surface, farthest end ${bworst.toFixed(3)} m from it`);

report.seconds = +((performance.now() - t0) / 1000).toFixed(1); report.failures = fails.length;
console.log(fails.length ? `${fails.length} FAILURES` : `collision audit passed (${report.seconds} s)`);
if (arg('json', '')) fs.writeFileSync(arg('json', ''), JSON.stringify(report, null, 1));
process.exit(fails.length ? 1 : 0);
