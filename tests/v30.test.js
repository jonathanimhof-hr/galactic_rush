// GALACTICUS V30 — every map's graphics reworked, the tracks themselves untouched:
//   a lit atmosphere for the planet-side skies (in each course's own palette), cloud decks drawn in depth (the shared deck
//   of nine worlds), cloud shadows and sky decks and cirrus where a world had none; a deeper baked nebula and a richer star field in
//   space; per-map grading and light balance; ambient particles in every map's air (snow, ash, embers, dust, motes,
//   fireflies, spray, rain, sparks, bubbles, space dust); rounder, lumpier asteroids and rocks; leafy outlines on the
//   trees' crowns; more lit windows in the towers; the streamed building relief freed a frame later (no draw of a freed mesh).
// The courses' data, obstacles and every race replay are V29's (tests/v11-frozen.mjs against V29's tree), as are the
// Battle Royale rounds (tests/v15-arenas-same.mjs); the ships (tests/progression.test.js: their meshes), the menus and the
// hangar are V29's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ALL_DEFS } from '../src/sim/tracks.js';
import { ARENAS } from '../src/br/arena.js';
import { LOOK, patchEnv, applyLook } from '../src/render/courses/look30.js';
import { Ambient, KINDS, ambientScale } from '../src/render/ambient.js';
import { Vec3 } from '../src/math.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = f => readFileSync(root + f, 'utf8');
const bb = (cap = 9000) => { const a = []; return { cap, get n() { return a.length; }, set n(v) { a.length = v; }, add(...x) { a.push(x); }, a }; };

test('every course and every arena has its V30 look', () => {
  for (const d of ALL_DEFS) assert.ok(LOOK[d.id], `no look for ${d.id}`);
  for (const a of Object.values(ARENAS)) assert.ok(LOOK[a.track], `no look for the arena ${a.id}`);
  assert.equal(Object.keys(LOOK).length, ALL_DEFS.length);
  for (const [id, L] of Object.entries(LOOK)) {
    assert.ok(L.grade && L.grade.con30 >= 1 && L.grade.con30 <= 1.15, `${id}: a gentle grade`);
    for (const [kind] of L.ambient || []) assert.ok(KINDS[kind], `${id}: ambient kind ${kind}`);
  }
});

test('a planet-side sky becomes the lit atmosphere, with decks lit by the course\'s own sun; space gets the deeper sky', () => {
  const atmo = { sky: 'atmo', sunCol: [2, 1.8, 1.6], hor: [0.6, 0.6, 0.7], zen: [0.1, 0.2, 0.5] };
  patchEnv(LOOK.canopy, atmo);
  assert.equal(atmo.sky30, true); assert.ok(atmo.clouds.cover > 0 && atmo.clouds.col.length === 3 && atmo.clouds.amb.length === 3);
  assert.equal(atmo.con30, LOOK.canopy.grade.con30);
  const before = JSON.stringify(atmo); patchEnv(LOOK.canopy, atmo); assert.equal(JSON.stringify(atmo), before, 'an environment is patched once');
  const water = { sky: 'atmo', fog: 0.0028, sunCol: [1, 1, 1] }; patchEnv(LOOK.atlantis2, water); assert.ok(!water.sky30, 'under the sea the sky is left as it was');
  const space = { sunCol: [2, 2, 2] }; patchEnv(LOOK.belt, space); assert.equal(space.sky30, true); assert.ok(!space.clouds);
  // the worlds with their own cloud dome draw no second deck in the sky
  for (const id of ['eden', 'dune2', 'frontline', 'ignara', 'cryost', 'pelagos', 'ascension', 'atlantis2', 'skyreach']) assert.equal(LOOK[id].sky.clouds.cover, 0, id);
});

