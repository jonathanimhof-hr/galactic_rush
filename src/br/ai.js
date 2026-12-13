// GALACTIC RUSH V13 — Battle Royale: the combat pilots. The race AI follows a course; these pilots fly free in three
// dimensions between buildings. Each one works only with what a player has: the same ship and flight model, the same
// controls (it returns a control set like the keyboard does), the same cannon, heat, shield and rules. It knows of an
// opponent only what it has seen in a free line of sight (or where a hit just came from), acts on it after its
// reaction time, and aims with an error. There is no rubber-banding and nothing depends on the player.
//   - Navigation: A* on the arena's coarse grid (src/br/nav.js) for the way (V14, Foundry Trench: into, out of and along
//     the trench by the race's line, src/br/arena.js: route); for the next metres, feelers against the
//     exact collision world and the traffic (arena.tube: the room a ship has along a line). A pilot never flies faster
//     than it can stop in the room it has ahead, turns only toward headings with enough room for its speed, and picks
//     the freest heading near the one it wants when that one is blocked.
//   - Behaviour: patrol and search; pick a target (near, weak, in sight, the one that just hit it); pursue; aim with
//     lead; fire only with a free line; break away and come round again; dodge under fire; with little hull break the
//     line of sight behind a building; raise the shield against a bolt that is about to hit; boost to close in or get
//     away; stay inside the zone and the field; fetch energy and shield cells.
// LEVELS: what the six difficulty levels change (reaction time, aim, aggression, cover, shield timing, dodging, speed).
// Master and Legend also fly upgraded ships, as in the race (src/br/field.js).
import { Vec3, clamp, makeRng } from '../math.js';
import { shipAxes } from '../sim/flight.js';

// How the pilots fight is the same at every level (STYLE); the levels differ only in how well they fly and shoot, so each
// level is a better version of the one below (measured: tests/v13-ai-rounds.mjs, README V13)
const STYLE = { see: 450, hold: 200, range: 380, window: 3.0, weave: 3.4, move: 0.45, wary: 0.00, fight: 0.00, burst: 3, pause: 2.2, cruise: 0.76, room: 1.18, heat: 0.92 };
export const LEVELS = {
  // How well a pilot flies and shoots:
  //   react: s before it acts on something new · aim: how far off its aim wanders (rad; beyond the cannon's 0.35 rad
  //   lock cone a bolt flies straight and wide) · lead: share of the true lead it applies · track: how well its nose
  //   follows a target that crosses (0: it trails behind, 1: it stays on) · burst / pause: shots in a row, then s of rest
  //   shield: chance it raises the shield in time · dodge: chance it gets out of the way of a bolt it sees coming
  //   dodgeDist: m at which it notices a bolt coming · cover: chance it breaks the line of sight when hurt
  //   coverHull: hull share that counts as hurt · see: m it can spot a ship at
  // How it fights:
  //   aggro: 0..1 how hard it presses (boost, how far it follows a target it lost, how soon it attacks again)
  //   hold: m it fights from · range: m it opens fire at · cone: rad its nose must be on its aim point to fire
  //   window: s it points at its target at most before it weaves again · weave: s it weaves before it attacks again
  //   move: chance it breaks off and weaves after a burst or a hit · wary: chance it breaks off when its target turns
  //   to face it · fight: share of its travel speed it keeps while it fires (0: it stops to shoot)
  //   cruise: share of top speed it travels at · room: factor on the room it keeps ahead for its speed
  //   heat: heat level it stops firing at (1 = runs into the overheat)
  rookie: { react: 0.75, aim: 0.180, lead: 0.30, track: 0.00, cone: 0.100, shield: 0.08, dodge: 0.08, dodgeDist: 80, cover: 0.05, coverHull: 0.20, aggro: 0.45, ...STYLE },
  pro:    { react: 0.50, aim: 0.130, lead: 0.65, track: 0.30, cone: 0.080, shield: 0.30, dodge: 0.30, dodgeDist: 140, cover: 0.25, coverHull: 0.26, aggro: 0.55, ...STYLE },
  ace:    { react: 0.37, aim: 0.095, lead: 0.85, track: 0.65, cone: 0.070, shield: 0.48, dodge: 0.46, dodgeDist: 180, cover: 0.40, coverHull: 0.32, aggro: 0.64, ...STYLE },
  elite:  { react: 0.28, aim: 0.075, lead: 0.90, track: 0.80, cone: 0.060, shield: 0.62, dodge: 0.60, dodgeDist: 210, cover: 0.55, coverHull: 0.38, aggro: 0.70, ...STYLE },
  master: { react: 0.20, aim: 0.050, lead: 0.97, track: 0.95, cone: 0.050, shield: 0.80, dodge: 0.80, dodgeDist: 240, cover: 0.70, coverHull: 0.44, aggro: 0.76, ...STYLE },
  legend: { react: 0.13, aim: 0.032, lead: 1.00, track: 1.00, cone: 0.040, shield: 0.92, dodge: 0.92, dodgeDist: 260, cover: 0.85, coverHull: 0.50, aggro: 0.82, ...STYLE },
};
export const LEVEL_ORDER = ['rookie', 'pro', 'ace', 'elite', 'master', 'legend'];

