// GALACTIC RUSH V14 — Battle Royale: the collision audit of the Foundry Trench arena. Everything solid collides where it
// is drawn, nothing collides where nothing is drawn, and nothing is flown or shot through.
//  1. What is drawn -> what collides: the race's own scene of Foundry Trench is built in Node with a recording renderer,
//     and the arena's view of it (src/br/view.js: the course without the race's corridor and without the rim's greebles
//     beyond the quay, and the orbital station: its deck, the rim's skirt, the plinths, road marks and lights, and every
//     module instance); points on the triangles of every static item and of every module instance must lie within 1 m of
//     a collision surface.
//  2. What collides -> what is drawn: every collision mesh must be the very triangles of a drawn item (vertex for
//     vertex: the course's chunks, the station's plinths and skirt, each module's unit mesh, placed exactly as the drawn
//     instance), and points on it lie on that item's triangles (the deck's 200 m collision tiles on the 800 m pieces it
//     is drawn in); the arena's own structures (pads, girders, laser emitters) are drawn from the geometry they collide with.
//  3. The traffic: the patrol craft's and the haulers' models lie inside their collision boxes and fill them.
//  4. Ships at 60-420 m/s into every solid instance in the field (the station's modules and deck included), and down onto
//     the station's deck: never through a surface, never stuck more than 0.5 m deep, never below the deck outside the trench.
//  5. Bolts fired at the solid geometry from 20-400 m end on the surface they meet; bolts fired down at the deck end on it.
// usage: node tests/v14-foundry-audit.mjs [--runs=3] [--json=out.json]     exit code 1 on any failure
import { getTrack } from '../src/sim/tracks.js';
import '../src/render/courses/all.js';
import { buildCourse } from '../src/render/courses/index.js';
import { getArena } from '../src/br/arena.js';
import { meshFromGeo } from '../src/br/collide.js';
import { ArenaView } from '../src/br/view.js';
import { BattleRound, NOCTRL } from '../src/br/round.js';
import { buildPatrol, buildHauler } from '../src/render/props.js';
import { TRENCH_DEPTH } from '../src/render/courses/trench.js';
import { FMOD, DECK_TOP } from '../src/render/courses/foundrygen.js';
import { Geo } from '../src/render/geo.js';
import { Vec3, Quat, makeRng, mat4 } from '../src/math.js';
import { SIM_DT } from '../src/config.js';
import fs from 'node:fs';

const arg = (k, d) => { const a = process.argv.find(a => a.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const RUNS = +arg('runs', 3), rng = makeRng(20261213), t0 = performance.now(), fails = [], report = {};
const fail = (what, detail) => { fails.push(`${what}: ${detail}`); if (fails.length <= 400) console.log('  FAIL', what, detail); };
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : (k === 'createLinearGradient' || k === 'createRadialGradient') ? () => ({ addColorStop() {} }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : typeof k === 'symbol' ? undefined : () => {}, set: () => true }) }) };
const gfx = { P: {}, w: 960, h: 540, lodBias: 1, cfg: {}, prog: () => ({}), mesh(d, n = 0) { return { d, n: 0, cap: n, count: d.idx.length, data: n ? new Float32Array(n * 20) : null }; },
  uploadInstances(m, n) { m.n = n; }, setInstance(m, k, mat) { if (m.data) m.data.set(mat, k * 20); }, freeMesh() {}, texture: () => ({}), dataTexture: () => ({}), bakeCube: () => ({}) };
const course = buildCourse(gfx, getTrack('foundry')), A = getArena('foundry'), W = A.world, b = A.bounds, M = 150, t = A.track;
// where a ship can be: in the field and above its floor; below the deck's level only in the trench's corridor (with its
// machinery recesses), not behind the trench's back walls under the rim deck, a closed space no ship or bolt can reach
const reach = p => { if (!A.inField(p.x, p.y, p.z, 0)) return false; if (p.y >= A.def.deck) return true; const i = A.trenchSample(p.x, p.z); if (i < 0) return false;
  const o = t.pos[i], B = t.bin[i]; return Math.abs((p.x - o.x) * B.x + (p.y - o.y) * B.y + (p.z - o.z) * B.z) < t.w[i] + TRENCH_DEPTH; };
