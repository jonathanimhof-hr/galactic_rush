// GALACTIC RUSH V13 — Battle Royale: collision against the arena's solid geometry, exactly where it is drawn.
// The arena's buildings are instances of a few unit-space meshes (the city's archetypes, built once and placed with a
// position, a turn about the vertical axis and a scale per axis), as the renderer draws them. Collision uses the same
// triangles: each unit mesh gets a bounding-volume tree once (TriMesh), and a World holds the placed instances in a
// grid of cells over the ground plane. A query (a sphere, a segment) is taken into an instance's turned frame, where
// the instance is its unit mesh scaled per axis; the scale is applied to the triangles on the fly, so distances are
// world metres and a tower stretched to 800 m is as exact as a small hall.
//   contact(): the deepest penetration of a sphere into any triangle (with that triangle's "skin": the relief the
//              renderer can grow on a facade, so the surface a ship meets lies on what is drawn at every preset)
//   raycast(): the first triangle a segment meets (ion bolts, line of sight, the AI's feelers)
// Pure functions of the geometry: no renderer, no clock, no graphics settings.

const LEAF = 6; // triangles per leaf at most

// A unit-space triangle mesh with a bounding-volume tree. pos: vertex positions (x, y, z), idx: triangles;
// skinOf(t): the skin of triangle t (metres, optional). Triangles with no area are dropped.
export class TriMesh {
  constructor(pos, idx, skinOf = null) {
    const keep = [];
    for (let t = 0; t + 2 < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz > 1e-20) keep.push(t / 3); }
    const n = this.n = keep.length; this.maxSkin = 0;
    this.tri = new Float64Array(n * 9); this.skin = new Float64Array(n);
    const cen = new Float64Array(n * 3), lo = new Float64Array(n * 3), hi = new Float64Array(n * 3), src = new Float64Array(n * 9), sk = new Float64Array(n);
    keep.forEach((t, j) => { for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k] * 3; for (let a = 0; a < 3; a++) src[j * 9 + k * 3 + a] = pos[v + a]; }
      for (let a = 0; a < 3; a++) { const p = src[j * 9 + a], q = src[j * 9 + 3 + a], r = src[j * 9 + 6 + a]; lo[j * 3 + a] = Math.min(p, q, r); hi[j * 3 + a] = Math.max(p, q, r); cen[j * 3 + a] = (p + q + r) / 3; }
      sk[j] = skinOf ? Math.max(0, +skinOf(t) || 0) : 0; if (sk[j] > this.maxSkin) this.maxSkin = sk[j]; });
    const maxNodes = Math.max(1, 2 * Math.ceil(n / LEAF) * 2 + 1), order = new Int32Array(n);
    for (let j = 0; j < n; j++) order[j] = j;
    this.bmin = new Float64Array(maxNodes * 3); this.bmax = new Float64Array(maxNodes * 3); this.right = new Int32Array(maxNodes); this.start = new Int32Array(maxNodes); this.count = new Int32Array(maxNodes);
    let nodes = 0;
    const build = (s, e) => { // triangles order[s..e) -> a node (depth first: the left child follows its parent)
      const node = nodes++; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, cx0 = Infinity, cy0 = Infinity, cz0 = Infinity, cx1 = -Infinity, cy1 = -Infinity, cz1 = -Infinity;
      for (let k = s; k < e; k++) { const j = order[k] * 3;
        if (lo[j] < x0) x0 = lo[j]; if (lo[j + 1] < y0) y0 = lo[j + 1]; if (lo[j + 2] < z0) z0 = lo[j + 2]; if (hi[j] > x1) x1 = hi[j]; if (hi[j + 1] > y1) y1 = hi[j + 1]; if (hi[j + 2] > z1) z1 = hi[j + 2];
        if (cen[j] < cx0) cx0 = cen[j]; if (cen[j + 1] < cy0) cy0 = cen[j + 1]; if (cen[j + 2] < cz0) cz0 = cen[j + 2]; if (cen[j] > cx1) cx1 = cen[j]; if (cen[j + 1] > cy1) cy1 = cen[j + 1]; if (cen[j + 2] > cz1) cz1 = cen[j + 2]; }
      this.bmin[node * 3] = x0; this.bmin[node * 3 + 1] = y0; this.bmin[node * 3 + 2] = z0; this.bmax[node * 3] = x1; this.bmax[node * 3 + 1] = y1; this.bmax[node * 3 + 2] = z1;
      const ex = cx1 - cx0, ey = cy1 - cy0, ez = cz1 - cz0;
      if (e - s <= LEAF || Math.max(ex, ey, ez) < 1e-12) { this.start[node] = s; this.count[node] = e - s; return node; }
      const ax = ex >= ey && ex >= ez ? 0 : ey >= ez ? 1 : 2, mid = s + ((e - s) >> 1);
      // median split along the longest axis of the centres (a partial sort around the middle)
      let a = s, b = e - 1; const key = k => cen[order[k] * 3 + ax];
      while (a < b) { const pv = key((a + b) >> 1); let i = a, j = b;
        while (i <= j) { while (key(i) < pv) i++; while (key(j) > pv) j--; if (i <= j) { const w = order[i]; order[i] = order[j]; order[j] = w; i++; j--; } }
        if (mid <= j) b = j; else if (mid >= i) a = i; else break; }
      build(s, mid); this.right[node] = build(mid, e); this.count[node] = 0; return node;
    };
    if (n) build(0, n);
    this.nodes = nodes;
    for (let k = 0; k < n; k++) { const j = order[k]; for (let q = 0; q < 9; q++) this.tri[k * 9 + q] = src[j * 9 + q]; this.skin[k] = sk[j]; }
    this.min = n ? [this.bmin[0], this.bmin[1], this.bmin[2]] : [0, 0, 0]; this.max = n ? [this.bmax[0], this.bmax[1], this.bmax[2]] : [0, 0, 0];
  }
}

