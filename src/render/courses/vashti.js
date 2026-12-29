// GALACTIC RUSH V22 — Halo of Vashti, the new route (src/sim/tracks-v22.js): a figure of eight through the ring of the
// gas giant Vashti. Reworked in V23: the course is a fleet battle.
//   the planet: on the horizon, its equator in the ring plane, half of it in sunlight; the ring: three translucent
//     sheets of ice dust (the ring's own radial profile, grain, light through the thin parts), fading out near the
//     camera where the ring is its particles: some ten thousand blocks of ice and rock in a slab 56 m thick;
//   the fleet (src/render/fleetkit.js: smooth hulls with armour plates, trenches and machinery): the carrier, whose
//     hangar the lap starts in and ends in (the grid in its flight bay, the launch out of its bow under the prow, the
//     way home in through its stern between its engines); the tender in the drydock; the halo-class flagship, whose
//     ring the course flies through between the ring and the hull; more of the fleet at anchor;
//   the enemy: raider cruisers trading fire with the fleet, corvettes beside the battle line, boarding pods clamped
//     to the flagship's ring, and the raider broken in two in the graveyard: the course flies between its halves,
//     past torn decks, fires and its last guns; the battle itself (src/render/courses/vashtibattle.js): bolts, flak,
//     fighters, turbolasers, explosions;
//   the drydock: frames of girders round the corridor every 44 m (its three girders across the corridor are the
//     course's obstacles, drawn by hazards() where they collide), cradle arms to the tender, a new hull's skeleton;
//   the obstacles: blocks of ice and pieces of wreckage drawn exactly on their collision spheres.
// Nothing solid stands in the corridor (tests/v22-vashti-audit.mjs).
import { Vec3, Quat, makeRng, mat4 } from '../../math.js';
import { Geo, QY, DET } from '../geo.js';
import { hexField, gates, pickups, routeGuides, hazards, movers, skirmish, planetItems, ringProfile, v3, fq, P } from './common.js';
import { buildWreck, buildPatrol, buildHauler } from '../props.js';
import { Frustum, InstanceSet } from '../lod.js';
import { rockGeo } from './belt.js';
import { buildCarrier23, buildFlagship23, buildTender23, buildRaider23, fleetShip, CARRIER, FLAGSHIP, RAIDER, obox, taper, turret } from '../fleetkit.js';
import { buildVashtiBattle } from './vashtibattle.js';
import { fighterGeo } from './frontair.js';
import { VASHTI } from '../../sim/tracks-v22.js';
import { FRONT } from '../../sim/front.js';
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
  vec3 alb = mix(vec3(.58, .6, .63), vec3(.88, .9, .93), N2.b)*mix(vec3(1.), prof.rgb*2.2, .3); /* V23: ice, not sand */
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

// a basis turning local x, y, z to the corridor's tangent, up and binormal (or any three unit vectors)
const basisQ = (x, y, z) => new Quat().fromBasis(x, y, z);
// append a built geometry to a Geo, placed (pos, quat, scale)
function append(g, b, pos, quat, sc = 1) { const base = g.count, p = new Vec3(), n = new Vec3();
  for (let k = 0; k < b.pos.length / 3; k++) { p.set(b.pos[k * 3] * sc, b.pos[k * 3 + 1] * sc, b.pos[k * 3 + 2] * sc).applyQuat(quat).add(pos); n.set(b.nor[k * 3], b.nor[k * 3 + 1], b.nor[k * 3 + 2]).applyQuat(quat);
    g.p.push(p.x, p.y, p.z); g.n.push(n.x, n.y, n.z); g.c.push(b.col[k * 4], b.col[k * 4 + 1], b.col[k * 4 + 2], b.col[k * 4 + 3]); g.m.push(b.mat[k * 4], b.mat[k * 4 + 1], b.mat[k * 4 + 2], b.mat[k * 4 + 3]); }
  for (const i of b.idx) g.i.push(base + i); }

