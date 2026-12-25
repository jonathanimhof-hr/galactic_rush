// GALACTICUS V27 — three courses fixed where they looked wrong, and the start screen in three sections:
//   Neon Spire: the megastructure the second tunnel (about halfway round) runs through is closed round the tunnel (its
//     underside, a face at each mouth), so nothing is seen through between the tunnel and the outer wall;
//   Cryost: the ice bore begins at the cave mouth (until V26 it began 20 m inside, behind a stretch without walls);
//   the Battlecruiser: the whole warship round the interior (src/render/courses/cruiserhull.js), the race opening with a
//     reveal from outside, the attract director keeping its shots inside the corridors or outside the ship;
//   the start screen: Race, Online and Pilot; Special race and Online Battle Royale as placeholders.
// Everything else on the three courses is checked unchanged against V26 by tests/v27-scenes.mjs (needs V26's tree).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getTrack } from '../src/sim/tracks.js';
import { Vec3, Quat } from '../src/math.js';
import { CameraRig } from '../src/camera.js';
import { STATIONS, HOLE, insideHull, sectionAt, cruiserIntro, fighterEdge, VANTAGE, inRoom } from '../src/render/courses/cruiserhull.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const fake = () => new Proxy(function () {}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : fake(), apply: () => fake() });
globalThis.document = globalThis.document || { createElement: () => ({ width: 256, height: 256, getContext: () => fake() }) };
const mockGfx = () => new Proxy({ P: {}, cfg: {}, w: 960, h: 540, mesh: (g, n = 0) => ({ count: g.idx.length, geo: g, inst: n }), texture: () => ({}), dataTexture: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => ({ u: {} })) });
const built = async id => { await import(pathToFileURL(root + 'src/render/courses/all.js')); const { buildCourse } = await import(pathToFileURL(root + 'src/render/courses/index.js')); return buildCourse(mockGfx(), getTrack(id)); };
const verts = function* (it) { const P = it.mesh.geo.pos, s = typeof it.scale === 'number' ? it.scale : 1, v = new Vec3();
  for (let k = 0; k < P.length; k += 3) { v.set(P[k] * s * (it.sx ?? 1), P[k + 1] * s * (it.sy ?? 1), P[k + 2] * s * (it.sz ?? 1)); if (it.quat) v.applyQuat(it.quat); if (it.pos) v.add(it.pos); yield v; } };
// every vertex of the items against the corridor: how many inside, the nearest distance outside, the samples they lie at
function located(t, items) { const loc = {}, at = new Set(); let n = 0, inside = 0, near = Infinity, hint = null;
  for (const it of items) for (const v of verts(it)) { if (hint == null) hint = t.nearestIndex(v); t.locate(v, hint, loc, 40); hint = loc.i; n++; at.add(loc.i);
    const out = Math.max(Math.abs(loc.x) - t.w[loc.i], Math.abs(loc.y) - t.h[loc.i]); if (out < -0.05) inside++; near = Math.min(near, out); } // (a bore's walls are the corridor's sides)
  return { n, inside, near, at }; }

// ------------------------------------------------------------------------------------------------ Neon Spire
test('Neon Spire: the second tunnel\'s megastructure is closed round it (underside, a face and frame at each mouth), all of it clear of the corridor', async () => {
  const t = getTrack('spire'), c = await built('spire'), caps = c.items.filter(it => it.tag === 'tunnelCap');
  assert.equal(caps.length, 6, 'the underside, the mouths\' faces, their frames and their lights');
  const r = located(t, caps); assert.equal(r.inside, 0, `${r.inside} of ${r.n} vertices inside the corridor`); assert.ok(r.near > 5, `nearest ${r.near.toFixed(2)} m`);
  const k = Math.round(t.N * 0.42); assert.ok(t.tunnel[k], 'the tunnel about halfway round');
  let a = k, b = k; while (t.tunnel[t.wrapIdx(a - 1)]) a = t.wrapIdx(a - 1); while (t.tunnel[t.wrapIdx(b + 1)]) b = t.wrapIdx(b + 1);
  const near = [...r.at].filter(i => ((i - a + t.N) % t.N) <= ((b - a + t.N) % t.N) + 30 || ((a - i + t.N) % t.N) <= 30); // at that tunnel, its mouths included
  assert.ok(near.length / r.at.size > 0.98, 'the closure is at the second tunnel and nowhere else');
});

// ------------------------------------------------------------------------------------------------ Cryost
test('Cryost: the ice bore runs from the cave mouth on, no stretch without walls, nothing in the corridor', async () => {
  const t = getTrack('cryost'), c = await built('cryost'), mouth = c.items.filter(it => it.tag === 'tunnel mouth'), { CRY } = await import(pathToFileURL(root + 'src/render/courses/cryost.js'));
  assert.equal(mouth.length, 1); const r = located(t, mouth); assert.equal(r.inside, 0, `${r.inside} of ${r.n} vertices inside the corridor`);
  const TUN = t.tags.get('tunnel'), mouthI = [...t.tags.get('snout'), ...TUN].find(i => t.pos[i].x >= CRY.front(t.pos[i].z)), first = t.wrapIdx(mouthI - 1); // the cave mouth (cryost.js)
  assert.ok(TUN[0] - first >= 6, 'the stretch from the mouth to the old bore');
  for (let i = first; i < TUN[0]; i++) assert.ok(r.at.has(i), `walls at sample ${i}`);
});