// a mesh from a built Geo ({ pos, mat (4 per vertex, the 4th the shader's detail id), idx }); skinOfDetail(detail) -> metres
export function meshFromGeo(built, skinOfDetail = null) {
  return new TriMesh(built.pos, built.idx, skinOfDetail ? t => skinOfDetail(built.mat[built.idx[t * 3] * 4 + 3]) : null);
}

// --- closest point on a triangle (Ericson, Real-Time Collision Detection 5.1.5); result in CP, squared distance returned ---
let CPx = 0, CPy = 0, CPz = 0;
function closest(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) { CPx = ax; CPy = ay; CPz = az; }
  else { const bpx = px - bx, bpy = py - by, bpz = pz - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) { CPx = bx; CPy = by; CPz = bz; }
    else { const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); CPx = ax + abx * v; CPy = ay + aby * v; CPz = az + abz * v; }
      else { const cpx = px - cx, cpy = py - cy, cpz = pz - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) { CPx = cx; CPy = cy; CPz = cz; }
        else { const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); CPx = ax + acx * w; CPy = ay + acy * w; CPz = az + acz * w; }
          else { const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); CPx = bx + (cx - bx) * w; CPy = by + (cy - by) * w; CPz = bz + (cz - bz) * w; }
            else { const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; CPx = ax + abx * v + acx * w; CPy = ay + aby * v + acy * w; CPz = az + abz * v + acz * w; } } } } } }
  const dx = px - CPx, dy = py - CPy, dz = pz - CPz; return dx * dx + dy * dy + dz * dz;
}

const STACK = new Int32Array(256);
// The scaled box of node n of mesh m in the instance's turned frame (sx, sy, sz may be negative: a mirrored instance)
let BX0 = 0, BY0 = 0, BZ0 = 0, BX1 = 0, BY1 = 0, BZ1 = 0;
function nodeBox(m, n, sx, sy, sz) {
  let a = m.bmin[n * 3] * sx, b = m.bmax[n * 3] * sx; if (a < b) { BX0 = a; BX1 = b; } else { BX0 = b; BX1 = a; }
  a = m.bmin[n * 3 + 1] * sy; b = m.bmax[n * 3 + 1] * sy; if (a < b) { BY0 = a; BY1 = b; } else { BY0 = b; BY1 = a; }
  a = m.bmin[n * 3 + 2] * sz; b = m.bmax[n * 3 + 2] * sz; if (a < b) { BZ0 = a; BZ1 = b; } else { BZ0 = b; BZ1 = a; }
}