const inCollider = (x, z) => x > b.minX - M && x < b.maxX + M && z > b.minZ - M && z < b.maxZ + M;
const P = new Vec3(), Q = new Vec3(), R = new Vec3(), C = {};
const randTri = n => Math.floor(rng() * n);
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

// ---------- what the arena draws ----------
// static items drawn in world coordinates (no instance transform) and not light; the rest is named and checked below
const view = new ArenaView(gfx, course, A), keep = [...view.base, ...view.fw.items.filter(it => !view.fw.sets.some(S => S.items.includes(it)))], statics = [], light = [], moving = [];
for (const it of keep) { if (!it.mesh) continue; if (it.pos || it.quat || it.mesh.cap > 0) { moving.push(it); continue; } if (it.blend === 'add') { light.push(it); continue; } statics.push(it); }
// items with a pose: the holo boards and light cones (light), the movers (traffic, 3), the capital ship (far above the field)
let far = 0, posedLight = 0; for (const it of moving) { if (it.blend === 'add') posedLight++; else if (it.mesh.cap > 0 || (it.pos && it.pos.y > b.y1 + 600)) far++; } // (the capital ship's instanced parts fly with it, 1000 m above the field)

// ---------- 1: drawn -> collision ----------
let samples = 0; const f1 = fails.length;
for (const it of statics) { const d = it.mesh.d, nT = d.idx.length / 3; if (!nT) continue;
  for (let s = 0; s < 40; s++) { const k = randTri(nT) * 3, u = rng(), v = rng() * (1 - u), a = d.idx[k] * 3, b2 = d.idx[k + 1] * 3, c = d.idx[k + 2] * 3;
    P.set(d.pos[a] + (d.pos[b2] - d.pos[a]) * u + (d.pos[c] - d.pos[a]) * v, d.pos[a + 1] + (d.pos[b2 + 1] - d.pos[a + 1]) * u + (d.pos[c + 1] - d.pos[a + 1]) * v, d.pos[a + 2] + (d.pos[b2 + 2] - d.pos[a + 2]) * u + (d.pos[c + 2] - d.pos[a + 2]) * v);
    if (!inCollider(P.x, P.z)) continue; samples++;
    if (!W.contact(P.x, P.y, P.z, 1.0, C)) fail('drawn without collision', `item of ${nT} triangles at ${P.x.toFixed(1)},${P.y.toFixed(1)},${P.z.toFixed(1)}`); } }
// the station's modules: points on every instance's full level, placed as drawn
const modIn = A.flay.L.filter(e => e[9] === 0); let msamples = 0; const M4 = mat4.create(), MQ = new Quat();
const unit = {}; for (const k in FMOD) { const g = new Geo(); FMOD[k].b(g, false); unit[k] = g.build(); }
for (const e of modIn) { const [k, x, y, z, w, h, dd, yaw] = e, d = unit[k], nT = d.idx.length / 3, c = Math.cos(yaw), sn = Math.sin(yaw);
  for (let s = 0; s < 6; s++) { const q = randTri(nT) * 3, u = rng(), v = rng() * (1 - u), a = d.idx[q] * 3, b2 = d.idx[q + 1] * 3, cc = d.idx[q + 2] * 3;
    const lx = (d.pos[a] + (d.pos[b2] - d.pos[a]) * u + (d.pos[cc] - d.pos[a]) * v) * w, ly = (d.pos[a + 1] + (d.pos[b2 + 1] - d.pos[a + 1]) * u + (d.pos[cc + 1] - d.pos[a + 1]) * v) * h, lz = (d.pos[a + 2] + (d.pos[b2 + 2] - d.pos[a + 2]) * u + (d.pos[cc + 2] - d.pos[a + 2]) * v) * dd;
    P.set(x + lx * c + lz * sn, y + ly, z - lx * sn + lz * c); if (!inCollider(P.x, P.z)) continue; msamples++;
    if (!W.contact(P.x, P.y, P.z, 1.0, C)) fail('module drawn without collision', `${k} at ${P.x.toFixed(1)},${P.y.toFixed(1)},${P.z.toFixed(1)}`); } }
