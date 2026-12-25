// GALACTIC RUSH V8 server — course selection for tournament stages. The server picks; the games only load what it
// sends, so every pilot races the same course. Each stage gets its own random pick from the eligible courses; a course
// already raced in the tournament is not picked again while another eligible course is left.
import { randomInt } from 'node:crypto';
import { TRACK_DEFS } from '../src/sim/tracks.js';
import { LEGACY_COURSES } from './legacy.mjs';

// V16: a course marked offline (Eden Prime) is raced offline only: the stages are picked from the courses every live
// version of the game knows, so a pilot on an older version is never sent to a course it cannot build.
// V23: the eight courses every live version knows (V12 to V22 know no others) stay ALL_TRACKS. A V23 game tells the
// server in its hello which courses it can race (C.HELLO's `courses`); a tournament is raced on the courses all of its
// pilots know, so a field of V23 pilots races every course (the ones added since V16 too), and a field with a pilot on
// an older version keeps to these eight.
export const ALL_TRACKS = Object.freeze(TRACK_DEFS.filter(d => !d.offline).map(d => d.id));
// V25: and the old ids of the courses V25 reworked (legacy.mjs), for the V23 and V24 games that still race them
export const ONLINE_TRACKS = Object.freeze([...TRACK_DEFS.map(d => d.id), ...Object.keys(LEGACY_COURSES)]); // every course this server can run
// a course replaced by a newer one in the games that know both: Halo of Vashti's new route takes the classic route's
// place wherever every pilot knows it (in a field with an older version, the classic route is raced)
export const SUPERSEDED = Object.freeze({ ring: 'vashti' });
export const cryptoRng = n => randomInt(n); // uniform integer in [0, n)

// the courses a pilot can race: what its game announced (only courses this server runs), else the eight of the older versions
export function knownCourses(list) {
  if (!Array.isArray(list)) return ALL_TRACKS.slice();
  const k = ONLINE_TRACKS.filter(id => list.includes(id));
  return ALL_TRACKS.every(id => k.includes(id)) ? k : ALL_TRACKS.slice(); // a game always knows the eight; anything less is not trusted
}
// the courses a whole field can race (every pilot knows them)
export function commonCourses(lists) { return ONLINE_TRACKS.filter(id => lists.every(l => l.includes(id))); }

// eligible: course ids; rng(n) -> integer in [0, n)
export function createMapPicker({ eligible = ONLINE_TRACKS, rng = cryptoRng } = {}) {
  const list = eligible.filter(id => ONLINE_TRACKS.includes(id));
  if (!list.length) throw new Error('no eligible courses');
  return {
    eligible: list,
    // known: the courses the field can race (default: the eight every version knows)
    pick(exclude = [], known = ALL_TRACKS) {
      let pool = list.filter(id => known.includes(id));
      for (const [old, nu] of Object.entries(SUPERSEDED)) if (pool.includes(nu)) pool = pool.filter(id => id !== old);
      if (!pool.length) pool = list.filter(id => ALL_TRACKS.includes(id));
      if (!pool.length) pool = list;
      const fresh = pool.filter(id => !exclude.includes(id)), from = fresh.length ? fresh : pool;
      return from[rng(from.length)];
    },
  };
}
