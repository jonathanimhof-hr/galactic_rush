// GALACTIC RUSH V13 — Battle Royale: one round, simulated. Six ships in an arena (src/br/arena.js), everyone against
// everyone, no respawn; the last ship flying wins. Deterministic like the race: a fixed step (SIM_DT), and the result
// depends only on the seed, the pilots and the controls fed in; nothing here reads a clock, the renderer or the DOM.
// The ships are the race's ships: the same stats (with upgrades), the same flight model (sim/flight.js) with one
// difference in how it is driven: there is no automatic forward flight. Thrust is on only while the thrust control (or
// the boost, or a boost pad) is active; released, the ship slows on its normal drag and hovers. The auto-level turns
// the ship toward the world's vertical (+Y), and there is no steering assist toward a course.
import { Vec3, clamp, makeRng } from '../math.js';
import { createShipState, stepFlight, shipAxes } from '../sim/flight.js';
import { HANDLING } from '../sim/race.js';
import { shipById } from '../config.js';
import { CombatAI } from './ai.js';

// The rules. Start values from the V13 brief, balanced with AI-only rounds (tests/v13-ai-rounds.mjs).
export const RULES = {
  countdown: 3.6, spawnProtect: 3,
  // the ion cannon: the race's bolt (speed, homing, 10 hull), unlimited ammunition, heat instead of charges
  fireRate: 0.6, boltSpeed: 520, boltLife: 1.6, boltDamage: 10, boltRadius: 4.5, homing: 3.2, lockCone: 0.35, lockRange: 450,
  heatPerShot: 0.155, coolFiring: 0.045, coolIdle: 0.3, coolDelay: 0.9, overheat: 2.5, // about 8 shots in a row, then 2.5 s of cooling
  stun: 0.35, stunImmune: 1.5, hitSlow: 0.86,
  shieldTime: 3, shieldCharges: 2,
  cellRespawn: 7, shieldCellRespawn: 20, cellBoost: 0.3, cellRadius: 5.5, padTime: 1.3,
  killWindow: 5,
  // the field's edge: a soft push back in, never damage
  edgeWarn: 70, edgePull: 1.5, edgeDamp: 4, edgeHard: 50, boltEdge: 60,
  // the zone: a vertical cylinder that shrinks in stages; outside it, hull damage per second that rises with every stage
  zone: { start: 60, every: 45, shrink: 20, radii: [1500, 1000, 680, 440, 270, 150], dps: [0, 2, 4, 7, 11, 16], collapseAfter: 50, collapse: 40, collapseDps: 22 },
};
const UP = new Vec3(0, 1, 0), F = new Vec3(), U = new Vec3(), R = new Vec3(), tmp = new Vec3(), tmp2 = new Vec3(), nrm = new Vec3(), C = {}, D3 = [0, 0, 0];
const AXES = ['x', 'y', 'z'];
const NOCTRL = { pitch: 0, yaw: 0, roll: 0, thrust: false, boost: false, brake: false, drift: false, fire: false, shield: false };
const scaleDef = (d, H) => H ? { ...d, maxSpeed: d.maxSpeed * H.speed, accel: d.accel * H.accel, drag: d.drag * H.speed, brakeDecel: d.brakeDecel * H.speed } : d; // as the race scales the field (sim/race.js)

