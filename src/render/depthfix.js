// GALACTICUS V31 — no surface fights another for the same pixels. Many models are built from overlapping boxes and
// plates whose faces lie exactly in one plane (a hull block's top flush with the next block's, a deck plate on a deck, two
// road plates where they meet): the depth buffer cannot tell such faces apart, so which one shows changes with every
// rounding as the view moves, and the patch flickers in blocks. Before a mesh goes to the graphics card, every pair of
// faces that overlap in one plane, facing the same way, closer than a hair, is found, in different paint (in the same
// paint, whichever wins, the pixel looks the same). The pieces (each primitive of the model: a box, a cylinder, a panel)
// are then placed in the order the model was built: each is moved, whole, by the least amount that leaves each face it
// fights a hair's breadth in front of or behind the other (out along the faces it fights where it can, so the plate shows
// on the deck), without passing any face it was in front of or behind; pieces overlapping in turn alternate between two
// levels instead of piling up. The hair is 2 mm for a ship, up to 1 cm for a model kilometres across: invisible, and with
// the V31 depth buffer enough at any distance it is drawn at. Only the copy sent to the card changes: collision and
// everything else that reads a model's geometry sees it as built.
const Q = 32; // normals quantised to 1/32 (about two degrees)

export function separateCoplanar(geo, o = {}) {
  // a pass finds the fights and places the pieces in build order; where two needs of a piece clashed (it could not clear
  // one face without coming too close to another), a second pass places it again from where the first left it
  const st = o.stats || {}; let g = geo; st.fights = 0; st.pieces = 0; st.same = 0; st.clash = 0;
  for (let pass = 0; pass < 2; pass++) { const s = {}; g = separatePass(g, { ...o, stats: s }); st.fights += s.fights || 0; st.pieces += s.pieces || 0; st.same += s.same || 0; st.clash += s.clash || 0; st.eps = s.eps; st.passes = pass + 1; if (!s.clash) break; }
  return g;
}

