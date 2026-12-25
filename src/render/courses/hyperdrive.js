// GALACTICUS V28 — Hyperdrive (src/sim/tracks-v28.js): a race straight ahead through an artificial hyperspace tunnel.
//   the origin: a launch rail in open space beside the gate station (a hub with its ring and docking arms, ships at
//     its piers), a blue world and a blue-white sun; gantries over the rail, chevrons running ahead along it;
//   the gate ring: a ring 240 m across with two counter-rotating rings inside it, emitters round it, a membrane of
//     light across it; through it the field is catapulted into hyperspace (the hyper field: src/sim/special.js);
//   hyperspace: a tunnel of streaming light (v28tunnel), rings of light every 250 m flashing past, sparks streaking by;
//     its colour turns from blue to gold toward its end;
//   the exit ring and the destination: another system (an amber gas giant with its rings, a red-gold nebula, an
//     orange sun; specialkit.js worlds: the change happens inside the tunnel), the arrival rail, the finish gantry and
//     the receiving dock beyond the run-out.
// Everything solid stands outside the corridor (the tunnel's wall is its sides) except the pylons, which collide.
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo, QX, QY, QZ, DET } from '../geo.js';
import { Chunks, fq, P, gates, pickups, hazards, routeGuides, planetItems, v3 } from './common.js';
import { Frustum } from '../lod.js';
import { ensureCruiserPrograms } from './cruiserkit.js';
import { ensureSpecialPrograms, worlds, locateCam } from './specialkit.js';
import { fleetShip, buildRaider23, buildTender23, engine, turret } from '../fleetkit.js';
import { sprintVisible } from '../../sim/special.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const STEEL = [0.32, 0.33, 0.36, 0], DARK = [0.12, 0.125, 0.135, 0], LIT = [1, 0.86, 0.62, 1], CYAN = [0.4, 0.85, 1.6, 1], GOLD = [1.6, 1.0, 0.35, 1];

