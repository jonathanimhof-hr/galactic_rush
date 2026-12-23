// GALACTIC RUSH V19 — the air of Ascension, a system of that course alone.
//
// Ascension climbs a space elevator from the sea to the edge of space and dives back. The course maps its own height
// onto the height above the planet it stands for (airAlt: true metres up to the cloud deck at 700 m, then growing
// exponentially to about 1,000 km at the station) and the air thins with it (scale height 8.5 km): t.air.rho, 1 at the
// sea, a tenth in the stratosphere, nothing above the edge of space (100 km).
//   * Thin air carries a ship faster: its top speed rises by up to AIR.speed (12 %) in the vacuum (no air resistance).
//   * Thin air steers less: a ship's grip (how fast its sideways motion turns into forward motion) falls to AIR.grip
//     (60 %) of itself in the vacuum, so in the turns of the spirals it carries its momentum and drifts wide.
// Both act through stepFlight()'s environment (env.air, src/sim/flight.js: two guarded lines, nothing changes when it
// is absent); the race loop passes env.air only when the course has t.air. No other course has it.
export const AIR = Object.freeze({ speed: 0.12, grip: 0.6, deck: 700, k: 206.6, scale: 8500, karman: 100000 });

// the height above the planet (metres) that a course height stands for
export function airAlt(y) { return y <= AIR.deck ? Math.max(0, y) : AIR.deck * Math.exp((y - AIR.deck) / AIR.k); }
// the air's density relative to the sea's (1 at the sea, 0 in space)
export function airRho(y) { return Math.exp(-airAlt(y) / AIR.scale); }
// the course height of the edge of space
export const KARMAN_Y = AIR.deck + AIR.k * Math.log(AIR.karman / AIR.deck);

export function airField(t) {
  const rho = new Float32Array(t.N); for (let i = 0; i < t.N; i++) rho[i] = airRho(t.pos[i].y);
  t.air = { rho, karman: KARMAN_Y };
  return t;
}