export class BattleRound {
  // o: { arena, pilots: [{ name, shipId, def (upgraded stats, optional), isPlayer, paint, livery, level (AI: src/br/ai.js LEVELS entry) }],
  //      seed, handling ('relaxed' | 'classic'), sens, countdown, autopilot (the player's ship is flown by the AI: tests), rules }
  constructor(o) {
    this.arena = o.arena; this.rules = o.rules || RULES; this.seed = (o.seed >>> 0) || 1; this.rng = makeRng(this.seed);
    this.H = HANDLING[o.handling] || null; this.sens = o.sens || 1; this.handling = this.H ? o.handling : 'classic';
    this.events = []; this.projectiles = []; this.time = 0; this.tick = 0; this.countdown = o.countdown ?? this.rules.countdown; this.state = this.countdown > 0 ? 'countdown' : 'fighting'; this.lastCount = 4;
    const spawns = this.arena.spawns, order = spawns.map((s, k) => k); for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(this.rng() * (k + 1)), w = order[k]; order[k] = order[j]; order[j] = w; } // who starts where: by the seed
    this.racers = o.pilots.map((cfg, id) => {
      const def = scaleDef(cfg.def || shipById(cfg.shipId), this.H), ship = createShipState(def), sp = spawns[order[id % order.length]];
      ship.pos.copy(sp.p); ship.prevPos.copy(sp.p); ship.quat.copy(sp.quat); ship.prevQuat.copy(sp.quat); ship.throttle = 0;
      const r = { id, name: cfg.name, isPlayer: !!cfg.isPlayer, shipId: cfg.shipId, paint: cfg.paint, livery: cfg.livery, ship, ctrl: { ...NOCTRL }, wrecked: false, spawn: sp,
        shieldCharges: this.rules.shieldCharges, heat: 0, overheat: 0, fireCd: 0, sinceShot: 9, stunImmune: 0, lastHitBy: null, lastHitT: -99, safe: new Vec3().copy(sp.p),
        kills: 0, dealt: 0, taken: 0, shots: 0, hits: 0, crashes: 0, survived: 0, place: 0, outBy: null, outCause: null, outAt: null, zoneT: 0, edge: 1e9, hull0: def.hull,
        soft: !!cfg.isPlayer && this.H ? this.H : null };
      if (!cfg.isPlayer || o.autopilot) r.ai = new CombatAI(this, r, cfg.level, (this.seed * 2654435761 + id * 40503 + 17) >>> 0);
      return r;
    });
    if (this.state === 'fighting') for (const r of this.racers) r.ship.invuln = this.rules.spawnProtect; // no countdown (tests): the spawn protection from the start
    const bb = this.arena.bounds; this.lo = [bb.minX, bb.y0, bb.minZ]; this.hi = [bb.maxX, bb.y1, bb.maxZ];
    this.player = this.racers.find(r => r.isPlayer) || null; this.alive = this.racers.length; this.winner = null; this.order = []; // order: eliminated pilots, first out first
    this.cells = this.arena.cells.map((c, k) => ({ k, p: c.p, kind: c.kind, active: true, timer: 0 }));
    // the zone's final centre: by the seed, inside the field, over mostly free air
    const b = this.arena.bounds, Z = this.rules.zone, zr = Z.radii[Z.radii.length - 1], m = (this.arena.def.zone && this.arena.def.zone.margin) || 180; let zx = b.cx, zz = b.cz;
    for (let tries = 0; tries < 60; tries++) { const x = b.cx + this.rng.range(-(b.half - m - zr), b.half - m - zr), z = b.cz + this.rng.range(-(b.half - m - zr), b.half - m - zr); let free = 0;
      for (let k = 0; k < 24; k++) { const a = k * 2.399963, rr = zr * Math.sqrt((k + 0.5) / 24) * 0.9, y = b.yAir + 60 + ((k * 7) % 24) / 24 * (b.y1 - b.yAir - 120); if (this.arena.nav.reachable(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr)) free++; }
      const mid = (b.yAir + b.y1) / 2, centre = this.arena.nav.reachable(x, mid, z) && this.arena.nav.reachable(x, mid + 100, z); // the centre itself in free air, not in a building
      if ((free >= 14 && centre) || tries === 59) { zx = x; zz = z; break; } }
    this.zone = { fx: zx, fz: zz, x: b.cx, z: b.cz, r: Z.radii[0], stage: 0, shrinking: false, next: Z.start, dps: 0, tx: b.cx, tz: b.cz, tr: Z.radii[0] };
  }
  emit(type, r, data) { this.events.push({ type, r, ...data }); }

  // the zone at round time t: centre, radius, stage, damage per second outside, seconds to the next change
  zoneAt(t, out = this.zone) {
    const Z = this.rules.zone, n = Z.radii.length - 1, b = this.arena.bounds, at = s => { const k = (Z.radii[0] - Z.radii[s]) / (Z.radii[0] - Z.radii[n]); return [b.cx + (out.fx - b.cx) * k, b.cz + (out.fz - b.cz) * k, Z.radii[s]]; };
    const endT = Z.start + (n - 1) * Z.every + Z.shrink, colT = endT + Z.collapseAfter;
    if (t < Z.start) { const [x, z, r] = at(0), [tx, tz, tr] = at(1); out.x = x; out.z = z; out.r = r; out.stage = 0; out.shrinking = false; out.next = Z.start - t; out.dps = 0; out.tx = tx; out.tz = tz; out.tr = tr; return out; }
    if (t >= colT) { const k = clamp((t - colT) / Z.collapse, 0, 1), [x, z, r] = at(n); out.x = x; out.z = z; out.r = r * (1 - k); out.stage = n + 1; out.shrinking = k < 1; out.next = Math.max(0, colT + Z.collapse - t); out.dps = Z.collapseDps; out.tx = x; out.tz = z; out.tr = 0; return out; }
    const s = Math.min(n, 1 + Math.floor((t - Z.start) / Z.every)), u = t - (Z.start + (s - 1) * Z.every), k = clamp(u / Z.shrink, 0, 1), e = k * k * (3 - 2 * k), A = at(s - 1), B = at(s);
    out.x = A[0] + (B[0] - A[0]) * e; out.z = A[1] + (B[1] - A[1]) * e; out.r = A[2] + (B[2] - A[2]) * e; out.stage = s; out.shrinking = k < 1; out.dps = Z.dps[s];
    out.next = k < 1 ? Z.shrink - u : (s < n ? Z.every - u : colT - t); const T = k < 1 ? B : (s < n ? at(s + 1) : [B[0], B[1], 0]); out.tx = T[0]; out.tz = T[1]; out.tr = T[2];
    return out;
  }

  step(dt, playerCtrl) {
    const RU = this.rules;
    for (const r of this.racers) { r.ship.prevPos.copy(r.ship.pos); r.ship.prevQuat.copy(r.ship.quat); }
    if (this.state === 'countdown') {
      this.countdown -= dt; const n = Math.ceil(this.countdown);
      if (n !== this.lastCount && n >= 1 && n <= 3) this.emit('count', null, { n }); this.lastCount = n;
      if (this.countdown <= 0) { this.state = 'fighting'; this.emit('go', null, {}); for (const r of this.racers) r.ship.invuln = RU.spawnProtect; }
      return;
    }
    if (this.state === 'finished') { this.time += dt; this.tick++; this.stepProjectiles(dt); return; }
    this.time += dt; this.tick++;
    const z = this.zoneAt(this.time), stageBefore = this.zoneStage | 0; if (z.stage !== stageBefore) { this.zoneStage = z.stage; this.emit('zone', null, { stage: z.stage }); }
    for (const r of this.racers) {
      if (r.wrecked) continue;
      const s = r.ship, c = r.ai ? r.ai.update(dt) : (playerCtrl || NOCTRL); r.ctrl = c;
      // thrust: only while the thrust control is held; the boost and a boost pad carry their own thrust
      const boosting = !!c.boost && s.boost > 0.5 && s.stun <= 0 && !c.brake;
      s.throttle = c.thrust || boosting || s.padTimer > 0 ? 1 : 0;
      const ev = stepFlight(s, c, dt, { up: UP, tan: null, assist: 0, sens: r.isPlayer && !r.ai ? this.sens : 1 });
      if (ev === 'driftBoost') this.emit('driftBoost', r, {});
      r.stunImmune = Math.max(0, r.stunImmune - dt); r.fireCd -= dt; r.sinceShot += dt; r.survived = this.time;
      // heat: cools slowly while firing, faster once the cannon has rested; an overheated cannon is locked until it has cooled
      if (r.overheat > 0) { r.overheat -= dt; r.heat = Math.max(0, r.overheat / RU.overheat); if (r.overheat <= 0) { r.heat = 0; this.emit('cooled', r, {}); } }
      else r.heat = Math.max(0, r.heat - (r.sinceShot > RU.coolDelay ? RU.coolIdle : RU.coolFiring) * dt);
      if (c.fire) this.fire(r);
      if (c.shield && r.shieldCharges > 0 && s.shield <= 0) { r.shieldCharges--; s.shield = RU.shieldTime; this.emit('shield', r, {}); }
      this.collideWorld(r);
      if (this.arena.lasers.length) this.laserGates(r);
      this.edge(r, dt);
      this.pickups(r);
      // the zone
      const dz = Math.hypot(s.pos.x - z.x, s.pos.z - z.z) - z.r; r.outside = dz > 0; r.zoneDist = dz;
      if (dz > 0 && z.dps > 0) { r.zoneT += dt; this.hurt(r, null, z.dps * dt, 'zone'); } else r.zoneT = 0;
    }
    this.shipCollisions();
    for (const c of this.cells) if (!c.active && (c.timer -= dt) <= 0) c.active = true;
    this.stepProjectiles(dt);
    this.eliminate();
  }

  // --- weapons ---
  canFire(r) { return !r.wrecked && r.fireCd <= 0 && r.overheat <= 0 && r.ship.stun <= 0 && this.state === 'fighting'; }
  fire(r) {
    if (!this.canFire(r)) return false; const RU = this.rules, s = r.ship;
    r.fireCd = RU.fireRate; r.sinceShot = 0; r.shots++; r.heat += RU.heatPerShot;
    if (r.heat >= 1) { r.heat = 1; r.overheat = RU.overheat; this.emit('overheat', r, {}); }
    shipAxes(s.quat, F, U); const fwd = F.clone(), nose = s.def.radius + 0.3;
    const blocked = this.arena.world.raycast(s.pos.x, s.pos.y, s.pos.z, fwd.x, fwd.y, fwd.z, nose); // the muzzle against a wall: the bolt ends there
    const target = this.lockTarget(r), p = { pos: new Vec3().copy(s.pos).addScaled(fwd, blocked >= 0 ? blocked : nose), prev: new Vec3(), vel: new Vec3().copy(fwd).scale(Math.max(0, s.vel.dot(fwd)) + RU.boltSpeed), owner: r, target, life: RU.boltLife, id: this.shotId = (this.shotId | 0) + 1 };
    p.prev.copy(p.pos); this.emit('fire', r, { pos: p.pos.clone(), dir: fwd });
    if (blocked >= 0) this.emit('boltEnd', null, { pos: p.pos.clone(), solid: true, by: r }); else this.projectiles.push(p);
    return true;
  }
  // the pilot the bolt's homing would go for: nearest in the cone ahead, in range, and in plain sight
  lockTarget(r, cone = this.rules.lockCone, range = this.rules.lockRange) {
    shipAxes(r.ship.quat, F, U); let best = null, bd = range; const p = r.ship.pos, cc = Math.cos(cone);
    for (const o of this.racers) { if (o === r || o.wrecked) continue; tmp.subVectors(o.ship.pos, p); const d = tmp.len(); if (d < bd && d > 5 && tmp.dot(F) / d > cc && this.sees(p, o.ship.pos)) { best = o; bd = d; } }
    return best;
  }
  // a free line between two points: nothing solid and no traffic in between
  sees(a, b) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz); if (l < 1e-6) return true;
    return this.arena.world.raycast(a.x, a.y, a.z, dx / l, dy / l, dz / l, l) < 0 && this.arena.trafficRay(a.x, a.y, a.z, dx / l, dy / l, dz / l, l, this.time) < 0; }
  stepProjectiles(dt) {
    const P = this.projectiles, RU = this.rules, W = this.arena.world;
    for (let k = P.length - 1; k >= 0; k--) {
      const p = P[k]; p.life -= dt;
      // homing: the race's turn rate, steering at the point where the target will be when the bolt gets there (the race
      // steers at where the target is now, which pulls a bolt fired with the right lead off its course: README, V13)
      if (p.target && !p.target.wrecked) { const ts = p.target.ship, sp = p.vel.len(); tmp.subVectors(ts.pos, p.pos); tmp.addScaled(ts.vel, tmp.len() / sp).normalize();
        F.copy(p.vel).scale(1 / sp); if (F.dot(tmp) > 0.5) { F.lerp(tmp, Math.min(1, RU.homing * dt)).normalize(); p.vel.copy(F).scale(sp); } }
      p.prev.copy(p.pos); p.pos.addScaled(p.vel, dt);
      const dx = p.pos.x - p.prev.x, dy = p.pos.y - p.prev.y, dz = p.pos.z - p.prev.z, len = Math.hypot(dx, dy, dz) || 1e-9, ux = dx / len, uy = dy / len, uz = dz / len;
      // what the bolt meets first on this step: a ship, a building or other solid, a vehicle
      let tHit = len, what = null, who = null;
      for (const o of this.racers) { if (o === p.owner || o.wrecked) continue; const s = o.ship; // the ship's own movement during the step counts (closest approach of the two paths)
        const ax = p.prev.x - s.prevPos.x, ay = p.prev.y - s.prevPos.y, az = p.prev.z - s.prevPos.z, bx = dx - (s.pos.x - s.prevPos.x), by = dy - (s.pos.y - s.prevPos.y), bz = dz - (s.pos.z - s.prevPos.z), bb = bx * bx + by * by + bz * bz;
        const u = bb > 1e-12 ? clamp(-(ax * bx + ay * by + az * bz) / bb, 0, 1) : 0, cx = ax + bx * u, cy = ay + by * u, cz = az + bz * u;
        if (cx * cx + cy * cy + cz * cz < RU.boltRadius * RU.boltRadius && u * len <= tHit) { tHit = u * len; what = 'ship'; who = o; } }
      const tw = W.raycast(p.prev.x, p.prev.y, p.prev.z, ux, uy, uz, tHit); if (tw >= 0) { tHit = tw; what = 'solid'; who = null; }
      const tt = this.arena.trafficRay(p.prev.x, p.prev.y, p.prev.z, ux, uy, uz, tHit, this.time); if (tt >= 0) { tHit = tt; what = 'solid'; who = null; }
      if (what) { p.pos.set(p.prev.x + ux * tHit, p.prev.y + uy * tHit, p.prev.z + uz * tHit); }
      if (what === 'ship') {
        const o = who, s = o.ship;
        if (s.shield > 0 || s.invuln > 0) this.emit('shieldBlock', o, { pos: p.pos.clone(), by: p.owner });
        else { p.owner.hits++; if (o.stunImmune <= 0) { s.stun = RU.stun; s.vel.scale(RU.hitSlow); o.stunImmune = RU.stun + RU.stunImmune; }
          this.emit('ionHit', o, { by: p.owner, pos: p.pos.clone(), dir: new Vec3(ux, uy, uz) }); this.hurt(o, p.owner, RU.boltDamage, 'bolt'); }
        P.splice(k, 1); continue;
      }
      if (what === 'solid') { this.emit('boltEnd', null, { pos: p.pos.clone(), solid: true, by: p.owner }); P.splice(k, 1); continue; }
      // a bolt's life ends after 1.6 s, and the field's energy edge absorbs it 60 m outside (beyond any ship; every building
      // nearer than that is hit first: the colliders reach 150 m out)
      if (p.life <= 0) { this.emit('boltEnd', null, { pos: p.pos.clone(), by: p.owner }); P.splice(k, 1); }
      else if (this.arena.deck && p.pos.y < this.arena.floorY(p.pos.x, p.pos.z)) { this.emit('boltEnd', null, { pos: p.pos.clone(), by: p.owner, edge: true }); P.splice(k, 1); } // Foundry Trench: the energy floor at deck level
      else if (!this.arena.inField(p.pos.x, p.pos.y, p.pos.z, -RU.boltEdge)) { this.emit('boltEnd', null, { pos: p.pos.clone(), by: p.owner, edge: true }); P.splice(k, 1); }
    }
  }

  // --- damage and elimination ---
  // hull damage to r, made by `by` (a pilot or null); cause: 'bolt' | 'ram' | 'wall' | 'traffic' | 'zone'
  hurt(r, by, amount, cause) {
    if (r.wrecked || amount <= 0) return; const s = r.ship, a = Math.min(amount, Math.max(0, s.hull)); s.hull -= amount; r.taken += a;
    if (by && by !== r) { by.dealt += a; r.lastHitBy = by; r.lastHitT = this.time; }
    if (s.hull <= 0 && !r.dying) { r.dying = { cause, over: -s.hull }; }
  }
  // the race's damage rule for collisions: a tenth with shield or spawn protection, less for heavier ships
  bump(r, amount, power, dirOut, kind, by = null) {
    const s = r.ship; if (s.shield > 0 || s.invuln > 0) amount *= 0.1; amount /= Math.sqrt(s.def.mass);
    this.emit('hit', r, { power, kind, pos: s.pos.clone().addScaled(dirOut, s.def.radius), dmg: amount });
    if (kind !== 'ship') r.crashes += power > 25 ? 1 : 0;
    this.hurt(r, by, amount, kind === 'ship' ? 'ram' : kind);
  }
  eliminate() {
    const out = this.racers.filter(r => r.dying && !r.wrecked); if (!out.length) return;
    out.sort((a, b) => b.dying.over - a.dying.over || b.id - a.id); // the same step: the ship hit hardest is out first
    for (const r of out) {
      const by = r.lastHitBy && !(r.lastHitBy === r) && this.time - r.lastHitT <= this.rules.killWindow ? r.lastHitBy : null, cause = by ? 'pilot' : r.dying.cause === 'zone' ? 'zone' : 'crashed';
      r.wrecked = true; r.outBy = by; r.outCause = cause; r.outAt = this.time; r.survived = this.time; r.ship.hull = 0; r.place = this.alive; this.alive--; this.order.push(r); if (by) by.kills++;
      this.emit('explode', r, { pos: r.ship.pos.clone() }); this.emit('eliminated', r, { by, cause, place: r.place, left: this.alive });
    }
    if (this.alive <= 1 && this.state === 'fighting') {
      const w = this.racers.find(r => !r.wrecked) || out[out.length - 1]; // nobody left: the last one out of this step wins
      if (w.wrecked) { w.place = 1; this.order.pop(); for (const r of this.order) if (r.place <= 1) r.place = 2; } else w.place = 1;
      w.survived = this.time; this.winner = w; this.state = 'finished'; this.endTime = this.time; this.emit('roundOver', w, { winner: w });
    }
  }
  // the final table: winner first
  results() {
    const rows = this.racers.slice().sort((a, b) => (a.place || 1) - (b.place || 1));
    return rows.map(r => ({ id: r.id, name: r.name, isPlayer: r.isPlayer, place: r.place || 1, kills: r.kills, dealt: Math.round(r.dealt), taken: Math.round(r.taken), shots: r.shots, hits: r.hits, accuracy: r.shots ? r.hits / r.shots : 0,
      survived: r.wrecked ? r.outAt : (this.endTime ?? this.time), outBy: r.outBy ? r.outBy.name : null, outCause: r.outCause, crashes: r.crashes }));
  }

  // --- collisions with the world: buildings and every other solid, then the moving traffic ---
  collideWorld(r) {
    const s = r.ship, W = this.arena.world, rad = s.def.radius, A = this.arena;
    const mx = s.pos.x - s.prevPos.x, my = s.pos.y - s.prevPos.y, mz = s.pos.z - s.prevPos.z, dist = Math.hypot(mx, my, mz), n = Math.max(1, Math.ceil(dist / 1.1)); // sampled every 1.1 m of travel: nothing is flown through
    let touched = false;
    for (let k = 1; k <= n && !touched; k++) { const u = k / n; let px = s.prevPos.x + mx * u, py = s.prevPos.y + my * u, pz = s.prevPos.z + mz * u;
      for (let it = 0; it < 5; it++) {
        const solid = W.contact(px, py, pz, rad, C); let pen = solid ? C.pen : 0, kind = 'wall', nx = C.nx, ny = C.ny, nz = C.nz, vx = 0, vy = 0, vz = 0;
        if (A.trafficContact(px, py, pz, rad, this.time, C) && C.pen > pen) { pen = C.pen; kind = 'traffic'; nx = C.nx; ny = C.ny; nz = C.nz; if (C.kind === 'vehicle') { if (C.ax) vz = C.vel; else vx = C.vel; } else if (C.kind === 'flyer') { vx = C.fvx; vy = C.fvy; vz = C.fvz; } }
        if (pen <= 1e-4) break;
        touched = true; px += nx * (pen + 1e-3); py += ny * (pen + 1e-3); pz += nz * (pen + 1e-3);
        // response: the race's wall rule against solids, its obstacle rule against traffic (relative to the vehicle's own speed)
        const vn = -((s.vel.x - vx) * nx + (s.vel.y - vy) * ny + (s.vel.z - vz) * nz);
        if (vn > 0) { nrm.set(nx, ny, nz);
          if (kind === 'wall') { const soft = r.soft; s.vel.addScaled(nrm, vn * (soft ? soft.bounce : 1.3)); s.vel.scale(1 - Math.min(soft ? 0.12 : 0.25, vn * (soft ? 0.002 : 0.004)));
            if (vn > 4) this.bump(r, Math.max(0, vn - 12) * 0.32 * (soft ? soft.wallDmg : 1), vn, tmp.copy(nrm).scale(-1), 'wall'); }
          else { s.vel.addScaled(nrm, vn * 1.35); s.vel.scale(0.9); const dmg = Math.max(0, vn - 8) * 0.36; if (dmg > 0 || vn > 5) this.bump(r, dmg, vn, tmp.copy(nrm).scale(-1), 'traffic'); } }
      }
      if (touched) s.pos.set(px, py, pz);
    }
    // never left inside something: if the ship is still more than half a metre deep, it goes back to where it last was free
    if (touched && W.contact(s.pos.x, s.pos.y, s.pos.z, rad, C) && C.pen > 0.5) { s.pos.copy(r.safe); s.vel.scale(-0.2); }
    else if (!touched) r.safe.copy(s.pos);
  }
  // the edge of the field: a soft pull back in, stronger the deeper a ship is outside (its way out is braked, and it is
  // drawn back by a share of its depth every second); never further out than edgeHard; no damage
  edge(r, dt) {
    const s = r.ship, RU = this.rules, lo = this.lo, hi = this.hi; let warn = 1e9, out = 0;
    const deckFloor = !!this.arena.deckAt; // Foundry Trench: the floor of the box lies under the trench's own floor; the deck counts instead (below)
    for (let a = 0; a < 3; a++) { const ax = AXES[a], p = s.pos[ax]; warn = deckFloor && a === 1 ? Math.min(warn, hi[a] - p) : Math.min(warn, p - lo[a], hi[a] - p);
      const d = p < lo[a] ? lo[a] - p : p > hi[a] ? p - hi[a] : 0; if (d <= 0) continue;
      const sg = p < lo[a] ? 1 : -1; if (d > out) out = d;
      let v = s.vel[ax]; if (v * sg < 0) v *= Math.max(0, 1 - RU.edgeDamp * dt);
      s.pos[ax] += sg * Math.min(d + 3, (d + 3) * RU.edgePull * dt); // drawn back to 3 m inside
      if (d > RU.edgeHard) { s.pos[ax] = p < lo[a] ? lo[a] - RU.edgeHard : hi[a] + RU.edgeHard; if (v * sg < 0) v = 0; }
      s.vel[ax] = v; }
    // Foundry Trench: outside the trench the field ends at deck level (the deck itself, or the energy floor beyond it); the
    // floor holds a ship like a surface, without damage (nothing to fly under). Only the energy floor counts as an edge, and
    // only within 25 m of it (low flight over the foundry is normal).
    const A = this.arena; if (A.deck) { const k = A.deckAt(s.pos.x, s.pos.z), fy = A.floorY(s.pos.x, s.pos.z) + s.def.radius; // (in the trench: the slag's level, under its floor plates)
      if (k === 0 && s.pos.y - fy < 25) warn = Math.min(warn, s.pos.y - fy); if (s.pos.y < fy) { s.pos.y = fy; if (s.vel.y < 0) s.vel.y = 0; if (k !== 2) warn = 0; } }
    r.edge = out > 0 ? -out : warn; // metres to the edge (negative: outside)
  }
  // laser gates (Foundry Trench): the race's rule, in either direction, on the round's clock: a ship that crosses a gate's
  // half while it is on loses 16 hull, a third of its speed and is stunned for a moment (no damage under the shield or
  // the spawn protection)
  laserGates(r) {
    const s = r.ship, A = this.arena;
    for (const L of A.lasers) { const d0 = (s.prevPos.x - L.c.x) * L.n.x + (s.prevPos.y - L.c.y) * L.n.y + (s.prevPos.z - L.c.z) * L.n.z, d1 = (s.pos.x - L.c.x) * L.n.x + (s.pos.y - L.c.y) * L.n.y + (s.pos.z - L.c.z) * L.n.z;
      if ((d0 > 0) === (d1 > 0) || !A.laserOn(L, this.time)) continue; const u = d0 / (d0 - d1); tmp.lerpVectors(s.prevPos, s.pos, u);
      if (!A.laserCovers(L, tmp.x, tmp.y, tmp.z)) continue;
      if (s.shield <= 0 && s.invuln <= 0) { this.hurt(r, null, 16, 'laser'); s.vel.scale(0.62); s.stun = Math.max(s.stun, 0.35); }
      this.emit('laserHit', r, { pos: s.pos.clone() }); }
  }
  pickups(r) {
    const s = r.ship, RU = this.rules, A = this.arena;
    for (const c of this.cells) { if (!c.active || c.p.distSq(s.pos) >= RU.cellRadius * RU.cellRadius) continue;
      if (c.kind === 'shield') { if (r.shieldCharges >= RU.shieldCharges) continue; r.shieldCharges++; c.timer = RU.shieldCellRespawn; }
      else { s.boost = Math.min(s.def.boostCap, s.boost + s.def.boostCap * RU.cellBoost); if (c.kind === 'ion') { r.heat = 0; r.overheat = 0; } c.timer = RU.cellRespawn; }
      c.active = false; this.emit('cell', r, { pos: c.p.clone(), kind: c.kind }); }
    for (const p of A.pads) { // a pad fires when a ship flies through its ring, from either side
      const d0 = (s.prevPos.x - p.p.x) * p.n.x + (s.prevPos.y - p.p.y) * p.n.y + (s.prevPos.z - p.p.z) * p.n.z, d1 = (s.pos.x - p.p.x) * p.n.x + (s.pos.y - p.p.y) * p.n.y + (s.pos.z - p.p.z) * p.n.z;
      if ((d0 > 0) === (d1 > 0) || s.padTimer > RU.padTime - 0.25) continue; const u = d0 / (d0 - d1); tmp.lerpVectors(s.prevPos, s.pos, u);
      if (tmp.distSq(p.p) < p.r * p.r) { s.padTimer = RU.padTime; this.emit('pad', r, {}); } }
  }
  shipCollisions() { // the race's rule
    const L = this.racers;
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
      const A = L[a], B = L[b]; if (A.wrecked || B.wrecked) continue;
      const sa = A.ship, sb = B.ship, min = sa.def.radius + sb.def.radius; if (sa.pos.distSq(sb.pos) >= min * min) continue;
      nrm.subVectors(sa.pos, sb.pos); const d = nrm.len() || 0.01; nrm.scale(1 / d);
      const ma = sa.def.mass, mb = sb.def.mass, pen = min - d; sa.pos.addScaled(nrm, pen * mb / (ma + mb)); sb.pos.addScaled(nrm, -pen * ma / (ma + mb));
      const rel = sa.vel.dot(nrm) - sb.vel.dot(nrm);
      if (rel < 0) { const j = -(1.4 * rel) / (1 / ma + 1 / mb); sa.vel.addScaled(nrm, j / ma); sb.vel.addScaled(nrm, -j / mb);
        const dmg = Math.max(0, -rel - 10) * 0.18;
        if (dmg > 0 || -rel > 6) { this.bump(A, dmg, -rel, tmp.copy(nrm).scale(-1), 'ship', B); this.bump(B, dmg, -rel, tmp2.copy(nrm), 'ship', A); this.emit('bump', A, { other: B }); } }
    }
  }

  // a compact fingerprint of the whole state (determinism tests)
  fingerprint() {
    let h = 2166136261 >>> 0; const f = new Float64Array(1), u = new Uint32Array(f.buffer), add = v => { f[0] = v; h = Math.imul(h ^ u[0], 16777619) >>> 0; h = Math.imul(h ^ u[1], 16777619) >>> 0; };
    add(this.time); add(this.alive); add(this.projectiles.length);
    for (const r of this.racers) { const s = r.ship; add(s.pos.x); add(s.pos.y); add(s.pos.z); add(s.vel.x); add(s.vel.y); add(s.vel.z); add(s.quat.x); add(s.quat.y); add(s.quat.z); add(s.quat.w); add(s.hull); add(s.boost); add(r.heat); add(r.kills); add(r.shots); add(r.wrecked ? 1 : 0); }
    for (const p of this.projectiles) { add(p.pos.x); add(p.pos.y); add(p.pos.z); }
    for (const c of this.cells) add(c.active ? 1 : c.timer);
    return h;
  }
}
export { UP, NOCTRL, D3 };