export function buildHyperdrive(gfx, t) {
  ensureCruiserPrograms(gfx); ensureSpecialPrograms(gfx);
  const rng = makeRng(t.def.seed * 41 + 3), R = () => rng(), items = [], N = t.N, S = t.sprint, vis = i => sprintVisible(t, i);
  const at = tag => t.tags.get(tag) || [], first = tag => at(tag)[0], last = tag => at(tag)[at(tag).length - 1];
  const iIn = first('ringIn'), h0 = first('hyper'), h1 = last('hyper'), iOut = first('ringOut'), F = S.F;
  const z = i => t.pos[t.wrapIdx(i)].z;

  // ---------------------------------------------------------------- the two star systems
  const ORIGIN = { sunDir: v3(0.45, 0.32, 0.83).normalize(), sunCol: [3.3, 3.2, 3.15], fogCol: [0.006, 0.009, 0.02], fog: 0.00003, nebA: [0.1, 0.26, 0.5], nebB: [0.05, 0.12, 0.34], nebC: [0.55, 0.8, 1.0], base: [0.003, 0.005, 0.012], neb: 0.75, seed: 28.3, expo: 1.0, sat: 1.06, lift: [0.002, 0.004, 0.01], gain: [0.98, 1.0, 1.04] };
  const DEST = { sunDir: v3(-0.35, 0.22, 0.91).normalize(), sunCol: [3.4, 2.6, 1.8], fogCol: [0.02, 0.01, 0.006], fog: 0.00003, nebA: [0.55, 0.2, 0.08], nebB: [0.3, 0.06, 0.12], nebC: [1.0, 0.78, 0.5], base: [0.012, 0.005, 0.004], neb: 0.85, seed: 41.7, expo: 1.02, sat: 1.08, lift: [0.01, 0.004, 0.002], gain: [1.04, 1.0, 0.95] };
  const env = { ...ORIGIN, sunDir: ORIGIN.sunDir.clone(), envInt: 0.6, shafts: 0.25, flare: 0.9, reverb: 'hall', dirt: 0.15, streak: 0.5,
    planet: { dir: v3(-0.62, -0.18, 0.76).normalize(), dist: 30000, r: 9000, type: 2, tilt: 20, bright: 0.9, a: [0.22, 0.42, 0.74], b: [0.12, 0.24, 0.5], c: [0.85, 0.92, 1.0], atmo: [0.45, 0.7, 1.0] } };
  const W = worlds(env, { origin: ORIGIN, dest: DEST });
  W.add('origin', ...planetItems(gfx, env, t.def.seed));
  { const zc = z(F) + 52000, pc = v3(-21000, 6000, zc), destEnv = { sky: env.sky, planet: { dir: pc.clone().normalize(), dist: pc.len(), r: 16000, type: 1, bands: 14, tilt: -12, ringTilt: 14, bright: 1.0, a: [0.86, 0.56, 0.3], b: [0.62, 0.34, 0.18], c: [0.98, 0.86, 0.7], atmo: [1.0, 0.7, 0.45], ring: [0.82, 0.72, 0.6], ring2: [0.5, 0.42, 0.35] } };
    W.add('dest', ...planetItems(gfx, destEnv, t.def.seed + 7)); }

  // ---------------------------------------------------------------- the launch rail and the arrival rail
  // a deck under the corridor: plating, edge lights, lane lines and chevrons; gantries over it every 250 m
  const ch = new Chunks(t, 64), deckY = i => -t.h[i] - 5;
  const rails = [[t.wrapIdx(S.approach0), N + iIn + 4, 'origin', CYAN], [iOut + 30, S.end, 'dest', GOLD]];
  for (const [a, b, world, col] of rails) {
    for (let k = a; k < b; k += 2) { const i = t.wrapIdx(k), j = t.wrapIdx(k + 2), wd = t.w[i] + 34, q = fq(t, i);
      const g = ch.get(i, 'deck' + world), y = deckY(i), p = P(t, i, 0, y);
      g.mat(0.7, 0.5, 1, DET.capital); // the deck's plates (big panels, seams), a raised kerb on each side
      g.at(p.x, p.y - 1.5, p.z, q).box(2 * wd, 3, 2 * t.D + 0.05, [0.24, 0.245, 0.26, 0]);
      for (const sx of [-1, 1]) { const pk = P(t, i, sx * (wd - 3), y + 1.2); g.at(pk.x, pk.y, pk.z, q).box(6, 2.4, 2 * t.D + 0.05, [0.17, 0.175, 0.19, 0]); }
      const L = ch.get(i, 'lit' + world); L.mat(0, 0.4, 3.2, 0);
      for (const sx of [-1, 1]) { const pl = P(t, i, sx * (t.w[i] + 1.5), y + 0.06); L.at(pl.x, pl.y, pl.z, q).box(0.5, 0.12, 2 * t.D + 0.05, col); }
      if (k % 10 === 0) for (const sx of [-1, 1]) { const pe = P(t, i, sx * (wd - 0.2), y + 2.5); L.at(pe.x, pe.y, pe.z, q).box(0.3, 0.6, 4, LIT); }
      if (k % 10 === 0) for (const sx of [-1, 1]) { const pc = P(t, i, sx * 0.92, y + 0.06); L.at(pc.x, pc.y, pc.z, q.clone().multiply(QY(sx * 45))).box(2.6, 0.1, 0.5, col); } // chevrons pointing ahead
      // under the deck: its structure, trusses and tanks
      if (k % 12 === 0) { const pu = P(t, i, 0, y - 14); g.mat(0.6, 0.6, 1, DET.struct).at(pu.x, pu.y, pu.z, q).bbox(2 * wd - 20, 22, 6, 2, DARK); }
      // gantries over the rail
      if (k % 62 === 0 && (k - a) > 30) { const Wg = t.w[i] + 6, Hg = t.h[i] + 7, gg = ch.get(i, 'deck' + world), lit = ch.get(i, 'lit' + world);
        gg.mat(0.7, 0.45, 1, DET.struct);
        for (const sx of [-1, 1]) { const pp = P(t, i, sx * Wg, (Hg + y) / 2); gg.at(pp.x, pp.y, pp.z, q).bbox(3.2, Hg - y, 3.2, 0.6, STEEL); }
        { const pt = P(t, i, 0, Hg); gg.at(pt.x, pt.y, pt.z, q).bbox(2 * Wg + 3.2, 3.2, 3.2, 0.6, STEEL); const pl = P(t, i, 0, Hg - 1.7); lit.mat(0, 0.4, 4, 0).at(pl.x, pl.y, pl.z, q).box(2 * Wg - 4, 0.3, 0.6, col); } } }
    items.push(...ch.items(gfx, 'deck' + world, { prog: 'pbr', cast: true, maxDist: 6000, tag: 'rail' }).map(it => (W.add(world, it), it)));
    items.push(...ch.items(gfx, 'lit' + world, { prog: 'pbr', maxDist: 6000, tag: 'rail' }).map(it => (W.add(world, it), it)));
  }

  // ---------------------------------------------------------------- the gate station (origin) and the receiving dock (destination)
  const station = (c, world, tone, glow) => { const g = new Geo().mat(0.62, 0.5, 1, DET.capital), lit = new Geo().mat(0, 0.4, 4, 0), en = new Geo();
    const col = k => [tone[0] * (0.9 + 0.1 * k), tone[1] * (0.9 + 0.1 * k), tone[2] * (0.9 + 0.1 * k), 0];
    g.at(c.x, c.y, c.z).cyl(90, 90, 220, 64, col(1)); g.at(c.x, c.y + 130, c.z).cyl(60, 90, 40, 64, col(0.9)); g.at(c.x, c.y - 130, c.z).cyl(90, 50, 40, 64, col(0.9)); // the hub
    for (const y of [-60, 0, 60]) g.at(c.x, c.y + y, c.z, QX(90)).torus(96, 5, 96, 10, DARK);
    g.at(c.x, c.y + 175, c.z).cyl(14, 22, 60, 24, col(0.8)); g.at(c.x, c.y + 250, c.z).cyl(3, 5, 120, 12, DARK); // the mast
    g.at(c.x, c.y, c.z).torus(260, 16, 160, 16, col(1)); // the ring, on spokes
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, m = v3(c.x + Math.cos(a) * 175, c.y, c.z + Math.sin(a) * 175); g.at(m.x, m.y, m.z, QY(-a * 180 / Math.PI)).bbox(170, 10, 12, 2, DARK); }
    // windows: rows of light round the hub and the ring
    for (let r = 0; r < 9; r++) for (let k = 0; k < 64; k++) { if (R() < 0.35) continue; const a = k / 64 * Math.PI * 2, y = c.y - 96 + r * 24; lit.at(c.x + Math.cos(a) * 90.4, y, c.z + Math.sin(a) * 90.4, QY(-a * 180 / Math.PI + 90)).box(4.4, 1.4, 0.3, LIT); }
    for (let k = 0; k < 120; k++) { if (R() < 0.3) continue; const a = k / 120 * Math.PI * 2; lit.at(c.x + Math.cos(a) * 276.5, c.y, c.z + Math.sin(a) * 276.5, QY(-a * 180 / Math.PI + 90)).box(6, 1.6, 0.3, LIT); }
    // docking arms toward the rail, with ships at their piers
    for (const k of [0, 1, 2]) { const a = (-0.35 + k * 0.35) + Math.atan2(-c.z, -c.x) * 0, dir = Math.sign(-c.x) || 1, y = c.y - 40 + k * 40, len = 220;
      const m = v3(c.x + dir * (90 + len / 2), y, c.z + (k - 1) * 120); g.at(m.x, m.y, m.z).bbox(len, 12, 14, 3, col(0.85));
      lit.at(m.x, m.y + 6.2, m.z).box(len - 10, 0.3, 1, glow); }
    en.at(c.x, c.y + 312, c.z).sphere(4, 16, 10, [...glow.slice(0, 3), 1]);
    const its = [{ mesh: gfx.mesh(g.build()), prog: 'pbr', visible: true, cast: false, tag: 'station' }, { mesh: gfx.mesh(lit.build()), prog: 'pbr', visible: true, tag: 'station' }, { mesh: gfx.mesh(en.build()), prog: 'c25glow', blend: 'add', uniforms: { uGlowI: 2 }, visible: true, layer: 1, tag: 'station' }];
    items.push(...its); W.add(world, ...its); };
  station(v3(-520, -60, z(0) + 420), 'origin', [0.5, 0.52, 0.56], CYAN);
  station(v3(560, -40, z(S.end) + 900), 'dest', [0.55, 0.5, 0.46], GOLD);
  // ships at anchor beside the station and in the arrival lane (the fleet's raiders and tenders, at their own LOD)
  const ships = [];
  for (const [key, build, pos, yaw, sc, world] of [['h28raiderA', l => buildRaider23(l), v3(-900, 40, z(0) + 900), 20, 0.4, 'origin'], ['h28tenderA', l => buildTender23(l), v3(-760, -120, z(0) - 300), -10, 0.5, 'origin'],
    ['h28raiderB', l => buildRaider23(l), v3(880, 60, z(S.end) + 400), 190, 0.42, 'dest'], ['h28tenderB', l => buildTender23(l), v3(1100, -80, z(S.end) + 1600), 170, 0.55, 'dest']]) {
    const sh = fleetShip(gfx, key, build, { pos, quat: QY(yaw) }, { tag: 'fleet', scale: sc, len: 820, hot: true }); items.push(...sh.items); W.add(world, ...sh.items); ships.push(sh); }

  // ---------------------------------------------------------------- the gate rings
  const ringParts = [];
  const gateRing = (i, world, tint, tone) => { const q = fq(t, i), c = P(t, i, 0, 0), Rr = 120, g = new Geo().mat(0.7, 0.42, 1, DET.capital), lit = new Geo().mat(0, 0.4, 5, 0), en = new Geo();
    const loc = (x, y, zz) => new Vec3(x, y, zz).applyQuat(q).add(c);
    g.at(c.x, c.y, c.z, q).torus(Rr, 10, 160, 20, tone); g.at(c.x, c.y, c.z, q).torus(Rr + 14, 3, 160, 8, DARK);
    for (const zz of [-9, 9]) { const cz = c.clone().addScaled(t.tan[i], zz); g.at(cz.x, cz.y, cz.z, q).torus(Rr - 4, 2.2, 160, 8, DARK); }
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, p = loc(Math.cos(a) * (Rr + 6), Math.sin(a) * (Rr + 6), 0), qa = q.clone().multiply(QZ(a * 180 / Math.PI));
      g.at(p.x, p.y, p.z, qa).bbox(26, 14, 30, 3, k % 4 ? DARK : tone); // emitters round it
      const pe = loc(Math.cos(a) * (Rr - 10.5), Math.sin(a) * (Rr - 10.5), 0); en.at(pe.x, pe.y, pe.z, qa).box(3, 6, 18, [...tint, 1]);
      const pl = loc(Math.cos(a) * (Rr + 19.4), Math.sin(a) * (Rr + 19.4), 0); lit.at(pl.x, pl.y, pl.z, qa).box(0.4, 4, 20, LIT); }
    for (const [a, len] of [[90, 260], [210, 220], [330, 220]]) { const r0 = a * Math.PI / 180, p = loc(Math.cos(r0) * (Rr + 10 + len / 2), Math.sin(r0) * (Rr + 10 + len / 2), 0);
      g.at(p.x, p.y, p.z, q.clone().multiply(QZ(a))).bbox(len, 18, 12, 3, tone); const pp = loc(Math.cos(r0) * (Rr + 20 + len), Math.sin(r0) * (Rr + 20 + len), 0); g.at(pp.x, pp.y, pp.z, q.clone().multiply(QZ(a))).bbox(24, 40, 40, 4, DARK);
      engine(g, pp, 9, 14); } // stabilizer pylons
    const its = [{ mesh: gfx.mesh(g.build()), prog: 'pbr', visible: true, cast: false, tag: 'ring' }, { mesh: gfx.mesh(lit.build()), prog: 'pbr', visible: true, tag: 'ring' },
      { mesh: gfx.mesh(en.build()), prog: 'c25glow', blend: 'add', uniforms: { uGlowI: 2.4 }, visible: true, layer: 1, tag: 'ring' }];
    // two counter-rotating rings inside it, and the membrane of light across it
    const spin = []; for (const [rr, w] of [[Rr - 22, 0.35], [Rr - 36, -0.5]]) { const gs = new Geo().mat(0.7, 0.4, 1, DET.struct), gl = new Geo();
      gs.torus(rr, 2.4, 160, 8, STEEL); for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; gs.at(Math.cos(a) * rr, Math.sin(a) * rr, 0, QZ(a * 180 / Math.PI)).bbox(6, 3, 8, 1, DARK); gl.at(Math.cos(a) * (rr - 2.6), Math.sin(a) * (rr - 2.6), 0, QZ(a * 180 / Math.PI)).box(0.8, 1.5, 5, [...tint, 1]); }
      const a = { mesh: gfx.mesh(gs.build()), prog: 'pbr', pos: c.clone(), quat: q.clone(), visible: true, tag: 'ring', br: rr }, b = { mesh: gfx.mesh(gl.build()), prog: 'c25glow', blend: 'add', uniforms: { uGlowI: 2.2 }, pos: c.clone(), quat: q.clone(), visible: true, layer: 1, tag: 'ring', br: rr };
      its.push(a, b); spin.push({ items: [a, b], w, q0: q.clone() }); }
    const mg = new Geo(); mg.M = [Rr - 6, 0, 0, 0]; { const n = 96, ci = mg.raw(v3(0, 0, 0), v3(0, 0, 1), [1, 1, 1, 1]); const ids = []; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; ids.push(mg.raw(v3(Math.cos(a) * (Rr - 6), Math.sin(a) * (Rr - 6), 0), v3(0, 0, 1), [1, 1, 1, 1])); } for (let k = 0; k < n; k++) mg.tri(ci, ids[k], ids[(k + 1) % n]); }
    const mem = { mesh: gfx.mesh(mg.build()), prog: 'v28membrane', blend: 'add', pos: c.clone(), quat: q.clone(), uniforms: { uTint: tint, uI: 0.6 }, visible: true, layer: 2, tag: 'membrane', br: Rr };
    its.push(mem); items.push(...its); W.add(world, ...its);
    ringParts.push({ i, c, spin, mem, tint }); };
  gateRing(iIn + 30, 'origin', [0.35, 0.75, 1.6], [0.36, 0.38, 0.42, 0]);
  gateRing(iOut + 30, 'dest', [1.6, 0.95, 0.35], [0.42, 0.38, 0.33, 0]);

  // ---------------------------------------------------------------- hyperspace
  // the tunnel's wall: a rounded rectangle 1.5 m outside the corridor's sides (so it is the wall a ship meets)
  const tch = new Chunks(t, 48), NA = 56;
  const prof = (i, k) => { const w = t.w[i] + 1.5, h = t.h[i] + 1.5, rc = 4, a = k / NA * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    // a superellipse through the rectangle's corners region: points on the rounded rectangle along the ray at angle a
    const sx = Math.abs(c) < 1e-6 ? 1e9 : (w) / Math.abs(c), sy = Math.abs(s) < 1e-6 ? 1e9 : (h) / Math.abs(s); let r = Math.min(sx, sy);
    const px = c * r, py = s * r, ex = Math.abs(px) - (w - rc), ey = Math.abs(py) - (h - rc); if (ex > 0 && ey > 0) { const l = Math.hypot(ex, ey), f = rc / l; return [Math.sign(px) * (w - rc + ex * f), Math.sign(py) * (h - rc + ey * f)]; }
    return [px, py]; };
  const tint = i => { const u = smooth(h1 - 600, h1, i), v = smooth(h0, h0 + 200, i); return [0.25 + 0.75 * u, 0.55 + 0.15 * u, 1.0 - 0.75 * u].map(x => x * (0.4 + 0.6 * v)); };
  { let prev = null;
    for (let k = h0 - 20; k <= h1 + 20; k += 2) { const i = t.wrapIdx(k), g = tch.get(i, 'tun'), row = [];
      for (let m = 0; m <= NA; m++) { const [x, y] = prof(i, m % NA), p = P(t, i, x, y), n = new Vec3().copy(t.bin[i]).scale(-x).addScaled(t.nrm[i], -y).normalize(); g.M = [(k - h0) * t.D, m / NA, 0, 0]; row.push([g, g.raw(p, n, [...tint(k), 1])]); }
      if (prev && prev[0][0] === g) for (let m = 0; m < NA; m++) g.quad(prev[m][1], prev[m + 1][1], row[m + 1][1], row[m][1]);
      else if (prev) { // a new chunk: repeat the last row in it so the chunks join
        const again = prev.map((_, m) => { const [x, y] = prof(t.wrapIdx(k - 2), m % NA), p = P(t, k - 2, x, y), n = new Vec3().copy(t.bin[t.wrapIdx(k - 2)]).scale(-x).addScaled(t.nrm[t.wrapIdx(k - 2)], -y).normalize(); g.M = [(k - 2 - h0) * t.D, m / NA, 0, 0]; return g.raw(p, n, [...tint(k - 2), 1]); });
        for (let m = 0; m < NA; m++) g.quad(again[m], again[m + 1], row[m + 1][1], row[m][1]); }
      prev = row; }
  }
  const tunnel = tch.items(gfx, 'tun', { prog: 'v28tunnel', uniforms: { uHypI: 1 }, visible: true, tag: 'tunnel', maxDist: 16000 }); // all of it: its far end fades into the light ahead
  items.push(...tunnel);
  // rings of light every 250 m, just inside the wall; brighter frames at the entry and the exit
  { const rg = new Chunks(t, 96);
    for (let k = h0 + 40; k < h1 - 20; k += 62) { const i = t.wrapIdx(k), g = rg.get(i, 'rl'), q = fq(t, i), c = P(t, i, 0, 0), w = t.w[i] + 0.9, h = t.h[i] + 0.9, col = tint(k).map(x => x * 2.2);
      for (const [x, y, sx, sy] of [[0, h, 2 * w, 0.5], [0, -h, 2 * w, 0.5], [w, 0, 0.5, 2 * h], [-w, 0, 0.5, 2 * h]]) { const p = P(t, i, x, y); g.at(p.x, p.y, p.z, q).box(sx, sy, 1.2, [...col, 1]); } }
    items.push(...rg.items(gfx, 'rl', { prog: 'c25glow', blend: 'add', uniforms: { uGlowI: 1.6 }, visible: true, layer: 1, tag: 'tunnel', maxDist: 3000 })); }

  // ---------------------------------------------------------------- the course: start gantry (and its lamps), the pickups, the pylons, the finish gantry
  const cps = t.cpIdx; t.cpIdx = [cps[0]]; const gt = gates(gfx, t, { banner: 'GALACTIC RUSH · HYPERDRIVE' }); t.cpIdx = cps; // the start gantry only: the checkpoints are not marked
  const pk = pickups(gfx, t), hz = hazards(gfx, t);
  items.push(...gt.items, ...pk.items, ...hz.items);
  const rg = routeGuides(gfx, t, { colL: [1, 0.55, 0.2], colR: [0.35, 0.75, 1], corners: i => vis(i) && !t.tunnel[i] && (i < iIn || i > iOut + 40) ? [0, 1, 2, 3] : [], open: i => vis(i) && !t.tunnel[i] });
  items.push(...rg.items);
  { const g = new Geo(), q = fq(t, F), Wf = t.w[F] + 8, Hf = t.h[F] + 8, lit = new Geo().mat(0, 0.4, 5, 0); g.mat(0.7, 0.45, 1, DET.struct);
    const put = (x, y, sx, sy, sz, col) => { const p = P(t, F, x, y); g.at(p.x, p.y, p.z, q).bbox(sx, sy, sz, 1, col); };
    put(0, Hf + 3, 2 * Wf + 8, 6, 6, STEEL); for (const sx of [-1, 1]) put(sx * (Wf + 2), deckY(F) / 2 + Hf / 2, 4, Hf - deckY(F) + 6, 6, STEEL);
    for (let k = 0; k < 24; k++) for (let r = 0; r < 2; r++) { const p = P(t, F, -Wf + (k + 0.5) * (2 * Wf / 24), Hf + 1.6 + r * 2.2).addScaled(t.tan[F], -3.1); lit.at(p.x, p.y, p.z, q).box(2 * Wf / 24 - 0.1, 2.1, 0.2, (k + r) % 2 ? [0.05, 0.05, 0.05, 0] : [2, 2, 2, 1]); }
    for (const sx of [-1, 1]) for (let y = deckY(F) + 4; y < Hf; y += 6) { const p = P(t, F, sx * (Wf - 0.1), y).addScaled(t.tan[F], -3.1); lit.at(p.x, p.y, p.z, q).box(0.3, 2.4, 0.3, GOLD); }
    const its = [{ mesh: gfx.mesh(g.build()), prog: 'pbr', visible: true, cast: true, tag: 'finish' }, { mesh: gfx.mesh(lit.build()), prog: 'pbr', visible: true, tag: 'finish' }]; items.push(...its); W.add('dest', ...its); }

  // ---------------------------------------------------------------- the course's parts, named on the way
  const notes = [[0, 'Launch Rail'], [iIn, 'The Gate Ring'], [h0 + 30, 'HYPERSPACE'], [iOut, 'Exit Ring'], [iOut + 60, 'Arrival'], [F - 120, 'Finish']];
  let lastTi = -1; const notice = me => { if (!me || me.wrecked || me.finished) return null; const ti = me.ti, prev = lastTi; lastTi = ti; if (prev < 0 || ti === prev) return null;
    for (const [i, text] of notes) if (i > prev && i <= ti && ti - prev < 60) return { text, style: '', dur: 1.8 }; return null; };

  const fr = new Frustum(), loc = {}; let flashed = new Set(), sparkT = 0, lastI = 0;
  const mid = (h0 + h1) / 2, worldOf = i => (i >= S.approach0 || i < mid) ? 'origin' : 'dest'; // the change of system: inside the tunnel, half way
  W.set('origin');
  return { items, env, notice, W, camera: { enclosed: false },
    reset() { W.set('origin'); W.prepare(gfx); flashed = new Set(); },
    cull(cam) { fr.set(cam, gfx); locateCam(t, cam.pos, lastI, loc); lastI = loc.i; W.set(worldOf(loc.i)); },
    hexState: () => null, hexHit: () => {},
    update(dt, time, race, fx, cam, me) {
      gt.update(race, time); pk.update(dt, time, fx); rg.update(fx, cam, race, time); hz.update(dt, time, race, fx, cam);
      for (const sh of ships) sh.update(gfx, cam, time, fx);
      for (const r of ringParts) { for (const s of r.spin) for (const it of s.items) it.quat.copy(s.q0).multiply(QZ(time * s.w * 57.3)); r.mem.uniforms.uI = 0.55 + 0.15 * Math.sin(time * 3); }
      if (!cam) return;
      const ci = lastI, inHyper = ci >= h0 && ci <= h1;
      // the catapult and the exit: a flash as the player crosses each ring's plane
      if (me && race && race.state === 'racing') for (const r of ringParts) { const key = me.id + ':' + r.i; if (!flashed.has(key) && me.ti >= r.i && me.ti < r.i + 40) { flashed.add(key); gfx.post.flash = Math.max(gfx.post.flash || 0, 0.85); if (fx) fx.ring(r.c, 30, 240, 0.6, [...r.tint, 1]); } }
      // sparks streaking past in hyperspace (world-anchored: the ship's own speed draws them out)
      if (fx && inHyper && (sparkT -= dt) <= 0) { sparkT = 0.012; const f = t.tan[ci];
        for (let n = 0; n < 3; n++) { const d = 120 + R() * 500, a = R() * Math.PI * 2, rr = 10 + R() * 26, i = t.wrapIdx(ci + Math.round(d / t.D)), p = P(t, i, Math.cos(a) * Math.min(rr, t.w[i]), Math.sin(a) * Math.min(rr * 0.7, t.h[i])), col = tint(i);
          fx.spawn(p.x, p.y, p.z, -f.x * 900, -f.y * 900, -f.z * 900, 0.3, 0.35, 0.2, col[0] * 2.5 + 0.6, col[1] * 2.5 + 0.6, col[2] * 2.5 + 0.6, 1, true, 0, 0.06); } }
      // the chevrons' light running ahead along the rails, a gantry's lamps pulsing
      if (fx && !inHyper) { const speed = 420, span = 300; for (let k = 0; k < 6; k++) { const ds = ((time * speed + k * 52) % span), i = t.wrapIdx(ci + Math.round(ds / t.D)); if (!vis(i) || t.tunnel[i]) continue;
        const col = worldOf(i) === 'dest' ? GOLD : CYAN, y = -t.h[i] - 4.9; for (const sx of [-1, 1]) { const p = P(t, i, sx * (t.w[i] + 1.5), y); fx.bbAdd.add(p.x, p.y, p.z, 2.2, col[0], col[1], col[2], 0.9); } } }
    } };
}