report.drawnToCollision = { staticItems: statics.length, samples, failures: fails.length - f1, lightItems: light.length + posedLight, movers: moving.length - posedLight - far, farAbove: far, moduleInstances: modIn.length, moduleSamples: msamples };
console.log(`1. drawn -> collision: ${statics.length} static items of the course and the station, ${samples} points on their triangles in reach of the arena, and ${modIn.length} module instances, ${msamples} points on them: ${fails.length - f1} without a collision surface within 1 m (light, not solid: ${light.length + posedLight} items; movers: ${moving.length - posedLight - far}; far above the field: ${far})`);

// ---------- 2: collision -> drawn ----------
// every collision mesh must be exactly what the collision builder makes of a drawn item's own vertex data
const f2 = fails.length, hash = T => { let h = 2166136261 >>> 0; const u = new Uint32Array(T.buffer, T.byteOffset, T.length); for (let k = 0; k < u.length; k++) h = Math.imul(h ^ u[k], 16777619) >>> 0; return h + ':' + T.length; };
const drawnBy = new Map(); for (const it of statics) { const m = meshFromGeo(it.mesh.d); if (m && m.n) drawnBy.set(hash(m.tri), { it, m }); }
let matched = 0, csamples = 0, cworst = 0, tilesOn = 0, modulesPlaced = 0;
// the modules' unit meshes as the instanced sets draw them (their full level), and each instance's drawn matrix
const setOf = new Map(view.fw.sets.map(S => [S.key, S])), unitBy = new Map(); for (const S of view.fw.sets) { const m = meshFromGeo(S.levels[0].mesh.d); unitBy.set(hash(m.tri), S); }
const deckPieces = statics.filter(it => it.ds); // the deck as drawn: pieces of 800 m
for (const I of A.buildings) { const T = I.mesh.tri, n = I.mesh.n;
  if (I.tag.kind === 'module') { const S = unitBy.get(hash(T)); if (!S || S.key !== I.tag.k) { fail('module collision without its drawn unit mesh', I.tag.k); continue; }
    const [k, x, y, z, w, h, dd, yaw] = I.tag.e; MQ.setAxisAngle(0, 1, 0, yaw); mat4.compose(M4, new Vec3(x, y, z), MQ, w, h, dd); let found = false;
    for (let q = 0; q < S.n && !found; q++) { let same = true; for (let a = 0; a < 16 && same; a++) if (Math.abs(S.m[q * 20 + a] - M4[a]) > 1e-3 * Math.max(1, Math.abs(M4[a]))) same = false; found = same; }
    if (found) { matched++; modulesPlaced++; } else fail('module collides where no instance is drawn', `${k} at ${x.toFixed(1)},${z.toFixed(1)}`); continue; }
  let d0 = drawnBy.get(hash(T));
  if (!d0 && I.tag.kind === 'deck' && String(I.tag.k).startsWith('tile')) { // a 200 m collision tile: on the deck piece it is drawn in
    const cx = (I.x0 + I.x1) / 2, cz = (I.z0 + I.z1) / 2, it = deckPieces.find(p => { const d = p.mesh.d; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let q = 0; q < d.pos.length; q += 3) { x0 = Math.min(x0, d.pos[q]); x1 = Math.max(x1, d.pos[q]); z0 = Math.min(z0, d.pos[q + 2]); z1 = Math.max(z1, d.pos[q + 2]); } return cx > x0 && cx < x1 && cz > z0 && cz < z1; });
    if (it) { d0 = { it }; tilesOn++; } }
  if (!d0) { fail('collision without a drawn item', `${I.tag.kind}:${I.tag.k}`); continue; } matched++; const d = d0.it.mesh.d;
  // points on the collision triangles, against the drawn item's triangles near them (brute force over the item)
  for (let s = 0; s < 4; s++) { const k = randTri(n), u = rng(), v = rng() * (1 - u), o = k * 9; P.set(T[o] + (T[o + 3] - T[o]) * u + (T[o + 6] - T[o]) * v, T[o + 1] + (T[o + 4] - T[o + 1]) * u + (T[o + 7] - T[o + 1]) * v, T[o + 2] + (T[o + 5] - T[o + 2]) * u + (T[o + 8] - T[o + 2]) * v); csamples++;
    let best = Infinity; for (let q = 0; q < d.idx.length && best > 1e-6; q += 3) { const a = d.idx[q] * 3, b2 = d.idx[q + 1] * 3, c = d.idx[q + 2] * 3; const dd = triDist(P, d.pos[a], d.pos[a + 1], d.pos[a + 2], d.pos[b2], d.pos[b2 + 1], d.pos[b2 + 2], d.pos[c], d.pos[c + 1], d.pos[c + 2]); if (dd < best) best = dd; }
    cworst = Math.max(cworst, best); if (best > 1) fail('collision off the drawn surface', `${I.tag.kind}: ${best.toFixed(2)} m`); } }
