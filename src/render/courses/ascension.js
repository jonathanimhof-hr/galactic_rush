// GALACTIC RUSH V19 — Ascension, the space elevator. The course leaves Anchor Station, the elevator's floating platform
// on the equatorial sea, spirals up round the tether through the clouds, the stratosphere and the edge of space to Apex
// Station, flies under its habitat ring and through its docking tunnel, and dives back down on the outer spiral to the
// sea. The world follows the height the camera stands for (src/sim/air.js, liftkit.js): the planet's horizon drops and
// curves into a globe, the sky goes from blue to black with stars, the air's haze and the sunlight change, the cloud
// layer sinks away beneath; ships diving back through the upper air glow with the heat of re-entry. V21: the platform and
// all that stands on the sea are drawn at the planet's scale too, so from orbit they are as small as the planet makes them. Every solid thing
// inside the racing corridor is drawn exactly where it collides (the course data's obstacles, src/sim/tracks-v19.js;
// drawn in liftparts.js); nothing else reaches into it (tests/v19-ascension-audit.mjs).
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo } from '../geo.js';
import { hexField, gates, pickups, routeGuides, v3 } from './common.js';
import { Frustum } from '../lod.js';
import { ensurePrograms, Clearance } from './v9kit.js';
import { ensureV10Programs } from './v10kit.js';
import { ensureEdenPrograms } from './edenkit.js';
import { ensureLiftPrograms, capMesh, capShape, PLANET_R } from './liftkit.js';
import { airAlt, airRho, AIR } from '../../sim/air.js';
import { buildLiftParts, SINK } from './liftparts.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

