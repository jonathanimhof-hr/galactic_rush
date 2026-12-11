// GALACTIC RUSH V13 — the collision library of the Battle Royale arena (src/br/collide.js): sphere contacts and segment
// casts against placed triangle meshes, checked against a brute-force reference over every triangle in world space.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TriMesh, World, meshFromGeo } from '../src/br/collide.js';
import { Geo, QX, QZ } from '../src/render/geo.js';
import { Vec3, Quat, makeRng } from '../src/math.js';

// a "building": boxes, a slanted brace, a cylinder, a sphere and a surface of revolution in unit space
function unitBuilding() {
  const g = new Geo();
  g.mat(0.2, 0.5, 1, 7).at(0, 0.5, 0).box(0.8, 1, 0.8, [1, 1, 1, 0]);
  g.mat(0.6, 0.5, 1, 4).at(0.45, 0.6, 0, QZ(40)).box(0.05, 0.5, 0.06, [1, 1, 1, 0]);
  g.at(-0.3, 1.05, 0.2, QX(-90)).cyl(0.1, 0.08, 0.2, 12, [1, 1, 1, 0]);
  g.at(0.2, 1.1, -0.2).sphere(0.12, 12, 8, [1, 1, 1, 0]);
  g.mat(0.2, 0.5, 1, 6).at(0, 0, 0, QX(-90)).lathe([[0.5, 0], [0.46, 0.1], [0.42, 0.12]], 16, [1, 1, 1, 0]);
  return g.build();
}
const PLACE = [[0, 0, 0, 0, 40, 300, 30], [90, -20, 40, Math.PI / 2, 50, 120, 26], [-70, 10, -60, 0.7, 36, 200, 44], [20, 0, 150, -2.1, 100, 60, 80]];
function scene(skin) {
  const built = unitBuilding(), mesh = meshFromGeo(built, skin ? det => (det === 7 ? 0.31 : det === 6 ? 0.75 : 0) : null), w = new World({ minX: -300, maxX: 300, minZ: -300, maxZ: 300, cell: 50 });
  const tris = [], q = new Quat(), v = new Vec3();
  for (const [x, y, z, yaw, sx, sy, sz] of PLACE) { w.add(mesh, x, y, z, yaw, sx, sy, sz, 'b');
    q.setAxisAngle(0, 1, 0, yaw); // the renderer's transform: scale, turn (quaternion about +Y), move
    for (let t = 0; t < built.idx.length; t += 3) { const tri = []; for (let k = 0; k < 3; k++) { const i = built.idx[t + k] * 3; v.set(built.pos[i] * sx, built.pos[i + 1] * sy, built.pos[i + 2] * sz).applyQuat(q); tri.push(v.x + x, v.y + y, v.z + z); }
      const det = built.mat[built.idx[t] * 4 + 3]; tris.push({ p: tri, skin: skin ? (det === 7 ? 0.31 : det === 6 ? 0.75 : 0) : 0 }); } }
  return { w, tris, mesh };
}
// reference: closest point on a triangle by projecting and clamping (barycentric regions), written independently
function refClosest(p, t) {
  const a = t.slice(0, 3), b = t.slice(3, 6), c = t.slice(6, 9), sub = (u, w) => [u[0] - w[0], u[1] - w[1], u[2] - w[2]], dot = (u, w) => u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
  const seg = (u, w) => { const d = sub(w, u), k = Math.max(0, Math.min(1, dot(sub(p, u), d) / (dot(d, d) || 1))); return [u[0] + d[0] * k, u[1] + d[1] * k, u[2] + d[2] * k]; };
  const ab = sub(b, a), ac = sub(c, a), n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]], nn = dot(n, n);
  const k = dot(sub(p, a), n) / nn, q = [p[0] - n[0] * k, p[1] - n[1] * k, p[2] - n[2] * k];
  const side = (u, w) => { const e = sub(w, u), r = sub(q, u); return dot([e[1] * r[2] - e[2] * r[1], e[2] * r[0] - e[0] * r[2], e[0] * r[1] - e[1] * r[0]], n); };
  let best = null, bd = Infinity;
  const cands = side(a, b) >= 0 && side(b, c) >= 0 && side(c, a) >= 0 ? [q] : [seg(a, b), seg(b, c), seg(c, a)];
  for (const x of cands) { const d = Math.hypot(...sub(p, x)); if (d < bd) { bd = d; best = x; } }
  return bd;
}
function refRay(o, d, tris, tMax) {
  let best = tMax, hit = false;
  for (const { p: t } of tris) { const a = t.slice(0, 3), e1 = [t[3] - a[0], t[4] - a[1], t[5] - a[2]], e2 = [t[6] - a[0], t[7] - a[1], t[8] - a[2]];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-12) continue;
    const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) continue;
    const tt = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det; if (tt >= 0 && tt < best) { best = tt; hit = true; } }
  return hit ? best : -1;
}