export class World {
  constructor({ minX, maxX, minZ, maxZ, cell = 50 }) {
    this.minX = minX; this.minZ = minZ; this.cell = cell; this.nx = Math.max(1, Math.ceil((maxX - minX) / cell)); this.nz = Math.max(1, Math.ceil((maxZ - minZ) / cell));
    this.maxX = minX + this.nx * cell; this.maxZ = minZ + this.nz * cell;
    this.cells = Array.from({ length: this.nx * this.nz }, () => []); this.inst = []; this.tris = 0; this.maxSkin = 0; this.stamp = 0;
  }
  // place a mesh: at (x, y, z), turned by yaw about +Y, scaled per axis (as the renderer's instance matrix); tag: anything
  add(mesh, x = 0, y = 0, z = 0, yaw = 0, sx = 1, sy = 1, sz = 1, tag = null) {
    if (!mesh || !mesh.n) return null;
    const c = Math.cos(yaw), s = Math.sin(yaw), I = { mesh, x, y, z, c, s, sx, sy, sz, tag, id: this.inst.length, seen: 0, x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
    for (let k = 0; k < 8; k++) { const lx = (k & 1 ? mesh.max[0] : mesh.min[0]) * sx, ly = (k & 2 ? mesh.max[1] : mesh.min[1]) * sy, lz = (k & 4 ? mesh.max[2] : mesh.min[2]) * sz;
      const wx = x + lx * c + lz * s, wy = y + ly, wz = z - lx * s + lz * c;
      if (wx < I.x0) I.x0 = wx; if (wx > I.x1) I.x1 = wx; if (wy < I.y0) I.y0 = wy; if (wy > I.y1) I.y1 = wy; if (wz < I.z0) I.z0 = wz; if (wz > I.z1) I.z1 = wz; }
    const i0 = this.ci(I.x0, this.minX, this.nx), i1 = this.ci(I.x1, this.minX, this.nx), k0 = this.ci(I.z0, this.minZ, this.nz), k1 = this.ci(I.z1, this.minZ, this.nz);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) this.cells[k * this.nx + i].push(I);
    this.inst.push(I); this.tris += mesh.n; if (mesh.maxSkin > this.maxSkin) this.maxSkin = mesh.maxSkin;
    return I;
  }
  ci(v, o, n) { const i = Math.floor((v - o) / this.cell); return i < 0 ? 0 : i >= n ? n - 1 : i; }

