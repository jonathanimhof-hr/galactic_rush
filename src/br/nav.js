// GALACTIC RUSH V13 — Battle Royale: the navigation grid the AI pilots plan their way with. A coarse 3D grid over the
// arena (22 m x 20 m x 22 m cells, centred on the city's street lines so the wide avenues stay open): a cell is
// blocked when any solid triangle's bounding box (plus the ship's radius) touches it, or a traffic lane runs through
// it. Paths are A* over the free cells that can be reached from the middle of the field, pulled straight where the
// grid shows a clear line. The grid is coarse and cautious on purpose: it is for planning only. What a pilot may see
// or shoot at is decided by exact lines of sight against the collision world, and the last metres are flown with
// feelers against that same world (src/br/ai.js).
// V14 (Foundry Trench): the grid's layers start at the deck (plus the ship's margin), and everything below the deck is
// blocked: below it there is only the trench, which the pilots fly along the race's line (src/br/arena.js: route).
import { Vec3 } from '../math.js';

const CS = 22, CH = 20, PAD = 3.0;

export class NavGrid {
  constructor(arena) {
    const b = arena.bounds, lay = arena.layout, gx = lay ? lay.x0 - CS / 2 : b.minX, gz = lay ? lay.z0 - CS / 2 : b.minZ;
    this.cs = CS; this.ch = CH; this.b = b;
    const deck = arena.def.deck; this.x0 = gx + CS * Math.floor((b.minX - gx) / CS); this.z0 = gz + CS * Math.floor((b.minZ - gz) / CS); this.y0 = deck != null ? deck + PAD - CH * Math.ceil((deck + PAD - b.y0) / CH) : b.y0;
    this.nx = Math.ceil((b.maxX - this.x0) / CS); this.nz = Math.ceil((b.maxZ - this.z0) / CS); this.ny = Math.ceil((b.y1 - b.y0) / CH);
    const N = this.n = this.nx * this.ny * this.nz, occ = this.occ = new Uint8Array(N);
    // solid geometry
    for (const I of arena.world.inst) { const m = I.mesh, T = m.tri, c = I.c, s = I.s;
      for (let t = 0; t < m.n; t++) { let x0 = 1e300, y0 = 1e300, z0 = 1e300, x1 = -1e300, y1 = -1e300, z1 = -1e300;
        for (let v = 0; v < 9; v += 3) { const lx = T[t * 9 + v] * I.sx, ly = T[t * 9 + v + 1] * I.sy, lz = T[t * 9 + v + 2] * I.sz, wx = I.x + lx * c + lz * s, wy = I.y + ly, wz = I.z - lx * s + lz * c;
          if (wx < x0) x0 = wx; if (wx > x1) x1 = wx; if (wy < y0) y0 = wy; if (wy > y1) y1 = wy; if (wz < z0) z0 = wz; if (wz > z1) z1 = wz; }
        this.mark(x0 - PAD, y0 - PAD, z0 - PAD, x1 + PAD, y1 + PAD, z1 + PAD, 1); } }
    // V15: the sea (Pelagos), as the AI pilots keep clear of it: a plane at its usual crest height
    if (arena.def.sea != null) this.mark(this.x0, -1e9, this.z0, this.x0 + this.nx * CS, arena.def.sea + PAD, this.z0 + this.nz * CS, 1);
    // below the deck (Foundry Trench): not open air
    if (deck != null) { const jTop = Math.round((deck + PAD - this.y0) / CH); for (let k = 0; k < this.nz; k++) for (let j = 0; j < jTop; j++) { const o = (k * this.ny + j) * this.nx; for (let i = 0; i < this.nx; i++) occ[o + i] = 1; } }
    // traffic: the lanes' tubes
    for (const L of arena.lanes) { const V = L.V, a0 = L.ax ? this.z0 : this.x0, a1 = a0 + (L.ax ? this.nz : this.nx) * CS, w = V.hx + PAD + 2;
      if (L.ax) this.mark(L.line - w, L.y + V.y0 - PAD - 2, a0, L.line + w, L.y + V.y1 + PAD + 2, a1, 2); else this.mark(a0, L.y + V.y0 - PAD - 2, L.line - w, a1, L.y + V.y1 + PAD + 2, L.line + w, 2); }
    for (const L of arena.podLanes) for (let u = -L.span; u <= L.span; u += 8) { const x = L.o.x + L.dir.x * u, y = L.o.y + L.dir.y * u, z = L.o.z + L.dir.z * u, w = L.r + PAD + 2; this.mark(x - w, y - w, z - w, x + w, y + w, z + w, 2); }
    // what can be reached from the middle of the field
    const reach = this.reach = new Uint8Array(N), q = new Int32Array(N); let head = 0, tail = 0, seed = -1;
    for (let r = 0; r < 12 && seed < 0; r++) for (let dk = -r; dk <= r && seed < 0; dk++) for (let di = -r; di <= r && seed < 0; di++) for (let dj = 0; dj < this.ny && seed < 0; dj++) {
      const i = Math.floor((b.cx - this.x0) / CS) + di, k = Math.floor((b.cz - this.z0) / CS) + dk, j = (Math.floor(this.ny / 2) + dj) % this.ny; if (i < 0 || k < 0 || i >= this.nx || k >= this.nz) continue; const id = this.id(i, j, k); if (!occ[id]) seed = id; }
    if (seed < 0) throw new Error('navigation grid: no free cell near the middle of the field');
    reach[seed] = 1; q[tail++] = seed; const nxy = this.nx * this.ny;
    while (head < tail) { const id = q[head++], i = id % this.nx, j = Math.floor(id / this.nx) % this.ny, k = Math.floor(id / nxy);
      if (i > 0 && !occ[id - 1] && !reach[id - 1]) { reach[id - 1] = 1; q[tail++] = id - 1; } if (i < this.nx - 1 && !occ[id + 1] && !reach[id + 1]) { reach[id + 1] = 1; q[tail++] = id + 1; }
      if (j > 0 && !occ[id - this.nx] && !reach[id - this.nx]) { reach[id - this.nx] = 1; q[tail++] = id - this.nx; } if (j < this.ny - 1 && !occ[id + this.nx] && !reach[id + this.nx]) { reach[id + this.nx] = 1; q[tail++] = id + this.nx; }
      if (k > 0 && !occ[id - nxy] && !reach[id - nxy]) { reach[id - nxy] = 1; q[tail++] = id - nxy; } if (k < this.nz - 1 && !occ[id + nxy] && !reach[id + nxy]) { reach[id + nxy] = 1; q[tail++] = id + nxy; } }
    this.free = q.slice(0, tail); // every reachable cell
    // cells beside something solid cost more to cross, so paths keep to open air where they can
    const near = this.near = new Uint8Array(N);
    for (let n = 0; n < tail; n++) { const id = q[n], i = id % this.nx, j = Math.floor(id / this.nx) % this.ny, k = Math.floor(id / nxy);
      if ((i > 0 && occ[id - 1]) || (i < this.nx - 1 && occ[id + 1]) || (j > 0 && occ[id - this.nx]) || (j < this.ny - 1 && occ[id + this.nx]) || (k > 0 && occ[id - nxy]) || (k < this.nz - 1 && occ[id + nxy])) near[id] = 1; }
    this.open = Array.from(this.free).filter(id => !near[id]); // reachable cells with free cells all around (patrol goals)
    // A* working arrays
    this.g = new Float32Array(N); this.f = new Float32Array(N); this.par = new Int32Array(N); this.seen = new Int32Array(N); this.done = new Int32Array(N); this.heap = new Int32Array(N); this.pos = new Int32Array(N); this.run = 0;
    this.stats = { cells: N, blocked: occ.reduce((a, v) => a + (v ? 1 : 0), 0), reachable: tail, open: this.open.length };
  }
  id(i, j, k) { return (k * this.ny + j) * this.nx + i; }
  mark(x0, y0, z0, x1, y1, z1, v) {
    const i0 = Math.max(0, Math.floor((x0 - this.x0) / CS)), i1 = Math.min(this.nx - 1, Math.floor((x1 - this.x0) / CS)), j0 = Math.max(0, Math.floor((y0 - this.y0) / CH)), j1 = Math.min(this.ny - 1, Math.floor((y1 - this.y0) / CH)), k0 = Math.max(0, Math.floor((z0 - this.z0) / CS)), k1 = Math.min(this.nz - 1, Math.floor((z1 - this.z0) / CS));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) { const o = (k * this.ny + j) * this.nx; for (let i = i0; i <= i1; i++) if (!this.occ[o + i]) this.occ[o + i] = v; }
  }
  cell(x, y, z) { const i = Math.floor((x - this.x0) / CS), j = Math.floor((y - this.y0) / CH), k = Math.floor((z - this.z0) / CS); return i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz ? -1 : this.id(i, j, k); }
  centre(id, out) { const i = id % this.nx, j = Math.floor(id / this.nx) % this.ny, k = Math.floor(id / (this.nx * this.ny)); return out.set(this.x0 + (i + 0.5) * CS, this.y0 + (j + 0.5) * CH, this.z0 + (k + 0.5) * CS); }
  reachable(x, y, z) { const id = this.cell(x, y, z); return id >= 0 && this.reach[id] === 1; }
  // the reachable cell nearest to a point (the point's own cell when it is one), searched outward ring by ring; -1 if none within 5 cells
  nearest(x, y, z) {
    const ci = Math.floor((x - this.x0) / CS), cj = Math.floor((y - this.y0) / CH), ck = Math.floor((z - this.z0) / CS); let best = -1, bd = 1e18;
    for (let r = 0; r <= 5; r++) { for (let k = ck - r; k <= ck + r; k++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj), Math.abs(k - ck)) !== r || i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) continue; const id = this.id(i, j, k); if (!this.reach[id]) continue;
        const dx = this.x0 + (i + 0.5) * CS - x, dy = this.y0 + (j + 0.5) * CH - y, dz = this.z0 + (k + 0.5) * CS - z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = id; } }
      if (best >= 0) return best; }
    return -1;
  }
  // true when every cell on the segment a -> b is free (a cautious line: it fails where the grid is too coarse to tell)
  los(ax, ay, az, bx, by, bz) {
    let i = Math.floor((ax - this.x0) / CS), j = Math.floor((ay - this.y0) / CH), k = Math.floor((az - this.z0) / CS);
    const ei = Math.floor((bx - this.x0) / CS), ej = Math.floor((by - this.y0) / CH), ek = Math.floor((bz - this.z0) / CS), dx = bx - ax, dy = by - ay, dz = bz - az;
    const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1;
    let tx = dx !== 0 ? ((this.x0 + (i + (dx > 0 ? 1 : 0)) * CS) - ax) / dx : Infinity, ty = dy !== 0 ? ((this.y0 + (j + (dy > 0 ? 1 : 0)) * CH) - ay) / dy : Infinity, tz = dz !== 0 ? ((this.z0 + (k + (dz > 0 ? 1 : 0)) * CS) - az) / dz : Infinity;
    const ddx = dx !== 0 ? Math.abs(CS / dx) : Infinity, ddy = dy !== 0 ? Math.abs(CH / dy) : Infinity, ddz = dz !== 0 ? Math.abs(CS / dz) : Infinity;
    for (let guard = 0; guard < 600; guard++) {
      if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz || this.occ[this.id(i, j, k)]) return false;
      if (i === ei && j === ej && k === ek) return true;
      if (tx <= ty && tx <= tz) { if (tx > 1) return true; i += si; tx += ddx; } else if (ty <= tz) { if (ty > 1) return true; j += sj; ty += ddy; } else { if (tz > 1) return true; k += sk; tz += ddz; }
    }
    return false;
  }
  // How far a line runs from p along the unit direction d before it enters a cell that holds something solid (or leaves
  // the grid): 0 when p itself is in such a cell, len when there is none on the way. Inside the cells it crosses,
  // nothing solid is nearer than PAD.
  freeRun(px, py, pz, dx, dy, dz, len) {
    let i = Math.floor((px - this.x0) / CS), j = Math.floor((py - this.y0) / CH), k = Math.floor((pz - this.z0) / CS);
    const nx = this.nx, ny = this.ny, nz = this.nz, occ = this.occ;
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz || occ[(k * ny + j) * nx + i] === 1) return 0;
    const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1;
    let tx = dx !== 0 ? (this.x0 + (i + (dx > 0 ? 1 : 0)) * CS - px) / dx : Infinity, ty = dy !== 0 ? (this.y0 + (j + (dy > 0 ? 1 : 0)) * CH - py) / dy : Infinity, tz = dz !== 0 ? (this.z0 + (k + (dz > 0 ? 1 : 0)) * CS - pz) / dz : Infinity;
    const ddx = dx !== 0 ? CS / Math.abs(dx) : Infinity, ddy = dy !== 0 ? CH / Math.abs(dy) : Infinity, ddz = dz !== 0 ? CS / Math.abs(dz) : Infinity;
    for (;;) { let t;
      if (tx <= ty && tx <= tz) { t = tx; i += si; tx += ddx; } else if (ty <= tz) { t = ty; j += sj; ty += ddy; } else { t = tz; k += sk; tz += ddz; }
      if (t >= len) return len;
      if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz || occ[(k * ny + j) * nx + i] === 1) return t; }
  }
  // A* from one point to another over the reachable cells. Returns a list of waypoints (Vec3, cell centres pulled
  // straight; the last one is the goal itself when its cell is reachable), or null when there is no way.
  path(fx, fy, fz, tx, ty, tz, maxExpand = 16000) {
    const a = this.nearest(fx, fy, fz), b = this.nearest(tx, ty, tz); if (a < 0 || b < 0) return null;
    const nx = this.nx, ny = this.ny, nxy = nx * ny, run = ++this.run, g = this.g, f = this.f, par = this.par, seen = this.seen, done = this.done, heap = this.heap, pos = this.pos, reach = this.reach, near = this.near;
    const bi = b % nx, bj = Math.floor(b / nx) % ny, bk = Math.floor(b / nxy), hOf = id => { const i = id % nx, j = Math.floor(id / nx) % ny, k = Math.floor(id / nxy); return Math.hypot((i - bi) * CS, (j - bj) * CH, (k - bk) * CS); };
    let hn = 0;
    const up = n => { const id = heap[n]; while (n > 0) { const p = (n - 1) >> 1; if (f[heap[p]] <= f[id]) break; heap[n] = heap[p]; pos[heap[n]] = n; n = p; } heap[n] = id; pos[id] = n; };
    const down = n => { const id = heap[n]; for (;;) { let c = 2 * n + 1; if (c >= hn) break; if (c + 1 < hn && f[heap[c + 1]] < f[heap[c]]) c++; if (f[heap[c]] >= f[id]) break; heap[n] = heap[c]; pos[heap[n]] = n; n = c; } heap[n] = id; pos[id] = n; };
    g[a] = 0; f[a] = hOf(a); par[a] = -1; seen[a] = run; heap[hn++] = a; pos[a] = 0;
    let found = false, best = a, bestH = f[a], expanded = 0;
    while (hn) {
      const id = heap[0]; hn--; if (hn) { heap[0] = heap[hn]; pos[heap[0]] = 0; down(0); } done[id] = run;
      if (id === b) { found = true; break; }
      const h = f[id] - g[id]; if (h < bestH) { bestH = h; best = id; }
      if (++expanded > maxExpand) break;
      const i = id % nx, j = Math.floor(id / nx) % ny, k = Math.floor(id / nxy);
      for (let m = 0; m < 18; m++) { const di = MOVES[m * 3], dj = MOVES[m * 3 + 1], dk = MOVES[m * 3 + 2], ni = i + di, nj = j + dj, nk = k + dk;
        if (ni < 0 || nj < 0 || nk < 0 || ni >= nx || nj >= ny || nk >= this.nz) continue; const nid = id + di + dj * nx + dk * nxy; if (!reach[nid] || done[nid] === run) continue;
        if ((di !== 0) + (dj !== 0) + (dk !== 0) === 2) { // a diagonal step needs both straight neighbours free (no cutting corners)
          if (di !== 0 && !reach[id + di]) continue; if (dj !== 0 && !reach[id + dj * nx]) continue; if (dk !== 0 && !reach[id + dk * nxy]) continue; }
        const ng = g[id] + COST[m] * (near[nid] ? 1.6 : 1);
        if (seen[nid] !== run) { seen[nid] = run; g[nid] = ng; f[nid] = ng + hOf(nid); par[nid] = id; heap[hn] = nid; pos[nid] = hn; up(hn++); }
        else if (ng < g[nid]) { f[nid] = ng + (f[nid] - g[nid]); g[nid] = ng; par[nid] = id; up(pos[nid]); }
      }
    }
    const end = found ? b : best; if (end === a && !found && a !== b) return null;
    const ids = []; for (let id = end; id >= 0; id = par[id]) ids.push(id); ids.reverse();
    const pts = ids.map(id => this.centre(id, new Vec3())); if (found && this.reachable(tx, ty, tz)) pts.push(new Vec3(tx, ty, tz));
    // pull the path straight where the grid shows a clear line
    const out = []; let cur = new Vec3(fx, fy, fz), n = 0;
    while (n < pts.length) { let far = n; for (let m = Math.min(pts.length - 1, n + 12); m > n; m--) if (this.los(cur.x, cur.y, cur.z, pts[m].x, pts[m].y, pts[m].z)) { far = m; break; }
      out.push(pts[far]); cur = pts[far]; n = far + 1; }
    out.partial = !found;
    return out;
  }
}
// the 18 moves: 6 straight, 12 diagonal in a plane
const MOVES = new Int8Array([1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 1, 1, 0, 1, -1, 0, -1, 1, 0, -1, -1, 0, 1, 0, 1, 1, 0, -1, -1, 0, 1, -1, 0, -1, 0, 1, 1, 0, 1, -1, 0, -1, 1, 0, -1, -1]);
const COST = new Float32Array(18); for (let m = 0; m < 18; m++) COST[m] = Math.hypot(MOVES[m * 3] * CS, MOVES[m * 3 + 1] * CH, MOVES[m * 3 + 2] * CS);
