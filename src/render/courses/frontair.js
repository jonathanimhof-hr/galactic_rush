// GALACTIC RUSH V22 — Frontline's air war and its new hazards (src/sim/front.js, src/sim/tracks-v20.js):
//   the laser bolts: gun emplacements beside the corridor (turret, barrel and pylon, all outside it), the muzzle glowing
//     while the gun charges, the bolt crossing the corridor where the simulation has it (its core is its collision
//     sphere; the streak behind it is light), sparks where it strikes the far side;
//   the strafing runs: a fighter rakes the course along each row of impacts, its guns' tracers reaching each impact as
//     it lands (the impacts are shells: their markers and fireballs are drawn by frontbattle.js);
//   the crashing fighters: a fighter dives at the corridor trailing fire and smoke and breaks up as it reaches it; what
//     falls through the corridor is the wreckage the simulation has (frontbattle.js draws it);
//   the air war round the course: pairs of fighters of both sides wheeling and firing at each other high over the
//     course, now and then one shot down, falling in flames and crashing near the course; gunships hovering beside the
//     battlefield and firing at the ground.
// Everything that moves here is a function of the race clock or the scene clock; none of it enters the corridor
// (tests/v20-frontline-audit.mjs).
import { Vec3, Quat } from '../../math.js';
import { Geo } from '../geo.js';
import { v3 } from './common.js';
import { buildPatrol } from '../props.js';
import { boltAt, shellAt, wreckAt, FRONT } from '../../sim/front.js';

const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const mod = (a, p) => ((a % p) + p) % p;

// a fighter, about 13 m long and 11 m across: fuselage, swept wings, twin engines, canopy; invaders dark red, defenders grey
export function fighterGeo(inv) { // V23: also Halo of Vashti's fighters (vashtibattle.js)
  const g = new Geo(), body = inv ? [0.2, 0.08, 0.07, 0] : [0.42, 0.44, 0.47, 0], trim = inv ? [0.5, 0.1, 0.06, 0] : [0.2, 0.32, 0.55, 0];
  g.M = [0.7, 0.4, 1, 0]; g.at(0, 0, 0).cyl(0.8, 1.3, 9, 10, body); g.at(0, 0, 5.4).cyl(0.2, 0.8, 2.4, 10, body);
  for (const s of [-1, 1]) { g.at(s * 3.2, -0.1, -1.6, new Quat().setAxisAngle(0, 1, 0, s * 0.45)).box(5.6, 0.25, 2.6, body); g.at(s * 5.4, -0.1, -2.8).box(1, 0.6, 2.2, trim);
    g.at(s * 1.5, 0, -3.2).cyl(0.7, 0.7, 3.8, 10, body); g.at(s * 0.9, 1, -3.6, new Quat().setAxisAngle(0, 0, 1, s * 0.35)).box(0.2, 1.8, 1.8, trim); }
  g.M = [0.9, 0.05, 0, 0]; g.at(0, 0.9, 1.4).box(0.9, 0.6, 2.4, [0.05, 0.07, 0.09, 0]);
  g.M = [0, 0.3, 1, 0]; for (const s of [-1, 1]) g.at(s * 1.5, 0, -5.15).cyl(0.55, 0.55, 0.1, 10, inv ? [1.6, 0.5, 0.15, 6] : [0.4, 0.7, 1.6, 6]);
  return g.build();
}

