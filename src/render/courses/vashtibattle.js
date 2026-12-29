// GALACTIC RUSH V23 — the battle round Halo of Vashti (src/render/courses/vashti.js), and its hazards drawn where they
// collide (src/sim/front.js, the system of Frontline, placed by src/sim/tracks-v22.js):
//   the bolts: a gun's muzzle glows while it charges, then the bolt crosses the corridor where the simulation has it
//     (its core is its collision sphere; the streak behind it is light) and sparks where it strikes the far side;
//   the flak: a shell bursting in the corridor. While it is coming, a red glow swells at the site and a fuse light at its
//     centre brightens as it nears (V31: they pulsed and blinked ever faster); then the burst's fireball, growing to the blast's radius;
//   the fighters shot down: a fighter tumbles through the corridor trailing fire and bursts (the simulation's wreckage);
//   round the course: fighters of both sides wheeling in pairs and firing at each other, now and then one blowing up;
//     the capital ships' turbolasers, beams between the fleets with flashes where they strike; explosions on the enemy
//     cruisers' hulls; the flagship's and the carrier's guns firing at the raiders.
// Everything here is a function of the race clock or the scene clock (and, for sparks, of the frame), and none of what
// moves round the course comes nearer the corridor than 90 m (tests/v22-vashti-audit.mjs checks what is solid).
import { Vec3, Quat } from '../../math.js';
import { Geo } from '../geo.js';
import { v3 } from './common.js';
import { fighterGeo } from './frontair.js';
import { ensureFrontPrograms } from './frontkit.js';
import { boltAt, shellAt, wreckAt, FRONT } from '../../sim/front.js';

