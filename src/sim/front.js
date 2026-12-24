// GALACTIC RUSH V20 — the invasion zone of Frontline: obstacles that keep changing, a system of that course alone (as
// cryo.js is Cryost's and sky.js Skyreach's). Its course data (src/sim/tracks-v20.js) places three kinds of them, and
// everything about each is a function of the race clock, so every lap meets them differently and a race replays the same:
//   * artillery strikes (shells): a site in the corridor (a point of its cross-section and a blast radius) is shelled
//     every `period` seconds from its own `phase`. For FRONT.warn seconds a target marker glows there, then the shell
//     lands: for FRONT.blast seconds a fireball stands there, growing to its full radius. A ship inside it is thrown
//     out of it like off any obstacle, loses part of its speed and some hull (not under a shield), once per blast.
//   * dropships: the invaders' landing ships come down into the corridor at a landing site, set down on its floor for a
//     while (their troops leave them) and lift off again, every `period` seconds. The hull is a row of spheres along the
//     course (its exact collision shape, drawn as such: src/render/courses/frontline.js); a ship flies round it or under
//     it while it is still high, and glances off it like off any obstacle.
//   * wreckage: burning pieces of the ships fighting overhead fall through the corridor at a site and burst on its floor
//     (a short blast, as a shell's), every `period` seconds.
//   * V22: laser bolts from the side: a gun emplacement beside the corridor charges for FRONT.boltWarn seconds (its
//     muzzle glows), then fires a bolt straight across the corridor at its height, from wall to wall at `speed` m/s,
//     every `period` seconds. A ship the bolt meets is knocked aside, loses part of its speed and some hull, once per
//     shot. (Strafing runs are rows of shells walking along the course; crashing fighters are wreckage.)
// The race loop calls frontHit() for a ship after its collisions with the corridor and the static obstacles, only when
// its course has t.front; the AI pilots take the hazards where they will be when they get there into their choice of
// line (frontObs(), one guarded call in each of the AI's two steering functions; the other courses' AI is unchanged,
// tested by whole race replays).
import { Vec3, clamp, wrapDelta } from '../math.js';

export const FRONT = Object.freeze({ warn: 1.8, blast: 0.9, keep: 0.72, hull: 10, wreckBlast: 0.6, dropTop: 150, boltWarn: 1.1, boltKeep: 0.84, boltHull: 7, boltOut: 8 });

const mod = (a, p) => ((a % p) + p) % p, ease = x => x * x * (3 - 2 * x);

// t.front: the hazards, each with its sample index i, and buckets by sample for the collisions
export function frontField(t, spec) {
  let n = 0;
  const shells = (spec.shells || []).map(o => ({ ...o, i: t.wrapIdx(o.i) }));
  const wrecks = (spec.wrecks || []).map(o => ({ ...o, i: t.wrapIdx(o.i) }));
  const drops = (spec.drops || []).map(o => ({ ...o, i: t.wrapIdx(o.i) }));
  const bolts = (spec.bolts || []).map(o => ({ ...o, i: t.wrapIdx(o.i) }));
  t.front = { shells, wrecks, drops, bolts, all: [...shells.map(o => ['shell', o]), ...wrecks.map(o => ['wreck', o]), ...drops.map(o => ['drop', o]), ...bolts.map(o => ['bolt', o])] };
  t.front.all.forEach(e => { e[1].id = n++; }); // a hazard's number (the race remembers which ship each blast has struck)
  return t.front;
}

// a shell site at a time: 0 quiet, 1 the marker (k: 0..1 until the impact), 2 the blast (k: 0..1, rad: the fireball's radius)
export function shellAt(o, time) {
  const u = mod(time + o.phase, o.period);
  if (u < FRONT.warn) return { state: 1, k: u / FRONT.warn, rad: 0 };
  if (u < FRONT.warn + FRONT.blast) { const k = (u - FRONT.warn) / FRONT.blast; return { state: 2, k, rad: o.r * (0.45 + 0.55 * ease(Math.min(1, k * 2.5))) }; }
  return { state: 0, k: 0, rad: 0 };
}
// a piece of wreckage at a time: 0 none, 1 falling (y: its height in the cross-section), 2 its burst on the floor
export function wreckAt(t, o, time) {
  const u = mod(time + o.phase, o.period), h = t.h[o.i], top = h + 70, bottom = -h + o.r * 0.6;
  if (u < o.fall) { const k = u / o.fall; return { state: 1, k, y: top + (bottom - top) * k * k, rad: o.r }; }
  if (u < o.fall + FRONT.wreckBlast) { const k = (u - o.fall) / FRONT.wreckBlast; return { state: 2, k, y: bottom, rad: o.blast * (0.5 + 0.5 * ease(Math.min(1, k * 2.5))) }; }
  return { state: 0, k: 0, y: bottom, rad: 0 };
}
// a dropship at a time: the height of its keel line in the cross-section (its spheres' centres) and its phase:
// 1 descending, 2 down (deploying), 3 lifting off, 0 away (high above the course)
export function dropAt(t, o, time) {
  const u = mod(time + o.phase, o.period), h = t.h[o.i], land = -h + o.parts.reduce((m, p) => Math.max(m, p.r), 0) + 0.4, top = h + FRONT.dropTop;
  if (u < o.down) return { state: 1, k: u / o.down, y: top + (land - top) * ease(u / o.down) };
  if (u < o.down + o.stay) return { state: 2, k: (u - o.down) / o.stay, y: land };
  if (u < o.down + o.stay + o.up) { const k = (u - o.down - o.stay) / o.up; return { state: 3, k, y: land + (top - land) * k * k }; }
  return { state: 0, k: 0, y: top };
}

