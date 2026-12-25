// GALACTIC RUSH V24 — Atlantis, the city under the sea (src/sim/tracks-v24.js).
// Above the water: Poseidon Station on a sunlit tropical sea (atlantisworks.js), a sky of trade-wind clouds. Under it:
// the sea floor 590 m down, a basin ringed by ridges; the city in it (atlantiscity.js): Plato's rings round its
// citadel, the Temple of Poseidon and its spire at the centre, the race's great curve through the ring of districts
// round it; the shafts, tubes and locks (atlantisworks.js); its submarines, fish, kelp and bubbles (atlantislife.js).
// Two media, two lightings: in the air the sky's (one environment light), under water the sea's (a second one, baked
// from a sky that is the water itself: bright toward the surface, dark below). The game's fog becomes the water's:
// thick and blue in the open sea, thinner inside the dry tubes, where the camera looks out through glass; sunlight
// reaching any point is absorbed by the water above it (atlantiskit.js), so the light changes with depth everywhere.
// Every solid thing inside the corridor is drawn exactly where it collides (tests/v24-atlantis-audit.mjs).
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo } from '../geo.js';
import { hexField, gates, pickups, routeGuides, v3 } from './common.js';
import { Frustum } from '../lod.js';
import { ensurePrograms, Clearance, domeGeo, fbm2, ridged2 } from './v9kit.js';
import { ensureAtlantisPrograms } from './atlantiskit.js';
import { buildAtlantisCity } from './atlantiscity.js';
import { buildAtlantisWorks } from './atlantisworks.js';
import { buildAtlantisLife } from './atlantislife.js';
import { CITY_TAGS } from '../../sim/tracks-v24.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const mix = (a, b, k) => a.map((v, j) => v + (b[j] - v) * k);
export const SEA = Object.freeze({ Y: 0, FLOOR: -590, GS: 16 }); // the surface; the sea floor under the city; the floor's grid
const WET = new Set([...CITY_TAGS, 'outflow']), DRY = new Set(['intake', 'shaft', 'tube', 'spiral', 'lift']); // where the corridor is open sea, where a dry tube

