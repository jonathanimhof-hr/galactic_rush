// V31: depth-fighting finder. Two surfaces that lie in (nearly) the same plane, face the same way and overlap fight over
// their pixels: which one wins depends on rounding, so the patch flickers in blocks as the view moves (exactly coplanar
// faces do it at any distance; faces a hair apart do it once the depth buffer's resolution there is coarser than their
// gap). This finds such pairs in a mesh: triangles are bucketed by plane, and every pair in a bucket whose projections
// overlap by more than a sliver is reported with its gap.
// usage (as a module): findFights(mesh, { gap, minArea, paint }) -> { pairs, area, worst: [...] }
export function findFights(m, o = {}) {
  const P = m.pos, I = m.idx, gapMax = o.gap ?? 0.002, minA = o.minArea ?? 1e-6, T = I.length / 3, tri = [];
  // o.paint: pairs in the same paint (colour and material) are left out: whichever wins, the pixel looks the same
  const paint = t => { const v = I[t * 3], c = m.col ? Array.from(m.col.subarray(v * 4, v * 4 + 4)) : [], q = m.mat ? Array.from(m.mat.subarray(v * 4, v * 4 + 4)) : []; return c.concat(q).join(','); };
  for (let t = 0; t < T; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-12) continue;
    nx /= l; ny /= l; nz /= l; tri.push({ t, pt: o.paint ? paint(t) : '', n: [nx, ny, nz], d: nx * ax + ny * ay + nz * az, v: [[ax, ay, az], [P[b], P[b + 1], P[b + 2]], [P[c], P[c + 1], P[c + 2]]], A: l / 2 });
  }
  // bucket by quantised normal and plane offset (the neighbouring offset cell too, for gaps across a cell edge)
  const B = new Map(), q = (x, s) => Math.round(x / s), key = (n, dq) => `${q(n[0], 0.02)},${q(n[1], 0.02)},${q(n[2], 0.02)},${dq}`;
  for (const r of tri) { const k = key(r.n, q(r.d, gapMax * 2)); if (!B.has(k)) B.set(k, []); B.get(k).push(r); }
  const pairs = []; let area = 0;
  const proj = (r, n) => { const ax = Math.abs(n[0]) > 0.6 ? [1, 2] : Math.abs(n[1]) > 0.6 ? [0, 2] : [0, 1]; return r.v.map(p => [p[ax[0]], p[ax[1]]]); };
  for (const [k, list] of B) {
    const [nx, ny, nz, dq] = k.split(',').map(Number), cand = [...list, ...(B.get(`${nx},${ny},${nz},${dq + 1}`) || [])];
    if (cand.length < 2) continue;
    // a 2D grid over the plane, so that large flat surfaces are not compared triangle against every triangle
    const n0 = list[0].n, pr = cand.map(r => proj(r, n0)), bb = pr.map(t => [Math.min(t[0][0], t[1][0], t[2][0]), Math.min(t[0][1], t[1][1], t[2][1]), Math.max(t[0][0], t[1][0], t[2][0]), Math.max(t[0][1], t[1][1], t[2][1])]);
    const sz = bb.map(b => Math.max(b[2] - b[0], b[3] - b[1])).sort((x, y) => x - y)[cand.length >> 1] * 2 || 1, G = new Map();
    bb.forEach((b, i) => { for (let x = Math.floor(b[0] / sz); x <= Math.floor(b[2] / sz); x++) for (let y = Math.floor(b[1] / sz); y <= Math.floor(b[3] / sz); y++) { const g = x + ',' + y; let c = G.get(g); if (!c) G.set(g, c = { x, y, ids: [] }); c.ids.push(i); } });
    for (const { x, y, ids } of G.values()) for (let u = 0; u < ids.length; u++) for (let w = u + 1; w < ids.length; w++) {
      const i = Math.min(ids[u], ids[w]), j = Math.max(ids[u], ids[w]); if (i >= list.length && j >= list.length) continue;
      // each pair once: only in the cell holding the low corner of the overlap of their boxes
      if (Math.floor(Math.max(bb[i][0], bb[j][0]) / sz) !== x || Math.floor(Math.max(bb[i][1], bb[j][1]) / sz) !== y) continue;
      const r = cand[i], s = cand[j]; if (r === s || (o.paint && r.pt === s.pt)) continue;
      if (r.n[0] * s.n[0] + r.n[1] * s.n[1] + r.n[2] * s.n[2] < 0.9995) continue; // same plane orientation (facing the same way)
      const gap = Math.abs(r.d - s.d); if (gap > gapMax) continue;
      // shared vertices (neighbours in one surface) are not a fight
      let shared = 0; for (const p of r.v) for (const q2 of s.v) if (Math.abs(p[0] - q2[0]) + Math.abs(p[1] - q2[1]) + Math.abs(p[2] - q2[2]) < 1e-6) shared++;
      if (shared >= 2) continue;
      const ov = overlap(proj(r, r.n), proj(s, r.n)); if (ov < minA) continue;
      pairs.push({ a: r.t, b: s.t, gap, ov, at: r.v[0] }); area += ov;
    }
  }
  pairs.sort((x, y) => y.ov - x.ov);
  return { pairs: pairs.length, area, worst: pairs.slice(0, o.top ?? 12) };
}

// area of the intersection of two 2D triangles (Sutherland-Hodgman clip of one by the other)
function overlap(A, Bt) {
  const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  let clip = area(Bt) < 0 ? [...Bt].reverse() : Bt, poly = area(A) < 0 ? [...A].reverse() : [...A];
  for (let i = 0; i < 3 && poly.length; i++) {
    const p = clip[i], q = clip[(i + 1) % 3], inside = r => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) >= -1e-12, out = [];
    for (let j = 0; j < poly.length; j++) {
      const a = poly[j], b = poly[(j + 1) % poly.length], ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) { const dx = b[0] - a[0], dy = b[1] - a[1], ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex; if (Math.abs(den) > 1e-18) { const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / den; out.push([a[0] + dx * t, a[1] + dy * t]); } }
    }
    poly = out;
  }
  return poly.length >= 3 ? Math.abs(area(poly)) : 0;
}
