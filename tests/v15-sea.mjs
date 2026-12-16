// GALACTIC RUSH V15 — the sea's surface as the arena collides with it (pelagosgen.js: swell, swellRay) against the sea
// as the renderer draws it: the ocean's own mesh (pelagos.js: rings around the camera, snapped to 4 m) displaced by the
// ocean shader's swell (v9kit.js: WAVES, OCEAN_VS, with its fade beyond 500 m from the camera), the drawn height over
// a point found in the displaced triangles and interpolated across the one it falls in. Used by tests/v15-sea.test.js
// and, for the README's numbers, run alone: node tests/v15-sea.mjs
import { swell, swellRay, SWELL_MAX, USEA, SEA } from '../src/render/courses/pelagosgen.js';

const WV = [[0.960, 0.280, 160, 1.0], [0.639, 0.769, 113, 0.72], [0.982, -0.186, 79, 0.52], [0.271, 0.963, 57, 0.38], [0.841, -0.541, 41, 0.27], [0.855, 0.519, 29, 0.19], [0.577, -0.817, 21, 0.13], [-0.144, 0.990, 15, 0.085], [0.997, 0.074, 10, 0.055]];
// the vertex shader, line for line (waves(); OCEAN_VS: att from the grid point's distance to the camera)
function shaderVertex(wx, wz, t, cx, cz) {
  const d = Math.hypot(wx - cx, wz - cz), e = Math.min(1, Math.max(0, (d - 500) / 1000)); let att = 1 - e * e * (3 - 2 * e);
  att *= 0.72 + 0.28 * Math.sin(wx * 0.0023 + 1.3 + t * 0.02) * Math.sin(wz * 0.0019 - 0.7) + 0.12 * Math.sin((wx + wz) * 0.0061 + 2);
  let dx = 0, dy = 0, dz = 0; WV.forEach((w, i) => { const k = 6.2832 / w[2], c = Math.sqrt(9.8 / k), A = w[3] * USEA * att, Q = Math.min(0.5 / (k * A * 9 + 1e-4), 1), f = k * (w[0] * wx + w[1] * wz - c * t) + i * 1.7;
    dx += Q * A * w[0] * Math.cos(f); dz += Q * A * w[1] * Math.cos(f); dy += A * Math.sin(f); });
  return [wx + dx, SEA + dy, wz + dz];
}
const RINGS = [0]; { let r = 0; while (r < 40000) { r += Math.max(2, r * 0.055); RINGS.push(r); } }
const SEG = 160;
// the drawn sea's height over (x, z) at time t, the camera at (cx, cz): -Infinity if no drawn triangle was found there
export function drawnSea(x, z, t, cx, cz) {
  const ox = Math.round(cx / 4) * 4, oz = Math.round(cz / 4) * 4, vert = (j, k) => { const a = k / SEG * Math.PI * 2; return shaderVertex(ox + Math.cos(a) * RINGS[j], oz + Math.sin(a) * RINGS[j], t, cx, cz); };
  // the grid point the shader moves onto (x, z), and the triangles of the grid around it
  let px = x, pz = z; for (let q = 0; q < 6; q++) { const v = shaderVertex(px, pz, t, cx, cz); px = x - (v[0] - px); pz = z - (v[2] - pz); }
  const r = Math.hypot(px - ox, pz - oz); let j0 = 0; while (j0 < RINGS.length - 2 && RINGS[j0 + 1] <= r) j0++;
  const a0 = ((Math.atan2(pz - oz, px - ox) / (Math.PI * 2)) % 1 + 1) % 1, k0 = Math.floor(a0 * SEG);
  const span = 3, sk = r < 12 ? SEG / 2 : 3;
  for (let j = Math.max(0, j0 - span); j <= Math.min(RINGS.length - 2, j0 + span); j++) for (let dk = -sk; dk <= sk; dk++) { const k = ((k0 + dk) % SEG + SEG) % SEG;
    const A = vert(j, k), B = vert(j + 1, k), C = vert(j + 1, k + 1), D = vert(j, k + 1);
    for (const [P, Q, R] of [[A, B, C], [A, C, D]]) { const d = (Q[2] - R[2]) * (P[0] - R[0]) + (R[0] - Q[0]) * (P[2] - R[2]); if (Math.abs(d) < 1e-12) continue;
      const u = ((Q[2] - R[2]) * (x - R[0]) + (R[0] - Q[0]) * (z - R[2])) / d, v = ((R[2] - P[2]) * (x - R[0]) + (P[0] - R[0]) * (z - R[2])) / d, w = 1 - u - v;
      if (u >= -1e-9 && v >= -1e-9 && w >= -1e-9) return u * P[1] + v * Q[1] + w * R[1]; } }
  return -Infinity;
}
// the comparison over many places and times, by distance from the camera
export function seaReport(n = 600, seed = 7) {
  let s = seed >>> 0; const rng = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const bands = [[2, 50], [50, 150], [150, 300], [300, 500]], out = bands.map(([a, b]) => ({ from: a, to: b, n: 0, worst: 0, sum: 0, missing: 0 }));
  for (let q = 0; q < n; q++) { const cx = -1700 + rng() * 2000, cz = -200 + rng() * 2000, t = rng() * 600, B = out[q % bands.length], d = B.from + rng() * (B.to - B.from), a = rng() * Math.PI * 2, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const h = drawnSea(x, z, t, cx, cz); if (!Number.isFinite(h)) { B.missing++; continue; } const e = Math.abs(h - swell(x, z, t)); B.n++; B.sum += e; B.worst = Math.max(B.worst, e); }
  // how high and low the surface runs, and how steep: over the field's sea at random times
  let hi = -1e9, lo = 1e9, slope = 0; for (let q = 0; q < 20000; q++) { const x = -1700 + rng() * 2000, z = -200 + rng() * 2000, t = rng() * 600, h = swell(x, z, t); hi = Math.max(hi, h); lo = Math.min(lo, h);
    const gx = (swell(x + 0.05, z, t) - swell(x - 0.05, z, t)) / 0.1, gz = (swell(x, z + 0.05, t) - swell(x, z - 0.05, t)) / 0.1; slope = Math.max(slope, Math.hypot(gx, gz)); }
  // rays: the first point under the surface found by swellRay against a fine march of the same segment
  let rays = 0, rayWorst = 0, rayMissed = 0; for (let q = 0; q < 300; q++) { const ox = -1500 + rng() * 1500, oz = 0 + rng() * 1500, oy = 1 + rng() * 12, t = rng() * 600, a = rng() * Math.PI * 2, el = -0.02 - rng() * 0.6, dx = Math.cos(a) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(a) * Math.cos(el);
    if (oy < swell(ox, oz, t)) continue; let fine = -1; for (let u = 0; u < 300; u += 0.01) if (oy + dy * u < swell(ox + dx * u, oz + dz * u, t)) { fine = u; break; }
    const got = swellRay(ox, oy, oz, dx, dy, dz, 300, t); rays++; if ((fine < 0) !== (got < 0)) { rayMissed++; continue; } if (fine >= 0) rayWorst = Math.max(rayWorst, Math.abs(got - fine)); }
  return { bands: out.map(B => ({ from: B.from, to: B.to, samples: B.n, missing: B.missing, meanMetres: +(B.sum / Math.max(1, B.n)).toFixed(4), worstMetres: +B.worst.toFixed(4) })), highest: +hi.toFixed(2), lowest: +lo.toFixed(2), bound: +SWELL_MAX.toFixed(2), steepest: +slope.toFixed(3), rays, rayMissed, rayWorstMetres: +rayWorst.toFixed(4) };
}
if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(seaReport(+(process.argv[2] || 1500)), null, 1));
