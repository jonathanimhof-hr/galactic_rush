// GALACTIC RUSH V23 — the sandworm of Dune Expanse (src/sim/front.js, kind 'worm'; placed by src/sim/tracks-v23.js),
// drawn exactly where it collides at every moment of the race clock:
//   its body: one ringed segment on each of its collision spheres, oriented along its arc (each segment's swell is the
//     sphere's radius, its folds the waist between two spheres), its skin pale and leathery, the folds dark;
//   its head: the first sphere, its maw open toward where it goes: a lip, rings of teeth leaning into a dark throat;
//   before it breaks out: the sand trembles and heaves at the site, dust puffs off it, a rumble; when it breaks out and
//     where its body enters and leaves the sand: sand thrown high, dust rolling away, sand pouring off its back.
// Nothing of it is drawn while it is under the sand.
import { Vec3, Quat } from '../../math.js';
import { Geo } from '../geo.js';
import { v3 } from './common.js';
import { wormAt, wormArc, wormR } from '../../sim/front.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mod = (a, p) => ((a % p) + p) % p;
const fromZ = (d, out) => { const z = d.clone().normalize(), up = Math.abs(z.y) > 0.95 ? v3(1, 0, 0) : v3(0, 1, 0), x = new Vec3().crossVectors(up, z).normalize(), y = new Vec3().crossVectors(z, x); return out.fromBasis(x, y, z); };