export function buildVashti(gfx, t) {
  ensureSheet(gfx);
  const rng = makeRng(t.def.seed * 23 + 11), R = () => rng(), items = [], N = t.N, clear = new Clearance(t);
  const at = tag => t.tags.get(tag) || [], mid = (tag, f = 0.5) => { const a = at(tag); return a[Math.min(a.length - 1, Math.floor(f * a.length))]; };
  const LEFT = i => t.bin[i].clone().scale(-1), UP = i => t.nrm[i], FWD = i => t.tan[i];
  const yawOf = d => Math.atan2(d.x, d.z) * 180 / Math.PI;

  // ---------------------------------------------------------------- the planet and the light (the sun at right angles to the planet: half of it lit)
  const env = { sunDir: v3(0.83, 0.3, 0.55).normalize(), sunCol: [3.5, 3.0, 2.4], fogCol: [0.07, 0.05, 0.035], fog: 0.0003, envInt: 0.9, expo: 1.0, shafts: 0.6, reverb: 'open',
    nebA: [0.45, 0.25, 0.08], nebB: [0.08, 0.2, 0.3], nebC: [1, 0.85, 0.6], base: [0.006, 0.009, 0.013], neb: 0.85, seed: 21.9, sat: 1.08, lift: [0.004, 0.007, 0.011], gain: [1.06, 1.0, 0.92],
    planet: { dir: v3(-0.55, 0.0, 0.83), dist: 17200, r: 9500, type: 1, bands: 16, tilt: 0, bright: 0.9, ringTilt: 0, a: [0.85, 0.6, 0.35], b: [0.55, 0.3, 0.18], c: [0.95, 0.85, 0.7], atmo: [1, 0.75, 0.45], ring: [0.8, 0.78, 0.74], ring2: [0.5, 0.52, 0.55] } };
  const pl = env.planet, PC = pl.dir.clone().normalize().scale(pl.dist), RIN = pl.r * 2.4 * 0.55, ROUT = pl.r * 2.4;
  items.push(...planetItems(gfx, env, 53).filter(it => it.prog !== 'ring'));
  const prof = ringProfile(53, pl.ring, pl.ring2), opAt = (x, z) => { const u = (Math.hypot(x - PC.x, z - PC.z) - RIN) / (ROUT - RIN); if (u <= 0 || u >= 1) return 0; return prof[Math.floor(u * 2047) * 4 + 3] / 255; };
  const ringT = gfx.dataTexture ? gfx.dataTexture(2048, 1, prof) : null;
  let cx = 0, cz = 0; for (const p of t.pos) { cx += p.x; cz += p.z; } cx /= N; cz /= N;

  // ---------------------------------------------------------------- the fleet
  const ships = [], boxes = [], rim = [0.08, 0.06, 0.04], allies = [], foes = [], burning = []; // foes: the turbolasers' targets, far from the course; burning: wrecks and corvettes near it // boxes: what the ring's blocks keep out of (centre, half sizes, rotation)
  const add = (key, build, pos, quat, opt, half) => { const sh = fleetShip(gfx, key, build, { pos, quat }, { rim, tag: 'fleet', ...opt }); items.push(...sh.items); ships.push(sh); if (half) boxes.push({ c: pos, h: half.map(v => v * (opt.scale || 1)), q: quat }); return sh; };
  // the carrier: its hangar's axis on the course's centre line through the bay (the stern opening CARRIER_STERN m before the start line)
  const P0 = t.pos[0], F0 = FWD(0), carrierQ = QY(yawOf(F0)), carrierPos = P0.clone().addScaled(F0, VASHTI.BAY - CARRIER.Z1).addScaled(UP(0), -CARRIER.HY);
  const carrier = add('carrier23', buildCarrier23, carrierPos, carrierQ, { len: 960, px: [320, 560], cast: true }, [215, 130, 480]); allies.push({ pos: carrierPos, len: 960 });
  // the tender in the drydock, on its right
  const yA = at('yard'), iT = yA[Math.floor(yA.length * 0.55)], tenderPos = t.pos[iT].clone().addScaled(t.bin[iT], 26 + 36 + 214); tenderPos.y += 19;
  add('tender23', buildTender23, tenderPos, QY(yawOf(FWD(iT))), { len: 780, px: [200, 380] }, [200, 70, 400]);
  // the flagship: the course runs along its belly between its hull and its halo ring, 190 m from its axis at 225 degrees
  const hA = at('halo'), iH = hA[95], RC = 134.35, RMID = (FLAGSHIP.ZR0 + FLAGSHIP.ZR1) / 2, flagQ = QY(yawOf(FWD(iH)));
  const flagPos = t.pos[iH].clone().addScaled(FWD(iH), -RMID).addScaled(LEFT(iH), RC).addScaled(UP(iH), RC);
  add('flag23', buildFlagship23, flagPos, flagQ, { len: 1500, px: [260, 480] }, [300, 300, 770]); allies.push({ pos: flagPos, len: 1500 });
  // more of the fleet at anchor, far out: a second carrier, frigates (the flagship's class at 0.45), the enemy's raiders
  for (const [key, build, x, y, z, yaw, sc, len] of [['carrier23', buildCarrier23, cx + 3900, 520, cz - 2400, 70, 1, 960], ['flag23', buildFlagship23, cx - 2600, 640, cz - 3300, 130, 0.45, 680], ['flag23', buildFlagship23, cx + 1500, 900, cz + 3800, -40, 0.45, 680]]) {
    const pos = v3(x, y, z); add(key, build, pos, QY(yaw), { len, scale: sc, px: [200, 380] }); allies.push({ pos, len: len }); }
  for (const [x, y, z, yaw, sc] of [[cx - 4300, 900, cz + 900, 60, 1.15], [cx - 3500, 420, cz + 2900, 95, 0.95], [cx - 5200, 1500, cz - 500, 30, 1.3], [cx + 900, 1700, cz + 5200, 200, 1]]) {
    const pos = v3(x, y, z), quat = QY(yaw); add('raider23', l => buildRaider23(l), pos, quat, { len: RAIDER.len, scale: sc, px: [200, 380], hot: true });
    foes.push({ pos, len: RAIDER.len * sc, quat, burn: [v3(-40, 60, -100), v3(50, 30, 150)] }); }

  // ---------------------------------------------------------------- the carrier's hangar: the containment fields at its openings, fighters parked on its deck
  { const fld = new Geo(); fld.mat(0, 0.3, 1, 0); for (const z of [CARRIER.Z0 + 0.5, CARRIER.Z1 - 0.5]) fld.at(0, CARRIER.HY, z).box(2 * CARRIER.HW, 2 * CARRIER.HH, 0.05, [1, 1, 1, 1]);
    items.push({ mesh: gfx.mesh(fld.build()), prog: 'unlit', blend: 'add', intensity: 1, color: [0.12, 0.3, 0.6, 1], opacity: 0.35, pos: carrierPos, quat: carrierQ, scale: 1, visible: true, layer: 3, tag: 'fields' }); }
  { const g = new Geo(), fb = fighterGeo(false), fy = CARRIER.HY - CARRIER.HH + 1.3; // 7 m under the corridor's floor
    for (let z = CARRIER.Z0 + 60; z < CARRIER.Z1 - 60; z += 26) for (const x of [-38, -22, 22, 38]) { if ((z + x * 3) % 7 === 0) continue; append(g, fb, v3(x, fy, z), QY(x < 0 ? 90 : -90).multiply(QY((z % 3) * 4))); }
    items.push({ mesh: gfx.mesh(g.build()), pos: carrierPos, quat: carrierQ, scale: 1, visible: true, tag: 'fleet' }); }

  // ---------------------------------------------------------------- the drydock
  const dock = new Geo(), dockLit = new Geo().mat(0, 0.4, 5, 0), STEEL = [0.3, 0.3, 0.32, 0], RUST = [0.42, 0.25, 0.14, 0], YEL = [0.85, 0.62, 0.1, 0], lamps = [];
  const obsIdx = t.obstacles.filter(o => o.type !== 'sphere').map(o => o.i);
  const frames = []; { const a = yA[0] + 4, b = yA[yA.length - 1] - 2; for (let i = a; i <= b; i += 11) frames.push(i); for (const i of obsIdx) if (!frames.some(f => Math.abs(f - i) < 4)) frames.push(i); frames.sort((x, y) => x - y);
    for (let k = 0; k < frames.length; k++) { const i = frames[k]; if (obsIdx.includes(i)) continue; const near = obsIdx.find(o => Math.abs(o - i) < 6); if (near !== undefined) frames[k] = near; } }
  const fr0 = [...new Set(frames)].sort((x, y) => x - y), FO = 6, FT = 3;
  const corner = (i, sx, sy) => P(t, i, sx * (t.w[i] + FO + FT / 2), sy * (t.h[i] + FO + FT / 2));
  fr0.forEach((i, k) => { const q = fq(t, i), w = t.w[i] + FO + FT / 2, h = t.h[i] + FO + FT / 2;
    dock.mat(0.7, 0.55, 1, DET.struct);
    for (const sy of [-1, 1]) { const c = P(t, i, 0, sy * h); dock.at(c.x, c.y, c.z, q).box(2 * w + FT, FT, FT, k % 2 ? STEEL : RUST); }
    for (const sx of [-1, 1]) { const c = P(t, i, sx * w, 0); dock.at(c.x, c.y, c.z, q).box(FT, 2 * h + FT, FT, STEEL); }
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const c = corner(i, sx, sy); dockLit.at(c.x, c.y, c.z, q).box(1.2, 1.2, 1.2, [1, 0.8, 0.5, 1]); lamps.push(c); }
    if (k + 1 < fr0.length) { const j = fr0[k + 1];
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) beam(dock, corner(i, sx, sy), corner(j, sx, sy), 2.2, STEEL);
      for (const sx of [-1, 1]) beam(dock, corner(i, sx, -1), corner(j, sx, 1), 1.4, YEL);
      if (k % 3 === 1) { const a = P(t, i, t.w[i] + FO + FT, 0), b = tenderPos.clone().addScaled(t.bin[i], -120); b.y = a.y; beam(dock, a, b, 4, STEEL); } } });
  const ribs = new Geo().mat(0.6, 0.6, 1, DET.struct), welds = [];
  { const i0 = yA[6], i1 = yA[yA.length - 6], off = 26 + FO + FT + 70; let kk = 0;
    for (let i = i0; i <= i1; i += 7, kk++) { const c = P(t, i, -off, -6), L = LEFT(i), U = UP(i); let prev = null;
      for (let s = 0; s <= 12; s++) { const a = Math.PI * s / 12, p = c.clone().addScaled(L, Math.cos(a) * 58).addScaled(U, Math.sin(a) * 46 - 18); if (prev) beam(ribs, prev, p, 2.4, kk % 4 ? STEEL : RUST); prev = p; }
      if (kk % 2 === 0) welds.push(c.clone().addScaled(U, 20 + R() * 20).addScaled(L, (R() - 0.5) * 80)); }
    beam(ribs, P(t, i0, -off, -24), P(t, i1, -off, -24), 6, RUST); }
  items.push({ mesh: gfx.mesh(dock.build()), visible: true, cast: true, tag: 'structures' }, { mesh: gfx.mesh(ribs.build()), visible: true, cast: true, tag: 'structures' }, { mesh: gfx.mesh(dockLit.build()), visible: true, tag: 'structure lights' });
  boxes.push({ c: P(t, mid('yard'), 0, 0), h: [140, 90, 360], q: QY(yawOf(FWD(mid('yard')))) });

  // ---------------------------------------------------------------- the battle line: two enemy corvettes beside the course, their guns
  const guns = new Geo(), gunLit = new Geo().mat(0, 0.4, 5, 0), DARK = [0.16, 0.15, 0.15, 0], GUNM = [0.24, 0.22, 0.21, 0];
  const muzzle = o => P(t, o.i, o.side * (t.w[o.i] + (o.out ?? FRONT.boltOut)), o.y);
  // a gun: its housing just beyond the muzzle (its inner face 1.1 m beyond it), twin barrels toward the corridor; reach: how far its mount runs on outward
  const gun = (o, reach) => { const i = o.i, s = o.side, w = t.w[i], X = w + o.out, q = fq(t, i), bq = q.clone().multiply(new Quat().setAxisAngle(0, 1, 0, -s * Math.PI / 2));
    guns.mat(0.7, 0.45, 1, DET.struct); const hb = P(t, i, s * (X + 1.1 + 2.3), o.y); guns.at(hb.x, hb.y, hb.z, q).box(4.6, 3.6, 5.2, GUNM);
    for (const dz of [-0.9, 0.9]) { const b = P(t, i, s * (X + 1.1 + 0.05), o.y + 0.3); b.addScaled(FWD(i), dz); guns.at(b.x, b.y, b.z, bq).cyl(0.42, 0.36, 2.2, 10, [0.1, 0.1, 0.1, 0]); }
    if (reach > 0) { const m = P(t, i, s * (X + 3.4 + reach / 2), o.y - 0.6); guns.at(m.x, m.y, m.z, q).box(reach, 2.2, 3, DARK); }
    const l = P(t, i, s * (X + 3.4), o.y + 2.1); gunLit.at(l.x, l.y, l.z, q).box(0.6, 0.4, 0.6, [1, 0.2, 0.08, 1]); };
  const cBolts = t.front.bolts.filter(o => o.gun === 'corvette'), CORV = 0.16;
  for (let k = 0; k < cBolts.length; k += 2) { const a = cBolts[k], b = cBolts[k + 1], i = Math.round((a.i + b.i) / 2), s = a.side, X = t.w[i] + a.out, half = 140 * CORV;
    const fwd = FWD(a.i).clone().add(FWD(b.i)).normalize(), pos = P(t, i, s * (X + 3.4 + 6 + half), 0); pos.addScaled(UP(i), -4);
    const q = basisQ(t.bin[i].clone().scale(-1), UP(i), fwd); const sh = add('raider23', l => buildRaider23(l), pos, QY(yawOf(fwd)), { len: RAIDER.len * CORV, scale: CORV, px: [150, 300], hot: true }); void q; void sh;
    for (const o of [a, b]) gun(o, 6 + half * 0.5); burning.push({ pos, len: RAIDER.len * CORV, quat: QY(yawOf(fwd)), burn: [v3(10, 12, -30)] }); }

  // ---------------------------------------------------------------- boarding pods clamped to the inside of the flagship's ring, firing at its hull
  { const pq = new Quat(flagQ.x, flagQ.y, flagQ.z, flagQ.w), pqi = new Quat(-flagQ.x, -flagQ.y, -flagQ.z, flagQ.w), loc = new Vec3();
    for (const o of t.front.bolts.filter(b => b.gun === 'pod')) { const i = o.i, s = o.side, X = t.w[i] + o.out, q = fq(t, i);
      // how far out from the muzzle the ring's inner face is (its ribs 2.2 m proud of it), along the corridor's binormal
      let d = 1.1; for (; d < 80; d += 0.25) { loc.copy(P(t, i, s * (X + d), o.y)).sub(flagPos).applyQuat(pqi); if (Math.hypot(loc.x, loc.y) > FLAGSHIP.RI - 2.4) break; }
      const len = d - 1.1, c = P(t, i, s * (X + 1.1 + len / 2), o.y), bq = q.clone().multiply(new Quat().setAxisAngle(0, 1, 0, -s * Math.PI / 2));
      guns.mat(0.6, 0.5, 1, DET.struct); guns.at(c.x, c.y, c.z, bq).cyl(3.2, 2.4, len, 16, [0.2, 0.08, 0.07, 0]);
      for (const dz of [-0.9, 0.9]) { const b = P(t, i, s * (X + 1.1 + 0.05), o.y + 0.3); b.addScaled(FWD(i), dz); guns.at(b.x, b.y, b.z, bq).cyl(0.42, 0.36, 2.2, 10, [0.1, 0.1, 0.1, 0]); }
      for (const [dy, dz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { const f = P(t, i, s * (X + d - 2.5), o.y + dy * 3.6); f.addScaled(FWD(i), dz * 3.6); guns.at(f.x, f.y, f.z, q).box(5, 1.2, 1.2, DARK); } // clamp legs on the ring
      for (const dz of [-1.6, 1.6]) { const l = P(t, i, s * (X + 1.1 + len * 0.55), o.y + 3.25); l.addScaled(FWD(i), dz); gunLit.at(l.x, l.y, l.z, q).box(0.6, 0.4, 0.6, [1, 0.15, 0.05, 1]); } } void pq; }

  // ---------------------------------------------------------------- the graveyard: the enemy cruiser broken in two, the course between its halves
  const wA = at('wreck'), iW = wA[Math.floor(wA.length * 0.75)], GAP = 74, wrecks = []; // the middle of the graveyard's straight
  { const B = t.bin[iW], U = UP(iW), T = FWD(iW), base = basisQ(T, U, B);
    for (const [part, s, tilt, roll] of [['back', -1, 5, 0], ['front', 1, -4, 7]]) { const tq = base.clone().multiply(new Quat().setAxisAngle(1, 0, 0, tilt * Math.PI / 180)).multiply(new Quat().setAxisAngle(0, 0, 1, roll * Math.PI / 180));
      const pos = t.pos[iW].clone().addScaled(B, s * GAP).addScaled(U, -8); // its torn face GAP m beside the corridor's centre line
      const sh = add('raider23' + part, l => buildRaider23(l, part, 0), pos, tq, { len: RAIDER.len * 0.55, px: [200, 380], hot: true }, null);
      boxes.push({ c: pos.clone().addScaled(B, s * 210), h: [160, 140, 230], q: QY(yawOf(B)) }); wrecks.push({ pos, quat: tq, s });
      burning.push({ pos, len: 420, quat: tq, burn: [v3(-60, 70, s * -60), v3(40, -10, s * -120), v3(0, 40, s * -20)] }); void sh; }
    for (const o of t.front.bolts.filter(b => b.gun === 'wreck')) gun(o, 10); }
  items.push({ mesh: gfx.mesh(guns.build()), visible: true, cast: true, tag: 'structures' }, { mesh: gfx.mesh(gunLit.build()), visible: true, tag: 'structure lights' });

  // ---------------------------------------------------------------- the obstacles, drawn on their collision spheres
  const iceMesh = [0, 1, 2].map(s => gfx.mesh(rockGeo({ fam: 'ice', c: [0.6, 0.64, 0.68], craters: 1, fresh: 1.1, rough: 0.45 }, 2, 400 + s * 13, 0.97, 1.0).build()));
  const wreckMesh = [11, 23, 37, 41, 59, 67].map(s => gfx.mesh(buildWreck(s))), obs = [];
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
    if (R() > opAt(p.x, p.z) * 1.15 + 0.05) continue;
    if (big && d < 220) continue;
    if (!clear.sphere(p, s * 1.35, 3) || inBox(p)) continue;
    const v = k++ % 3; if (cnt[v] >= 3600) continue;
    ax.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); q.setAxisAngle(ax.x, ax.y, ax.z, R() * 6.28); mat4.compose(m, p, q, s, s, s);
    const tn = 0.8 + R() * 0.4; chunkSets[v].add(m, p.x, p.y, p.z, s * 1.6, tn, tn, tn, 1); cnt[v]++;
  }
  for (const S of chunkSets) for (const it of S.items) { it.tag = 'ring blocks'; items.push(it); }
  const holes = [], H8 = new Float32Array(32);
  { let acc = []; for (let i = 0; i <= N; i++) { const p = t.pos[i % N], a = Math.abs(p.y) < SLAB + t.h[i % N] + 6;
      if (a) acc.push(p); if ((!a || i === N) && acc.length) { const lo = acc[0], hi = acc[acc.length - 1], c = acc[Math.floor(acc.length / 2)]; holes.push([c.x, c.z, Math.max(46, lo.dist(hi) * 0.5 + 10)]); acc = []; } } }
  holes.slice(0, 8).forEach((h, k) => { H8[k * 4] = h[0]; H8[k * 4 + 1] = h[1]; H8[k * 4 + 2] = h[2]; });
  { const g = new Geo(), SEG = 256, RAD = 24; for (const [lay, y] of [[0, -20], [1, 0], [2, 20]]) { g.mat(lay, 0, 0, 0); const base = g.count;
      for (let r = 0; r <= RAD; r++) for (let s = 0; s <= SEG; s++) { const a = s / SEG * Math.PI * 2, rr = RIN + (ROUT - RIN) * r / RAD; g.raw(v3(PC.x + Math.cos(a) * rr, y, PC.z + Math.sin(a) * rr), v3(0, 1, 0), [1, 1, 1, 0]); }
      for (let r = 0; r < RAD; r++) for (let s = 0; s < SEG; s++) { const a0 = base + r * (SEG + 1) + s; g.quad(a0, a0 + 1, a0 + SEG + 2, a0 + SEG + 1); } }
    items.push({ mesh: gfx.mesh(g.build()), prog: 'v22sheet', blend: 'normal', layer: 1, visible: true, cull: false, ringTex: ringT, uniforms: { uHole: H8, uPlanet: [PC.x, PC.y, PC.z], uRing: [RIN, ROUT, 0, 0] }, tag: 'ring sheets' }); }
  const crng = makeRng(t.def.seed * 41 + 5), clouds = [];
  for (let i = 0; i < N; i += Math.max(1, Math.round(N / 80))) for (const side of [-1, 1]) { if (crng() < 0.25) continue;
    const d = t.w[i] + 120 + crng() * 600, p = t.pointAt(i, side * d, 0); p.y = (crng() - 0.5) * 30; clouds.push({ p, s: 200 + crng() * 300, rot: crng() * 6.283, sd: [crng() * 9, crng() * 9, crng()], w: crng() }); }

  // ---------------------------------------------------------------- more wreckage of the battle, far from the course, burning
  const hulks = [];
  for (let k = 0; k < 5; k++) { const a = R() * 6.28, d = 1500 + R() * 1800, s = 60 + R() * 120, p = v3(cx + Math.cos(a) * d, 100 + R() * 500, cz + Math.sin(a) * d);
    if (clear.sphere(p, s * 1.6, 60) && !inBox(p)) { items.push({ mesh: wreckMesh[k % wreckMesh.length], prog: 'pbrShip', pos: p, quat: new Quat().setAxisAngle(0.3, 1, 0.2, R() * 6), scale: s, visible: true, br: 1.1, tag: 'hulks' }); hulks.push({ p, s }); } }

  // ---------------------------------------------------------------- traffic: shuttles between the carrier and the drydock, haulers far out
  const patrol = gfx.mesh(buildPatrol()), hauler = gfx.mesh(buildHauler()), list = [];
  { const a = carrierPos.clone(), b = tenderPos.clone(); a.y += 200; b.y += 150; const d = b.clone().sub(a);
    for (let j = 0; j < 3; j++) list.push({ mesh: patrol, br: 20, path: (time, p, qq) => { const u = ((time / 34 + j / 3) % 1), back = Math.floor((time / 34 + j / 3) % 2); const f = back ? 1 - u : u;
      p.copy(a).addScaled(d, f); p.y += Math.sin(f * Math.PI) * 120 + j * 25; qq.copy(toward(back ? d.clone().scale(-1) : d)); },
      lights: [{ x: 7.2, y: 0, z: -6, s: 2.5, c: [4, 0.4, 0.3], blink: 1.5, ph: j }, { x: -7.2, y: 0, z: -6, s: 2.5, c: [0.4, 4, 0.6], blink: 1.5, ph: j + 0.3 }] }); }
  list.push({ mesh: hauler, br: 120, path: (time, p, qq) => { const a = time * 0.025; p.set(cx + Math.cos(a) * 2600, 300, cz + Math.sin(a) * 2600); qq.setAxisAngle(0, 1, 0, -a); } });
  list.push({ mesh: hauler, br: 120, path: (time, p, qq) => { const a = -time * 0.02 + 2; p.set(cx + Math.cos(a) * 3100, -260, cz + Math.sin(a) * 3100); qq.setAxisAngle(0, 1, 0, -a + Math.PI); } });
  const mv = movers(list); items.push(...mv.items);

  // ---------------------------------------------------------------- the battle
  const battle = buildVashtiBattle(gfx, t, items, { R, allies, foes, burning });

  // ---------------------------------------------------------------- the course kit
  const hex = hexField(gfx, t, () => true, [1, 0.75, 0.35]);
  const gt = gates(gfx, t), pk = pickups(gfx, t), bc = routeGuides(gfx, t, { colL: [1, 0.75, 0.25], colR: [0.3, 0.85, 1] });
  items.push(...hex.items, ...gt.items, ...pk.items, ...bc.items);

  // ---------------------------------------------------------------- the course's parts, named on the first lap
  const notes = [['launch', 'Launch'], ['line', 'The Battle Line'], ['yard', 'The Drydock'], ['halo', "The Flagship's Halo"], ['dive', 'Through the Ring'], ['under', 'Beneath the Ring'], ['rise', 'Back Through the Ring'], ['wreck', 'The Broken Cruiser'], ['surf', 'Ring Surfing'], ['stern', 'Home to the Carrier']]
    .map(([tag, text]) => ({ i: at(tag)[0], text }));
  let lastTi = -1; const notice = me => { if (!me || me.wrecked || me.lap > 1) return null; const ti = me.ti, prev = lastTi; lastTi = ti; if (prev < 0 || ti === prev) return null;
    for (const n of notes) if (n.i > prev && n.i <= ti && ti - prev < 40) return { text: n.text, style: '', dur: 1.8 }; return null; };

  const tq = new Quat(), frs = new Frustum(), sfx = []; let fireT = 0, weldT = 0;
  const hangarLights = []; for (let z = CARRIER.Z0 + 24; z < CARRIER.Z1; z += 24) for (const sx of [-1, 1]) hangarLights.push(v3(sx * (CARRIER.HW - 2), CARRIER.HY + CARRIER.HH - 4, z).applyQuat(carrierQ).add(carrierPos));
  return { items, env, notice, sfx, fleet: ships.map(s => s.full), blocks: chunkSets, // blocks: for tests/v22-vashti-audit.mjs
    cull(cam) { frs.set(cam, gfx); for (const S of chunkSets) S.update(frs); },
    hexState: me => { hex.state.ship.copy(me ? me.ship.pos : v3(0, 0, 0)); return hex.state; }, hexHit: (p, time) => hex.hit(p, time),
    update(dt, time, race, fx, cam) {
      gt.update(race, time); pk.update(dt, time, fx); mv.update(dt, time, fx); bc.update(fx, cam, race, time); hz.update(dt, time, race, fx, cam);
      for (const sh of ships) sh.update(gfx, cam, time, fx);
      battle.update(dt, time, fx, cam, race, sfx);
      for (const d of obs) d.it.quat.multiply(tq.setAxisAngle(d.axis.x, d.axis.y, d.axis.z, d.o.spin * dt));
      if (cam) { const cp = cam.pos, L = env.sunDir, Rr = 4300 * (gfx.cfg.hazeDist ?? 1), hcap = gfx.cfg.hazeCap ?? 120; let nc = 0;
        for (const c of clouds) { const dx = c.p.x - cp.x, dy = c.p.y - cp.y, dz = c.p.z - cp.z, dd = Math.hypot(dx, dy, dz); if (dd > Rr || dd < c.s * 0.6 || nc >= hcap || !frs.sphere(c.p.x, c.p.y, c.p.z, c.s)) continue;
          const fwd = Math.max(0, (dx * L.x + dy * L.y + dz * L.z) / dd), glow = 0.5 + 0.9 * fwd ** 4, a = 0.065 * Math.min(1, (Rr - dd) / (Rr * 0.28));
          fx.bbHaze.add(c.p.x, c.p.y, c.p.z, c.s, 0.26 * glow + 0.03, 0.25 * glow + 0.04, 0.24 * glow + 0.06, a, c.rot, c.sd[0], c.sd[1], c.sd[2]); nc++; } }
      if (cam && cam.pos.dist(carrierPos) < 1400) for (let k = 0; k < hangarLights.length; k++) { const p = hangarLights[k]; fx.bbAdd.add(p.x, p.y, p.z, 5, 2.4, 2.1, 1.6, 0.7); }
      for (let k = 0; k < lamps.length; k++) { const p = lamps[k]; if (cam && cam.pos.dist(p) > 900) continue; fx.bbAdd.add(p.x, p.y, p.z, 4.5, 2.6, 1.9, 1.2, 0.8); } // V31: steady (one in five went dark in turn)
      // V31: the welding torches glow steadily, softly swelling and fading (each flashed for a single frame at random, a flicker)
      if (cam) for (let k = 0; k < welds.length; k++) { const w = welds[k]; if (cam.pos.dist(w) > 1200) continue; const s = 0.6 + 0.4 * Math.sin(time * 0.9 + k * 2.4); fx.bbAdd.add(w.x, w.y, w.z, 4.5, 3, 3.4, 4, 0.55 * s); }
      if (cam && (weldT -= dt) < 0) { weldT = 0.05; const w = welds[Math.floor(Math.random() * welds.length)]; if (w && cam.pos.dist(w) < 1200) {
        for (let k = 0; k < 3; k++) fx.spawn(w.x, w.y, w.z, (Math.random() - 0.5) * 14, (Math.random() - 0.2) * 10, (Math.random() - 0.5) * 14, 1.2, 0.25, 0.1, 3.2, 2.2, 1.2, 1, true, 0.4, 0.05, 9.8); } }
      if (cam && (fireT -= dt) < 0) { fireT = 0.12; for (const h of hulks) if (h.p.dist(cam.pos) < 5000) { const p = h.p.clone().add(v3((Math.random() - 0.5) * h.s, (Math.random() - 0.3) * h.s * 0.5, (Math.random() - 0.5) * h.s));
        fx.spawn(p.x, p.y, p.z, 0, 3, 0, 1.2, h.s * 0.08, h.s * 0.02, 3, 1.3, 0.4, 0.9, true, 0); fx.spawn(p.x, p.y, p.z, 0, 6, 0, 5, h.s * 0.1, h.s * 0.5, 0.08, 0.075, 0.07, 0.45, false, 0.2); } }
    } };
}
