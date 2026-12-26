// GALACTICUS V30 — the maps' look: per course (by its id) the lit planet-side sky with its cloud decks (gfx.js, sky30),
// the colour grade the course is shown with, and the ambient particles in its air (ambient.js). buildCourse (index.js)
// passes every built course through applyLook. Visual only: nothing here touches the track, its obstacles or the race.
import { Ambient, ambientScale } from '../ambient.js';

// sky: { clouds } turns the course's 'atmo' sky into V30's lit atmosphere; clouds: { cover, scale, soft, drift, cirrus,
//   cirrusScale, storm, col, amb } (cover 0 for a clear sky); skip(env) leaves an environment as it is (an underwater one)
// grade: fields copied onto the course's environments; gfx.js multiplies or adds them on top of what the course sets per
//   frame itself: satMul, expoMul, con30 (contrast about mid-grey), sunMul (the sun), envMul (the sky's light), fogMul (the haze), lift30, gain30;
//   cloudShade [darkness, scale, cover, altitude] and cloudWind [x, z]: the cloud deck's shadows drifting over the world (cshade.js)
// ambient: [kind, overrides, when(course, cam)] per field
export const LOOK = {
  // the worlds in space: the deeper baked nebula and richer star field (space), dust and sparks in the air
  foundry: { grade: { con30: 1.06, satMul: 1.08, sunMul: 1.1, lift30: [0.004, 0.006, 0.012], gain30: [1.03, 1.0, 0.96] }, space: true, ambient: [['sparks', { n: 150 }], ['dust', { col: [0.9, 0.7, 0.5], a: 0.16, n: 320 }]] },
  belt: { grade: { con30: 1.08, satMul: 1.1, sunMul: 1.25, envMul: 0.88, gain30: [1.02, 1.0, 0.97] }, space: true, ambient: [['spacedust', { n: 620 }]] },
  ring: { grade: { con30: 1.06, satMul: 1.06, sunMul: 1.2, envMul: 0.9 }, space: true, ambient: [['spacedust', { col: [1.0, 0.94, 0.82], n: 560, a: 0.32 }]] },
  nexus: { grade: { con30: 1.05, satMul: 1.05 }, space: true, ambient: [['spacedust', { n: 380, a: 0.3 }]] },
  vashti: { grade: { con30: 1.06, satMul: 1.06, sunMul: 1.2, envMul: 0.9 }, space: true, ambient: [['spacedust', { col: [1.0, 0.9, 0.78], n: 520 }]] },
  cruiser: { grade: { con30: 1.05, satMul: 1.05 }, space: true, ambient: [['spacedust', { n: 420 }], ['sparks', { n: 120 }]] },
  hyperdrive: { grade: { con30: 1.04, satMul: 1.08 }, space: true },
  // the planet-side worlds
  eden: { grade: { cloudShade: [0.5, 0.00055, 0.42, 1600], cloudWind: [0.012, 0.005], con30: 1.08, satMul: 1.1, sunMul: 1.12, envMul: 0.9, fogMul: 1.1, lift30: [0.0, 0.004, 0.012], gain30: [1.04, 1.01, 0.95] }, sky: { clouds: { cover: 0, scale: 1.2, soft: 0.1, drift: 0.006, cirrus: 0.35 } }, ambient: [['motes', { col: [1.5, 1.45, 1.2] }]] },
  canopy: { grade: { cloudShade: [0.3, 0.0006, 0.4, 2400], cloudWind: [0.01, 0.006], con30: 1.06, satMul: 1.08, sunMul: 1.12, fogMul: 0.9, shafts: 0.6 }, sky: { clouds: { cover: 0.55, scale: 1.0, soft: 0.13, drift: 0.004, cirrus: 0.15, shade: 0.9 } }, ambient: [['motes'], ['fireflies', { n: 90 }]] },
  dune2: { grade: { cloudShade: [0.28, 0.00038, 0.2, 2500], cloudWind: [0.012, 0.004], con30: 1.06, satMul: 1.08, sunMul: 1.08, fogMul: 0.8, gain30: [1.04, 1.0, 0.94] }, sky: { clouds: { cover: 0, scale: 0.8, soft: 0.14, drift: 0.008, cirrus: 0.6, cirrusScale: 1.1 } }, ambient: [['dust', { n: 640 }]] },
  frontline: { grade: { cloudShade: [0.36, 0.0005, 0.5, 1500], cloudWind: [0.014, 0.006], con30: 1.06, satMul: 1.0, fogMul: 0.92, gain30: [1.03, 1.0, 0.97] }, sky: { clouds: { cover: 0, scale: 1.1, soft: 0.16, drift: 0.007, cirrus: 0.2, storm: 0.6, bright: 0.8 } }, ambient: [['ash', { n: 420, a: 0.55 }], ['embers', { n: 160 }]] },
  ignara: { grade: { cloudShade: [0.3, 0.00055, 0.5, 1500], cloudWind: [0.01, 0.004], con30: 1.08, satMul: 1.1, gain30: [1.05, 0.98, 0.92] }, sky: { clouds: { cover: 0, scale: 0.9, soft: 0.18, drift: 0.005, storm: 0.9, bright: 0.7, shade: 0.7 } }, ambient: [['embers'], ['ash', { n: 360, a: 0.6 }]] },
  cryost: { grade: { cloudShade: [0.32, 0.00045, 0.35, 1800], cloudWind: [0.012, 0.005], con30: 1.08, satMul: 1.15, sunMul: 1.15, fogMul: 0.7, lift30: [0.0, 0.005, 0.015] }, sky: { clouds: { cover: 0, scale: 0.9, soft: 0.16, drift: 0.005, cirrus: 0.45 } }, ambient: [['snow']] },
  pelagos: { grade: { cloudShade: [0.34, 0.00065, 0.6, 1200], cloudWind: [0.02, 0.008], con30: 1.06, satMul: 0.95, fogMul: 0.9, lift30: [0.0, 0.004, 0.008] }, sky: { clouds: { cover: 0, scale: 1.0, soft: 0.18, drift: 0.01, storm: 0.8, bright: 0.75 } }, ambient: [['spray'], ['rain', { n: 600, a: 0.3 }]] },
  spire: { grade: { cloudShade: [0.22, 0.0004, 0.25, 2000], cloudWind: [0.008, 0.004], con30: 1.05, satMul: 1.12, expoMul: 1.05 }, sky: { clouds: { cover: 0.22, scale: 0.7, soft: 0.15, drift: 0.004, cirrus: 0.55, cirrusScale: 1.2 } }, ambient: [['dust', { col: [0.8, 0.75, 0.7], a: 0.2, n: 300 }]] },
  ascension: { grade: { cloudShade: [0.32, 0.0005, 0.4, 1500], cloudWind: [0.01, 0.005], con30: 1.05, satMul: 1.08 }, sky: { clouds: { cover: 0, scale: 1.1, soft: 0.12, drift: 0.005, cirrus: 0.4 } } },
  skyreach: { grade: { cloudShade: [0.32, 0.0006, 0.4, 2000], cloudWind: [0.012, 0.005], con30: 1.06, satMul: 1.1, sunMul: 1.1 }, sky: { clouds: { cover: 0.0, cirrus: 0.55, cirrusScale: 1.3, drift: 0.004 } }, ambient: [['motes', { n: 260 }]] },
  atlantis2: { grade: { cloudShade: [0.36, 0.00055, 0.4, 1600], cloudWind: [0.012, 0.006], con30: 1.05, satMul: 1.1 }, sky: { clouds: { cover: 0, scale: 1.1, soft: 0.11, drift: 0.006, cirrus: 0.3 }, skip: e => e.fog > 0.001 }, ambient: [['bubbles', {}, (c, cam) => cam && cam.pos.y < 0], ['spray', { n: 260 }, (c, cam) => cam && cam.pos.y >= 0]] },
  paradox: { grade: { cloudShade: [0.26, 0.0005, 0.3, 1800], cloudWind: [0.01, 0.005], con30: 1.04, satMul: 1.08 }, sky: { clouds: { cover: 0.25, scale: 0.8, soft: 0.15, drift: 0.01, cirrus: 0.5 } }, ambient: [['motes', { col: [1.2, 0.9, 1.6] }]] },
};