const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const mod = (a, p) => ((a % p) + p) % p;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ships: { allies: [{ pos, len }], foes: [{ pos, len }] } (their centres and lengths, for the turbolasers)
export function buildVashtiBattle(gfx, t, items, { R, allies, foes, burning = [] }) {
  ensureFrontPrograms(gfx);
  const F = t.front, N = t.N, tmp = new Vec3(), tmp2 = new Vec3(), q2 = new Quat();
  const frame = (i, x, y, z, out) => { const p = t.pos[i], B = t.bin[i], Nn = t.nrm[i], T = t.tan[i]; return out.set(p.x + B.x * x + Nn.x * y + T.x * z, p.y + B.y * x + Nn.y * y + T.y * z, p.z + B.z * x + Nn.z * y + T.z * z); };
  const toward = (d, out = new Quat()) => { const l = Math.hypot(d.x, d.y, d.z) || 1, x = d.x / l, y = d.y / l, z = d.z / l; if (z < -0.99999) return out.setAxisAngle(0, 1, 0, Math.PI);
    const al = Math.hypot(y, x); if (al < 1e-6) return out.set(0, 0, 0, 1); return out.setAxisAngle(-y / al, x / al, 0, Math.acos(clamp(z, -1, 1))); };

  // beams: one unit cylinder stretched per frame; fireballs: a pool of spheres drawn with the fire shader
  const beamG = new Geo(); beamG.at(0, 0, 0.5).cyl(1, 1, 1, 8, [1, 1, 1, 1], false); const beamMesh = gfx.mesh(beamG.build());
  const beams = []; for (let k = 0; k < 48; k++) { const it = { mesh: beamMesh, prog: 'unlit', blend: 'add', intensity: 6, color: [1, 1, 1, 1], opacity: 1, pos: new Vec3(), quat: new Quat(), sx: 1, sy: 1, sz: 1, visible: false, layer: 3, tag: 'beams' }; items.push(it); beams.push(it); }
  let beamN = 0; const beam = (a, b, r, col, op = 1) => { const it = beams[beamN++]; if (!it) return; const d = tmp2.subVectors(b, a); it.pos.copy(a); toward(d, it.quat); it.sx = it.sy = r; it.sz = d.len(); it.color = col; it.opacity = op; it.visible = true; };
  const fbG = new Geo(); fbG.sphere(1, 24, 16, [1, 1, 1, 1]); const fbMesh = gfx.mesh(fbG.build());
  const fballs = []; for (let k = 0; k < 20; k++) { const it = { mesh: fbMesh, prog: 'c20fire', blend: 'add', pos: new Vec3(), quat: new Quat(), scale: 1, uniforms: { uFire: [0, k * 0.37, 1, 1] }, visible: false, layer: 2, tag: 'fireballs' }; items.push(it); fballs.push(it); }
  let fbN = 0; const fireball = (p, r, age, inten = 1) => { const it = fballs[fbN++]; if (!it) return; it.pos.copy(p); it.scale = r; it.uniforms.uFire[0] = age; it.uniforms.uFire[2] = inten; it.visible = true; };

  // ---------------------------------------------------------------- the bolts
  const coreG = new Geo(); coreG.sphere(1, 14, 10, [1, 1, 1, 1]); const coreMesh = gfx.mesh(coreG.build());
  const bolts = F.bolts.map(o => { const col = o.gun === 'pod' ? [2, 0.25, 0.12, 1] : o.gun === 'wreck' ? [2, 0.6, 0.12, 1] : [1.9, 0.3, 0.16, 1];
    const it = { mesh: coreMesh, prog: 'unlit', blend: 'add', intensity: 5, color: col, opacity: 1, pos: new Vec3(), quat: new Quat(), scale: o.r * 0.98, visible: false, layer: 3, tag: 'bolts' }; items.push(it);
    return { o, it, col, mz: frame(o.i, o.side * (t.w[o.i] + (o.out ?? FRONT.boltOut)), o.y, 0, new Vec3()), last: -1 }; });
  // ---------------------------------------------------------------- the flak
  const flaks = F.shells.map(o => { const it = { mesh: coreMesh, prog: 'unlit', blend: 'add', intensity: 2, color: [1.4, 0.2, 0.08, 1], opacity: 0.2, pos: frame(o.i, o.x, o.y, 0, new Vec3()), quat: new Quat(), scale: o.r, visible: false, layer: 3, tag: 'flak' }; items.push(it); return { o, it, last: -1 }; });
  // ---------------------------------------------------------------- fighters
  const fMesh = [gfx.mesh(fighterGeo(true)), gfx.mesh(fighterGeo(false))];
  const crashers = F.wrecks.map((o, k) => { const it = { mesh: fMesh[k % 2], prog: 'pbr', pos: new Vec3(), quat: new Quat(), scale: 1, visible: false, tag: 'fighters', br: 8 }; items.push(it); return { o, it, last: -1 }; });
  // pairs wheeling round the course, a leader and its wingman, both sides: their circles stay 90 m or more from the corridor
  let cx = 0, cz = 0; for (const p of t.pos) { cx += p.x; cz += p.z; } cx /= N; cz /= N;
  const clearOf = (c, r, y) => { let m = 1e9; for (let i = 0; i < N; i += 2) { const p = t.pos[i], dxz = Math.hypot(p.x - c.x, p.z - c.z), dr = Math.abs(dxz - r), dy = Math.max(0, Math.abs(p.y - y) - 40); m = Math.min(m, Math.hypot(Math.max(0, dr - t.w[i]), dy)); } return m; };
  const pairs = [];
  for (let k = 0, tries = 0; pairs.length < 8 && tries < 400; tries++) { const i = Math.floor(R() * N), side = R() < 0.5 ? -1 : 1, c = t.pos[i].clone().addScaled(t.bin[i], side * (260 + R() * 420)), r = 140 + R() * 160, y = t.pos[i].y + (R() - 0.3) * 260;
    if (clearOf(c, r, y) < 90) continue;
    const pr = { c, r, y, w: (R() < 0.5 ? 1 : -1) * (0.3 + R() * 0.12), ph: R() * 6.28, inv: k % 2 === 0, doom: 26 + k * 5, off: k * 7.7, its: [] }; k++;
    for (let j = 0; j < 2; j++) { const it = { mesh: fMesh[(pr.inv ? 0 : 1) ^ (j && k % 3 === 0 ? 1 : 0)], prog: 'pbr', pos: new Vec3(), quat: new Quat(), scale: 1, visible: true, tag: 'fighters', br: 8 }; items.push(it); pr.its.push(it); }
    pairs.push(pr); }
  // squadrons of fighters streaming from the carrier to the battle, far from the course
  const streams = []; for (let k = 0; k < 3; k++) { const a = allies[0], b = foes[k % foes.length]; if (!a || !b) break; const list = [];
    for (let j = 0; j < 5; j++) { const it = { mesh: fMesh[1], prog: 'pbr', pos: new Vec3(), quat: new Quat(), scale: 1, visible: true, tag: 'fighters', br: 8 }; items.push(it); list.push(it); }
    streams.push({ a: a.pos, b: b.pos, list, off: k * 4.1, up: v3((R() - 0.5) * 400, 300 + R() * 400, (R() - 0.5) * 400) }); }

  const fwd = new Vec3();
  let smokeT = 0;
  return {
    update(dt, time, fx, cam, race, sfx) {
      beamN = 0; fbN = 0; for (const b of beams) b.visible = false; for (const f of fballs) f.visible = false;
      const inRace = race && race.state === 'racing', rt = inRace ? race.time : time;
      // ---- the bolts
      for (const b of bolts) { const o = b.o, st = inRace ? boltAt(t, o, rt) : { state: 0 };
        b.it.visible = st.state === 2;
        if (st.state === 1 && fx && st.k > 0.25) { const k = (st.k - 0.25) / 0.75; fx.bbAdd.add(b.mz.x, b.mz.y, b.mz.z, 1.4 + 4 * k, b.col[0] * (0.6 + k), b.col[1] * (0.6 + k), b.col[2] * (0.6 + k), 0.6 + 0.4 * k); }
        if (st.state === 2) { frame(o.i, st.x, o.y, 0, b.it.pos); const tail = frame(o.i, st.x + o.side * 18, o.y, 0, tmp);
          beam(b.it.pos, tail, 0.7, b.col, 0.8); if (fx) fx.bbAdd.add(b.it.pos.x, b.it.pos.y, b.it.pos.z, 8, b.col[0], b.col[1], b.col[2], 0.5);
          const cyc = Math.floor((rt + o.phase) / o.period); if (cyc !== b.last) { b.last = cyc; if (cam && cam.pos.dist(b.mz) < 700) sfx.push({ kind: 'blast', pos: b.mz.clone(), k: 0.35 }); if (fx) fx.explosion(b.mz, null, 1.2); }
          if (st.k > 0.93 && fx) { const hit = frame(o.i, -o.side * (t.w[o.i] + 2), o.y, 0, tmp); fx.burst(hit, 10, 18, 1.2, 2, [b.col[0], b.col[1], b.col[2], 1], { add: true, drag: 1.4, s1: 3 }); } } }
      // ---- the flak: a glow swelling while the shell comes (V31: no longer pulsing ever faster); the burst
      for (const f of flaks) { const o = f.o, st = inRace ? shellAt(o, rt) : { state: 0 }, p = f.it.pos;
        f.it.visible = st.state === 1;
        if (st.state === 1) { const k = st.k, pulse = 0.55 + 0.45 * k; /* V31: the glow swells steadily as the shell comes (it pulsed ever faster, a flicker) */ f.it.scale = o.r * (1.6 - 0.6 * k); f.it.opacity = (0.05 + 0.12 * k) * (0.6 + 0.4 * pulse);
          if (fx) { fx.bbAdd.add(p.x, p.y, p.z, 2 + 3 * k, 3 * pulse, 0.5 * pulse, 0.2 * pulse, 1); if (Math.random() < dt * 30 * k) { const a = Math.random() * 6.28, e = Math.random() * 2 - 1, rr = o.r * 1.4, s = Math.sqrt(1 - e * e);
            fx.spawn(p.x + Math.cos(a) * s * rr, p.y + e * rr, p.z + Math.sin(a) * s * rr, -Math.cos(a) * s * rr * 2.2, -e * rr * 2.2, -Math.sin(a) * s * rr * 2.2, 0.4, 0.5, 0.1, 3, 0.8, 0.3, 1, true); } } }
        if (st.state === 2) { fireball(p, st.rad, st.k, 1.6); const cyc = Math.floor((rt + o.phase) / o.period);
          if (cyc !== f.last) { f.last = cyc; if (fx) { fx.explosion(p, null, 3); fx.burst(p, 24, 40, 1.1, 2.5, [2.6, 1.1, 0.35, 1], { add: true, drag: 1.1, s1: 4 }); } if (cam && cam.pos.dist(p) < 900) sfx.push({ kind: 'blast', pos: p.clone(), k: 0.6 }); } } }
      // ---- the fighters shot down: tumbling through the corridor in flames until they burst
      for (const c of crashers) { const o = c.o, st = inRace ? wreckAt(t, o, rt) : { state: 0 };
        c.it.visible = st.state === 1;
        if (st.state === 1) { frame(o.i, o.x, st.y, (1 - st.k) * 26, c.it.pos); fwd.set(t.tan[o.i].x - t.nrm[o.i].x * 2, t.tan[o.i].y - t.nrm[o.i].y * 2, t.tan[o.i].z - t.nrm[o.i].z * 2); toward(fwd, c.it.quat); c.it.quat.multiply(q2.setAxisAngle(0, 0, 1, rt * 6));
          if (fx) { fx.spawn(c.it.pos.x, c.it.pos.y, c.it.pos.z, 0, 0, 0, 0.5, 2.6, 1.2, 3, 1.4, 0.4, 1, true, 1); fx.spawn(c.it.pos.x, c.it.pos.y, c.it.pos.z, 0, 0, 0, 2.5, 2.5, 9, 0.07, 0.065, 0.06, 0.6, false, 0.6); } }
        if (st.state === 2) { const p = frame(o.i, o.x, st.y, 0, tmp); fireball(p, st.rad, st.k, 1.4); const cyc = Math.floor((rt + o.phase) / o.period);
          if (cyc !== c.last) { c.last = cyc; if (fx) fx.burst(p, 18, 30, 1.4, 3, [1, 0.5, 0.15, 1], { add: true, drag: 0.8, s1: 5 }); if (cam && cam.pos.dist(p) < 900) sfx.push({ kind: 'blast', pos: p.clone(), k: 0.6 }); } } }
      // ---- the dogfights: pairs wheeling; the leader fires at the next pair; now and then a wingman blows up
      for (let n = 0; n < pairs.length; n++) { const pr = pairs[n], u = mod(time + pr.off, pr.doom), a = pr.ph + time * pr.w;
        for (let j = 0; j < 2; j++) { const it = pr.its[j], la = a - j * 0.12, gone = j === 1 && u < 4;
          it.visible = !gone; if (gone) { if (u < 1.4) fireball(tmp.set(pr.c.x + Math.cos(la) * (pr.r + 16), pr.y + Math.sin(la * 2) * 30 + 6, pr.c.z + Math.sin(la) * (pr.r + 16)), 9 + u * 14, u / 1.4, 1.5);
              if (u < dt * 1.5 && fx) { fx.burst(tmp, 30, 40, 2.2, 3, [1.2, 0.6, 0.2, 1], { add: true, drag: 0.3, s1: 4 }); if (cam && cam.pos.dist(tmp) < 2500) sfx.push({ kind: 'boom', pos: tmp.clone(), k: 0.5 }); } continue; }
          it.pos.set(pr.c.x + Math.cos(la) * (pr.r + j * 16), pr.y + Math.sin(la * 2) * 30 + j * 6, pr.c.z + Math.sin(la) * (pr.r + j * 16));
          fwd.set(-Math.sin(la) * pr.w, Math.cos(la * 2) * 60 * pr.w / Math.max(1, pr.r), Math.cos(la) * pr.w); toward(fwd, it.quat); it.quat.multiply(q2.setAxisAngle(0, 0, 1, -Math.sign(pr.w) * 0.9));
          if (fx && cam && cam.pos.dist(it.pos) < 3000) { fx.bbAdd.add(it.pos.x - fwd.x / Math.abs(pr.w) * 6, it.pos.y, it.pos.z - fwd.z / Math.abs(pr.w) * 6, 3.2, pr.inv ? 2 : 0.5, pr.inv ? 0.6 : 0.9, pr.inv ? 0.25 : 2, 0.7); } }
        if (fx && Math.random() < dt * 6) { const me = pr.its[0], foe = pairs[(n + 1) % pairs.length].its[0], d = tmp.copy(foe.pos).sub(me.pos), l = d.len(); if (l < 1600) { d.scale(1 / l);
          fx.spawn(me.pos.x, me.pos.y, me.pos.z, d.x * 700, d.y * 700, d.z * 700, Math.min(1.6, l / 700), 1.3, 0.9, pr.inv ? 3 : 0.6, pr.inv ? 0.6 : 2.4, pr.inv ? 0.3 : 0.8, 1, true, 0, 0.05); } } }
      // ---- fighters streaming out to the battle
      for (const s of streams) for (let j = 0; j < s.list.length; j++) { const it = s.list[j], u = mod(time * 0.018 + s.off * 0.1 + j * 0.045, 1), mid = tmp.copy(s.a).add(s.b).scale(0.5).add(s.up);
        const a1 = 1 - u; it.pos.set(a1 * a1 * s.a.x + 2 * a1 * u * mid.x + u * u * s.b.x, a1 * a1 * s.a.y + 2 * a1 * u * mid.y + u * u * s.b.y, a1 * a1 * s.a.z + 2 * a1 * u * mid.z + u * u * s.b.z);
        fwd.set(2 * a1 * (mid.x - s.a.x) + 2 * u * (s.b.x - mid.x), 2 * a1 * (mid.y - s.a.y) + 2 * u * (s.b.y - mid.y), 2 * a1 * (mid.z - s.a.z) + 2 * u * (s.b.z - mid.z)); toward(fwd, it.quat); it.pos.x += j * 14; it.pos.y += (j % 2) * 8;
        if (fx && cam && cam.pos.dist(it.pos) < 3500) fx.bbAdd.add(it.pos.x, it.pos.y, it.pos.z, 3, 0.5, 0.9, 2, 0.7); }
      // ---- the turbolasers: beams between the fleets, flashes where they strike; explosions on the raiders' hulls
      const slot = Math.floor(time / 0.3);
      for (let k = 0; k < 7; k++) { const sl = slot - k, h0 = hash(sl * 3.1); if (h0 > 0.7) continue; const fromFoe = hash(sl * 1.3) < 0.5, A = fromFoe ? foes : allies, B = fromFoe ? allies : foes; if (!A.length || !B.length) continue;
        const s = A[Math.floor(hash(sl * 1.7) * A.length)], tg = B[Math.floor(hash(sl * 5.3) * B.length)], age = (time - sl * 0.3) / 0.55; if (age > 1) continue;
        const a = tmp.copy(s.pos).add(v3((hash(sl + 7) - 0.5) * s.len * 0.5, (hash(sl + 8) - 0.3) * s.len * 0.12, (hash(sl + 9) - 0.5) * s.len * 0.5)).clone(), b = tg.pos.clone().add(v3((hash(sl) - 0.5) * tg.len * 0.45, (hash(sl + 3) - 0.5) * tg.len * 0.1, (hash(sl + 2) - 0.5) * tg.len * 0.45));
        beam(a, b, 2.5 + 2 * (1 - age), fromFoe ? [1.3, 0.22, 0.1, 1] : [0.28, 0.75, 1.4, 1], 0.8 * (1 - age));
        if (fx) fx.bbAdd.add(b.x, b.y, b.z, 30 * (1 - age) + 10, fromFoe ? 0.5 : 2.4, fromFoe ? 0.8 : 1.2, fromFoe ? 2.2 : 0.4, 1 - age); }
      for (let k = 0; k < foes.length; k++) { const f = foes[k], per = 5.5 + k * 1.3, sl = Math.floor((time + k * 2.1) / per), age = (time + k * 2.1) / per - sl; if (age > 0.35) continue;
        const p = f.pos.clone().add(v3((hash(sl * 2.3 + k) - 0.5) * f.len * 0.6, (hash(sl * 3.7 + k) - 0.3) * f.len * 0.15, (hash(sl * 4.1 + k) - 0.5) * f.len * 0.6));
        fireball(p, f.len * (0.04 + age * 0.12), age / 0.35, 1.8); if (age < dt * 1.5 && fx) { fx.burst(p, 26, f.len * 0.08, 3, f.len * 0.012, [1.4, 0.7, 0.25, 1], { add: true, drag: 0.2, s1: f.len * 0.02 }); if (cam && cam.pos.dist(p) < 6000) sfx.push({ kind: 'far', pos: p, k: 0.5 }); } }
      if (fx && cam && (smokeT -= dt) <= 0) { smokeT = 0.15; for (const f of [...foes, ...burning]) if (f.burn && f.pos.dist(cam.pos) < 7000) for (const b of f.burn) { const p = tmp.copy(b).applyQuat(f.quat).add(f.pos);
        fx.spawn(p.x, p.y, p.z, 0, 0, 0, 1.5, f.len * 0.012, f.len * 0.03, 3, 1.2, 0.35, 0.9, true, 0); fx.spawn(p.x, p.y, p.z, (Math.random() - 0.5) * 6, 4, (Math.random() - 0.5) * 6, 6, f.len * 0.02, f.len * 0.08, 0.07, 0.065, 0.06, 0.45, false, 0.1); } }
    } };
}