let structOk = 0;
for (const s of view.structs) { if (!s.s.solid) continue; if (s.it.mesh.d === s.s.geo) structOk++; else fail('structure drawn from other geometry', s.s.key); }
const solidStructs = A.structures.filter(s => s.solid).length, nonSolid = [...new Set(A.structures.filter(s => !s.solid).map(s => s.kind))];
report.collisionToDrawn = { collisionMeshes: A.buildings.length, exactlyADrawnItem: matched, deckTilesOnTheirDrawnPiece: tilesOn, moduleInstancesPlacedAsDrawn: modulesPlaced, samples: csamples, worstMetres: +cworst.toFixed(6), structures: solidStructs, structuresDrawnFromSameGeometry: structOk, notSolid: nonSolid, failures: fails.length - f2 };
console.log(`2. collision -> drawn: ${A.buildings.length} collision meshes (the course, the station's deck tiles, skirt and plinths, ${modulesPlaced} module instances), ${matched} of them the collision of a drawn item's own triangles (${tilesOn} deck tiles on the piece they are drawn in, ${modulesPlaced} modules the unit mesh of their instanced set, placed as the drawn instance); ${csamples} points, farthest ${cworst.toFixed(6)} m from the drawn triangle; ${structOk} of ${solidStructs} solid structures drawn from their collision geometry (not solid, drawn as light: ${nonSolid.join(', ')}, the laser beams)`);

// ---------- 3: the movers ----------
const f3 = fails.length, mv = [];
for (const [name, built] of [['patrol', buildPatrol()], ['hauler', buildHauler()]]) { const f = A.flyers.find(x => x.name === name), p = built.pos; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let k = 0; k < p.length; k += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[k + a]); hi[a] = Math.max(hi[a], p[k + a]); }
  const outside = Math.max(...[0, 1, 2].map(a => Math.max(f.mn[a] - lo[a], hi[a] - f.mx[a]))), slack = Math.max(...[0, 1, 2].map(a => Math.max(lo[a] - f.mn[a], f.mx[a] - hi[a])));
  mv.push({ mover: name, outside: +outside.toFixed(3), slack: +slack.toFixed(3) }); if (outside > 0) fail('mover outside its box', `${name} by ${outside.toFixed(3)} m`); if (slack > 0.4) fail('mover box too big', `${name} by ${slack.toFixed(3)} m`); }
