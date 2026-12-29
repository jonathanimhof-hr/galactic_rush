// GALACTICUS V31 — the flicker removed, nothing else changed:
//   a reversed floating-point depth buffer (near 1, far 0: as fine at 20 km as the old one was at a few metres), so
//   distant ships, satellites and buildings no longer fight over their pixels; faces that overlap in one plane inside a
//   model (a plate on a hull, two road plates where they meet, a fan over a non-convex outline) are moved apart by a
//   hair in the copy sent to the graphics card (depthfix.js), so collisions and races see every model as built; stars
//   and sparks never shrink below a pixel (they fade instead of sparkling); the ambient particles burn steadily (V30
//   let some pulse).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Geo } from '../src/render/geo.js';
import { separateCoplanar, workerSource, paintHash } from '../src/render/depthfix.js';
import { findFights } from './v31-coplanar.mjs';
import { GFX } from '../src/render/gfx.js';
import { Ambient, KINDS } from '../src/render/ambient.js';
import { Vec3 } from '../src/math.js';
import { v31toV30 } from './v31-pbr.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = f => readFileSync(root + f, 'utf8');
const fights = g => findFights(g, { gap: 0.0003, minArea: 1e-6 }).pairs;

test('depthfix: the later of two plates lying flush on each other goes a hair in front, the model itself untouched', () => {
  const g = new Geo(); g.at(0, 0, 0).box(4, 1, 4, [0.5, 0.5, 0.5, 0]); g.at(1, 0, 0.5).box(1, 1, 1, [0.9, 0.1, 0.1, 0]); // the small block's top is flush with the big one's
  const geo = g.build(), copy = Float32Array.from(geo.pos), st = {};
  assert.ok(fights(geo) > 0, 'the model as built has faces fighting');
  const out = separateCoplanar(geo, { stats: st });
  assert.equal(fights(out), 0, 'none left'); assert.ok(st.fights > 0 && st.pieces === 1, JSON.stringify(st));
  assert.deepEqual(geo.pos, copy, 'the model as built (collision, the simulation) is not changed');
  assert.notEqual(out.pos, geo.pos); assert.equal(out.idx, geo.idx); assert.equal(out.nor, geo.nor);
  // the small block moved, by about 2 mm, the big one did not
  const V = geo.pos.length / 3, half = 24; let movedBig = 0, maxSmall = 0;
  for (let v = 0; v < V; v++) { const d = Math.hypot(out.pos[v * 3] - geo.pos[v * 3], out.pos[v * 3 + 1] - geo.pos[v * 3 + 1], out.pos[v * 3 + 2] - geo.pos[v * 3 + 2]); if (v < half) movedBig = Math.max(movedBig, d); else maxSmall = Math.max(maxSmall, d); }
  assert.equal(movedBig, 0); assert.ok(maxSmall > 0.0015 && maxSmall < 0.005, `${maxSmall}`);
});

test('depthfix: a model with nothing fighting is passed through as it is; plates overlapping in turn alternate instead of piling up', () => {
  const g = new Geo(); g.at(0, 0, 0).box(2, 1, 2, [1, 1, 1, 0]); g.at(5, 0, 0).box(2, 1, 2, [1, 1, 1, 0]);
  const geo = g.build(); assert.equal(separateCoplanar(geo), geo);
  const c = new Geo(); for (let k = 0; k < 12; k++) c.at(k * 1.5, 0, 0).box(2, 0.2, 1, [1, 1, 1, 0]); // a row of plates, each overlapping the next
  const row = c.build(), out = separateCoplanar(row); assert.equal(fights(out), 0);
  let top = 0; for (let v = 0; v < row.pos.length / 3; v++) top = Math.max(top, Math.abs(out.pos[v * 3 + 1] - row.pos[v * 3 + 1]));
  assert.ok(top < 0.0045, `two levels, not twelve: ${top}`);
});

test('depthfix: overlapping faces in the same paint are left alone (whichever wins looks the same); in another paint they are moved apart', () => {
  // a quad, and a triangle over part of it (a fan folding back over itself)
  const mk = col2 => { const pos = [0, 0, 0, 4, 0, 0, 4, 0, 4, 0, 0, 4, 0, 0, 0, 4, 0, 4, 1, 0, 3], col = [];
    for (let v = 0; v < 7; v++) col.push(...(v < 4 ? [0.5, 0.5, 0.5, 0] : col2));
    return { pos: new Float32Array(pos), nor: new Float32Array(21).map((_, i) => (i % 3 === 1 ? 1 : 0)), col: new Float32Array(col), mat: new Float32Array(28), idx: new Uint32Array([0, 2, 1, 0, 3, 2, 4, 6, 5]) }; };
  const same = mk([0.5, 0.5, 0.5, 0]), st = {}; assert.equal(separateCoplanar(same, { stats: st }), same); assert.ok(st.same > 0 && st.fights === 0, JSON.stringify(st));
  const other = mk([0.9, 0.1, 0.1, 0]), out = separateCoplanar(other); assert.equal(fights(out), 0);
  assert.ok(out.pos[4 * 3 + 1] > 0.0015, 'the red triangle (built later) lies a hair above the grey quad');
});

