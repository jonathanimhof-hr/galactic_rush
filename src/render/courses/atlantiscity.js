// GALACTIC RUSH V24 — the city of Atlantis (its plan: atlantis.js; its solid parts in the corridor: tracks-v24.js).
//   * in the corridor, each drawn exactly where it collides: the towers (glass curtain walls, round, exactly the
//     collision cylinder's radius; podiums under the corridor's floor, crowns and spires above its ceiling), the glass
//     domes (the collision sphere's glass above the sea floor, ribbed, a garden quarter inside under warm light), the
//     Pillars of Poseidon (fluted, bronze-banded, capitals and tridents above the ceiling), the last columns of old
//     Atlantis (broken off above the ceiling), the transit tubes (glass across the whole corridor, a train running in
//     each, their stations beyond its sides);
//   * under the corridor's floor: the districts, low buildings in streets along the ring and lanes across it, every roof
//     at least 1.5 m under the floor; beside the corridor taller blocks; plazas, lamps, statues, fountains of bubbles;
//   * Plato's rings round the citadel inside the race's curve: its walls, its glowing water-rings, its temples, its
//     three great domes and the Spire of Poseidon; the outskirts round the city: kelp, farms, habitats, ruins;
//   * shafts of sunlight slanting down through the water.
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo } from '../geo.js';
import { K24, QV, latheY, boxY, v3 } from './atlantiskit.js';
import { fbm2 } from './v9kit.js';
import { ATLANTIS, CITY_TAGS } from '../../sim/tracks-v24.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mat = (g, kind, vari = 0, clean = 0, param = 0) => { g.M = [0, clean, kind + vari / 10, param]; return g; };
const MARBLE = [0.86, 0.85, 0.8, 0], SAND = [0.78, 0.72, 0.6, 0], CORAL = [0.82, 0.62, 0.55, 0], WHITE = [0.9, 0.9, 0.88, 0], BRONZE = [0.55, 0.42, 0.22, 0], GOLD = [0.85, 0.66, 0.3, 0];
const CYAN = [0.45, 1.7, 2.3, 1], WARM = [2.3, 1.6, 0.85, 1], TEAL = [0.2, 1.4, 1.3, 1], VIOLET = [1.4, 0.6, 2.2, 1];