// the haulers' lowest point over their whole line, against the ceiling
let haulLow = 1e9; for (const f of A.flyers.filter(x => x.name === 'hauler')) for (let s = 0; s < 400; s += 0.25) { A.flyerPose(f, s); for (const cx of [f.mn[0], f.mx[0]]) for (const cy of [f.mn[1]]) for (const cz of [f.mn[2], f.mx[2]]) { const w = new Vec3(cx, cy, cz).applyQuat(FQget()); haulLow = Math.min(haulLow, A.flyerPose(f, s).y + w.y); } }
function FQget() { const q = new Quat(), p = new Vec3(); A.flyers[1].path(0, p, q); return q; }
report.movers = { boxes: mv, haulersLowestPoint: +haulLow.toFixed(1), ceiling: b.y1, failures: fails.length - f3 };
console.log(`3. movers: ${mv.map(v => `${v.mover} out ${v.outside} m / slack ${v.slack} m`).join(', ')}; the haulers' lowest point ${haulLow.toFixed(1)} m (ceiling ${b.y1} m)`);

// ---------- 4: ships into everything solid, and onto the deck ----------
const f4 = fails.length, SPEEDS = [60, 150, 250, 340, 420], rd = new BattleRound({ arena: A, pilots: [{ name: 'P', shipId: 'kestrel', isPlayer: true }], seed: 4, countdown: 0 }), r = rd.racers[0], sh = r.ship, D = new Vec3(), N = new Vec3(), out = {};
const qy = new Quat(), qx = new Quat(); let runs = 0, contacts = 0, crossed = 0, deep = 0, maxPen = 0, skipped = 0, below = 0;
const fly = (from, dir, v, tag) => { sh.pos.copy(from); sh.prevPos.copy(from); sh.vel.copy(dir).scale(v); sh.ang.set(0, 0, 0); sh.stun = 0; sh.hull = 1e9; sh.padTimer = 0; sh.boost = 0; r.safe.copy(from); r.wrecked = false; r.dying = null; r.edge = 1e9; sh.invuln = 0; sh.shield = 0;
  qy.setAxisAngle(0, 1, 0, Math.atan2(dir.x, dir.z)); qx.setAxisAngle(1, 0, 0, -Math.asin(Math.max(-1, Math.min(1, dir.y)))); sh.quat.copy(qy).multiply(qx); sh.prevQuat.copy(sh.quat);
  let touched = false; const steps = Math.ceil((60 / Math.max(v, 30) + 0.25) / SIM_DT);
  for (let k = 0; k < steps; k++) { rd.time = 1; rd.step(SIM_DT, NOCTRL); const mx = sh.pos.x - sh.prevPos.x, my = sh.pos.y - sh.prevPos.y, mz = sh.pos.z - sh.prevPos.z, ml = Math.hypot(mx, my, mz);
    if (ml > 1e-6 && W.raycast(sh.prevPos.x, sh.prevPos.y, sh.prevPos.z, mx / ml, my / ml, mz / ml, ml, out) >= 0) { crossed++; fail('flown through', `${tag} at ${v} m/s, step ${k}: from ${sh.prevPos.x.toFixed(2)},${sh.prevPos.y.toFixed(2)},${sh.prevPos.z.toFixed(2)} to ${sh.pos.x.toFixed(2)},${sh.pos.y.toFixed(2)},${sh.pos.z.toFixed(2)} through ${out.inst.tag.kind}:${out.inst.tag.k}; start ${from.x.toFixed(1)},${from.y.toFixed(1)},${from.z.toFixed(1)} deck ${A.deckAt(from.x, from.z)} floor ${A.floorY(from.x, from.z).toFixed(1)}`); break; }
    if (W.contact(sh.pos.x, sh.pos.y, sh.pos.z, sh.def.radius, C)) { maxPen = Math.max(maxPen, C.pen); if (C.pen > 0.5) { deep++; fail('stuck in a surface', `${tag} at ${v} m/s, ${C.pen.toFixed(2)} m deep at ${sh.pos.x.toFixed(2)},${sh.pos.y.toFixed(2)},${sh.pos.z.toFixed(2)}, step ${k}, start ${from.x.toFixed(1)},${from.y.toFixed(1)},${from.z.toFixed(1)}`); break; } }
    if (A.deckAt(sh.pos.x, sh.pos.z) !== 2 && sh.pos.y < A.def.deck + sh.def.radius - 1e-6) { below++; fail('below the deck outside the trench', `${tag} at ${sh.pos.y.toFixed(2)}`); break; }
    if (rd.events.some(e => e.type === 'hit' && e.kind === 'wall')) touched = true; rd.events.length = 0; }
  return touched; };