export function buildFrontAir(gfx, t, W, items, { frame, frameQ, toward, beam, fireball, R }) {
  const F = t.front, N = t.N;
  let topY = -1e9; for (let i = 0; i < N; i++) topY = Math.max(topY, t.pos[i].y + t.h[i]);
  const AIR = topY + 70; // the air war stays this high: over every part of the course
  // ---------------------------------------------------------------- the laser bolts' emplacements and bolts
  const em = new Geo(); em.M = [0.7, 0.45, 1, 0];
  const coreG = new Geo(); coreG.sphere(1, 14, 10, [1, 1, 1, 1]); const coreMesh = gfx.mesh(coreG.build());
  const bolts = F.bolts.map(o => { const i = o.i, w = t.w[i], s = o.side, q = frameQ(i), X = w + FRONT.boltOut;
    const body = frame(i, s * (X + 3.4), o.y, 0, new Vec3()), up = t.nrm[i];
    em.at(body.x, body.y, body.z, q).box(4.6, 3.6, 5.2, [0.2, 0.21, 0.19, 0]); // the turret (its inner face 1.1 m beyond the muzzle)
    const bq = q.clone().multiply(new Quat().setAxisAngle(0, 1, 0, -s * Math.PI / 2)), mz = frame(i, s * (X + 0.6), o.y, 0, new Vec3()); // the barrel, along the corridor's lateral axis
    for (const dz of [-0.9, 0.9]) { const b = frame(i, s * (X + 1.1 + 0.05), o.y + 0.3, dz, new Vec3()); em.at(b.x, b.y, b.z, bq).cyl(0.42, 0.36, 2.2, 10, [0.12, 0.12, 0.12, 0]); }
    const gy = W.ground(body.x, body.z) - 1.5, len = Math.max(3, body.y - 1.8 - gy); em.at(body.x, gy + len / 2, body.z).box(2, len, 2, [0.16, 0.16, 0.17, 0]); // the pylon, down to the ground
    em.M = [0, 0.3, 1, 0]; em.at(body.x, body.y + 2, body.z, q).box(0.6, 0.4, 0.6, s < 0 ? [1, 0.2, 0.08, 5] : [0.3, 1, 0.4, 5]); em.M = [0.7, 0.45, 1, 0]; void up;
    const col = s < 0 ? [1.8, 0.3, 0.15, 1] : [0.4, 1.8, 0.6, 1];
    const it = { mesh: coreMesh, prog: 'unlit', blend: 'add', intensity: 5, color: col, opacity: 1, pos: new Vec3(), quat: new Quat(), scale: o.r * 0.98, visible: false, layer: 3, tag: 'bolts' }; items.push(it);
    return { o, it, mz, col, last: -1 }; });
  if (em.i.length) items.push({ mesh: gfx.mesh(em.build()), prog: 'pbr', visible: true, cast: true, tag: 'emitters' });

  // ---------------------------------------------------------------- fighters: meshes for the strafing runs, the crashes and the air war
  const fMesh = [gfx.mesh(fighterGeo(true)), gfx.mesh(fighterGeo(false))];
  const lines = []; for (const o of F.shells) if (o.strafe != null) { (lines[o.strafe] = lines[o.strafe] || []).push(o); }
  const strafers = lines.map((L, k) => { const it = { mesh: fMesh[k % 2], prog: 'pbr', pos: new Vec3(), quat: new Quat(), scale: 1, visible: false, cast: false, tag: 'fighters', br: 8 }; items.push(it); return { L, it }; });
  const crashers = F.wrecks.filter(o => o.crash).map((o, k) => { const it = { mesh: fMesh[k % 2], prog: 'pbr', pos: new Vec3(), quat: new Quat(), scale: 1, visible: false, cast: false, tag: 'fighters', br: 8 }; items.push(it); return { o, it, last: -1 }; });
  // pairs wheeling over the course, a leader and its wingman, both sides
  const pairs = []; for (let k = 0; k < 6; k++) { const i = Math.floor(N * (k + 0.5) / 6), side = k % 2 ? 1 : -1, c = t.pos[i].clone().addScaled(t.bin[i], side * (220 + R() * 200));
    const pr = { c, r: 320 + R() * 220, y: AIR + (k % 3) * 45 + R() * 30, w: (k % 2 ? 1 : -1) * (0.26 + R() * 0.1), ph: R() * 6.28, inv: k % 3 !== 1, doom: 34 + k * 7, off: k * 9.3, its: [] };
    for (let j = 0; j < 2; j++) { const it = { mesh: fMesh[pr.inv ? 0 : 1], prog: 'pbr', pos: new Vec3(), quat: new Quat(), scale: 1, visible: true, cast: false, tag: 'fighters', br: 8 }; items.push(it); pr.its.push(it); }
    // where it falls when shot down: the ground under its circle, well away from the course
    let best = null, bd = -1; for (let a = 0; a < 12; a++) { const p = c.clone().add(v3(Math.cos(a / 12 * 6.283) * 200, 0, Math.sin(a / 12 * 6.283) * 200)); let dmin = 1e9; for (let ii = 0; ii < N; ii += 3) dmin = Math.min(dmin, Math.hypot(t.pos[ii].x - p.x, t.pos[ii].z - p.z) - t.w[ii]); if (dmin > bd) { bd = dmin; best = p; } }
    best.y = W.ground(best.x, best.z); pr.crash = best; pairs.push(pr); }
  // gunships: patrol craft twice the size, hovering beside the battlefield and firing at the ground
  const gsMesh = gfx.mesh(buildPatrol()), gunships = [];
  for (const [tag, f, side] of [['nomans', 0.4, 1], ['lz', 0.5, -1], ['ridge', 0.5, 1], ['descent', 0.6, -1]]) { const a = t.tags.get(tag); if (!a) continue; const i = a[Math.floor(f * a.length)];
    const c = t.pos[i].clone().addScaled(t.bin[i], side * 330); c.y = Math.max(AIR - 30, W.ground(c.x, c.z) + 160);
    const it = { mesh: gsMesh, prog: 'pbr', pos: c.clone(), quat: new Quat(), scale: 2.2, visible: true, cast: false, tag: 'gunships', br: 36 }; items.push(it); gunships.push({ c, it, i, side, ph: R() * 6.28, dir: t.tan[i].clone() }); }

  const fwd = new Vec3(), tmp = new Vec3(), q2 = new Quat();
  let tracerT = 0, smokeT = 0;
  return {
    update(dt, time, rt, fx, cam, race, sfx) {
      const inRace = race && race.state === 'racing';
      // ---- the laser bolts
      for (const b of bolts) { const o = b.o, st = inRace ? boltAt(t, o, rt) : { state: 0 };
        b.it.visible = st.state === 2;
        if (st.state === 1 && fx && st.k > 0.25) { const k = (st.k - 0.25) / 0.75; fx.bbAdd.add(b.mz.x, b.mz.y, b.mz.z, 1.2 + 3.5 * k, b.col[0] * (0.6 + k), b.col[1] * (0.6 + k), b.col[2] * (0.6 + k), 0.6 + 0.4 * k); }
        if (st.state === 2) { frame(o.i, st.x, o.y, 0, b.it.pos); const tail = frame(o.i, st.x + o.side * 16, o.y, 0, tmp);
          beam(b.it.pos, tail, 0.7, b.col, 0.8);
          if (fx) fx.bbAdd.add(b.it.pos.x, b.it.pos.y, b.it.pos.z, 7, b.col[0], b.col[1], b.col[2], 0.5);
          const cyc = Math.floor((rt + o.phase) / o.period); if (cyc !== b.last) { b.last = cyc; if (cam && cam.pos.dist(b.mz) < 700) sfx.push({ kind: 'blast', pos: b.mz.clone(), k: 0.35 }); if (fx) fx.explosion(b.mz, null, 1.2); }
          if (st.k > 0.93 && fx) { const hit = frame(o.i, -o.side * (t.w[o.i] + 2), o.y, 0, tmp); fx.burst(hit, 10, 18, 1.2, 2, [b.col[0], b.col[1], b.col[2], 1], { add: true, drag: 1.4, s1: 3 }); } } }
      // ---- the strafing runs: the fighter over each row of impacts, its tracers to each impact
      for (const s of strafers) { const L = s.L, o0 = L[0], u = mod(rt + o0.phase, o0.period), t0 = FRONT.warn - 0.35, T = t.tan[o0.i];
        const vis = inRace && u > t0 - 1.6 && u < t0 + 2.2; s.it.visible = vis; if (!vis) continue;
        const along = 100 * (u - t0), k = Math.max(0, Math.min(L.length - 1, along / 12)), k0 = Math.floor(k), k1 = Math.min(L.length - 1, k0 + 1), x = L[k0].x + (L[k1].x - L[k0].x) * (k - k0);
        frame(o0.i, x, -t.h[o0.i] + 46 + Math.max(0, -along) * 0.25, along, s.it.pos); fwd.set(T.x, T.y - (along < 0 ? 0.25 : 0), T.z); toward(fwd, s.it.quat);
        if (fx && Math.random() < 0.6) fx.spawn(s.it.pos.x - T.x * 6, s.it.pos.y, s.it.pos.z - T.z * 6, -T.x * 30, 0, -T.z * 30, 0.4, 0.9, 0.3, 2, 1, 0.4, 0.8, true);
        if (u > FRONT.warn - 0.6 && u < FRONT.warn + 0.12 * L.length) { const j = Math.min(L.length - 1, Math.max(0, Math.ceil((u - FRONT.warn) / 0.12))), o = L[j], hitP = frame(o.i, o.x, o.y, 0, new Vec3());
          for (const sx of [-1.4, 1.4]) { const gun = s.it.pos.clone().add(tmp.copy(t.bin[o0.i]).scale(sx)); beam(gun, hitP, 0.22, [3, 1.4, 0.4, 1], 0.9); }
          if (fx && (tracerT -= dt) <= 0) { tracerT = 0.03; fx.spawn(s.it.pos.x, s.it.pos.y, s.it.pos.z, (hitP.x - s.it.pos.x) * 9, (hitP.y - s.it.pos.y) * 9, (hitP.z - s.it.pos.z) * 9, 0.12, 0.6, 0.4, 3, 1.6, 0.5, 1, true, 0, 0.05); } } }
      // ---- the crashing fighters: diving at the corridor in flames until they break up on reaching it
      for (const c of crashers) { const o = c.o, st = inRace ? wreckAt(t, o, rt) : { state: 0 }, h = t.h[o.i];
        const show = st.state === 1 && st.y > h + 9; c.it.visible = show;
        if (show) { const y = st.y + 8, lead = (st.y - h) * 0.9; frame(o.i, o.x + lead * 0.35, y, -lead, c.it.pos); fwd.set(-t.bin[o.i].x * 0.35 + t.tan[o.i].x, -0.9, -t.bin[o.i].z * 0.35 + t.tan[o.i].z); toward(fwd, c.it.quat); c.it.quat.multiply(q2.setAxisAngle(0, 0, 1, rt * 5));
          if (fx) { fx.spawn(c.it.pos.x, c.it.pos.y, c.it.pos.z, 0, 8, 0, 0.5, 2.6, 1.2, 3, 1.4, 0.4, 1, true); fx.spawn(c.it.pos.x, c.it.pos.y + 2, c.it.pos.z, 0, 10, 0, 3, 3, 12, 0.07, 0.065, 0.06, 0.7, false, 0.4); } }
        const cyc = Math.floor((rt + o.phase) / o.period); if (st.state === 1 && !show && c.last !== cyc && fx) { c.last = cyc; const p = frame(o.i, o.x, st.y, 0, tmp); fx.burst(p, 16, 26, 2, 4, [1, 0.5, 0.15, 1], { add: true, drag: 0.8, s1: 5 }); if (cam && cam.pos.dist(p) < 900) sfx.push({ kind: 'blast', pos: p.clone(), k: 0.6 }); } }
      // ---- the air war: pairs wheeling high over the course; one shot down now and then, crashing beside the course
      for (const pr of pairs) { const u = mod(time + pr.off, pr.doom), FALL = 6, GONE = 9, a = pr.ph + time * pr.w;
        const P0 = v3(pr.c.x + Math.cos(a) * pr.r, pr.y + Math.sin(a * 2) * 25, pr.c.z + Math.sin(a) * pr.r), V0 = v3(-Math.sin(a) * pr.w, 0, Math.cos(a) * pr.w);
        for (let j = 0; j < 2; j++) { const it = pr.its[j], lagA = a - j * 0.09, dead = j === 1 && u < FALL + GONE;
          if (!dead) { it.visible = true; it.pos.set(pr.c.x + Math.cos(lagA) * (pr.r + j * 18), pr.y + Math.sin(lagA * 2) * 25 + j * 8, pr.c.z + Math.sin(lagA) * (pr.r + j * 18)); fwd.set(-Math.sin(lagA) * pr.w, 0, Math.cos(lagA) * pr.w); toward(fwd, it.quat); it.quat.multiply(q2.setAxisAngle(0, 0, 1, -Math.sign(pr.w) * 0.6)); continue; }
          if (u < FALL) { const k = u / FALL, start = P0, end = pr.crash; it.visible = true; it.pos.set(start.x + (end.x - start.x) * k, start.y + (end.y + 4 - start.y) * k * k, start.z + (end.z - start.z) * k);
            fwd.set(end.x - start.x, (end.y - start.y) * 2 * k - 30, end.z - start.z); toward(fwd, it.quat); it.quat.multiply(q2.setAxisAngle(0, 0, 1, time * 6));
            if (fx && (smokeT -= dt) <= 0) { smokeT = 0.04; fx.spawn(it.pos.x, it.pos.y, it.pos.z, 0, 6, 0, 0.5, 4, 2, 3, 1.3, 0.4, 1, true); fx.spawn(it.pos.x, it.pos.y + 3, it.pos.z, 0, 8, 0, 4, 5, 22, 0.07, 0.065, 0.06, 0.75, false, 0.3); } }
          else { it.visible = false; const since = u - FALL; if (since < 2.5) fireball(v3(pr.crash.x, pr.crash.y + 10 + since * 16, pr.crash.z), 24 + since * 30, since / 2.5, 1.8);
            if (since < dt * 1.5 && fx) { fx.explosion(v3(pr.crash.x, pr.crash.y + 6, pr.crash.z), null, 12); sfx.push({ kind: 'boom', pos: pr.crash.clone(), k: 0.7 }); }
            if (fx && since < GONE && Math.random() < dt * 6) fx.spawn(pr.crash.x + (Math.random() - 0.5) * 20, pr.crash.y + 6, pr.crash.z + (Math.random() - 0.5) * 20, 3, 10, 1, 6, 12, 60, 0.06, 0.055, 0.05, 0.6, false, 0.3); } }
        // the leader fires at the next pair's leader when in range
        if (fx && Math.random() < dt * 5) { const foe = pairs[(pairs.indexOf(pr) + 1) % pairs.length].its[0], me = pr.its[0]; const d = tmp.copy(foe.pos).sub(me.pos); if (d.len() < 1400) { d.normalize(); fx.spawn(me.pos.x, me.pos.y, me.pos.z, d.x * 600, d.y * 600, d.z * 600, 1.4, 1.2, 0.8, pr.inv ? 3 : 0.6, pr.inv ? 0.6 : 2.4, pr.inv ? 0.3 : 0.8, 1, true, 0, 0.05); } }
        void V0; }
      // ---- gunships hover beside the battlefield and fire at the ground
      for (const g of gunships) { const s = Math.sin(time * 0.07 + g.ph); g.it.pos.copy(g.c).addScaled(g.dir, s * 120); g.it.pos.y = g.c.y + Math.sin(time * 0.4 + g.ph) * 4;
        fwd.set(g.dir.x, 0, g.dir.z).scale(Math.cos(time * 0.07 + g.ph) >= 0 ? 1 : -1); toward(fwd, g.it.quat);
        const sl = Math.floor(time / 2.3 + g.ph), age = time / 2.3 + g.ph - sl; if (age < 0.25) { const tg = g.c.clone().addScaled(t.bin[g.i], g.side * (90 + hash(sl) * 220)).addScaled(g.dir, (hash(sl * 1.7) - 0.5) * 300); tg.y = W.ground(tg.x, tg.z);
          beam(g.it.pos, tg, 1.2, [2.2, 0.5, 0.2, 1], 1 - age * 4); if (age < dt * 1.2 && fx) { fx.explosion(tg, null, 5); if (cam && cam.pos.dist(tg) < 1200) sfx.push({ kind: 'far', pos: tg.clone(), k: 0.4 }); } } }
    } };
}