const F = new Vec3(), U = new Vec3(), R = new Vec3(), D = new Vec3(), A = new Vec3(), FF = new Vec3(), T1 = new Vec3(), T2 = new Vec3(), T3 = new Vec3(), E1 = new Vec3(), E2 = new Vec3(), C = new Vec3(), WUP = new Vec3(0, 1, 0);
const STEP = 0.5; // rad: how far off its flight path a pilot looks for the heading it turns to next
const RING1 = [Math.PI / 4, -Math.PI / 4], RING2 = [Math.PI / 2, -Math.PI / 2, Math.PI * 0.75, -Math.PI * 0.75, Math.PI];
const WIDE = [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4, Math.PI * 0.75, -Math.PI * 0.75, -Math.PI / 4];

// metres a ship needs to stop from a speed (index: m/s / 4), using whichever is stronger at each speed: letting go of
// the thrust (the flight model's drag grows with speed) or the brake
function stopTable(def) {
  const tab = new Float32Array(101); let d = 0;
  for (let i = 1; i <= 100; i++) { for (let k = 0; k < 8; k++) { const v = (i - 1) * 4 + (k + 0.5) * 0.5; d += v * 0.5 / Math.max(def.brakeDecel, def.drag * (1 + v / 30)); } tab[i] = d; }
  return tab;
}