const targets = W.inst.filter(I => I.x1 > b.minX && I.x0 < b.maxX && I.z1 > b.minZ && I.z0 < b.maxZ);
for (const I of targets) { const runsHere = RUNS * (I.tag.kind === 'foundry' ? 60 : I.tag.kind === 'module' ? 2 : I.tag.kind === 'deck' || I.tag.kind === 'trench' ? 8 : 4);
  for (let n = 0; n < runsHere; n++) {
    let ok = false, tries = 0;
    while (!ok && tries++ < 12) { const k = randTri(I.mesh.n), T = I.mesh.tri, o = k * 9, u = rng(), v = rng() * (1 - u);
      P.set(T[o] + (T[o + 3] - T[o]) * u + (T[o + 6] - T[o]) * v, T[o + 1] + (T[o + 4] - T[o + 1]) * u + (T[o + 7] - T[o + 1]) * v, T[o + 2] + (T[o + 5] - T[o + 2]) * u + (T[o + 8] - T[o + 2]) * v);
      if (!A.inField(P.x, P.y, P.z, 30) && !(A.deckAt(P.x, P.z) === 2 && A.inField(P.x, A.def.deck + 40, P.z, 30))) continue;
      const e1x = T[o + 3] - T[o], e1y = T[o + 4] - T[o + 1], e1z = T[o + 5] - T[o + 2], e2x = T[o + 6] - T[o], e2y = T[o + 7] - T[o + 1], e2z = T[o + 8] - T[o + 2];
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, l = Math.hypot(nx, ny, nz) || 1; N.set(nx / l, ny / l, nz / l);
      for (const sg of rng() < 0.5 ? [1, -1] : [-1, 1]) { D.set(N.x * sg + (rng() - 0.5) * 1.6, N.y * sg + (rng() - 0.5) * 1.6, N.z * sg + (rng() - 0.5) * 1.6).normalize(); if (D.dot(N) * sg < 0.34) D.addScaled(N, sg * 0.6).normalize();
        Q.copy(P).addScaled(D, 30); if (!A.inField(Q.x, Q.y, Q.z, 3) || !reach(Q)) continue; /* from where a ship can be: in the field, above its floor */ const h = W.raycast(Q.x, Q.y, Q.z, -D.x, -D.y, -D.z, 31, out); if (h < 25 || !A.free(Q.x, Q.y, Q.z, 3) || out.inst !== I) continue; ok = true; break; } }
    if (!ok) { skipped++; continue; }
    const v = SPEEDS[(n + I.id) % SPEEDS.length]; runs++; D.scale(-1); if (fly(Q, D, v, `${I.tag.kind}:${I.tag.k}`)) contacts++; } }
// down onto the station's deck beyond the rim deck (never through it, never below it)
let floorRuns = 0;
for (let n = 0; n < 400 * RUNS / 3; n++) { const x = b.minX + 40 + rng() * (2 * b.half - 80), z = b.minZ + 40 + rng() * (2 * b.half - 80); if (A.deckAt(x, z) !== 0 || !A.free(x, DECK_TOP + 30, z, 6)) continue;
  D.set(rng() - 0.5, -0.4 - rng(), rng() - 0.5).normalize(); Q.set(x, DECK_TOP + 30, z); floorRuns++; fly(Q, D, SPEEDS[n % 5], 'deck'); }