function separatePass(geo, o = {}) {
  const P = geo.pos, I = geo.idx; if (!P || !I || I.length < 6) return geo;
  const T = I.length / 3, V = P.length / 3;
  // the hair: 2 mm, a little more for a model kilometres across (its far corners are stored less finely), 1 cm at most
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let v = 0; v < V; v++) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const rad = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2; if (!(rad > 0)) return geo;
  const eps = o.eps ?? Math.min(0.01, 0.002 + rad * 2e-6), tol = eps * 0.999, W = eps * 2.5;
  // per triangle: unit normal and plane offset
  const N = new Float32Array(T * 3), D = new Float64Array(T), A = new Float32Array(T), NK = new Int32Array(T);
  for (let t = 0; t < T; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.sqrt(nx * nx + ny * ny + nz * nz); A[t] = l / 2; if (l < 1e-12) { D[t] = NaN; NK[t] = -1; continue; }
    nx /= l; ny /= l; nz /= l; N[t * 3] = nx; N[t * 3 + 1] = ny; N[t * 3 + 2] = nz; D[t] = nx * P[a] + ny * P[a + 1] + nz * P[a + 2];
    NK[t] = ((Math.round(nx * Q) + Q) * 65 + (Math.round(ny * Q) + Q)) * 65 + (Math.round(nz * Q) + Q);
  }
  // faces grouped by their normal, sorted by plane offset within a group, and cut into runs where offsets follow each other
  // closer than a few hairs: only faces of one run can fight
  const cnt = new Map(); for (let t = 0; t < T; t++) { const k = NK[t]; if (k >= 0) cnt.set(k, (cnt.get(k) || 0) + 1); }
  const off0 = new Map(); let total = 0; for (const [k, c] of cnt) { off0.set(k, total); total += c; }
  const ord = new Uint32Array(total), fill = new Map(off0); for (let t = 0; t < T; t++) { const k = NK[t]; if (k < 0) continue; const f = fill.get(k); ord[f] = t; fill.set(k, f + 1); }
  const runs = [];
  for (const [k, c] of cnt) { if (c < 2) continue; const o0 = off0.get(k), g = ord.subarray(o0, o0 + c);
    let dmin = Infinity; for (let u = 0; u < c; u++) if (D[g[u]] < dmin) dmin = D[g[u]];
    if (c < 1048576) { const key = new Float64Array(c); for (let u = 0; u < c; u++) key[u] = Math.round((D[g[u]] - dmin) * 1e4) * 1048576 + u; key.sort(); const cp = g.slice(); for (let u = 0; u < c; u++) g[u] = cp[key[u] % 1048576]; }
    else { const arr = Array.from(g).sort((x, y) => D[x] - D[y]); g.set(arr); }
    let r0 = 0; for (let u = 1; u <= c; u++) if (u === c || D[g[u]] - D[g[u - 1]] > W) { if (u - r0 > 1) runs.push(g.subarray(r0, u)); r0 = u; } }
  if (!runs.length) { if (o.stats) o.stats.fights = 0, o.stats.pieces = 0, o.stats.same = 0, o.stats.eps = eps; return geo; } // no two faces in one plane: nothing to do
  // pieces: triangles joined through shared corners (each primitive of a model is one: a box, a cylinder, a hull panel),
  // corners at the same place in the same paint counted as one (a box's faces each have corners of their own, for their
  // sharp edges). Faces of one piece that overlap (a fan folding over a non-convex outline) are the same surface in the
  // same paint: whichever wins, the pixel looks the same, so they are left alone.
  const par = new Int32Array(V); for (let v = 0; v < V; v++) par[v] = v;
  const find = v => { while (par[v] !== v) { par[v] = par[par[v]]; v = par[v]; } return v; };
  { const qx = new Int32Array(V), qy = new Int32Array(V), qz = new Int32Array(V), PH = geo.ph, C = PH ? null : geo.col, Mt = PH ? null : geo.mat; // ph: a paint hash per corner, in place of colour and material (what the worker is sent)
    let size = 1; while (size < V * 2) size <<= 1; const tab = new Int32Array(size), mask = size - 1; // open addressing: vertex + 1, 0 empty
    const same = (w, v) => { if (qx[w] !== qx[v] || qy[w] !== qy[v] || qz[w] !== qz[v]) return false; if (PH && PH[w] !== PH[v]) return false; if (C) for (let c = 0; c < 4; c++) if (C[w * 4 + c] !== C[v * 4 + c]) return false; if (Mt) for (let c = 0; c < 4; c++) if (Mt[w * 4 + c] !== Mt[v * 4 + c]) return false; return true; };
    for (let v = 0; v < V; v++) { const x = qx[v] = Math.round(P[v * 3] * 1e4), y = qy[v] = Math.round(P[v * 3 + 1] * 1e4), z = qz[v] = Math.round(P[v * 3 + 2] * 1e4);
      let k = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & mask;
      for (;;) { const e = tab[k]; if (e === 0) { tab[k] = v + 1; break; } if (same(e - 1, v)) { const a = find(e - 1), b = find(v); if (a !== b) par[b] = a; break; } k = (k + 1) & mask; } } }
  for (let t = 0; t < T; t++) { const a = find(I[t * 3]), b = find(I[t * 3 + 1]), c = find(I[t * 3 + 2]); if (b !== a) par[b] = a; const c2 = find(c); if (c2 !== a) par[c2] = a; }
  // which piece was built later: the one whose first face comes later (a strict order, so no two pieces wait on each other)
  const start = new Map(); for (let t = T - 1; t >= 0; t--) start.set(find(I[t * 3]), t);
  // pairs of pieces with faces in one plane (closer than a few hairs), each kept with the gap between the two faces
  const edges = []; let fights = 0, same = 0;
  const test = (i, j) => {
    if (N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2] < 0.9995) return;
    const sg = D[j] - D[i]; if (Math.abs(sg) > W) return;
    const ci = find(I[i * 3]), cj = find(I[j * 3]);
    if (ci === cj) { if (Math.abs(sg) <= tol) same++; return; } // within one piece: the same surface in the same paint (see above)
    if (!overlaps(P, I, i, j, N, A, eps)) return;
    edges.push(ci, cj, i, j, sg); if (Math.abs(sg) <= tol) fights++;
  };
  for (const list of runs) {
    const n = list.length;
    if (n <= 48) { for (let u = 0; u < n; u++) for (let w = u + 1; w < n; w++) { const i = list[u], j = list[w]; test(Math.min(i, j), Math.max(i, j)); } continue; }
    // large flat sets: grids over the plane in levels (each four times coarser), every face in the level whose cells are
    // at least its size, so that it covers at most four cells (a sea of a few huge and many small faces stays quick); a
    // face is tested against the faces of its own level and the coarser ones, each pair once (in the cell that holds the
    // low corner where the two boxes overlap)
    const t0 = list[0], ax = Math.abs(N[t0 * 3]) > 0.6 ? [1, 2] : Math.abs(N[t0 * 3 + 1]) > 0.6 ? [0, 2] : [0, 1], bb = new Float64Array(n * 4), ext = new Float64Array(n);
    let span = 0;
    for (let k = 0; k < n; k++) { const t = list[k]; let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity; for (let e = 0; e < 3; e++) { const v = I[t * 3 + e] * 3, pa = P[v + ax[0]], pb = P[v + ax[1]]; if (pa < a0) a0 = pa; if (pa > a1) a1 = pa; if (pb < b0) b0 = pb; if (pb > b1) b1 = pb; }
      bb[k * 4] = a0; bb[k * 4 + 1] = b0; bb[k * 4 + 2] = a1; bb[k * 4 + 3] = b1; ext[k] = Math.max(a1 - a0, b1 - b0); span = Math.max(span, Math.abs(a0), Math.abs(a1), Math.abs(b0), Math.abs(b1)); }
    const cs0 = Math.max(Float64Array.from(ext).sort()[n >> 1], span / 1.6e7, 1e-6), lev = new Uint8Array(n), grids = []; let top = 0;
    const cell = (gx, gy) => (gx + 33554432) * 67108864 + (gy + 33554432);
    for (let k = 0; k < n; k++) { let lv = 0, c = cs0; while (c < ext[k] && lv < 30) { c *= 4; lv++; } lev[k] = lv; if (lv > top) top = lv;
      const G = grids[lv] || (grids[lv] = new Map()); for (let gx = Math.floor(bb[k * 4] / c); gx <= Math.floor(bb[k * 4 + 2] / c); gx++) for (let gy = Math.floor(bb[k * 4 + 1] / c); gy <= Math.floor(bb[k * 4 + 3] / c); gy++) { const g = cell(gx, gy); let C = G.get(g); if (!C) G.set(g, C = []); C.push(k); } }
    for (let p = 0; p < n; p++) for (let lv = lev[p], c = cs0 * 4 ** lev[p]; lv <= top; lv++, c *= 4) { const G = grids[lv]; if (!G) continue;
      for (let gx = Math.floor(bb[p * 4] / c); gx <= Math.floor(bb[p * 4 + 2] / c); gx++) for (let gy = Math.floor(bb[p * 4 + 1] / c); gy <= Math.floor(bb[p * 4 + 3] / c); gy++) { const C = G.get(cell(gx, gy)); if (!C) continue;
        for (const q of C) { if (q === p || (lv === lev[p] && q < p)) continue;
          if (bb[p * 4] > bb[q * 4 + 2] || bb[q * 4] > bb[p * 4 + 2] || bb[p * 4 + 1] > bb[q * 4 + 3] || bb[q * 4 + 1] > bb[p * 4 + 3]) continue;
          if (Math.floor(Math.max(bb[p * 4], bb[q * 4]) / c) !== gx || Math.floor(Math.max(bb[p * 4 + 1], bb[q * 4 + 1]) / c) !== gy) continue;
          const i = list[p], j = list[q]; if (i !== j) test(Math.min(i, j), Math.max(i, j)); } } }
  }
  if (o.stats) o.stats.same = same;
  if (!fights) return geo;
  // pieces are placed in build order, each once, against the pieces built before it (so nothing chases its own tail). A
  // piece moves out along one direction (the mean of the normals of the faces it fights), by the least amount that leaves
  // each face it fights a hair in front of or behind the other's, keeps it in front of faces it was already in front of
  // and behind faces it was behind: so pieces that overlap in turn alternate between two levels instead of piling up.
  const at = new Map(); for (let k = 0; k < edges.length; k += 5) { const p = start.get(edges[k]) > start.get(edges[k + 1]) ? edges[k] : edges[k + 1]; let L = at.get(p); if (!L) at.set(p, L = []); L.push(k); }
  const order = [...at.keys()].sort((x, y) => start.get(x) - start.get(y)), U = new Map(), M = new Map(), cap = eps * 8, gap = eps * 1.05; let clash = 0;
  const shift = (c, nx, ny, nz) => { const m = M.get(c); if (!m) return 0; const u = U.get(c); return m * (u[0] * nx + u[1] * ny + u[2] * nz); };
  const side = (k, p) => edges[k + 1] === p ? [edges[k], edges[k + 3], edges[k + 4]] : [edges[k + 1], edges[k + 2], -edges[k + 4]]; // [other piece, my face, my gap ahead of it]
  for (const p of order) { const ks = at.get(p), info = []; let any = -1;
    for (const k of ks) { const [q, f, sp] = side(k, p), nx = N[f * 3], ny = N[f * 3 + 1], nz = N[f * 3 + 2], r = sp - shift(q, nx, ny, nz); // where my face is now, ahead of the other's
      const fight = Math.abs(sp) <= tol;
      if ((fight && Math.abs(r) < gap - 1e-9) || (sp > tol && r < eps * 0.5) || (sp < -tol && r > -eps * 0.5)) any = f;
      info.push([f, sp, r]); }
    if (any < 0) continue;
    // out along the faces it fights: the directions they face, each counted once (with the way most of its faces face, else
    // a fixed slant), so that every one of them moves (a block flush on two sides moves out of both)
    const axes = []; for (const [f, sp] of info) { if (Math.abs(sp) > tol) continue; const nx = N[f * 3], ny = N[f * 3 + 1], nz = N[f * 3 + 2];
      let a = null; for (const x of axes) if (Math.abs(x[0] * nx + x[1] * ny + x[2] * nz) > 0.95) { a = x; break; }
      if (!a) { const w = nx * 0.57 + ny * 0.71 + nz * 0.41 < 0 ? -1 : 1; if (axes.length >= 12) continue; axes.push(a = [nx * w, ny * w, nz * w, 0]); }
      a[3] += a[0] * nx + a[1] * ny + a[2] * nz; }
    let ux = 0, uy = 0, uz = 0; for (const a of axes) { const w = a[3] < -1e-6 ? -1 : 1; ux += a[0] * w; uy += a[1] * w; uz += a[2] * w; }
    let l = Math.hypot(ux, uy, uz); if (l < 1e-6) { ux = N[any * 3]; uy = N[any * 3 + 1]; uz = N[any * 3 + 2]; l = 1; } ux /= l; uy /= l; uz /= l;
    let lo = -Infinity, hi = Infinity; const ban = [];
    for (const [f, sp, r] of info) { const d = ux * N[f * 3] + uy * N[f * 3 + 1] + uz * N[f * 3 + 2]; if (Math.abs(d) < 0.05) continue; // moving along u hardly changes this pair
      if (Math.abs(sp) <= tol) { const a = (-gap - r) / d, b = (gap - r) / d; ban.push(Math.min(a, b), Math.max(a, b)); } // r + m d must not lie within a hair of 0
      else { const lim = ((sp > 0 ? eps : -eps) * 0.5 - r) / d; if ((sp > 0) === (d > 0)) lo = Math.max(lo, lim); else hi = Math.min(hi, lim); } } // stay in front of (behind) what it was in front of (behind)
    // the least move that clears every face it fights and keeps every other face on its side: outwards if it can, else
    // the other way; if nothing does both, the faces it fights come first
    const free = c => { for (let b = 0; b < ban.length; b += 2) if (c > ban[b] + 1e-12 && c < ban[b + 1] - 1e-12) return false; return true; };
    const cand = [0, lo, hi]; for (const c of ban) cand.push(c); let m = NaN, neg = NaN;
    for (const c of cand) { if (!isFinite(c) || c < lo - 1e-12 || c > hi + 1e-12 || !free(c)) continue; if (c >= 0) { if (!(m <= c)) m = c; } else if (!(neg >= c)) neg = c; }
    if (isNaN(m)) m = neg;
    if (isNaN(m)) { clash++; m = Infinity; for (const c of [Math.max(0, lo), ...ban]) if (c >= Math.max(0, lo) && c < m && free(c)) m = c; if (!isFinite(m)) m = 0; }
    m = Math.max(-cap, Math.min(cap, m));
    if (Math.abs(m) > 1e-9) { U.set(p, [ux, uy, uz]); M.set(p, m); } }
  if (o.stats) o.stats.clash = clash;
  const off = new Map(); for (const [c, m] of M) { const u = U.get(c); off.set(c, [u[0] * m, u[1] * m, u[2] * m]); }
  const out = new Float32Array(P);
  for (let v = 0; v < V; v++) { const d = off.get(find(v)); if (d) { out[v * 3] += d[0]; out[v * 3 + 1] += d[1]; out[v * 3 + 2] += d[2]; } }
  if (o.stats) o.stats.fights = fights, o.stats.pieces = off.size, o.stats.eps = eps;
  return { ...geo, pos: out };
}