// ------------------------------------------------------------------------------------------------ the Battlecruiser
test('the Battlecruiser: the hull encloses the whole interior; its openings are the two hangars\' mouths', async () => {
  const t = getTrack('cruiser'), c = await built('cruiser');
  const inner = c.items.filter(it => it.mesh && it.mesh.geo && ['interior', 'fittings', 'parked', 'guns', 'containers', 'obstacles', 'energy', 'field'].includes(it.tag));
  let n = 0, out = 0; for (const it of inner) for (const v of verts(it)) { n++; if (!insideHull(v, 0)) out++; }
  assert.ok(n > 100000 && out === 0, `${out} of ${n} interior vertices outside the hull`);
  const hull = c.items.filter(it => it.tag === 'hull'); assert.equal(hull.length, 2); assert.ok(hull[0].cull && !hull[1].cull, 'the closed shell culls its inner faces, the fittings on it do not');
  // the openings: where the hangars' mouth frames end (their outer faces) the hull's holes begin and end
  const FP = (i, lat) => { const p = t.pos[i], B = t.bin[i]; return new Vec3(p.x + B.x * lat, p.y, p.z + B.z * lat); };
  for (const [tag, Wn, extra, key, side] of [['hangar', 46, 22, 'holeP', 1], ['hangar2', 40, 18, 'holeS', -1]]) {
    const ids = t.tags.get(tag), ps = ids.map(i => FP(i, -(Wn + extra) - 4)), z0 = Math.min(...ps.map(p => p.z)), z1 = Math.max(...ps.map(p => p.z)), x = ps[0].x;
    const k = STATIONS.findIndex(s => s[key]); assert.ok(k > 0, key);
    assert.ok(Math.abs(STATIONS[k].z - z0) < 1 && Math.abs(STATIONS[k + 1].z - z1) < 1, `${tag}: hole ${STATIONS[k].z}..${STATIONS[k + 1].z}, mouth ${z0.toFixed(1)}..${z1.toFixed(1)}`);
    const face = side > 0 ? STATIONS[k].xp : STATIONS[k].xs; assert.ok(side * (face - x) > 0 && side * (face - x) < 6, `${tag}: the hull's face ${face} just outside the frame at ${x.toFixed(1)}`);
    assert.ok(HOLE.lo >= -2.6 && HOLE.hi <= 51.4, 'the hole inside the frame\'s height');
  }
  // as long as a ship (bow +z, stern with engines -z), as broad as the stern needs
  assert.ok(STATIONS[STATIONS.length - 1].z - STATIONS[0].z > 3400 && STATIONS[0].xp - STATIONS[0].xs > 2500);
});
test('the Battlecruiser stays clear of the racing corridor and collides where it is drawn (the V25 audit, now with the whole hull)', async () => {
  const { execFileSync } = await import('node:child_process');
  const out = execFileSync(process.execPath, [root + 'tests/v25-cruiser-audit.mjs'], { encoding: 'utf8', timeout: 900000 }); assert.match(out, /PASS/);
});
test('the Battlecruiser\'s reveal flies in from outside the ship through the main hangar\'s mouth; fighters keep off the hull', () => {
  const I = cruiserIntro(), end = new Vec3(0, 1.5, -15), pts = [...I.pts, end, end]; assert.ok(I.dur > 5);
  const cat = (p0, p1, p2, p3, u) => { const o = new Vec3(), u2 = u * u, u3 = u2 * u; for (const k of ['x', 'y', 'z']) o[k] = 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3); return o; };
  let prev = null, crossed = 0;
  for (let k = 0; k <= 400; k++) { const u = k / 400, e = u * u * (3 - 2 * u), seg = Math.min(3.999, e * 4), j = Math.floor(seg), p = cat(pts[Math.max(0, j - 1)], pts[j], pts[j + 1], pts[Math.min(5, j + 2)], seg - j);
    if (p.x > 79) assert.ok(!insideHull(p, -1), `outside the hull at u ${u.toFixed(3)}: ${p.x.toFixed(0)} ${p.y.toFixed(0)} ${p.z.toFixed(0)}`);
    if (prev && prev.x > 77 && p.x <= 77) { crossed++; assert.ok(p.y > HOLE.lo + 2 && p.y < HOLE.hi - 2 && p.z > -150 && p.z < 190, `through the mouth: ${p.y.toFixed(1)} ${p.z.toFixed(1)}`); }
    prev = p; }
  assert.equal(crossed, 1, 'into the hangar once');
  for (let z = -2200; z <= 2600; z += 25) { const s = sectionAt(z); if (s) assert.ok(fighterEdge(z) >= s.xp + 89, `fighters off the flank at ${z}`); }
  for (const v of VANTAGE) assert.ok(!insideHull(v.pos, -100), 'the menu\'s outside cameras are well outside');
  assert.ok(inRoom(new Vec3(0, 10, 0)) && inRoom(new Vec3(-720, 10, 600)) && !inRoom(new Vec3(-1000, 10, -200)), 'the hangars, where the hull is seen from inside');
});
test('the attract director on an enclosed course: chase and flyby inside the corridors, fixed shots from outside; none from beside or above the corridor', () => {
  const t = getTrack('cruiser'), rig = new CameraRig(), r = { ti: 300, wrecked: false }, race = { racers: [r] }, seen = new Set(), loc = {};
  const vis = () => { const p = t.pointAt(r.ti, 0, 0); return { p, q: new Quat(), vel: t.tan[r.ti].clone().scale(120), boost: false, bank: 0, eye: new Vec3(0, 0.6, 0.5) }; };
  for (let k = 0; k < 400; k++) { r.ti = (300 + k * 5) % t.N; rig.shotT = 0; rig.broadcast(0.016, race, t, vis, { enclosed: true, vantage: VANTAGE }); const kind = rig.shot.kind; seen.add(kind);
    if (kind === 'exterior') assert.ok(!insideHull(rig.cam.pos, -100) && rig.cam.near > 1, 'outside, with the near plane moved out');
    if (kind === 'flyby') { t.locate(rig.shot.fixed, r.ti, loc, 200); assert.ok(Math.abs(loc.x) < t.w[loc.i] && Math.abs(loc.y) < t.h[loc.i], 'a flyby camera inside the corridor'); } }
  assert.deepEqual([...seen].sort(), ['chase', 'exterior', 'flyby']);
  const open = new Set(); for (let k = 0; k < 300; k++) { rig.shotT = 0; rig.broadcast(0.016, race, t, vis); open.add(rig.shot.kind); } assert.ok(open.has('heli') && open.has('dolly'), 'other courses keep their shots');
  rig.set(new Vec3(0, 2, -6), new Vec3(0, 1, 0), null, 50); assert.equal(rig.cam.near, 0.3, 'the hangar camera brings the near plane back');
  assert.match(readFileSync(root + 'src/main.js', 'utf8'), /this\.rig\.cam\.near = 0\.3; \/\/ V27: every camera starts each frame/, 'every frame starts with it in close (the Battle Royale\'s camera included)');
});

