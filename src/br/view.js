// GALACTIC RUSH V13 — Battle Royale: what the arena looks like. The city is the Neon Spire course's own (the same
// instanced buildings, ground, streets, holo boards, sky and skyline, drawn by the same renderer), without the race's
// corridor. On top of it, from the arena's own data (src/br/arena.js), everything the simulation collides with: the
// closed megastructures with their portals, the pad rings, girders and lane posts, the course's traffic pods, the air
// lanes' vehicles; then the pickups, the field's energy edge, the zone's wall, the ion bolts, and the relief layer that
// gives whichever building the camera is near its real facade depth (the race grows it only along the course).
// V14 — Foundry Trench: the course's own scene without the race's corridor marks (trench.js: parts), the foundry's movers
// on the round's clock, the laser gates switching with it, and the orbital station around the course from the arena's
// own data (foundrygen.js: the platform deck, the industrial blocks as culled, LOD-bucketed instanced sets, the platform's
// edge and the station's far platforms), with smoke from its stacks and furnaces.
// V15 — Pelagos: the course's own scene without the race's corridor kit (pelagos.js: parts) and its ambient life on the
// round's clock (lightning, rain, flares, the patrol craft, the buoys and the crane's load, spray where ships skim the
// waves), and the extraction field and sea city from the arena's own data (pelagosgen.js: culled, LOD-bucketed instanced
// sets, the islets), their flare flames, the foam round everything standing in the sea and the warning beacons.
import { Vec3, Quat, mat4, clamp } from '../math.js';
import { Geo, QX, QY } from '../render/geo.js';
import { heroRelief } from '../render/courses/citygen.js';
import { buildFoundryWorld, stripGreebles } from '../render/courses/foundrygen.js';
import { buildPelagosWorld } from '../render/courses/pelagosgen.js';
import { Frustum } from '../render/lod.js';
import { fq } from '../render/courses/common.js';
import { buildCrystal } from '../render/props.js';
import { shipAxes } from '../sim/flight.js';

const tv = new Vec3(), tq = new Quat(), mc = mat4.create(), F = new Vec3(), U = new Vec3(), R = new Vec3();
export const CELL_COL = { energy: [0.3, 0.95, 1], ion: [1, 0.3, 1], shield: [0.45, 1, 0.55] };

