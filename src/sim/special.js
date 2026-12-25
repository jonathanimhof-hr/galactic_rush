// GALACTICUS V28 — the special races (tracks-v28.js): sprints from a start to a finish, and Hyperdrive's hyper field.
//
// A sprint course is still a closed path for the simulation (track.js), so the flight model, the collisions, the AI,
// respawns and the cameras work on it unchanged. Its course data marks three parts:
//   * the race: from the start line (sample 0) to the finish line (the first sample of the segment tagged
//     def.sprint.finish); the checkpoints are spread over it, and a racer who reaches the finish line has finished
//     (race.js: the sprint's one "lap" ends there, not back at the start);
//   * the run-out beyond the finish, and the approach before the start (the grid stands on it): drawn, flown only
//     before the start and after the finish;
//   * the way back (tagged 'hidden'): far below and away from the rest, never drawn and never raced. A racer that
//     reaches it (after the finish, or in the menu's background race) is taken back to the grid.
// The hyper field: track.hyper[i] multiplies a ship's top speed (and lets it accelerate hard enough to get there) over
// the segment tagged sprint.hyper.tag: from 1 up to k over its first `up` metres (the catapult), k, then back to 1
// over its last `down` metres (the exit). It is a function of the course position alone, as every other field.
import { smoother, clamp } from '../math.js';

export function sprintSetup(t, def) {
  const S = def.sprint, tags = t.tags, first = tag => (tags.get(tag) || [])[0];
  const F = first(S.finish), hid = tags.get('hidden') || [], app = tags.get('approach') || [];
  if (F == null || !hid.length || !app.length) throw new Error(`${def.id}: a sprint needs its finish, approach and hidden parts`);
  const end = (tags.get(S.finish) || []).slice(-1)[0]; // the run-out's last sample
  const hidden = new Uint8Array(t.N); for (const i of hid) hidden[i] = 1;
  t.sprint = { F, end, approach0: app[0], hidden, dist: F * t.D, zones: null };
  // checkpoints over the race only (sample 0 is the start line; the finish closes the sprint's one lap)
  const C = def.checkpoints || 8; t.cpIdx = []; t.cpS = [];
  for (let k = 0; k < C; k++) { const i = Math.round(k * F / C); t.cpIdx.push(i); t.cpS.push(i * t.D); }
  // the worlds of a course that has them (Paradox): the zone of every sample, from the segments where each begins
  if (S.zones) { const z = new Uint8Array(t.N), starts = S.zones.map(([tag, name], k) => [first(tag), k]).sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < t.N; i++) { let k = starts[0][1]; for (const [i0, kk] of starts) if (i >= i0) k = kk; z[i] = k; }
    for (const i of app) z[i] = starts[0][1]; // the approach to the start belongs to the first world
    t.sprint.zones = z; t.sprint.zoneNames = S.zones.map(q => q[1]); }
  // the distance a lower-bound check of a race's time may assume (src/account/rules.js minLap): the race's length, the
  // hyper section counted as if flown at its top multiple
  t.checkLength = F * t.D;
  return t;
}
// a sprint's drawn path in order (the approach, the race, the run-out): what its maps show
export function sprintPoints(t) { const S = t.sprint, out = []; for (let i = S.approach0; i < t.N; i++) out.push(t.pos[i]); for (let i = 0; i <= S.end; i++) out.push(t.pos[i]); return out; }
// the parts of a sprint course that are drawn: the approach, the race and the run-out (not the way back)
export const sprintVisible = (t, i) => !t.sprint || !t.sprint.hidden[t.wrapIdx(i)];

export function hyperField(t, o) {
  const ids = t.tags.get(o.tag) || []; if (!ids.length) throw new Error('no hyper section');
  const k = new Float32Array(t.N).fill(1), n = ids.length;
  for (let j = 0; j < n; j++) { const s = j * t.D, r = (n - 1 - j) * t.D; k[ids[j]] = 1 + (o.k - 1) * smoother(clamp(s / o.up, 0, 1)) * smoother(clamp(r / o.down, 0, 1)); }
  t.hyper = k; t.hyperK = o.k; t.hyperIds = [ids[0], ids[n - 1]];
  if (t.sprint) { const hyperLen = n * t.D; t.checkLength = t.sprint.dist - hyperLen + hyperLen / o.k; }
  return t;
}
