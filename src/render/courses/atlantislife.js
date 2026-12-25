// GALACTIC RUSH V24 — life in and round Atlantis.
//   * the submarines crossing the city on the game's traffic lanes (tracks-v24.js), drawn on their collision spheres at
//     every moment of the race clock (their hull follows the row of spheres: within its radius everywhere, the canopy
//     and the fins less than a metre beyond it), out of a sub pen beyond one side of the corridor and into one beyond the
//     other; cargo submarines cruising over the city's roofs above the corridor's ceiling; trains in the transit tubes;
//   * schools of fish between the buildings under the corridor's floor, over its ceiling and along the tubes (they
//     scatter from passing ships); bubbles from the plazas' fountains and from every ship's engines in the open sea;
//     marine snow and flecks of living light drifting round the camera.
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo } from '../geo.js';
import { K24, QV, latheY, v3 } from './atlantiskit.js';
import { ATLANTIS } from '../../sim/tracks-v24.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mat = (g, kind, vari = 0, clean = 0, param = 0) => { g.M = [0, clean, kind + vari / 10, param]; return g; };

export function buildAtlantisLife(gfx, t, W, items) {
  const U = W.U, rng = makeRng(t.def.seed * 7 + 19), rr = (a, b) => a + (b - a) * rng(), P = (i, x, y, out) => t.pointAt(i, x, y, out);
  const S = ATLANTIS.SUB, LEN = (S.n - 1) * S.sp;
  // ---------------------------------------------------------------- the submarine (local z forward, its spheres' centres from -LEN/2 to LEN/2)
  // hull radius: the spheres' union less 0.3 m (at a waist between two spheres the union is sqrt(r^2 - (sp/2)^2))
  const subGeo = (paint, scale = 1) => { const g = new Geo(), waist = Math.sqrt(S.r * S.r - (S.sp / 2) ** 2) - 0.05, r = waist, z0 = -LEN / 2 - S.r, z1 = LEN / 2 + S.r, prof = [];
    // a smooth hull of the spheres' waist radius (inside their union everywhere, at most half a metre within it), rounded ends on the end spheres
    for (let k = 0; k <= 36; k++) { const z = z0 + (z1 - z0) * k / 36; let rad;
      if (z < -LEN / 2) rad = Math.min(r, Math.sqrt(Math.max(0, S.r * S.r - (z + LEN / 2) ** 2)) - 0.15); else if (z > LEN / 2) rad = Math.min(r, Math.sqrt(Math.max(0, S.r * S.r - (z - LEN / 2) ** 2)) - 0.15); else rad = r;
      prof.push([Math.max(0.05, rad), z]); }
    mat(g, K24.steel, 9, 1); g.lathe(prof.slice(0, 31), 28, paint); mat(g, K24.steel, 1, 1); g.lathe(prof.slice(30), 28, [0.05, 0.12, 0.16, 0]); // the dark glass of the bow
    mat(g, K24.steel, 5, 1); for (const z of [-LEN / 2 + 1, LEN / 2 - 1]) g.at(0, 0, z).cyl(r + 0.12, r + 0.12, 0.6, 28, [0.25, 0.27, 0.28, 0], false); // hull bands
    // a row of round windows each side, lit warm; a low canopy on top; tail fins; the propulsor ring glowing; a headlight
    mat(g, K24.light, 1); for (let k = 1; k < S.n - 1; k++) for (const s of [-1, 1]) g.at(s * (r - 0.05), 0.6, -LEN / 2 + k * S.sp, new Quat().setAxisAngle(0, 1, 0, s * Math.PI / 2)).cyl(0.7, 0.7, 0.3, 12, [2.2, 1.6, 0.9, 1]);
    mat(g, K24.steel, 1, 1); g.at(0, r - 0.5, LEN * 0.12).sphere(1.4, 12, 8, [0.06, 0.12, 0.15, 0]); mat(g, K24.light, 1); g.at(0, r + 0.6, LEN * 0.12).box(0.6, 0.2, 0.6, [2, 1.4, 0.8, 1]);
    mat(g, K24.steel, 8, 1); for (const a of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) { const q = new Quat().setAxisAngle(0, 0, 1, a); g.at(-Math.sin(a) * 3.9, Math.cos(a) * 3.9, -LEN / 2 - 2, q).bbox(0.25, 1.6, 3.5, 0.1, paint); } // tail fins (less than a metre beyond the spheres)
    mat(g, K24.light, 6); g.at(0, 0, -LEN / 2 - S.r + 1.4).cyl(r * 0.55, r * 0.5, 0.6, 20, [0.4, 1.6, 2.2, 1]);
    mat(g, K24.light, 1); for (const s of [-1, 1]) g.at(s * (r + 0.02), -1.1, 0, new Quat().setAxisAngle(0, 1, 0, s * Math.PI / 2)).box(LEN + 2, 0.25, 0.05, [0.4, 1.8, 2.4, 1]); // a glowing stripe along each side
    mat(g, K24.light, 8); g.at(0, -r * 0.3, LEN / 2 + S.r - 1.2).box(1.2, 0.4, 0.4, [3, 3, 2.6, 1]);
    if (scale !== 1) g.scaleAll(scale); return gfx.mesh(g.build()); };
  const PAINTS = [[0.98, 0.5, 0.12, 0], [0.9, 0.9, 0.88, 0], [0.85, 0.2, 0.15, 0], [0.98, 0.8, 0.2, 0]];
  const subMeshes = PAINTS.map(c => subGeo(c));
  // the lanes: a sub on each, a sub pen beyond each side of the corridor where its lane ends
  const pens = new Geo();
  const lanes = t.traffic.filter(l => l.kind === 'sub').map((l, k) => { const it = { mesh: subMeshes[k % subMeshes.length], prog: 'c24build', pos: new Vec3(), quat: new Quat(), scale: 1, uniforms: U, visible: false, maxDist: 1400, cast: true, tag: 'submarine' }; items.push(it);
    const w = t.w[l.i], span = w + 70;
    for (const s of [-1, 1]) { // the pen: a hall from 35 m beyond the corridor's side, its mouth (lit) facing the corridor at the lane's height
      const x0 = w + 35, x1 = w + 105, c = P(l.i, s * (x0 + x1) / 2, l.y), gy = W.gridH(c.x, c.z), top = Math.max(c.y + 16, gy + 30), q = new Quat().setAxisAngle(0, 1, 0, Math.atan2(t.bin[l.i].x, t.bin[l.i].z));
      mat(pens, K24.lowrise, 2 + k, 0.2, gy); pens.at(c.x, (gy + top) / 2, c.z, q).box(30, top - gy, x1 - x0, [0.7, 0.72, 0.7, 0]);
      const m = P(l.i, s * (x0 - 0.4), l.y); mat(pens, K24.light, 0); pens.at(m.x, m.y, m.z, q).box(16, 12, 0.6, [0.02, 0.03, 0.04, 0]);
      mat(pens, K24.light, 6); for (const dy of [-7, 7]) { const e = P(l.i, s * (x0 - 0.6), l.y + dy); pens.at(e.x, e.y, e.z, q).box(18, 0.5, 0.4, [2.4, 1.4, 0.4, 1]); } }
    return { l, it, span }; });
  if (pens.i.length) { const b = pens.bounds(); items.push({ mesh: gfx.mesh(pens.build()), prog: 'c24build', visible: true, bs: { x: b.c.x, y: b.c.y, z: b.c.z, r: b.r }, maxDist: 1600, uniforms: U, tag: 'sub pens' }); }
  // cargo submarines cruising over the city above the corridor's ceiling (never inside it), and round the citadel
  const cruise = []; { const big = subGeo([0.3, 0.32, 0.34, 0], 2.6), CM = W.CM;
    for (let k = 0; k < 7; k++) { const it = { mesh: k < 4 ? big : subMeshes[k % 4], prog: 'c24build', pos: new Vec3(), quat: new Quat(), scale: 1, uniforms: U, visible: true, maxDist: 2200, tag: 'cargo submarine' }; items.push(it);
      const R0 = k < 4 ? 600 + k * 90 : 200 + (k - 4) * 55, y = k < 4 ? ATLANTIS.DEPTH + ATLANTIS.CITY_H + 40 + k * 18 : -540 + (k - 4) * 12; cruise.push({ it, R0, y, w: (k % 2 ? 1 : -1) * (12 + rng() * 8) / R0, ph: rng() * 6.283, c: CM }); } }
  // trains in the transit tubes
  const trainMesh = (() => { const g = new Geo(); mat(g, K24.steel, 9, 1); g.lathe([[0.1, -26], [1.8, -24], [2.4, -18], [2.4, 18], [1.8, 24], [0.1, 26]], 18, [0.92, 0.92, 0.9, 0]);
    mat(g, K24.light, 1); for (const s of [-1, 1]) g.at(s * 2.3, 0.5, 0, new Quat().setAxisAngle(0, 1, 0, s * Math.PI / 2)).box(30, 0.8, 0.2, [2.2, 1.8, 1.2, 1]); return gfx.mesh(g.build()); })();
  const trains = (W.transit || []).map((tr, k) => { const it = { mesh: trainMesh, prog: 'c24build', pos: new Vec3(), quat: new Quat(), scale: 1, uniforms: U, visible: true, maxDist: 1400, tag: 'transit train' }; items.push(it); return { tr, it, ph: k * 0.37 }; });

  // ---------------------------------------------------------------- fish
  const fishGeo = (() => { const g = new Geo(); g.M = [0, 0, 0, 0]; g.lathe([[0.01, -0.75], [0.1, -0.55], [0.22, -0.2], [0.26, 0.1], [0.2, 0.4], [0.01, 0.6]], 6, [0.62, 0.68, 0.72, 0], 0.55, 1);
    g.at(0, 0, -0.82).box(0.03, 0.4, 0.26, [0.55, 0.6, 0.65, 0]); return g; })();
  const schools = [], FN = 48, cityIds = W.at('harbor').concat(W.at('agora'), W.at('domes'), W.at('old'));
  const addSchool = (c, rad, n, col) => { const mesh = gfx.mesh(fishGeo.build(), n), it = { mesh, prog: 'c24fish', visible: true, uniforms: U, bs: { x: c.x, y: c.y, z: c.z, r: rad * 3 }, maxDist: 700, tag: 'fish' }; items.push(it);
    const f = []; for (let k = 0; k < n; k++) f.push({ o: v3(rr(-1, 1), rr(-0.4, 0.4), rr(-1, 1)).scale(rad), ph: rng() * 6.283, s: rr(0.7, 1.3) }); schools.push({ c, home: c.clone(), rad, it, f, col, ang: rng() * 6.283, w: rr(0.08, 0.16) * (rng() < 0.5 ? -1 : 1), scare: 0 }); };
  for (let k = 0; k < 9; k++) { const i = cityIds[Math.floor(rng() * cityIds.length)], c = P(i, rr(-0.8, 0.8) * t.w[i], 0); c.y = k % 3 === 0 ? ATLANTIS.DEPTH + ATLANTIS.CITY_H + 25 : W.gridH(c.x, c.z) + 14; addSchool(c, rr(10, 18), FN, rng() < 0.5 ? [0.75, 0.8, 0.85] : [0.95, 0.7, 0.35]); }
  for (const i of W.at('tube').filter((_, k) => k % 40 === 20)) { const c = P(i, (rng() < 0.5 ? -1 : 1) * (t.w[i] + 30), 0); addSchool(c, 9, FN, [0.7, 0.78, 0.85]); }
  for (const i of W.at('spiral').filter((_, k) => k % 60 === 30)) { const c = P(i, -(t.w[i] + 30), 0); addSchool(c, 10, FN, [0.9, 0.8, 0.55]); }

  const m = new Float32Array(16), q = new Quat(), tmp = new Vec3(), tq = new Quat(), dir = new Vec3();
  const setM = (p, qq, s) => { const x = qq.x, y = qq.y, z = qq.z, w = qq.w, x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
    m[0] = (1 - (yy + zz)) * s; m[1] = (xy + wz) * s; m[2] = (xz - wy) * s; m[3] = 0; m[4] = (xy - wz) * s; m[5] = (1 - (xx + zz)) * s; m[6] = (yz + wx) * s; m[7] = 0; m[8] = (xz + wy) * s; m[9] = (yz - wx) * s; m[10] = (1 - (xx + yy)) * s; m[11] = 0; m[12] = p.x; m[13] = p.y; m[14] = p.z; m[15] = 1; return m; };
  const fromZ = (d, out) => { const z = d.clone().normalize(), up = Math.abs(z.y) > 0.95 ? v3(1, 0, 0) : v3(0, 1, 0), x = new Vec3().crossVectors(up, z).normalize(), y = new Vec3().crossVectors(z, x); return out.fromBasis(x, y, z); };
  let bubT = 0, snowT = 0;
  return {
    update(dt, time, fx, cam, race, sfx, under, wet) {
      const inRace = race && race.state === 'racing', rt = race ? race.time : time;
      // the submarines on their lanes, where their spheres are now
      for (const s of lanes) { const l = s.l, it = s.it; let mn = 1e9, mx = -1e9, sum = 0;
        for (let k = 0; k < l.n; k++) { const x = t.trafficCarX(l, k, rt); mn = Math.min(mn, x); mx = Math.max(mx, x); sum += x; }
        const cx = sum / l.n; if (mx - mn > LEN + 1 || Math.abs(cx) > s.span - 8) { it.visible = false; continue; } // split across the lane's wrap, or inside a pen
        it.visible = true; P(l.i, cx, l.y, it.pos); const d = t.bin[l.i].clone().scale(l.dir); it.quat.fromBasis(new Vec3().crossVectors(t.nrm[l.i], d).normalize(), t.nrm[l.i], d);
        if (fx && under && cam && it.pos.dist(cam.pos) < 250 && Math.random() < dt * 20) { const b = it.pos.clone().addScaled(d, -LEN / 2 - S.r); fx.spawn(b.x, b.y, b.z, -d.x * 3, 1.2, -d.z * 3, 2.2, 0.25, 0.7, 0.8, 0.92, 1, 0.5, false, 0.6, 0, -2); } }
      for (const c of cruise) { const a = c.ph + rt * c.w, x = c.c.x + Math.cos(a) * c.R0 * 1.25, z = c.c.z + Math.sin(a) * c.R0; c.it.pos.set(x, c.y + Math.sin(rt * 0.2 + c.ph) * 3, z);
        dir.set(-Math.sin(a) * c.R0 * 1.25 * Math.sign(c.w), 0, Math.cos(a) * c.R0 * Math.sign(c.w)); fromZ(dir, c.it.quat); }
      for (const tr of trains) { const L = tr.tr.L, u = ((rt * 34 / (2 * L) + tr.ph) % 1), x = (u < 0.5 ? -1 + 4 * u : 3 - 4 * u) * (L - 30), o = tr.tr.o; P(o.i, x, o.y, tr.it.pos); dir.copy(t.bin[o.i]).scale(u < 0.5 ? 1 : -1); fromZ(dir, tr.it.quat); }
      // fish: each school drifts round its home; it scatters from a ship passing near
      if (cam) for (const sc of schools) { const d = cam.pos.dist(sc.c); sc.it.visible = d < 600 && !!under && !W.low; if (!sc.it.visible) continue;
        let near = 1e9; if (race) for (const r of race.racers) { const dd = r.ship.pos.dist(sc.c); if (dd < near) near = dd; }
        sc.scare += ((near < sc.rad * 3 + 30 ? 1 : 0) - sc.scare) * Math.min(1, dt * (near < 60 ? 4 : 0.5));
        sc.ang += dt * sc.w; sc.c.set(sc.home.x + Math.cos(sc.ang) * sc.rad * 2, sc.home.y + Math.sin(sc.ang * 1.3) * 3, sc.home.z + Math.sin(sc.ang) * sc.rad * 2);
        const head = sc.ang + Math.PI / 2 * Math.sign(sc.w); dir.set(-Math.sin(sc.ang) * Math.sign(sc.w), 0, Math.cos(sc.ang) * Math.sign(sc.w)); fromZ(dir, q);
        const spread = 1 + sc.scare * 2.5; let k = 0;
        for (const f of sc.f) { const wob = Math.sin(time * 0.9 + f.ph) * 0.15; tmp.set(sc.c.x + f.o.x * spread + Math.sin(time * 0.7 + f.ph) * 1.5, sc.c.y + f.o.y * spread + wob * 4, sc.c.z + f.o.z * spread + Math.cos(time * 0.6 + f.ph) * 1.5);
          tq.copy(q).multiply(new Quat().setAxisAngle(0, 1, 0, wob)); gfx.setInstance(sc.it.mesh, k++, setM(tmp, tq, f.s), sc.col[0], sc.col[1], sc.col[2], f.ph / 6.283); }
        void head; if (gfx.uploadInstances) gfx.uploadInstances(sc.it.mesh, k); sc.it.bs.x = sc.c.x; sc.it.bs.y = sc.c.y; sc.it.bs.z = sc.c.z; }
      if (!fx || !cam) return;
      // bubbles from every ship's engines in the open sea; from the fountains; marine snow and living light round the camera
      if (under && wet > 0.5 && race) for (const r of race.racers) { if (r.wrecked || r.ship.pos.dist(cam.pos) > 160) continue; if (W.wetAt(r.ti, r.lx, r.ly) < 0.5) continue;
        const s = r.ship, v = s.vel, sp = v.len(); if (Math.random() > dt * (8 + sp * 0.12)) continue; const b = s.pos.clone().addScaled(v, -0.02);
        fx.spawn(b.x + (Math.random() - 0.5), b.y + (Math.random() - 0.5), b.z + (Math.random() - 0.5), v.x * 0.15 + (Math.random() - 0.5) * 3, 2 + Math.random() * 3, v.z * 0.15 + (Math.random() - 0.5) * 3, 1.8, 0.2, 0.55, 0.82, 0.93, 1, 0.55, false, 1.6, 0, -4); }
      if (under && (bubT -= dt) < 0) { bubT = 0.05; for (const f of W.fountains || []) { if (f.dist(cam.pos) > 500) continue; fx.spawn(f.x + (Math.random() - 0.5) * 2, f.y, f.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 0.6, 4 + Math.random() * 2, (Math.random() - 0.5) * 0.6, 6, 0.3, 0.9, 0.8, 0.92, 1, 0.45, false, 0.2, 0, -1); } }
      if (under && wet > 0.3 && (snowT -= dt) < 0) { snowT = 0.03; for (let k = 0; k < 2; k++) { const a = Math.random() * 6.283, d = 6 + Math.random() * 60, y = (Math.random() - 0.5) * 40;
          if (Math.random() < 0.8) fx.spawn(cam.pos.x + Math.cos(a) * d, cam.pos.y + y, cam.pos.z + Math.sin(a) * d, (Math.random() - 0.5) * 0.4, -0.3, (Math.random() - 0.5) * 0.4, 4, 0.08, 0.1, 0.7, 0.75, 0.7, 0.35, false, 0);
          else fx.spawn(cam.pos.x + Math.cos(a) * d, cam.pos.y + y, cam.pos.z + Math.sin(a) * d, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.8, 2.5, 0.12, 0.05, 0.2, 1.2, 1.6, 0.9, true, 0); } }
    } };
}