test('depthfix on a worker thread gives exactly what it gives here (the worker\'s code is the module\'s own)', () => {
  const g = new Geo(); for (let k = 0; k < 6; k++) g.at(k * 1.5, 0, 0).box(2, 0.2, 1, [k % 2, 0.5, 1 - (k % 2), 0]); g.at(1, 0.1, 0).box(1, 0.2, 1, [0.2, 0.9, 0.2, 0]);
  const geo = g.build(), here = separateCoplanar(geo); let got = null;
  const onmessage = new Function('performance', 'postMessage', 'let onmessage;\n' + workerSource() + '\nreturn onmessage;')(performance, d => { got = d; });
  onmessage({ data: { id: 7, pos: Float32Array.from(geo.pos), idx: geo.idx, ph: paintHash(geo) } }); // as the renderer sends it: the paint as a hash
  assert.equal(got.id, 7); assert.ok(got.pos && got.pos.length === here.pos.length); assert.deepEqual(Array.from(got.pos), Array.from(here.pos));
  const quiet = new Geo(); quiet.at(0, 0, 0).box(1, 1, 1, [1, 1, 1, 0]); const q = quiet.build(); onmessage({ data: { id: 8, pos: q.pos, idx: q.idx, ph: paintHash(q) } }); assert.equal(got.pos, null, 'nothing to move: nothing sent back');
});