test('the renderer: map-only changes; the ships\' shader, the hangar\'s sky and the menus as V29 had them', () => {
  const src = read('src/render/gfx.js');
  // the shader the ships are drawn with: V29's, apart from the towers' window lighting (facades, which no ship uses) and the
  // cloud deck's shade multiplied into the shadow lookup (the world's light: the ships fly through it too)
  const a = src.indexOf('const PBR_FS = `'), b = src.indexOf('`;', a);
  const pbr = src.slice(a, b).replace("float floorLit = step(.3, h2(vec2(c.y, floor(vW.x*.013) + floor(vW.z*.017)*7.))); /* V30: more of the towers' floors lit at dusk */", "float floorLit = step(.4, h2(vec2(c.y, floor(vW.x*.013) + floor(vW.z*.017)*7.)));")
    .replace('${CSHADE}\nfloat shadowAt0(vec3 w, vec3 n, float off); /* V30: the cloud deck\'s shade on top of the shadow map (cshade.js) */\nfloat shadowAt(vec3 w, vec3 n, float off){ return shadowAt0(w, n, off)*cloudShade(w); }\nfloat shadowAt0(vec3 w, vec3 n, float off){', 'float shadowAt(vec3 w, vec3 n, float off){')
    .replace('float lit = step(.36, h2(c))*floorLit,', 'float lit = step(.42, h2(c))*floorLit,').replace('e2 = mix(lit*win, .21*(1. - mech*.8), lod)', 'e2 = mix(lit*win, .16*(1. - mech*.8), lod)');
  assert.equal(createHash('sha256').update(pbr).digest('hex').slice(0, 16), '91aa5d79f3f3cecb', 'the ships\' shader is V29\'s');
  const racer = (src.match(/#ifdef M_RACER[\s\S]*?#endif/g) || []).join('\n') + (src.match(/pbrRacer: P\(V\('[^']*'\)\)/) || [''])[0];
  assert.equal(createHash('sha256').update(racer).digest('hex').slice(0, 16), 'c210cc77d5ad5ded', 'the racers\' own blocks are V29\'s');
  // the hangar (studio) sky never takes the V30 path; every V30 control defaults to "as before" when a scene does not set it
  assert.match(src, /on = env\.sky30 && !env\.studio \? 1 : 0/);
  assert.match(src, /if \(uAtmoSky > \.5 && uSky30 < \.5\)/);
  for (const k of ['sunMul', 'fogMul', 'envMul', 'satMul', 'expoMul', 'con30', 'lift30', 'gain30', 'sky30', 'cloudShade']) assert.ok(!read('src/render/hangar.js').includes(k), `the hangar sets no ${k}`);
  const cs = read('src/render/cshade.js'); assert.match(cs, /if \(uCShade\.x <= 0\.\) return 1\.;/, 'no cloudShade on a scene: the light exactly as before');
  for (const f of ['src/render/gfx.js', 'src/render/courses/v9kit.js', 'src/render/courses/v10kit.js', 'src/render/courses/dunekit.js', 'src/render/courses/cruiserkit.js', 'src/render/courses/atlantiskit.js']) assert.match(read(f), /return shadowAt0\(w, n(, off)?\)\*cloudShade\(w\);/, f);
  assert.match(src, /\(env\.fogMul \?\? 1\)/); assert.match(src, /\(env\.envMul \?\? 1\)/); assert.match(src, /gl\.uniform1f\(u\.uCon30, env\.con30 \|\| 1\)/);
  // the shared cloud deck: the deeper version only in the deck's own program
  const v9 = read('src/render/courses/v9kit.js');
  assert.match(v9, /gfx\.P\.v9cloud = gfx\.prog\(CLOUD_VS, CLOUD_FS\.replace\('precision highp float;', '#define CLOUD30\\nprecision highp float;'\)\)/);
  assert.equal((v9.match(/CLOUD30/g) || []).length, 3);
});

test('ambient particles: a fixed field round the camera, deterministic, faded near the eye, within the billboards\' room', () => {
  const a = new Ambient('snow', {}, 7), b = new Ambient('snow', {}, 7), c = new Ambient('snow', {}, 8);
  assert.deepEqual(a.p, b.p); assert.notDeepEqual(a.p, c.p);
  const cam = { pos: new Vec3(1234, -56, 789) }, B = bb();
  const fx = { bbAdd: bb(), bbNorm: B }; a.draw(fx, cam, 12.5);
  assert.ok(B.a.length > a.n * 0.5, `${B.a.length} of ${a.n} drawn`);
  for (const [x, y, z, s, , , , al] of B.a) { const d = Math.hypot(x - cam.pos.x, y - cam.pos.y, z - cam.pos.z); assert.ok(d <= KINDS.snow.R * Math.sqrt(3) + 1e-3 && d >= 1.2 - 1e-6, `${d}`); assert.ok(al > 0 && al <= KINDS.snow.a + 1e-6 && s > 0); }
  const full = { bbAdd: bb(100), bbNorm: bb(100) }; new Ambient('snow', {}, 1).draw(full, cam, 0); assert.equal(full.bbNorm.n, 0, 'never crowds out the race\'s own effects');
  assert.equal(ambientScale({ cfg: { msaa: 0 } }) < ambientScale({ cfg: { msaa: 4 } }), true);
  // applyLook draws a course's fields after its own update, in races and Battle Royale alike
  let up = 0, amb = 0; const course = { env: { sky: 'atmo', sunCol: [2, 2, 2] }, update() { up++; }, ambient() { amb++; } };
  applyLook({ cfg: { msaa: 4 } }, { def: { id: 'cryost', seed: 3 } }, course);
  const f2 = { bbAdd: bb(), bbNorm: bb() }; course.update(0.016, 3, null, f2, cam); course.ambient(0.016, 3, f2, cam);
  assert.equal(up, 1); assert.equal(amb, 1); assert.ok(f2.bbNorm.n > 0); assert.equal(course.env.sky30, true);
});

test('the streamed building relief frees a dropped mesh a frame later (no draw of a freed mesh)', () => {
  const v = read('src/br/view.js'), c = read('src/render/courses/city.js');
  assert.match(v, /drop = h => \{ Q\.push\(h\.it\.mesh\);/); assert.match(v, /for \(const m of Q\) gfx\.freeMesh\(m\); Q\.length = 0;/);
  assert.match(c, /freeQ\.push\(worst\.it\.mesh\)/); assert.match(c, /for \(const m of freeQ\) gfx\.freeMesh\(m\); freeQ\.length = 0;/);
});

test('V30 beside V29: its own saves, title and files; V29 kept byte for byte under /v29/', () => {
  const build = read('build.mjs'), keys = read('src/savekeys.js'), pages = read('.github/workflows/pages.yml');
  assert.match(build, /Galacticus V30/); assert.match(build, /galacticus-v30\.html/);
  assert.match(keys, /galactic-rush\.v30/); assert.match(read('src/input.js'), /'galactic-rush\.v30'/);
  assert.match(pages, /dist\/site-v29/);
  const h = f => createHash('sha256').update(readFileSync(root + f)).digest('hex').slice(0, 16);
  assert.equal(h('dist/site-v29/index.html'), '388d9d0a4f57ed28'); assert.equal(h('dist/site-v29/config.js'), '219e01a2b6b22959');
});
