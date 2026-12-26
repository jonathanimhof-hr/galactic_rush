// Course builder registry. Each course module returns { items, env, update(dt, t, race, fx, cam), hexState, hexHit, light }.
// V30: every built course passes through applyLook (look30.js): the map's lit sky and cloud decks, its grading and
// the ambient particles in its air.
import { applyLook } from './look30.js';
const BUILDERS = {};
export function registerCourse(theme, fn) { BUILDERS[theme] = fn; }
export function buildCourse(gfx, track) {
  const fn = BUILDERS[track.def.theme];
  if (!fn) throw new Error('No course builder for ' + track.def.theme);
  return applyLook(gfx, track, fn(gfx, track));
}