  // The deepest contact of a sphere (centre p, radius r) with the placed geometry. out: { pen, nx, ny, nz (unit, from the
  // surface toward the centre), px, py, pz (the touched surface point, skin included), inst }. Returns true on a contact.
  contact(px, py, pz, r, out) {
    const R = r + this.maxSkin, i0 = this.ci(px - R, this.minX, this.nx), i1 = this.ci(px + R, this.minX, this.nx), k0 = this.ci(pz - R, this.minZ, this.nz), k1 = this.ci(pz + R, this.minZ, this.nz), st = ++this.stamp;
    let best = 0, bI = null, bnx = 0, bny = 0, bnz = 0, bcx = 0, bcy = 0, bcz = 0;
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) for (const I of this.cells[k * this.nx + i]) {
      if (I.seen === st) continue; I.seen = st; const m = I.mesh, Rm = r + m.maxSkin;
      if (px + Rm < I.x0 || px - Rm > I.x1 || py + Rm < I.y0 || py - Rm > I.y1 || pz + Rm < I.z0 || pz - Rm > I.z1) continue;
      const dx = px - I.x, dz = pz - I.z, lx = dx * I.c - dz * I.s, ly = py - I.y, lz = dx * I.s + dz * I.c, sx = I.sx, sy = I.sy, sz = I.sz, T = m.tri;
      let sp = 0; STACK[sp++] = 0;
      while (sp) { const n = STACK[--sp]; nodeBox(m, n, sx, sy, sz);
        const ex = lx < BX0 ? BX0 - lx : lx > BX1 ? lx - BX1 : 0, ey = ly < BY0 ? BY0 - ly : ly > BY1 ? ly - BY1 : 0, ez = lz < BZ0 ? BZ0 - lz : lz > BZ1 ? lz - BZ1 : 0, lim = Rm - best;
        if (lim <= 0 || ex * ex + ey * ey + ez * ez >= lim * lim) continue;
        const cnt = m.count[n];
        if (!cnt) { STACK[sp++] = m.right[n]; STACK[sp++] = n + 1; continue; }
        for (let t = m.start[n], e = t + cnt; t < e; t++) { const o = t * 9, skin = m.skin[t];
          const d2 = closest(lx, ly, lz, T[o] * sx, T[o + 1] * sy, T[o + 2] * sz, T[o + 3] * sx, T[o + 4] * sy, T[o + 5] * sz, T[o + 6] * sx, T[o + 7] * sy, T[o + 8] * sz), lim2 = r + skin - best;
          if (lim2 <= 0 || d2 >= lim2 * lim2) continue;
          const d = Math.sqrt(d2), pen = r + skin - d; if (pen <= best) continue;
          let nx, ny, nz;
          if (d > 1e-9) { nx = (lx - CPx) / d; ny = (ly - CPy) / d; nz = (lz - CPz) / d; }
          else { // the centre on the triangle: its face normal
            const ax = T[o] * sx, ay = T[o + 1] * sy, az = T[o + 2] * sz, ux = T[o + 3] * sx - ax, uy = T[o + 4] * sy - ay, uz = T[o + 5] * sz - az, vx = T[o + 6] * sx - ax, vy = T[o + 7] * sy - ay, vz = T[o + 8] * sz - az;
            nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; }
          best = pen; bI = I; bnx = nx; bny = ny; bnz = nz; bcx = CPx + nx * skin; bcy = CPy + ny * skin; bcz = CPz + nz * skin; } }
      if (bI === I) { // back to the world frame
        const wnx = bnx * I.c + bnz * I.s, wnz = -bnx * I.s + bnz * I.c, l = Math.hypot(wnx, bny, wnz);
        out.nx = wnx / l; out.ny = bny / l; out.nz = wnz / l; out.px = I.x + bcx * I.c + bcz * I.s; out.py = I.y + bcy; out.pz = I.z - bcx * I.s + bcz * I.c; } }
    out.pen = best; out.inst = bI; return best > 0;
  }

  // The first surface the segment p + d·[0, tMax] meets (d a unit vector). Returns the distance or -1.
  // out (optional): { inst, nx, ny, nz } with the normal facing the segment.
  raycast(ox, oy, oz, dx, dy, dz, tMax, out = null) {
    const st = ++this.stamp, C = this.cell; let best = tMax, bI = null, bnx = 0, bny = 0, bnz = 0;
    // the stretch of the segment over the grid (x and z), then the cells it crosses, nearest first
    let t0 = 0, t1 = tMax;
    if (Math.abs(dx) < 1e-15) { if (ox < this.minX || ox > this.maxX) return -1; } else { let a = (this.minX - ox) / dx, b = (this.maxX - ox) / dx; if (a > b) { const w = a; a = b; b = w; } if (a > t0) t0 = a; if (b < t1) t1 = b; }
    if (Math.abs(dz) < 1e-15) { if (oz < this.minZ || oz > this.maxZ) return -1; } else { let a = (this.minZ - oz) / dz, b = (this.maxZ - oz) / dz; if (a > b) { const w = a; a = b; b = w; } if (a > t0) t0 = a; if (b < t1) t1 = b; }
    if (t0 > t1) return -1;
    const sx0 = ox + dx * t0, sz0 = oz + dz * t0;
    let i = this.ci(sx0, this.minX, this.nx), k = this.ci(sz0, this.minZ, this.nz);
    const si = dx > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1, tdx = Math.abs(dx) > 1e-15 ? C / Math.abs(dx) : Infinity, tdz = Math.abs(dz) > 1e-15 ? C / Math.abs(dz) : Infinity;
    let tx = Math.abs(dx) > 1e-15 ? (this.minX + (i + (dx > 0 ? 1 : 0)) * C - ox) / dx : Infinity, tz = Math.abs(dz) > 1e-15 ? (this.minZ + (k + (dz > 0 ? 1 : 0)) * C - oz) / dz : Infinity;
    for (;;) {
      for (const I of this.cells[k * this.nx + i]) { if (I.seen === st) continue; I.seen = st;
        const h = this.rayInst(I, ox, oy, oz, dx, dy, dz, best);
        if (h >= 0 && h < best) { best = h; bI = I; bnx = RNx; bny = RNy; bnz = RNz; } }
      const tExit = Math.min(tx, tz, t1); if (best <= tExit || tExit >= t1) break;
      if (tx < tz) { i += si; tx += tdx; if (i < 0 || i >= this.nx) break; } else { k += sk; tz += tdz; if (k < 0 || k >= this.nz) break; }
    }
    if (!bI) return -1;
    if (out) { out.inst = bI; let nx = bnx * bI.c + bnz * bI.s, nz = -bnx * bI.s + bnz * bI.c, ny = bny; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      if (nx * dx + ny * dy + nz * dz > 0) { nx = -nx; ny = -ny; nz = -nz; } out.nx = nx; out.ny = ny; out.nz = nz; }
    return best;
  }
  // the first hit of a segment with one instance, nearer than tBest (-1: none); the hit's normal (instance frame) in RN
  rayInst(I, ox, oy, oz, dx, dy, dz, tBest) {
    // the instance's box first
    let t0 = 0, t1 = tBest;
    for (let a = 0; a < 3; a++) { const o = a === 0 ? ox : a === 1 ? oy : oz, d = a === 0 ? dx : a === 1 ? dy : dz, lo = a === 0 ? I.x0 : a === 1 ? I.y0 : I.z0, hi = a === 0 ? I.x1 : a === 1 ? I.y1 : I.z1;
      if (Math.abs(d) < 1e-15) { if (o < lo || o > hi) return -1; continue; } let p = (lo - o) / d, q = (hi - o) / d; if (p > q) { const w = p; p = q; q = w; } if (p > t0) t0 = p; if (q < t1) t1 = q; if (t0 > t1) return -1; }
    const m = I.mesh, T = m.tri, sx = I.sx, sy = I.sy, sz = I.sz, ex = ox - I.x, ez = oz - I.z, lx = ex * I.c - ez * I.s, ly = oy - I.y, lz = ex * I.s + ez * I.c, ldx = dx * I.c - dz * I.s, ldy = dy, ldz = dx * I.s + dz * I.c;
    const ix = Math.abs(ldx) > 1e-15 ? 1 / ldx : Infinity, iy = Math.abs(ldy) > 1e-15 ? 1 / ldy : Infinity, iz = Math.abs(ldz) > 1e-15 ? 1 / ldz : Infinity;
    let best = tBest, hit = false, sp = 0; STACK[sp++] = 0;
    while (sp) { const n = STACK[--sp]; nodeBox(m, n, sx, sy, sz);
      let a0 = 0, a1 = best, p, q;
      if (ix === Infinity) { if (lx < BX0 || lx > BX1) continue; } else { p = (BX0 - lx) * ix; q = (BX1 - lx) * ix; if (p > q) { const w = p; p = q; q = w; } if (p > a0) a0 = p; if (q < a1) a1 = q; if (a0 > a1) continue; }
      if (iy === Infinity) { if (ly < BY0 || ly > BY1) continue; } else { p = (BY0 - ly) * iy; q = (BY1 - ly) * iy; if (p > q) { const w = p; p = q; q = w; } if (p > a0) a0 = p; if (q < a1) a1 = q; if (a0 > a1) continue; }
      if (iz === Infinity) { if (lz < BZ0 || lz > BZ1) continue; } else { p = (BZ0 - lz) * iz; q = (BZ1 - lz) * iz; if (p > q) { const w = p; p = q; q = w; } if (p > a0) a0 = p; if (q < a1) a1 = q; if (a0 > a1) continue; }
      const cnt = m.count[n];
      if (!cnt) { STACK[sp++] = m.right[n]; STACK[sp++] = n + 1; continue; }
      for (let t = m.start[n], e = t + cnt; t < e; t++) { const o = t * 9, ax = T[o] * sx, ay = T[o + 1] * sy, az = T[o + 2] * sz;
        const e1x = T[o + 3] * sx - ax, e1y = T[o + 4] * sy - ay, e1z = T[o + 5] * sz - az, e2x = T[o + 6] * sx - ax, e2y = T[o + 7] * sy - ay, e2z = T[o + 8] * sz - az;
        const hx = ldy * e2z - ldz * e2y, hy = ldz * e2x - ldx * e2z, hz = ldx * e2y - ldy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(det) < 1e-12) continue;
        const inv = 1 / det, s0 = lx - ax, s1 = ly - ay, s2 = lz - az, u = (s0 * hx + s1 * hy + s2 * hz) * inv; if (u < 0 || u > 1) continue;
        const qx = s1 * e1z - s2 * e1y, qy = s2 * e1x - s0 * e1z, qz = s0 * e1y - s1 * e1x, v = (ldx * qx + ldy * qy + ldz * qz) * inv; if (v < 0 || u + v > 1) continue;
        const tt = (e2x * qx + e2y * qy + e2z * qz) * inv; if (tt < 0 || tt >= best) continue;
        best = tt; hit = true; RNx = e1y * e2z - e1z * e2y; RNy = e1z * e2x - e1x * e2z; RNz = e1x * e2y - e1y * e2x; } }
    return hit ? best : -1;
  }
  // true when nothing solid lies on the segment from a to b
  clear(ax, ay, az, bx, by, bz) { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); if (l < 1e-9) return true; return this.raycast(ax, ay, az, dx / l, dy / l, dz / l, l) < 0; }
}
let RNx = 0, RNy = 0, RNz = 0;
