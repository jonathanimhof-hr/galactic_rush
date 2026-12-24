// GALACTIC RUSH V22 — Halo of Vashti, the new route (src/sim/tracks-v22.js): a figure of eight through the ring of the
// gas giant Vashti.
//   the planet: on the horizon, its equator in the ring plane, so the ring the course flies through is the ring that
//     reaches out to it across the sky (the course lies 17 km from its centre, in the dense inner part of the ring);
//   the ring: three translucent sheets of ice dust (the ring's own radial profile of ringlets and gaps, grain, light
//     through the thin parts from below, forward scattering toward the sun), with holes where the course goes through,
//     fading out near the camera, where the ring is its particles: some ten thousand blocks of ice and rock in a slab
//     60 m thick, densest at its middle, with dust clouds drifting in it;
//   the fleet: the carrier along the start straight, the tender in the drydock, the flagship (Warden class, scaled up
//     by 1.4) whose halo ring the course flies through, more ships at anchor in the distance, shuttles and patrols;
//   the drydock: frames of girders round the corridor every 44 m (its three girders across the corridor are the
//     course's obstacles, drawn by hazards() where they collide), cradle arms to the tender, the skeleton of a new hull
//     with welders at work; the graveyard: burning hulks of the last battle;
//   the obstacles: blocks of ice and pieces of wreckage drawn exactly on their collision spheres.
// Nothing solid stands in the corridor (tests/v22-vashti-audit.mjs).
import { Vec3, Quat, makeRng, mat4 } from '../../math.js';
import { Geo, QY, DET } from '../geo.js';
import { hexField, gates, pickups, routeGuides, hazards, movers, skirmish, planetItems, ringProfile, v3, fq, P } from './common.js';
import { buildWreck, buildPatrol, buildHauler } from '../props.js';
import { Frustum, InstanceSet } from '../lod.js';
import { rockGeo } from './belt.js';
import { capitalShip } from '../capital.js';
import { pbrVariant } from '../gfx.js';
import { Clearance, VS, LIGHT } from './v9kit.js';
import { icosphere } from './v10kit.js';