export function buildAtlantisCity(gfx, t, W, items) {
  const N = t.N, at = W.at, U = W.U, R = W.R, P = (i, x, y) => t.pointAt(i, x, y);
  const rng = makeRng(t.def.seed * 13 + 5), rr = (a, b) => a + (b - a) * rng();
  const cityIds = [...CITY_TAGS, 'outflow'].flatMap(tag => at(tag)).sort((a, b) => a - b), citySet = new Set(cityIds);
  const FLOOR = ATLANTIS.DEPTH - ATLANTIS.CITY_H, CEIL = ATLANTIS.DEPTH + ATLANTIS.CITY_H, GROUND = W.gridH;
  // chunks of world-space geometry by plan cell, so the far ones can be culled (the fog hides beyond ~1 km)
  const CS = 300, chunks = new Map();
  const chunk = (x, z, key) => { const k = key + '|' + Math.floor(x / CS) + ',' + Math.floor(z / CS); let c = chunks.get(k); if (!c) chunks.set(k, c = { key, g: new Geo() }); return c.g; };
  const flush = () => { for (const [, c] of chunks) { const g = c.g; if (!g.i.length) continue; const b = g.bounds(), prog = c.key.startsWith('kelp') ? 'c24kelp' : 'c24build';
      items.push({ mesh: gfx.mesh(g.build()), prog, visible: true, cast: c.key === 'solid', bs: { x: b.c.x, y: b.c.y, z: b.c.z, r: b.r }, maxDist: c.key === 'far' ? 1300 : c.key === 'light' ? 1400 : c.key === 'kelp' ? 650 : 950, uniforms: U, tag: c.key === 'kelp' ? 'kelp' : c.key === 'light' ? 'city lights' : 'city' }); } };
  const keepOut = []; // footprints the districts leave clear: [x, z, radius]
  for (const l of t.traffic) for (const s of [-1, 1]) { const c = P(l.i, s * (t.w[l.i] + 70), 0); keepOut.push([c.x, c.z, 48]); } // the sub pens (atlantislife.js)

  // ---------------------------------------------------------------- the solid parts in the corridor
  const towers = t.obstacles.filter(o => o.type === 'vbeam'), domes = t.obstacles.filter(o => o.type === 'sphere' && o.kind === 'dome'), lines = t.obstacles.filter(o => o.type === 'hbeam');
  for (const o of towers) { const c = P(o.i, o.x, 0), y0 = GROUND(c.x, c.z) - 1, s = makeRng(o.i * 31 + 7); keepOut.push([c.x, c.z, o.r + 12]);
    if (o.kind === 'pillar') { // a Pillar of Poseidon: plinth, fluted shaft, bronze bands, a capital above the ceiling and a trident on it
      const g = chunk(c.x, c.z, 'solid'), lt = chunk(c.x, c.z, 'light'), top = CEIL + 34, r = o.r;
      mat(g, K24.stone, 1, 0.2); latheY(g, c.x, y0, c.z, [[r + 8, 0], [r + 8, 6], [r + 5, 8], [r + 5, 14], [r + 1, 16]], 40, MARBLE);
      // the fluted shaft: 24 flutes 0.6 m deep (the collision cylinder is its outer radius)
      const FL = 48, rows = []; for (let y = y0 + 16; y <= top; y += 6) rows.push(Math.min(y, top));
      let prev = null; mat(g, K24.stone, 2, 0.1);
      for (const y of rows) { const row = []; for (let k = 0; k <= FL; k++) { const a = k / FL * Math.PI * 2, f = 0.5 + 0.5 * Math.cos(a * 24), rad = r - 0.6 * f; row.push(g.raw(v3(c.x + Math.cos(a) * rad, y, c.z + Math.sin(a) * rad), v3(Math.cos(a), 0, Math.sin(a)), MARBLE)); }
        if (prev) for (let k = 0; k < FL; k++) g.quad(prev[k], row[k], row[k + 1], prev[k + 1]); prev = row; }
      mat(g, K24.steel, 7, 1); for (const y of [FLOOR + 8, ATLANTIS.DEPTH, CEIL - 8]) latheY(g, c.x, y, c.z, [[r + 0.5, 0], [r + 0.5, 2.4]], 40, BRONZE);
      mat(g, K24.stone, 3, 0.3); latheY(g, c.x, top, c.z, [[r, 0], [r + 3, 3], [r + 5, 6], [r + 5, 9], [r + 2, 10]], 40, MARBLE);
      mat(g, K24.steel, 8, 1); g.at(c.x, top + 26, c.z, QV).cyl(1.1, 1.1, 32, 10, GOLD); for (const dx of [-5, 0, 5]) { const y = top + 42 + (dx ? -2 : 2); g.at(c.x + dx, y, c.z, QV).cyl(0.7, 0.2, 14, 8, GOLD); } g.at(c.x, top + 34, c.z, new Quat().setAxisAngle(0, 0, 1, Math.PI / 2)).cyl(0.7, 0.7, 10.5, 8, GOLD);
      mat(lt, K24.light, 6); latheY(lt, c.x, top + 9.5, c.z, [[r + 2.2, 0], [r + 2.2, 0.6]], 40, WARM);
      continue; }
    if (o.kind === 'column') { // a column of old Atlantis: weathered, broken off above the ceiling; its fallen drums on the floor
      const g = chunk(c.x, c.z, 'solid'), r = o.r, top = CEIL + 6 + s() * 14, FL = 40; let prev = null; mat(g, K24.stone, 4, 0);
      for (let y = y0; y <= top + 0.01; y += 5) { const yy = Math.min(y, top), row = []; for (let k = 0; k <= FL; k++) { const a = k / FL * Math.PI * 2, f = 0.5 + 0.5 * Math.cos(a * 20), rad = r - 0.5 * f - 0.15 * fbm2(a * 2, yy / 9, o.i, 2); row.push(g.raw(v3(c.x + Math.cos(a) * rad, yy, c.z + Math.sin(a) * rad), v3(Math.cos(a), 0, Math.sin(a)), MARBLE)); }
        if (prev) for (let k = 0; k < FL; k++) g.quad(prev[k], row[k], row[k + 1], prev[k + 1]); prev = row; }
      g.at(c.x, top + 1.2, c.z, new Quat().setAxisAngle(1, 0, 0.3, 0.25)).rock(r * 0.8, o.i, MARBLE, 1, 0.2, 0.5, 0.9, [1, 0.35, 1]); // the broken top
      for (let k = 0; k < 3; k++) { const a = s() * 6.283, d = r + 6 + s() * 18, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, gy = GROUND(x, z); g.at(x, gy + r * 0.6, z, new Quat().setAxisAngle(0, 1, 0, a)).cyl(r * 0.9, r * 0.9, 4 + s() * 4, 20, MARBLE); }
      continue; }
    // a city tower: a glass curtain wall of exactly the collision radius through the corridor, its podium under the floor, its crown above the ceiling
    const g = chunk(c.x, c.z, 'solid'), lt = chunk(c.x, c.z, 'light'), r = o.r, vari = Math.floor(s() * 9), top = CEIL + 40 + s() * 130, style = s();
    mat(g, K24.lowrise, vari, 0.3, y0); latheY(g, c.x, y0, c.z, [[r + 9, 0], [r + 9, FLOOR - 4 - y0], [r + 3, FLOOR - 2 - y0]], 36, [0.84, 0.86, 0.84, 0]); // podium
    mat(g, K24.stone, 5, 0.5); latheY(g, c.x, y0, c.z, [[r + 3, FLOOR - 2 - y0], [r, FLOOR - 1.5 - y0]], 36, WHITE);
    mat(g, K24.curtain, vari, 1, r); latheY(g, c.x, y0, c.z, [[r, FLOOR - 1.5 - y0], [r, top - y0]], 48, [0.55, 0.62, 0.66, style < 0.5 ? 0.25 : 0]);
    mat(lt, K24.light, style < 0.5 ? 6 : 1); for (let y = FLOOR + 12; y < top; y += style < 0.5 ? 24 : 36) latheY(lt, c.x, y, c.z, [[r + 0.25, 0], [r + 0.25, 0.8]], 48, style < 0.33 ? CYAN : style < 0.66 ? TEAL : WARM);
    // the crown: a cantilevered ring deck, a tapering cap, a spire with a beacon
    mat(g, K24.steel, 3, 0.8); latheY(g, c.x, top, c.z, [[r, 0], [r + 6, 3], [r + 6, 6], [r * 0.7, 9], [r * 0.4, 18]], 36, [0.7, 0.74, 0.76, 0]);
    mat(lt, K24.light, 6); latheY(lt, c.x, top + 4, c.z, [[r + 6.3, 0], [r + 6.3, 1.2]], 36, style < 0.5 ? CYAN : VIOLET);
    mat(g, K24.steel, 2, 1); g.at(c.x, top + 18 + 15, c.z, QV).cyl(0.9, 0.2, 30, 8, WHITE); mat(lt, K24.light, 8); lt.at(c.x, top + 48.5, c.z).box(1.6, 1.6, 1.6, [2.6, 0.6, 0.4, 1]);
  }
  // the domes: glass on the collision sphere above the sea floor, ribs on it, a base ring, a garden quarter inside
  const domeIts = [];
  for (const o of domes) { const c = o.p, r = o.r, gy = GROUND(c.x, c.z) - 0.4, y0 = Math.max(gy, c.y - r + 0.5), s = makeRng(o.i * 17 + 3); keepOut.push([c.x, c.z, Math.sqrt(Math.max(0, r * r - (y0 - c.y) ** 2)) + 8]);
    const prof = [], n = 28; const a0 = Math.asin(clamp((y0 - c.y) / r, -1, 1)); for (let k = 0; k <= n; k++) { const a = a0 + (Math.PI / 2 - a0) * k / n; prof.push([Math.max(0.01, r * Math.cos(a)), r * Math.sin(a)]); }
    const gl = new Geo(); gl.M = [0, 0, 0, 0]; latheY(gl, 0, 0, 0, prof, 56, [1, 0.72, 0.42, 0.07 + 0.05 * s()]);
    const it = { mesh: gfx.mesh(gl.build()), prog: 'c24glass', pos: c.clone(), quat: new Quat(), scale: 1, blend: 'normal', visible: true, maxDist: 1000, uniforms: U, tag: 'dome glass' }; items.push(it); domeIts.push(it);
    const g = chunk(c.x, c.z, 'solid'), lt = chunk(c.x, c.z, 'light'), rb = Math.sqrt(Math.max(0, r * r - (y0 - c.y) ** 2));
    // ribs: meridians and two parallels, 0.4 m outside the glass (within the metre the collision allows)
    mat(g, K24.steel, 4, 0.7); const RB = 0.35;
    for (let m = 0; m < 16; m++) { const a = m / 16 * Math.PI * 2, pts = prof.map(([pr, py]) => v3(c.x + Math.cos(a) * (pr + RB * pr / r), c.y + py + RB * py / r, c.z + Math.sin(a) * (pr + RB * pr / r))); g.tube(pts, RB, 6, [0.72, 0.74, 0.74, 0]); }
    for (const f of [0.35, 0.7]) { const a = a0 + (Math.PI / 2 - a0) * f, py = r * Math.sin(a), pr = r * Math.cos(a) + RB, pts = []; for (let k = 0; k <= 48; k++) { const b = k / 48 * Math.PI * 2; pts.push(v3(c.x + Math.cos(b) * pr, c.y + py + RB * Math.sin(a), c.z + Math.sin(b) * pr)); } g.tube(pts, RB, 6, [0.72, 0.74, 0.74, 0]); }
    mat(g, K24.stone, 6, 0.3); latheY(g, c.x, y0 - 2, c.z, [[rb + 3, 0], [rb + 3, 3.5], [rb - 0.5, 4]], 56, MARBLE); mat(lt, K24.light, 6); latheY(lt, c.x, y0 + 1.6, c.z, [[rb + 3.05, 0], [rb + 3.05, 0.5]], 56, WARM);
    // inside: lawn of sea-garden, paths, little houses with lit windows, round trees, a lamp-lit fountain
    mat(g, K24.stone, 7, 0.9); latheY(g, c.x, y0 + 0.2, c.z, [[rb - 1, 0], [0.01, 0.3]], 40, [0.3, 0.5, 0.34, 0]);
    for (let k = 0; k < 9; k++) { const a = s() * 6.283, d = (0.2 + 0.4 * s()) * rb, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, hmax = Math.sqrt(Math.max(0, r * r - d * d)) + (c.y - y0) - 6, h = Math.min(hmax, 6 + s() * 14); if (h < 4) continue;
      mat(g, K24.lowrise, k, 1, y0 + 0.4); boxY(g, x, z, y0 + 0.4, y0 + 0.4 + h, 8 + s() * 8, 8 + s() * 8, a, k % 2 ? WHITE : CORAL); mat(g, K24.stone, 8, 1); boxY(g, x, z, y0 + 0.4 + h, y0 + 1.2 + h, 10, 10, a, MARBLE); }
    for (let k = 0; k < 14; k++) { const a = s() * 6.283, d = (0.15 + 0.7 * s()) * rb, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, tr = 2 + s() * 3; mat(g, K24.stone, 9, 1); g.at(x, y0 + 2.5, z, QV).cyl(0.4, 0.4, 5, 6, [0.4, 0.3, 0.2, 0]); g.at(x, y0 + 5 + tr * 0.6, z).sphere(tr, 10, 7, [0.25 + s() * 0.2, 0.5 + s() * 0.2, 0.3, 0]); }
    mat(lt, K24.light, 7); lt.at(c.x, y0 + 1.5, c.z, QV).cyl(3, 3.5, 1.2, 16, WARM); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283, x = c.x + Math.cos(a) * rb * 0.55, z = c.z + Math.sin(a) * rb * 0.55; lt.at(x, y0 + 4, z).box(0.6, 0.6, 0.6, WARM); }
  }
  // the transit tubes: glass across the whole corridor and on to their stations beyond its sides; a train in each (atlantislife.js runs it)
  W.transit = [];
  for (const o of lines) { const i = o.i, w = t.w[i], L = w + 150, B = t.bin[i], pts = []; for (let x = -L; x <= L + 0.01; x += 8) pts.push(P(i, x, o.y)); keepOut.push(...pts.filter((_, k) => k % 3 === 0).map(p => [p.x, p.z, 10]));
    const gl = new Geo(); gl.M = [0, 0, 0, 0]; gl.tube(pts, o.r, 28, [0.6, 0.9, 1, 0.05]); { const b = gl.bounds(); items.push({ mesh: gfx.mesh(gl.build()), prog: 'c24glass', blend: 'normal', visible: true, bs: { x: b.c.x, y: b.c.y, z: b.c.z, r: b.r }, maxDist: 1400, uniforms: U, tag: 'transit glass' }); }
    const g = chunk(pts[0].x, pts[0].z, 'solid'), lt = chunk(pts[0].x, pts[0].z, 'light');
    for (let k = 0; k < pts.length; k += 2) { const p = pts[k], ring = []; for (let j = 0; j <= 24; j++) { const a = j / 24 * Math.PI * 2; ring.push(p.clone().addScaled(t.nrm[i], Math.sin(a) * (o.r + 0.4)).addScaled(t.tan[i], Math.cos(a) * (o.r + 0.4))); } mat(g, K24.steel, 5, 0.8); g.tube(ring, 0.3, 5, [0.75, 0.77, 0.78, 0], true); }
    mat(lt, K24.light, 2); { let prev = null; for (const p of pts) { const q = p.clone().addScaled(t.nrm[i], -(o.r - 0.3)), r2 = [lt.raw(q.clone().addScaled(t.tan[i], 0.5), t.nrm[i], CYAN), lt.raw(q.clone().addScaled(t.tan[i], -0.5), t.nrm[i], CYAN)]; if (prev) lt.quad(prev[0], r2[0], r2[1], prev[1]); prev = r2; } }
    for (const s of [-1, 1]) { const st = P(i, s * (L + 14), 0), gy = GROUND(st.x, st.z); keepOut.push([st.x, st.z, 30]); // a station tower at each end
      mat(g, K24.curtain, 3, 1, 18); latheY(g, st.x, gy, st.z, [[22, 0], [18, 12], [18, CEIL + 60 - gy]], 40, [0.6, 0.66, 0.7, 0.2]); mat(g, K24.steel, 6, 0.8); latheY(g, st.x, CEIL + 60, st.z, [[18, 0], [22, 4], [10, 14]], 40, WHITE);
      mat(lt, K24.light, 6); latheY(lt, st.x, P(i, 0, o.y).y - 6, st.z, [[18.3, 0], [18.3, 1]], 40, CYAN); }
    W.transit.push({ o, pts, L });
  }

  // ---------------------------------------------------------------- the districts under the corridor's floor and beside it
  const near = W.near, keepFree = (x, z, rad) => { for (const [kx, kz, kr] of keepOut) if ((x - kx) ** 2 + (z - kz) ** 2 < (kr + rad) ** 2) return false; return true; };
  const plazas = []; for (let k = 0; k < 14; k++) { const i = cityIds[Math.floor(rng() * cityIds.length)], c = P(i, rr(-0.8, 0.8) * t.w[i], 0); plazas.push([c.x, c.z, rr(30, 55)]); }
  const inPlaza = (x, z) => plazas.some(([px, pz, pr]) => (x - px) ** 2 + (z - pz) ** 2 < pr * pr);
  let nb = 0;
  const oldSet = new Set([...at('old'), ...at('outflow')]);
  const ROOFC = [[0.3, 0.55, 0.5, 0], [0.62, 0.48, 0.3, 0], [0.75, 0.42, 0.32, 0], GOLD]; // verdigris copper, bronze, terracotta, gilt
  const PAL = [SAND, MARBLE, CORAL, WHITE, [0.7, 0.74, 0.7, 0], [0.84, 0.76, 0.66, 0]];
  const Qy = a => new Quat().setAxisAngle(0, 1, 0, a);
  // the building types (centre x, z; ground gy; roof at most `top`; footprint sx by sz turned a): each keeps under `top`
  const house = { // a block with a cornice and, now and then, a lamp-lit roof garden
    block(g, x, z, gy, top, sx, sz, a, col) { mat(g, K24.lowrise, Math.floor(rng() * 9), 0.2, gy); boxY(g, x, z, gy, top - 0.8, sx, sz, a, col); mat(g, K24.stone, 2, 0.1); boxY(g, x, z, top - 0.8, top, sx + 1, sz + 1, a, MARBLE); },
    // stepped: two or three tiers, each set back (Atlantean terraces), copper trim on each
    tiers(g, x, z, gy, top, sx, sz, a, col) { const n = top - gy > 18 ? 3 : 2; let y = gy, fx = sx, fz = sz; for (let k = 0; k < n; k++) { const y1 = k === n - 1 ? top - 0.6 : y + (top - gy) * (k === 0 ? 0.5 : 0.3);
        mat(g, K24.lowrise, Math.floor(rng() * 9), 0.2, gy); boxY(g, x, z, y, y1, fx, fz, a, col); mat(g, K24.steel, 7, 0.6); boxY(g, x, z, y1, y1 + 0.6, fx + 0.8, fz + 0.8, a, ROOFC[0]); y = y1 + 0.6; fx *= 0.72; fz *= 0.72; } },
    // courtyard: four wings round a garden court with a glowing pool
    court(g, x, z, gy, top, sx, sz, a, col, lt) { const th = Math.min(sx, sz) * 0.28, c = Math.cos(a), sn = Math.sin(a), at2 = (u, v) => [x + c * u + sn * v, z - sn * u + c * v];
      for (const [u, v, wx, wz] of [[0, (sz - th) / 2, sx, th], [0, -(sz - th) / 2, sx, th], [(sx - th) / 2, 0, th, sz - 2 * th], [-(sx - th) / 2, 0, th, sz - 2 * th]]) { const [px, pz] = at2(u, v); mat(g, K24.lowrise, Math.floor(rng() * 9), 0.2, gy); boxY(g, px, pz, gy, top - 0.8, wx, wz, a, col); mat(g, K24.stone, 2, 0.1); boxY(g, px, pz, top - 0.8, top, wx + 0.8, wz + 0.8, a, MARBLE); }
      mat(g, K24.stone, 7, 0.9); boxY(g, x, z, gy, gy + 0.4, sx - 2 * th, sz - 2 * th, a, [0.3, 0.48, 0.34, 0]); mat(lt, K24.light, 6); boxY(lt, x, z, gy + 0.4, gy + 0.5, (sx - 2 * th) * 0.5, (sz - 2 * th) * 0.5, a, [0.15, 1, 1.1, 1]); },
    // portico: a hall with a row of columns before it and a low pediment
    portico(g, x, z, gy, top, sx, sz, a, col) { const c = Math.cos(a), sn = Math.sin(a); mat(g, K24.lowrise, Math.floor(rng() * 9), 0.2, gy); boxY(g, x - sn * 2.5, z - c * 2.5, gy, top - 1.4, sx, sz - 5, a, col);
      mat(g, K24.stone, 3, 0.2); boxY(g, x, z, top - 1.4, top - 0.4, sx + 1, sz + 1, a, MARBLE); const n = Math.max(3, Math.round(sx / 4)); for (let k = 0; k < n; k++) { const u = -sx / 2 + 1.5 + k * (sx - 3) / (n - 1), px = x + c * u + sn * (sz / 2 - 1.2), pz = z - sn * u + c * (sz / 2 - 1.2); g.at(px, (gy + top - 1.4) / 2, pz, QV).cyl(0.6, 0.6, top - 1.4 - gy, 8, MARBLE); } },
    // rotunda: a drum with a dome roof (copper or gilt) and a lantern
    rotunda(g, x, z, gy, top, sx, sz, a, col, lt) { const r = Math.min(sx, sz) / 2, hd = Math.min(r * 0.7, (top - gy) * 0.4), hw = top - gy - hd; mat(g, K24.lowrise, Math.floor(rng() * 9), 0.2, gy); latheY(g, x, gy, z, [[r, 0], [r, hw]], 20, col);
      mat(g, K24.steel, 8, 0.7); latheY(g, x, gy + hw, z, Array.from({ length: 7 }, (_, k) => { const b = k / 6 * Math.PI / 2; return [Math.max(0.05, (r + 0.4) * Math.cos(b)), hd * Math.sin(b)]; }), 20, ROOFC[Math.floor(rng() * 4)]);
      mat(lt, K24.light, 6); latheY(lt, x, gy + hw - 1.2, z, [[r + 0.15, 0], [r + 0.15, 0.6]], 20, rng() < 0.5 ? WARM : CYAN); } };
  const TYPES = ['block', 'block', 'tiers', 'tiers', 'court', 'portico', 'rotunda'];
  // beside the corridor (open water over it): taller buildings, stepped towers with a lit band at each tier
  const tall = (g, lt, x, z, gy, top, sx, sz, a, col) => { const n = 2 + Math.floor(rng() * 3); let y = gy, fx = sx, fz = sz; const band = rng() < 0.5 ? CYAN : WARM;
    for (let k = 0; k < n; k++) { const y1 = k === n - 1 ? top : y + (top - gy) * [0.45, 0.3, 0.15, 0.1][k]; mat(g, K24.lowrise, Math.floor(rng() * 9), 0.2, gy); boxY(g, x, z, y, y1, fx, fz, a, col);
      mat(g, K24.stone, 2, 0.3); boxY(g, x, z, y1, y1 + 1.2, fx + 1.6, fz + 1.6, a, MARBLE); mat(lt, K24.light, 6); boxY(lt, x, z, y1 + 1.2, y1 + 1.6, fx + 1.7, fz + 1.7, a, band); y = y1 + 1.2; fx *= 0.74; fz *= 0.74; }
    if (rng() < 0.5) { mat(g, K24.steel, 2, 1); g.at(x, y + 8, z, QV).cyl(0.5, 0.15, 16, 6, WHITE); mat(lt, K24.light, 8); lt.at(x, y + 16.3, z).box(0.9, 0.9, 0.9, [2.6, 0.5, 0.4, 1]); } };
  for (let k = 0; k < cityIds.length; k += 7) { const i = cityIds[k], Tn = t.tan[i], yaw = Math.atan2(Tn.x, Tn.z); if (oldSet.has(i)) continue; // old Atlantis lies in ruins (below)
    for (let l = -t.w[i] - 300; l <= t.w[i] + 300; l += 26 + rng() * 9) {
      if (Math.abs(((l % 96) + 96) % 96 - 48) < 6) continue; // lanes across the ring every 96 m
      const c = P(i, l + rr(-3, 3), 0), x = c.x, z = c.z; if (W.paved(x, z) < 0.6 || inPlaza(x, z)) continue;
      const sx = rr(14, 24), sz = rr(14, 24), rad = Math.hypot(sx, sz) / 2; if (!keepFree(x, z, rad)) continue;
      const nn = near(x, z, 400); if (!nn) continue;
      if (!citySet.has(nn.i) && Math.abs(nn.lat) < t.w[nn.i] + 30 + rad) continue; // clear of the locks and the tubes
      const gy = GROUND(x, z) + 0.2, inside = citySet.has(nn.i) && Math.abs(nn.lat) < t.w[nn.i] + rad + 4, fl = W.floorAt(nn.i), a = yaw + rr(-0.04, 0.04), col = PAL[Math.floor(rng() * PAL.length)];
      if (inside) { // under the corridor: every roof (and everything on it) at least 1.5 m under its floor
        const top = Math.min(gy + rr(7, 27), fl - 1.5); if (top - gy < 5) continue; const g = chunk(x, z, 'solid'), lt = chunk(x, z, 'light'), ty = TYPES[Math.floor(rng() * TYPES.length)];
        house[ty](g, x, z, gy, top, sx, sz, a, col, lt);
        if (ty === 'block' && rng() < 0.35) { mat(lt, K24.light, 1); lt.at(x, top + 0.05, z, Qy(a)).box(sx * 0.6, 0.12, 0.5, rng() < 0.5 ? CYAN : WARM); }
      } else { const top = gy + rr(22, 80) * (0.6 + 0.8 * clamp((Math.abs(nn.lat) - t.w[nn.i]) / 220, 0, 1)); tall(chunk(x, z, 'far'), chunk(x, z, 'light'), x, z, gy, top, sx * 1.2, sz * 1.2, a, col); }
      nb++; } }
  // old Atlantis: the drowned temple quarter in ruins under the corridor's floor: column stumps and whole columns, broken
  // walls, fallen drums, temple platforms, statues, few lights (blue lanterns left by the city's divers)
  { const ruinC = [0.72, 0.72, 0.66, 0];
    const ruinIds = [...at('old'), ...at('outflow')];
    for (let k = 0; k < ruinIds.length; k += 2) { const i = ruinIds[k];
      for (let n = 0; n < 7; n++) { const l = rr(-1.4, 1.4) * t.w[i], c = P(i, l, 0), x = c.x, z = c.z; if (W.paved(x, z) < 0.4 || !keepFree(x, z, 6)) continue;
        const nn = near(x, z, 400); if (!nn || (!citySet.has(nn.i) && Math.abs(nn.lat) < t.w[nn.i] + 30)) continue; const inside = citySet.has(nn.i) && Math.abs(nn.lat) < t.w[nn.i] + 14, fl = W.floorAt(nn.i), gy = GROUND(x, z), cap = inside ? fl - 1.5 : gy + 60;
        const g = chunk(x, z, inside ? 'solid' : 'far'), kind = rng(); mat(g, K24.stone, 4, 0);
        if (kind < 0.35) { const h = Math.min(cap - gy, rr(4, 26)), r = rr(1.4, 2.6); if (h < 2) continue; g.at(x, gy + h / 2, z, QV).cyl(r, r * 0.95, h, 12, ruinC); if (h > 10 && h + 2 < cap - gy) { g.at(x, gy + h + 0.7, z).bbox(r * 2.8, 1.4, r * 2.8, 0.2, ruinC); } }
        else if (kind < 0.6) { const L = rr(10, 24), h = Math.min(cap - gy, rr(4, 12)); if (h < 2) continue; const yaw = rng() * 3; boxY(g, x, z, gy, gy + h * 0.7, L, 1.6, yaw, ruinC); g.at(x, gy + h * 0.7, z, Qy(yaw)).rock(L * 0.18, i * 9 + n, ruinC, 1, 0.3, 0.5, 1, [2.6, Math.min(1, (h * 0.3) / (L * 0.18)), 0.5]); }
        else if (kind < 0.8) { const yaw = rng() * 6.283, r = rr(1.3, 2); g.at(x, gy + r * 0.9, z, Qy(yaw)).cyl(r, r, rr(2, 5), 12, ruinC); }
        else if (kind < 0.93) { const W2 = rr(14, 26), L = rr(20, 34), yaw = rng() * 3; boxY(g, x, z, gy, gy + 1.6, W2, L, yaw, ruinC); for (let c2 = 0; c2 < 6; c2++) { const u = (c2 % 2 ? 1 : -1) * (W2 / 2 - 1.5), v = -L / 2 + 2 + Math.floor(c2 / 2) * (L - 4) / 2, h = Math.min(cap - gy - 1.6, rr(2, 14)); if (h < 1.5) continue;
            const px = x + Math.cos(yaw) * u + Math.sin(yaw) * v, pz = z - Math.sin(yaw) * u + Math.cos(yaw) * v; g.at(px, gy + 1.6 + h / 2, pz, QV).cyl(1, 1, h, 10, ruinC); } }
        else { const h = Math.min(cap - gy - 3, 9); if (h < 5) continue; g.at(x, gy + 1.5, z).bbox(3.5, 3, 3.5, 0.3, ruinC); mat(g, K24.stone, 5, 0); latheY(g, x, gy + 3, z, [[1.4, 0], [1.2, h * 0.4], [1, h * 0.75], [0.7, h * 0.8], [0.5, h * 0.85], [0.55, h * 0.92], [0.01, h]], 10, ruinC); }
        if (rng() < 0.08) { const lt = chunk(x, z, 'light'); mat(lt, K24.light, 6); lt.at(x + 2, gy + 1.2, z).box(0.5, 0.8, 0.5, [0.3, 1.2, 2.4, 1]); } } }
    // fallen columns of the temple: long drums lying where they fell
    for (const o of towers.filter(q => q.kind === 'column')) { const c = P(o.i, o.x, 0); for (let k = 0; k < 4; k++) { const a = rng() * 6.283, d = rr(14, 40), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (!keepFree(x, z, 4)) continue; const gy = GROUND(x, z), g = chunk(x, z, 'solid'); mat(g, K24.stone, 4, 0); g.at(x, gy + o.r * 0.8, z, Qy(a)).cyl(o.r * 0.85, o.r * 0.85, rr(6, 14), 20, ruinC); } } }
  // street lamps along the ring's avenues, statues and bubble fountains in the plazas
  for (let k = 0; k < cityIds.length; k += 6) { const i = cityIds[k]; if (oldSet.has(i)) continue; for (const l of [-t.w[i] * 0.66, -t.w[i] * 0.2, t.w[i] * 0.3, t.w[i] * 0.75]) { const p = P(i, l, 0), gy = GROUND(p.x, p.z); if (!keepFree(p.x, p.z, 2) || W.paved(p.x, p.z) < 0.6) continue;
      const g = chunk(p.x, p.z, 'solid'), lt = chunk(p.x, p.z, 'light'); mat(g, K24.steel, 1, 0.5); g.at(p.x, gy + 3, p.z, QV).cyl(0.2, 0.15, 6, 6, [0.25, 0.27, 0.28, 0]); mat(lt, K24.light, 0); lt.at(p.x, gy + 6.3, p.z).box(0.8, 0.6, 0.8, k % 4 ? WARM : CYAN); } }
  W.fountains = [];
  for (const [px, pz, pr] of plazas) { if (W.paved(px, pz) < 0.6) continue; const gy = GROUND(px, pz), g = chunk(px, pz, 'solid'), lt = chunk(px, pz, 'light');
    mat(g, K24.stone, 4, 0.3); latheY(g, px, gy, pz, [[9, 0], [9, 1.6], [7.5, 1.8], [7.5, 1.2], [2, 1.2], [1.5, 4], [3, 4.5], [0.5, 5]], 28, MARBLE); mat(lt, K24.light, 7); latheY(lt, px, gy + 1.25, pz, [[7.4, 0], [0.1, 0.05]], 28, TEAL);
    W.fountains.push(v3(px, gy + 5, pz));
    // a statue on a plinth at the plaza's edge (a robed figure, the city's founders), lamps round it
    const a = rng() * 6.283, sx = px + Math.cos(a) * pr * 0.7, sz = pz + Math.sin(a) * pr * 0.7, sy = GROUND(sx, sz); mat(g, K24.stone, 5, 0.2); g.at(sx, sy + 2.5, sz).bbox(5, 5, 5, 0.4, MARBLE);
    mat(g, K24.steel, 7, 0.9); latheY(g, sx, sy + 5, sz, [[1.8, 0], [1.5, 3], [1.2, 6], [0.9, 7], [0.6, 7.2], [0.7, 7.8], [0.55, 8.6], [0.01, 8.8]], 14, BRONZE); g.at(sx + 1.2, sy + 9, sz, QV).cyl(0.15, 0.15, 9, 6, BRONZE); }

  // ---------------------------------------------------------------- the citadel: Plato's rings, the temples, the three domes, the Spire
  const C1 = W.C1, C2 = W.C2, CM = W.CM, ax = v3(C2.x - C1.x, 0, C2.z - C1.z), L12 = ax.len(); ax.normalize(); const sideV = v3(-ax.z, 0, ax.x);
  const stadium = (d, n) => { const pts = []; // the boundary at distance d from the spine, as a loop of points
    for (let k = 0; k <= n; k++) { const u = k / n * (2 * L12 + 2 * Math.PI * d), s1 = L12, s2 = L12 + Math.PI * d, s3 = 2 * L12 + Math.PI * d; let p;
      if (u < s1) p = C1.clone().addScaled(ax, u).addScaled(sideV, d); else if (u < s2) { const b = (u - s1) / d; p = C2.clone().addScaled(ax, Math.sin(b) * d).addScaled(sideV, Math.cos(b) * d); }
      else if (u < s3) p = C2.clone().addScaled(ax, -(u - s2)).addScaled(sideV, -d); else { const b = (u - s3) / d; p = C1.clone().addScaled(ax, -Math.sin(b) * d).addScaled(sideV, -Math.cos(b) * d); }
      pts.push(p); } return pts; };
  const wall = (d, h, th, n, col) => { const pts = stadium(d, n); for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1], m = a.clone().add(b).scale(0.5), gy = GROUND(m.x, m.z), L = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(b.x - a.x, b.z - a.z), g = chunk(m.x, m.z, 'far');
      mat(g, K24.stone, k % 9, 0.2); boxY(g, m.x, m.z, gy - 2, gy + h, th, L + 0.6, yaw, col); mat(g, K24.stone, 1, 0.4); boxY(g, m.x, m.z, gy + h, gy + h + 1.5, th + 2, L + 0.6, yaw, MARBLE);
      if (k % 6 === 0) { const lt = chunk(m.x, m.z, 'light'); mat(lt, K24.light, 6); lt.at(m.x, gy + h + 2.2, m.z).box(1.2, 1.2, 1.2, WARM); } } };
  wall(470, 26, 7, 260, SAND); wall(300, 20, 6, 180, MARBLE);
  const ringLight = (d, wd, col, n) => { const pts = stadium(d, n); for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1], m = a.clone().add(b).scale(0.5), gy = GROUND(m.x, m.z), L = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(b.x - a.x, b.z - a.z), lt = chunk(m.x, m.z, 'light');
      mat(lt, K24.light, 6); boxY(lt, m.x, m.z, gy - 0.5, gy + 0.3, wd, L + 0.4, yaw, col); } };
  ringLight(420, 16, [0.15, 1.1, 1.3, 1], 240); ringLight(250, 12, [0.15, 1.1, 1.3, 1], 160);
  // the temples on the ring between the walls: podium, colonnade, pediment roof, gilded acroteria
  { const pts = stadium(370, 28); for (let k = 0; k < pts.length - 1; k++) { const p = pts[k], q = pts[k + 1], yaw = Math.atan2(q.x - p.x, q.z - p.z) + Math.PI / 2, gy = GROUND(p.x, p.z), g = chunk(p.x, p.z, 'far'), lt = chunk(p.x, p.z, 'light'), Q = new Quat().setAxisAngle(0, 1, 0, yaw);
      const L = 46, Wd = 26, H = 16; mat(g, K24.stone, 2, 0.4); g.at(p.x, gy + 2, p.z, Q).bbox(Wd + 6, 4, L + 6, 0.4, MARBLE);
      for (let cx = -1; cx <= 1; cx += 2) for (let cz = 0; cz < 7; cz++) { const lx = cx * (Wd / 2 - 1.5), lz = -L / 2 + 2 + cz * (L - 4) / 6, wx = p.x + Math.cos(yaw) * lx + Math.sin(yaw) * lz, wz = p.z - Math.sin(yaw) * lx + Math.cos(yaw) * lz; mat(g, K24.stone, 3, 0.3); g.at(wx, gy + 4 + H / 2, wz, QV).cyl(1.1, 1.1, H, 12, MARBLE); }
      mat(g, K24.stone, 4, 0.3); g.at(p.x, gy + 4 + H + 1, p.z, Q).bbox(Wd + 2, 2, L + 2, 0.3, MARBLE);
      mat(g, K24.steel, 8, 0.8); const roof = [[-Wd / 2 - 1, 0], [0, 6], [Wd / 2 + 1, 0]]; for (const s of [-1, 1]) { const a = Math.atan2(6, Wd / 2 + 1) * -s, ww = Math.hypot(6, Wd / 2 + 1); g.at(p.x + Math.cos(yaw) * s * (Wd / 4 + 0.5), gy + 4 + H + 2 + 3, p.z - Math.sin(yaw) * s * (Wd / 4 + 0.5), Q.clone().multiply(new Quat().setAxisAngle(0, 0, 1, a))).bbox(ww, 0.8, L + 2, 0.2, [0.5, 0.38, 0.25, 0]); } void roof;
      mat(lt, K24.light, 7); lt.at(p.x, gy + 4.4, p.z, Q).box(Wd - 6, 0.4, L - 6, WARM); } }
  // the three great domes on the spine, the Spire of Poseidon at the centre
  for (const [c, r, glow] of [[CM, 165, [1, 0.75, 0.4, 0.12]], [C1, 105, [0.5, 0.9, 1, 0.1]], [C2, 105, [0.5, 0.9, 1, 0.1]]]) { const gy = GROUND(c.x, c.z) - 1, prof = []; for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI / 2; prof.push([Math.max(0.01, r * Math.cos(a)), r * 0.82 * Math.sin(a)]); }
    const gl = new Geo(); gl.M = [0, 0, 0, 0]; latheY(gl, 0, 0, 0, prof, 72, glow); items.push({ mesh: gfx.mesh(gl.build()), prog: 'c24glass', pos: v3(c.x, gy, c.z), quat: new Quat(), scale: 1, blend: 'normal', visible: true, maxDist: 3000, uniforms: U, tag: 'great dome' });
    const g = chunk(c.x, c.z, 'far'), lt = chunk(c.x, c.z, 'light'); mat(g, K24.steel, 4, 0.8); for (let m = 0; m < 24; m++) { const a = m / 24 * Math.PI * 2; g.tube(prof.map(([pr, py]) => v3(c.x + Math.cos(a) * (pr + 0.6), gy + py + 0.5, c.z + Math.sin(a) * (pr + 0.6))), 0.8, 6, [0.8, 0.8, 0.78, 0]); }
    mat(g, K24.stone, 6, 0.4); latheY(g, c.x, gy - 2, c.z, [[r + 6, 0], [r + 6, 6], [r, 7]], 72, MARBLE); mat(lt, K24.light, 6); latheY(lt, c.x, gy + 4, c.z, [[r + 6.1, 0], [r + 6.1, 1]], 72, WARM);
    for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283 + 0.2, d = r * (0.3 + 0.5 * ((k * 0.618) % 1)), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, h = 10 + ((k * 7) % 5) * 6; mat(g, K24.lowrise, k, 1, gy); boxY(g, x, z, gy, gy + h, 16, 16, a, k % 2 ? WHITE : CORAL); } }
  { const c = CM, gy = GROUND(c.x, c.z) - 1, top = -150, g = chunk(c.x, c.z, 'far'), lt = chunk(c.x, c.z, 'light');
    mat(g, K24.curtain, 7, 1, 24); latheY(g, c.x, gy, c.z, [[34, 0], [28, 40], [24, 160], [20, top - gy - 60], [12, top - gy]], 48, [0.7, 0.72, 0.7, 0.3]);
    mat(lt, K24.light, 6); for (let y = gy + 60; y < top - 40; y += 28) latheY(lt, c.x, y, c.z, [[24.5 - (y - gy) * 0.012, 0], [24.5 - (y - gy) * 0.012, 1.5]], 48, CYAN);
    mat(g, K24.steel, 8, 1); g.at(c.x, top + 30, c.z, QV).cyl(4, 0.5, 60, 12, GOLD); mat(lt, K24.light, 8); lt.at(c.x, top + 62, c.z).sphere(5, 14, 10, [4, 3.2, 2, 1]); W.spire = v3(c.x, top + 62, c.z); }

  // ---------------------------------------------------------------- the outskirts: habitats, farms, ruins; kelp forests
  for (let k = 0; k < 320; k++) { const a = rng() * 6.283, d = 1180 + Math.pow(rng(), 1.4) * 700, x = CM.x + Math.cos(a) * (d + L12 / 2 * Math.abs(Math.cos(a))), z = CM.z + Math.sin(a) * d * 1.05;
    const rd = W.ringDist(x, z); if (rd < 1190) continue; const nn = near(x, z, 300); if (nn && Math.abs(nn.lat) < t.w[nn.i] + 40) continue; const gy = GROUND(x, z), g = chunk(x, z, 'far'), lt = chunk(x, z, 'light'), kind = rng();
    if (kind < 0.3) { const r = rr(6, 12); mat(g, K24.steel, 6, 0.3); for (let j = 0; j < 3; j++) { const b = j / 3 * 6.283; g.at(x + Math.cos(b) * r * 0.7, gy + r * 0.8, z + Math.sin(b) * r * 0.7, QV).cyl(0.6, 0.6, r * 1.6, 6, [0.3, 0.3, 0.3, 0]); }
      mat(g, K24.curtain, 2, 0.5, r); g.at(x, gy + r * 1.6 + r, z).sphere(r, 16, 10, [0.6, 0.64, 0.66, 0.2]); mat(lt, K24.light, 6); latheY(lt, x, gy + r * 2.6 - 0.4, z, [[r + 0.1, 0], [r + 0.1, 0.8]], 20, rng() < 0.5 ? WARM : CYAN); }
    else if (kind < 0.55) { const h = rr(20, 60), r = rr(8, 16); mat(g, K24.steel, 7, 0.2); latheY(g, x, gy, z, [[r, 0], [r, h], [r * 0.6, h + 4]], 18, [0.5, 0.5, 0.48, 0]); mat(lt, K24.light, 7); lt.at(x, gy + h + 4.5, z).box(2, 1, 2, [2.6, 0.8, 0.3, 1]); }
    else if (kind < 0.75) { mat(g, K24.stone, 4, 0); const h = rr(6, 30); g.at(x, gy + h / 2, z, QV).cyl(rr(2, 4), rr(2, 4), h, 14, MARBLE); g.at(x + rr(-8, 8), gy + 2, z + rr(-8, 8), new Quat().setAxisAngle(0, 1, 0, rng() * 6)).bbox(rr(6, 14), 4, rr(3, 6), 0.3, MARBLE); }
    else { const sx = rr(30, 60), sz = rr(20, 40), h = rr(8, 20), yaw = rng() * 3; mat(g, K24.lowrise, Math.floor(rng() * 9), 0.2, gy); boxY(g, x, z, gy, gy + h, sx, sz, yaw, SAND); mat(g, K24.steel, 3, 0.6); boxY(g, x, z, gy + h, gy + h + 1, sx + 1, sz + 1, yaw, [0.4, 0.42, 0.43, 0]); } }
  // kelp: forests along the abyssal tube and round the station's shafts, in the outskirts; fronds of ribbons that sway (c24kelp)
  const frond = (g, x, z, gy, h, a, col) => { const n = Math.max(3, Math.round(h / 3)), wd = 0.7 + rng() * 0.6, rows = []; const bend = rr(-0.3, 0.3);
    for (let j = 0; j <= n; j++) { const f = j / n, y = gy + h * f, ox = Math.sin(f * 3 + a) * 1.2 + bend * f * h * 0.15; g.M = [0, 0, 0, f]; const c = v3(x + ox * Math.cos(a), y, z + ox * Math.sin(a)), s = v3(Math.cos(a + 1.57) * wd * (1 - f * 0.4), 0, Math.sin(a + 1.57) * wd * (1 - f * 0.4));
      rows.push([g.raw(c.clone().add(s), v3(Math.cos(a), 0.2, Math.sin(a)), col), g.raw(c.clone().sub(s), v3(Math.cos(a), 0.2, Math.sin(a)), col)]); }
    for (let j = 0; j < n; j++) g.quad(rows[j][0], rows[j + 1][0], rows[j + 1][1], rows[j][1]); };
  const kelpAt = (x, z, n, spread) => { for (let k = 0; k < n; k++) { const px = x + rr(-spread, spread), pz = z + rr(-spread, spread), nn = near(px, pz, 420); if (nn && Math.abs(nn.lat) < t.w[nn.i] + 8 && W.tagOf[nn.i] !== 'shaft' && W.tagOf[nn.i] !== 'lift') continue;
      const gy = GROUND(px, pz); let hmax = 40; if (nn) { const fl = W.floorAt(nn.i); if (Math.abs(nn.lat) < t.w[nn.i] + 40) hmax = Math.min(hmax, fl - gy - 3); } if (hmax < 6) continue;
      const g = chunk(px, pz, 'kelp'), h = rr(8, hmax), col = rng() < 0.5 ? [0.28, 0.36, 0.12, 0] : [0.4, 0.34, 0.12, 0]; for (let f = 0; f < 3; f++) frond(g, px + rr(-1, 1), pz + rr(-1, 1), gy, h * rr(0.7, 1), rng() * 6.283, col); } };
  for (const i of at('tube').filter((_, k) => k % 6 === 0)) { const p = t.pos[i], B = t.bin[i]; for (const s of [-1, 1]) kelpAt(p.x + B.x * s * 40, p.z + B.z * s * 40, 6, 22); }
  for (const i of [...at('spiral'), ...at('lock2')].filter((_, k) => k % 10 === 0)) { const p = t.pos[i], B = t.bin[i]; kelpAt(p.x + B.x * 50, p.z + B.z * 50, 5, 25); kelpAt(p.x - B.x * 50, p.z - B.z * 50, 5, 25); }
  for (let k = 0; k < 40; k++) { const a = rng() * 6.283, d = 1250 + rng() * 500; kelpAt(CM.x + Math.cos(a) * (d + L12 / 2), CM.z + Math.sin(a) * d, 12, 40); }

  // ---------------------------------------------------------------- shafts of sunlight slanting down through the water
  { const g = new Geo(), SUN = W.sun; g.M = [0, 0, 0, 0];
    for (let k = 0; k < 34; k++) { const i = cityIds[Math.floor(rng() * cityIds.length)], c = P(i, rr(-1.3, 1.3) * t.w[i], 0), gy = GROUND(c.x, c.z), top = -40, len = (top - gy) / SUN.y, r0 = rr(8, 22), r1 = r0 * rr(1.8, 3);
      const base = v3(c.x, gy, c.z), apex = base.clone().addScaled(SUN, len), seg = 10, dir = apex.clone().sub(base).normalize(), x = new Vec3().crossVectors(v3(0, 1, 0), dir).normalize(), y = new Vec3().crossVectors(dir, x);
      const tint = [0.7 + rng() * 0.2, 0.95, 1, 0], rows = [];
      for (const [p, r, h] of [[apex, r0, 0], [apex.clone().lerp(base, 0.5), (r0 + r1) / 2, 0.6], [base, r1, 1]]) { const row = []; for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2, n = x.clone().scale(Math.cos(a)).addScaled(y, Math.sin(a)); row.push(g.raw(p.clone().addScaled(n, r), n, [tint[0], tint[1], tint[2], h])); } rows.push(row); }
      for (let j = 0; j < 2; j++) for (let s = 0; s < seg; s++) g.quad(rows[j][s], rows[j + 1][s], rows[j + 1][s + 1], rows[j][s + 1]); }
    items.push({ mesh: gfx.mesh(g.build()), prog: 'c24ray', blend: 'add', visible: true, uniforms: { uRayI: 0.022 }, tag: 'light shafts', layer: 1 }); W.rays = items[items.length - 1]; }

  flush();
  W.cityStats = { buildings: nb, towers: towers.length, domes: domes.length };
  return { update(dt, time, fx, cam, race, sfx, under) { if (W.rays) W.rays.visible = !!under; } };
}
