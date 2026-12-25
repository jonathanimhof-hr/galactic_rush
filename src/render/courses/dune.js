// GALACTIC RUSH V23 — Dune Expanse, the desert planet (src/sim/tracks-v23.js). Sandport on the open sand; the great
// dunes (transverse ridges with gentle windward slopes and steep slip faces, ripples across the wind); the sandstone massif
// with the slot canyon and the temple carved into it (V25: duneslot.js); the sandstorm, a towering wall of dust seen from
// far off that thickens the air to a brown dusk inside it; the long flat pan where the sandworm breaks through the course
// (dunebattle.js); mesas and buttes on the horizon; two suns.
// The corridor's floor is the sand along the dunes: the ground is laid on it there (no invisible floor under a jump:
// src/sim/sky.js makes the crests real jumps), and it is solid: a ship skimming it throws up sand. Every vertex of the ground
// near the course is held at or below the corridor's floor wherever a triangle through it could reach into the corridor,
// so no ground enters the corridor. V25: nor does the land far out, which V23 laid under the near ground everywhere, sunk
// only 10 m, so that over the dunes and at the canyon it stood up through the corridor: it now ends where the near ground
// begins. Every solid thing inside the corridor is drawn exactly where it collides (tests/v25-dune-audit.mjs, which also
// checks the land far out).
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo } from '../geo.js';
import { hexField, gates, pickups, routeGuides, v3 } from './common.js';
import { Frustum } from '../lod.js';
import { ensurePrograms, Clearance, domeGeo, fbm2, ridged2 } from './v9kit.js';
import { ensureV10Programs } from './v10kit.js';
import { ensureEdenPrograms } from './edenkit.js';
import { ensureSkyPrograms } from './skykit.js';
import { ensureFrontPrograms } from './frontkit.js';
import { buildDuneRuins } from './duneruins.js';
import { buildDuneWorm } from './dunebattle.js';
import { buildDuneSlot } from './duneslot.js';
import { ensureDunePrograms, TEMPLE } from './dunekit.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const SAND = ['start', 'dunes', 'jump1', 'jump2', 'jump3', 'storm', 'worm', 'home'], CANYON = ['wash', 'slot', 'pouroff', 'plaza', 'portal', 'hall', 'apse', 'sanctum', 'passage', 'gorge'];
export const DUNE = Object.freeze({ GAP: 9, PLATEAU: 46, RISE: 40, GS: 12 }); // the ground lowered GAP + 18 m beyond the canyon's sides; the plateau's top at its rim, and how much higher the massif rises round the temple; the ground's grid