export class CombatAI {
  constructor(round, r, level, seed) {
    this.round = round; this.r = r; this.L = level || LEVELS.pro; this.rng = makeRng(seed || 1);
    this.c = { pitch: 0, yaw: 0, roll: 0, thrust: false, boost: false, brake: false, drift: false, fire: false, shield: false };
    this.M = []; this.mode = 'patrol'; this.target = null; this.goal = new Vec3(); this.path = null; this.pi = 0; this.pathT = -9; this.goalKey = ''; this.cell = null;
    const ph = (r.id * 0.37) % 1; this.nextSense = ph * 0.15; this.nextThink = 0.05 + ph * 0.25; this.feelN = r.id % 3;
    // flying: the stopping table of this ship, the heading it steers (S) when the wanted one is blocked, the speed its room allows
    const def = r.ship.def; this.tab = stopTable(def); this.vStar = Math.max(0, 30 * (def.brakeDecel / def.drag - 1)); // below this speed the brake slows more than the drag
    this.T = new Vec3(0, 0, 1); this.N = new Vec3(); this.S = new Vec3(0, 0, 1); this.avoid = false; this.cap = 1e9; this.fT = 1e9; this.nd = 4; this.look = 30; this.boostRoom = false; this.blockT = 0;
    this.aimX = 0; this.aimY = 0; this.aimTX = 0; this.aimTY = 0; this.aimT = 0; this.burst = 0; this.pause = 0;
    this.sub = 'attack'; this.subT = 0; this.brk = new Vec3(); this.dodgeT = 0; this.dodge = new Vec3(); this.seenBolt = new Set(); this.hitSeen = -99; this.underFire = -99;
    this.wantMove = false; this.winT = 0; this.offT = 0; this.faced = false; this.side = r.id % 2 ? 1 : -1; this.wvT = 0; this.wv1 = 1; this.wv2 = 0; this.coverT = 0; this.stuckT = 0; this.unstick = 0; this.unstickYaw = 1; this.patrolN = 0; this.shieldAt = -1;
  }
  mem(o) { return this.M[o.id] || (this.M[o.id] = { o, seen: false, t: -99, since: -99, pos: new Vec3(), vel: new Vec3() }); }
  // metres needed to stop from v (with a moment to react), and the fastest speed that can stop within d
  need(v) { const x = Math.min(99.99, Math.max(0, v) / 4), i = Math.floor(x); return this.tab[i] + (this.tab[i + 1] - this.tab[i]) * (x - i) + v * 0.12 + 3; }
  vSafe(d) { if (d <= 3) return 0; let lo = 0, hi = 400; for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; if (this.need(m) <= d) lo = m; else hi = m; } return lo; }
  // the room along a unit direction: metres a ship can fly before it would touch a building or meet traffic (up to len)
  feel(d, len, v) { const rd = this.round, p = this.r.ship.pos, a = rd.arena.tube(p.x, p.y, p.z, d.x, d.y, d.z, len), tr = rd.arena.trafficAhead(p.x, p.y, p.z, d.x, d.y, d.z, a, v, rd.time); return tr >= 0 ? Math.max(0, tr - 6) : a; }

  // what it can see: a ship within its sight range and in a free line; where a hit came from
  sense() {
    const rd = this.round, me = this.r, p = me.ship.pos, t = rd.time;
    for (const o of rd.racers) { if (o === me) continue; const m = this.mem(o);
      if (o.wrecked) { m.seen = false; m.t = -99; continue; }
      const vis = p.distSq(o.ship.pos) < this.L.see * this.L.see && rd.sees(p, o.ship.pos);
      if (vis) { if (!m.seen && t - m.t > 1) m.since = t; m.seen = true; m.t = t; m.pos.copy(o.ship.pos); m.vel.copy(o.ship.vel); } else m.seen = false; }
    if (me.lastHitBy && me.lastHitT > this.hitSeen) { this.hitSeen = me.lastHitT; this.underFire = t; if (this.rng() < this.L.move) this.wantMove = true; const o = me.lastHitBy; if (!o.wrecked) { const m = this.mem(o); if (t - m.t > 1.5) { m.since = t; m.t = t; m.pos.copy(o.ship.pos); m.vel.copy(o.ship.vel); } } }
  }

  // what it does next: stay in the zone, break contact when hurt, fight, search, refuel, patrol
  think() {
    const rd = this.round, me = this.r, s = me.ship, p = s.pos, t = rd.time, L = this.L, z = rd.zone, b = rd.arena.bounds, nav = rd.arena.nav, Z = rd.rules.zone;
    // target: nearest and weakest of the ships it knows about; it sticks to its target and turns on whoever hits it
    let best = null, bs = -1e9;
    for (const m of this.M) { if (!m || m.o.wrecked || t - m.t > 8 || t - m.since < L.react) continue; const d = p.dist(m.pos);
      const sc = (m.seen ? 1.2 : 0) + (1 - Math.min(1, d / 800)) * 1.5 + (1 - Math.max(0, m.o.ship.hull) / m.o.hull0) * 0.8 + (m.o === this.target ? 0.5 : 0) + (me.lastHitBy === m.o && t - me.lastHitT < 4 ? 0.7 : 0) - (t - m.t) * 0.12;
      if (sc > bs) { bs = sc; best = m; } }
    this.target = best ? best.o : null; const tm = best;
    // the zone: outside it or at its edge now, or too far from where it will be to wait any longer
    const dNow = Math.hypot(p.x - z.x, p.z - z.z) - z.r, dNext = Math.hypot(p.x - z.tx, p.z - z.tz) - z.tr, left = z.shrinking ? z.next : z.next + Z.shrink, collapse = z.tr <= 0;
    const urgent = (z.dps > 0 && dNow > -12) || (!collapse && dNext > -55 && (dNext + 55) / (s.def.maxSpeed * L.cruise * 0.5) + 5 > left - 4) || (collapse && !(tm && tm.seen) && dNext > 60);
    let mode = 'patrol';
    const hurt = s.hull < me.hull0 * L.coverHull, threat = (tm && (tm.seen || t - tm.t < 3)) || t - this.underFire < 3;
    if (urgent) mode = 'zone';
    else if (this.mode === 'cover' && t < this.coverT) mode = 'cover';
    else if (hurt && threat && tm && this.mode !== 'cover' && t - this.coverT > 6 && this.rng() < L.cover) mode = 'cover';
    else if (tm) mode = tm.seen ? 'engage' : 'hunt';
    else { const need = s.boost < s.def.boostCap * 0.35 ? 'energy' : me.shieldCharges < rd.rules.shieldCharges ? 'shield' : null;
      if (need) { let bc = null, bd = 380; for (const c of rd.cells) { if (!c.active || (need === 'shield') !== (c.kind === 'shield')) continue; const d = c.p.dist(p); if (d < bd && this.inZone(c.p, 20)) { bd = d; bc = c; } }
        if (bc) { mode = 'cell'; this.cell = bc; } } }
    const was = this.mode; this.mode = mode;
    // goals
    let gx = this.goal.x, gy = this.goal.y, gz = this.goal.z, key = mode;
    if (mode === 'zone') { const dx = p.x - z.tx, dz = p.z - z.tz, d = Math.hypot(dx, dz) || 1, rr = Math.min(d, Math.max(0, z.tr * 0.45)); gx = z.tx + dx / d * rr; gz = z.tz + dz / d * rr; gy = clamp(p.y, b.yAir + 70, b.y1 - 70); key = 'zone' + z.stage + (z.shrinking ? 's' : ''); }
    else if (mode === 'hunt') { gx = tm.pos.x + tm.vel.x * 0.8; gy = tm.pos.y + tm.vel.y * 0.8; gz = tm.pos.z + tm.vel.z * 0.8; key = 'hunt' + tm.o.id + ':' + Math.round(tm.t * 2);
      if (p.distSq(tm.pos) < 60 * 60 || !this.inZone(tm.pos, -30)) { tm.t = -99; this.mode = 'patrol'; key = ''; } } // been there and nobody home, or it is out in the zone's field
    else if (mode === 'cell') { gx = this.cell.p.x; gy = this.cell.p.y; gz = this.cell.p.z; key = 'cell' + this.cell.k; }
    else if (mode === 'cover') { if (was !== 'cover') { const cp = this.findCover(tm); if (cp) { this.coverT = t + 7 + this.rng() * 4; key = 'cover' + Math.round(t * 4); gx = cp.x; gy = cp.y; gz = cp.z; } else { this.mode = tm.seen ? 'engage' : 'hunt'; this.coverT = t; key = this.mode; } } else key = this.goalKey; }
    if (this.mode === 'patrol') { key = 'patrol' + this.patrolN;
      if (was !== 'patrol' || !this.path || this.pi >= this.path.length || p.distSq(this.goal) < 50 * 50 || !this.inZone(this.goal, 30)) { this.patrolN++; key = 'patrol' + this.patrolN; const g = this.patrolGoal(); gx = g.x; gy = g.y; gz = g.z; } }
    const replan = key !== this.goalKey || t - this.pathT > 3.5 || this.blockT > 1;
    this.goal.set(gx, gy, gz); this.goalKey = key;
    if (replan && this.mode !== 'engage') { this.path = rd.arena.route(p.x, p.y, p.z, gx, gy, gz); this.pi = 0; this.pathT = t; this.blockT = 0; }
  }
  inZone(q, pad = 0) { const z = this.round.zone; return z.tr <= 0 ? true : Math.hypot(q.x - z.tx, q.z - z.tz) < Math.max(20, z.tr - pad); }
  patrolGoal() { // somewhere open inside the zone to come, not too near and not too far
    const nav = this.round.arena.nav, p = this.r.ship.pos, b = this.round.arena.bounds; let best = null, bs = -1e9;
    if (this.round.arena.deck && this.rng() < 0.3) { const g = this.trenchSpot(p, 120, 450); if (g) return g; } // Foundry Trench: now and then a stretch of the trench
    for (let k = 0; k < 14; k++) { const g = nav.centre(nav.open[Math.floor(this.rng() * nav.open.length)], T1); if (!this.inZone(g, 40) || !this.round.arena.inField(g.x, g.y, g.z, 70)) continue;
      const d = g.dist(p), sc = -Math.abs(d - 420) / 420 - Math.abs(g.y - (b.yAir + b.y1) / 2 - 20) / 700 + this.rng() * 0.3; if (sc > bs) { bs = sc; best = T2.copy(g); } }
    if (!best) { const z = this.round.zone, id = nav.nearest(z.tx, clamp(p.y, b.yAir + 60, b.y1 - 60), z.tz); best = id >= 0 ? nav.centre(id, T2) : T2.copy(p); }
    return best;
  }
  // a point on the race's line in the trench, between near and far metres away and inside the zone (null: none found)
  trenchSpot(p, near, far) {
    const A = this.round.arena, t = A.track;
    for (let k = 0; k < 12; k++) { const i = Math.floor(this.rng() * t.N), q = t.pointAt(i, t.lineX[i], t.lineY[i], T3), d = q.dist(p); if (d < near || d > far || !this.inZone(q, 40)) continue; return T2.copy(q); }
    return null;
  }
  findCover(tm) { // a place nearby, inside the zone, that the threat's position has no line to
    const rd = this.round, nav = rd.arena.nav, p = this.r.ship.pos, th = tm.pos, W = rd.arena.world; let best = null, bd = 1e9;
    if (rd.arena.deck) { const g = this.trenchSpot(p, 30, 260); if (g && !W.clear(g.x, g.y, g.z, th.x, th.y, th.z)) return g.clone(); } // Foundry Trench: down into the trench
    for (let k = 0; k < 40; k++) { const a = this.rng() * 6.283, rr = 60 + this.rng() * 220, x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr, y = p.y + this.rng.range(-70, 70), id = nav.nearest(x, y, z); if (id < 0) continue;
      const g = nav.centre(id, T1); if (!this.inZone(g, 30) || !rd.arena.inField(g.x, g.y, g.z, 60) || W.clear(g.x, g.y, g.z, th.x, th.y, th.z)) continue;
      const d = g.dist(p) + (g.dist(th) < 120 ? 300 : 0); if (d < bd) { bd = d; best = T2.copy(g); } }
    return best ? best.clone() : null;
  }

  // bolts on their way to this ship: raise the shield, or jink out of the line
  threats() {
    const rd = this.round, me = this.r, s = me.ship, p = s.pos, L = this.L, t = rd.time;
    if (this.shieldAt >= 0 && t >= this.shieldAt) { this.shieldAt = -1; if (me.shieldCharges > 0 && s.shield <= 0) this.c.shield = true; }
    for (const q of rd.projectiles) { if (q.owner === me || this.seenBolt.has(q.id)) continue;
      T1.subVectors(p, q.pos); const d = T1.len(); if (d > L.dodgeDist) continue; const sp = q.vel.len(), along = T1.dot(q.vel) / sp; if (along <= 0) continue; // going away
      const miss = Math.sqrt(Math.max(0, d * d - along * along)); if (miss > 14 && q.target !== me) continue;
      this.seenBolt.add(q.id); if (this.seenBolt.size > 64) this.seenBolt.clear(); this.underFire = t;
      const eta = along / sp;
      if (s.shield <= 0 && s.invuln <= 0 && me.shieldCharges > 0 && this.shieldAt < 0 && this.rng() < L.shield * (s.hull < me.hull0 * 0.6 ? 1 : 0.55)) { const at = t + Math.min(Math.max(0, eta - 0.12), L.react * 0.6); if (at <= t + eta) this.shieldAt = at; }
      else if (this.dodgeT <= 0 && eta > L.react * 0.7 && this.rng() < L.dodge) { if (s.vel.lenSq() > 70 * 70) this.startDodge(q.vel, 0.55 + this.rng() * 0.4); else this.wantMove = true; } } // a ship that is slow cannot get out of a bolt's way: it stops standing there
  }
  // a heading across a line (the way a bolt comes, or the line to a ship), where there is the most room; fwd: share of the line itself kept
  across(line, fwd, out) {
    const rd = this.round, p = this.r.ship.pos, z = rd.zone, v = this.r.ship.vel.len(); let best = -1e9; T2.crossVectors(line, WUP); if (T2.lenSq() < 1e-6) T2.set(1, 0, 0); T2.normalize();
    for (let k = 0; k < 6; k++) { T3.copy(T2).scale(k % 2 ? 1 : -1); T3.y += k < 2 ? 0 : k < 4 ? 0.6 : -0.6; T3.addScaled(line, fwd / (line.len() || 1)).normalize();
      let f = this.feel(T3, 220, v) + this.rng() * 40; const ex = p.x + T3.x * 140, ey = p.y + T3.y * 140, ez = p.z + T3.z * 140; // where it leads: not out of the zone or the field
      if ((z.dps > 0 && Math.hypot(ex - z.x, ez - z.z) > z.r - 15) || !rd.arena.inField(ex, ey, ez, 20)) f -= 300;
      if (f > best) { best = f; out.copy(T3); } }
    return out;
  }
  startDodge(along, dur) { this.across(along, 0.4, this.dodge); this.dodgeT = dur; }

  // The next heading and the speed the room allows. D: the heading it wants (unit); goalDist: metres to what it is flying
  // at when a wall behind that must not count (0: none); v: its speed.
  plan(Dw, goalDist, v) {
    const s = this.r.ship, L = this.L, Tv = this.T, N = this.N, moving = v > 8;
    if (moving) Tv.copy(s.vel).scale(1 / v); else Tv.copy(Dw);
    const nd = this.need(v) * L.room, look = clamp(nd * 1.3 + 16, 26, 300); this.nd = nd; this.look = look;
    // the way it is flying: never faster than it can stop in the room ahead
    const fT = moving ? this.feel(Tv, look, v) : look; this.fT = fT;
    let cap = fT < look ? this.vSafe((fT - 2) / L.room) : 1e9;
    // the heading it turns to next: the wanted one, or as far toward it as it turns in a moment
    const ang = Math.acos(clamp(Tv.dot(Dw), -1, 1));
    if (!moving || ang <= STEP) N.copy(Dw); else { const sa = Math.sin(ang); N.copy(Tv).scale(Math.sin(ang - STEP) / sa).addScaled(Dw, Math.sin(STEP) / sa).normalize(); }
    const capN = goalDist > 0 ? Math.min(look, Math.max(6, goalDist)) : look, fN = moving && ang < 0.03 ? Math.min(fT, capN) : this.feel(N, capN, v);
    if (fN >= Math.min(nd * (this.avoid ? 1.2 : 1), capN - 0.5)) { this.avoid = false; if (fN < capN) cap = Math.min(cap, this.vSafe((fN - 2) / L.room)); this.cap = cap; this.blockT = Math.max(0, this.blockT - 0.05); this.boostRoom = fT >= look && ang < 0.2 && this.feel(Tv, this.need(s.def.maxSpeed * s.def.boostMult) * 1.15, v) >= this.need(s.def.maxSpeed * s.def.boostMult) * 1.15; return; }
    // blocked: the headings around its flight path (around the wanted heading when it is at rest), nearest to the wanted one first
    const ref = moving ? Tv : Dw, ringA = moving ? STEP : 0.8, okLen = nd * 1.1; let bf = fN, done = false; this.S.copy(N); this.boostRoom = false;
    E1.copy(Dw).addScaled(ref, -ref.dot(Dw)); if (E1.lenSq() < 1e-4) { E1.crossVectors(WUP, ref); if (E1.lenSq() < 1e-4) E1.set(1, 0, 0); } E1.normalize(); E2.crossVectors(ref, E1);
    const tryDir = (a, phi) => { const sa = Math.sin(a), ca = Math.cos(a), cp = Math.cos(phi), sp = Math.sin(phi); C.set(ref.x * ca + (E1.x * cp + E2.x * sp) * sa, ref.y * ca + (E1.y * cp + E2.y * sp) * sa, ref.z * ca + (E1.z * cp + E2.z * sp) * sa).normalize();
      const f = this.feel(C, look, v); if (f > bf) { bf = f; this.S.copy(C); } return f >= okLen; };
    for (const phi of RING1) if (tryDir(ringA, phi)) { done = true; break; }
    if (!done && moving) { if (fT > bf) { bf = fT; this.S.copy(Tv); } done = fT >= okLen; } // straight on
    if (!done) for (const phi of RING2) if (tryDir(ringA, phi)) { done = true; break; }
    cap = Math.min(cap, this.vSafe((bf - 2) / L.room)); // what it can reach now sets the speed
    if (!done) { const reach = bf; for (const phi of WIDE) if (tryDir(ringA * 2.2, phi)) break; // nothing near: the freest heading further round, flown to at the speed the near room allows
      if (!moving) cap = Math.min(1e9, this.vSafe((bf - 2) / L.room)); else if (bf > reach) cap = Math.min(cap, Math.max(this.vSafe((reach - 2) / L.room), 0)); }
    this.avoid = true; this.cap = cap; this.blockT += 0.075;
  }

  update(dt) {
    const rd = this.round, me = this.r, s = me.ship, p = s.pos, t = rd.time, L = this.L, c = this.c, b = rd.arena.bounds, nav = rd.arena.nav;
    c.fire = false; c.shield = false; c.boost = false; c.brake = false; c.thrust = false; c.pitch = 0; c.yaw = 0;
    if (t >= this.nextSense) { this.sense(); this.nextSense = t + 0.15; }
    if (t >= this.nextThink) { this.think(); this.nextThink = t + 0.25; }
    if ((rd.tick + me.id) % 2 === 0) this.threats();
    shipAxes(s.quat, F, U, R);
    const speed = s.vel.len(), top = s.def.maxSpeed, cruise = top * L.cruise, fwd = s.vel.dot(F);
    // --- where it wants to go, how fast, and whether it is shooting ---
    const z0 = rd.zone; let vDes = cruise, wantBoost = false, aiming = false, hover = false, goalDist = 0, ff = false;
    const tm = this.target && !this.target.wrecked ? this.M[this.target.id] : null;
    if (this.mode === 'engage' && tm && tm.seen) {
      const o = tm.o, dist = p.dist(o.ship.pos);
      // aim: lead the target by the bolt's flight time, with this pilot's share of the lead and its aim error
      const tl = dist / (rd.rules.boltSpeed + Math.max(0, fwd));
      A.copy(o.ship.pos).addScaled(o.ship.vel, tl * L.lead).sub(p).normalize();
      if ((this.aimT -= dt) <= 0) { this.aimT = 0.35 + this.rng() * 0.35; const k = L.aim * (1 + 0.6 * Math.min(1, o.ship.vel.len() / 170)) * (s.stun > 0 ? 2 : 1) * 2; this.aimTX = (this.rng() + this.rng() + this.rng() - 1.5) * k; this.aimTY = (this.rng() + this.rng() + this.rng() - 1.5) * k; }
      this.aimX += (this.aimTX - this.aimX) * Math.min(1, dt * 6); this.aimY += (this.aimTY - this.aimY) * Math.min(1, dt * 6);
      T1.crossVectors(WUP, A); if (T1.lenSq() < 1e-6) T1.set(1, 0, 0); T1.normalize(); T2.crossVectors(A, T1); D.copy(A).addScaled(T1, this.aimX).addScaled(T2, this.aimY).normalize(); aiming = true; goalDist = dist - 14;
      // the fight: close in to its fighting distance, turn the nose on the target and fire a burst (a ship that points at
      // its target flies straight or stands still, and is easy to hit then); break off and weave at speed, where bolts
      // rarely hit, after a burst, under fire, with a hot cannon or when the target turns its nose this way; break off
      // to pass before the ships meet, and fly clear when the other is too close to get the nose on it
      const os = o.ship; T3.subVectors(os.vel, s.vel); const closing = Math.max(0, -T3.dot(A)), hold = Math.min(L.hold, Math.max(90, z0.r * 0.9)), onNose = F.dot(A); this.subT -= dt; this.pause -= dt;
      FF.crossVectors(A, T3).scale(L.track / Math.max(20, dist)); ff = true; // how fast the line to the target turns: the nose turns with it
      shipAxes(os.quat, T1, T2); const facing = -T1.dot(A) > 0.9 && dist < 520; if (facing && !this.faced && this.rng() < L.wary) this.wantMove = true; this.faced = facing;
      if (me.overheat > 0) this.wantMove = true;
      if (this.sub === 'attack') { const ram = dist < 26 + closing * 0.42; this.offT = dist < 70 && onNose < 0.75 ? this.offT + dt : 0; if (dist < L.range && onNose > 0.8 && (this.winT += dt) > L.window) this.wantMove = true;
        if (ram) { this.sub = 'break'; this.subT = 0.5 + this.rng() * 0.5; this.across(A, 0.2, this.brk); this.offT = 0; }
        else if ((this.subT <= 0 && this.wantMove) || this.offT > 0.7) { this.sub = 'weave'; this.subT = L.weave * (0.7 + this.rng() * 0.6) + (this.offT > 0.7 ? 0.8 : 0); this.wantMove = false; this.offT = 0; this.wvT = 0; this.winT = 0; }
        else if (dist > hold) { vDes = cruise; wantBoost = dist > Math.max(L.range, 380) && L.aggro > 0.5; } else { vDes = cruise * L.fight; hover = vDes < 5; } }
      if (this.sub === 'weave') { // across the line to the target, up and down and in and out in turns, keeping its distance
        if ((this.wvT -= dt) <= 0) { this.wvT = 0.45 + this.rng() * 0.45; this.wv1 = (this.wv1 > 0 ? -1 : 1) * (0.5 + this.rng() * 0.5); this.wv2 = this.rng.range(-0.5, 0.5); if (this.rng() < 0.15) this.side = -this.side; }
        T1.crossVectors(A, WUP); if (T1.lenSq() < 1e-6) T1.set(1, 0, 0); T1.normalize().scale(this.side); D.copy(T1).addScaled(WUP, this.wv1 * 0.9).addScaled(A, clamp((dist - hold) / 80, -0.7, 0.7) + this.wv2 * 0.5).normalize();
        aiming = false; ff = false; goalDist = 0; vDes = top; wantBoost = L.aggro > 0.6; if (this.subT <= 0) { this.sub = 'attack'; this.subT = 0.5 + this.rng() * 0.5; this.wantMove = false; } }
      if (this.sub === 'break') { D.copy(this.brk); aiming = false; ff = false; goalDist = 0; vDes = top; wantBoost = L.aggro > 0.6; if (this.subT <= 0) { this.sub = 'weave'; this.subT = L.weave * (0.5 + this.rng() * 0.5); this.wvT = 0; } }
      // fire: the nose on its aim point, in range, in sight, cannon ready, not past its heat limit; in bursts
      if (aiming && this.pause <= 0 && F.dot(D) > Math.cos(L.cone) && onNose > 0.6 && dist < L.range && t - tm.since >= L.react && rd.canFire(me) && me.heat + rd.rules.heatPerShot <= L.heat) {
        c.fire = true; if (++this.burst >= L.burst) { this.burst = 0; this.pause = L.pause * (0.8 + this.rng() * 0.4); if (this.rng() < L.move) this.wantMove = true; } }
    } else {
      this.sub = 'attack';
      // along the path: the next waypoint, skipping ahead where the way is clear
      const path = this.path; let w = null, w2 = null;
      if (path && this.pi < path.length) { w = path[this.pi]; const dw = p.dist(w); if (dw < 26 || (this.pi + 1 < path.length && dw < 90 && nav.los(p.x, p.y, p.z, path[this.pi + 1].x, path[this.pi + 1].y, path[this.pi + 1].z))) { this.pi++; w = this.pi < path.length ? path[this.pi] : null; } if (w && this.pi + 1 < path.length) w2 = path[this.pi + 1]; }
      const g = w || this.goal, dg = p.dist(g);
      D.subVectors(g, p); if (D.lenSq() > 1e-6) D.normalize(); else D.copy(F);
      if (this.mode === 'zone') { vDes = top; wantBoost = true; } else if (this.mode === 'cover') { vDes = top; wantBoost = dg > 120; } else if (this.mode === 'hunt') { vDes = cruise; wantBoost = dg > 450 && L.aggro > 0.6; } else if (this.mode === 'patrol') vDes = cruise * 0.85;
      // slow for the turn at the waypoint, and to stop where it wants to stay
      if (w2) { T1.subVectors(w2, w).normalize(); const turn = Math.acos(clamp(T1.dot(D), -1, 1)), vTurn = top * (1 - 0.78 * clamp(turn / 1.4, 0, 1)); vDes = Math.min(vDes, Math.sqrt(vTurn * vTurn + 2 * 70 * Math.max(0, dg - 12))); }
      else if (this.mode === 'cover' || this.mode === 'zone') { vDes = Math.min(vDes, 14 + dg * 1.2); if (dg < 30) { hover = this.mode === 'cover'; if (hover && tm) D.subVectors(tm.pos, p).normalize(); else if (this.mode === 'zone') vDes = Math.min(vDes, 40); } } // in cover: hold still, face where the threat was
      // a ship that happens to be right in front while travelling: take the shot
      if (tm && tm.seen && t - tm.since >= L.react && this.mode !== 'cover') { const o = tm.o, dist = p.dist(o.ship.pos); A.subVectors(o.ship.pos, p).normalize(); if (dist < L.range * 0.8 && F.dot(A) > Math.cos(L.cone) && rd.canFire(me) && me.heat + rd.rules.heatPerShot <= L.heat) c.fire = true; }
    }
    if (this.dodgeT > 0) { this.dodgeT -= dt; D.copy(this.dodge); aiming = false; ff = false; hover = false; goalDist = 0; vDes = top; wantBoost = L.dodge > 0.4; }
    // the field's edge: turn back in before it
    if (me.edge < 70) { const k = clamp((70 - me.edge) / 70, 0, 1.5); T1.set(b.cx - p.x, (b.yAir + b.y1) / 2 - p.y, b.cz - p.z); const ax = Math.min(p.x - b.minX, b.maxX - p.x), ay = Math.min(p.y - b.yAir, b.y1 - p.y), az = Math.min(p.z - b.minZ, b.maxZ - p.z);
      if (ax > 70) T1.x = 0; if (ay > 70) T1.y = 0; if (az > 70) T1.z = 0; if (T1.lenSq() > 1e-6) { T1.normalize(); D.addScaled(T1, k * 1.5).normalize(); if (k > 0.5) { aiming = false; goalDist = 0; hover = false; vDes = Math.max(vDes, 60); } } }
    // the zone's wall: turn back in before it (where the ship will be in a moment counts)
    const z = rd.zone;
    if (z.dps > 0 || z.shrinking) { const dIn = z.r - Math.hypot(p.x + s.vel.x * 0.9 - z.x, p.z + s.vel.z * 0.9 - z.z);
      if (dIn < 30) { const cx = z.x - p.x, cz = z.z - p.z, l = Math.hypot(cx, cz) || 1, k = clamp((30 - dIn) / 40, 0, 2); D.x += cx / l * k * 1.5; D.z += cz / l * k * 1.5; D.normalize(); if (k > 0.4) { aiming = false; goalDist = 0; hover = false; vDes = Math.max(vDes, 70); } } }
    // wedged in: back off, turn, plan again
    if (this.unstick > 0) { this.unstick -= dt; c.brake = true; c.yaw = this.unstickYaw; c.pitch = 0.3; if (this.unstick <= 0) { this.pathT = -9; this.goalKey = ''; } return c; }
    if (!hover && vDes > 15 && speed < 3) { if ((this.stuckT += dt) > 2.2) { this.stuckT = 0; this.unstick = 0.8; this.unstickYaw = this.rng() < 0.5 ? 1 : -1; } } else this.stuckT = Math.max(0, this.stuckT - dt * 2);
    // --- the room: the heading it may turn to and the speed it may fly ---
    if (--this.feelN <= 0) { this.feelN = 3; this.plan(D, goalDist, speed); }
    const S = this.avoid ? this.S : D, vT = Math.min(vDes, this.cap);
    // --- the controls: turn the nose to the heading, thrust when it points there, slow down when it is too fast for its room ---
    const x = S.dot(R), y = S.dot(U), zf = S.dot(F);
    const fy = ff && aiming && !this.avoid ? -FF.dot(U) : 0, fp = ff && aiming && !this.avoid ? FF.dot(R) : 0; // rad/s the line to the target turns (to the right, upward)
    c.yaw = clamp(Math.atan2(x, zf) * 3.2 + fy / s.def.yawRate - (s.ang.y - fy) * 0.22, -1, 1); c.pitch = clamp(Math.atan2(y, Math.hypot(x, zf)) * 3.2 + fp / s.def.pitchRate - (s.ang.x - fp) * 0.22, -1, 1);
    if (hover) { if (fwd > 3) c.brake = true; }
    else if (speed > vT + 8 || this.fT < this.nd) { if (fwd > 2 && (s.padTimer > 0 || fwd < this.vStar)) c.brake = true; } // too fast: the brake below vStar, the drag above it
    else { c.thrust = fwd < vT && (zf > 0.9 || (zf > 0.45 && !this.avoid && this.fT >= this.look));
      c.boost = wantBoost && zf > 0.95 && !this.avoid && this.boostRoom && s.boost > s.def.boostCap * 0.25 && vT >= top * 0.99; }
    return c;
  }
}
