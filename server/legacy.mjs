// GALACTIC RUSH V25 server — courses that older games still race online but this source no longer builds.
// V25 reworked Dune Expanse and Atlantis and gave the reworked courses new ids ('dune2', 'atlantis2'), so that a V25
// pilot and a V23 or V24 pilot are never sent to the "same" course drawn two different ways. The old ids stay online
// for the games that know them: a field of V23 and V24 pilots still races V23's Dune Expanse ('dune'), a field of V24
// pilots V24's Atlantis ('atlantis'). The server measures progress by the course's length and its checkpoints
// (race.mjs), so it keeps those numbers of the old courses here, exactly as V24's src/sim/tracks.js builds them
// (tests/v25.test.js checks them against the copy of V24's site kept in dist/site-v24 for its course ids).
export const LEGACY_COURSES = Object.freeze({
  dune: Object.freeze({ name: 'Dune Expanse', L: 9931.829700120128, cpS: Object.freeze([0, 991.9829905879145, 1987.96591258949, 2979.9489031774046, 3971.931893765319, 4967.914815766894, 5959.897806354809, 6951.8807969427235, 7943.863787530638, 8939.846709532214]) }),
  atlantis: Object.freeze({ name: 'Atlantis', L: 9495.977663906753, cpS: Object.freeze([0, 947.9977701541283, 1899.995530899624, 2847.9933010537525, 3799.991061799248, 4747.988831953377, 5695.986602107505, 6647.984362853001, 7595.982133007129, 8547.979893752625]) }),
});
