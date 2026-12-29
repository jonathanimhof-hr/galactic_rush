// GALACTIC RUSH V20 — the battle over Frontline and its invasion zone:
//   the fleets: invader dreadnoughts and defender cruisers drifting at two to five kilometres, trading beams; fighters
//     swarming overhead; flak from the defenders' guns; a burning capital ship falling out of the sky and crashing on
//     the horizon every so often (a different one each time), with its fireball, its shock of dust and its column of
//     smoke; waves of dropships coming down far off; explosions all round the horizon; Gun Ridge's guns firing at the
//     fleet; the citadel's ion cannon; the citadel's energy shield lighting up where the invaders' fire strikes it;
//     columns of smoke over everything that burns, fires flickering;
//   the invasion zone's hazards, drawn where they collide at every moment (src/sim/front.js): artillery strikes (the
//     target marker and the designator's beam, the incoming shell, the blast's fireball), the dropships coming down
//     into the corridor, landing and lifting off (their hulls are exactly their collision spheres), wreckage falling
//     and bursting; the drones crossing no man's land (the traffic lanes) and the citadel's laser fences.
// Everything here is a function of the race clock (and, for its sparks and puffs, of the frame), so the scene matches
// the simulation at every moment.
import { Vec3, Quat } from '../../math.js';
import { Geo } from '../geo.js';
import { P, v3 } from './common.js';
import { icosphere } from './v10kit.js';
import { shellAt, wreckAt, dropAt, FRONT } from '../../sim/front.js';
import { buildFrontAir } from './frontair.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const UPQ = new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2);
const yawQ = a => new Quat().setAxisAngle(0, 1, 0, a);
const Z = v3(0, 0, 1);

