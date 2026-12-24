// GALACTIC RUSH V20 — the structures of Frontline (frontline.js builds the ground, the light and the sky; frontbattle.js
// the battle overhead and the invasion zone's hazards):
//   Bastion, the forward base round the start: its runway with edge lights, hangars, the control tower, barracks, fuel
//     tanks (two of them burning), anti-aircraft positions, a radar, fighters parked on the aprons, rows of blast walls;
//   the great defensive wall across the plain, its towers and the breach blown in it, rubble at its foot;
//   no man's land: tank traps, burnt-out vehicles, the wrecks of downed fighters;
//   the landing zone: the invaders' dropships landed beside the course, their troops marching out;
//   the crash site: a capital ship broken in two, lying across the course, its keel beams still bridging the break;
//   Gun Ridge: the defenders' giant guns on the crest, bunkers;
//   the citadel: its bastion walls, the shield generator, the ion cannon, the command bunker;
//   the river valley: the ruined bridge;
//   the course's obstacles, each drawn exactly where it collides (src/sim/tracks-v20.js).
// Big structures near the course are built in small pieces and every piece that would reach into the corridor is left
// out (the breach in the wall, the hull torn open at the break): nothing solid stands in the corridor but the obstacles.
import { Vec3, Quat } from '../../math.js';
import { Geo } from '../geo.js';
import { P, v3 } from './common.js';
import { fbm2 } from './v9kit.js';
import { icosphere } from './v10kit.js';
import { rockTube } from './edenkit.js';

const UPQ = new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2); // local Z (cylinders, lathes) to world up
const yawQ = a => new Quat().setAxisAngle(0, 1, 0, a);
const axisQ = (v, a) => { const l = Math.hypot(v.x, v.y, v.z) || 1; return new Quat().setAxisAngle(v.x / l, v.y / l, v.z / l, a); };