export function buildAtlantis(gfx, t) {
  ensurePrograms(gfx); ensureAtlantisPrograms(gfx);
  const rng = makeRng(t.def.seed * 41 + 11), R = () => rng(), items = [], N = t.N, clear = new Clearance(t);
  const tagOf = new Array(N); for (const [tag, ids] of t.tags) for (const i of ids) tagOf[i] = tag;
  const at = tag => t.tags.get(tag) || [];
  // the uniforms every Atlantis program shares (updated each frame): the sea (surface, absorption, caustics, camera under water)
  const U = { uSea: [SEA.Y, 1, 1, 0], uDeepC: [0.01, 0.07, 0.11], uShallowC: [0.04, 0.32, 0.36], uRayI: 1, uJetI: 1, uHoleA: [0, 0, 0, 0], uHoleB: [0, 0, 0, 0] };
  const W = { t, R, rng, at, tagOf, clear, U, items };

  // ---------------------------------------------------------------- the course's samples in a plan grid
  const SC = 60, sgrid = new Map(), gk = (a, b) => (a + 4096) * 8192 + b + 4096, PX = new Float64Array(N), PZ = new Float64Array(N);
  for (let i = 0; i < N; i++) { const p = t.pos[i], k = gk(Math.floor(p.x / SC), Math.floor(p.z / SC)); PX[i] = p.x; PZ[i] = p.z; let a = sgrid.get(k); if (!a) sgrid.set(k, a = []); a.push(i); }
  // the nearest sample in plan (optionally only those pick() accepts): its index, lateral offset, offset along, distance
  const near = (x, z, reach = 160, pick = null) => { let best = null, bd = reach * reach; const r = Math.ceil(reach / SC), cx = Math.floor(x / SC), cz = Math.floor(z / SC);
    for (let a = cx - r; a <= cx + r; a++) for (let b = cz - r; b <= cz + r; b++) { const s = sgrid.get(gk(a, b)); if (!s) continue;
      for (let n = 0; n < s.length; n++) { const i = s[n]; if (pick && !pick(i)) continue; const dx = PX[i] - x, dy = PZ[i] - z, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } } }
    if (best === null) return null; const p = t.pos[best], B = t.bin[best], bl = Math.hypot(B.x, B.z) || 1, Tn = t.tan[best], tl = Math.hypot(Tn.x, Tn.z) || 1;
    return { i: best, lat: ((x - p.x) * B.x + (z - p.z) * B.z) / bl, along: ((x - p.x) * Tn.x + (z - p.z) * Tn.z) / tl, d: Math.sqrt(bd) }; };
  W.near = near;
  const floorAt = i => t.pos[i].y - t.h[i] * t.nrm[i].y; // the corridor's floor at a sample (level sections)
  W.floorAt = floorAt;

  // ---------------------------------------------------------------- the city's plan: Plato's rings round the citadel
  // the race's curve through the city is two quarter circles of 800 m round two centres and the agora's straight between
  const arcCentre = tag => { const ids = at(tag), i = ids[Math.floor(ids.length / 2)], p = t.pos[i], B = t.bin[i]; const r = 1 / Math.max(1e-6, Math.abs(t.kLat[i])); return v3(p.x + B.x * r, 0, p.z + B.z * r); };
  const C1 = arcCentre('harbor'), C2 = arcCentre('domes'), CM = C1.clone().add(C2).scale(0.5);
  const ringDist = (x, z) => { const ax = C2.x - C1.x, az = C2.z - C1.z, L2 = ax * ax + az * az, u = clamp(((x - C1.x) * ax + (z - C1.z) * az) / L2, 0, 1); return Math.hypot(x - C1.x - ax * u, z - C1.z - az * u); }; // distance from the citadel's spine
  W.C1 = C1; W.C2 = C2; W.CM = CM; W.ringDist = ringDist;

  // ---------------------------------------------------------------- the sea floor
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (const p of t.pos) { mnx = Math.min(mnx, p.x); mxx = Math.max(mxx, p.x); mnz = Math.min(mnz, p.z); mxz = Math.max(mxz, p.z); }
  // the natural floor: the city's basin, level where the city stands, ridges and outcrops beyond, the basin's rim far out
  function natural(x, z) {
    const rd = ringDist(x, z), base = SEA.FLOOR + 3 * fbm2(x / 300, z / 300, 3, 3) - 1.5;
    const out = smooth(1250, 2400, rd), rim = smooth(2100, 3600, rd);
    let y = base + out * (28 * fbm2(x / 700, z / 700, 4, 3) + 22 * Math.pow(ridged2(x / 520, z / 520, 5, 3), 2)) + rim * (180 + 160 * fbm2(x / 1400, z / 1400, 6, 3));
    const rock = clamp(out * 0.6 + smooth(0.55, 0.8, ridged2(x / 240, z / 240, 7, 2)) * 0.5 * out, 0, 1);
    return [y, rock];
  }
  // near the course: the floor under the abyssal tube and round the shafts is natural rock and sand; under the city it is
  // the city's paving (laid by atlantiscity.js on terraces); nowhere does it rise into the corridor (held below its floor)
  const paved = (x, z) => { const rd = ringDist(x, z); return smooth(1180, 1080, rd) * smooth(380, 470, rd); }; // the districts' ring (the citadel inside paves its own)
  W.paved = paved;
  const GS = SEA.GS, G0x = mnx - 1400, G0z = mnz - 1400, GX = Math.ceil((mxx - mnx + 2800) / GS), GZ = Math.ceil((mxz - mnz + 2800) / GS);
  const H = new Float32Array((GX + 1) * (GZ + 1)), RK = new Float32Array(H.length), PV = new Float32Array(H.length);
  for (let b = 0; b <= GZ; b++) for (let a = 0; a <= GX; a++) { const x = G0x + a * GS, z = G0z + b * GS, [y, rk] = natural(x, z), k = b * (GX + 1) + a, pv = paved(x, z); H[k] = y * (1 - pv) + (SEA.FLOOR - 0.6) * pv; RK[k] = rk * (1 - pv); PV[k] = pv; }
  // hold every vertex below the corridor's floor (minus 1 m) wherever a triangle through it could reach into the corridor
  { const RHO = GS * 1.5, rc = Math.ceil(RHO / GS);
    for (let i = 0; i < N; i++) { const p = t.pos[i], B = t.bin[i], Nn = t.nrm[i], w = t.w[i], h = t.h[i], bl = Math.hypot(B.x, B.z) || 1;
      if (Math.abs(Nn.y) < 0.5) continue; // the shafts: their walls stand round them (the floor lies far below)
      for (let l = -w - 4; l <= w + 4.01; l += 4) { const x = p.x + B.x / bl * l, z = p.z + B.z / bl * l, f = p.y + B.y * l - Nn.y * h - 1, a0 = Math.round((x - G0x) / GS), b0 = Math.round((z - G0z) / GS);
        for (let a = a0 - rc; a <= a0 + rc; a++) for (let c = b0 - rc; c <= b0 + rc; c++) { if (a < 0 || c < 0 || a > GX || c > GZ) continue; const k = c * (GX + 1) + a; if (H[k] > f) H[k] = f; } } } }
  W.gridH = (x, z) => { const fa = (x - G0x) / GS, fb = (z - G0z) / GS, a = clamp(Math.floor(fa), 0, GX - 1), b = clamp(Math.floor(fb), 0, GZ - 1), u = clamp(fa - a, 0, 1), v = clamp(fb - b, 0, 1), k = b * (GX + 1) + a;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + GX + 1] * (1 - u) + H[k + GX + 2] * u) * v; };
  W.natural = (x, z) => natural(x, z)[0];
  const SANDC = [0.78, 0.74, 0.62], CH = 32;
  for (let cb = 0; cb < GZ; cb += CH) for (let ca = 0; ca < GX; ca += CH) {
    const na = Math.min(CH, GX - ca), nb = Math.min(CH, GZ - cb), pos = [], nor = [], col = [], mat = [], idx = [];
    let cx = 0, cy = 0, cz = 0;
    for (let b = 0; b <= nb; b++) for (let a = 0; a <= na; a++) { const A = ca + a, Bb = cb + b, k = Bb * (GX + 1) + A, x = G0x + A * GS, z = G0z + Bb * GS, y = H[k];
      const hx = H[Bb * (GX + 1) + Math.min(GX, A + 1)] - H[Bb * (GX + 1) + Math.max(0, A - 1)], hz = H[Math.min(GZ, Bb + 1) * (GX + 1) + A] - H[Math.max(0, Bb - 1) * (GX + 1) + A], nl = Math.hypot(hx, 2 * GS, hz);
      const tn = 0.9 + 0.2 * fbm2(x / 160, z / 160, 21, 2), weed = smooth(0.5, 0.75, fbm2(x / 260, z / 260, 23, 2)) * (1 - PV[k]) * (1 - RK[k]);
      pos.push(x, y, z); nor.push(-hx / nl, 2 * GS / nl, -hz / nl); col.push(SANDC[0] * tn, SANDC[1] * tn, SANDC[2] * tn, RK[k]); mat.push(0, 0.4 + 0.4 * RK[k], weed, PV[k]); cx += x; cy += y; cz += z; }
    for (let b = 0; b < nb; b++) for (let a = 0; a < na; a++) { const i0 = b * (na + 1) + a; idx.push(i0, i0 + na + 1, i0 + 1, i0 + 1, i0 + na + 1, i0 + na + 2); }
    const nv = (na + 1) * (nb + 1); cx /= nv; cy /= nv; cz /= nv; let r = 0; for (let k = 0; k < nv; k++) r = Math.max(r, Math.hypot(pos[3 * k] - cx, pos[3 * k + 1] - cy, pos[3 * k + 2] - cz));
    items.push({ mesh: gfx.mesh({ pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), mat: new Float32Array(mat), idx: new Uint32Array(idx) }), prog: 'c24floor', visible: true, cast: true, bs: { x: cx, y: cy, z: cz, r }, maxDist: 1100, uniforms: U, tag: 'floor' });
  }

  // ---------------------------------------------------------------- the sky, the sea's surface, the open water
  const SUN = v3(-0.36, 0.82, 0.44).normalize();
  const CU = { uCloud: [2600, 0.00022, 0.36, 0.22], uWind: [0.0012, 0.0005, 0], uFlash: [0, 0, 0, 2500], uCloudLo: [0.72, 0.76, 0.82], uCloudHi: [1.3, 1.28, 1.25], uGlow: [0.06, 0.05, 0.04], uCloud2: [1400, 0.0005, 0.18, 0.3], uWind2: [0.0024, 0.001, 0], uScud: [0.7, 0.72, 0.76] };
  const skyIt = { mesh: gfx.mesh(domeGeo(64, 18).build()), prog: 'v9cloud', pos: new Vec3(), quat: new Quat(), scale: 26000, uniforms: CU, blend: 'normal', layer: -1, visible: true, tag: 'sky' }; items.push(skyIt);
  // the surface: rings round the camera, fine near it; holes where the stations' shaft heads stand in it (atlantisworks.js gives W.holes)
  const sea = (() => { const pos = [], idx = [], rings = [], seg = 160; let r = 0, dr = 3; rings.push(0);
    while (r < 9000) { r += dr; dr *= 1.07; rings.push(r); }
    pos.push(0, 0, 0); for (let j = 1; j < rings.length; j++) for (let k = 0; k < seg; k++) { const a = k / seg * Math.PI * 2; pos.push(Math.cos(a) * rings[j], 0, Math.sin(a) * rings[j]); }
    for (let k = 0; k < seg; k++) idx.push(0, 1 + (k + 1) % seg, 1 + k);
    for (let j = 1; j < rings.length - 1; j++) { const a0 = 1 + (j - 1) * seg, b0 = 1 + j * seg; for (let k = 0; k < seg; k++) { const k1 = (k + 1) % seg; idx.push(a0 + k, a0 + k1, b0 + k1, a0 + k, b0 + k1, b0 + k); } }
    const n = pos.length / 3, nor = new Float32Array(n * 3), col = new Float32Array(n * 4); for (let k = 0; k < n; k++) nor[k * 3 + 1] = 1;
    return gfx.mesh({ pos: new Float32Array(pos), nor, col, idx: new Uint32Array(idx) }); })();
  const seaIt = { mesh: sea, prog: 'c24sea', pos: new Vec3(), quat: new Quat(), scale: 1, uniforms: U, visible: true, tag: 'sea' }; items.push(seaIt);
  const deepIt = { mesh: gfx.mesh(new Geo().sphere(1, 40, 20, [1, 1, 1, 0]).build()), prog: 'c24deep', pos: new Vec3(), quat: new Quat(), scale: 20000, uniforms: U, blend: 'normal', layer: -2, visible: false, tag: 'water' }; items.push(deepIt);

  // the two lightings
  const AIR = { sunDir: SUN, sunCol: [3.1, 2.95, 2.7], fogCol: [0.6, 0.72, 0.86], fog: 0.00011, fogH: [0, 700], sky: 'atmo', zen: [0.07, 0.2, 0.52], hor: [0.62, 0.74, 0.88],
    dirt: 0.25, streak: 0.25, flare: 0.85, envInt: 0.9, expo: 0.82, shafts: 0.3, reverb: 'open', nebA: [0.3, 0.3, 0.4], nebB: [0.4, 0.4, 0.5], nebC: [0.7, 0.7, 0.8], base: [0.02, 0.03, 0.05], neb: 0, seed: 24.1, sat: 1.1, lift: [0.004, 0.005, 0.006], gain: [1, 1, 1.02] };
  const WATER = { sunDir: SUN, sunCol: [0.85, 1.5, 1.7], fogCol: [0.02, 0.11, 0.15], fog: 0.0028, fogH: [0, 0], sky: 'atmo', zen: [0.16, 0.55, 0.62], hor: [0.02, 0.12, 0.17],
    dirt: 0.15, streak: 0.12, flare: 0, envInt: 0.85, expo: 0.95, shafts: 0, reverb: 'tunnel', nebA: [0.1, 0.2, 0.3], nebB: [0.1, 0.2, 0.3], nebC: [0.2, 0.4, 0.5], base: [0.004, 0.02, 0.03], neb: 0, seed: 24.2, sat: 1.12, lift: [0.002, 0.01, 0.014], gain: [0.92, 1.02, 1.06] };
  const air = { ...AIR, sunCol: AIR.sunCol.slice(), fogCol: AIR.fogCol.slice() }, water = { ...WATER, sunCol: WATER.sunCol.slice(), fogCol: WATER.fogCol.slice() };
  if (gfx.buildEnv) gfx.buildEnv(water); // the sea's environment light (the air's is built by the game, as every course's)
  let env = air;
  W.sun = SUN;

  // ---------------------------------------------------------------- the city, the works, the life
  const city = buildAtlantisCity(gfx, t, W, items);
  const works = buildAtlantisWorks(gfx, t, W, items);
  const life = buildAtlantisLife(gfx, t, W, items);
  if (W.holes) { U.uHoleA = W.holes[0] || U.uHoleA; U.uHoleB = W.holes[1] || U.uHoleB; } // where the shaft heads stand in the sea, no sea

  // ---------------------------------------------------------------- the course kit
  const hex = hexField(gfx, t, () => true, [0.4, 0.85, 1]);
  const gt = gates(gfx, t), pk = pickups(gfx, t), rg = routeGuides(gfx, t, { colL: [0.3, 0.9, 1], colR: [1, 0.75, 0.35], corners: () => [0, 1, 2, 3], open: i => !DRY.has(tagOf[i]) });
  items.push(...hex.items, ...gt.items, ...pk.items, ...rg.items);

  // ---------------------------------------------------------------- the course's parts, named on the first lap
  const notes = [['start', 'Poseidon Station'], ['shaft', 'The Descent'], ['tube', 'The Abyssal Tube'], ['lock', 'Pressure Lock Alpha'], ['gate', 'Atlantis'], ['harbor', 'The Harbour Ring'], ['agora', 'The Agora'],
    ['domes', 'The Garden Domes'], ['old', 'Old Atlantis'], ['lock2', 'Pressure Lock Omega'], ['spiral', 'The Glass Spiral'], ['lift', 'The Lift'], ['home', 'Home Straight']].map(([tag, text]) => ({ i: at(tag)[0], text }));
  let lastTi = -1; const notice = me => { if (!me || me.wrecked || me.lap > 1) return null; const ti = me.ti, prev = lastTi; lastTi = ti; if (prev < 0 || ti === prev) return null;
    for (const n of notes) if (n.i > prev && n.i <= ti && ti - prev < 40) return { text: n.text, style: '', dur: 1.8 }; return null; };

  // ---------------------------------------------------------------- the medium the camera is in
  const lockIds = { lock: at('lock'), lock2: at('lock2') };
  const wetAt = (i, x, y) => { const tag = tagOf[i]; if (WET.has(tag)) return 1; if (tag === 'lock') return smooth(0.45, 0.55, (i - lockIds.lock[0]) / lockIds.lock.length); if (tag === 'lock2') return smooth(0.55, 0.45, (i - lockIds.lock2[0]) / lockIds.lock2.length);
    if (DRY.has(tag)) return Math.abs(x) > t.w[i] + 12 || Math.abs(y) > t.h[i] + 12 ? 1 : 0; return 1; }; // beside a tube (out in the water) is wet
  W.wetAt = wetAt;
  const fr = new Frustum(), sfx = [], loc = {}; let lastI = 0, wet = 0, under = 0;
  // drawing distances follow the preset (the water's fog hides what lies beyond them); on Low the kelp and the fish are left out
  const ranged = items.filter(it => it.maxDist); for (const it of ranged) it.baseMax = it.maxDist; const kelp = items.filter(it => it.tag === 'kelp');
  const course = { items, notice, W, sfx, get env() { return env; },
    cull(cam) { fr.set(cam, gfx); const lb = gfx.lodBias || 1, k = clamp(1.25 / lb, 0.72, 1.1); W.low = lb > 1.5; for (const it of ranged) it.maxDist = it.baseMax * k; for (const it of kelp) it.visible = !W.low; },
    hexState: me => { hex.state.ship.copy(me ? me.ship.pos : v3(0, 0, 0)); return hex.state; }, hexHit: (p, time) => hex.hit(p, time),
    update(dt, time, race, fx, cam) {
      gt.update(race, time); pk.update(dt, time, fx); rg.update(fx, cam, race, time);
      if (cam) {
        t.locate(cam.pos, lastI, loc, 40); if (Math.abs(loc.along) > t.D * 2 || cam.pos.dist(t.pos[loc.i]) > Math.hypot(t.w[loc.i], t.h[loc.i]) + 40) t.locate(cam.pos, lastI, loc, Math.ceil(N / 2)); lastI = loc.i; // a jump of the camera: search the whole course
        const below = cam.pos.y < SEA.Y - 0.6 ? 1 : 0, wt = below ? wetAt(loc.i, loc.x, loc.y) : 0;
        wet += (wt - wet) * Math.min(1, dt * 3); under = below;
        env = below ? water : air;
        seaIt.pos.set(cam.pos.x, SEA.Y, cam.pos.z); skyIt.visible = !below; deepIt.visible = !!below; deepIt.pos.copy(cam.pos); skyIt.pos.set(cam.pos.x, 0, cam.pos.z);
        U.uSea[3] = below;
        if (below) { // the water's colour and the light at the camera's depth; thick fog in the open sea, thin in the dry tubes
          const d = SEA.Y - cam.pos.y, k = smooth(0, 520, d), ab = [Math.exp(-0.0034 * d), Math.exp(-0.00145 * d), Math.exp(-0.00098 * d)];
          water.fogCol = mix([0.05, 0.27, 0.32], [0.008, 0.045, 0.07], k); water.sunCol = WATER.sunCol.map((c, j) => c * (0.25 + 0.75 * ab[j]) * 1.0);
          water.fog = 0.0011 + wet * 0.0019; water.envInt = WATER.envInt * (0.55 + 0.45 * (1 - k)); water.expo = WATER.expo + k * 0.25; }
      }
      city.update && city.update(dt, time, fx, cam, race, sfx, under, wet);
      works.update && works.update(dt, time, fx, cam, race, sfx, under, wet);
      life.update && life.update(dt, time, fx, cam, race, sfx, under, wet);
    } };
  return course;
}
