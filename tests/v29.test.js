// GALACTICUS V29 — every ship rebuilt in detail, nothing else changed:
//   the six ships (src/render/models.js) on one shared kit: lofted fuselages, airfoil wings with their control surfaces cut
//   out of them, intakes with fan faces, refined nozzles, framed canopies, nav-light pods, RCS blocks, antennas, domes,
//   grilles, hatches, cannon ports; each built twice (full detail, and a light version for far away);
//   the racers' own shader program (pbrRacer: finer, shallower panel lines; modelled canopy frames), every other program
//   exactly V28's; a more detailed cockpit.
// Their stats, sizes, engines, lights, control surfaces and paint regions are V28's (tests/specs/v28-ships.json).
// Every course's scene is checked unchanged against V28 by tests/v29-scenes.mjs (needs V28's tree).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SHIPS } from '../src/config.js';
import { buildShip, buildCockpit, SHIP_EXTENT, REGION } from '../src/render/models.js';
import { ShipVisual } from '../src/render/shipvis.js';
import { Vec3, Quat } from '../src/math.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const REF = JSON.parse(readFileSync(root + 'tests/specs/v28-ships.json', 'utf8'));
const dist = (a, b) => Math.hypot(a.x - b[0], a.y - b[1], a.z - b[2]);
const DETAIL = [0, 0.4, 1, 1.1, 1.2, 1.3, 2]; // plain, engine glow, hull (and its paint regions), glass: as V7-V28
const models = Object.fromEntries(SHIPS.map(d => [d.id, { hi: buildShip(d), lo: buildShip(d, null, null, 1) }]));

test('the ships\' stats are V28\'s, unchanged', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(SHIPS)), REF.config);
});

test('each ship keeps V28\'s size, engines, lights, wingtips, pilot\'s eye, number band and control surfaces', () => {
  for (const d of SHIPS) { const m = models[d.id].hi, R = REF.models[d.id];
    assert.ok(Math.abs(m.scale / R.scale - 1) < 0.01, `${d.id}: scale ${m.scale.toFixed(4)} (V28 ${R.scale})`);
    assert.equal(m.engines.length, R.engines.length, d.id);
    m.engines.forEach((e, i) => { assert.ok(dist(e, R.engines[i]) < 0.03 && Math.abs(e.r - R.engines[i][3]) < 0.003, `${d.id}: engine ${i} ${dist(e, R.engines[i]).toFixed(3)} m from V28's`); });
    assert.deepEqual(m.nav.map(n => [n.mode, n.col.join(',')]), R.nav.map(n => [n[3], n[4]]), `${d.id}: nav lights`);
    m.nav.forEach((n, i) => assert.ok(dist(n, R.nav[i]) < 0.06, `${d.id}: nav light ${i}`));
    m.tips.forEach((t, i) => assert.ok(dist(t, R.tips[i]) < 0.06, `${d.id}: wingtip ${i}`)); assert.equal(m.tips.length, R.tips.length);
    assert.ok(dist(m.eye, R.eye) < 0.06, `${d.id}: the pilot's eye (cockpit camera)`);
    m.decal.box.forEach((v, i) => assert.ok(Math.abs(v - R.decal[i]) < 0.06, `${d.id}: number band`));
    assert.deepEqual(m.flaps.map(f => f.kind + ':' + f.sign), R.flaps, `${d.id}: control surfaces, in order`);
  }
});

test('each ship stays inside its collision budget, in far more detail than V28, and is a clean mesh', () => {
  for (const d of SHIPS) { const { hi: m, lo } = models[d.id], R = REF.models[d.id], P = m.geo.pos, N = m.geo.nor;
    let r = 0; for (let k = 0; k < P.length; k += 3) r = Math.max(r, Math.hypot(P[k], P[k + 1], P[k + 2]));
    for (const f of m.flaps) { const Q = f.mesh.pos; for (let k = 0; k < Q.length; k += 3) r = Math.max(r, Math.hypot(Q[k] + f.pivot.x, Q[k + 1] + f.pivot.y, Q[k + 2] + f.pivot.z)); }
    assert.ok(r <= SHIP_EXTENT + 1e-4, `${d.id}: ${r.toFixed(3)} m from the centre`);
    assert.ok(m.tris > R.tris * 2, `${d.id}: ${m.tris} triangles (V28 ${R.tris})`);
    for (let k = 0; k < N.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]); assert.ok(Number.isFinite(P[k] + P[k + 1] + P[k + 2]) && Math.abs(l - 1) < 1e-3, `${d.id}: vertex ${k / 3}`); }
    for (let k = 0; k < m.geo.idx.length; k++) assert.ok(m.geo.idx[k] < P.length / 3);
    const det = new Set(); for (let k = 3; k < m.geo.mat.length; k += 4) det.add(Math.round(m.geo.mat[k] * 10) / 10);
    assert.ok([...det].every(x => DETAIL.includes(x)), `${d.id}: detail codes ${[...det]}`);
    for (const reg of [1 + REGION.primary, 1 + REGION.accent, REGION.glow]) assert.ok(det.has(Math.round(reg * 10) / 10), `${d.id}: paint region ${reg} (the garage's paint shop)`);
    assert.ok(det.has(2), `${d.id}: a canopy`);
    // the light version for far away: the same scale (it is drawn with the full ship's paint frame and flaps), at most half the triangles
    assert.equal(lo.scale, m.scale); assert.ok(lo.tris < m.tris * 0.5, `${d.id}: light version ${lo.tris} triangles`);
    assert.deepEqual(lo.engines.map(e => [e.x, e.y, e.z, e.r]), m.engines.map(e => [e.x, e.y, e.z, e.r]));
  }
});