export class ArenaView {
  constructor(gfx, course, arena) {
    this.gfx = gfx; this.course = course; this.arena = arena; this.env = course.env; const parts = course.parts, b = arena.bounds, foundry = !!arena.deck, ocean = arena.def.theme === 'ocean', structProg = foundry || ocean ? 'pbrStruct' : 'pbrCity';
    this.base = parts.keep; this.ocean = ocean;
    if (ocean) { this.pw = buildPelagosWorld(gfx, arena.play, parts.SU); this.pfr = new Frustum(); this.flameT = 0; this.foam = arena.play.foam; }
    if (foundry) { this.fw = buildFoundryWorld(gfx, arena.flay, arena.fplat); this.ffr = new Frustum(); this.smokeT = 0;
      // the race's rim and lit chunks without the greebles beyond the quay (the arena collides with the same)
      const strip = stripGreebles(parts.bits, arena.track); this.base = parts.keep.map(it => { const g = parts.chunkGeo.get(it), f = g && strip.get(g); return f ? { ...it, mesh: gfx.mesh(f.build()) } : it; }); }
    // the arena's structures, drawn from the very geometry they collide with
    this.structs = arena.structures.map(s => { const bs = { x: s.c[0], y: s.c[1], z: s.c[2], r: s.r }, mesh = gfx.mesh(s.geo);
      if (s.kind === 'ring') return { s, it: { mesh, prog: 'unlit', intensity: 2, color: [1, 1, 1, 1], visible: true, bs, maxDist: 900 } };
      if (s.kind === 'energy') return { s, it: { mesh, prog: 'unlit', blend: 'add', intensity: 2.2, opacity: 1, color: [1, 1, 1, 1], visible: true, layer: 2, bs } };
      if (s.kind === 'mega' || s.kind === 'frame' || s.kind === 'lit') return { s, it: { mesh, visible: true, cast: s.kind !== 'lit', prog: structProg, bs } };
      return { s, it: { mesh, visible: true, cast: true, bs } }; });
    // the course's pods on their lanes
    this.pods = []; for (const L of arena.podLanes) for (let k = 0; k < L.lane.n; k++) this.pods.push({ L, k, it: { mesh: parts.podMesh[(L.k + k) % parts.podMesh.length], pos: new Vec3(), quat: fq(arena.track, L.lane.i).multiply(QY(L.lane.dir > 0 ? -90 : 90)), scale: 1, cast: true, br: 4.5, visible: true } });
    // the air lanes' vehicles: one instanced mesh per type, room for every vehicle of that type
    const per = [0, 0, 0, 0]; for (const L of arena.lanes) per[L.type] += L.n;
    this.veh = arena.lanes.length ? [0, 1, 2, 3].map(T => ({ mesh: gfx.mesh(parts.vehicle(T), Math.max(1, per[T])), visible: true })) : [];
    // the laser gates' beams and sheet (light; on while the gate is on, the sheet flickers just before), as the race draws them (common.js: hazards)
    this.gates = arena.lasers.map(L => { const t = arena.track, gt = L.gt, q = fq(t, gt.i), w = t.w[gt.i], h = t.h[gt.i], hor = gt.side === 'L' || gt.side === 'R', red = [1, 0.12, 0.06, 1];
      const sx = gt.side === 'L' ? -w / 2 : w / 2, sy = gt.side === 'B' ? -h / 2 : h / 2, beams = new Geo(), sheet = new Geo();
      for (let k = 0; k < 6; k++) { if (hor) { const p = t.pointAt(gt.i, sx, -h + (k + 0.5) * (2 * h / 6)); beams.at(p.x, p.y, p.z, q.clone().multiply(QY(90))).cyl(0.16, 0.16, w, 8, red, false); }
        else { const p = t.pointAt(gt.i, -w + (k + 0.5) * (2 * w / 6), sy); beams.at(p.x, p.y, p.z, q.clone().multiply(QX(90))).cyl(0.16, 0.16, h, 8, red, false); } }
      const pc = t.pointAt(gt.i, hor ? sx : 0, hor ? 0 : sy); sheet.at(pc.x, pc.y, pc.z, q).box(hor ? w : 2 * w, hor ? 2 * h : h, 0.05, [1, 0.15, 0.08, 1]);
      return { L, strobe: t.pointAt(gt.i, hor ? sx : 0, hor ? h + 1 : sy), b: { mesh: gfx.mesh(beams.build()), prog: 'unlit', blend: 'add', intensity: 5, color: [1, 1, 1, 1], visible: false, layer: 3 },
        s: { mesh: gfx.mesh(sheet.build()), prog: 'unlit', mode: 1, blend: 'add', intensity: 0.5, opacity: 0.6, color: [1, 1, 1, 1], visible: false, layer: 3 } }; });
    // pickups: the race's crystal; shield cells carry a ring
    const crystal = gfx.mesh(buildCrystal()), ring = gfx.mesh(new Geo().mat(0, 0.4, 1, 0).torus(2.6, 0.12, 40, 4, [1, 1, 1, 1]).build());
    this.cellIt = arena.cells.map((c, k) => ({ k, c, it: { mesh: crystal, pos: c.p.clone(), quat: new Quat(), scale: 1.25, color: [...CELL_COL[c.kind], 1], visible: true, br: 1.8 },
      ring: c.kind === 'shield' ? { mesh: ring, prog: 'unlit', blend: 'add', pos: c.p.clone(), quat: new Quat(), scale: 1, intensity: 2.4, color: [...CELL_COL.shield, 1], visible: true, br: 3 } : null }));
    // the field's edge: a grid of light on its six faces, faint from afar and bright up close
    const grid = (ax, at) => { const g = new Geo().mat(0, 0.4, 1, 0), C = [1, 1, 1, 1], S = 50, t = 0.7;
      if (ax === 'y') { for (let x = b.minX; x <= b.maxX + 0.1; x += S) g.at(x, at, b.cz).box(t, t, 2 * b.half, C); for (let z = b.minZ; z <= b.maxZ + 0.1; z += S) g.at(b.cx, at, z).box(2 * b.half, t, t, C); }
      else { const H = b.y1 - b.y0, yc = (b.y0 + b.y1) / 2;
        for (let u = -b.half; u <= b.half + 0.1; u += S) { if (ax === 'x') g.at(at, yc, b.cz + u).box(t, H, t, C); else g.at(b.cx + u, yc, at).box(t, H, t, C); }
        for (let y = b.y0; y <= b.y1 + 0.1; y += S) { if (ax === 'x') g.at(at, y, b.cz).box(t, t, 2 * b.half, C); else g.at(b.cx, y, at).box(2 * b.half, t, t, C); } }
      return { ax, at, it: { mesh: gfx.mesh(g.build()), prog: 'unlit', blend: 'add', intensity: 0.3, color: [0.35, 0.75, 1, 1], visible: true, layer: 1 } }; };
    if (!foundry && !ocean) this.edges = [grid('x', b.minX), grid('x', b.maxX), grid('z', b.minZ), grid('z', b.maxZ), grid('y', b.y0), grid('y', b.y1)];
    else { // Foundry Trench: the walls from the deck up and the ceiling (the station's deck is the floor); Pelagos: from the sea up
      const lo = ocean ? 0 : arena.def.deck - 0.6, side = (ax, at) => { const g = new Geo().mat(0, 0.4, 1, 0), C = [1, 1, 1, 1], S = 50, t = 0.7, H = b.y1 - lo, yc = (b.y1 + lo) / 2;
        for (let u = -b.half; u <= b.half + 0.1; u += S) { if (ax === 'x') g.at(at, yc, b.cz + u).box(t, H, t, C); else g.at(b.cx + u, yc, at).box(t, H, t, C); }
        for (let y = lo; y <= b.y1 + 0.1; y += S) { if (ax === 'x') g.at(at, y, b.cz).box(t, t, 2 * b.half, C); else g.at(b.cx, y, at).box(2 * b.half, t, t, C); }
        return { ax, at, it: { mesh: gfx.mesh(g.build()), prog: 'unlit', blend: 'add', intensity: 0.3, color: [0.35, 0.75, 1, 1], visible: true, layer: 1 } }; };
      this.edges = [side('x', b.minX), side('x', b.maxX), side('z', b.minZ), side('z', b.maxZ), grid('y', b.y1)]; }
    // the zone: a glowing cylinder (unit radius and height, scaled to the zone each frame) with bright bands and ribs
    const zg = new Geo().mat(0, 0.4, 1, 0);
    zg.at(0, 0.5, 0, QX(-90)).cyl(1, 1, 1, 128, [0.35, 0.12, 0.06, 1], false);
    for (let k = 0; k <= 12; k++) zg.at(0, k / 12, 0, QX(-90)).cyl(1.002, 1.002, 0.004, 128, [1, 0.45, 0.2, 1], false);
    for (let k = 0; k < 64; k++) { const a = k / 64 * Math.PI * 2; zg.at(Math.sin(a) * 1.003, 0.5, Math.cos(a) * 1.003, QY(a * 180 / Math.PI)).box(0.003, 1, 0.0005, [1, 0.5, 0.25, 1]); }
    this.zoneIt = { mesh: gfx.mesh(zg.build()), prog: 'unlit', blend: 'add', pos: new Vec3(), quat: new Quat(), sx: 1, sy: 1, sz: 1, intensity: 0.8, color: [1, 1, 1, 1], visible: true, layer: 1 };
    this.relief = []; this.reliefItems = [];
    this.lanePos = [0, 0, 0];
  }
  // everything to draw (the ships come from the round's own view)
  items() {
    const out = this.base.slice(); if (this.fw) for (const it of this.fw.items) out.push(it); if (this.pw) for (const it of this.pw.items) out.push(it);
    for (const s of this.structs) out.push(s.it);
    for (const p of this.pods) out.push(p.it);
    for (const v of this.veh) out.push(v);
    for (const g of this.gates) out.push(g.b, g.s);
    for (const c of this.cellIt) { out.push(c.it); if (c.ring) out.push(c.ring); }
    for (const e of this.edges) out.push(e.it);
    out.push(this.zoneIt);
    for (const it of this.reliefItems) out.push(it);
    return out;
  }
  // per frame: the moving traffic at the round's clock, pickups, the edge and the zone, the city's ambient life
  update(dt, t, round, fx, cam) {
    const A = this.arena, time = round.time, b = A.bounds, c = cam.pos;
    if (this.ocean) this.ambientOcean(dt, t, round, fx, cam); else this.course.ambient(dt, t, fx, cam, time);
    if (this.fw && (this.smokeT -= dt) < 0) { this.smokeT = 0.1; for (const s of A.flay.stacks) if (s.distSq(c) < 4e6 && Math.random() < 0.3) fx.spawn(s.x + (Math.random() - 0.5) * 6, s.y, s.z + (Math.random() - 0.5) * 6, 3, 8 + Math.random() * 5, 3, 5, 18, 70, 0.09, 0.075, 0.07, 0.5, false, 0.05); }
    for (const g of this.gates) { const live = round.state === 'fighting', on = live && A.laserOn(g.L, time), warn = live && !on && A.laserOn(g.L, time + 0.6); g.b.visible = on; g.s.visible = on || warn;
      // V31: steady while on, fading in over the warning (it flickered at random and strobed)
      let ramp = 0; if (warn) for (let k = 1; k <= 6; k++) if (A.laserOn(g.L, time + k * 0.1)) { ramp = 1 - (k - 1) / 6; break; }
      g.s.intensity = on ? 0.6 : 0.3 * ramp; if ((on || warn) && c.dist(g.strobe) < 500) fx.bbAdd.add(g.strobe.x, g.strobe.y, g.strobe.z, 3, 4, 0.5, 0.2, on ? 0.8 : 0.8 * ramp); }
    for (const p of this.pods) A.podPos(p.L, p.k, time, p.it.pos);
    for (const s of this.structs) { if (s.s.kind === 'ring') { const wave = 0.5 + 0.5 * Math.sin(s.s.s * 0.035 - t * 9); s.it.intensity = 0.6 + 3.4 * Math.pow(wave, 6); } else if (s.s.kind === 'energy') s.it.intensity = 1.8 + Math.sin(t * 7) * 0.6; }
    // vehicles, with head and tail lights
    const n = [0, 0, 0, 0], P = this.lanePos;
    for (const L of A.lanes) for (let k = 0; k < L.n; k++) { const sg = A.vehiclePos(L, k, time, P), T = L.type, hx = L.ax ? 0 : sg, hz = L.ax ? sg : 0;
      tq.setAxisAngle(0, 1, 0, Math.atan2(hx, hz)); mat4.compose(mc, tv.set(P[0], P[1], P[2]), tq, 1, 1, 1); this.gfx.setInstance(this.veh[T].mesh, n[T]++, mc, 1, 1, 1, 1);
      const dx = P[0] - c.x, dy = P[1] - c.y, dz = P[2] - c.z, dd = dx * dx + dy * dy + dz * dz; if (dd > 6.25e6) continue;
      const s = Math.max(1.2, Math.sqrt(dd) * 0.0035), fl = T >= 2 ? 7 : 2.8;
      fx.bbAdd.add(P[0] + hx * fl, P[1], P[2] + hz * fl, s, 2.6, 2.5, 2.2, 0.85); fx.bbAdd.add(P[0] - hx * fl, P[1], P[2] - hz * fl, s, 2.8, 0.25, 0.15, 0.8); }
    this.veh.forEach((v, T) => this.gfx.uploadInstances(v.mesh, n[T]));
    if (A.deck && round.player && !round.player.wrecked) { const p = round.player.ship.pos, i = A.inTrench(p.x, p.y, p.z) ? A.trenchSample(p.x, p.z) : -1; this.glow = i >= 0 ? { pos: new Vec3(p.x, A.track.pointAt(i, 0, -A.track.h[i] - 2.5).y, p.z), col: [2.4, 0.9, 0.25], range: 26 } : null; } else this.glow = null;
    // pickups
    for (const x of this.cellIt) { const rc = round.cells[x.k], on = rc ? rc.active : true; x.it.visible = on; if (x.ring) x.ring.visible = on; if (!on) continue;
      const p = x.it.pos; p.copy(x.c.p); p.y += Math.sin(t * 2 + x.k) * 0.3; x.it.quat.setAxisAngle(0, 1, 0, t * 2.2 + x.k); const col = CELL_COL[x.c.kind];
      if (x.ring) { x.ring.pos.copy(p); x.ring.quat.setAxisAngle(0, 1, 0, t * 1.3).multiply(QX(70)); }
      if (p.distSq(c) < 4e6) { fx.bbAdd.add(p.x, p.y, p.z, 3.8, col[0] * 0.9, col[1] * 0.9, col[2], 0.35); fx.bbAdd.add(p.x, p.y, p.z, 6, col[0] * 0.5, col[1] * 0.5, col[2] * 0.6, 0.6, 0, 0, 0, -1); } }
    // the edge: brighter the nearer the camera is to a face
    const open = !!A.deck; // Foundry Trench: open sky above, so its ceiling brightens later and less
    for (const e of this.edges) { const d = e.ax === 'x' ? Math.abs(c.x - e.at) : e.ax === 'z' ? Math.abs(c.z - e.at) : Math.abs(c.y - e.at), k = clamp(1 - d / (open && e.ax === 'y' ? 200 : 450), 0, 1);
      e.it.intensity = (e.ax === 'y' ? (open ? 0.07 : 0.12) : 0.22) + (open && e.ax === 'y' ? 1.8 : 2.6) * k * k * (0.85 + 0.15 * Math.sin(t * 5)); }
    // the zone's wall
    const z = round.zone, zi = this.zoneIt; zi.pos.set(z.x, b.y0 - 200, z.z); zi.sx = zi.sz = Math.max(1, z.r); zi.sy = b.y1 - b.y0 + 400;
    zi.visible = round.state !== 'countdown' && z.r > 1; const dz = Math.abs(Math.hypot(c.x - z.x, c.z - z.z) - z.r);
    zi.intensity = (0.35 + 0.65 * clamp(1 - dz / 600, 0, 1)) * (z.shrinking ? 1.25 + 0.25 * Math.sin(t * 6) : 1) * (z.dps > 0 ? 1.2 : 0.7);
    zi.bs = { x: z.x, y: (b.y0 + b.y1) / 2, z: z.z, r: z.r + 600 };
  }
  // Pelagos: the course's ambient life (the ships that skim the waves throw spray), the foam of the field's installations
  // with the course's own, the flare flames and their smoke, the warning beacons (V31: burning steadily; they blinked)
  ambientOcean(dt, t, round, fx, cam) {
    const A = this.arena, c = cam.pos, L = A.play, ships = []; for (const r of round.racers) if (!r.wrecked) ships.push(r.ship);
    // the round's clock (the swell, the buoys and the movers collide on it); in the countdown, when nothing flies, it runs up to 0 so the sea is not still
    this.course.ambient(dt, t, fx, cam, round.state === 'countdown' ? -Math.max(0, round.countdown) : round.time, ships, this.foam);
    if ((this.flameT -= dt) < 0) { this.flameT = 0.05; for (const f of L.flames) { const dx = f.x - c.x, dz = f.z - c.z; if (dx * dx + dz * dz > 2e7) continue; const s = f.s;
      fx.spawn(f.x, f.y, f.z, 2 + Math.random() * 2, 6 + Math.random() * 6, 1, 0.5, 4 * s, 9 * s, 3.4, 1.4, 0.35, 0.9, true, 0.6); if (Math.random() < 0.5) fx.spawn(f.x, f.y + 8 * s, f.z, 6, 7, 2, 5, 8 * s, 40 * s, 0.07, 0.065, 0.06, 0.5, false, 0.15); } }
    for (const f of L.flames) { const dx = f.x - c.x, dz = f.z - c.z; if (dx * dx + dz * dz > 8.1e7) continue; const fl = 0.92 + 0.08 * Math.sin(t * 1.7 + f.x) /* V31: a slow sway, not a flicker */, s = f.s;
      fx.bbAdd.add(f.x, f.y + 1, f.z, 3.2 * s, 3.4, 2.2, 0.9, fl); fx.bbAdd.add(f.x + 2 * s, f.y + 9 * s, f.z + s, 4 * s, 2.8, 1.1, 0.25, 0.8 * fl, 0.22, 1, 0.1, 20 * s * (0.8 + 0.3 * fl)); fx.bbAdd.add(f.x, f.y + 4, f.z, 22 * s, 0.5, 0.22, 0.06, 0.4 * fl); }
    for (const l of L.beacons) { const dx = l.x - c.x, dz = l.z - c.z; if (dx * dx + dz * dz > 3.6e7) continue; fx.bbAdd.add(l.x, l.y, l.z, l.s, l.c[0], l.c[1], l.c[2], 1); }
  }
  // ion bolts: a white-hot core, a glow and a long trail in the shooter's accent colour, never smaller than a few
  // pixels on screen; muzzle flashes are effects (see game.js)
  bolts(round, fx, cam, accentOf, H) {
    const px = 2 * Math.tan((cam.fov || 70) * Math.PI / 360) / Math.max(200, H); // metres per pixel at 1 m
    for (const p of round.projectiles) { const d = p.pos.dist(cam.pos), m = d * px, col = accentOf(p.owner), sp = p.vel.len() || 1;
      const core = Math.max(0.5, m * 6), glow = Math.max(3, m * 16), len = Math.min(80, 30 + d * 0.05), tw = Math.max(0.7, m * 4); // at least 6, 16 and 4 pixels
      fx.bbAdd.add(p.pos.x - p.vel.x / sp * len * 0.5, p.pos.y - p.vel.y / sp * len * 0.5, p.pos.z - p.vel.z / sp * len * 0.5, tw, col[0] * 2.6, col[1] * 2.6, col[2] * 2.6, 0.9, p.vel.x, p.vel.y, p.vel.z, len);
      fx.bbAdd.add(p.pos.x, p.pos.y, p.pos.z, core, 5, 5, 5, 1, p.vel.x, p.vel.y, p.vel.z, Math.max(4, core * 6));
      fx.bbAdd.add(p.pos.x, p.pos.y, p.pos.z, glow, col[0] * 2.4, col[1] * 2.4, col[2] * 2.4, 0.8); fx.bbAdd.add(p.pos.x, p.pos.y, p.pos.z, glow * 2.2, col[0] * 0.9, col[1] * 0.9, col[2] * 0.9, 0.45, 0, 0, 0, -1);
      if (Math.random() < 0.6) fx.spawn(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, 0.45, 0.5, 0.05, col[0] * 2.4, col[1] * 2.4, col[2] * 2.4, 0.8, true, 2); }
  }