// copies the look onto one of the course's environment objects (once per object: courses that swap environments,
// such as Atlantis above and under the sea, get each one patched the first time it is shown)
export function patchEnv(L, env) {
  if (!env || env._v30) return; env._v30 = true;
  if (L.space && env.sky !== 'atmo') env.sky30 = true; // the deeper baked nebula and the richer star field
  if (L.sky && env.sky === 'atmo' && !(L.sky.skip && L.sky.skip(env))) { env.sky30 = true;
    if (L.sky.clouds) { const k = env.clouds = { ...L.sky.clouds }, S = env.sunCol || [2, 2, 2], H = env.hor || [0.5, 0.5, 0.5], Z = env.zen || [0.1, 0.2, 0.4];
      // unless the look names them, the decks are lit by the course's own sun and shaded by its own sky
      if (!k.col) k.col = S.map((v, i) => (v * 0.42 + H[i] * 0.55) * (k.bright ?? 1));
      if (!k.amb) k.amb = H.map((v, i) => (v * 0.55 + Z[i] * 0.9) * (k.shade ?? 1)); } }
  if (L.grade) for (const k in L.grade) { const v = L.grade[k]; env[k] = typeof v === 'function' ? v(env) : Array.isArray(v) ? v.slice() : v; }
  if (L.env) L.env(env);
}

export function applyLook(gfx, track, c) {
  const L = LOOK[track.def.id]; if (!L || !c) return c;
  patchEnv(L, c.env);
  const sc = ambientScale(gfx), fields = (L.ambient || []).map(([kind, o = {}, when = null], i) => ({ f: new Ambient(kind, { ...o, scale: (o.scale ?? 1) * sc }, (track.def.seed || 1) + i * 101), when }));
  const draw = (fx, cam, t) => { patchEnv(L, c.env); for (const { f, when } of fields) { f.on = !when || !!when(c, cam); f.draw(fx, cam, t); } };
  const up = c.update; c.update = function (...a) { const r = up ? up.apply(this, a) : undefined; draw(a[3], a[4], a[1]); return r; };
  if (c.ambient) { const am = c.ambient; c.ambient = function (...a) { const r = am.apply(this, a); draw(a[2], a[3], a[1]); return r; }; }
  c.look30 = L; return c;
}