export function buildDuneWorm(gfx, t, W, items) {
  const worms = (t.front && t.front.worms) || [];
  if (!worms.length) return { update() {} };
  const r = worms[0].r, sp = worms[0].sp;
  // a body segment: a ringed swell between two folds (radius r at its middle, the spheres' waist at its ends)
  const seg = new Geo(), SKIN = [0.55, 0.48, 0.4], FOLD = [0.22, 0.18, 0.15];
  { const waist = Math.sqrt(r * r - (sp / 2) ** 2) / r, prof = [[waist * r, -sp / 2], [r * 0.975, -sp * 0.32], [r, -sp * 0.12], [r, sp * 0.12], [r * 0.975, sp * 0.32], [waist * r, sp / 2]];
    seg.M = [0.05, 0.62, 1, 0]; seg.lathe(prof.slice(0, 2), 36, FOLD); seg.lathe(prof.slice(1, 5), 36, SKIN); seg.lathe(prof.slice(4), 36, FOLD);
  }
  const segMesh = gfx.mesh(seg.build());
  // the head: its sphere's front half a maw: the lip at the sphere, teeth in rings leaning in, the throat
  const head = new Geo();
  { head.M = [0.05, 0.62, 1, 0]; head.lathe([[Math.sqrt(r * r - (sp / 2) ** 2), -sp / 2], [r * 0.98, -sp * 0.3], [r, 0], [r * 0.97, r * 0.25]], 40, SKIN);
    head.lathe([[r * 0.97, r * 0.25], [r * 0.9, r * 0.32], [r * 0.82, r * 0.3]], 40, [0.5, 0.3, 0.26, 0]); // the lip
    head.M = [0, 0.5, 1, 0]; head.lathe([[r * 0.82, r * 0.3], [r * 0.62, 0], [r * 0.34, -r * 0.4], [0.1, -r * 0.55]], 40, [0.12, 0.05, 0.05, 0]); // the throat
    for (let ring = 0; ring < 3; ring++) { const rr = r * (0.78 - ring * 0.15), z = r * (0.24 - ring * 0.2), n = 28 - ring * 6;
      for (let k = 0; k < n; k++) { const a = (k + ring * 0.5) / n * Math.PI * 2, base = v3(Math.cos(a) * rr, Math.sin(a) * rr, z), tip = v3(Math.cos(a) * rr * 0.62, Math.sin(a) * rr * 0.62, z - r * 0.18), d = tip.clone().sub(base), c = base.clone().add(tip).scale(0.5);
        head.M = [0.1, 0.35, 1, 0]; head.at(c.x, c.y, c.z, fromZ(d, new Quat())).cyl(0.55 - ring * 0.1, 0.05, d.len(), 6, [0.86, 0.8, 0.66, 0], true); } } }
  const headMesh = gfx.mesh(head.build());
  // the heave of the sand before it breaks out
  const mound = new Geo(); mound.M = [0, 0.95, 1, 0]; mound.sphere(1, 18, 10, [0.78, 0.6, 0.42, 0]); const moundMesh = gfx.mesh(mound.build());

  const frame = (i, x, y, z, out) => { const p = t.pos[i], B = t.bin[i], Nn = t.nrm[i], T = t.tan[i]; return out.set(p.x + B.x * x + Nn.x * y + T.x * z, p.y + B.y * x + Nn.y * y + T.y * z, p.z + B.z * x + Nn.z * y + T.z * z); };
  const dirOf = (i, d, out) => out.set(t.bin[i].x * d.x + t.nrm[i].x * d.y + t.tan[i].x * d.z, t.bin[i].y * d.x + t.nrm[i].y * d.y + t.tan[i].y * d.z, t.bin[i].z * d.x + t.nrm[i].z * d.y + t.tan[i].z * d.z);
  const W2 = worms.map(o => { const segs = []; for (let k = 0; k < o.n; k++) { const s = wormR(o, k) / o.r, tone = 0.88 + 0.24 * ((k * 0.618) % 1), it = { mesh: k === 0 ? headMesh : segMesh, prog: 'pbr', pos: new Vec3(), quat: new Quat(), scale: 1, sx: s, sy: s, sz: 1, color: [tone, tone * 0.97, tone * 0.94, 1], visible: false, cast: true, br: r * 1.2 * s, tag: 'sandworm' }; items.push(it); segs.push(it); }
    const mi = { mesh: moundMesh, prog: 'pbr', pos: new Vec3(), quat: new Quat(), sx: 1, sy: 1, sz: 1, visible: false, cast: true, tag: 'sandworm' }; items.push(mi);
    const h = t.h[o.i], low = -h - o.r * 1.6, aIn = Math.asin(clamp((-h - low) / (o.peak - low), 0, 1)) / Math.PI;
    return { o, segs, mi, aIn, last: -1, lastWarn: -1, pin: frame(o.i, wormArc(t, o, aIn).x, -h, wormArc(t, o, aIn).z, new Vec3()), pout: frame(o.i, wormArc(t, o, 1 - aIn).x, -h, wormArc(t, o, 1 - aIn).z, new Vec3()) }; });

  const A = { x: 0, y: 0, z: 0 }, B2 = { x: 0, y: 0, z: 0 }, d = new Vec3(), dw = new Vec3(), spin = new Quat();
  return {
    update(dt, time, fx, cam, race, sfx) {
      const inRace = race && race.state === 'racing', rt = inRace ? race.time : time;
      for (const w of W2) { const o = w.o, s = inRace ? wormAt(o, rt) : { state: 0 }, h = t.h[o.i], cyc = Math.floor((rt + o.phase) / o.period);
        for (const it of w.segs) it.visible = false; w.mi.visible = false;
        if (s.state === 1) { // the sand heaves where it will break out
          const k = s.k; w.mi.visible = true; w.mi.pos.copy(w.pin); w.mi.pos.y -= 2; w.mi.sx = w.mi.sz = 6 + 14 * k; w.mi.sy = 0.5 + 4 * k * k;
          if (fx && Math.random() < dt * 30 * (0.3 + k)) { const a = Math.random() * 6.283, rr = Math.random() * (6 + 14 * k); fx.spawn(w.pin.x + Math.cos(a) * rr, w.pin.y + 0.5, w.pin.z + Math.sin(a) * rr, Math.cos(a) * 3, 3 + 6 * k, Math.sin(a) * 3, 1.6, 2, 9, 0.78, 0.62, 0.44, 0.45, false, 0.6, 0, 6); }
          if (cyc !== w.lastWarn) { w.lastWarn = cyc; if (cam && cam.pos.dist(w.pin) < 2500) sfx.push({ kind: 'far', pos: w.pin.clone(), k: 0.8 }); } }
        if (s.state === 2) {
          for (let k = 0; k < o.n; k++) { const a = s.head - k * o.da; if (a < 0 || a > 1) continue; wormArc(t, o, a, A); if (A.y < -h - o.r * 1.05) continue;
            const it = w.segs[k]; it.visible = true; frame(o.i, A.x, A.y, A.z, it.pos); wormArc(t, o, Math.min(1, a + 0.004), B2); const a0 = Math.max(0, a - 0.004); wormArc(t, o, a0, A);
            d.set(B2.x - A.x, B2.y - A.y, B2.z - A.z); dirOf(o.i, d, dw); fromZ(dw, it.quat); it.quat.multiply(spin.setAxisAngle(0, 0, 1, k * 0.35 + rt * 0.4)); }
          if (cyc !== w.last) { w.last = cyc; if (fx) { fx.explosion(w.pin, null, 0.1); fx.burst(w.pin, 60, 46, 2.6, 6, [0.8, 0.64, 0.46, 0.8], { add: false, drag: 0.6, grav: 12, s1: 14 }); } if (cam && cam.pos.dist(w.pin) < 3000) sfx.push({ kind: 'boom', pos: w.pin.clone(), k: 0.9 }); }
          if (fx) { // sand where the body passes through the floor, pouring off its back; dust rolling away
            const headA = s.head, tailA = s.head - (o.n - 1) * o.da;
            for (const [pp, on] of [[w.pin, headA > w.aIn && tailA < w.aIn], [w.pout, headA > 1 - w.aIn && tailA < 1 - w.aIn]]) if (on && Math.random() < dt * 40) { const a = Math.random() * 6.283, rr = Math.random() * r;
              fx.spawn(pp.x + Math.cos(a) * rr, pp.y + 1, pp.z + Math.sin(a) * rr, Math.cos(a) * 8, 18 + Math.random() * 20, Math.sin(a) * 8, 2.2, 3, 16, 0.8, 0.64, 0.46, 0.55, false, 0.4, 0, 14); }
            for (let k = 0; k < o.n; k += 3) { const it = w.segs[k]; if (!it.visible || Math.random() > dt * 10) continue; fx.spawn(it.pos.x + (Math.random() - 0.5) * r, it.pos.y + r * 0.9, it.pos.z + (Math.random() - 0.5) * r, 0, -2, 0, 1.6, 1.4, 4, 0.82, 0.68, 0.5, 0.5, false, 0.2, 0, 16); }
            if (Math.random() < dt * 4) fx.bbHaze.add(w.pin.x, w.pin.y + 20, w.pin.z, 70, 0.5, 0.38, 0.26, 0.2, Math.random() * 6, Math.random() * 9, Math.random() * 9, Math.random()); }
        } }
    } };
}
