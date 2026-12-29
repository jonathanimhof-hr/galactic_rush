// GALACTIC RUSH V17 — Cryost's works: Frostgate Station on the ice shelf (habitat domes joined by tube corridors,
// modules on stilts in station orange with lit windows, a hangar, fuel tanks, a landing pad, a communications tower,
// wind turbines turning in the wind), the course's man-made obstacles drawn exactly where they collide (the fuel line
// bridge over the start straight, the antenna mast, the radar mast), and the route beacons that mark the course across
// the plateau in the blizzard. Every piece is checked against the racing corridor.
import { Vec3, Quat } from '../../math.js';
import { Geo, QX, QY } from '../geo.js';
import { P, v3 } from './common.js';
import { pipe, bar, lattice, qDir } from './v11kit.js';

const ORANGE = [0.72, 0.2, 0.06, 0], WHITE = [0.82, 0.83, 0.84, 0], GREY = [0.32, 0.33, 0.35, 0], DARK = [0.1, 0.11, 0.12, 0], STEEL = [0.55, 0.56, 0.58, 0];
const WIN = [1.0, 0.78, 0.5, 1], RED = [1, 0.08, 0.04, 1], AMBER = [1, 0.55, 0.1, 1];

export function buildCryoStation(gfx, W, items) {
  const { t, hAt, okS, rng: R } = W, g = new Geo(), lit = new Geo(), N = t.N, movers = [], blinks = [];
  const okBox = (c, sx, sy, sz, m = 4) => okS(c, Math.hypot(sx, sy, sz) / 2, m);
  const ground = (x, z) => Math.max(hAt(x, z), 0.2);
  // a module on stilts: a long box in station orange with a white roof, a row of lit windows on both long sides
  const module = (x, z, len, wid, hgt, yaw, col = ORANGE) => { const y0 = ground(x, z) + 2.6, c = v3(x, y0 + hgt / 2, z), q = QY(yaw);
    if (!okBox(c, len, hgt + 6, wid, 6)) return false;
    g.mat(0.2, 0.55, 1, 1).at(c.x, c.y, c.z, q).bbox(wid, hgt, len, 0.6, col); g.at(c.x, c.y + hgt / 2 + 0.25, c.z, q).bbox(wid + 0.4, 0.5, len + 0.4, 0.2, WHITE);
    for (const s of [-1, 1]) for (let k = 0; k < Math.floor(len / 3.2); k++) { const lz = -len / 2 + 1.8 + k * 3.2, off = v3(s * (wid / 2 + 0.05), 0.6, lz).applyQuat(q); lit.mat(0, 0.3, 3.2, 0).at(c.x + off.x, c.y + off.y, c.z + off.z, q).box(0.1, 1.2, 1.8, WIN); }
    for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) { const off = v3(sx * (wid / 2 - 0.8), 0, sz * (len / 2 - 1)).applyQuat(q); g.mat(0.6, 0.5, 1, 4).at(c.x + off.x, y0 - 1.6, c.z + off.z).box(0.5, 3.4, 0.5, GREY); }
    return true; };
  const dome = (x, z, r, col = WHITE) => { const y = ground(x, z); if (!okS(v3(x, y + r * 0.4, z), r, 6)) return false;
    g.mat(0.1, 0.45, 1, 1).at(x, y - r * 0.25, z).sphere(r, 28, 16, col); g.mat(0.5, 0.6, 1, 4).at(x, y + 0.6, z, QX(-90)).cyl(r * 1.04, r * 1.04, 1.4, 28, GREY);
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, p = v3(x + Math.cos(a) * r * 0.97, y + r * 0.22, z + Math.sin(a) * r * 0.97); lit.mat(0, 0.3, 3, 0).at(p.x, p.y, p.z, QY(-a * 180 / Math.PI + 90)).box(2.2, 1.1, 0.2, WIN); }
    blinks.push({ p: v3(x, y + r * 0.75 + 1, z), c: [3, 0.25, 0.1], ph: R() * 6 }); return true; };
  const tube = (a, b, r = 1.8) => { const ya = ground(a.x, a.z) + 2.5, yb = ground(b.x, b.z) + 2.5, A = v3(a.x, ya, a.z), B = v3(b.x, yb, b.z);
    if (!okS(new Vec3().lerpVectors(A, B, 0.5), A.dist(B) / 2 + r, 6)) return; g.mat(0.2, 0.5, 1, 1); pipe(g, A, B, r, WHITE, 12); };

  // ---------------------------------------------------------------- the station along the start and final straights
  const domes = [[-95, 60, 18], [-150, 165, 22], [-88, 262, 14], [-160, -40, 13]]; for (const [x, z, r] of domes) dome(x, z, r);
  tube(v3(-95, 0, 60), v3(-150, 0, 165)); tube(v3(-150, 0, 165), v3(-88, 0, 262)); tube(v3(-95, 0, 60), v3(-160, 0, -40));
  for (let k = 0; k < 6; k++) module(78 + (k % 2) * 34, -250 + k * 78, 26, 10, 7, (k % 2) * 4 - 2, k === 3 ? WHITE : ORANGE);
  module(-70, -190, 34, 12, 8, 90); module(-128, 330, 22, 9, 6, 20, WHITE);
  { // the hangar: an arched hall facing the course, its door lit
    const x = -125, z = -125, y = ground(x, z), L = 54, Wd = 36, Hh = 17; if (okS(v3(x, y + Hh / 2, z), Math.hypot(L, Wd) / 2, 6)) {
      g.mat(0.2, 0.55, 1, 1).at(x, y + Hh * 0.28, z).bbox(L, Hh * 0.56, Wd, 1.2, [0.62, 0.64, 0.66, 0]);
      g.mat(0.5, 0.5, 1, 4).at(x, y + Hh * 0.56, z, QY(90)).cyl(Wd / 2, Wd / 2, L, 24, GREY);
      lit.mat(0, 0.3, 2.2, 0).at(x + L / 2 + 0.1, y + Hh * 0.35, z).box(0.2, Hh * 0.6, Wd * 0.7, [0.9, 0.92, 1, 1]); } }
  { // fuel tanks behind the hangar
    for (let k = 0; k < 4; k++) { const x = -170 - (k % 2) * 16, z = -250 - Math.floor(k / 2) * 18, y = ground(x, z); if (!okS(v3(x, y + 6, z), 9, 6)) continue;
      g.mat(0.5, 0.45, 1, 4).at(x, y + 6, z, QX(-90)).cyl(6.5, 6.5, 12, 20, k % 2 ? WHITE : [0.6, 0.62, 0.6, 0]); g.at(x, y + 12.3, z).sphere(6.5, 20, 6, WHITE); } }
  { // the landing pad: a circle of lights on a deck
    const x = -125, z = 400, y = ground(x, z) + 0.6; if (okS(v3(x, y, z), 24, 6)) { g.mat(0.3, 0.7, 1, 4).at(x, y, z, QX(-90)).cyl(22, 22, 1.2, 32, DARK);
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; lit.mat(0, 0.3, 4, 0).at(x + Math.cos(a) * 20, y + 0.7, z + Math.sin(a) * 20).box(0.6, 0.3, 0.6, AMBER); blinks.push({ p: v3(x + Math.cos(a) * 20, y + 1, z + Math.sin(a) * 20), c: [2.4, 1.2, 0.3], ph: k * 0.4, s: 0.9 }); } } }
  { // the communications tower: a lattice with dishes and a red light
    const x = 112, z = 340, y = ground(x, z); if (okS(v3(x, y + 32, z), 34, 6)) { g.mat(0.7, 0.4, 1, 4); lattice(g, v3(x, y, z), 64, 7, [0.75, 0.2, 0.08, 0], 0.35, 5);
      for (const [hh, a] of [[38, 0.6], [48, 2.4]]) g.at(x + Math.cos(a) * 2.2, y + hh, z + Math.sin(a) * 2.2, QY(-a * 57.3)).lathe([[0.05, 0], [2.4, 0.6], [3, 1.4]], 18, WHITE);
      blinks.push({ p: v3(x, y + 65, z), c: [4, 0.3, 0.1], ph: 0 }); } }
  { // wind turbines, their rotors turning in the wind
    for (const [x, z] of [[205, -160], [232, 40], [214, 238], [-220, 470]]) { const y = ground(x, z), hh = 46; if (!okS(v3(x, y + hh / 2, z), 30, 6)) continue;
      g.mat(0.3, 0.5, 1, 4).at(x, y + hh / 2, z, QX(-90)).cyl(1.6, 1.0, hh, 14, WHITE); g.at(x, y + hh, z).bbox(2.4, 2.4, 6, 0.4, WHITE);
      const rg = new Geo(); rg.mat(0.2, 0.5, 1, 4); rg.at(0, 0, 0).sphere(1.3, 12, 8, WHITE);
      for (let b = 0; b < 3; b++) { const a = b / 3 * Math.PI * 2, q = new Quat().setAxisAngle(0, 0, 1, a); rg.at(Math.cos(a + Math.PI / 2) * 9, Math.sin(a + Math.PI / 2) * 9, 0.3, q).bbox(1.4, 18, 0.4, 0.2, b === 0 ? [0.8, 0.82, 0.84, 0] : WHITE); }
      const it = { mesh: gfx.mesh(rg.build()), prog: 'pbr', pos: v3(x, y + hh, z + 3.4), quat: new Quat(), visible: true, cast: true, tag: 'turbine' }; items.push(it); movers.push({ it, sp: 0.8 + R() * 0.4, a: R() * 6 });
      blinks.push({ p: v3(x, y + hh + 1.8, z), c: [3, 0.25, 0.1], ph: R() * 6 }); } }

  // ---------------------------------------------------------------- the course's man-made obstacles
  for (const o of t.obstacles) {
    const i = o.i, w = t.w[i], h = t.h[i];
    if (o.kind === 'gantry') { // a fuel line bridge: the pipe straight across the corridor (radius within 1 %), carried on two towers beside it
      g.mat(0.7, 0.35, 1, 4); pipe(g, P(t, i, -w - 10, o.y), P(t, i, w + 10, o.y), o.r * 0.99, [0.78, 0.62, 0.14, 0], 16);
      for (const s of [-1, 1]) { const top = P(t, i, s * (w + 13), o.y), y0 = ground(top.x, top.z) - 1; g.mat(0.2, 0.55, 1, 1).at(top.x, (y0 + top.y + 4) / 2, top.z).bbox(7, top.y + 4 - y0, 7, 0.5, ORANGE);
        for (let k = 0; k < 3; k++) lit.mat(0, 0.3, 3, 0).at(top.x, y0 + 6 + k * 7, top.z).box(7.1, 1, 2.2, WIN); blinks.push({ p: top.clone().add(v3(0, 4.5, 0)), c: [3, 0.25, 0.1], ph: s }); }
      for (const s of [-1, 1]) { const a = P(t, i, s * (w - 2), o.y + o.r * 0.99 + 0.02); lit.mat(0, 0.3, 4, 0).at(a.x, a.y, a.z).box(0.6, 0.3, 0.6, AMBER); } }
    else if (o.kind === 'mast' || o.kind === 'radar') { // a steel mast along the corridor's up axis (radius within 2 %), on a footing below the corridor, an antenna or a radar dish above it
      const up = t.nrm[i], base = P(t, i, o.x, 0), y0 = ground(base.x, base.z) - 1, s0 = Math.min((y0 - base.y) / up.y, -h - 2), top = base.clone().addScaled(up, h + (o.kind === 'radar' ? 10 : 22));
      g.mat(0.7, 0.4, 1, 4); pipe(g, base.clone().addScaled(up, s0), top, o.r * 0.99, o.kind === 'radar' ? WHITE : [0.75, 0.2, 0.08, 0], 18);
      g.at(base.x, y0 + 1, base.z, QX(-90)).cyl(o.r * 2.2, o.r * 2.2, 2.4, 18, GREY);
      if (o.kind === 'radar') { const q = new Quat().setAxisAngle(0, 1, 0, 0); const it = { mesh: gfx.mesh(new Geo().mat(0.3, 0.4, 1, 4).at(0, 0, 0, QX(-70)).lathe([[0.05, 0], [5.5, 1.4], [6.5, 2.6]], 28, WHITE).build()), prog: 'pbr', pos: top.clone().add(v3(0, 2.4, 0)), quat: q, visible: true, cast: true, tag: 'radar' }; items.push(it); movers.push({ it, sp: 0.9, a: 0, yaw: true }); }
      else { for (let k = 0; k < 4; k++) g.at(top.x, top.y + 2 + k * 3, top.z, QX(-90)).cyl(0.25, 0.25, 3, 8, STEEL); }
      blinks.push({ p: top.clone().add(v3(0, o.kind === 'radar' ? 5 : 14, 0)), c: [4, 0.3, 0.1], ph: i }); }
  }

  // ---------------------------------------------------------------- route beacons across the plateau: posts beside the
  // corridor with lamps that flash in sequence along the course, so that the way shows through the blizzard
  const route = []; for (let i = 0; i < N; i++) { const vis = t.cryo.vis[i]; if (vis < 0.3 || i % 10) continue;
    for (const s of [-1, 1]) { const top = P(t, i, s * (t.w[i] + 4), -t.h[i] * 0.2), y0 = ground(top.x, top.z) - 1; if (top.y - y0 > 40 || !okS(top, 0.8, 0.5)) continue;
      g.mat(0.6, 0.5, 1, 4).at(top.x, (y0 + top.y) / 2, top.z).box(0.5, top.y - y0, 0.5, DARK); lit.mat(0, 0.3, 4, 0).at(top.x, top.y + 0.5, top.z).box(0.9, 0.9, 0.9, AMBER); route.push({ p: top.clone().add(v3(0, 0.6, 0)), i, s }); } }

  items.push({ mesh: gfx.mesh(g.build()), prog: 'pbr', visible: true, cast: true, tag: 'station' }, { mesh: gfx.mesh(lit.build()), prog: 'pbr', visible: true, tag: 'station lights' });
  return {
    cull() {},
    update(dt, time, fx, cam) {
      for (const m of movers) { m.a += dt * m.sp; if (m.yaw) m.it.quat.setAxisAngle(0, 1, 0, m.a); else m.it.quat.setAxisAngle(0, 0, 1, m.a); }
      const c = cam.pos;
      for (const b of blinks) { if (b.p.dist(c) > 3000) continue; const on = 0.7; /* V31: steady (they blinked) */ fx.bbAdd.add(b.p.x, b.p.y, b.p.z, (b.s ?? 1.6) * (0.6 + on), b.c[0], b.c[1], b.c[2], 0.4 + 0.6 * on); }
      for (const r of route) { const d = r.p.dist(c); if (d > 900) continue; const cw = 0.5 + 0.5 * Math.cos((time * 1.4 - r.i / 40) * 6.2832), on = 0.25 + 0.75 * cw * cw * cw * cw * cw * cw; /* V31: the sequence runs as a smooth wave (lamps switched on and off) */ fx.bbAdd.add(r.p.x, r.p.y, r.p.z, 2.2 + 2.6 * on, 3, 1.4, 0.25, 0.5 + 0.5 * on); }
    } };
}