test('the renderer draws every model through depthfix, and the depth buffer is reversed and floating point', () => {
  const src = read('src/render/gfx.js');
  assert.match(src, /const fix = !this\.noDepthFix && !geo\.noDepthFix && geo\.pos && geo\.idx && geo\.idx\.length >= 6, wk = fix \? this\.fixWorkerGet\(\) : null;\n    if \(fix && !wk\) \{ const t0 = performance\.now\(\); geo = separateCoplanar\(geo\);/);
  assert.match(src, /gl\.bindBuffer\(gl\.ARRAY_BUFFER, m\.bufs\[0\]\); gl\.bufferSubData\(gl\.ARRAY_BUFFER, 0, pos\);/, 'the worker\'s moved corners replace the positions on the card');
  assert.match(src, /this\.clipExt = gl\.getExtension\('EXT_clip_control'\)/);
  assert.match(src, /this\.rz \? gl\.DEPTH_COMPONENT32F : gl\.DEPTH_COMPONENT24/);
  assert.match(src, /clipControlEXT\(this\.clipExt\.LOWER_LEFT_EXT, this\.clipExt\.ZERO_TO_ONE_EXT\); gl\.clearDepth\(0\);/);
  assert.match(src, /clipControlEXT\(this\.clipExt\.LOWER_LEFT_EXT, this\.clipExt\.NEGATIVE_ONE_TO_ONE_EXT\); gl\.clearDepth\(1\); gl\.depthFunc\(gl\.LEQUAL\)/);
  assert.equal((src.match(/uRZ/g) || []).length, 16, 'every pass that reads the depth buffer knows which way it runs');
  // the projection: the near plane at depth 1, the far plane at 0 (reversed); the old one unchanged without the extension
  const m = new Float32Array(16), z = (M, d) => (M[10] * -d + M[14]) / d; // window depth of a point d in front of the eye (clip-control 0..1)
  GFX.prototype.persp.call({ rz: true }, m, 1.2, 16 / 9, 0.3, 60000);
  assert.ok(Math.abs(z(m, 0.3) - 1) < 1e-6 && Math.abs(z(m, 60000)) < 1e-6, `${z(m, 0.3)} ${z(m, 60000)}`);
  const step = d => z(m, d) - z(m, d + 0.001); assert.ok(step(20000) > 2 ** -24 * z(m, 20000), 'a millimetre still tells apart at 20 km');
  const o = new Float32Array(16); GFX.prototype.persp.call({ rz: false }, o, 1.2, 16 / 9, 0.3, 60000); assert.ok(Math.abs(o[10] + (60000 + 0.3) / (60000 - 0.3)) < 1e-4, 'the classic projection');
  assert.match(src, /revz=0/, '?revz=0 keeps the old depth buffer (for comparison)');
});

test('the ships\' shader: only the fine shadow map near the player, the filtered panel lines and the bump guard changed', () => {
  const src = read('src/render/gfx.js'), a = src.indexOf('const PBR_FS = `'), b = src.indexOf('`;', a), pbr = src.slice(a, b);
  assert.equal(createHash('sha256').update(v31toV30(pbr)).digest('hex').slice(0, 16), 'e0c92918ca34e17b', 'with those undone, V30\'s shader exactly');
  // the fine map: only ships cast into it, round the player's ship in races and Battle Royale, round the ship in the hangar
  assert.match(src, /if \(!it\.visible \|\| !it\.cast \|\| it\.prog !== 'pbrRacer'\) continue;/);
  assert.match(read('src/main.js'), /shadowNear: me && !sc\.attract \? 9 : 0/); assert.match(read('src/br/game.js'), /shadowNear: v \? 9 : 0/);
  assert.match(src, /r = env\.shadowR \|\| c\.shadowR \|\| 150/, 'the hangar\'s own 14 m shadow area is read');
  // the filtered grid: a line finer than a pixel is drawn as the share of the pixel it covers
  const N = 41.7, cover = (x, w) => { const a2 = x + 0.5 / N + w / 2, b2 = x + 0.5 / N - w / 2, F = v => Math.floor(v) + Math.min((v - Math.floor(v)) * N, 1); return Math.min(1, Math.max(0, (F(a2) - F(b2)) / (N * w))); };
  assert.ok(Math.abs(cover(0, 0.001) - 1) < 1e-9 && cover(0.5, 0.001) === 0, 'sharp close up');
  for (const x of [0, 0.13, 0.5, 0.77]) assert.ok(Math.abs(cover(x, 4) - 1 / N) < 1e-9, 'the average, wherever the pixel falls, when a pixel spans several cells');
});

test('no broken pixels: a part thinner than a pixel cannot come out as NaN or infinite (black dots, white glare)', () => {
  const src = read('src/render/gfx.js'), pbr = src.slice(src.indexOf('const PBR_FS = `'), src.indexOf('`;', src.indexOf('const PBR_FS = `')));
  const un = src.slice(src.indexOf('const UNLIT_FS'), src.indexOf('`;', src.indexOf('const UNLIT_FS')));
  assert.match(pbr, /if \(!\(abs\(col\.r\) \+ abs\(col\.g\) \+ abs\(col\.b\) < 1e20\)\) discard;\n  o = vec4\(col\*uOpacity, uOpacity\);/, 'dropped (what lies behind shows)');
  assert.match(un, /if \(!\(abs\(c\.r\) \+ abs\(c\.g\) \+ abs\(c\.b\) \+ abs\(a\) < 1e20\)\) \{ o = vec4\(0\.\); return; \}/);
  assert.match(pbr, /vec3 n = vN\/max\(length\(vN\), 1e-12\);/); assert.match(un, /vec3 n = vN\/max\(length\(vN\), 1e-6\);/);
  assert.equal((pbr.match(/return l > 1e-24 \? r\/l : n; \}/g) || []).length, 2, 'both bump functions keep the normal where the slopes vanish');
  assert.ok(!/normalize\(abs\(det\)\*n - g\)|normalize\(ad\*n - g\)/.test(pbr));
});

