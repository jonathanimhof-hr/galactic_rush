// GALACTIC RUSH V18 — the leaps of Skyreach, a system of that course alone.
//
// Skyreach's islands float in their own lift: over an island (and everywhere else in the game) ships fly as they always
// have. Between the islands the course leaps across the open sky, and there the planet's gravity takes hold: a ship that
// leaves an island's edge starts to fall, faster and faster, until the next island's lift catches it. The course data's
// `sky.leaps` names the leap sections by tag; t.sky.fall (0..1 per sample) is 1 over the gap and ramps in and out over
// SKY.ramp metres at its ends.
//   * The fall moves the ship, not its velocity (as Cryost's wind does): every step a falling ship sinks by its fall
//     speed, which grows by SKY.g per second while it is over the gap. So the flight model, its grip and its speed are
//     untouched, the arc is a true parabola, and you steer as always: pull up to stretch the leap, push down to dive.
//   * Over an island (fall 0) the lift takes the fall speed away within a fraction of a second (SKY.catch per second),
//     so a ship lands softly; a wreck or a respawn ends the fall at once.
//   * The AI pilots aim above their aim point by the drop they will meet on the way to it (skyAim, one guarded term in
//     each of the AI's two steering functions; the other courses' AI is unchanged, tested by whole race replays).
// The race loop calls skyFall() only when the course has t.sky. No other course has it.
import { clamp, smoother } from '../math.js';

export const SKY = Object.freeze({ g: 20, ramp: 30, catch: 7 });

// t.sky: the fall weight per sample from the leap sections' tags
export function skyField(t, spec) {
  const N = t.N, fall = new Float32Array(N), leaps = [];
  for (const tag of spec.leaps) { const ids = t.tags.get(tag) || []; if (!ids.length) throw new Error(`no section ${tag}`);
    const n = ids.length; leaps.push({ tag, i0: ids[0], i1: ids[n - 1], n });
    for (let j = 0; j < n; j++) { const d = Math.min(j, n - 1 - j) * t.D; fall[ids[j]] = Math.max(fall[ids[j]], smoother(clamp(d / SKY.ramp, 0, 1))); } }
  t.sky = { fall, leaps };
  return t;
}

// One step of the fall for one ship, before its collisions
export function skyFall(t, race, r, dt) {
  if (r.wrecked || r.skyResp !== (r.resp || 0)) { r.fallV = 0; r.skyResp = r.resp || 0; if (r.wrecked) return; } // a wreck or a respawn ends the fall
  const f = t.sky.fall[r.ti] || 0; let v = r.fallV || 0;
  if (f > 0) v += SKY.g * f * dt; else v *= Math.exp(-SKY.catch * dt);
  if (v < 1e-3) v = 0;
  r.fallV = v; if (v > 0) r.ship.pos.y -= v * dt;
}

// how far above its aim point an AI pilot aims: the drop it will meet before it gets there
export function skyAim(t, r, ti, s) {
  const f = t.sky.fall[ti] || 0, v0 = r.fallV || 0; if (f <= 0 && v0 <= 0) return 0;
  const d = Math.hypot(t.pos[ti].x - s.pos.x, t.pos[ti].y - s.pos.y, t.pos[ti].z - s.pos.z), tau = d / Math.max(40, s.vel.len());
  return v0 * tau + 0.5 * SKY.g * f * tau * tau;
}