export function buildFrontBattle(gfx, t, W, items) {
  const { R } = W, C = W.citadelC;
  let cx = 0, cz = 0; for (const p of t.pos) { cx += p.x; cz += p.z; } cx /= t.N; cz /= t.N;
  const tmp = new Vec3(), tq = new Quat();
  // a quaternion turning +z to a direction
  const toward = (d, out = new Quat()) => { const l = Math.hypot(d.x, d.y, d.z) || 1, x = d.x / l, y = d.y / l, z = d.z / l, dot = z; if (dot < -0.99999) return out.setAxisAngle(0, 1, 0, Math.PI);
    const ax = v3(-y, x, 0), al = Math.hypot(ax.x, ax.y); if (al < 1e-6) return out.set(0, 0, 0, 1); return out.setAxisAngle(ax.x / al, ax.y / al, 0, Math.acos(clamp(dot, -1, 1))); };

  // ---------------------------------------------------------------- the capital ships
  const shipMesh = (kind, L, seed) => { const g = new Geo(), rr = n => hash(seed * 31 + n);
    if (kind === 'invader') { const c = [0.11, 0.09, 0.08, 0]; g.M = [0.7, 0.45, 1, 0];
      g.at(0, 0, 0).box(L * 0.2, L * 0.07, L * 0.7, c); g.at(0, 0, L * 0.45).cyl(L * 0.1, L * 0.005, L * 0.25, 4, c); g.at(0, -L * 0.03, -L * 0.1).box(L * 0.32, L * 0.04, L * 0.38, c);
      g.at(0, L * 0.07, -L * 0.18).box(L * 0.06, L * 0.08, L * 0.12, c); g.at(0, L * 0.12, -L * 0.2).box(L * 0.1, L * 0.02, L * 0.05, c);
      for (let k = 0; k < 70; k++) { const x = (rr(k) - 0.5) * L * 0.18, z = (rr(k + 99) - 0.5) * L * 0.65, s = L * (0.006 + rr(k + 7) * 0.02); g.at(x, L * 0.035 + s / 2, z).box(s, s * (0.5 + rr(k + 3)), s * 1.6, c); }
      g.M = [0, 0.3, 1, 0]; for (let k = 0; k < 3; k++) g.at((k - 1) * L * 0.06, 0, -L * 0.351).cyl(L * 0.022, L * 0.022, L * 0.004, 12, [1, 0.35, 0.15, 6]);
      for (let k = 0; k < 24; k++) g.at((rr(k + 300) - 0.5) * L * 0.2, L * 0.036, (rr(k + 400) - 0.5) * L * 0.7).box(L * 0.003, L * 0.002, L * 0.003, [1, 0.2, 0.1, 5]); }
    else { const c = [0.42, 0.44, 0.47, 0]; g.M = [0.65, 0.4, 1, 0];
      g.at(0, 0, 0).cyl(L * 0.06, L * 0.07, L * 0.75, 8, c); g.at(0, 0, L * 0.42).box(L * 0.18, L * 0.04, L * 0.1, c); g.at(0, L * 0.06, -L * 0.15).box(L * 0.05, L * 0.07, L * 0.16, c);
      for (let k = 0; k < 8; k++) { const z = (k / 7 - 0.5) * L * 0.55; g.at(0, L * 0.065, z).box(L * 0.03, L * 0.015, L * 0.03, c); g.at(0, L * 0.075, z + L * 0.02).box(L * 0.004, L * 0.004, L * 0.04, c); }
      for (let k = 0; k < 50; k++) { const a = rr(k) * 6.28, z = (rr(k + 50) - 0.5) * L * 0.7, s = L * (0.004 + rr(k + 9) * 0.012); g.at(Math.cos(a) * L * 0.065, Math.sin(a) * L * 0.065, z).box(s, s, s * 2, c); }
      g.M = [0, 0.3, 1, 0]; for (let k = 0; k < 4; k++) g.at(Math.cos(k * 1.57) * L * 0.035, Math.sin(k * 1.57) * L * 0.035, -L * 0.376).cyl(L * 0.018, L * 0.018, L * 0.004, 12, [0.4, 0.7, 1.4, 6]);
      for (let k = 0; k < 20; k++) g.at((rr(k + 300) - 0.5) * L * 0.14, L * 0.072, (rr(k + 400) - 0.5) * L * 0.7).box(L * 0.003, L * 0.002, L * 0.003, [0.5, 0.8, 1.2, 4]); }
    return gfx.mesh(g.build()); };
  const fleet = [];
  for (let k = 0; k < 12; k++) { const inv = k % 3 !== 2, a = k / 12 * Math.PI * 2 + (R() - 0.5) * 0.4, d = 1800 + R() * 3600, L = inv ? 1300 + R() * 1100 : 900 + R() * 600;
    const p = v3(cx + Math.cos(a) * d, 1100 + R() * 1900, cz + Math.sin(a) * d), hd = (inv ? a + Math.PI * 0.6 : a - Math.PI * 0.4) + (R() - 0.5) * 0.6;
    const it = { mesh: shipMesh(inv ? 'invader' : 'defender', L, k + 1), prog: 'pbr', pos: p.clone(), quat: yawQ(hd), scale: 1, visible: true, cast: false, tag: 'fleet', br: L * 0.6 };
    items.push(it); fleet.push({ it, base: p, hd, L, inv, ph: R() * 6.28, sp: 20 + R() * 25 }); }
  const invaders = fleet.filter(f => f.inv), defenders = fleet.filter(f => !f.inv);
  // the ship that falls (its own copy, hidden until its turn)
  const fallIt = { mesh: shipMesh('invader', 1300, 77), prog: 'pbr', pos: v3(0, -9999, 0), quat: new Quat(), scale: 1, visible: false, cast: false, tag: 'falling ship', br: 900 }; items.push(fallIt);

  // ---------------------------------------------------------------- beams (one unit cylinder, stretched per frame)
  const beamG = new Geo(); beamG.at(0, 0, 0.5).cyl(1, 1, 1, 8, [1, 1, 1, 1], false); const beamMesh = gfx.mesh(beamG.build());
  const beams = []; for (let k = 0; k < 34; k++) { const it = { mesh: beamMesh, prog: 'unlit', blend: 'add', intensity: 6, color: [1, 1, 1, 1], opacity: 1, pos: new Vec3(), quat: new Quat(), sx: 1, sy: 1, sz: 1, visible: false, layer: 3, tag: 'beams' }; items.push(it); beams.push(it); }
  let beamN = 0; const beam = (a, b, r, col, op = 1) => { const it = beams[beamN++]; if (!it) return; const d = tmp.subVectors(b, a); it.pos.copy(a); toward(d, it.quat); it.sx = it.sy = r; it.sz = d.len(); it.color = col; it.opacity = op; it.visible = true; };

  // ---------------------------------------------------------------- fireballs (a pool of spheres drawn with c20fire)
  const fbG = new Geo(); fbG.sphere(1, 24, 16, [1, 1, 1, 1]); const fbMesh = gfx.mesh(fbG.build());
  const fballs = []; for (let k = 0; k < 24; k++) { const u = [0, k * 0.37, 1, 1], it = { mesh: fbMesh, prog: 'c20fire', blend: 'add', pos: new Vec3(), quat: new Quat(), scale: 1, uniforms: { uFire: u }, visible: false, layer: 2, tag: 'fireballs' }; items.push(it); fballs.push(it); }
  let fbN = 0; const fireball = (p, r, age, inten = 1) => { const it = fballs[fbN++]; if (!it) return; it.pos.copy(p); it.scale = r; it.uniforms.uFire[0] = age; it.uniforms.uFire[2] = inten; it.uniforms.uFire[3] = 1; it.visible = true; };

  // ---------------------------------------------------------------- smoke columns
  const plumes = []; const plumeItem = (p, r, h, k, dark, fireGlow, lean) => { const g = new Geo(), J = 16, A = 18, rows = [];
    g.M = [R(), 0.05 + R() * 0.05, fireGlow, h]; // built at its real size: the shader reads its height from the material
    for (let j = 0; j <= J; j++) { const y = j / J, rad = r * (1 + 3.2 * Math.pow(y, 0.8)), row = [];
      for (let a = 0; a <= A; a++) { const an = a / A * Math.PI * 2, nx = Math.cos(an), nz = Math.sin(an); row.push(g.raw(v3(nx * rad + lean[0] * y, y * h, nz * rad + lean[1] * y), v3(nx, 0.15, nz), [dark, dark * 0.92, dark * 0.86, 0.85 * k])); } rows.push(row); }
    for (let j = 0; j < J; j++) for (let a = 0; a < A; a++) g.quad(rows[j][a], rows[j][a + 1], rows[j + 1][a + 1], rows[j + 1][a]);
    const it = { mesh: gfx.mesh(g.build()), prog: 'c20plume', blend: 'normal', pos: p.clone(), quat: new Quat(), scale: 1, visible: true, layer: 1, tag: 'smoke', br: h }; items.push(it); return it; };
  const WIND = [0.38, 0.12];
  for (const pl of W.plumes) plumes.push(plumeItem(pl.p, pl.r, pl.h, pl.k, pl.dark, 1, [WIND[0] * pl.h, WIND[1] * pl.h]));
  // more of them out over the battlefield and on the horizon
  for (let k = 0; k < 22; k++) { const a = R() * 6.28, d = 1500 + R() * 7000, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = (W.farH ? W.farH(x, z) : 0), h = 600 + R() * 1400;
    plumes.push(plumeItem(v3(x, y, z), 30 + R() * 60, h, 0.9, 0.06 + R() * 0.05, 1, [WIND[0] * h, WIND[1] * h])); }
  // the crashed ship's column, grown each time a ship falls
  const crashPlume = plumeItem(v3(0, -9999, 0), 120, 2600, 1, 0.05, 1, [WIND[0] * 2600, WIND[1] * 2600]); crashPlume.visible = false;

  // ---------------------------------------------------------------- the citadel's shield
  const shieldR = 720, hits = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], shU = [shieldR, 26, 1.1, 0];
  { const s = icosphere(4), g = new Geo(), ids = []; for (const vv of s.v) { const d = v3(vv[0], vv[1], vv[2]).normalize(); ids.push(g.raw(d.clone().scale(shieldR), d, [1, 1, 1, 1])); }
    for (const [a, b, c] of s.f) if (s.v[a][1] > -0.08 || s.v[b][1] > -0.08 || s.v[c][1] > -0.08) g.tri(ids[a], ids[b], ids[c]);
    items.push({ mesh: gfx.mesh(g.build()), prog: 'c20shield', blend: 'add', pos: v3(C.x, W.ground(C.x, C.z) - 20, C.z), quat: new Quat(), scale: 1, uniforms: { uShield: shU, uHit0: hits[0], uHit1: hits[1], uHit2: hits[2], uHit3: hits[3] }, visible: true, layer: 2, tag: 'shield' }); }
  const shieldCentre = v3(C.x, W.ground(C.x, C.z) - 20, C.z);

  // ---------------------------------------------------------------- the invasion zone's hazards
  const F = t.front, frame = (i, x, y, z, out) => { const p = t.pos[i], B = t.bin[i], N = t.nrm[i], T = t.tan[i]; return out.set(p.x + B.x * x + N.x * y + T.x * z, p.y + B.y * x + N.y * y + T.y * z, p.z + B.z * x + N.z * y + T.z * z); };
  // the corridor's frame at sample i as a rotation: local x to the pilot's left (-binormal), y up the corridor, z along it
  const frameQ = i => { const B = t.bin[i]; return new Quat().fromBasis(v3(-B.x, -B.y, -B.z), t.nrm[i], t.tan[i]); };
  // target markers: a ring on the corridor's floor at each shell site
  const ringG = new Geo(); { const n = 48; for (let k = 0; k < n; k++) { const a0 = k / n * 6.283, a1 = (k + 1) / n * 6.283, ids = [ringG.raw(v3(Math.cos(a0) * 0.9, 0, Math.sin(a0) * 0.9), v3(0, 1, 0), [1, 1, 1, 1]), ringG.raw(v3(Math.cos(a0), 0, Math.sin(a0)), v3(0, 1, 0), [1, 1, 1, 1]), ringG.raw(v3(Math.cos(a1), 0, Math.sin(a1)), v3(0, 1, 0), [1, 1, 1, 1]), ringG.raw(v3(Math.cos(a1) * 0.9, 0, Math.sin(a1) * 0.9), v3(0, 1, 0), [1, 1, 1, 1])]; ringG.quad(ids[0], ids[1], ids[2], ids[3]); }
    for (let k = 0; k < 4; k++) { const a = k * 1.5708; ringG.at(Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6, yawQ(-a)).box(0.35, 0.01, 0.04, [1, 1, 1, 1]); } }
  const ringMesh = gfx.mesh(ringG.build());
  const shells = F.shells.map(o => { const it = { mesh: ringMesh, prog: 'unlit', blend: 'add', intensity: 4, color: [1, 0.15, 0.05, 1], opacity: 1, pos: frame(o.i, o.x, -t.h[o.i] + 0.25, 0, new Vec3()), quat: frameQ(o.i), scale: o.r, visible: false, layer: 3, tag: 'markers' }; items.push(it); return { o, it, lastCycle: -1 }; });
  // dropships: a hull that is exactly its collision spheres (a lathe of their union), engines, landing lights
  const dropMesh = (parts) => { const prof = []; const z0 = Math.min(...parts.map(p => p.z - p.r)), z1 = Math.max(...parts.map(p => p.z + p.r));
    for (let k = 0; k <= 40; k++) { const z = z0 + (z1 - z0) * k / 40; let r = 0; for (const p of parts) { const d = z - p.z; if (Math.abs(d) <= p.r) r = Math.max(r, Math.sqrt(p.r * p.r - d * d)); } prof.push([Math.max(0.02, r * 0.995), z]); }
    const g = new Geo(); g.M = [0.7, 0.45, 1, 0]; g.lathe(prof, 32, [0.15, 0.14, 0.14, 0]);
    // markings, nacelles and lights, all within a metre of the hull's spheres
    const mid = parts[1], fore = parts[parts.length - 1], aft = parts[0];
    g.M = [0.5, 0.5, 1, 0]; for (const s of [-1, 1]) { g.at(s * (mid.r - 1.4), -0.9, mid.z).cyl(1, 0.85, mid.r, 14, [0.11, 0.1, 0.1, 0]); g.at(s * (mid.r - 1.4), -0.9, mid.z - mid.r * 0.5 - 0.15).cyl(0.9, 0.9, 0.3, 14, [1, 0.45, 0.15, 6]); }
    for (let k = -2; k <= 2; k++) { const a = k * 0.32, r = mid.r + 0.06; g.at(Math.sin(a) * r, Math.cos(a) * r, mid.z, new Quat().setAxisAngle(0, 0, 1, -a)).box(0.6, 0.06, mid.r * 0.8, k === 0 ? [0.55, 0.06, 0.04, 0] : [0.2, 0.19, 0.18, 0]); }
    g.M = [0, 0.3, 1, 0]; for (const p of parts) for (const s of [-1, 1]) g.at(s * p.r * 0.55, -p.r * 0.8, p.z).sphere(0.7, 8, 6, [1, 0.5, 0.15, 7]);
    g.at(0, fore.r * 0.35, fore.z + fore.r * 0.88).box(fore.r * 0.9, fore.r * 0.18, 0.3, [1, 0.3, 0.12, 4]); // the cockpit's slit
    for (const s of [-1, 1]) g.at(s * 0.8, mid.r * 0.97, mid.z - 1).box(0.5, 0.2, 3, [1, 0.25, 0.1, 4]);
    return gfx.mesh(g.build()); };
  const drops = F.drops.map(o => { const it = { mesh: dropMesh(o.parts), prog: 'pbr', pos: new Vec3(), quat: frameQ(o.i), scale: 1, visible: false, cast: true, tag: 'dropships', br: 25 }; items.push(it); return { o, it }; });
  // falling wreckage: a jagged lump of hull, glowing where it is torn
  const wreckMesh = (r, seed) => { const s = icosphere(2), g = new Geo(), ids = []; g.M = [0.6, 0.55, 1, 0];
    for (const vv of s.v) { const d = v3(vv[0], vv[1], vv[2]).normalize(), k = hash(seed + vv[0] * 13 + vv[1] * 7 + vv[2] * 3), rr = r * (0.82 + 0.17 * k); ids.push(g.raw(d.clone().scale(rr), d, k > 0.8 ? [1, 0.45, 0.12, 3] : [0.13, 0.12, 0.12, 0])); }
    for (const [a, b, c] of s.f) g.tri(ids[a], ids[b], ids[c]); return gfx.mesh(g.build()); };
  const wrecks = F.wrecks.map((o, k) => { const it = { mesh: wreckMesh(o.r, k * 7.3), prog: 'pbr', pos: new Vec3(), quat: new Quat(), scale: 1, visible: false, cast: false, tag: 'wreckage', br: 6 }; items.push(it); return { o, it, last: -1 }; });
  // drones: a ball hull (its collision sphere) with a red eye and stub fins
  const droneG = new Geo(); droneG.M = [0.7, 0.4, 1, 0]; droneG.sphere(2.99, 20, 14, [0.16, 0.15, 0.15, 0]); for (const s of [-1, 1]) droneG.at(s * 2.9, 0, 0).box(0.9, 0.2, 2.2, [0.1, 0.1, 0.1, 0]);
  droneG.M = [0, 0.3, 1, 0]; droneG.at(0, 0, 2.95).sphere(0.7, 10, 8, [1, 0.12, 0.05, 8]); const droneMesh = gfx.mesh(droneG.build());
  const drones = []; for (const lane of t.traffic) for (let k = 0; k < lane.n; k++) { const it = { mesh: droneMesh, prog: 'pbr', pos: new Vec3(), quat: toward(v3(t.bin[lane.i].x * lane.dir, t.bin[lane.i].y * lane.dir, t.bin[lane.i].z * lane.dir)) /* facing where it flies */, scale: 1, visible: true, cast: true, tag: 'drones', br: 4 }; items.push(it); drones.push({ lane, k, it }); }
  // the citadel's laser fences: emitters set into the walls (outside the corridor) and the beams, lit while active
  const laserG = []; { const em = new Geo(); em.M = [0.7, 0.4, 1, 0];
    for (const g of t.lasers) { const i = g.i, w = t.w[i], h = t.h[i], hor = g.side === 'L' || g.side === 'R', bm = new Geo();
      // the fence's frame, all of it outside the corridor: a post beyond each wall from the ground up, a beam over the
      // corridor and a sill sunk under its floor; the beams run between them across the half the gate closes
      const fq = frameQ(i), up = v3(t.nrm[i].x, t.nrm[i].y, t.nrm[i].z);
      for (const s of [-1, 1]) { const top = P(t, i, s * (w + 1.6), h + 2.6), gy = W.ground(top.x, top.z) - 1.5, len = Math.max(4, (top.y - gy) / Math.max(0.5, up.y)), c = top.clone().addScaled(up, -len / 2);
        em.at(c.x, c.y, c.z, fq).box(2, len, 3, [0.18, 0.19, 0.21, 0]); em.at(top.x, top.y - 0.6, top.z, fq).box(2.3, 0.5, 3.3, [0.5, 0.08, 0.04, 0]); }
      { const c = P(t, i, 0, h + 1.6); em.at(c.x, c.y, c.z, fq).box(2 * w + 5.2, 2, 3, [0.18, 0.19, 0.21, 0]); const d = P(t, i, 0, -h - 1.4); em.at(d.x, d.y, d.z, fq).box(2 * w + 5.2, 2, 3, [0.16, 0.16, 0.17, 0]); }
      for (let k = 0; k < 7; k++) { const red = [1, 0.12, 0.06, 1];
        if (hor) { const c = P(t, i, (g.side === 'L' ? -w : 0) + (k + 0.5) * w / 7, 0); bm.at(c.x, c.y, c.z, fq.clone().multiply(new Quat().setAxisAngle(1, 0, 0, Math.PI / 2))).cyl(0.14, 0.14, 2 * h + 0.8, 6, red, false); }
        else { const c = P(t, i, 0, (g.side === 'B' ? -h : 0) + (k + 0.5) * h / 7); bm.at(c.x, c.y, c.z, fq.clone().multiply(yawQ(Math.PI / 2))).cyl(0.14, 0.14, 2 * w + 1.2, 6, red, false); } }
      const it = { mesh: gfx.mesh(bm.build()), prog: 'unlit', blend: 'add', intensity: 5, color: [1, 1, 1, 1], visible: false, layer: 3, tag: 'laser fences' }; items.push(it); laserG.push({ g, it }); }
    if (em.i.length) items.push({ mesh: gfx.mesh(em.build()), prog: 'pbr', visible: true, cast: true, tag: 'emitters' }); }
  // troops marching out of the landed dropships beside the course
  const walkerG = new Geo(); walkerG.M = [0.6, 0.5, 1, 0]; walkerG.at(0, 2.2, 0).box(1.4, 1.2, 1.8, [0.18, 0.14, 0.12, 0]); for (const s of [-1, 1]) walkerG.at(s * 0.5, 0.9, 0).box(0.3, 1.8, 0.3, [0.15, 0.12, 0.1, 0]);
  walkerG.M = [0, 0.3, 1, 0]; walkerG.at(0, 2.3, 0.92).box(0.6, 0.15, 0.05, [1, 0.2, 0.08, 6]); const walkerMesh = gfx.mesh(walkerG.build());
  const troops = []; for (const tr of W.troops) for (let k = 0; k < 6; k++) { const it = { mesh: walkerMesh, prog: 'pbr', pos: tr.c.clone(), quat: new Quat(), scale: 1, visible: true, cast: true, tag: 'troops', br: 3 }; items.push(it); troops.push({ tr, k, it, a: tr.out + (R() - 0.5) * 1.4, sp: 1.2 + R() * 0.8, off: R() * 40 }); } // marching away from the course, never into it

  // V22: the laser bolts, the strafing runs, the crashing fighters and the air war round the course (frontair.js)
  const air = buildFrontAir(gfx, t, W, items, { frame, frameQ, toward, beam, fireball, R });

  // ---------------------------------------------------------------- per frame
  let flakT = 0, fireT = 0, emberT = 0, lastBoom = -1, lastFall = -1;
  const FALL_PERIOD = 75, SITES = [0, 1, 2].map(k => { const a = 2.2 + k * 2.1, d = 9000 + k * 1200; return v3(cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d); });
  return {
    cull() {},
    update(dt, time, fx, cam, race, me, sfx) {
      beamN = 0; fbN = 0; for (const b of beams) b.visible = false; for (const f of fballs) f.visible = false;
      const rt = race && race.state === 'racing' ? race.time : time; // the hazards follow the race clock
      // ---- the fleets drift; they fire at each other
      for (const f of fleet) { const s = Math.sin(time * 0.02 + f.ph); f.it.pos.set(f.base.x + Math.sin(f.hd) * s * 500, f.base.y + Math.sin(time * 0.05 + f.ph) * 30, f.base.z + Math.cos(f.hd) * s * 500); }
      const slot = Math.floor(time / 0.35);
      for (let k = 0; k < 6; k++) { const sl = slot - k, hsh = hash(sl * 3.1); if (hsh > 0.55) continue; const ff = fleet[Math.floor(hash(sl * 1.7) * fleet.length)], foes = ff.inv ? defenders : invaders; if (!foes.length) continue;
        const tg = foes[Math.floor(hash(sl * 5.3) * foes.length)], age = (time - sl * 0.35) / 0.6; if (age > 1) continue;
        const a = tmp.copy(ff.it.pos).addScaled(v3(Math.sin(ff.hd), 0, Math.cos(ff.hd)), ff.L * 0.3).clone(), b = tg.it.pos.clone().add(v3((hash(sl) - 0.5) * tg.L * 0.4, 0, (hash(sl + 2) - 0.5) * tg.L * 0.4));
        beam(a, b, 6 + 4 * (1 - age), ff.inv ? [1, 0.25, 0.1, 1] : [0.3, 0.6, 1.2, 1], 1 - age);
        if (age < 0.15 && fx && k === 0 && hash(sl * 9.1) < 0.5) fx.explosion(b, null, 9); }
      // ---- the invaders strike the citadel's shield: beams to its surface, ripples where they hit
      for (let k = 0; k < 4; k++) { const sl = Math.floor(time / 2.7) - k, age = (time - sl * 2.7) / 2.7, h = hits[k];
        const u = hash(sl * 4.7) * 6.28, el = 0.35 + hash(sl * 2.3) * 0.8, d = v3(Math.cos(u) * Math.cos(el), Math.sin(el), Math.sin(u) * Math.cos(el)); h[0] = d.x; h[1] = d.y; h[2] = d.z; h[3] = age < 1 ? Math.max(0.001, age) : 0;
        if (age < 0.25 && invaders.length) { const src = invaders[Math.floor(hash(sl * 6.1) * invaders.length)].it.pos, tgt = shieldCentre.clone().addScaled(d, shieldR); beam(src, tgt, 9, [1, 0.3, 0.12, 1], 1 - age * 4); } }
      // ---- the ion cannon fires at the fleet
      if (W.ionCannon && invaders.length) { const cyc = 14, u = time % cyc, sl = Math.floor(time / cyc), tg = invaders[Math.floor(hash(sl * 8.8) * invaders.length)];
        if (u > 10 && u < 12) { if (fx && R() < 0.5) fx.spawn(W.ionCannon.x + (R() - 0.5) * 12, W.ionCannon.y, W.ionCannon.z + (R() - 0.5) * 12, 0, 6, 0, 0.5, 3, 0.5, 0.4, 0.8, 1.6, 1, true); }
        else if (u >= 12 && u < 13.4) { beam(W.ionCannon, tg.it.pos, 14 * (1 - (u - 12) / 1.4) + 3, [0.45, 0.75, 1.6, 1], 1); if (u - 12 < dt * 1.5 && fx) { fx.explosion(tg.it.pos, null, 14); sfx.push({ kind: 'boom', pos: W.ionCannon.clone(), k: 0.8 }); } } }
      // ---- Gun Ridge's guns: muzzle flash, smoke, the boom
      for (const g of W.guns) { const cyc = 7.5, u = (time + g.phase) % cyc; if (u < dt * 1.2 && g.muzzles.length) { for (const m of g.muzzles) { if (fx) { fx.explosion(m.clone().addScaled(g.dir, 6), null, 3.5); fx.burst(m, 10, 30, 3, 6, [0.12, 0.11, 0.1, 0.6], { add: false, drag: 0.6, s1: 26, vel: g.dir.clone().scale(20) }); } } sfx.push({ kind: 'boom', pos: g.base.clone(), k: 1 }); }
        if (u < 0.12) for (const m of g.muzzles) fireball(m.clone().addScaled(g.dir, 5), 8 + u * 60, u / 0.12, 1.5); }
      // ---- a burning capital ship falls and crashes on the horizon
      { const cyc = Math.floor(time / FALL_PERIOD), u = time - cyc * FALL_PERIOD, site = SITES[cyc % 3], start = v3(site.x - 5200 * Math.cos(cyc), 4200, site.z - 5200 * Math.sin(cyc)), fallT = 38;
        if (u < fallT) { const k = u / fallT, p = start.clone().lerp ? start.clone().lerp(site, k * k) : v3(start.x + (site.x - start.x) * k * k, start.y + (0 - start.y) * k * k, start.z + (site.z - start.z) * k * k);
          fallIt.visible = true; fallIt.pos.copy(p); fallIt.quat.copy(toward(v3(site.x - start.x, -start.y * 2 * k, site.z - start.z))).multiply(new Quat().setAxisAngle(0, 0, 1, k * 1.2));
          if (fx && (fireT -= dt) <= 0) { fireT = 0.06; fx.spawn(p.x + (R() - 0.5) * 200, p.y + (R() - 0.5) * 60, p.z + (R() - 0.5) * 200, 0, 20, 0, 6, 120, 420, 0.07, 0.065, 0.06, 0.75, false, 0.2); fx.spawn(p.x + (R() - 0.5) * 300, p.y, p.z + (R() - 0.5) * 300, 0, 0, 0, 0.6, 90, 40, 3, 1.4, 0.4, 1, true); } }
        else fallIt.visible = false;
        const since = u - fallT;
        if (since >= 0 && since < 6) { fireball(v3(site.x, 60 + since * 40, site.z), 150 + since * 110, since / 6, 2.2); if (lastFall !== cyc) { lastFall = cyc; if (fx) fx.explosion(v3(site.x, 50, site.z), null, 40); sfx.push({ kind: 'crash', pos: site.clone(), k: 1 }); } }
        if (since >= 0) { crashPlume.visible = true; crashPlume.pos.set(site.x, 0, site.z); crashPlume.scale = Math.min(1, 0.08 + since * 0.035); } else crashPlume.visible = false; // the column grows (scaled as a whole: its normals stay true)
        W.skyU.uFlash[0] = site.x; W.skyU.uFlash[1] = site.z; W.skyU.uFlash[2] = since >= 0 && since < 3 ? 1.6 * (1 - since / 3) : 0; W.skyU.uFlash[3] = 6000; }
      // ---- explosions on the horizon, bombardment from the sky
      { const sl = Math.floor(time / 1.7); for (let k = 0; k < 3; k++) { const s = sl - k, age = (time - s * 1.7) / 3; if (age > 1) continue; const a = hash(s * 2.9) * 6.28, d = 2500 + hash(s * 7.7) * 6500, p = v3(cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d); p.y = W.farH ? W.farH(p.x, p.z) : 0;
          fireball(p.clone().add(v3(0, 30 + age * 60, 0)), 40 + age * 120, age, 1.6); if (hash(s * 3.3) < 0.35 && age < 0.3 && invaders.length) beam(invaders[Math.floor(hash(s * 1.1) * invaders.length)].it.pos, p, 7, [1, 0.3, 0.12, 1], 1 - age * 3);
          if (s !== lastBoom && k === 0) { lastBoom = s; sfx.push({ kind: 'far', pos: p, k: 0.6 }); } } }
      // ---- flak and tracers from the anti-aircraft guns; fighters overhead
      if (fx && cam && (flakT -= dt) <= 0) { flakT = 0.05;
        for (const aa of W.aa) { if (Math.hypot(aa.p.x - cam.pos.x, aa.p.z - cam.pos.z) > 2500) continue; const on = Math.sin(time * 0.7 + aa.p.x * 0.01) > 0.1; if (!on) continue;
          const sp = 420, jit = v3((R() - 0.5) * 0.08, (R() - 0.5) * 0.05, (R() - 0.5) * 0.08); const d = aa.dir.clone().add(jit).normalize(); fx.spawn(aa.p.x, aa.p.y, aa.p.z, d.x * sp, d.y * sp, d.z * sp, 1.6, 0.5, 0.4, 3, 1.6, 0.5, 1, true, 0, 0.05);
          if (R() < 0.15) { const b = aa.p.clone().addScaled(d, 500 + R() * 600); fx.burst(b, 6, 6, 2.5, 9, [0.1, 0.09, 0.09, 0.7], { add: false, drag: 1, s1: 22 }); fx.spawn(b.x, b.y, b.z, 0, 0, 0, 0.15, 16, 8, 4, 2.4, 1, 1, true); } } }
      if (fx && cam) { for (let k = 0; k < 24; k++) { const ph = k * 1.7, r0 = 500 + (k % 5) * 220, a = time * (0.25 + (k % 3) * 0.06) + ph, cxk = cam.pos.x + Math.cos(ph) * 600, czk = cam.pos.z + Math.sin(ph) * 600;
          const x = cxk + Math.cos(a) * r0, z = czk + Math.sin(a * 1.3) * r0, y = 380 + (k % 4) * 150 + Math.sin(a * 2) * 60, vx = -Math.sin(a) * r0 * 0.3, vz = Math.cos(a * 1.3) * r0 * 0.39;
          fx.bbAdd.add(x, y, z, 2.2, k % 3 ? 3 : 1, k % 3 ? 1.2 : 2, k % 3 ? 0.4 : 3, 1, vx, 0, vz, 3); } }
      // ---- fires flicker; embers and smoke near the camera
      if (fx && cam) { for (const f of W.fires) { const d = Math.hypot(f.p.x - cam.pos.x, f.p.z - cam.pos.z); if (d > 1800) continue; const fl = 0.9 + 0.1 * Math.sin(time * 1.7 + f.p.x); /* V31: a slow sway, not a flicker */
          fx.bbAdd.add(f.p.x, f.p.y + 2 * f.k, f.p.z, 4 * f.k * fl, 3.2, 1.3, 0.35, 1, 0, 2, 0, 0); fx.bbAdd.add(f.p.x, f.p.y + 4 * f.k, f.p.z, 2.4 * f.k, 2.4, 0.8, 0.2, 0.8 * fl, 0, 3, 0, 0); }
        if ((emberT -= dt) <= 0) { emberT = 0.08; for (const f of W.fires) { if (Math.hypot(f.p.x - cam.pos.x, f.p.z - cam.pos.z) > 500 || R() > 0.3) continue; fx.spawn(f.p.x + (R() - 0.5) * 3, f.p.y + 2, f.p.z + (R() - 0.5) * 3, (R() - 0.5) * 3, 6 + R() * 5, (R() - 0.5) * 3, 1.2, 0.18, 0.05, 3, 1.4, 0.4, 1, true, 0.5);
            fx.smoke(v3(f.p.x, f.p.y + 4 * f.k, f.p.z), v3(WIND[0] * 8, 3, WIND[1] * 8), 3 * f.k, 4, 0.08); } } }
      // ---- the invasion zone's hazards, where the simulation has them
      for (const s of shells) { const st = shellAt(s.o, rt), o = s.o, inRace = race && race.state === 'racing';
        s.it.visible = inRace && st.state === 1; if (s.it.visible) { const pulse = 0.55 + 0.45 * st.k; /* V31: swells steadily (it pulsed ever faster, a flicker) */ s.it.intensity = 2 + 5 * st.k * pulse; s.it.scale = o.r * (1.2 - 0.2 * st.k);
          if (st.k > 0.35 && o.strafe == null) { const c = frame(o.i, o.x, o.y, 0, new Vec3()); beam(c.clone().add(v3(0, 900, 0)), c, 0.25, [1, 0.1, 0.05, 1], 0.5 + 0.5 * st.k); } // V22: a strafing run's impacts come from the fighter (frontair.js)
          if (st.k > 0.86 && fx && o.strafe == null) { const c = frame(o.i, o.x, o.y, 0, new Vec3()), k = (st.k - 0.86) / 0.14; fx.spawn(c.x, c.y + 260 * (1 - k), c.z, 0, -600, 0, 0.05, 1.2, 0.6, 4, 2.4, 1, 1, true, 0, 0.06); } }
        if (inRace && st.state === 2) { const c = frame(o.i, o.x, o.y, 0, new Vec3()); fireball(c, st.rad, st.k, 1.4);
          const cyc = Math.floor((rt + o.phase) / o.period); if (cyc !== s.lastCycle) { s.lastCycle = cyc; if (fx) { fx.explosion(c, null, 3); fx.burst(c, 14, 14, 3.5, 5, [0.13, 0.11, 0.09, 0.8], { add: false, drag: 0.8, s1: 16, vel: v3(0, 8, 0) }); } sfx.push({ kind: 'blast', pos: c.clone(), k: 1 }); } } }
      for (const w of wrecks) { const o = w.o, st = race && race.state === 'racing' ? wreckAt(t, o, rt) : { state: 0 };
        if (st.state === 1) { frame(o.i, o.x, st.y, 0, w.it.pos); w.it.visible = !(o.crash && st.y > t.h[o.i] + 9); /* V22: a crashing fighter's wreckage shows as it breaks up, before it reaches the corridor (frontair.js) */ w.it.quat.setAxisAngle(0.6, 0.48, 0.64, rt * 2.2 + o.i);
          if (fx && R() < 0.8) { fx.spawn(w.it.pos.x, w.it.pos.y + 2, w.it.pos.z, (R() - 0.5) * 3, 10, (R() - 0.5) * 3, 0.35, 3, 1, 3, 1.4, 0.4, 1, true); fx.spawn(w.it.pos.x, w.it.pos.y + 4, w.it.pos.z, 0, 12, 0, 2.5, 3, 10, 0.07, 0.065, 0.06, 0.6, false, 0.5); } }
        else w.it.visible = false;
        if (st.state === 2) { const c = frame(o.i, o.x, st.y, 0, new Vec3()); fireball(c, st.rad, st.k, 1.3); const cyc = Math.floor((rt + o.phase) / o.period); if (cyc !== w.last) { w.last = cyc; if (fx) fx.explosion(c, null, 2.5); sfx.push({ kind: 'blast', pos: c.clone(), k: 0.8 }); } } }
      for (const d of drops) { const o = d.o, st = race && race.state === 'racing' ? dropAt(t, o, rt) : { state: 0, y: t.h[o.i] + FRONT.dropTop };
        d.it.visible = st.state !== 0 || false; frame(o.i, o.x, st.y, 0, d.it.pos);
        if (fx && st.state !== 0 && st.state !== 2 && R() < 0.7) for (const p of o.parts) { const e = frame(o.i, o.x, st.y - p.r * 0.85, p.z, new Vec3()); fx.spawn(e.x, e.y, e.z, 0, -40, 0, 0.3, 1.6, 0.4, 2.6, 1.2, 0.4, 1, true, 1); }
        if (fx && st.state !== 0 && st.y < -t.h[o.i] + 14 && st.state !== 2 && R() < 0.5) { const g = frame(o.i, o.x + (R() - 0.5) * 20, -t.h[o.i], (R() - 0.5) * 30, new Vec3()); fx.spawn(g.x, g.y + 1, g.z, (R() - 0.5) * 20, 2, (R() - 0.5) * 20, 1.6, 3, 9, 0.3, 0.26, 0.2, 0.5, false, 1.2); } }
      for (const dr of drones) { const p = P(t, dr.lane.i, t.trafficCarX(dr.lane, dr.k, rt), dr.lane.y); dr.it.pos.copy(p); }
      for (const l of laserG) l.it.visible = !!race && race.laserActive(l.g, race.time);
      air.update(dt, time, rt, fx, cam, race, sfx);
      for (const tr of troops) { const c = tr.tr.c, a = tr.a, u = ((time * tr.sp + tr.off) % 60); tr.it.pos.set(c.x + Math.cos(a) * (12 + u), 0, c.z + Math.sin(a) * (12 + u)); tr.it.pos.y = W.gridH(tr.it.pos.x, tr.it.pos.z); tr.it.quat.setAxisAngle(0, 1, 0, Math.atan2(Math.cos(a), Math.sin(a))); }
      void tq; void Z; void me; void UPQ;
    } };
}