export function buildFrontParts(gfx, t, W, items) {
  const { okS, R, at } = W, N = t.N, G = (x, z) => W.gridH(x, z);
  const st = new Geo(), lit = new Geo(), steel = new Geo(), obs = new Geo(), lamps = new Geo();
  const ST = (g, kind, metal = 0, rough = 0.7, gy = 0) => { g.M = [metal, rough, kind, gy]; return g; };
  const tube = (g, a, b, r, col, sides = 8) => rockTube(g, [a, b], [r, r], [0, 0], sides, 1, col);
  const vcyl = (g, x, y0, z, h, r0, r1, col, seg = 16) => { g.at(x, y0 + h / 2, z, UPQ).cyl(r0, r1, h, seg, col); };
  // a point beside the course: lateral offset (along the horizontal binormal) and distance along it, on the ground
  const beside = (i, lat, along = 0) => { const p = t.pos[i], B = t.bin[i], bl = Math.hypot(B.x, B.z), T = t.tan[i], tl = Math.hypot(T.x, T.z), x = p.x + B.x / bl * lat + T.x / tl * along, z = p.z + B.z / bl * lat + T.z / tl * along; return v3(x, G(x, z), z); };
  const headingQ = i => yawQ(Math.atan2(t.tan[i].x, t.tan[i].z)); // local z along the course (in plan)
  // a box standing on the ground at c (its footprint sx by sz, rotated q), only if clear of the corridor; returns its top
  const block = (g, c, q, sx, h, sz, col, kind = 3, metal = 0, rough = 0.8, m = 3) => {
    if (!okS(v3(c.x, c.y + h / 2, c.z), Math.hypot(sx, h, sz) / 2, m)) return null;
    ST(g, kind, metal, rough, c.y).at(c.x, c.y + h / 2, c.z, q).box(sx, h, sz, col); return c.y + h; };
  W.fires = []; W.plumes = []; W.aa = []; W.guns = []; W.troops = []; W.counts = {};
  const fire = (p, k = 1) => { W.fires.push({ p: p.clone(), k }); }, plume = (p, r, h, k = 1, dark = 0.1) => { W.plumes.push({ p: p.clone(), r, h, k, dark }); };

  // ---------------------------------------------------------------- Bastion, the forward base
  { const S = at('start'), F = at('final'), B0 = at('base'), i0 = S[Math.floor(S.length * 0.4)], q = headingQ(i0);
    // runway edge lights and centre marks along the start straight and the end of the home stretch (on the ground,
    // just under the corridor's floor)
    for (const i of [...F.slice(-60), ...S, ...B0.slice(0, 30)]) { if (i % 3) continue;
      for (const s of [-1, 1]) { const c = beside(i, s * 30); ST(lit, 4).at(c.x, c.y + 0.15, c.z).box(0.5, 0.3, 0.5, [1, 0.85, 0.6, 2.5]); }
      if (i % 9 === 0) { const c = beside(i, 0); ST(st, 3, 0, 0.6, c.y).at(c.x, c.y + 0.05, c.z, headingQ(i)).box(1.2, 0.1, 18, [0.85, 0.85, 0.8, 0]); } }
    // the base's buildings beside the runway (both sides, outside the corridor and the aprons' taxi lanes)
    const ok = (c, r) => okS(c, r, 6);
    // hangars: corrugated halls with vaulted roofs, doors toward the runway
    let hangars = 0; for (let k = 0; k < 4; k++) { const i = S[Math.min(S.length - 1, 8 + k * 16)], side = k % 2 ? -1 : 1, c = beside(i, side * 118), hq = headingQ(i), w = 56, d = 44, wh = 14, rise = 8;
      if (!ok(v3(c.x, c.y + 12, c.z), 42)) continue;
      ST(st, 2, 0.7, 0.45, c.y).at(c.x, c.y + wh / 2, c.z, hq).box(d, wh, w, [0.5, 0.52, 0.48, 0]);
      ST(st, 2, 0.7, 0.4, c.y).at(c.x, c.y + wh, c.z, hq).lathe([[0.001, -w / 2], [1, -w / 2], [1, w / 2], [0.001, w / 2]], 24, [0.46, 0.48, 0.44, 0], d / 2, rise, 0, Math.PI);
      const door = beside(i, side * (118 - d / 2 - 0.2)); ST(st, 3, 0.6, 0.5, c.y).at(door.x, c.y + 6.5, door.z, hq).box(0.3, 13, w * 0.75, [0.22, 0.24, 0.23, 0]);
      ST(lit, 4).at(door.x, c.y + 13.6, door.z, hq).box(0.4, 0.4, w * 0.78, [1, 0.8, 0.55, 2]); hangars++; }
    // the control tower
    { const i = S[Math.floor(S.length * 0.75)], c = beside(i, -92); if (ok(v3(c.x, c.y + 25, c.z), 16)) { ST(st, 3, 0, 0.85); vcyl(st, c.x, c.y, c.z, 34, 5, 4, [0.55, 0.54, 0.5, 0], 12);
      ST(st, 1, 0.3, 0.1, c.y); vcyl(st, c.x, c.y + 34, c.z, 6, 8, 9.5, [0.3, 0.35, 0.38, 0], 12); ST(st, 3, 0.6, 0.5); vcyl(st, c.x, c.y + 40, c.z, 1.2, 10, 7, [0.4, 0.4, 0.4, 0], 12);
      tube(steel, v3(c.x, c.y + 41, c.z), v3(c.x, c.y + 52, c.z), 0.25, [0.7, 0.7, 0.7, 0], 5); lamps.M = [0, 0.3, 1, 0]; lamps.at(c.x, c.y + 52.4, c.z).sphere(0.6, 6, 4, [1, 0.1, 0.05, 8]); W.tower = c; } }
    // barracks and offices: low blocks with ribbon windows, plant on the roofs
    for (let k = 0; k < 10; k++) { const i = [...S, ...B0][Math.floor(R() * (S.length + B0.length))], side = R() < 0.5 ? -1 : 1, c = beside(i, side * (150 + R() * 70), (R() - 0.5) * 40), hq = headingQ(i).multiply(yawQ(R() < 0.5 ? 0 : Math.PI / 2));
      const h = 4.2 * (1 + Math.floor(R() * 3)) + 0.6, top = block(st, c, hq, 18 + R() * 16, h, 12 + R() * 10, [0.58, 0.56, 0.5, 0], 1, 0.3, 0.6, 6); if (top) { ST(st, 3, 0.6, 0.5, c.y).at(c.x, top + 1.2, c.z, hq).box(4, 2.4, 3, [0.5, 0.5, 0.48, 0]); } }
    // fuel tanks (two burning), a radar
    for (let k = 0; k < 5; k++) { const i = B0[Math.min(B0.length - 1, 10 + k * 14)], c = beside(i, (k % 2 ? -1 : 1) * (170 + R() * 30)), r = 9 + R() * 3, h = 14 + R() * 6;
      if (!ok(v3(c.x, c.y + h / 2, c.z), Math.max(r, h) + 2)) continue; ST(st, 3, 0.4, 0.4); vcyl(st, c.x, c.y, c.z, h, r, r, k < 2 ? [0.12, 0.11, 0.1, 0] : [0.78, 0.78, 0.74, 0], 20);
      st.at(c.x, c.y + h, c.z, UPQ).cyl(r, r * 0.5, 2.5, 20, k < 2 ? [0.1, 0.09, 0.08, 0] : [0.74, 0.74, 0.7, 0]);
      if (k < 2) { fire(v3(c.x, c.y + h + 2, c.z), 1.6); plume(v3(c.x, c.y + h + 2, c.z), 14, 420, 1, 0.07); } }
    { const i = B0[B0.length - 20], c = beside(i, 140); if (ok(v3(c.x, c.y + 20, c.z), 14)) { ST(st, 3, 0.6, 0.5); vcyl(st, c.x, c.y, c.z, 18, 3, 2.4, [0.5, 0.5, 0.48, 0], 10); W.radar = v3(c.x, c.y + 19, c.z); } }
    // anti-aircraft positions: a ring of concrete round a gun with four barrels raised to the sky
    for (let k = 0; k < 6; k++) { const ids = [...F.slice(-80), ...S, ...B0], i = ids[Math.floor((k + 0.5) / 6 * ids.length)], c = beside(i, (k % 2 ? -1 : 1) * (70 + R() * 20));
      if (!ok(v3(c.x, c.y + 4, c.z), 12)) continue; ST(st, 3, 0, 0.9); vcyl(st, c.x, c.y, c.z, 1.6, 9, 8.5, [0.45, 0.44, 0.4, 0], 20);
      ST(st, 3, 0.6, 0.5); vcyl(st, c.x, c.y + 1.6, c.z, 2.4, 3.2, 2.8, [0.32, 0.34, 0.3, 0], 12); const yaw = R() * 6.28, el = 0.9, dir = v3(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el));
      for (let b = 0; b < 4; b++) { const o = v3(Math.cos(yaw) * (b - 1.5) * 0.7, 0, -Math.sin(yaw) * (b - 1.5) * 0.7), a = v3(c.x, c.y + 4.4, c.z).add(o); tube(steel, a, a.clone().addScaled(dir, 7), 0.18, [0.2, 0.2, 0.2, 0], 6); }
      W.aa.push({ p: v3(c.x, c.y + 4.4, c.z), dir }); }
    // fighters parked on the aprons (some of them hit and burning), rows of blast walls along the aprons' edges
    for (let k = 0; k < 8; k++) { const i = S[Math.floor(R() * S.length)], side = R() < 0.5 ? -1 : 1, c = beside(i, side * (52 + R() * 30)), hq = headingQ(i).multiply(yawQ(side * (1.2 + R() * 0.6)));
      if (!ok(v3(c.x, c.y + 2, c.z), 9)) continue; const burnt = k < 2, col = burnt ? [0.08, 0.07, 0.07, 0] : [0.42, 0.45, 0.42, 0];
      ST(st, 3, 0.5, 0.45, c.y).at(c.x, c.y + 1.6, c.z, hq).lathe([[0.1, -7], [0.9, -5], [1.1, 2], [0.7, 6], [0.1, 7.5]], 12, col);
      const wq = hq; st.at(c.x, c.y + 1.4, c.z, wq).box(11, 0.3, 4.5, col); st.at(c.x, c.y + 2.6, c.z, wq).box(0.3, 2.4, 2.6, col);
      if (burnt) { fire(v3(c.x, c.y + 2.5, c.z), 0.8); plume(v3(c.x, c.y + 3, c.z), 5, 160, 0.6, 0.08); } }
    let tw = 0; for (const i of [...S, ...B0]) { if (i % 4) continue; for (const s of [-1, 1]) { const c = beside(i, s * 44); if (block(st, c, headingQ(i), 1.0, 3.6, 3.2, [0.56, 0.55, 0.5, 0], 3, 0, 0.9, 3)) tw++; } }
    W.counts.hangars = hangars; W.counts.blastWalls = tw; }

  // ---------------------------------------------------------------- the great wall and its breach
  { const B = at('breach'), im = B[Math.floor(B.length * 0.5)], p = t.pos[im], T = v3(t.tan[im].x, 0, t.tan[im].z).normalize(), Ax = v3(-T.z, 0, T.x), q = yawQ(Math.atan2(Ax.x, Ax.z));
    const WH = 52, WD = 24, SEG = 10; let kept = 0, left = 0;
    for (let s = -1500; s <= 1500; s += SEG) { const c0 = v3(p.x + Ax.x * s, 0, p.z + Ax.z * s); c0.y = Math.min(G(c0.x, c0.z), G(c0.x + T.x * WD / 2, c0.z + T.z * WD / 2), G(c0.x - T.x * WD / 2, c0.z - T.z * WD / 2)) - 2;
      const tower = Math.abs(((s % 240) + 240) % 240) < SEG && Math.abs(s) > 100, h = (tower ? WH + 16 : WH) + 2, dep = tower ? WD + 14 : WD, wid = tower ? SEG + 14 : SEG + 0.05;
      // the breach: within reach of the corridor the wall is broken down: a stub where it clears, nothing where it would not
      const dC = Math.abs(s); if (dC < 150) { const broken = smooth01((dC - 40) / 110); const hh = 6 + (h - 6) * broken * (0.6 + 0.4 * R());
        if (okS(v3(c0.x, c0.y + hh / 2, c0.z), Math.hypot(wid, hh, dep) / 2, 4 + R() * 6)) { ST(st, 3, 0, 0.92, c0.y).at(c0.x, c0.y + hh / 2, c0.z, q).box(wid, hh, dep, [0.5, 0.49, 0.45, 0]); kept++; if (R() < 0.3) fire(v3(c0.x, c0.y + hh, c0.z), 0.7); } else left++; continue; }
      if (!okS(v3(c0.x, c0.y + h / 2, c0.z), Math.hypot(wid, h, dep) / 2, 4)) { left++; continue; }
      ST(st, 3, 0, 0.92, c0.y).at(c0.x, c0.y + h / 2, c0.z, q).box(wid, h, dep, [0.52 + 0.04 * fbm2(s / 60, 1, 5, 2), 0.5, 0.46, 0]); kept++;
      if (!tower && ((s / SEG) % 2 === 0)) for (const e of [-1, 1]) { const b = v3(c0.x + T.x * e * (dep / 2 - 0.6), c0.y + h + 1.2, c0.z + T.z * e * (dep / 2 - 0.6)); ST(st, 3, 0, 0.9, c0.y).at(b.x, b.y, b.z, q).box(SEG * 0.5, 2.4, 1.2, [0.48, 0.47, 0.43, 0]); }
      if (tower) { const top = v3(c0.x, c0.y + h, c0.z); ST(st, 3, 0.6, 0.5); vcyl(st, top.x, top.y, top.z, 4, 7, 6, [0.32, 0.33, 0.3, 0], 12);
        const dir = v3(T.x * 0.6, 0.55, T.z * 0.6).normalize(); for (const e of [-1, 1]) tube(steel, v3(top.x + Ax.x * e * 1.2, top.y + 3, top.z + Ax.z * e * 1.2), v3(top.x + Ax.x * e * 1.2 + dir.x * 14, top.y + 3 + dir.y * 14, top.z + Ax.z * e * 1.2 + dir.z * 14), 0.5, [0.2, 0.2, 0.2, 0], 8); } }
    // rubble at the breach's foot, beside the course and under its floor
    let rub = 0; for (let k = 0; k < 140; k++) { const s = (R() - 0.5) * 300, o = (R() - 0.5) * 90, c = v3(p.x + Ax.x * s + T.x * o, 0, p.z + Ax.z * s + T.z * o), r = 1.2 + Math.pow(R(), 2) * 5; c.y = G(c.x, c.z) + r * 0.3;
      if (!okS(c, r * 1.3, 1.5)) continue; ST(st, 3, 0, 0.95, c.y).at(c.x, c.y, c.z, axisQ(v3(R() - 0.5, R() - 0.5, R() - 0.5), R() * 3)).box(r * 1.6, r, r * 1.2, [0.45, 0.43, 0.4, 0]); rub++; }
    plume(v3(p.x + Ax.x * 90, G(p.x, p.z) + 20, p.z + Ax.z * 90), 22, 600, 1.2, 0.06); plume(v3(p.x - Ax.x * 110, G(p.x, p.z) + 30, p.z - Ax.z * 110), 16, 480, 0.9, 0.08);
    W.wall = { p: v3(p.x, 0, p.z), axis: Ax }; W.counts.wall = kept; W.counts.wallLeftOut = left; W.counts.rubble = rub; }

  // ---------------------------------------------------------------- no man's land: tank traps, burnt-out vehicles, wrecks
  { const nm = at('nomans'); let traps = 0, veh = 0;
    for (let k = 0; k < 700 && traps < 220; k++) { const i = nm[Math.floor(R() * nm.length)], c = beside(i, (R() < 0.5 ? -1 : 1) * (34 + Math.pow(R(), 0.8) * 300), (R() - 0.5) * 30);
      if (!okS(v3(c.x, c.y + 1, c.z), 2.4, 2)) continue; const q0 = yawQ(R() * 3);
      for (let b = 0; b < 3; b++) { const ax = [v3(1, 0, 0), v3(0, 0, 1), v3(0, 1, 0)][b], q1 = q0.clone().multiply(new Quat().setAxisAngle(ax, 0.8)); ST(st, 3, 0.7, 0.6, c.y).at(c.x, c.y + 1, c.z, q1).box(0.35, 3.2, 0.35, [0.25, 0.16, 0.1, 0]); } traps++; }
    for (let k = 0; k < 200 && veh < 26; k++) { const i = nm[Math.floor(R() * nm.length)], c = beside(i, (R() < 0.5 ? -1 : 1) * (40 + Math.pow(R(), 0.8) * 350)), q0 = yawQ(R() * 6.28);
      if (!okS(v3(c.x, c.y + 2, c.z), 6, 2)) continue; const col = [0.07 + R() * 0.04, 0.065, 0.06, 0];
      ST(st, 3, 0.6, 0.7, c.y).at(c.x, c.y + 1.1, c.z, q0).box(3.8, 1.6, 7.5, col); st.at(c.x, c.y + 2.3, c.z, q0.clone().multiply(yawQ(R() - 0.5))).box(2.6, 1, 3, col);
      if (R() < 0.45) { fire(v3(c.x, c.y + 2.6, c.z), 0.6); if (R() < 0.5) plume(v3(c.x, c.y + 3, c.z), 4, 140, 0.5, 0.06); } veh++; }
    W.counts.tankTraps = traps; W.counts.vehicles = veh; }

  // ---------------------------------------------------------------- ruins: villages shelled to rubble in no man's land
  // and along the river; each house a shell of broken walls (missing stretches, jagged tops), its floors fallen in
  { let houses = 0; const sites = [['nomans', 0.25, 1, 170], ['nomans', 0.58, -1, 200], ['nomans', 0.82, -1, 150], ['descent', 0.85, 1, 160], ['lz', 0.7, -1, 260]];
    for (const [tag, f, side, dist] of sites) { const ids = at(tag), i = ids[Math.floor(f * ids.length)], c0 = beside(i, side * dist), q0 = headingQ(i).multiply(yawQ(R() * 0.5));
      for (let k = 0; k < 14; k++) { const ox = (R() - 0.5) * 140, oz = (R() - 0.5) * 140, c = v3(c0.x + ox, 0, c0.z + oz); c.y = G(c.x, c.z) - 0.3; const qh = q0.clone().multiply(yawQ((R() < 0.5 ? 0 : Math.PI / 2) + (R() - 0.5) * 0.2));
        const wx = 9 + R() * 8, wz = 8 + R() * 6, floors = 1 + Math.floor(R() * 3), H0 = floors * 3.4, brick = R() < 0.4, col = brick ? [0.42, 0.26, 0.19, 0] : [0.52, 0.48, 0.41, 0], dark = 0.55 + 0.45 * R();
        if (!okS(v3(c.x, c.y + H0 / 2, c.z), Math.hypot(wx, H0, wz) / 2 + 2, 3)) continue;
        const ex = v3(1, 0, 0).applyQuat(qh), ez = v3(0, 0, 1).applyQuat(qh);
        for (const [L, ax, n, off] of [[wx, ex, ez, wz / 2], [wx, ex, ez, -wz / 2], [wz, ez, ex, wx / 2], [wz, ez, ex, -wx / 2]]) {
          for (let s0 = -L / 2; s0 < L / 2 - 0.1; s0 += 1.6) { if (R() < 0.18) continue; const hh = H0 * (0.25 + 0.75 * Math.pow(R(), 0.6)) * (R() < 0.12 ? 0.3 : 1), sc = v3(c.x + ax.x * (s0 + 0.8) + n.x * off, c.y, c.z + ax.z * (s0 + 0.8) + n.z * off);
            const qq = yawQ(Math.atan2(ax.x, ax.z)); ST(st, 3, 0, 0.95, c.y).at(sc.x, c.y + hh / 2, sc.z, qq).box(0.45, hh, 1.62, [col[0] * dark, col[1] * dark, col[2] * dark, 0]); } }
        if (R() < 0.5) { const fh = c.y + 3.4 * (0.4 + R() * 0.6); ST(st, 3, 0, 0.95, c.y).at(c.x, fh, c.z, qh.clone().multiply(new Quat().setAxisAngle(1, 0, 0, (R() - 0.5) * 0.5))).box(wx * 0.8, 0.3, wz * 0.6, [0.4 * dark, 0.38 * dark, 0.34 * dark, 0]); }
        for (let r = 0; r < 5; r++) { const rc = v3(c.x + (R() - 0.5) * wx, 0, c.z + (R() - 0.5) * wz); rc.y = G(rc.x, rc.z); const rs = 0.6 + R() * 1.6; ST(st, 3, 0, 0.95, rc.y).at(rc.x, rc.y + rs * 0.3, rc.z, axisQ(v3(R() - 0.5, 1, R() - 0.5), R() * 6)).box(rs * 1.5, rs * 0.7, rs, [col[0] * dark * 0.9, col[1] * dark * 0.9, col[2] * dark * 0.9, 0]); }
        if (R() < 0.25) { fire(v3(c.x, c.y + 1.5, c.z), 0.7); if (R() < 0.4) plume(v3(c.x, c.y + 3, c.z), 5, 200, 0.6, 0.07); }
        houses++; }
      // a church tower's stump in the middle of each village
      { const c = c0.clone(); c.y = G(c.x, c.z) - 0.5; if (okS(v3(c.x, c.y + 12, c.z), 10, 4)) { ST(st, 3, 0, 0.95, c.y).at(c.x, c.y + 11, c.z, q0).box(6, 22, 6, [0.5, 0.47, 0.42, 0]); ST(st, 3, 0, 0.95, c.y).at(c.x + 1, c.y + 23, c.z, q0.clone().multiply(new Quat().setAxisAngle(0, 0, 1, 0.3))).box(4, 4, 6.2, [0.48, 0.45, 0.4, 0]); } } }
    W.counts.ruins = houses; }

  // ---------------------------------------------------------------- the landing zone: landed dropships, troops marching out
  { const lz = at('lz'); let landed = 0;
    for (let k = 0; k < 40 && landed < 5; k++) { const i = lz[Math.floor(R() * lz.length)], side = R() < 0.5 ? -1 : 1, c = beside(i, side * (70 + R() * 120)), q0 = headingQ(i).multiply(yawQ(R() * 0.8 - 0.4));
      if (!okS(v3(c.x, c.y + 8, c.z), 22, 6)) continue; c.y += 7.5;
      const prof = [[0.05, -16], [4.5, -14], [6.5, -9], [7.5, 0], [6.5, 9], [4.5, 14], [0.05, 16]];
      ST(st, 3, 0.7, 0.45, c.y).at(c.x, c.y, c.z, q0).lathe(prof, 18, [0.18, 0.14, 0.12, 0]);
      for (const e of [-1, 1]) { ST(st, 3, 0.7, 0.45, c.y).at(c.x, c.y - 4, c.z, q0.clone().multiply(yawQ(e * 0.6))).box(1, 8, 1, [0.15, 0.12, 0.1, 0]); }
      ST(lit, 4).at(c.x, c.y + 6.5, c.z, q0).box(0.5, 0.4, 10, [1, 0.25, 0.1, 3]);
      W.troops.push({ c: v3(c.x, c.y - 7.5, c.z), q: q0, side, out: Math.atan2(t.bin[i].z * side, t.bin[i].x * side) }); landed++; } // out: the heading away from the course
    W.counts.landedShips = landed; }

  // ---------------------------------------------------------------- the crash site: a capital ship broken in two
  { const Wk = at('wreck'), im = Wk[Math.floor(Wk.length * 0.5)], p = t.pos[im], T = v3(t.tan[im].x, 0, t.tan[im].z).normalize(), Ax = v3(-T.z, 0, T.x).applyQuat(yawQ(0.25)).normalize();
    const L = 800, HW = 70, HH = 46, gap = t.w[im] + 34; let pieces = 0, open = 0; const g0 = G(p.x, p.z);
    for (const e of [-1, 1]) { // each half: its hull in rings of plates along its axis, tilted and half buried, torn open at the break
      const tilt = e * 0.05;
      for (let s = gap; s < gap + L; s += 8) { const u = (s - gap) / L, taper = s > gap + L * 0.78 ? 1 - (s - gap - L * 0.78) / (L * 0.22) * 0.65 : 1, torn = smooth01((s - gap) / 60);
        const c = v3(p.x + Ax.x * s * e, g0 - 14 + s * 0.012 + Math.sin(u * 9) * 2, p.z + Ax.z * s * e);
        for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2, nx = Math.cos(a + tilt), ny = Math.sin(a + tilt); if (ny < -0.45) continue;
          if (s < gap + 70 && R() > torn * 0.85 + 0.15) { open++; continue; } // torn plates at the break
          const pc = v3(c.x + T.x * nx * HW * taper, c.y + ny * HH * taper + HH * 0.55, c.z + T.z * nx * HW * taper);
          if (!okS(pc, 9, 3)) { open++; continue; }
          const pq = yawQ(Math.atan2(Ax.x, Ax.z)).multiply(new Quat().setAxisAngle(0, 0, 1, a + tilt - Math.PI / 2)); // local y outward, z along the ship
          const dark = 0.75 + 0.35 * fbm2(s / 40, k, 3, 2) - (s < gap + 120 ? 0.35 * (1 - (s - gap) / 120) : 0);
          ST(st, 3, 0.65, 0.55, c.y).at(pc.x, pc.y, pc.z, pq).box(2 * Math.PI * HW * taper / 18 + 0.6, 2.2, 8.4, [0.2 * dark, 0.21 * dark, 0.22 * dark, 0]); pieces++; }
        // decks seen through the torn end
        if (s < gap + 80 && s % 16 === 0) for (const dy of [-10, 6, 22]) { const dc = v3(c.x, c.y + HH * 0.55 + dy, c.z); if (okS(dc, HW * 0.9, 3)) ST(st, 3, 0.6, 0.6, c.y).at(dc.x, dc.y, dc.z, yawQ(Math.atan2(Ax.x, Ax.z))).box(HW * 1.6, 0.8, 8, [0.14, 0.14, 0.15, 0]); }
        // engines at the stern, a bridge tower amidships
        if (s > gap + L - 8) for (let k = 0; k < 3; k++) { const ec = v3(c.x + Ax.x * e * 12 + T.x * (k - 1) * 34, c.y + HH * 0.5, c.z + Ax.z * e * 12 + T.z * (k - 1) * 34); ST(st, 3, 0.7, 0.4); st.at(ec.x, ec.y, ec.z, yawQ(Math.atan2(Ax.x, Ax.z))).cyl(14, 11, 24, 16, [0.12, 0.12, 0.13, 0]); }
        if (Math.abs(s - gap - L * 0.45) < 4) { const bc = v3(c.x, c.y + HH * 1.5, c.z); block(st, bc, yawQ(Math.atan2(Ax.x, Ax.z)), 40, 34, 26, [0.2, 0.21, 0.22, 0], 1, 0.4, 0.5, 6); }
        if (s < gap + 70 && s % 24 === 0) { fire(v3(c.x, c.y + HH * 0.5 + R() * HH, c.z), 1.2); }
      }
      plume(v3(p.x + Ax.x * (gap + 20) * e, g0 + 40, p.z + Ax.z * (gap + 20) * e), 28, 700, 1.3, 0.05); plume(v3(p.x + Ax.x * (gap + 400) * e, g0 + 60, p.z + Ax.z * (gap + 400) * e), 18, 500, 0.8, 0.07);
    }
    // the keel beams and stringers still bridging the break, above the corridor
    let beams = 0; for (let k = 0; k < 6; k++) { const o = (k - 2.5) * 22, y = t.pos[im].y + t.h[im] + 10 + R() * 26, a = v3(p.x - Ax.x * (gap + 20) + T.x * o, y, p.z - Ax.z * (gap + 20) + T.z * o), b = v3(p.x + Ax.x * (gap + 20) + T.x * o, y + (R() - 0.5) * 8, p.z + Ax.z * (gap + 20) + T.z * o);
      const mid = a.clone().add(b).scale(0.5); if (!okS(mid, 3, 4)) continue; ST(steel, 3); steel.M = [0.8, 0.5, 1, 0]; rockTube(steel, [a, mid.clone().add(v3(0, -6 - R() * 6, 0)), b], [2.6, 2.4, 2.6], [0, 0, 0], 10, k, [0.16, 0.15, 0.15, 0]); beams++; }
    // hull plates scattered round the site
    for (let k = 0; k < 160; k++) { const s = (R() - 0.5) * 700, o = (R() - 0.5) * 360, c = v3(p.x + Ax.x * s + T.x * o, 0, p.z + Ax.z * s + T.z * o); c.y = G(c.x, c.z) + 0.6;
      const sz = 2 + R() * 9; if (!okS(c, sz, 2)) continue; ST(st, 3, 0.65, 0.6, c.y).at(c.x, c.y, c.z, axisQ(v3(R() - 0.5, 1, R() - 0.5), R() * 6)).box(sz, 0.4, sz * (0.4 + R() * 0.8), [0.15, 0.15, 0.16, 0]); }
    W.crash = { p: v3(p.x, g0, p.z), axis: Ax, gap, L }; W.counts.hullPlates = pieces; W.counts.hullOpen = open; W.counts.keelBeams = beams; }

  // ---------------------------------------------------------------- Gun Ridge: the giant guns on the crest, bunkers
  { const rd = at('ridge'); let guns = 0;
    for (const [f, side] of [[0.12, 1], [0.38, -1], [0.58, 1], [0.86, -1]]) { const i = rd[Math.floor(f * rd.length)], c = beside(i, side * (110 + R() * 30)), yaw = Math.atan2(t.tan[i].x, t.tan[i].z) + side * 1.2 + (R() - 0.5) * 0.4;
      if (!okS(v3(c.x, c.y + 20, c.z), 40, 6)) continue; c.y -= 1;
      ST(st, 3, 0, 0.9); vcyl(st, c.x, c.y, c.z, 9, 24, 22, [0.42, 0.41, 0.38, 0], 28);
      ST(st, 3, 0.6, 0.5, c.y).at(c.x, c.y + 16, c.z, yawQ(yaw)).box(26, 13, 30, [0.36, 0.37, 0.33, 0]);
      const el = 0.62, dir = v3(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el)), sideV = v3(Math.cos(yaw), 0, -Math.sin(yaw)), mz = [];
      for (const e of [-1, 1]) { const a = v3(c.x + sideV.x * e * 5, c.y + 18, c.z + sideV.z * e * 5).addScaled(dir, 8), b = a.clone().addScaled(dir, 74); if (!okS(b, 3, 4) || !okS(a.clone().add(b).scale(0.5), 3, 4)) continue;
        steel.M = [0.8, 0.45, 1, 0]; rockTube(steel, [a, b], [2.4, 1.8], [0, 0], 14, e, [0.24, 0.25, 0.23, 0]); mz.push(b); }
      W.guns.push({ muzzles: mz, dir, base: v3(c.x, c.y + 20, c.z), phase: R() * 9 }); guns++; }
    for (let k = 0; k < 10; k++) { const i = rd[Math.floor(R() * rd.length)], c = beside(i, (R() < 0.5 ? -1 : 1) * (45 + R() * 90)), q0 = headingQ(i).multiply(yawQ(R()));
      const top = block(st, v3(c.x, c.y - 1, c.z), q0, 14 + R() * 8, 4.5, 10 + R() * 6, [0.44, 0.43, 0.39, 0], 3, 0, 0.9, 4); if (top) ST(lit, 4).at(c.x, top - 1.6, c.z, q0).box(8, 0.35, 0.2, [1, 0.7, 0.35, 1.2]); }
    W.counts.guns = guns; }

  // ---------------------------------------------------------------- the citadel: walls, the shield generator, the ion
  // cannon, the command bunker
  { const ci = at('citadel'), C = W.citadelC, cy = W.ground(C.x, C.z); let walls = 0;
    // bastion walls in a ring round the citadel's heart (where they clear the corridor)
    for (let k = 0; k < 220; k++) { const a = k / 220 * Math.PI * 2, rr = 330 + 40 * Math.sin(a * 5), c = v3(C.x + Math.cos(a) * rr, 0, C.z + Math.sin(a) * rr); c.y = W.ground(c.x, c.z) - 2;
      if (block(st, c, yawQ(-a), 10.5, 24, 14, [0.4, 0.4, 0.37, 0], 3, 0, 0.92, 5)) walls++; }
    // the shield generator at the heart: a tower carrying the emitter ring; the ion cannon; the command bunker
    let gp = null; for (let k = 0; k < 48 && !gp; k++) { const a = k * 2.4, rr = 120 + (k % 6) * 45, c = v3(C.x + Math.cos(a) * rr, 0, C.z + Math.sin(a) * rr); c.y = W.ground(c.x, c.z); if (okS(v3(c.x, c.y + 50, c.z), 40, 8)) gp = c; }
    if (gp) { ST(st, 3, 0.4, 0.6); vcyl(st, gp.x, gp.y, gp.z, 70, 14, 8, [0.38, 0.39, 0.4, 0], 20); steel.M = [0.8, 0.35, 1, 0];
      for (let r = 0; r < 3; r++) steel.at(gp.x, gp.y + 74 + r * 6, gp.z, UPQ).lathe([[16 + r * 3, -1], [18 + r * 3, 0], [16 + r * 3, 1]], 40, [0.5, 0.55, 0.6, 0]);
      ST(lit, 4); vcyl(lit, gp.x, gp.y + 70, gp.z, 22, 3, 3, [0.5, 0.8, 1.2, 4], 12); W.shieldGen = v3(gp.x, gp.y + 90, gp.z); }
    const ip = v3(C.x - 120, 0, C.z + 150); ip.y = W.ground(ip.x, ip.z);
    if (okS(v3(ip.x, ip.y + 60, ip.z), 50, 8)) { ST(st, 3, 0, 0.85); vcyl(st, ip.x, ip.y, ip.z, 12, 30, 26, [0.4, 0.4, 0.38, 0], 24); ST(st, 3, 0.6, 0.45); vcyl(st, ip.x, ip.y + 12, ip.z, 90, 9, 7, [0.32, 0.34, 0.36, 0], 20);
      steel.M = [0.85, 0.35, 1, 0]; for (let r = 0; r < 6; r++) steel.at(ip.x, ip.y + 30 + r * 12, ip.z, UPQ).lathe([[9, -1.5], [13, 0], [9, 1.5]], 32, [0.45, 0.48, 0.52, 0]);
      ST(lit, 4); for (let r = 0; r < 6; r++) lit.at(ip.x, ip.y + 30 + r * 12, ip.z, UPQ).lathe([[13.1, -0.4], [13.3, 0], [13.1, 0.4]], 32, [0.4, 0.75, 1.3, 3]);
      ST(st, 3, 0.6, 0.45); vcyl(st, ip.x, ip.y + 102, ip.z, 14, 12, 4, [0.3, 0.32, 0.34, 0], 20); W.ionCannon = v3(ip.x, ip.y + 118, ip.z); }
    { const bp = v3(C.x + 20, 0, C.z + 30); bp.y = W.ground(bp.x, bp.z); block(st, bp, yawQ(0.3), 60, 10, 40, [0.42, 0.42, 0.39, 0], 3, 0, 0.9, 6); }
    for (let k = 0; k < 8; k++) { const i = ci[Math.floor(R() * ci.length)], c = beside(i, (R() < 0.5 ? -1 : 1) * (60 + R() * 120)); block(st, c, headingQ(i), 16, 7 + R() * 10, 12, [0.46, 0.45, 0.41, 0], 1, 0.3, 0.6, 5); }
    W.counts.citadelWalls = walls; }

  // ---------------------------------------------------------------- the ruined bridge over the river (its span is an obstacle)
  { const ob = t.obstacles.find(o => o.kind === 'bridge'); if (ob) { const i = ob.i; for (const s of [-1, 1]) for (const d of [t.w[i] + 12, t.w[i] + 60]) { const c = beside(i, s * d), top = P(t, i, s * d, ob.y).y;
      if (okS(v3(c.x, (c.y + top) / 2, c.z), 6, 2)) { ST(st, 3, 0, 0.9); vcyl(st, c.x, c.y - 4, c.z, top - c.y + 4 - 2.2, 4, 4, [0.46, 0.45, 0.41, 0], 12); } } } }

  // ---------------------------------------------------------------- the obstacles, drawn where they collide
  const col = { gantry: [0.62, 0.55, 0.12, 0], aamast: [0.34, 0.36, 0.32, 0], pylon: [0.4, 0.38, 0.35, 0], beacon: [0.2, 0.2, 0.22, 0], strut: [0.16, 0.15, 0.15, 0], periscope: [0.36, 0.37, 0.33, 0], crane: [0.7, 0.5, 0.1, 0], gridpylon: [0.3, 0.33, 0.36, 0], bridge: [0.45, 0.44, 0.4, 0], flak: [0.34, 0.36, 0.32, 0] };
  for (const o of t.obstacles) { const i = o.i, h = t.h[i], w = t.w[i], c0 = col[o.kind] || [0.4, 0.4, 0.4, 0];
    if (o.type === 'vbeam') { // from the ground (below the floor) up through the corridor to above its ceiling
      const base = P(t, i, o.x, -h), gy = G(base.x, base.z), below = Math.max(1, base.y - gy + 1), up = t.nrm[i], pts = [], rad = [];
      for (let s = -h - below; s <= h + 14; s += 2) { pts.push(P(t, i, o.x, 0).addScaled(up, s)); rad.push(s > -h - 1.5 && s < h + 1.5 ? o.r * 0.99 : o.r * (s > h ? 0.8 : 1.15)); }
      obs.M = [0.7, 0.5, 1, 0]; rockTube(obs, pts, rad, pts.map(() => 0), 14, i, c0);
      const tp = pts[pts.length - 1]; lamps.M = [0, 0.3, 1, 0]; lamps.at(tp.x, tp.y + 1, tp.z).sphere(1, 8, 6, o.kind === 'beacon' ? [1, 0.25, 0.1, 9] : o.kind === 'gridpylon' ? [0.4, 0.8, 1.3, 7] : [1, 0.1, 0.05, 7]);
      if (o.kind === 'aamast' || o.kind === 'flak') { ST(st, 3, 0.6, 0.5); vcyl(st, tp.x, tp.y - 2, tp.z, 3, 5, 5, [0.3, 0.32, 0.28, 0], 12); W.aa.push({ p: v3(tp.x, tp.y + 2, tp.z), dir: v3(0.3, 0.9, 0.2).normalize() }); }
      if (o.kind === 'crane') { const a = v3(tp.x, tp.y - 1, tp.z), b = a.clone().add(v3(t.bin[i].x * -o.x * 1.5, 0, t.bin[i].z * -o.x * 1.5)); if (okS(b, 1.5, 2)) tube(steel, a, b, 0.8, c0, 8); }
      if (o.kind === 'gridpylon') { ST(lit, 4); for (let k = 0; k < 4; k++) { const q = P(t, i, o.x, -h + 3 + k * (2 * h - 6) / 3); lit.at(q.x, q.y, q.z, UPQ).cyl(o.r * 1.0, o.r * 1.0, 0.6, 16, [0.4, 0.8, 1.3, 3]); } } }
    else if (o.type === 'hbeam') { const pts = [], rad = [];
      for (let x = -w - 14; x <= w + 14.01; x += 2) { pts.push(P(t, i, x, o.y)); rad.push(Math.abs(x) < w + 1.5 ? o.r * 0.99 : o.r * 1.1); }
      obs.M = [0.6, 0.55, 1, 0]; rockTube(obs, pts, rad, pts.map(() => 0), 12, i, c0);
      for (const s of [-1, 1]) { const top = P(t, i, s * (w + 12), o.y), gy = G(top.x, top.z); if (okS(v3(top.x, (top.y + gy) / 2, top.z), 2, 1)) tube(obs, v3(top.x, gy - 1, top.z), top, o.r * 0.8, c0, 10); } }
    else if (o.type === 'sphere' && o.kind === 'dronewreck') { // a combat drone shot down: its ball hull scorched, buckled, still sparking
      const s = icosphere(3), ids = []; obs.M = [0.75, 0.5, 1, 0];
      for (const vv of s.v) { const d = v3(vv[0], vv[1], vv[2]).normalize(), dent = 1 - 0.035 * Math.max(0, fbm2(d.x * 3 + 5, d.y * 3 + d.z * 2, 9, 2) - 0.45) * 6, sc = 0.6 + 0.4 * fbm2(d.x * 4, d.z * 4 + d.y, 3, 2);
        ids.push(obs.raw(d.clone().scale(o.r * Math.max(0.97, dent)).add(o.base), d, [0.12 * sc, 0.11 * sc, 0.1 * sc, 0])); }
      for (const [a, b, c] of s.f) obs.tri(ids[a], ids[b], ids[c]);
      lamps.M = [0, 0.3, 1, 0]; const eye = o.base.clone().addScaled(t.bin[i], o.x > 0 ? -o.r * 0.99 : o.r * 0.99); lamps.at(eye.x, eye.y, eye.z).sphere(0.6, 6, 4, [1, 0.15, 0.05, 2]);
      fire(o.base.clone().add(v3(0, o.r * 0.6, 0)), 0.5); }
  }

  for (const [g, prog, tag, cast] of [[st, 'c19struct', 'structures', true], [lit, 'c19struct', 'structure lights', false], [steel, 'pbr', 'steel', true], [obs, 'pbr', 'obstacles', true], [lamps, 'pbr', 'lights', false]])
    if (g.i.length) items.push({ mesh: gfx.mesh(g.build()), prog, visible: true, cast, tag });

  // the radar's dish turning
  const radar = W.radar ? (() => { const dg = new Geo(); dg.M = [0.6, 0.4, 1, 0]; dg.at(0, 0, 0, new Quat().setAxisAngle(1, 0, 0, -0.3)).lathe([[0.1, -0.2], [4, 0.8], [6, 2], [6.2, 2.2]], 16, [0.6, 0.6, 0.58, 0]);
    const it = { mesh: gfx.mesh(dg.build()), prog: 'pbr', pos: W.radar.clone(), quat: new Quat(), scale: 1, visible: true, cast: true, tag: 'radar' }; items.push(it); return it; })() : null;
  return { update(dt, time) { if (radar) radar.quat.setAxisAngle(0, 1, 0, time * 0.8); } };
}

function smooth01(x) { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); }