// the ring's sheets of ice dust. vM.x: which of the three sheets (its grain differs); uHole: discs (x, z, radius) where
// the course goes through the ring; uPlanet: the planet's centre, uRing: inner and outer radius of the ring
const SHEET_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
uniform vec4 uHole[8]; uniform vec3 uPlanet; uniform vec4 uRing; uniform sampler2D uRingT;
void main(){
  float d = length(uCam - vW), lay = vM.x; vec2 q = vW.xz;
  float r = length(q - uPlanet.xz), u = (r - uRing.x)/(uRing.y - uRing.x);
  vec4 prof = texture(uRingT, vec2(clamp(u, 0., 1.), .5)); /* the ring's own ringlets and gaps (as the planet's ring in the sky) */
  vec4 N1 = texture(uNoise, vec3(q*.0017 + lay*.31, lay*.37)), N2 = texture(uNoise, vec3(q*.0123 + lay*.17, lay*.53 + .2)), N3 = texture(uNoise, vec3(q*.061, lay*.71 + .4));
  float grain = N1.r*.55 + N2.g*.45 + (N3.r - .5)*.25*(1. - smoothstep(300., 1200., d));
  float a = clamp(prof.a*(.25 + .9*grain) - .06, 0., .62)*(lay > 1.5 || lay < .5 ? .62 : .8);
  for (int k = 0; k < 8; k++) { vec4 h = uHole[k]; if (h.z <= 0.) continue; float e = length(q - h.xy); a *= smoothstep(h.z, h.z*1.7, e); }
  a *= smoothstep(30., 240., d)*(1. - smoothstep(16000., 26000., d)); /* near the camera the ring is its blocks of ice */
  vec3 v = (uCam - vW)/max(d, 1e-3), L = uSunDir; float above = step(vW.y, uCam.y);
  /* the sunlit face: diffuse light off the ice; the other face: light coming through, the more the thinner the dust */
  float lit = above > .5 ? max(L.y, 0.)*.9 + .1 : max(L.y, 0.)*(.08 + 1.1*(1. - prof.a)*(1. - grain*.5)) + .03, fwd = pow(max(dot(-v, L), 0.), 6.)*(above > .5 ? 1. : .35*(1. - prof.a*.6));
  vec3 alb = mix(vec3(.6, .53, .44), vec3(.86, .83, .78), N2.b)*mix(vec3(1.), prof.rgb*2.2, .35);
  vec3 sky = textureLod(uEnv, vec3(0., above > .5 ? 1. : -1., 0.), 5.).rgb;
  vec3 col = alb*uSunCol*(lit*.32 + fwd*.6) + alb*sky*uEnvInt*.6;
  float fog = 1. - exp(-uFog*uFog*d*d*.35); col = mix(col, uFogCol, fog);
  o = vec4(col*a, a);
}`;
const ensureSheet = gfx => { if (!gfx.P.v22sheet) gfx.P.v22sheet = gfx.prog(VS, SHEET_FS); };

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// a quaternion turning +z to the direction d (with x level)
const toward = (d) => { const z = d.clone().normalize(), up = Math.abs(z.y) > 0.95 ? v3(1, 0, 0) : v3(0, 1, 0), x = new Vec3().crossVectors(up, z).normalize(), y = new Vec3().crossVectors(z, x); return new Quat().fromBasis(x, y, z); };
// a box girder from a to b, th thick
const beam = (g, a, b, th, col) => { const d = b.clone().sub(a), L = d.len(), c = a.clone().add(b).scale(0.5); g.at(c.x, c.y, c.z, toward(d)).box(th, th, L, col); };

export function buildVashti(gfx, t) {
  ensureSheet(gfx);
  const rng = makeRng(t.def.seed * 23 + 11), R = () => rng(), items = [], N = t.N, clear = new Clearance(t);
  const at = tag => t.tags.get(tag) || [], mid = (tag, f = 0.5) => { const a = at(tag); return a[Math.min(a.length - 1, Math.floor(f * a.length))]; };
  const LEFT = i => t.bin[i].clone().scale(-1), UP = i => t.nrm[i], FWD = i => t.tan[i];
  const yawOf = d => Math.atan2(d.x, d.z) * 180 / Math.PI;

  // ---------------------------------------------------------------- the planet and the light
  const env = { sunDir: v3(0.65, 0.28, -0.7).normalize(), sunCol: [3.4, 2.9, 2.3], fogCol: [0.07, 0.05, 0.035], fog: 0.00032, envInt: 0.95, expo: 1.0, shafts: 0.55, reverb: 'open',
    nebA: [0.45, 0.25, 0.08], nebB: [0.08, 0.2, 0.3], nebC: [1, 0.85, 0.6], base: [0.006, 0.009, 0.013], neb: 0.85, seed: 21.9, sat: 1.06, lift: [0.004, 0.008, 0.012], gain: [1.05, 1.0, 0.92],
    planet: { dir: v3(-0.55, 0.0, 0.83), dist: 17200, r: 9500, type: 1, bands: 16, tilt: 0, bright: 0.55, ringTilt: 0, a: [0.85, 0.6, 0.35], b: [0.55, 0.3, 0.18], c: [0.95, 0.85, 0.7], atmo: [1, 0.75, 0.45], ring: [0.85, 0.7, 0.5], ring2: [0.55, 0.48, 0.4] } };
  const pl = env.planet, PC = pl.dir.clone().normalize().scale(pl.dist), RIN = pl.r * 2.4 * 0.55, ROUT = pl.r * 2.4;
  // the planet's own ring is drawn here (its sheets and its blocks), not as the planet's distant disc
  items.push(...planetItems(gfx, env, 53).filter(it => it.prog !== 'ring'));
  const prof = ringProfile(53, pl.ring, pl.ring2), opAt = (x, z) => { const u = (Math.hypot(x - PC.x, z - PC.z) - RIN) / (ROUT - RIN); if (u <= 0 || u >= 1) return 0; return prof[Math.floor(u * 2047) * 4 + 3] / 255; };
  const ringT = gfx.dataTexture ? gfx.dataTexture(2048, 1, prof) : null;

  // ---------------------------------------------------------------- the fleet: carrier, tender, flagship
  const fleetShips = [], rim = [0.08, 0.06, 0.04], boxes = []; // boxes: what the ring's blocks keep out of (centre, half sizes, yaw)
  const ship = (kind, pos, dir, scale = 1, half) => { const sh = capitalShip(gfx, kind, { pos, quat: QY(yawOf(dir)) }, { rim, scale }); for (const it of sh.items) it.tag = 'fleet'; items.push(...sh.items); fleetShips.push(sh); if (half) boxes.push({ c: pos, h: half.map(v => v * scale), q: QY(yawOf(dir)) }); return sh; };
  // the carrier: along the start straight on its left, its outrigger rails 40 m from the corridor, its keel 47 m above the ring
  const iC = Math.round(N * 0) + 45, carrierPos = t.pos[iC].clone().addScaled(LEFT(iC), 34 + 40 + 270); carrierPos.y = 112;
  ship('bastion', carrierPos, FWD(iC), 1, [380, 270, 760]);
  // the tender in the drydock, on its right
  const yA = at('yard'), iT = yA[Math.floor(yA.length * 0.55)], tenderPos = t.pos[iT].clone().addScaled(t.bin[iT], 26 + 36 + 197); tenderPos.y = 124;
  ship('atlas', tenderPos, FWD(iT), 1, [200, 90, 510]);
  // the flagship: its halo ring round the middle of the halo straight; the corridor runs past its belly 162 m from its axis
  const hA = at('halo'), iH = hA[95], SC = 1.4, ringMid = t.pos[iH].clone().addScaled(UP(iH), 114.5).addScaled(LEFT(iH), 114.5), flagPos = ringMid.clone().addScaled(FWD(iH), 75 * SC);
  ship('warden', flagPos, FWD(iH), SC, [195, 195, 600]);
  // more of the fleet at anchor, far out
  let cx = 0, cz = 0; for (const p of t.pos) { cx += p.x; cz += p.z; } cx /= N; cz /= N;
  for (const [kind, x, y, z, yaw] of [['bastion', cx + 3600, 420, cz - 2600, 70], ['warden', cx - 4200, 380, cz - 1800, 160], ['atlas', cx + 2400, -380, cz + 3900, -30]])
    { const sh = capitalShip(gfx, kind, { pos: v3(x, y, z), quat: QY(yaw) }, { rim }); for (const it of sh.items) it.tag = 'fleet'; items.push(...sh.items); fleetShips.push(sh); }

  // ---------------------------------------------------------------- the drydock
  const dock = new Geo(), dockLit = new Geo().mat(0, 0.4, 5, 0), STEEL = [0.3, 0.3, 0.32, 0], RUST = [0.42, 0.25, 0.14, 0], YEL = [0.85, 0.62, 0.1, 0], lamps = [];
  const obsIdx = t.obstacles.filter(o => o.type !== 'sphere').map(o => o.i);
  const frames = []; { const a = yA[0] + 4, b = yA[yA.length - 1] - 2; for (let i = a; i <= b; i += 11) frames.push(i); for (const i of obsIdx) if (!frames.some(f => Math.abs(f - i) < 4)) frames.push(i); frames.sort((x, y) => x - y);
    for (let k = 0; k < frames.length; k++) { const i = frames[k]; if (obsIdx.includes(i)) continue; const near = obsIdx.find(o => Math.abs(o - i) < 6); if (near !== undefined) frames[k] = near; } }
  const fr0 = [...new Set(frames)].sort((x, y) => x - y), FO = 6, FT = 3; // the frames' inner faces 6 m off the corridor, 3 m girders
  const corner = (i, sx, sy) => P(t, i, sx * (t.w[i] + FO + FT / 2), sy * (t.h[i] + FO + FT / 2));
  fr0.forEach((i, k) => { const q = fq(t, i), w = t.w[i] + FO + FT / 2, h = t.h[i] + FO + FT / 2;
    dock.mat(0.7, 0.55, 1, DET.struct);
    for (const sy of [-1, 1]) { const c = P(t, i, 0, sy * h); dock.at(c.x, c.y, c.z, q).box(2 * w + FT, FT, FT, k % 2 ? STEEL : RUST); }
    for (const sx of [-1, 1]) { const c = P(t, i, sx * w, 0); dock.at(c.x, c.y, c.z, q).box(FT, 2 * h + FT, FT, STEEL); }
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const c = corner(i, sx, sy); dockLit.at(c.x, c.y, c.z, q).box(1.2, 1.2, 1.2, [1, 0.8, 0.5, 1]); lamps.push(c); }
    if (k + 1 < fr0.length) { const j = fr0[k + 1];
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) beam(dock, corner(i, sx, sy), corner(j, sx, sy), 2.2, STEEL);
      for (const sx of [-1, 1]) beam(dock, corner(i, sx, -1), corner(j, sx, 1), 1.4, YEL); // braces on the sides
      if (k % 3 === 1) { const a = P(t, i, t.w[i] + FO + FT, 0), b = tenderPos.clone().addScaled(t.bin[i], -150); b.y = a.y; beam(dock, a, b, 4, STEEL); } } }); // cradle arms to the tender
  // the skeleton of a new hull, on the drydock's left: keel, ribs, a few plates
  const ribs = new Geo().mat(0.6, 0.6, 1, DET.struct), welds = [];
  { const i0 = yA[6], i1 = yA[yA.length - 6], off = 26 + FO + FT + 70; let kk = 0;
    for (let i = i0; i <= i1; i += 7, kk++) { const c = P(t, i, -off, -6), L = LEFT(i), U = UP(i); let prev = null;
      for (let s = 0; s <= 12; s++) { const a = Math.PI * s / 12, p = c.clone().addScaled(L, Math.cos(a) * 58).addScaled(U, Math.sin(a) * 46 - 18); if (prev) beam(ribs, prev, p, 2.4, kk % 4 ? STEEL : RUST); prev = p; }
      if (kk % 2 === 0) welds.push(c.clone().addScaled(U, 20 + R() * 20).addScaled(L, (R() - 0.5) * 80)); }
    beam(ribs, P(t, i0, -off, -24), P(t, i1, -off, -24), 6, RUST); }
  items.push({ mesh: gfx.mesh(dock.build()), visible: true, cast: true, tag: 'structures' }, { mesh: gfx.mesh(ribs.build()), visible: true, cast: true, tag: 'structures' }, { mesh: gfx.mesh(dockLit.build()), visible: true, tag: 'structure lights' });
  boxes.push({ c: P(t, mid('yard'), 0, 0), h: [140, 90, 360], q: QY(yawOf(FWD(mid('yard')))) });

  // ---------------------------------------------------------------- the obstacles, drawn on their collision spheres
  const iceMesh = [0, 1, 2].map(s => gfx.mesh(rockGeo({ fam: 'ice', c: [0.6, 0.64, 0.68], craters: 1, fresh: 1.1, rough: 0.45 }, 2, 400 + s * 13, 0.97, 1.0).build()));
  const wreckMesh = [11, 23, 37, 41, 59, 67].map(s => gfx.mesh(buildWreck(s))), obs = [];
  // a tumbling piece of a hull: plating on a unit ball (0.94 to 1 of its collision sphere), some of it still burning
  const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const scrapMesh = [0, 1, 2].map(seed => { const s = icosphere(2), g = new Geo(), ids = []; g.M = [0.75, 0.5, 1, DET.hull];
    for (const vv of s.v) { const d = v3(vv[0], vv[1], vv[2]).normalize(), k = hash(seed * 9.1 + vv[0] * 13 + vv[1] * 7 + vv[2] * 3), rr = 0.94 + 0.06 * k;
      ids.push(g.raw(d.clone().scale(rr), d, k > 0.86 ? [1, 0.42, 0.1, 2.5] : k > 0.5 ? [0.3, 0.29, 0.28, 0] : [0.14, 0.13, 0.13, 0])); }
    for (const [a, b, c] of s.f) g.tri(ids[a], ids[b], ids[c]); return gfx.mesh(g.build()); });
  for (const o of t.obstacles) if (o.type === 'sphere') {
    const ice = o.kind === 'ice', it = { mesh: ice ? iceMesh[o.seed % 3] : scrapMesh[o.seed % 3], prog: ice ? pbrVariant(gfx, 'pbrRockSafe', 'M_ROCK M_STRUCT SAFE_ATTR') : 'pbr', pos: o.p, quat: new Quat().setAxisAngle(0, 1, 0, o.seed % 6), scale: o.r, cast: true, br: 1.04, visible: true, tag: 'obstacles' };
    items.push(it); obs.push({ o, it, axis: new Vec3(Math.sin(o.seed * 1.3), Math.cos(o.seed), 0.4).normalize() });
  }
  const hz = hazards(gfx, t); for (const it of hz.items) { if (it.mesh) it.tag = it.tag || 'obstacles'; } items.push(...hz.items);

  // ---------------------------------------------------------------- the ring: its blocks of ice and rock
  const inBox = p => boxes.some(b => { const d = p.clone().sub(b.c), qi = b.q.clone(); qi.x = -qi.x; qi.y = -qi.y; qi.z = -qi.z; d.applyQuat(qi); return Math.abs(d.x) < b.h[0] && Math.abs(d.y) < b.h[1] && Math.abs(d.z) < b.h[2]; });
  const KIND = [{ fam: 'ice', c: [0.6, 0.62, 0.64], s: 3, st: [1, 0.6, 1.2], fresh: 1.1, rough: 0.45 }, { fam: 'ancient', c: [0.42, 0.38, 0.33], s: 8.7, st: [1, 0.7, 1.1], rough: 0.8 }, { fam: 'frac', c: [0.5, 0.46, 0.4], s: 14.4, st: [1.2, 0.6, 1], fresh: 1.15, rough: 0.8 }];
  const ROCK = pbrVariant(gfx, 'pbrRockSafe', 'M_ROCK M_STRUCT SAFE_ATTR');
  const chunkSets = KIND.map(K => new InstanceSet(gfx, [2, 1, 0].map((d, l) => ({ mesh: gfx.mesh(rockGeo({ fam: K.fam, c: K.c, craters: 2, fresh: K.fresh, rough: K.rough }, d, K.s, 0.7, 1.3, K.st).build(), 3600), px: [60, 10, 0][l] })), 3600, { prog: ROCK }));
  const m = mat4.create(), q = new Quat(), ax = new Vec3(), cnt = [0, 0, 0], SLAB = 28; let tries = 0;
  for (let k = 0; tries < 60000 && cnt[0] + cnt[1] + cnt[2] < 10500; tries++) {
    const i = Math.floor(R() * N), side = R() < 0.5 ? -1 : 1, d = 20 + Math.pow(R(), 1.6) * 1100, big = R() < 0.012, s = big ? 12 + R() * 22 : 0.6 + Math.pow(R(), 4) * 8;
    const B = t.bin[i], hb = Math.hypot(B.x, B.z) || 1, p = t.pos[i].clone(); p.x += B.x / hb * side * (t.w[i] + d) + (R() - 0.5) * 40; p.z += B.z / hb * side * (t.w[i] + d) + (R() - 0.5) * 40;
    const g = (R() + R() + R() - 1.5) / 1.5; p.y = g * (SLAB - Math.min(s, 10));
    if (R() > opAt(p.x, p.z) * 1.15 + 0.05) continue; // the ring's own gaps hold few blocks
    if (big && d < 220) continue;
    if (!clear.sphere(p, s * 1.35, 3) || inBox(p)) continue;
    const v = k++ % 3; if (cnt[v] >= 3600) continue;
    ax.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); q.setAxisAngle(ax.x, ax.y, ax.z, R() * 6.28); mat4.compose(m, p, q, s, s, s);
    const tn = 0.8 + R() * 0.4; chunkSets[v].add(m, p.x, p.y, p.z, s * 1.6, tn, tn, tn, 1); cnt[v]++;
  }
  for (const S of chunkSets) for (const it of S.items) { it.tag = 'ring blocks'; items.push(it); }
  // the ring's sheets of dust: an annulus round the planet, three layers through the slab; holes where the corridor goes through
  const holes = [], H8 = new Float32Array(32);
  { let inS = false, acc = []; for (let i = 0; i <= N; i++) { const p = t.pos[i % N], a = Math.abs(p.y) < SLAB + t.h[i % N] + 6;
      if (a) acc.push(p); if ((!a || i === N) && acc.length) { const lo = acc[0], hi = acc[acc.length - 1], c = acc[Math.floor(acc.length / 2)]; holes.push([c.x, c.z, Math.max(46, lo.dist(hi) * 0.5 + 10)]); acc = []; } inS = a; } }
  holes.slice(0, 8).forEach((h, k) => { H8[k * 4] = h[0]; H8[k * 4 + 1] = h[1]; H8[k * 4 + 2] = h[2]; });
  { const g = new Geo(), SEG = 256, RAD = 24; for (const [lay, y] of [[0, -20], [1, 0], [2, 20]]) { g.mat(lay, 0, 0, 0); const base = g.count;
      for (let r = 0; r <= RAD; r++) for (let s = 0; s <= SEG; s++) { const a = s / SEG * Math.PI * 2, rr = RIN + (ROUT - RIN) * r / RAD; g.raw(v3(PC.x + Math.cos(a) * rr, y, PC.z + Math.sin(a) * rr), v3(0, 1, 0), [1, 1, 1, 0]); }
      for (let r = 0; r < RAD; r++) for (let s = 0; s < SEG; s++) { const a0 = base + r * (SEG + 1) + s; g.quad(a0, a0 + 1, a0 + SEG + 2, a0 + SEG + 1); } }
    items.push({ mesh: gfx.mesh(g.build()), prog: 'v22sheet', blend: 'normal', layer: 1, visible: true, cull: false, ringTex: ringT, uniforms: { uHole: H8, uPlanet: [PC.x, PC.y, PC.z], uRing: [RIN, ROUT, 0, 0] }, tag: 'ring sheets' }); }
  // dust clouds drifting in the slab (the half-resolution haze pass)
  const crng = makeRng(t.def.seed * 41 + 5), clouds = [];
  for (let i = 0; i < N; i += Math.max(1, Math.round(N / 80))) for (const side of [-1, 1]) { if (crng() < 0.25) continue;
    const d = t.w[i] + 120 + crng() * 600, p = t.pointAt(i, side * d, 0); p.y = (crng() - 0.5) * 30; clouds.push({ p, s: 200 + crng() * 300, rot: crng() * 6.283, sd: [crng() * 9, crng() * 9, crng()], w: crng() }); }

  // ---------------------------------------------------------------- the graveyard: burning hulks of the last battle
  const hulks = [], wA = at('wreck');
  for (let k = 0; k < 6; k++) { const i = wA[Math.floor((k + 0.5) / 6 * wA.length)], side = k % 2 ? 1 : -1, s = 50 + R() * 70;
    const p = t.pointAt(i, side * (t.w[i] + s * 1.5 + 30), (R() - 0.3) * 60); if (p.y - s < SLAB + 4) p.y = SLAB + 4 + s;
    items.push({ mesh: wreckMesh[k % wreckMesh.length], prog: 'pbrShip', pos: p, quat: new Quat().setAxisAngle(0.3, 1, 0.2, R() * 6), scale: s, visible: true, br: 1.1, tag: 'hulks' }); hulks.push({ p, s }); }
  for (let k = 0; k < 4; k++) { const a = R() * 6.28, d = 1800 + R() * 1600, s = 80 + R() * 140, p = v3(cx + Math.cos(a) * d, 120 + R() * 400, cz + Math.sin(a) * d);
    items.push({ mesh: wreckMesh[(k + 2) % wreckMesh.length], prog: 'pbrShip', pos: p, quat: new Quat().setAxisAngle(0.3, 1, 0.2, R() * 6), scale: s, visible: true, br: 1.1, tag: 'hulks' }); hulks.push({ p, s }); }

  // ---------------------------------------------------------------- traffic: shuttles between the carrier and the drydock, patrols
  const patrol = gfx.mesh(buildPatrol()), hauler = gfx.mesh(buildHauler()), list = [];
  { const a = carrierPos.clone(), b = tenderPos.clone(); a.y += 180; b.y += 140; const d = b.clone().sub(a);
    for (let j = 0; j < 3; j++) list.push({ mesh: patrol, br: 20, path: (time, p, qq) => { const u = ((time / 34 + j / 3) % 1), back = Math.floor((time / 34 + j / 3) % 2); const f = back ? 1 - u : u;
      p.copy(a).addScaled(d, f); p.y += Math.sin(f * Math.PI) * 120 + j * 25; qq.copy(toward(back ? d.clone().scale(-1) : d)); },
      lights: [{ x: 7.2, y: 0, z: -6, s: 2.5, c: [4, 0.4, 0.3], blink: 1.5, ph: j }, { x: -7.2, y: 0, z: -6, s: 2.5, c: [0.4, 4, 0.6], blink: 1.5, ph: j + 0.3 }] }); }
  list.push({ mesh: hauler, br: 120, path: (time, p, qq) => { const a = time * 0.025; p.set(cx + Math.cos(a) * 2600, 300, cz + Math.sin(a) * 2600); qq.setAxisAngle(0, 1, 0, -a); } });
  list.push({ mesh: hauler, br: 120, path: (time, p, qq) => { const a = -time * 0.02 + 2; p.set(cx + Math.cos(a) * 3100, -260, cz + Math.sin(a) * 3100); qq.setAxisAngle(0, 1, 0, -a + Math.PI); } });
  const mv = movers(list); items.push(...mv.items);
  const carrierLights = []; { const qq = QY(yawOf(FWD(iC))); for (let r = 0; r < 12; r++) for (const s of [-1, 1]) carrierLights.push(new Vec3(s * 157, 18, -660 + r * 90).applyQuat(qq).add(carrierPos)); }

  // ---------------------------------------------------------------- the course kit
  const hex = hexField(gfx, t, () => true, [1, 0.75, 0.35]);
  const gt = gates(gfx, t), pk = pickups(gfx, t), bc = routeGuides(gfx, t, { colL: [1, 0.75, 0.25], colR: [0.3, 0.85, 1] });
  items.push(...hex.items, ...gt.items, ...pk.items, ...bc.items);
  const sk1 = skirmish(v3(cx - 3800, 700, cz + 1600), 900, 9);

  // ---------------------------------------------------------------- the course's parts, named on the first lap
  const notes = [['deck', 'The Anchorage'], ['yard', 'The Drydock'], ['halo', "The Flagship's Halo"], ['dive', 'Through the Ring'], ['under', 'Beneath the Ring'], ['rise', 'Back Through the Ring'], ['wreck', 'The Graveyard'], ['surf', 'Ring Surfing']]
    .map(([tag, text]) => ({ i: at(tag)[0], text }));
  let lastTi = -1; const notice = me => { if (!me || me.wrecked || me.lap > 1) return null; const ti = me.ti, prev = lastTi; lastTi = ti; if (prev < 0 || ti === prev) return null;
    for (const n of notes) if (n.i > prev && n.i <= ti && ti - prev < 40) return { text: n.text, style: '', dur: 1.8 }; return null; };

  const tq = new Quat(), frs = new Frustum(); let fireT = 0, weldT = 0;
  return { items, env, notice, fleet: fleetShips.map(s => s.full), blocks: chunkSets, // blocks: for tests/v22-vashti-audit.mjs
    cull(cam) { frs.set(cam, gfx); for (const S of chunkSets) S.update(frs); },
    hexState: me => { hex.state.ship.copy(me ? me.ship.pos : v3(0, 0, 0)); return hex.state; }, hexHit: (p, time) => hex.hit(p, time),
    update(dt, time, race, fx, cam) {
      gt.update(race, time); pk.update(dt, time, fx); mv.update(dt, time, fx); sk1.update(dt, time, fx, cam); bc.update(fx, cam, race, time); hz.update(dt, time, race, fx, cam);
      for (const sh of fleetShips) sh.update(gfx, cam, time, fx);
      for (const d of obs) d.it.quat.multiply(tq.setAxisAngle(d.axis.x, d.axis.y, d.axis.z, d.o.spin * dt));
      if (cam) { const cp = cam.pos, L = env.sunDir, Rr = 4300 * (gfx.cfg.hazeDist ?? 1), hcap = gfx.cfg.hazeCap ?? 120; let nc = 0;
        for (const c of clouds) { const dx = c.p.x - cp.x, dy = c.p.y - cp.y, dz = c.p.z - cp.z, dd = Math.hypot(dx, dy, dz); if (dd > Rr || dd < c.s * 0.6 || nc >= hcap || !frs.sphere(c.p.x, c.p.y, c.p.z, c.s)) continue;
          const fwd = Math.max(0, (dx * L.x + dy * L.y + dz * L.z) / dd), glow = 0.55 + 1.6 * fwd ** 4, a = 0.1 * Math.min(1, (Rr - dd) / (Rr * 0.28));
          fx.bbHaze.add(c.p.x, c.p.y, c.p.z, c.s, 0.3 * glow + 0.03, 0.24 * glow + 0.05, 0.16 * glow + 0.06, a, c.rot, c.sd[0], c.sd[1], c.sd[2]); nc++; } }
      for (let k = 0; k < carrierLights.length; k++) { if ((Math.floor(time * 2 + k * 0.37) % 4) === 0) continue; const p = carrierLights[k]; fx.bbAdd.add(p.x, p.y, p.z, 7, 3, 2.4, 1.6, 1); }
      for (let k = 0; k < lamps.length; k++) { const p = lamps[k]; if (cam && cam.pos.dist(p) > 900) continue; const on = (Math.floor(time * 1.5 + k * 0.29) % 5) !== 0; if (on) fx.bbAdd.add(p.x, p.y, p.z, 4.5, 2.6, 1.9, 1.2, 0.8); }
      if (cam && (weldT -= dt) < 0) { weldT = 0.05; const w = welds[Math.floor(Math.random() * welds.length)]; if (w && cam.pos.dist(w) < 1200) { fx.bbAdd.add(w.x, w.y, w.z, 6, 3, 3.4, 4, 1);
        for (let k = 0; k < 3; k++) fx.spawn(w.x, w.y, w.z, (Math.random() - 0.5) * 14, (Math.random() - 0.2) * 10, (Math.random() - 0.5) * 14, 1.2, 0.25, 0.1, 3.2, 2.2, 1.2, 1, true, 0.4, 0.05, 9.8); } }
      if (cam && (fireT -= dt) < 0) { fireT = 0.12; for (const h of hulks) if (h.p.dist(cam.pos) < 5000) { const p = h.p.clone().add(v3((Math.random() - 0.5) * h.s, (Math.random() - 0.3) * h.s * 0.5, (Math.random() - 0.5) * h.s));
        fx.spawn(p.x, p.y, p.z, 0, 3, 0, 1.2, h.s * 0.08, h.s * 0.02, 3, 1.3, 0.4, 0.9, true, 0); fx.spawn(p.x, p.y, p.z, 0, 6, 0, 5, h.s * 0.1, h.s * 0.5, 0.08, 0.075, 0.07, 0.45, false, 0.2); } }
    } };
}