test('a racer is drawn with its own program, its light version beyond 55 m', () => {
  const gfx = { mesh: g => ({ g }), texture: () => ({}), updateTexture: () => {} }, fx = { bbAdd: { add() {} }, spawn() {}, smoke() { return null; }, sparks() {} };
  const v = new ShipVisual(gfx, SHIPS[0], {}), m = v.model, st = { pos: new Vec3(0, 0, 0), quat: new Quat(), vel: new Vec3(0, 0, 50), ctrl: {}, hull01: 1, throttle: 1, shield: 0, stun: 0 };
  assert.equal(v.hull.prog, 'pbrRacer'); assert.ok(v.flaps.every(f => f.it.prog === 'pbrRacer'));
  v.update(0.016, 0, st, fx, new Vec3(0, 0, 20)); assert.equal(v.hull.mesh, m.mesh, 'close: the full ship');
  v.update(0.016, 0, st, fx, new Vec3(0, 0, 80)); assert.equal(v.hull.mesh, m.meshLo, 'far: the light version');
  assert.equal(v.flames.length, m.engines.length);
});

// the shaders: every program but the racers' is V28's (the racers' changes sit in #ifdef M_RACER blocks)
function stripRacer(src) {
  const L = src.split('\n'), out = [];
  for (let i = 0; i < L.length; i++) {
    if (L[i].trim() !== '#ifdef M_RACER') { out.push(L[i]); continue; }
    let depth = 0, inElse = false;
    for (i++; i < L.length; i++) { const t = L[i].trim();
      if (/^#if(n?def)?\b/.test(t)) { depth++; if (inElse) out.push(L[i]); continue; }
      if (t === '#endif') { if (depth === 0) break; depth--; if (inElse) out.push(L[i]); continue; }
      if (t === '#else' && depth === 0) { inElse = true; continue; }
      if (inElse) out.push(L[i]); } }
  return out.join('\n').replace(" pbrRacer: P(V('M_HULL M_STRUCT M_CUSTOM M_RACER')),", '');
}
test('the renderer: the racers\' program added, every other shader exactly V28\'s', () => {
  const src = readFileSync(root + 'src/render/gfx.js', 'utf8');
  assert.match(src, /pbrRacer: P\(V\('M_HULL M_STRUCT M_CUSTOM M_RACER'\)\)/);
  assert.equal(createHash('sha256').update(stripRacer(src).replace(/\s+/g, '')).digest('hex').slice(0, 16), '0d66f5c421c729a6', 'gfx.js without its racer-only parts is V28\'s');
  assert.match(src, /#ifdef M_RACER\n[^#]*-sign\(vLN\.x\)\*\(vL\.z - uDecalBox\.x\)[^\n]*\n#else\n[^\n]*-sign\(vL\.x\)\*\(vL\.z - uDecalBox\.x\)/, 'the race number faces out by the surface\'s normal on racers (it read mirrored on one side of the offset Wisp)');
  assert.ok(!/M_RACER/.test(src.replace(/#ifdef M_RACER[\s\S]*?#endif/g, '').replace(/pbrRacer: P\(V\('M_HULL M_STRUCT M_CUSTOM M_RACER'\)\)/, '')), 'M_RACER only in its own blocks');
});

test('the cockpit: more detail round the same instrument screen', () => {
  const c = buildCockpit(), h = a => createHash('sha256').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex').slice(0, 16);
  assert.ok(c.body.idx.length / 3 > 2500, `${c.body.idx.length / 3} triangles`);
  assert.equal(c.screen.pos.length, 72, 'the screen is the one box it was');
  const s = c.screen.pos; let cy = 0, cz = 0; for (let k = 0; k < s.length; k += 3) { cy += s[k + 1]; cz += s[k + 2]; } cy /= s.length / 3; cz /= s.length / 3;
  assert.ok(Math.abs(cy + 0.255) < 1e-6 && Math.abs(cz - 0.71) < 1e-6, 'where it was'); void h;
});

test('V29 beside V28: its own saves, title and files; V28 kept byte for byte under /v28/', () => {
  const build = readFileSync(root + 'build.mjs', 'utf8'), keys = readFileSync(root + 'src/savekeys.js', 'utf8'), pages = readFileSync(root + '.github/workflows/pages.yml', 'utf8');
  assert.match(build, /Galacticus V29/); assert.match(build, /galacticus-v29\.html/);
  assert.match(keys, /galactic-rush\.v29/); assert.match(readFileSync(root + 'src/input.js', 'utf8'), /'galactic-rush\.v29'/);
  assert.match(pages, /dist\/site-v28/);
  const h = f => createHash('sha256').update(readFileSync(root + f)).digest('hex').slice(0, 16);
  assert.equal(h('dist/site-v28/index.html'), '981a1bdfe862b40c'); assert.equal(h('dist/site-v28/config.js'), '93cf26045fb73266');
});