// ------------------------------------------------------------------------------------------------ the start screen
test('the start screen: three sections holding every mode it had, two placeholders, Escape goes back', () => {
  const ui = readFileSync(root + 'src/ui.js', 'utf8'), main = readFileSync(root + 'src/main.js', 'utf8'), html = readFileSync(root + 'index.html', 'utf8');
  for (const id of ['race', 'online', 'pilot']) assert.match(ui, new RegExp(`deck\\('${id}', '0[123]'`), id);
  const race = ui.slice(ui.indexOf("if (sec === 'race') inner"), ui.indexOf("else if (sec === 'online') inner")), online = ui.slice(ui.indexOf("else if (sec === 'online') inner"), ui.indexOf("else if (sec === 'pilot') inner")), pilot = ui.slice(ui.indexOf("else if (sec === 'pilot') inner"), ui.indexOf("else inner = `<div class=\"panel soonpanel\">"));
  for (const a of ['data-act="champContinue"', 'data-act="mode" data-arg="quick"', 'data-act="mode" data-arg="champ"', 'data-act="mode" data-arg="trial"', 'data-act="br" data-arg="open"', 'data-act="sec" data-arg="special"']) assert.ok(race.includes(a), 'Race: ' + a);
  for (const a of ['data-act="mp" data-arg="open"', 'data-act="sec" data-arg="onlinebr"']) assert.ok(online.includes(a), 'Online: ' + a);
  for (const a of ['data-act="pass" data-arg="open"', 'data-act="garage"', 'data-act="career"', 'data-act="acct" data-arg="open:title"', 'data-act="settings" data-arg="title"', 'data-act="controls" data-arg="title"']) assert.ok(pilot.includes(a), 'Pilot: ' + a);
  assert.match(ui, /special: \{ name: 'Special race', parent: 'race'/); assert.match(ui, /onlinebr: \{ name: 'Online Battle Royale', parent: 'online'/);
  assert.match(main, /case 'sec': this\.ui\.secFrom = this\.ui\.section; this\.ui\.openSection\(arg === 'top' \? null : arg, this\.touch\)/);
  assert.match(main, /else if \(back\) \{ const b = document\.querySelector\('#ui \[data-act="back"\]'\); if \(b\) b\.click\(\); else if \(this\.ui\.section\) this\.action\('sec', this\.ui\.sectionBack\(\)\); \}/);
  assert.match(html, /\.deck \{/); assert.match(html, /\.soonpanel \{/);
});