// a laser bolt at a time: 0 quiet, 1 charging (k: 0..1 until it fires), 2 crossing the corridor (x: where it is in the
// cross-section, from the emplacement's wall to the other: side -1 left, 1 right)
export function boltAt(t, o, time) {
  const out = o.out ?? FRONT.boltOut, u = mod(time + o.phase, o.period), w = t.w[o.i], from = o.side * (w + out), span = 2 * (w + out), fly = span / o.speed; // V23: o.out, how far beside the corridor the gun stands (Halo of Vashti)
  if (u < FRONT.boltWarn) return { state: 1, k: u / FRONT.boltWarn, x: from };
  if (u < FRONT.boltWarn + fly) { const k = (u - FRONT.boltWarn) / fly; return { state: 2, k, x: from - o.side * span * k }; }
  return { state: 0, k: 0, x: from };
}

// the spheres a hazard fills at a time (in the cross-section of its own sample, plus an offset along the course):
// [{ x, y, z (along the course, m), r, blast }]
export function frontSpheres(t, kind, o, time, out = []) {
  out.length = 0;
  if (kind === 'shell') { const s = shellAt(o, time); if (s.state === 2) out.push({ x: o.x, y: o.y, z: 0, r: s.rad, blast: true }); }
  else if (kind === 'wreck') { const s = wreckAt(t, o, time); if (s.state === 1) out.push({ x: o.x, y: s.y, z: 0, r: s.rad, blast: false }); else if (s.state === 2) out.push({ x: o.x, y: s.y, z: 0, r: s.rad, blast: true }); }
  else if (kind === 'bolt') { const s = boltAt(t, o, time); if (s.state === 2) out.push({ x: s.x, y: o.y, z: 0, r: o.r, blast: true }); }
  else { const s = dropAt(t, o, time); if (s.state !== 0) for (const p of o.parts) out.push({ x: o.x, y: s.y, z: p.z, r: p.r, blast: false }); }
  return out;
}

// a race's own state: which ship a blast has already struck (once per blast)
export function frontState() { return { struck: new Map() }; }

const P = new Vec3(), tmpS = [];
function worldOf(t, i, x, y, z, out) { // a point of sample i's cross-section, z metres along the course from it
  const p = t.pos[i], B = t.bin[i], N = t.nrm[i], T = t.tan[i];
  out.x = p.x + B.x * x + N.x * y + T.x * z; out.y = p.y + B.y * x + N.y * y + T.y * z; out.z = p.z + B.z * x + N.z * y + T.z * z; return out;
}

// after a ship's collisions: the hazards near it push it out; a blast also costs speed and hull, once per blast
export function frontHit(t, race, r) {
  if (r.wrecked) return;
  const s = r.ship;
  for (const [kind, o] of t.front.all) {
    const di = wrapDelta(r.s - o.i * t.D, t.length); if (Math.abs(di) > 60) continue;
    for (const sp of frontSpheres(t, kind, o, race.time, tmpS)) {
      const c = worldOf(t, o.i, sp.x, sp.y, sp.z, P), dx = s.pos.x - c.x, dy = s.pos.y - c.y, dz = s.pos.z - c.z, min = sp.r + s.def.radius;
      if (dx * dx + dy * dy + dz * dz >= min * min) continue;
      race.sphereHit(r, c, sp.r, 0.3);
      if (sp.blast) {
        const key = o.id * 64 + race.racers.indexOf(r), cycle = Math.floor((race.time + o.phase) / o.period);
        if (race.front.struck.get(key) === cycle) continue;
        race.front.struck.set(key, cycle);
        const bolt = kind === 'bolt'; s.vel.scale(bolt ? FRONT.boltKeep : FRONT.keep);
        if (s.shield <= 0 && s.invuln <= 0) s.hull -= bolt ? FRONT.boltHull : FRONT.hull;
        race.emit('blast', r, { pos: c.clone(), kind }); // where the blast was, so the HUD can show which side it came from
      }
    }
  }
}

// for the AI: the hazards between 2 and 170 m ahead, where they will be when the pilot gets there (a shell's marker is
// avoided as its blast: the shell lands while the pilot passes); pushed as spheres into its obstacle list
export function frontObs(t, race, i0, arrive, obs) {
  for (const [kind, o] of t.front.all) {
    const di = t.deltaS(i0 * t.D, o.i * t.D); if (di < 2 || di > 170) continue;
    const at = race.time + arrive(di);
    if (kind === 'shell') { const st = shellAt(o, at); if (st.state === 1 && st.k > 0.55 || st.state === 2) obs.push({ di, i: o.i, k: 0, x: o.x, y: o.y, r: o.r + 2 }); continue; }
    if (kind === 'bolt') { const st = boltAt(t, o, at); if (st.state === 1 && st.k > 0.3 || st.state === 2) { const w = t.w[o.i]; for (const f of [-0.75, -0.25, 0.25, 0.75]) obs.push({ di, i: o.i, k: 0, x: f * w, y: o.y, r: 0.3 * w + o.r }); } continue; } // a bolt sweeps the corridor's whole width at its height: avoided by height
    for (const sp of frontSpheres(t, kind, o, at, tmpS)) if (Math.abs(sp.y) < t.h[o.i] + sp.r) obs.push({ di: di + sp.z, i: o.i, k: 0, x: sp.x, y: clamp(sp.y, -t.h[o.i] - sp.r, t.h[o.i] + sp.r), r: sp.r + 1.5 });
  }
}