test('stars and sparks never shrink below a pixel: they fade instead of sparkling', () => {
  const src = read('src/render/gfx.js'), sky = src.slice(src.indexOf('const SKY_FS = `'), src.indexOf('const PREFILTER_FS'));
  assert.match(sky, /float star\(vec3 q, vec3 sp, float r0, float on, float share\)\{ float fw = length\(fwidth\(q\)\), r = max\(r0, fw\*\.8\)/);
  assert.equal((sky.match(/\bstar\(/g) || []).length, 5, 'all four star layers through star()');
  const bb = src.slice(src.indexOf('const BB_VS = `'), src.indexOf('const BB_FS = `'));
  assert.match(bb, /sm = 1\.25\*px/); assert.match(bb, /kk = \(s\*s\)\/\(sm\*sm\); s = sm;/); assert.match(bb, /vCol = aCol\*kk;/);
});

test('the ambient particles burn steadily: the same brightness frame after frame', () => {
  for (const [k, K] of Object.entries(KINDS)) assert.ok(!('flicker' in K), `${k} pulses`);
  const bb = () => { const a = []; return { cap: 9000, get n() { return a.length; }, set n(v) { a.length = v; }, add(...x) { a.push(x); }, a }; };
  for (const kind of ['embers', 'fireflies', 'sparks', 'motes', 'dust']) {
    const K = KINDS[kind], A = new Ambient(kind, {}, 3), cam = { pos: new Vec3(10, 20, 30) };
    for (const t of [1, 1.05, 1.1, 7.3]) {
      const f = { bbAdd: bb(), bbNorm: bb() }; A.draw(f, cam, t); const rows = [...f.bbAdd.a, ...f.bbNorm.a]; assert.ok(rows.length > 50, kind);
      for (const r of rows) { // only the fade by distance (near the eye, at the field's edge) changes a particle's brightness
        const d = Math.hypot(r[0] - cam.pos.x, r[1] - cam.pos.y, r[2] - cam.pos.z), fade = Math.min(1, Math.max(0, (d - 1.2) / 2.5)) * Math.min(1, Math.max(0, (K.R - d) / (K.R * 0.35)));
        assert.deepEqual([r[4], r[5], r[6]], K.col, `${kind}: colour`); assert.ok(Math.abs(r[7] - K.a * fade) < 1e-6, `${kind}: alpha ${r[7]} vs ${K.a * fade}`); }
    }
  }
});

test('no light blinks or flickers: beacons, running lights, strobes, holograms and laser gates burn steadily', async () => {
  const { readdirSync } = await import('node:fs');
  const files = [...readdirSync(root + 'src/render').filter(f => f.endsWith('.js')).map(f => 'src/render/' + f), ...readdirSync(root + 'src/render/courses').filter(f => f.endsWith('.js')).map(f => 'src/render/courses/' + f), 'src/br/view.js'];
  for (const f of files) { const src = read(f);
    assert.ok(!/blink && Math\.floor/.test(src), `${f}: a light switched on and off`);
    assert.ok(!/(intensity|opacity) = [^;]*Math\.random/.test(src), `${f}: a light at random brightness`);
    assert.ok(!/floor\(uTime\*/.test(src), `${f}: a shader stepping with the clock`); }
  const sv = read('src/render/shipvis.js');
  assert.ok(!/invulnBlink|hull\.visible = false/.test(sv), 'the respawn protection no longer hides the ship on alternate frames');
  assert.ok(!/Math\.random\(\) < 0\.12/.test(sv) && !/Math\.floor\(t \* 18\)/.test(sv), 'no engine cut-outs at random, no blinking shield');
  assert.match(sv, /const kk = n\.mode === 'strobe' \? 1\.4 : 1\.6;\n      fx\.bbAdd\.add\(/, 'every navigation light drawn every frame');
  assert.match(read('src/render/raceview.js'), /guard: s\.invuln \}/);
  const v = read('src/render/courses/vashti.js'); assert.match(v, /the welding torches glow steadily/); assert.ok(!/% 5\) !== 0/.test(v));
  // the laser gates: steady when on, fading in over the warning
  const { laserRamp } = await import('../src/render/courses/common.js');
  const race = on => ({ time: 10, laserActive: (g, tt) => tt >= 10 + on });
  assert.equal(laserRamp(race(0.05), {}), 1); assert.ok(Math.abs(laserRamp(race(0.35), {}) - 0.5) < 1e-9); assert.equal(laserRamp(race(2), {}), 0);
  const un = read('src/render/gfx.js'), m1 = un.slice(un.indexOf('if (uMode > .5 && uMode < 1.5)'), un.indexOf('else if (uMode > 1.5'));
  assert.ok(!/h2\(|floor/.test(m1), 'the holograms (the ghost ship, the hangar sign) without their random flicker');
});

test('V31 beside V30: its own saves, title and files; V30 kept byte for byte under /v30/', () => {
  const build = read('build.mjs'), keys = read('src/savekeys.js'), pages = read('.github/workflows/pages.yml');
  assert.match(build, /Galacticus V31/); assert.match(build, /galacticus-v31\.html/);
  assert.match(keys, /galactic-rush\.v31/); assert.match(read('src/input.js'), /'galactic-rush\.v31'/); assert.match(read('src/br/game.js'), /'galactic-rush\.v31\.br'/);
  assert.match(pages, /dist\/site-v30/);
  const h = f => createHash('sha256').update(readFileSync(root + f)).digest('hex').slice(0, 16);
  assert.equal(h('dist/site-v30/index.html'), 'a553740c81cddc68'); assert.equal(h('dist/site-v30/config.js'), 'e27459ecb885a27c');
  assert.match(read('src/mp/protocol.js'), /PROTOCOL = 4\b/);
});