export function buildDune(gfx, t) {
  ensurePrograms(gfx); ensureV10Programs(gfx); ensureEdenPrograms(gfx); ensureSkyPrograms(gfx); ensureFrontPrograms(gfx); ensureDunePrograms(gfx);
  const rng = makeRng(t.def.seed * 41 + 7), R = () => rng(), items = [], N = t.N, clear = new Clearance(t);
  const okS = (p, r, m = 4) => clear.sphere(p, r, m);
  const tagOf = new Array(N); for (const [tag, ids] of t.tags) for (const i of ids) tagOf[i] = tag;
  const at = tag => t.tags.get(tag) || [];
  const isSand = i => SAND.includes(tagOf[i]), isCanyon = i => CANYON.includes(tagOf[i]) || tagOf[i] === 'rim';
  const W = { t, okS, R, rng, at, tagOf, clear };

  // ---------------------------------------------------------------- the course's samples in a grid (for the ground)
  const SC = 60, sgrid = new Map(), gk = (a, b) => (a + 4096) * 8192 + b + 4096, PX = new Float64Array(N), PZ = new Float64Array(N);
  for (let i = 0; i < N; i++) { const p = t.pos[i], k = gk(Math.floor(p.x / SC), Math.floor(p.z / SC)); PX[i] = p.x; PZ[i] = p.z; let a = sgrid.get(k); if (!a) sgrid.set(k, a = []); a.push(i); }
  const near = (x, z, reach = 140, pick = null) => { let best = null, bd = reach * reach; const r = Math.ceil(reach / SC), cx = Math.floor(x / SC), cz = Math.floor(z / SC);
    for (let a = cx - r; a <= cx + r; a++) for (let b = cz - r; b <= cz + r; b++) { const s = sgrid.get(gk(a, b)); if (!s) continue;
      for (let n = 0; n < s.length; n++) { const i = s[n]; if (pick && !pick(i)) continue; const dx = PX[i] - x, dy = PZ[i] - z, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } } }
    if (best === null) return null; const p = t.pos[best], B = t.bin[best], bl = Math.hypot(B.x, B.z) || 1, Tn = t.tan[best], tl = Math.hypot(Tn.x, Tn.z) || 1;
    return { i: best, lat: ((x - p.x) * B.x + (z - p.z) * B.z) / bl, along: ((x - p.x) * Tn.x + (z - p.z) * Tn.z) / tl, d: Math.sqrt(bd) }; };
  const floorAt = (i, lat) => { const p = t.pos[i], B = t.bin[i], Nn = t.nrm[i], l = clamp(lat, -t.w[i], t.w[i]); return p.y + B.y * l - Nn.y * t.h[i]; };
  W.near = near; W.floorAt = floorAt;

  // ---------------------------------------------------------------- the landscape
  // the plateau round the canyon: its spine the canyon's samples, its edge an irregular cliff 230-300 m out
  const spine = [...at('wash'), ...at('slot'), ...at('pouroff'), ...at('plaza'), ...TEMPLE.flatMap(at)].sort((a, b) => a - b), spineSet = new Set(spine), spineRank = new Map(spine.map((i, k) => [i, k / spine.length]));
  const RG = 160, rgrid = new Map(); for (const i of spine) { const k = gk(Math.floor(PX[i] / RG), Math.floor(PZ[i] / RG)); let a = rgrid.get(k); if (!a) rgrid.set(k, a = []); a.push(i); }
  let spineNear = -1; // the spine's sample nearest to the last point asked
  const spineDist = (x, z) => { let bd = 1e18; spineNear = -1; const cx = Math.floor(x / RG), cz = Math.floor(z / RG); for (let a = cx - 3; a <= cx + 3; a++) for (let b = cz - 3; b <= cz + 3; b++) { const l = rgrid.get(gk(a, b)); if (!l) continue; for (const i of l) { const d = (PX[i] - x) ** 2 + (PZ[i] - z) ** 2; if (d < bd) { bd = d; spineNear = i; } } } return Math.sqrt(bd); };
  // the worm's pan: flat sand round the worm's sites
  const wormSites = ((t.front && t.front.worms) || []).map(o => ({ i: o.i, p: t.pos[o.i], X: o.X }));
  // the dunes: transverse ridges across the wind (gentle windward slopes, slip faces to leeward), their crests wandering
  const WIND = v3(0.8, 0, -0.6).normalize(), CROSS = v3(-WIND.z, 0, WIND.x);
  const dunesAt = (x, z) => { const u = x * WIND.x + z * WIND.z, c = x * CROSS.x + z * CROSS.z, warp = 170 * fbm2(c / 520, u / 800, 3, 3) + 60 * Math.sin(c / 190 + 3 * fbm2(x / 600, z / 600, 5, 2)) + 40 * fbm2(x / 240, z / 240, 4, 2); // crests curving into horns
    const lam = 260 + 60 * fbm2(c / 1500, 0, 6, 2), f = ((u + warp) / lam) % 1, ph = f < 0 ? f + 1 : f, crest = 0.78;
    const prof = ph < crest ? Math.pow(ph / crest, 1.25) : Math.pow((1 - ph) / (1 - crest), 1.6); // windward rise, then the slip face
    const amp = 16 + 22 * fbm2(x / 900, z / 900, 7, 3), small = 4 * Math.sin((u * 1.9 + warp * 0.7) / 70) * fbm2(x / 200, z / 200, 8, 2);
    const star = 14 * Math.pow(ridged2(x / 620, z / 620, 10, 3), 2.2); // here and there a star dune rising over the ridges
    return 6 + amp * prof + small + star + 6 * fbm2(x / 1800, z / 1800, 9, 2); };
  // the natural ground: [height, rock bias, hardpan, scrub]
  function natural(x, z) {
    let y = dunesAt(x, z), rock = 0, hard = 0, scrub = smooth(0.62, 0.8, fbm2(x / 400, z / 400, 12, 2)) * 0.4;
    const sd = spineDist(x, z), edge = 230 + 70 * fbm2(x / 260, z / 260, 13, 3);
    if (sd < edge + 80) { const f = spineNear >= 0 ? spineRank.get(spineNear) : 0, rise = DUNE.RISE * smooth(0.1, 0.5, f) * (0.85 + 0.3 * fbm2(x / 300, z / 300, 17, 2)); // V25: the massif rises toward the temple, so the slot is cut ever deeper
      const top = DUNE.PLATEAU + rise + 5 * fbm2(x / 180, z / 180, 14, 3) - 3 + 8 * ridged2(x / 500, z / 500, 15, 2), k = smooth(edge + 70, edge, sd);
      const yy = top * k + y * (1 - k) - 22 * smooth(edge + 20, edge + 70, sd) * k; if (yy > y) { y = yy; rock = Math.max(rock, smooth(0.15, 0.9, k) * 0.55 + smooth(edge - 10, edge + 40, sd) * 0.5); } }
    hard = smooth(0.55, 0.75, fbm2(x / 300, z / 300, 16, 2)) * (1 - rock) * 0.6;
    return [y, rock, hard, scrub];
  }
  // the ground near the course: the sand laid on the corridor's floor along the dunes (and blended out over 110 m), the
  // canyon's floor between its walls, flat pans at the start and round the worm's sites
  function ground(x, z) {
    let [y, rock, hard, scrub] = natural(x, z);
    const n = near(x, z, 260);
    if (n && Math.abs(n.along) < 30) { const i = n.i, ax = Math.abs(n.lat), w = t.w[i], fl = floorAt(i, n.lat) - 0.6, edge = Math.max(0, ax - w);
      if (isSand(i)) { const k = smooth(55, 6, edge); y = fl + (y - fl) * (1 - k); rock *= 1 - k; hard = Math.max(hard * (1 - k), tagOf[i] === 'start' || tagOf[i] === 'home' ? k * 0.6 : 0); }
      else if (isCanyon(i) && ax < w + DUNE.GAP + 18) { y = Math.min(y, fl); rock = 0.15; hard = 0.5; } // the canyon's floor reaches behind its walls (and the alcove)
      if (tagOf[i] === 'start' && ax < 150) { y = fl + Math.max(0, ax - 110) * 0.2; hard = 0.9; } }
    for (const s of wormSites) { const dx = x - s.p.x, dz = z - s.p.z, d = Math.hypot(dx, dz); if (d < s.X + 120) { const k = smooth(s.X + 120, s.X + 30, d), fl = floorAt(s.i, 0) - 0.6; y = y + (fl - y) * k; rock *= 1 - k; hard = Math.max(hard, k * 0.35); } }
    return [y, rock, hard, scrub];
  }

  // ---------------------------------------------------------------- the ground near the course, in chunks
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (const p of t.pos) { mnx = Math.min(mnx, p.x); mxx = Math.max(mxx, p.x); mnz = Math.min(mnz, p.z); mxz = Math.max(mxz, p.z); }
  const GS = DUNE.GS, G0x = mnx - 900, G0z = mnz - 900, GX = Math.ceil((mxx - mnx + 1800) / GS), GZ = Math.ceil((mxz - mnz + 1800) / GS);
  W.nearBox = [G0x, G0z, G0x + GX * GS, G0z + GZ * GS];
  const H = new Float32Array((GX + 1) * (GZ + 1)), M4 = new Float32Array(H.length * 3);
  for (let b = 0; b <= GZ; b++) for (let a = 0; a <= GX; a++) { const [y, rk, hd, sc] = ground(G0x + a * GS, G0z + b * GS), k = b * (GX + 1) + a; H[k] = y; M4[k * 3] = rk; M4[k * 3 + 1] = hd; M4[k * 3 + 2] = sc; }
  // hold every vertex at or below the corridor's floor wherever a triangle through it could reach a point of the corridor:
  // each point of the corridor's floor lowers the vertices within one and a half cells of it
  { const RHO = GS * 1.5, rc = Math.ceil(RHO / GS);
    for (let i = 0; i < N; i++) { const p = t.pos[i], B = t.bin[i], w = t.w[i], bl = Math.hypot(B.x, B.z) || 1;
      for (let l = -w; l <= w + 0.01; l += 3) { const x = p.x + B.x / bl * l, z = p.z + B.z / bl * l, f = floorAt(i, l) - 0.4, a0 = Math.round((x - G0x) / GS), b0 = Math.round((z - G0z) / GS);
        for (let a = a0 - rc; a <= a0 + rc; a++) for (let b = b0 - rc; b <= b0 + rc; b++) { if (a < 0 || b < 0 || a > GX || b > GZ) continue; const vx = G0x + a * GS, vz = G0z + b * GS; if ((vx - x) ** 2 + (vz - z) ** 2 > RHO * RHO) continue;
          const k = b * (GX + 1) + a; if (H[k] > f) H[k] = f; } } } }
  W.gridH = (x, z) => { const fa = (x - G0x) / GS, fb = (z - G0z) / GS, a = clamp(Math.floor(fa), 0, GX - 1), b = clamp(Math.floor(fb), 0, GZ - 1), u = clamp(fa - a, 0, 1), v = clamp(fb - b, 0, 1), k = b * (GX + 1) + a;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + GX + 1] * (1 - u) + H[k + GX + 2] * u) * v; };
  W.natural = (x, z) => natural(x, z)[0];
  const SANDC = [1.2, 1.78, 2.05]; // the sand's tint for the desert shader (its base is a red sand): golden ochre
  const CH = 32;
  for (let cb = 0; cb < GZ; cb += CH) for (let ca = 0; ca < GX; ca += CH) {
    const na = Math.min(CH, GX - ca), nb = Math.min(CH, GZ - cb), pos = [], nor = [], col = [], mat = [], idx = [];
    let cx = 0, cy = 0, cz = 0;
    for (let b = 0; b <= nb; b++) for (let a = 0; a <= na; a++) { const A = ca + a, Bb = cb + b, k = Bb * (GX + 1) + A, x = G0x + A * GS, z = G0z + Bb * GS, y = H[k];
      const hx = H[Bb * (GX + 1) + Math.min(GX, A + 1)] - H[Bb * (GX + 1) + Math.max(0, A - 1)], hz = H[Math.min(GZ, Bb + 1) * (GX + 1) + A] - H[Math.max(0, Bb - 1) * (GX + 1) + A], nl = Math.hypot(hx, 2 * GS, hz);
      const tn = 0.92 + 0.16 * fbm2(x / 140, z / 140, 21, 2);
      pos.push(x, y, z); nor.push(-hx / nl, 2 * GS / nl, -hz / nl); col.push(SANDC[0] * tn, SANDC[1] * tn, SANDC[2] * tn, 1); mat.push(M4[k * 3], 1 - M4[k * 3] * 0.8, M4[k * 3 + 1], M4[k * 3 + 2]); cx += x; cy += y; cz += z; }
    for (let b = 0; b < nb; b++) for (let a = 0; a < na; a++) { const i0 = b * (na + 1) + a; idx.push(i0, i0 + na + 1, i0 + 1, i0 + 1, i0 + na + 1, i0 + na + 2); }
    const nv = (na + 1) * (nb + 1); cx /= nv; cy /= nv; cz /= nv; let r = 0; for (let k = 0; k < nv; k++) r = Math.max(r, Math.hypot(pos[3 * k] - cx, pos[3 * k + 1] - cy, pos[3 * k + 2] - cz));
    items.push({ mesh: gfx.mesh({ pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), mat: new Float32Array(mat), idx: new Uint32Array(idx) }), prog: 'c18sand', visible: true, cast: true, bs: { x: cx, y: cy, z: cz, r }, tag: 'land' });
  }
  // the land out to the horizon: a coarse grid of dunes, sunk under the near ground where they overlap; mesas and buttes
  { const FS = 160, FN = 120, F0x = (mnx + mxx) / 2 - FS * FN / 2, F0z = (mnz + mxz) / 2 - FS * FN / 2, pos = [], nor = [], col = [], mat = [], idx = [], hf = [];
    const [bx0, bz0, bx1, bz1] = W.nearBox, mesas = [];
    for (let k = 0; k < 26; k++) { const a = R() * 6.283, d = 5200 + R() * 4000; mesas.push({ x: (mnx + mxx) / 2 + Math.cos(a) * d, z: (mnz + mxz) / 2 + Math.sin(a) * d, r: 300 + R() * 700, h: 160 + R() * 360 }); }
    for (let b = 0; b <= FN; b++) for (let a = 0; a <= FN; a++) { const x = F0x + a * FS, z = F0z + b * FS, inside = x > bx0 + 40 && x < bx1 - 40 && z > bz0 + 40 && z < bz1 - 40;
      let [y0, rk] = natural(x, z); for (const m of mesas) { const d = Math.hypot(x - m.x, z - m.z) / m.r; if (d < 1.3) { y0 = Math.max(y0, m.h * smooth(1.3, 0.95, d)); rk = Math.max(rk, smooth(1.3, 1, d)); } }
      const y = inside ? y0 - 10 : y0, tn = 0.92 + 0.16 * fbm2(x / 400, z / 400, 22, 2);
      hf.push(y); pos.push(x, y, z); col.push(SANDC[0] * tn, SANDC[1] * tn, SANDC[2] * tn, 1); mat.push(rk, 1 - rk, 0.2, 0.1); }
    for (let b = 0; b <= FN; b++) for (let a = 0; a <= FN; a++) { const hx = hf[b * (FN + 1) + Math.min(FN, a + 1)] - hf[b * (FN + 1) + Math.max(0, a - 1)], hz = hf[Math.min(FN, b + 1) * (FN + 1) + a] - hf[Math.max(0, b - 1) * (FN + 1) + a], nl = Math.hypot(hx, 2 * FS, hz); nor.push(-hx / nl, 2 * FS / nl, -hz / nl); }
    // V25: a cell of the far land is left out where the near ground covers it whole (V23 kept it there, sunk only 10 m: over
    // the dunes and at the canyon it stood up through the corridor)
    const inBox = (x, z) => x > bx0 + 1 && x < bx1 - 1 && z > bz0 + 1 && z < bz1 - 1;
    for (let b = 0; b < FN; b++) for (let a = 0; a < FN; a++) { const x0 = F0x + a * FS, z0 = F0z + b * FS; if (inBox(x0, z0) && inBox(x0 + FS, z0) && inBox(x0, z0 + FS) && inBox(x0 + FS, z0 + FS)) continue;
      const i0 = b * (FN + 1) + a; idx.push(i0, i0 + FN + 1, i0 + 1, i0 + 1, i0 + FN + 1, i0 + FN + 2); }
    items.push({ mesh: gfx.mesh({ pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), mat: new Float32Array(mat), idx: new Uint32Array(idx) }), prog: 'c18sand', visible: true, tag: 'far land' }); }

  // ---------------------------------------------------------------- the sky: two suns, high thin cloud, dust in the air
  const SUN = v3(-0.62, 0.6, 0.52).normalize(), SUN2 = v3(-0.35, 0.22, 0.91).normalize(); // from the dunes' windward side, so their slip faces lie in shade (V25: higher, 37 degrees, so that it reaches down into the slot here and there)
  const U = { uCloud: [5200, 0.00018, 0.28, 0.18], uWind: [0.0016, 0.0006, 0], uFlash: [0, 0, 0, 2500], uCloudLo: [0.7, 0.56, 0.42], uCloudHi: [1.25, 1.05, 0.82], uGlow: [0.3, 0.18, 0.08], uCloud2: [2600, 0.0004, 0.2, 0.25], uWind2: [0.003, 0.0014, 0], uScud: [0.6, 0.5, 0.4] };
  const domeIt = { mesh: gfx.mesh(domeGeo(64, 18).build()), prog: 'v9cloud', pos: new Vec3(), quat: new Quat(), scale: 26000, uniforms: U, blend: 'normal', layer: -1, visible: true, tag: 'sky' }; items.push(domeIt);
  const ENV0 = { sunCol: [2.9, 2.35, 1.75], fogCol: [0.62, 0.52, 0.42], fog: 0.00007, envInt: 0.78, expo: 0.8, shafts: 0.45 };
  const env = { sunDir: SUN, sunCol: ENV0.sunCol.slice(), fogCol: ENV0.fogCol.slice(), fog: ENV0.fog, fogH: [0, 900], sky: 'atmo', zen: [0.07, 0.15, 0.34], hor: [0.74, 0.62, 0.5],
    dirt: 0.35, streak: 0.3, flare: 0.8, envInt: ENV0.envInt, expo: ENV0.expo, shafts: ENV0.shafts, reverb: 'open', nebA: [0.3, 0.2, 0.15], nebB: [0.4, 0.3, 0.2], nebC: [0.9, 0.7, 0.5], base: [0.03, 0.02, 0.02], neb: 0, seed: 23.1, sat: 1.16, lift: [0.006, 0.004, 0.003], gain: [1.06, 0.98, 0.88] };
  W.env = env; W.sun = SUN;

  // ---------------------------------------------------------------- the sandstorm: how deep in it a point of the course is (0..1), its wall of dust
  const st = t.def.storm, stIds = at(st.tag), s0 = stIds[0] * t.D, s1 = stIds[stIds.length - 1] * t.D;
  const stormAt = s => { const a = smooth(s0 - 60, s0 + st.ramp, s), b = smooth(s1 + 40, s1 - st.ramp, s); return Math.min(a, b); };
  W.stormAt = stormAt;
  const dust = []; { const crng = makeRng(t.def.seed * 17 + 3);
    for (const i of stIds) { if (i % 3) continue; const k = stormAt(i * t.D); if (k < 0.05) continue;
      for (let j = 0; j < 5; j++) { const side = crng() < 0.5 ? -1 : 1, d = t.w[i] + 30 + crng() * 600, p = t.pointAt(i, side * d, 0); p.y = (W.gridH(p.x, p.z) || 0) + 20 + Math.pow(crng(), 1.5) * 300;
        dust.push({ p, s: 140 + crng() * 220, k, rot: crng() * 6.283, sd: [crng() * 9, crng() * 9, crng()] }); } } }

  // ---------------------------------------------------------------- the ruins, Sandport, the obstacles; the sandworm
  const slot = buildDuneSlot(gfx, t, W, items); // V25: the slot canyon, the temple, the gorge
  const ruins = buildDuneRuins(gfx, t, W, items);
  const worm = buildDuneWorm(gfx, t, W, items);

  // ---------------------------------------------------------------- the course kit
  const hex = hexField(gfx, t, () => true, [0.95, 0.68, 0.35]);
  const gt = gates(gfx, t), pk = pickups(gfx, t), rg = routeGuides(gfx, t, { colL: [1, 0.6, 0.2], colR: [0.35, 0.8, 1], corners: () => [0, 1, 2, 3], open: () => true });
  items.push(...hex.items, ...gt.items, ...pk.items, ...rg.items);

  // ---------------------------------------------------------------- the course's parts, named on the first lap
  const notes = [['start', 'Sandport'], ['dunes', 'The Great Dunes'], ['rim', 'The Plateau'], ['wash', 'Into the Slot'], ['pouroff', 'Dry Falls'], ['plaza', 'The Temple of the First Ones'], ['hall', 'The Great Hall'], ['sanctum', 'The Sanctuary'], ['gorge', 'The Gorge'], ['storm', 'Sandstorm'], ['worm', 'Worm Country'], ['home', 'Home Straight']]
    .map(([tag, text]) => ({ i: at(tag)[0], text }));
  let lastTi = -1; const notice = me => { if (!me || me.wrecked || me.lap > 1) return null; const ti = me.ti, prev = lastTi; lastTi = ti; if (prev < 0 || ti === prev) return null;
    for (const n of notes) if (n.i > prev && n.i <= ti && ti - prev < 40) return { text: n.text, style: '', dur: 1.8 }; return null; };

  const fr = new Frustum(), sfx = [], loc = {}; let lastI = 0, sandT = 0, storm = 0;
  // V25: a ship whose hull skims the sand (along the dunes, on the slot's and the gorge's floor) throws up a spray of it behind
  // and beside it, more the lower and the faster it flies; striking it hard throws up a burst
  const SANDY = new Set([...SAND, 'wash', 'slot', 'pouroff', 'plaza', 'gorge']), sprayT = new Map();
  function sandSpray(dt, race, fx) {
    for (const r of race.racers) { if (r.wrecked || r.ti == null || !SANDY.has(tagOf[r.ti])) continue; const i = r.ti, s = r.ship, rad = s.def.radius || 2.5, h = t.h[i];
      const gap = (r.ly ?? 0) + h - rad; if (gap > 4.5) continue; const sp = s.vel.len(); if (sp < 25) continue;
      const k = (1 - gap / 4.5) * Math.min(1, sp / 140); let acc = (sprayT.get(r.id) || 0) + dt * 60 * k; const n = Math.floor(acc); sprayT.set(r.id, acc - n);
      const Nn = t.nrm[i], fl = s.pos.clone().addScaled(Nn, -(gap + rad)), vx = s.vel.x, vy = s.vel.y, vz = s.vel.z;
      for (let j = 0; j < Math.min(n, 6); j++) { const side = Math.random() < 0.5 ? -1 : 1, B = t.bin[i], q = 0.5 + Math.random();
        fx.spawn(fl.x - vx * 0.03 + B.x * side * q * 2, fl.y + 0.3, fl.z - vz * 0.03 + B.z * side * q * 2, vx * 0.35 + B.x * side * (6 + 10 * Math.random()), 3 + 9 * Math.random() * k, vz * 0.35 + B.z * side * (6 + 10 * Math.random()), 0.9 + 0.7 * Math.random(), 1.2, 4 + 5 * k, 0.86, 0.66, 0.44, 0.45 * k, false, 0.6, 0, 13.5); void vy; }
      if (n && Math.random() < dt * 4 * k) fx.bbHaze.add(fl.x - vx * 0.12, fl.y + 2, fl.z - vz * 0.12, 6 + 8 * k, 0.82, 0.62, 0.42, 0.22 * k, Math.random() * 6, Math.random() * 9, Math.random() * 9, Math.random()); }
  }
  return { items, env, notice, W, sfx,
    cull(cam) { fr.set(cam, gfx); ruins.cull && ruins.cull(fr); slot.cull && slot.cull(fr, cam); },
    hexState: me => { hex.state.ship.copy(me ? me.ship.pos : v3(0, 0, 0)); return hex.state; }, hexHit: (p, time) => hex.hit(p, time),
    update(dt, time, race, fx, cam) {
      gt.update(race, time); pk.update(dt, time, fx); rg.update(fx, cam, race, time);
      ruins.update && ruins.update(dt, time, fx, cam, race); slot.update && slot.update(dt, time, fx, cam, race);
      if (fx && race) sandSpray(dt, race, fx); // V25: the sand is solid: ships skimming it throw it up
      worm.update(dt, time, fx, cam, race, sfx);
      if (cam) { domeIt.pos.set(cam.pos.x, 0, cam.pos.z);
        // the storm: where the camera is along the course (its nearest sample, searched near the last one)
        t.locate(cam.pos, lastI, loc, 40); if (cam.pos.dist(t.pos[loc.i]) > 300) t.locate(cam.pos, lastI, loc, Math.ceil(N / 2)); lastI = loc.i; const target = stormAt(loc.s) * smooth(260, 40, Math.max(Math.abs(loc.x) - t.w[loc.i], 0)); storm += (target - storm) * Math.min(1, dt * 2.5);
        const k = storm; env.fog = ENV0.fog + k * k * 0.0042; env.fogCol = [ENV0.fogCol[0] * (1 - 0.35 * k), ENV0.fogCol[1] * (1 - 0.42 * k), ENV0.fogCol[2] * (1 - 0.55 * k)];
        env.sunCol = ENV0.sunCol.map((c, j) => c * (1 - 0.72 * k) * (j === 2 ? 1 - 0.2 * k : 1)); env.envInt = ENV0.envInt * (1 - 0.45 * k); env.shafts = ENV0.shafts * (1 - k);
        if (fx) { // the second sun's disc, low in the sky; the storm's dust: its wall seen from afar, the air thick with it inside
          if (k < 0.6) { const p = cam.pos.clone().addScaled(SUN2, 18000); fx.bbAdd.add(p.x, p.y, p.z, 260, 2.2 * (1 - k), 1.6 * (1 - k), 1.1 * (1 - k), 1); }
          const L = SUN; let nc = 0; for (const c of dust) { const dx = c.p.x - cam.pos.x, dy = c.p.y - cam.pos.y, dz = c.p.z - cam.pos.z, dd = Math.hypot(dx, dy, dz); if (dd > 6000 || nc > 160 || !fr.sphere(c.p.x, c.p.y, c.p.z, c.s)) continue;
            const fwd = Math.max(0, (dx * L.x + dy * L.y + dz * L.z) / dd), glow = 0.95 + 0.6 * fwd * fwd, a = (0.22 + 0.18 * c.k) * Math.min(1, dd / 150);
            fx.bbHaze.add(c.p.x + Math.sin(time * 0.07 + c.rot) * 20, c.p.y + Math.sin(time * 0.2 + c.rot) * 6, c.p.z, c.s, 0.82 * glow, 0.58 * glow, 0.36 * glow, a, c.rot + time * 0.06, c.sd[0] + time * 0.04, c.sd[1], c.sd[2]); nc++; }
          if (k > 0.05) { const wx = WIND.x * 85, wz = WIND.z * 85; for (let j = 0; j < Math.round(40 * k); j++) { const ox = (Math.random() - 0.5) * 90, oy = (Math.random() - 0.3) * 30, oz = (Math.random() - 0.5) * 90;
              fx.spawn(cam.pos.x + ox - wx * 0.5, cam.pos.y + oy, cam.pos.z + oz - wz * 0.5, wx, -3, wz, 1.1, 0.35, 0.18, 0.62, 0.44, 0.28, 0.7 * k, false, 0, 0.25); }
            if ((sandT -= dt) < 0) { sandT = 0.08; for (let j = 0; j < 3; j++) { const a = Math.random() * 6.283, d = 20 + Math.random() * 90; fx.bbHaze.add(cam.pos.x + Math.cos(a) * d, cam.pos.y + (Math.random() - 0.4) * 20, cam.pos.z + Math.sin(a) * d, 40 + Math.random() * 50, 0.55, 0.38, 0.22, 0.18 * k, Math.random() * 6, Math.random() * 9, Math.random() * 9, Math.random()); } } }
          // blown sand off the crests along the dunes (not in the storm)
          if (k < 0.3 && Math.random() < dt * 8) { const i = t.wrapIdx(loc.i + 20 + Math.floor(Math.random() * 60)); if (isSand(i)) { const side = Math.random() < 0.5 ? -1 : 1, p = t.pointAt(i, side * (t.w[i] + 10 + Math.random() * 120), 0); p.y = W.gridH(p.x, p.z) + 1;
              fx.spawn(p.x, p.y, p.z, WIND.x * 9, 1.5, WIND.z * 9, 2.5, 3, 14, 0.8, 0.64, 0.44, 0.25, false, 0.3); } }
        }
      }
    } };
}
const P = (t, i, x, y) => t.pointAt(i, x, y);
