// GALACTIC RUSH V17 — the weather and the ice of Cryost, the ice world: a system of that course alone (as gravity.js
// is Orbital Nexus's). Its course data (src/sim/tracks-v17.js) describes three things, and cryoField() turns them into
// arrays along the course:
//   * wind: zones of the course where the wind blows (a direction in plan and a speed), ramped in and out over
//     CRYO.ramp metres. The air carries every ship sideways: each step a ship drifts with the wind's component across
//     the course (along the course's binormal), in gusts that come and go with time and place (gust()). The drift moves
//     the ship, not its velocity: the flight model, its grip and its speed are untouched, and a ship drifted against a
//     wall is set back from it like any other (no damage unless it flies into the wall itself).
//   * visibility: zones of blowing snow (0 clear .. 1 whiteout). The simulation does not use it (the AI knows the
//     course); the renderer thickens the fog and the snow there.
//   * ice panes: thin sheets of ice across the corridor (a frozen spray curtain, ice membranes in the glacier tunnel, a
//     pressure ridge on the sea ice, a thin ice bridge in the crevasse), each over part or all of the cross-section. A
//     ship that flies through an intact pane shatters it: it loses a fifth of its speed and a little hull (not under a
//     shield), and the pane stays broken for the ships behind until it freezes over again (CRYO.refreeze seconds).
// The race loop calls cryoWind() for a ship before its collisions and cryoIce() after them, only when its course has a
// field (track.cryo); everything here is a function of the course, the race clock and the ships, so a race replays the
// same from the same seed.
import { clamp, wrapDelta } from '../math.js';

export const CRYO = Object.freeze({ ramp: 150, stormRamp: 220, refreeze: 25, keep: 0.8, hull: 4 });

const RAD = Math.PI / 180, smooth = x => x * x * (3 - 2 * x);
// the samples of each zone (by tag; a zone may cover only part of a tag: from..to as fractions), with a ramp at its ends
function zoneWeights(t, zones, ramp) {
  const out = zones.map(() => new Float32Array(t.N));
  zones.forEach((z, k) => {
    const ids = t.tags.get(z.tag); if (!ids) throw new Error('cryo: no section ' + z.tag);
    const a = Math.floor((z.from ?? 0) * (ids.length - 1)), b = Math.floor((z.to ?? 1) * (ids.length - 1)), n = b - a + 1, rs = ramp / t.D;
    for (let j = -Math.ceil(rs); j < n + Math.ceil(rs); j++) {
      const i = t.wrapIdx(ids[0] + a + j), d = j < 0 ? j : j >= n ? n - 1 - j : 0; // distance outside the zone (samples)
      const w = d === 0 ? 1 : smooth(clamp(1 + d / rs, 0, 1)); out[k][i] = Math.max(out[k][i], w);
    }
  });
  return out;
}

// t.cryo: { speed, dirX, dirZ (the wind's plan direction per sample), cross (its component across the course, -1..1),
// vis (0..1 blowing snow), panes }
export function cryoField(t, spec) {
  const N = t.N, speed = new Float32Array(N), dirX = new Float32Array(N), dirZ = new Float32Array(N), cross = new Float32Array(N), vis = new Float32Array(N);
  const ww = zoneWeights(t, spec.wind, CRYO.ramp);
  spec.wind.forEach((z, k) => { const dx = Math.sin(z.dir * RAD), dz = Math.cos(z.dir * RAD);
    for (let i = 0; i < N; i++) { const w = ww[k][i]; if (w > 0 && w * z.speed >= speed[i]) { speed[i] = w * z.speed; dirX[i] = dx; dirZ[i] = dz; } } });
  for (let i = 0; i < N; i++) { const B = t.bin[i], bl = Math.hypot(B.x, B.z) || 1; cross[i] = speed[i] > 0 ? (dirX[i] * B.x + dirZ[i] * B.z) / bl : 0; }
  const vw = zoneWeights(t, spec.storm, CRYO.stormRamp);
  spec.storm.forEach((z, k) => { for (let i = 0; i < N; i++) vis[i] = Math.max(vis[i], vw[k][i] * z.k); });
  t.cryo = { speed, dirX, dirZ, cross, vis, panes: t.panes || [] };
  return t.cryo;
}

// gusts: 0.1 .. 1 of the zone's speed, moving along the course with time
export function gust(t, i, time) { const s = i * t.D; return 0.55 + 0.28 * Math.sin(1.3 * time + s / 110) + 0.17 * Math.sin(3.1 * time + s / 41 + 1.7); }
// the wind's drift across the course at sample i (m/s along the course's binormal; signed)
export function windAt(t, i, time) { const c = t.cryo; return c.speed[i] > 0 ? c.speed[i] * gust(t, i, time) * c.cross[i] : 0; }

// a race's own state: when each pane last broke (-Infinity: intact from the start)
export function cryoState(t) { return { broken: new Float64Array(t.cryo.panes.length).fill(-Infinity) }; }
export function paneIntact(race, k) { return race.time - race.cryo.broken[k] >= CRYO.refreeze; }

// before a ship's collisions: the wind drifts it across the course
export function cryoWind(t, race, r, dt) {
  const w = windAt(t, r.ti, race.time); if (w !== 0) r.ship.pos.addScaled(t.bin[r.ti], w * dt);
}

// after a ship's collisions (r.s and r.dsStep are this step's): a ship that crossed an intact pane breaks it
export function cryoIce(t, race, r) {
  const panes = t.cryo.panes; if (!panes.length || !(r.dsStep > 0)) return;
  const s0 = r.s - r.dsStep, s = r.ship, rad = s.def.radius;
  for (let k = 0; k < panes.length; k++) {
    const p = panes[k], a = wrapDelta(s0 - p.i * t.D, t.length), b = wrapDelta(r.s - p.i * t.D, t.length);
    if (!(a < 0 && b >= 0 && b < 30) || !paneIntact(race, k)) continue;
    const w = t.w[p.i], h = t.h[p.i];
    if (r.lx < p.x0 * w - rad || r.lx > p.x1 * w + rad || r.ly < p.y0 * h - rad || r.ly > p.y1 * h + rad) continue;
    race.cryo.broken[k] = race.time;
    s.vel.scale(CRYO.keep);
    if (s.shield <= 0 && s.invuln <= 0) s.hull -= CRYO.hull;
    race.emit('iceBreak', r, { pos: s.pos.clone(), pane: k });
  }
}

// for the AI: how far upwind to aim at sample ti so that the wind's drift on the way there carries the ship onto its
// line (pure pursuit drifts downwind by the wind's speed times the time to the aim point)
export function cryoAim(t, race, ti, s) {
  const w = windAt(t, ti, race.time); if (w === 0) return 0;
  const d = Math.hypot(t.pos[ti].x - s.pos.x, t.pos[ti].y - s.pos.y, t.pos[ti].z - s.pos.z), v = Math.max(40, s.vel.len());
  return w * (d / v);
}
