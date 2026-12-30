// GALACTICUS V32 — temporal anti-aliasing (TAA) and faster loading, nothing else changed:
//   loading: only the course the title flies over is built at start (V31 built all nineteen, and compiled and warmed
//   up their shaders, before the title); every other course is built the first time it is needed, behind a loading
//   screen of its own, and kept for the rest of the session. Shader programs are compiled without waiting for each one
//   (asking for the result stalled the start once per programme); they are checked when first used, and at the latest
//   when a load finishes.
//   TAA: each frame is drawn shifted by a different fraction of a pixel (eight offsets in turn) and blended with the
//   frames before it, reprojected by the camera's motion (from depth) or by an object's own (a motion pass for what moved
//   by itself); the old colour is held to the new pixel's neighbourhood except on a surface that is the same as before
//   and not moving on the screen. On by default; Settings -> Graphics or ?taa=0 turns it off.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { GFX, TAA_OFFSETS } from '../src/render/gfx.js';
import { mat4 } from '../src/math.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = f => readFileSync(root + f, 'utf8');

test('loading: only the title\'s course is built at start; every other course is built when it is first needed', () => {
  const main = read('src/main.js');
  assert.doesNotMatch(main, /TRACK_DEFS\.map\(d => \[`Building/, 'no longer every course at start');
  assert.match(main, /\.\.\.\(first \? \[\[`Building \$\{this\.courseName\(first\)\}`, \(\) => this\.prepCourse\(first\)\]\] : \[\]\)/);
  assert.match(main, /else \{ this\.startAttract\(first\); this\.state = 'title'; this\.ui\.title\(this\.touch\); \}/, 'the title flies over the course built for it');
  assert.match(main, /courseOf\(id\) \{ if \(!this\.courses\.has\(id\)\) \{ this\.prepCourse\(id\); this\.warmNew\(id\); \} return this\.courses\.get\(id\); \}/);
  assert.match(main, /courseScene\(id, race, attract\) \{\n    const course = this\.courseOf\(id\)/, 'every race, online race and attract run gets its course built if need be');
  assert.match(read('src/br/game.js'), /course = g\.courseOf\(arena\.def\.track\)/, 'and every Battle Royale round');
  // a race start, a championship round and a course chosen in the list wait behind the loading screen
  assert.match(main, /if \(gate && \(!this\.courses\.has\(id\) \|\| this\.courseLoad\)\) \{ this\.loadCourse\(id, \(\) => this\.startRace\(false\)\); return; \}/);
  assert.match(main, /if \(!this\.courses\.has\(id\) \|\| this\.courseLoad\) \{ const st = this\.state; this\.loadCourse\(id, \(\) => \{ if \(this\.state === st\) this\.startAttract\(id\); \}\); return; \}/);
  assert.match(main, /if \(!now && !this\.courses\.has\(id\)\) return;/, 'hovering over the list shows built courses only (a click builds)');
  assert.match(main, /if \(!this\.courseLoad\) this\.gfx\.render\(/, 'nothing is drawn behind the loading screen (it hides the scene)');
  assert.match(main, /\['Compiling shaders', \(\) => this\.programsReady\(\)\]/);
  assert.match(main, /id => this\.mapOf\(id\)/, 'the track list draws each course\'s map when it first shows it');
  // a test link starts with its own course built (a race, the benchmark, a Battle Royale arena)
  assert.match(main, /firstCourse\(\) \{\n    if \(params\.has\('bench'\) \|\| params\.has\('skipmenu'\)\)/);
});

test('loading: a course comes out the same whatever was built before it (V31 built them all, always in one order)', () => {
  const run = ids => JSON.parse(execFileSync(process.execPath, [root + 'tests/v32-order.mjs', ids], { encoding: 'utf8', maxBuffer: 1 << 24 }));
  const after = run('vashti,cryost,canopy,eden,cruiser,foundry');
  for (const id of ['eden', 'foundry']) assert.equal(run(id)[id], after[id], `${id} alone and after other courses`);
});

test('shader programmes: compiled without waiting; checked when first used, failures still surface while loading', () => {
  const calls = [], gl = { VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4, ACTIVE_UNIFORMS: 5,
    createProgram: () => ({ p: 1 }), createShader: t => ({ t }), shaderSource() {}, compileShader: () => calls.push('compile'), attachShader() {}, linkProgram: () => calls.push('link'),
    getShaderParameter: () => { calls.push('shaderStatus'); return true; }, getProgramParameter: (p, k) => { calls.push(k === 4 ? 'linkStatus' : k === 5 ? 'uniforms' : 'done?'); return k === 5 ? 1 : k === 4 ? !p.bad : !!p.ready; },
    getActiveUniform: () => ({ name: 'uVP' }), getUniformLocation: (p, n) => n === 'uVP' ? { n } : null, getShaderInfoLog: () => 'syntax', getProgramInfoLog: () => 'link' };
  const g = Object.create(GFX.prototype); g.gl = gl; g.parallel = null;
  const rec = g.prog('vs', 'fs');
  assert.deepEqual(calls, ['compile', 'compile', 'link'], 'nothing waits for the compiler');
  assert.equal(g.unfinished.size, 1); assert.equal(g.programsPending, 0, 'without KHR_parallel_shader_compile nothing can be asked without waiting');
  assert.deepEqual(rec.u.uVP, { n: 'uVP' }, 'first use: checked and its uniforms read'); assert.equal(g.unfinished.size, 0);
  assert.ok(calls.includes('linkStatus')); const n = calls.length; void rec.u; assert.equal(calls.length, n, 'once');
  // with the extension: pending until the browser says it is done; a failing programme throws when the load finishes
  g.parallel = { COMPLETION_STATUS_KHR: 9 }; const r2 = g.prog('vs', 'fs'); assert.equal(g.programsPending, 1); r2.p.ready = true; assert.equal(g.programsPending, 0);
  const r3 = g.prog('vs', 'fs'); r3.p.bad = true; gl.getShaderParameter = () => false; assert.throws(() => g.finishPrograms(), /Shader error: syntax/);
});

test('TAA: eight sub-pixel offsets spread over the pixel; the jitter moves the picture by exactly that much', () => {
  assert.equal(TAA_OFFSETS.length, 8);
  for (const [x, y] of TAA_OFFSETS) assert.ok(Math.abs(x) < 0.5 && Math.abs(y) < 0.5);
  assert.equal(new Set(TAA_OFFSETS.map(o => o.join())).size, 8, 'all different');
  const mx = TAA_OFFSETS.reduce((a, o) => a + o[0], 0) / 8, my = TAA_OFFSETS.reduce((a, o) => a + o[1], 0) / 8; assert.ok(Math.abs(mx) < 0.07 && Math.abs(my) < 0.07, `centred: ${mx} ${my}`);
  const W = 960, H = 540, g = Object.create(GFX.prototype); Object.assign(g, { rz: true, w: W, h: H, taaRun: true, jit: [0.3, -0.2] });
  const P = g.persp(new Float64Array(16), 1.2, W / H, 0.3, 60000), J = g.jitter(Float64Array.from(P));
  const px = (M, p) => { const x = M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], y = M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15]; return [(x / w * 0.5 + 0.5) * W, (y / w * 0.5 + 0.5) * H]; };
  for (const p of [[3, 1, -20], [-40, 9, -800], [0, 0, -15000]]) { const a = px(P, p), b = px(J, p); assert.ok(Math.abs(b[0] - a[0] - 0.3) < 1e-6 && Math.abs(b[1] - a[1] + 0.2) < 1e-6, `${a} ${b}`); }
  g.taaRun = false; const K = g.jitter(Float64Array.from(P)); assert.deepEqual(Array.from(K), Array.from(P), 'no jitter without TAA');
});

test('TAA: the reprojection finds where a point was in the last frame, and how far away (the shader\'s own sums)', () => {
  const W = 960, H = 540, near = 0.3, far = 60000, g = Object.create(GFX.prototype); g.rz = true;
  const cam = (pos, fwd) => { const v = mat4.view(new Float64Array(16), { x: pos[0], y: pos[1], z: pos[2] }, (() => { const l = Math.hypot(...fwd); return { x: fwd[0] / l, y: fwd[1] / l, z: fwd[2] / l }; })(), { x: 0, y: 1, z: 0 });
    return mat4.multiply(new Float64Array(16), g.persp(new Float64Array(16), 72 * Math.PI / 180, W / H, near, far), v); };
  const clip = (M, p) => [0, 1, 2, 3].map(r => M[r] * p[0] + M[4 + r] * p[1] + M[8 + r] * p[2] + M[12 + r]);
  const lin = d => near * far / (near + d * (far - near)); // the shader's lin(), reversed depth
  const A = cam([1200, 40, -3500], [0.2, -0.05, 1]), B = cam([1203.5, 40.4, -3489], [0.24, -0.04, 1]); // the last frame, this frame (a ship at 200 m/s)
  const re = mat4.multiply(new Float64Array(16), A, mat4.invert(new Float64Array(16), B)), re32 = Float32Array.from(re);
  for (const P of [[1215, 38, -3460], [1300, 80, -2800], [900, 400, 4000]]) {
    const cb = clip(B, P), uv = [cb[0] / cb[3] * 0.5 + 0.5, cb[1] / cb[3] * 0.5 + 0.5], d = cb[2] / cb[3];
    const pc = clip(re32, [uv[0] * 2 - 1, uv[1] * 2 - 1, d]); pc[3] += 0; // uRe * vec4(ndc, depth, 1)
    const ca = clip(A, P), want = [ca[0] / ca[3] * 0.5 + 0.5, ca[1] / ca[3] * 0.5 + 0.5];
    const got = [pc[0] / pc[3] * 0.5 + 0.5, pc[1] / pc[3] * 0.5 + 0.5];
    assert.ok(Math.abs(got[0] - want[0]) * W < 0.05 && Math.abs(got[1] - want[1]) * H < 0.05, `the last frame's pixel: ${got} vs ${want}`);
    const ep = pc[3] * lin(d); assert.ok(Math.abs(ep - ca[3]) / ca[3] < 1e-3, `its distance then: ${ep} vs ${ca[3]}`);
  }
});

test('TAA: wired into the frame: jitter, motion pass, resolve, then everything after reads its result', () => {
  const src = read('src/render/gfx.js'), main = read('src/main.js');
  assert.match(src, /const taa = this\.taaRun = !!\(this\.taaOn && !this\.noTaa && fb\.taa && fb\.vel\);/);
  assert.match(src, /const j = HALTON\[F % 8\]; this\.jit = j; this\.proj\[8\] -= 2 \* j\[0\] \/ this\.w; this\.proj\[9\] -= 2 \* j\[1\] \/ this\.h;/);
  assert.match(src, /mat4\.invert\(this\.iv64, this\.vp64\); mat4\.multiply\(this\.re64, this\.vp64P, this\.iv64\);/, 'the reprojection in doubles');
  assert.match(src, /for \(const it of opaque\) \{ this\.draw\(it\); if \(taa && it\.pos\) this\.track\(it, F\); \}/, 'what moved by itself is found');
  assert.match(src, /if \(taa\) this\.motionPass\(scene, cam, dyn\);/);
  assert.match(src, /pass\(this\.P\.taa, out, u => \{ bind\(0, fb\.scene\.t, u\.uCur\); bind\(1, hist\.t, u\.uHist\); bind\(2, fb\.scene\.d, u\.uDepth\); bind\(3, fb\.vel\.t, u\.uVel\);/);
  assert.match(src, /pass\(this\.P\.bright, ch\[0\], u => \{ bind\(0, src\.t, u\.uTex\);/); assert.match(src, /bind\(0, src\.t, u\.uScene\); bind\(1, bloomOn/); assert.match(src, /bind\(0, src\.t, u\.uScene\); bind\(1, fb\.scene\.d, u\.uDepth\);/);
  assert.match(src, /x = this\.vpU, w = x\[3\]/, 'the sun (flare, light shafts) placed without the jitter');
  assert.match(read('src/racefx.js'), /m = gfx\.vpU;/, 'the HUD\'s markers and reticle too'); assert.match(read('src/br/game.js'), /m = g\.gfx\.vpU, cam/); assert.match(main, /m = this\.gfx\.vpU;/);
  for (const f of ['src/racefx.js', 'src/main.js', 'src/br/game.js', 'src/hud.js', 'src/camera.js']) assert.doesNotMatch(read(f), /gfx\.vp\b(?!U)/, `${f}: nothing projects with the jittered matrix`);
  // the resolve: the current colour rebuilt from its 3x3 samples, the depth check, the clip, the blend
  const a = src.indexOf('const TAA_FS'), b = src.indexOf('const HALTON'), fs = src.slice(a, b);
  assert.match(fs, /vec2 dv = off - uJit; float w = exp\(-2\.29\*dot\(dv, dv\)\);/);
  assert.match(fs, /float ep = vel\.a > \.5 \? vel\.b : pc\.w\*dl/);
  assert.match(fs, /h = mix\(h, h0, trust\*\(1\. - mo\)\);/);
  assert.match(fs, /if \(!fin\(rw\)\) continue;/, 'a broken (NaN) sample is left out: it cannot poison the history'); assert.match(fs, /if \(!fin\(hr\)\) \{ o = vec4\(c0\.rgb, dl\); return; \}/);
  assert.match(fs, /vec3 r = unsq\(rgb\(\(cur\*wc \+ h\*wh\)\/\(wc \+ wh\)\)\); o = vec4\(fin\(r\) \? r : c0\.rgb, dl\);/);
  // particles and glows mark themselves in the alpha channel; the cockpit has no motion of its own
  assert.match(src, /gl\.clearColor\(0, 0, 0, taa \? 0 : 1\)/); assert.match(src, /if \(taa\) gl\.colorMask\(true, true, true, false\);/);
  assert.match(src, /for \(const it of ov\) if \(it\.visible && !it\.blend\) \{ const m = it\.pos \? mat4\.compose/);
  // a new scene, a jump of the camera or the setting switched: the history is dropped (a new size resamples it)
  assert.match(src, /this\.taaCut = this\.taaReset \|\| tc\.f !== F - 1 \|\| tc\.env !== env \|\| \(!this\.taaPrev && \(tc\.w !== this\.w \|\| tc\.h !== this\.h\)\) \|\| Math\.hypot\(cam\.pos\.x - tc\.x, cam\.pos\.y - tc\.y, cam\.pos\.z - tc\.z\) > 60/);
  assert.match(src, /hist = this\.taaPrev \|\| fb\.taa\[\(this\.frameNo & 1\) \^ 1\]/, 'after a change of resolution the last result is resampled, not dropped');
  assert.match(main, /if \(this\.scene !== this\.taaScene\) \{ this\.taaScene = this\.scene; this\.gfx\.taaReset = true; \}/);
  // the setting: on unless switched off
  assert.match(main, /taa: 'on' \/\* V32: temporal anti-aliasing \*\//); assert.match(main, /this\.gfx\.taaOn = s\.taa !== 'off';/);
  assert.match(read('src/ui.js'), /onoff\('taa', 'Temporal anti-aliasing \(TAA\)'\)/); assert.match(src, /\[\?&\]taa=0\\b/);
});

test('V32 beside V31: its own saves, title and files; V31 kept byte for byte under /v31/', () => {
  const build = read('build.mjs'), keys = read('src/savekeys.js'), pages = read('.github/workflows/pages.yml');
  assert.match(build, /Galacticus V32/); assert.match(build, /galacticus-v32\.html/);
  assert.match(keys, /SAVE_KEY = 'galactic-rush\.v32', COPIED_KEY = 'galactic-rush\.v32\.v31-copied'/); assert.match(read('src/input.js'), /'galactic-rush\.v32'/); assert.match(read('src/br/game.js'), /'galactic-rush\.v32\.br'/);
  assert.match(pages, /cp dist\/site-v31\/index\.html dist\/site-v31\/config\.js dist\/site\/v31\//);
  const h = f => createHash('sha256').update(readFileSync(root + f)).digest('hex').slice(0, 16);
  assert.equal(h('dist/site-v31/index.html'), '42ee00ebe323fca0'); assert.equal(h('dist/site-v31/config.js'), 'c17131ad9a501321');
  assert.equal(h('dist/galacticus-v31.html'), '4481daacc1fdc131'); assert.equal(h('dist/galacticus-v31-artifact.html'), '0ab56f935fc94980'); // as published
  assert.match(read('src/mp/protocol.js'), /PROTOCOL = 4\b/);
});