report.ships = { targets: targets.length, modules: targets.filter(I => I.tag.kind === 'module').length, runs, speeds: SPEEDS, reachedTheSurface: contacts, flownThrough: crossed, stuckDeeperThanHalfAMetre: deep, deepestContactMetres: +maxPen.toFixed(3), skipped, deckFlights: floorRuns, belowTheDeck: below, failures: fails.length - f4 };
console.log(`4. ships: ${runs} flights at ${SPEEDS.join('/')} m/s into ${targets.length} solid instances in the field (${report.ships.modules} of them the station's modules; ${skipped} without a free approach): ${contacts} reached the surface, ${crossed} flew through, ${deep} stuck; deepest contact after a step ${maxPen.toFixed(3)} m; ${floorRuns} flights down onto the deck: ${below} below the deck`);

// ---------- 5: bolts ----------
const f5 = fails.length; let bolts = 0, ended = 0, bworst = 0, floorBolts = 0, floorEnded = 0, underBolts = 0, underEnded = 0;
const shoot = (from, dir) => { sh.pos.copy(from); sh.prevPos.copy(from); sh.vel.set(0, 0, 0); qy.setAxisAngle(0, 1, 0, Math.atan2(dir.x, dir.z)); qx.setAxisAngle(1, 0, 0, -Math.asin(dir.y)); sh.quat.copy(qy).multiply(qx); r.fireCd = 0; r.heat = 0; r.overheat = 0; sh.stun = 0; rd.events.length = 0; rd.projectiles.length = 0;
  R.set(0, 0, 1).applyQuat(sh.quat); rd.step(SIM_DT, { ...NOCTRL, fire: true }); let end = rd.events.find(e => e.type === 'boltEnd'); for (let k = 0; k < 400 && !end; k++) { rd.events.length = 0; rd.step(SIM_DT, NOCTRL); end = rd.events.find(e => e.type === 'boltEnd'); } return end; };
for (let n = 0; n < 1200; n++) { const I = targets[Math.floor(rng() * targets.length)], k = randTri(I.mesh.n), T = I.mesh.tri, o = k * 9, u = rng(), v = rng() * (1 - u), dist = 20 + rng() * 380;
  P.set(T[o] + (T[o + 3] - T[o]) * u + (T[o + 6] - T[o]) * v, T[o + 1] + (T[o + 4] - T[o + 1]) * u + (T[o + 7] - T[o + 1]) * v, T[o + 2] + (T[o + 5] - T[o + 2]) * u + (T[o + 8] - T[o + 2]) * v);
  D.set(rng() - 0.5, (rng() - 0.5) * 0.6, rng() - 0.5).normalize(); Q.copy(P).addScaled(D, -dist);
  if (!A.inField(Q.x, Q.y, Q.z, 10) || !reach(Q) || !A.free(Q.x, Q.y, Q.z, 4)) continue; shipAxesF(D); const hh = W.raycast(Q.x, Q.y, Q.z, R.x, R.y, R.z, 900); if (hh < 5) continue;
  const want = Q.clone().addScaled(R, hh); if (!A.inField(want.x, want.y, want.z, -59)) continue;
  let under = -1; for (let s = 0; s < hh; s += 0.5) if (Q.y + R.y * s < A.floorY(Q.x + R.x * s, Q.z + R.z * s)) { under = s; break; } // the line passes below the field's floor first
  if (under >= 0) { underBolts++; const end = shoot(Q, D); if (end && end.edge && end.pos.dist(Q.clone().addScaled(R, under)) < 6) underEnded++; else { const X = Q.clone().addScaled(R, under); fail('bolt not absorbed by the floor', end ? `ended ${end.edge ? 'at the edge' : end.solid ? 'on a surface' : 'by its life'} at ${end.pos.x.toFixed(1)},${end.pos.y.toFixed(2)},${end.pos.z.toFixed(1)} (deck ${A.deckAt(end.pos.x, end.pos.z)}), the line dips under the floor at ${X.x.toFixed(1)},${X.y.toFixed(2)},${X.z.toFixed(1)} (deck ${A.deckAt(X.x, X.z)}), ${end.pos.dist(X).toFixed(1)} m apart; first solid on the line at ${hh.toFixed(1)} m, dip at ${under.toFixed(1)} m` : '-'); } continue; }
  bolts++; const end = shoot(Q, D); if (!end || !end.solid) { if (hh < 750) fail('bolt not ended on a surface', `at ${hh.toFixed(0)} m${end && end.edge ? ' (absorbed by the edge)' : ''} from ${Q.x.toFixed(1)},${Q.y.toFixed(1)},${Q.z.toFixed(1)} to ${want.x.toFixed(1)},${want.y.toFixed(1)},${want.z.toFixed(1)} (${I.tag.kind}), ended at ${end ? `${end.pos.x.toFixed(1)},${end.pos.y.toFixed(1)},${end.pos.z.toFixed(1)} deck ${A.deckAt(end.pos.x, end.pos.z)}` : '-'}`); continue; } ended++;
  const dd = end.pos.dist(want), alt = W.contact(end.pos.x, end.pos.y, end.pos.z, 0.6, C); bworst = Math.max(bworst, Math.min(dd, alt ? 0 : dd)); if (dd > 0.6 && !alt) fail('bolt ended off the surface', `${dd.toFixed(2)} m`); }