  // visibility: the course's buildings (frustum, occlusion, screen-size LOD, the same as in the race), and facade relief
  // on the buildings nearest to the camera, wherever it is, in the altitude band around it
  cull(cam, dt) {
    const C = this.course, B = C.blocks, fr = C.fr, ocl = C.ocl, gfx = this.gfx, cp = cam.pos;
    if (this.fw) { const f = this.ffr.set(cam, gfx); for (const S of this.fw.sets) S.update(f); } // Foundry Trench: the station's modules (frustum, size, LOD); its chunks and tiles are culled by the renderer
    if (this.pw) { const f = this.pfr.set(cam, gfx); for (const S of this.pw.sets) S.update(f); this.course.cull(cam); } // Pelagos: the field's modules; the course's installations' fine detail (as in the race)
    if (!B) return;
    fr.set(cam, gfx); ocl.begin(cam, gfx);
    for (const o of B.occl) { const dx = o.x - cp.x, dy = o.y - cp.y, dz = o.z - cp.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 9e6 || !fr.sphere(o.x, o.y, o.z, Math.sqrt(o.a))) continue; ocl.offer(o.c, o.a / Math.max(d2, 100), o); }
    ocl.rasterize(48); for (const S of B.sets) S.update(fr);
    const far = gfx.cfg.msaa === 0 ? 0 : gfx.cfg.ao ? 440 : 340, near = far * 0.7, MAXLIVE = 14;
    if (!this.cand) this.cand = this.arena.buildings.map(I => ({ I, e: I.tag.e, lo: [I.x0, I.y0, I.z0], hi: [I.x1, I.y1, I.z1], it: null, d: 1e9, y: 0 })).filter(h => B.heroOf(h.e, [0, 1]));
    // V30: a dropped relief mesh is freed one frame later: this frame's draw list was gathered before this cull and may
    // still hold it (WebGL skipped that draw with "attempt to use a deleted object")
    const Q = this.reliefFree || (this.reliefFree = []); for (const m of Q) gfx.freeMesh(m); Q.length = 0;
    const L = this.relief, items = this.reliefItems, drop = h => { Q.push(h.it.mesh); items.splice(items.indexOf(h.it), 1); L.splice(L.indexOf(h), 1); h.it = null; };
    for (const h of this.cand) h.d = Math.hypot(Math.max(h.lo[0] - cp.x, 0, cp.x - h.hi[0]), Math.max(h.lo[1] - cp.y, 0, cp.y - h.hi[1]), Math.max(h.lo[2] - cp.z, 0, cp.z - h.hi[2]));
    if (far > 0) {
      // a relief built for another altitude band goes (the camera has climbed or dived since)
      for (const h of L.slice()) if (Math.abs(cp.y - h.y) > 110 && h.it.fade < 0.05) drop(h);
      let best = null; for (const h of this.cand) if (!h.it && h.d < far + 160 && (!best || h.d < best.d)) best = h; // one new relief per frame at most
      if (best && L.length >= MAXLIVE) { let worst = null; for (const h of L) if (!worst || h.d > worst.d) worst = h; if (worst.d > best.d + 100) drop(worst); else best = null; }
      if (!best) { let stale = null; for (const h of L) if (Math.abs(cp.y - h.y) > 110 && (!stale || h.d < stale.d)) stale = h; if (stale) { drop(stale); best = stale; } } // rebuild the nearest stale one for the new band
      if (best) { const hero = B.heroOf(best.e, [cp.y - 320, cp.y + 280]); best.y = cp.y;
        if (hero) { best.it = { mesh: gfx.mesh(heroRelief(hero).build()), prog: 'pbrFade', fade: 0, ft: 0, visible: false, cast: true, bs: { x: hero.c.x, y: hero.c.y, z: hero.c.z, r: hero.r } }; items.push(best.it); L.push(best); } }
    }
    for (const h of L) { const it = h.it; it.ft = Math.min(1, it.ft + (dt || 0.016) * 1.6); it.fade = far > 0 ? Math.min(it.ft, clamp((far - h.d) / (far - near), 0, 1)) : 0; it.visible = it.fade > 0; it.cast = h.d < 240; }
  }
  // the relief meshes go when the arena is left
  release() { for (const h of this.relief) if (h.it) { this.gfx.freeMesh(h.it.mesh); h.it = null; } for (const m of this.reliefFree || []) this.gfx.freeMesh(m); if (this.reliefFree) this.reliefFree.length = 0; this.relief.length = 0; this.reliefItems.length = 0; }

  // lights: the player's engines, the nearest bolt, recent flashes, a holo board nearby
  lights(me, vis, cam, round, flashes, accentOf) {
    const out = [];
    if (me && !me.wrecked && vis) { const s = me.ship, b = s.boosting || s.padTimer > 0, a = s.def.accent; shipAxes(vis.q, F, U, R); out.push({ pos: tv.copy(vis.p).addScaled(F, -3).clone(), col: a.map(c => (0.4 + c) * (b ? 3.2 : 1.4)), range: b ? 26 : 16 }); }
    let best = null, bd = 1e9; for (const p of round.projectiles) { const d = p.pos.dist(cam.pos); if (d < bd) { bd = d; best = p; } }
    if (best && bd < 260) { const col = accentOf(best.owner); out.push({ pos: best.pos.clone(), col: col.map(c => c * 4.5), range: 34 }); }
    for (const f of flashes.slice().reverse()) { if (out.length >= 3) break; const k = f.ttl / f.max; out.push({ pos: f.pos, col: f.col.map(c => c * k), range: f.range }); }
    if (this.arena.deck) { if (this.glow) out.push(this.glow); } // Foundry Trench: the slag's glow from below, in the trench (as in the race)
    else if (this.course.light && me) { const l = this.course.light(me, cam); if (l) out.push(l); }
    return out.slice(0, 4);
  }
}