export function buildAscension(gfx, t) {
  ensurePrograms(gfx); ensureV10Programs(gfx); ensureEdenPrograms(gfx); ensureLiftPrograms(gfx);
  const rng = makeRng(t.def.seed * 41 + 7), R = () => rng(), items = [], N = t.N, clear = new Clearance(t);
  const okS = (p, r, m = 4) => clear.sphere(p, r, m);
  const tagOf = new Array(N); for (const [tag, ids] of t.tags) for (const i of ids) tagOf[i] = tag;
  const at = tag => t.tags.get(tag) || [];
  // the tether's axis: the centre of the inner spiral (its turns run toward the pilot's left, 240 m in plan)
  let tx = 0, tz = 0; { const ids = [...at('clouds'), ...at('thin')]; for (const i of ids) { const l = Math.hypot(t.tan[i].x, t.tan[i].z); tx += t.pos[i].x + t.tan[i].z / l * 240; tz += t.pos[i].z - t.tan[i].x / l * 240; } tx /= ids.length; tz /= ids.length; }
  // the deck lies below the lowest point of the banked corridor over it (4.3 m), the sea's surface 15 m below the deck
  const T = v3(tx, 0, tz), SEA = -12, DECK = 3.3;
  const W = { t, okS, T, SEA, DECK, R, rng, at, tagOf, clear };

  // ---------------------------------------------------------------- the planet, its clouds, the sky
  const capA = [PLANET_R, 0.003, T.x, T.z], planetU = [0, 0, 900, 0], cloudB = [SEA, 900, 700, 0], cloudC = [0.47, 520, 1, 0];
  const planetB = [SEA, 900, 0, 0], planet = { mesh: gfx.mesh(capMesh(192, 150)), prog: 'c19planet', uniforms: { uCapA: capA, uCapB: planetB, uPlanet: planetU, uClouds: cloudC }, visible: true, tag: 'planet' };
  const clouds = { mesh: gfx.mesh(capMesh(160, 110)), prog: 'c19cloud', uniforms: { uCapA: capA, uCapB: cloudB, uPlanet: planetU, uClouds: cloudC }, blend: 'normal', layer: 1, visible: true, tag: 'cloud layer' };
  const skyA = [0, 0, 0.06, 0];
  const skyG = new Geo(); skyG.sphere(1, 48, 24, [1, 1, 1, 1]);
  const sky = { mesh: gfx.mesh(skyG.build()), prog: 'c19sky', uniforms: { uSkyA: skyA }, visible: true, layer: -2, tag: 'sky' };
  items.push(sky, planet, clouds);

  // ---------------------------------------------------------------- the platform, the tether, the waystations, the
  // station, the climbers and the obstacles
  const parts = buildLiftParts(gfx, t, W, items);

  // ---------------------------------------------------------------- the course kit
  const hex = hexField(gfx, t, i => !(W.enclosed && W.enclosed(i)), [0.55, 0.85, 1]);
  const gt = gates(gfx, t), pk = pickups(gfx, t), rg = routeGuides(gfx, t, { colL: [1, 0.66, 0.3], colR: [0.45, 0.85, 1], corners: () => [0, 1, 2, 3], open: i => !(W.enclosed && W.enclosed(i)) });
  items.push(...hex.items, ...gt.items, ...pk.items, ...rg.items);

  // ---------------------------------------------------------------- the light: values at the sea, and in space
  const SUN = v3(0.46, 0.6, -0.65).normalize();
  const GROUND = { sunCol: [3.05, 2.9, 2.65], fogCol: [0.62, 0.74, 0.9], fog: 0.00011, envInt: 1.0, expo: 0.86 }, SPACE = { sunCol: [3.7, 3.62, 3.5], fogCol: [0.03, 0.05, 0.1], fog: 0.000012, envInt: 0.42, expo: 0.76 };
  const env = { sunDir: SUN, sunCol: GROUND.sunCol.slice(), fogCol: GROUND.fogCol.slice(), fog: GROUND.fog, fogH: [SEA, 900], sky: 'atmo', zen: [0.07, 0.2, 0.55], hor: [0.62, 0.74, 0.9],
    dirt: 0.25, streak: 0.4, flare: 0.85, envInt: 1.0, expo: 0.86, shafts: 0.35, reverb: 'open', nebA: [0.3, 0.4, 0.6], nebB: [0.4, 0.5, 0.7], nebC: [0.9, 0.95, 1], base: [0.02, 0.03, 0.05], neb: 0, seed: 9.2, sat: 1.05, lift: [0.004, 0.006, 0.01], gain: [1, 1, 1.02] };

  // ---------------------------------------------------------------- the course's parts, named on the first lap
  const notes = [['anchor', 'Anchor Station'], ['lift', 'The Climb'], ['clouds', 'Through the Clouds'], ['thin', 'The Stratosphere'], ['edge', 'The Edge of Space'], ['apex', 'Apex Station'], ['gateway', 'The Docking Tunnel'],
    ['dive', 'The Dive'], ['reentry', 'Re-entry'], ['sea', 'Over the Ocean'], ['final', 'Home Straight']].map(([tag, text]) => ({ i: at(tag)[0], text }));
  let lastTi = -1; const notice = me => { if (!me || me.wrecked || me.lap > 1) return null; const ti = me.ti, prev = lastTi; lastTi = ti; if (prev < 0 || ti === prev) return null;
    for (const n of notes) if (n.i > prev && n.i <= ti && ti - prev < 40) return { text: n.text, style: '', dur: 1.8 }; return null; };

  const fr = new Frustum(), view = { alt: 0, space: 0, rho: 1 };
  let puffT = 0;
  return { items, env, notice, W, view,
    cull(cam) { fr.set(cam, gfx); parts.cull && parts.cull(fr); },
    hexState: me => { hex.state.ship.copy(me ? me.ship.pos : v3(0, 0, 0)); return hex.state; }, hexHit: (p, time) => hex.hit(p, time),
    update(dt, time, race, fx, cam, me) {
      gt.update(race, time); pk.update(dt, time, fx); rg.update(fx, cam, race, time); parts.update && parts.update(dt, time, fx, cam, race);
      if (!cam) return;
      // the height the camera stands for, and everything that follows it
      // V21: the planet and all on it are one world drawn at the scale k about a point SINK metres under the sea at the
      // tether's foot (liftparts.js: W.surface), with the camera k·h above its drawn sea: k = (y - SEA + SINK) / (h + SINK)
      const y = cam.pos.y, h = airAlt(y), kw = Math.min(1, (y - SEA + SINK) / (Math.max(2, h) + SINK)), sink = SINK * (1 - kw);
      const H = Math.max(2, y - SEA + sink), rho = airRho(y), space = Math.pow(smooth(2500, 90000, h), 0.7), sh = capShape(H, h);
      planetB[2] = -sink;
      view.alt = h; view.space = space; view.rho = rho;
      capA[0] = sh.R; capA[1] = sh.phiMax; planetU[0] = h; planetU[1] = space;
      // the cloud deck: at its height near the sea, sinking onto the planet as the camera climbs (its clear eye with it)
      const k = sh.R / PLANET_R; if (W.surface) W.surface.setScale(k); // V21: the platform at the planet's scale (liftparts.js), as the clouds below
      cloudB[2] = (y <= AIR.deck ? 700 : Math.max(3, 700 * k)) - sink; cloudC[1] = Math.max(2, 520 * Math.min(1, k * 1.4)); // the clear eye round the tether: both spirals inside it
      skyA[0] = space; skyA[1] = sh.dip; skyA[2] = 0.06 * (1 - space) + 0.012 * space; skyA[3] = smooth(0.25, 0.8, space);
      env.sunCol = mix(GROUND.sunCol, SPACE.sunCol, space); env.fogCol = mix(GROUND.fogCol, SPACE.fogCol, space); env.fog = GROUND.fog * (0.12 + 0.88 * rho) + SPACE.fog * space;
      env.envInt = GROUND.envInt + (SPACE.envInt - GROUND.envInt) * space; env.expo = GROUND.expo + (SPACE.expo - GROUND.expo) * space;
      // the barrier's glow, quieter against the black of space
      for (const it of hex.items) it.opacity = 1 - 0.78 * space;
      // inside the cloud deck: wisps streaming past
      if (fx && Math.abs(y - 700) < 110 && (puffT -= dt) <= 0) { puffT = 0.05; const f = cam.fwd;
        for (let n = 0; n < 2; n++) { const d = 30 + R() * 90, s = v3((R() - 0.5) * 120, (R() - 0.5) * 50, 0); fx.spawn(cam.pos.x + f.x * d + s.x, cam.pos.y + f.y * d + s.y, cam.pos.z + f.z * d + s.x * 0.3, 0, 0, 0, 1.4, 18, 34, 0.95, 0.96, 1, 0.12, false, 0.2, 0, 0); } }
      // re-entry: ships diving through the upper air glow (from 120 km down to 40 km, the faster the brighter)
      if (fx && race) for (const r of race.racers) { if (r.wrecked) continue; const s = r.ship, a = airAlt(s.pos.y), vy = -s.vel.y;
        if (a > 40000 && a < 120000 && vy > 40) { const k2 = clamp((vy - 40) / 110, 0, 1) * Math.sin(Math.PI * (a - 40000) / 80000), v = s.vel;
          if (R() < 0.4 + k2) fx.spawn(s.pos.x + (R() - 0.5) * 3, s.pos.y + (R() - 0.5) * 3, s.pos.z + (R() - 0.5) * 3, -v.x * 0.15, -v.y * 0.15, -v.z * 0.15, 0.35, 3.5 + 3 * k2, 0.5, 1, 0.45 + 0.25 * R(), 0.12, 0.5 + 0.5 * k2, true, 0.4, 1, 0); } }
    } };
}
