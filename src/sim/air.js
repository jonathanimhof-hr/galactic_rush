// GALACTIC RUSH V19 — the air of Ascension, a system of that course alone.
//
// Ascension climbs a space elevator from the sea to the edge of space and dives back. The course maps its own height
// onto the height above the planet it stands for (airAlt: true metres up to the cloud deck at 700 m, then growing
// exponentially to about 1,000 km at the station) and the air thins with it (scale height 8.5 km): t.air.rho, 1 at the
// sea, a tenth in the stratosphere, nothing above the edge of space (100 km).
//   * Thin air carries a ship faster: its top speed rises by up to AIR.speed (12 %) in the vacuum (no air resistance).
//   * Thin air steers less: a ship's grip (how fast its sideways motion turns into forward motion) falls to AIR.grip
//     (60 %) of itself in the vacuum, so in the turns of the spirals it carries its momentum and drifts wide.
//   * V21: gravity. It pulls a ship back on the climb and carries it faster on the dive: its pull along the flight path
//     (g · sin of the climb angle) works against the engine as on any real craft, so the speed a ship settles at is
//     v = v_top · sqrt(1 - g·sin(climb) / a), where a is what its engine accelerates it with (its thrust per mass); the
//     same pull acts at once on the ship's speed (and alone when the throttle is off). g weakens with the height the
//     course stands for, g0 · (R / (R + h))^2: 9.81 m/s² at the sea, 7.3 at the station (1,000 km up; in orbit nothing is
//     weightless, it only falls). The course's own metres are the ship's metres: a climb of 1 m is 1 m against gravity.
// All act through stepFlight()'s environment (env.air, env.grav, src/sim/flight.js: guarded lines, nothing changes when
// they are absent); the race loop passes them only when the course has t.air. No other course has it.
export const AIR = Object.freeze({ speed: 0.12, grip: 0.6, deck: 700, k: 206.6, scale: 8500, karman: 100000 });

// the height above the planet (metres) that a course height stands for
export function airAlt(y) { return y <= AIR.deck ? Math.max(0, y) : AIR.deck * Math.exp((y - AIR.deck) / AIR.k); }
// the air's density relative to the sea's (1 at the sea, 0 in space)
export function airRho(y) { return Math.exp(-airAlt(y) / AIR.scale); }
// the course height of the edge of space
export const KARMAN_Y = AIR.deck + AIR.k * Math.log(AIR.karman / AIR.deck);

// V21: gravity at a course height (m/s²): g0 at the sea, weaker with the height it stands for, by the inverse square
export const GRAV = Object.freeze({ g0: 9.81, R: 6371000 });
export function gravAt(y) { const r = GRAV.R / (GRAV.R + airAlt(y)); return GRAV.g0 * r * r; }

export function airField(t) {
  const rho = new Float32Array(t.N), g = new Float32Array(t.N); for (let i = 0; i < t.N; i++) { rho[i] = airRho(t.pos[i].y); g[i] = gravAt(t.pos[i].y); }
  t.air = { rho, karman: KARMAN_Y, g };
  return t;
}