// do triangles i and j (in one plane) overlap by more than a sliver? (a separating-axis test on their 2D projections,
// with the edges shrunk by a hair so that faces which only touch along an edge or at a corner do not count)
const TA = new Float64Array(6), TB = new Float64Array(6); // scratch (no garbage per test)
function overlaps(P, I, i, j, N, A, eps) {
  const ax = Math.abs(N[i * 3]) > 0.6 ? 1 : 0, ay = Math.abs(N[i * 3]) > 0.6 ? 2 : Math.abs(N[i * 3 + 1]) > 0.6 ? 2 : 1;
  const s = Math.min(Math.sqrt(Math.min(A[i], A[j])) * 0.02, eps); // a hair at most: a 15 cm overlap where two road plates meet still counts
  // each triangle projected on the plane and shrunk towards its centroid by s (so shared edges and touching corners separate)
  for (let w = 0; w < 2; w++) { const t = w ? j : i, T = w ? TB : TA;
    for (let e = 0; e < 3; e++) { const v = I[t * 3 + e] * 3; T[e * 2] = P[v + ax]; T[e * 2 + 1] = P[v + ay]; } }
  // boxes apart (by more than the shrink): no overlap
  if (Math.min(TA[0], TA[2], TA[4]) >= Math.max(TB[0], TB[2], TB[4]) - 2 * s || Math.min(TB[0], TB[2], TB[4]) >= Math.max(TA[0], TA[2], TA[4]) - 2 * s ||
      Math.min(TA[1], TA[3], TA[5]) >= Math.max(TB[1], TB[3], TB[5]) - 2 * s || Math.min(TB[1], TB[3], TB[5]) >= Math.max(TA[1], TA[3], TA[5]) - 2 * s) return false;
  for (let w = 0; w < 2; w++) { const T = w ? TB : TA;
    const cx = (T[0] + T[2] + T[4]) / 3, cy = (T[1] + T[3] + T[5]) / 3;
    for (let k = 0; k < 6; k += 2) { const dx = T[k] - cx, dy = T[k + 1] - cy, l = Math.hypot(dx, dy) || 1, f = Math.max(0, l - s) / l; T[k] = cx + dx * f; T[k + 1] = cy + dy * f; } }
  for (let w = 0; w < 2; w++) { const p = w ? TB : TA, q = w ? TA : TB;
    for (let e = 0; e < 3; e++) {
      const e1 = e === 2 ? 0 : e + 1, x0 = p[e * 2], y0 = p[e * 2 + 1], nx = p[e1 * 2 + 1] - y0, ny = x0 - p[e1 * 2];
      let pmin = Infinity, pmax = -Infinity, qmin = Infinity, qmax = -Infinity;
      for (let k = 0; k < 3; k++) { const d1 = p[k * 2] * nx + p[k * 2 + 1] * ny, d2 = q[k * 2] * nx + q[k * 2 + 1] * ny; if (d1 < pmin) pmin = d1; if (d1 > pmax) pmax = d1; if (d2 < qmin) qmin = d2; if (d2 > qmax) qmax = d2; }
      if (pmax <= qmin || qmax <= pmin) return false; } }
  return true;
}