function shipAxesF(dir) { qy.setAxisAngle(0, 1, 0, Math.atan2(dir.x, dir.z)); qx.setAxisAngle(1, 0, 0, -Math.asin(dir.y)); R.set(0, 0, 1).applyQuat(new Quat().copy(qy).multiply(qx)); }
for (let n = 0; n < 300; n++) { const x = b.minX + 60 + rng() * (2 * b.half - 120), z = b.minZ + 60 + rng() * (2 * b.half - 120); if (A.deckAt(x, z) !== 0) continue; Q.set(x, A.def.deck + 15 + rng() * 120, z);
  D.set(rng() - 0.5, -0.5 - rng(), rng() - 0.5).normalize(); if (!A.free(Q.x, Q.y, Q.z, 4)) continue; shipAxesF(D); const hh = W.raycast(Q.x, Q.y, Q.z, R.x, R.y, R.z, (Q.y - A.def.deck) / -R.y + 1, out); if (hh < 0 || !out.inst || out.inst.tag.kind !== 'deck' || Math.abs(Q.y + R.y * hh - DECK_TOP) > 0.05) continue; // the deck is the first thing in the way
  let ok = true; for (let s = 0; s < (Q.y - A.def.deck) / -R.y; s += 2) if (A.deckAt(Q.x + R.x * s, Q.z + R.z * s) !== 0) { ok = false; break; } if (!ok) continue; floorBolts++;
  const end = shoot(Q, D); if (end && end.solid && !end.edge && Math.abs(end.pos.y - DECK_TOP) < 0.6) floorEnded++; else fail('bolt not ended on the deck', end ? `at y ${end.pos.y.toFixed(1)}${end.edge ? ' (edge)' : ''}` : 'no end'); }
report.bolts = { fired: bolts, endedOnASurface: ended, farthestFromTheSurfaceMetres: +bworst.toFixed(3), firedAtTheDeck: floorBolts, endedOnTheDeck: floorEnded, whoseLinePassesBelowTheFloor: underBolts, absorbedThere: underEnded, failures: fails.length - f5 };
console.log(`5. bolts: ${bolts} fired at the solid geometry from 20-400 m: ${ended} ended on a surface, farthest end ${bworst.toFixed(3)} m from it; ${underBolts} more whose line dips below the floor first: ${underEnded} absorbed there; ${floorBolts} fired down at the station's deck: ${floorEnded} ended on it`);

report.seconds = +((performance.now() - t0) / 1000).toFixed(1); report.failures = fails.length;
console.log(fails.length ? `${fails.length} FAILURES` : `Foundry Trench collision audit passed (${report.seconds} s)`);
if (arg('json', '')) fs.writeFileSync(arg('json', ''), JSON.stringify(report, null, 1));
process.exit(fails.length ? 1 : 0);