test('the tree holds every triangle once and its boxes contain them', () => {
  const { mesh } = scene(false); let seen = 0;
  for (let n = 0; n < mesh.nodes; n++) { const cnt = mesh.count[n]; if (!cnt) continue; seen += cnt;
    for (let t = mesh.start[n]; t < mesh.start[n] + cnt; t++) for (let k = 0; k < 9; k++) { const v = mesh.tri[t * 9 + k], a = k % 3; assert.ok(v >= mesh.bmin[n * 3 + a] - 1e-12 && v <= mesh.bmax[n * 3 + a] + 1e-12); } }
  assert.equal(seen, mesh.n); assert.ok(mesh.n > 300);
});

for (const skin of [false, true]) test(`sphere contacts equal the brute-force reference (${skin ? 'with' : 'without'} facade skins)`, () => {
  const { w, tris } = scene(skin), rng = makeRng(skin ? 5 : 4), out = {}; let touching = 0, free = 0;
  for (let n = 0; n < 6000; n++) {
    const base = PLACE[n % PLACE.length], r = n % 3 === 0 ? 2.2 : rng.range(0.5, 6); let p = [base[0] + rng.range(-70, 70), base[1] + rng.range(-20, base[5] * 1.3), base[2] + rng.range(-70, 70)];
    if (n % 2) { const t = tris[Math.floor(rng() * tris.length)].p, u = rng(), v = rng() * (1 - u), k = rng.range(0, r * 1.6); // every other sample near a surface
      let d = [rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)]; const l = Math.hypot(...d) || 1; d = d.map(x => x / l);
      p = [0, 1, 2].map(a => t[a] + (t[3 + a] - t[a]) * u + (t[6 + a] - t[a]) * v + d[a] * k); }
    let ref = 0; for (const t of tris) { const pen = r + t.skin - refClosest(p, t.p); if (pen > ref) ref = pen; }
    const got = w.contact(p[0], p[1], p[2], r, out);
    if (ref <= 1e-7) { assert.equal(got && out.pen > 1e-7, false, `free sphere reported a contact (${out.pen})`); free++; continue; }
    assert.ok(got, `missed a contact of ${ref.toFixed(3)} m at ${p.map(v => v.toFixed(1))}`); touching++;
    assert.ok(Math.abs(out.pen - ref) < 1e-6, `penetration ${out.pen} vs reference ${ref}`);
    assert.ok(Math.abs(Math.hypot(out.nx, out.ny, out.nz) - 1) < 1e-9, 'unit direction');
    // moving the sphere by the reported amount along the reported direction leaves it touching that surface, not inside it
    const q = [p[0] + out.nx * out.pen, p[1] + out.ny * out.pen, p[2] + out.nz * out.pen], d = Math.hypot(q[0] - out.px, q[1] - out.py, q[2] - out.pz);
    assert.ok(d > r - 1e-6, `pushed sphere is still ${(r - d).toFixed(4)} m inside the contact surface`);
  }
  assert.ok(touching > 800 && free > 800, `${touching} touching, ${free} free`);
});

test('segment casts equal the brute-force reference', () => {
  const { w, tris } = scene(false), rng = makeRng(9); let hits = 0, misses = 0; const out = {};
  for (let n = 0; n < 4000; n++) {
    const o = [rng.range(-280, 280), rng.range(-40, 330), rng.range(-280, 280)], base = PLACE[n % PLACE.length], to = [base[0] + rng.range(-40, 40), base[1] + rng.range(0, base[5]), base[2] + rng.range(-40, 40)];
    let d = n % 5 === 0 ? [rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)] : [to[0] - o[0], to[1] - o[1], to[2] - o[2]]; const l = Math.hypot(...d); d = d.map(v => v / l);
    if (n % 97 === 0) d = [1, 0, 0]; if (n % 101 === 0) d = [0, -1, 0]; if (n % 103 === 0) d = [0, 0, -1];
    const tMax = n % 4 === 0 ? rng.range(5, 120) : 900, ref = refRay(o, d, tris, tMax), got = w.raycast(o[0], o[1], o[2], d[0], d[1], d[2], tMax, out);
    if (ref < 0) { assert.equal(got, -1, `reported a hit at ${got} where the reference has none`); misses++; continue; }
    assert.ok(got >= 0, `missed a hit at ${ref.toFixed(3)} m`); assert.ok(Math.abs(got - ref) < 1e-6 * Math.max(1, ref), `${got} vs ${ref}`); hits++;
    assert.ok(out.nx * d[0] + out.ny * d[1] + out.nz * d[2] <= 1e-9, 'the normal faces the ray');
  }
  assert.ok(hits > 1000 && misses > 300, `${hits} hits, ${misses} misses`);
  assert.equal(w.clear(-280, 400, -280, 280, 400, 280), true); assert.equal(w.clear(0, 100, -200, 0, 100, 200), false);
});

test('a degenerate triangle is dropped and an empty mesh places nothing', () => {
  const m = new TriMesh(new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0, 0, 1, 0]), new Uint32Array([0, 1, 2, 0, 1, 3]));
  assert.equal(m.n, 1);
  const e = new TriMesh(new Float32Array(9), new Uint32Array([0, 1, 2])), w = new World({ minX: 0, maxX: 10, minZ: 0, maxZ: 10 });
  assert.equal(e.n, 0); assert.equal(w.add(e), null); assert.equal(w.contact(1, 1, 1, 5, {}), false); assert.equal(w.raycast(1, 1, 1, 1, 0, 0, 100), -1);
});