// a 32-bit hash of each corner's paint (colour and material), so the worker need not be sent both
export function paintHash(geo) {
  const V = geo.pos.length / 3, C = geo.col, M = geo.mat, out = new Uint32Array(V), f = new Float32Array(1), u = new Uint32Array(f.buffer);
  for (let v = 0; v < V; v++) { let h = 2166136261;
    for (let c = 0; c < 4; c++) { if (C) { f[0] = C[v * 4 + c]; h = Math.imul(h ^ u[0], 16777619); } if (M) { f[0] = M[v * 4 + c]; h = Math.imul(h ^ u[0], 16777619); } }
    out[v] = h >>> 0; }
  return out;
}

// The same work on a worker thread, so that it costs the start-up nothing: the renderer uploads a model as built and sends
// a copy here; the moved corners come back a moment later and replace the model's positions on the graphics card (the
// corners only move, so nothing else changes). The worker's code is this module's own functions.
export function workerSource() {
  return `const Q = ${Q}; const TA = new Float64Array(6), TB = new Float64Array(6);
${overlaps.toString()}
${separatePass.toString()}
${separateCoplanar.toString().replace(/^export /, '')}
onmessage = e => { const d = e.data, t0 = performance.now(), g = separateCoplanar({ pos: d.pos, idx: d.idx, ph: d.ph, col: d.col, mat: d.mat });
  const moved = g.pos !== d.pos; postMessage({ id: d.id, pos: moved ? g.pos : null, ms: performance.now() - t0 }, moved ? [g.pos.buffer] : []); };`;
}
