// GALACTIC RUSH V25 — Dune Expanse's slot canyon, the temple carved into the rock, and the gorge (dune.js calls this).
//   the wash and the slot: the canyon's head is a dry wash in the plateau that cuts ever deeper as its floor falls; the
//     slot's walls are flood-carved sandstone (dunekit.js c25rock kind 0), sculpted in long flowing grooves, standing within
//     a metre or two of the corridor's sides; above the corridor they lean in over it and leave only a slit of sky, which
//     wanders from side to side; at the rim they round off onto the plateau. Its floor is sand, drifted up the walls' feet;
//   the court before the temple: the slot opens into a sunlit court walled by cliffs (kind 4), with a seated colossus in an
//     alcove on either side; across its end the temple's facade, carved out of the cliff: a portico of columns,
//     entablature and pediment, an upper storey of niches with statues,
//     stepped merlons; the rock rises above it to the massif's top;
//   the temple: the portico, the great hall (pilasters and niches with statues in its walls, a coffered ceiling on beams and
//     two rows of columns, light wells drilled through the rock along the sun's path so that its light falls into the hall),
//     the apse closing in toward the sanctuary, the ambulatory round the sanctuary (its inner side a colonnade, through which
//     the god sits in the dark, lit by one shaft of sun from an oculus over its face), the passage out the back, cut along a
//     natural fissure that still lets in a strip of sky; above all of it the rock of the massif (a lid of ground over the
//     temple, holed where the light wells and the oculus come out);
//   the gorge: its walls weathered cliffs streaked with desert varnish, its mouth the massif's cliff onto the dunes.
// Nothing of it enters the corridor but the obstacles (tests/v25-dune-audit.mjs): every wall stands at least 0.35 m
// beyond the corridor's sides, every roof at least 0.6 m above its top, every floor just under its floor.
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo } from '../geo.js';
import { fbm2 } from './v9kit.js';
import { K25, TEMPLE } from './dunekit.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const v3 = (x, y, z) => new Vec3(x, y, z);
const UP = v3(0, 1, 0);
export const SLOT = Object.freeze({ MIN: 0.35, ROOF: 0.6, SLIT: 1.4, LIP: 44 }); // the walls' least gap beyond the corridor's sides, the roofs' above its top; the slit's least half-width; how far the rim's lip reaches onto the plateau

export function buildDuneSlot(gfx, t, W, items) {
  const { at, tagOf } = W, N = t.N, rng = makeRng(t.def.seed * 97 + 25), R = () => rng();
  const rock = new Geo(), carved = new Geo(), sand = new Geo(), wood = new Geo(), beams = new Geo();
  const tagIs = (i, ...tags) => tags.includes(tagOf[t.wrapIdx(i)]);
  // a point of sample i: lat across the corridor, up metres from its floor along the corridor's own up (so a row of points
  // stays in the sample's cross-section: where the floor pitches, as down the dry falls, the walls lean with it a little)
  const FP = (i, lat, up = 0) => { const p = t.pos[i], B = t.bin[i], Nn = t.nrm[i], h = t.h[i]; return v3(p.x + B.x * lat + Nn.x * (up - h), p.y + B.y * lat + Nn.y * (up - h), p.z + B.z * lat + Nn.z * (up - h)); };
  const natural = (x, z) => W.natural(x, z);
  const n1 = (a, b, s) => fbm2(a, b, s, 3); // 0..1
  const M = (g, encl, sky, kind, seed = 0) => { g.M = [clamp(encl, 0, 1), clamp(sky, 0, 1), kind, seed]; };
  const inner = i => Math.sign(t.kLat[i]) || 1; // the inside of a bend
  // the corridor's half-width and half-height at a sample and its two neighbours, the larger: a wall between two rows of
  // sample points clears both rows' corridors where the corridor's size changes fast
  const wE = i => Math.max(t.w[t.wrapIdx(i - 1)], t.w[i], t.w[t.wrapIdx(i + 1)]), hE = i => Math.max(t.h[t.wrapIdx(i - 1)], t.h[i], t.h[t.wrapIdx(i + 1)]);
  const stats = { rows: 0, beams: 0, statues: 0, wells: 0 };

  // ---------------------------------------------------------------- a wall from rows of points (each row from the floor up),
  // smooth-shaded, facing the corridor (side s: +1 right of the corridor, -1 left)
  function wallStrip(g, rows, s, rowIds, mats, col = [1, 1, 1, 1]) {
    const nr = rows.length, nv = rows[0].length, ids = [];
    for (let a = 0; a < nr; a++) { const row = rows[a], i = rowIds[a], B = t.bin[i], idr = [];
      for (let k = 0; k < nv; k++) {
        const pa = rows[Math.max(0, a - 1)][k], pb = rows[Math.min(nr - 1, a + 1)][k], pc = row[Math.max(0, k - 1)], pd = row[Math.min(nv - 1, k + 1)];
        const du = v3(pb.x - pa.x, pb.y - pa.y, pb.z - pa.z), dv = v3(pd.x - pc.x, pd.y - pc.y, pd.z - pc.z), n = new Vec3().crossVectors(du, dv);
        if (n.len() < 1e-9) n.set(-B.x * s, 0, -B.z * s); n.normalize(); if (n.x * B.x * s + n.y * B.y * s + n.z * B.z * s > 0) n.scale(-1); // toward the corridor (toward -s)
        const m = mats[a][k]; g.M = m; idr.push(g.raw(row[k], n, col)); }
      ids.push(idr); }
    for (let a = 0; a < nr - 1; a++) for (let k = 0; k < nv - 1; k++) { const p = ids[a][k], q = ids[a + 1][k], r = ids[a + 1][k + 1], u = ids[a][k + 1];
      if (s > 0) rock === g ? g.quad(p, u, r, q) : g.quad(p, u, r, q); else g.quad(p, q, r, u); }
  }
  // a flat floor strip from lat a to lat b at sample rows (sand drifted up beyond the corridor's sides)
  function floorStrip(g, rowIds, edges, kindOf, drift = 1.2) {
    const ids = [];
    for (let a = 0; a < rowIds.length; a++) { const i = rowIds[a], [la, lb] = edges[a], w = Math.min(wE(i), -la - 0.05, lb - 0.05), idr = [], [kind, encl, sky] = kindOf(i);
      const sag = Math.min(1.2, 40 * Math.max(Math.abs(t.kVert[t.wrapIdx(i - 1)]), Math.abs(t.kVert[i]), Math.abs(t.kVert[t.wrapIdx(i + 1)]))); // where the floor bends up or down, a chord between two rows would rise over it: lower
      for (let k = 0; k <= 8; k++) { const lat = k === 0 ? la : k === 8 ? lb : -w + 2 * w * (k - 1) / 6, out = Math.max(0, Math.abs(lat) - w), up = -0.22 - sag + Math.min(drift, out * 0.55);
        M(g, encl, sky, kind, 1); idr.push(g.raw(FP(i, lat, up), t.nrm[i], [0.95, 0.72, 0.5, 1])); }
      ids.push(idr); }
    for (let a = 0; a < rowIds.length - 1; a++) for (let k = 0; k < 8; k++) g.quad(ids[a][k], ids[a][k + 1], ids[a + 1][k + 1], ids[a + 1][k]);
  }

  // ---------------------------------------------------------------- the canyon's walls by section (wash, slot, court, passage, gorge)
  // style per sample: 0 slot (flood-carved, closing over the corridor), 1 cliff (the court, the gorge), 2 the passage (carved
  // up to the corridor's top, a natural fissure above)
  const styleOf = i => tagIs(i, 'plaza', 'gorge') ? 1 : tagIs(i, 'passage') ? 2 : 0;
  function profile(i, depth) { // laterals of the left and right walls at heights ys (from the floor), and per-vertex materials
    const w = wE(i), h = hE(i), box = 2 * h + 1.6 + (t.h[i] - h) * 0, st = styleOf(i), wash = tagIs(i, 'wash'), NV = 30, ys = [];
    const top = Math.max(depth, 1.6);
    for (let k = 0; k <= NV; k++) ys.push(-2.5 + (top + 2.5) * Math.pow(k / NV, 1.12));
    // the slot narrows where it is deepest; the slit wanders from side to side
    const slitH = SLOT.SLIT + 3.2 * n1(i * 0.031, 3.7, 41) + (st === 2 ? -0.6 : 0), mea = (n1(i * 0.018, 9.1, 43) - 0.5) * 7;
    const ph = 6 * n1(i * 0.012, 1.3, 45), lam = 5.5 + 3 * n1(i * 0.02, 5.5, 47);
    const L = [], Rr = [];
    for (const s of [-1, 1]) {
      const base = st === 1 ? 1.4 + 4.5 * n1(i * 0.035 + s * 3.1, 0.4, 51) : wash ? 1.5 + 4 * n1(i * 0.05 + s * 2, 0.7, 53) : st === 2 ? 0.45 + 0.3 * n1(i * 0.08, s, 55) : 0.45 + 1.7 * n1(i * 0.05 + s * 3.1, 0.2, 57);
      const amp = st === 1 ? 0.6 : st === 2 ? 0.25 : wash ? 0.8 : 1.25 * (0.6 + 0.8 * n1(i * 0.04, s * 5 + 1, 59));
      const lean0 = st === 1 || wash ? 0 : (w + base) - slitH + s * mea, over = depth > box + 6 && lean0 > 0;
      const arr = s < 0 ? L : Rr;
      for (const y of ys) {
        let g = base + amp * (0.5 + 0.5 * Math.sin(y * 6.283 / lam + ph + s * 1.7)) + 0.7 * (fbm2(i * 0.09 + s * 11, y * 0.17, 61 + (s > 0 ? 1 : 0), 3) - 0.5);
        if (st === 1) g += Math.max(0, y) * 0.05 + 1.6 * Math.floor(Math.max(0, y) / 9 + n1(i * 0.07, s, 63)) * 0.25; // the cliffs lean back in ledges
        let lat = w + Math.max(g, y < box ? SLOT.MIN : -1e9);
        if (over && y > box) { const e = smooth(box, box + Math.max(6, 0.42 * (depth - box)), y) * (1 - 0.75 * smooth(depth * 0.84, depth + 0.5, y)); lat = Math.max(lat - lean0 * e, slitH * 0.45 - s * mea); }
        if (y < box) lat = Math.max(lat, w + SLOT.MIN);
        arr.push(lat); }
    }
    // the slit: never narrower than 2 x slitH x 0.45 at any height above the corridor (the two walls never cross)
    for (let k = 0; k < ys.length; k++) if (ys[k] > box) { const c = (Rr[k] - L[k]) / 2, gap = -L[k] + Rr[k] * 0 + 0; void c; void gap;
      const lft = -L[k], rgt = Rr[k]; if (rgt - lft < 2 * slitH * 0.45) { const mid = (rgt + lft) / 2; L[k] = -(mid - slitH * 0.45); Rr[k] = mid + slitH * 0.45; } }
    return { ys, L, R: Rr, box, st };
  }
  // how much sky a point at height y of a profile sees: the narrowest opening above it over the height still to climb
  function skyOf(pr, k, depth) { let open = 1e9; for (let j = k; j < pr.ys.length; j++) open = Math.min(open, pr.R[j] + pr.L[j]); const climb = Math.max(0.5, depth - pr.ys[k] + 1.5); return clamp(open / climb * 0.9, 0.03, 1); }

  function buildRun(ids) {
    if (ids.length < 2) return;
    const sideRows = { '-1': [], '1': [] }, sideMats = { '-1': [], '1': [] }, sideCarved = { '-1': [], '1': [] }, edges = [], kinds = [];
    for (const i of ids) {
      const w = t.w[i], f0 = FP(i, 0, 0), outL = FP(i, -(w + 30), 0), outR = FP(i, w + 30, 0);
      const depth = Math.max(0, Math.min(natural(outL.x, outL.z), natural(outR.x, outR.z)) - f0.y), pr = profile(i, depth);
      for (const s of [-1, 1]) { const lat = s < 0 ? pr.L : pr.R, row = [], mats = [], carvedRow = [];
        for (let k = 0; k < pr.ys.length; k++) { const y = pr.ys[k], l = lat[k], sky = skyOf(pr, k, depth), encl = smooth(2, 16, depth - y) * (1 - smooth(18, 60, (pr.L[pr.ys.length - 1] + pr.R[pr.ys.length - 1])));
          row.push(FP(i, s * l, y)); const kind = pr.st === 1 ? K25.cliff : pr.st === 2 && y < pr.box ? K25.carved : K25.slot; mats.push([encl, sky, kind, 0.3 + (s > 0 ? 0.4 : 0)]); carvedRow.push(kind); }
        // the rim's lip: from the wall's top back across the plateau, on its natural surface
        const tl = lat[lat.length - 1], topY = pr.ys[pr.ys.length - 1];
        for (const [d, dy] of [[3, 0.6], [10, 0.4], [SLOT.LIP - tl, -0.4]]) { const q = FP(i, s * (Math.max(tl, w + 2) + d), 0); q.y = Math.max(natural(q.x, q.z) + dy, f0.y + topY - 0.2); row.push(q); mats.push([0, 1, K25.cliff, 0.5]); }
        sideRows[s].push(row); sideMats[s].push(mats); }
      edges.push([-pr.L[2], pr.R[2]]); kinds.push(pr.st); stats.rows++;
    }
    for (const s of [-1, 1]) wallStrip(rock, sideRows[s], s, ids, sideMats[s]);
    floorStrip(sand, ids, edges, i => [styleOf(i) === 2 ? K25.paving : K25.sand, tagIs(i, 'plaza', 'gorge') ? 0.2 : 0.8, tagIs(i, 'plaza', 'gorge') ? 0.8 : 0.25]);
  }
  const runOf = tags => { const s = new Set(); for (const tg of tags) for (const i of at(tg)) s.add(i); return [...s].sort((a, b) => a - b); };
  const run1 = runOf(['wash', 'slot', 'pouroff', 'plaza']), run2 = runOf(['passage', 'gorge']);
  // one sample past each end, so the walls meet what comes next
  run1.unshift(t.wrapIdx(run1[0] - 1)); run2.push(t.wrapIdx(run2[run2.length - 1] + 1)); run2.unshift(t.wrapIdx(run2[0] - 1));
  buildRun(run1); buildRun(run2);

  // ---------------------------------------------------------------- shafts of sun down the slot: where a ray from the floor toward
  // the sun gets out between the walls (traced against the slot's own wall rows), a beam of dusty light stands along it
  const SUN = W.sun;
  const beamAlong = (a, b, rad, col) => { // a: the opening (top), b: where the light lands; colour alpha 0 at a .. 1 at b
    const d = new Vec3().subVectors(b, a), L = d.len(); d.scale(1 / L); const u = Math.abs(d.y) > 0.9 ? v3(1, 0, 0) : UP, x = new Vec3().crossVectors(u, d).normalize(), y = new Vec3().crossVectors(d, x);
    const seg = 10, ring = (c, f, r) => { const out = []; for (let k = 0; k <= seg; k++) { const an = k / seg * 6.283, n = x.clone().scale(Math.cos(an)).addScaled(y, Math.sin(an)); out.push(beams.raw(c.clone().addScaled(n, r), n, [...col, f])); } return out; };
    const r0 = ring(a, 0, rad * 0.85), r1 = ring(a.clone().addScaled(d, L * 0.5), 0.5, rad), r2 = ring(b, 1, rad * 1.12);
    for (const [p, q] of [[r0, r1], [r1, r2]]) for (let k = 0; k < seg; k++) beams.quad(p[k], p[k + 1], q[k + 1], q[k]); stats.beams++; };
  { const slotIds = runOf(['slot', 'pouroff']);
    for (let n = 0; n < slotIds.length; n += 3) { const i = slotIds[n], w = t.w[i], f0 = FP(i, 0, 0), outL = FP(i, -(w + 30), 0), depth = natural(outL.x, outL.z) - f0.y; if (depth < 2 * t.h[i] + 10) continue;
      // march up the ray: at each height find the sample nearest the ray's point and test it against that row's profile
      let ok = true, top = null;
      for (let y = 2; y < depth + 4; y += 1.5) { const q = f0.clone().addScaled(SUN, y / SUN.y), loc = {}; t.locate(q, i, loc, 30); const j = loc.i; if (!tagIs(j, 'slot', 'pouroff', 'wash', 'plaza')) { ok = false; break; }
        const fj = FP(j, 0, 0), dj = natural(FP(j, -(t.w[j] + 30), 0).x, FP(j, -(t.w[j] + 30), 0).z) - fj.y, pr = profile(j, dj), yy = q.y - fj.y; if (yy > dj + 1) { top = q; break; }
        let k = 0; while (k < pr.ys.length - 1 && pr.ys[k + 1] < yy) k++; const lat = loc.x; if (lat < -pr.L[k] + 0.3 || lat > pr.R[k] - 0.3) { ok = false; break; } }
      if (ok && top && R() < 0.8) beamAlong(top, FP(i, 0, -0.1), 1.6 + R() * 1.4, [1, 0.86, 0.62]); } }

  // ---------------------------------------------------------------- the temple
  const ip = at('portal'), ih = at('hall'), ia = at('apse'), isn = at('sanctum'), ips = at('passage');
  const iF = ip[0], wF = t.w[iF], hF = t.h[iF], fF = FP(iF, 0, 0), TF = v3(t.tan[iF].x, 0, t.tan[iF].z).normalize(), BF = v3(t.bin[iF].x, 0, t.bin[iF].z).normalize();
  // a frame at the facade: x across (the corridor's right), y up, z into the rock
  const qF = new Quat().fromBasis(BF.clone().scale(-1), UP.clone(), TF.clone()); // (x to the corridor's left: a right-handed frame)
  const LF = (x, y, z) => fF.clone().addScaled(BF, x).addScaled(UP, y).addScaled(TF, z); // x across (the corridor's right), y up, z into the rock
  const STONE = [1, 1, 1, 1], SHADE = [0.78, 0.74, 0.72, 1];
  const boxF = (g, x, y, z, sx, sy, sz, col = STONE, q = qF) => { const c = LF(x, y, z); g.at(c.x, c.y, c.z, q).box(sx, sy, sz, col); };
  const cylY = (g, c, r0, r1, len, seg, col = STONE) => { g.at(c.x, c.y + len / 2, c.z, new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2)).cyl(r0, r1, len, seg, col, true); };
  const OPEN_X = wF + 0.45, OPEN_Y = 2 * hF + 1.6; // the portico's opening: the corridor and its margins
  { const topF = Math.max(OPEN_Y + 30, natural(LF(0, 0, 8).x, LF(0, 0, 8).z) - fF.y), XW = 70;
    M(carved, 0.25, 0.75, K25.carved, 0.2);
    // the rock face round the opening (in the facade's plane, z = 0) and the face above it up to the massif's top
    const face = (x0, x1, y0, y1, z = 0) => boxF(carved, (x0 + x1) / 2, (y0 + y1) / 2, z + 1.5, x1 - x0, y1 - y0, 3);
    face(-XW, -OPEN_X, -3, topF + 2); face(OPEN_X, XW, -3, topF + 2); face(-OPEN_X, OPEN_X, OPEN_Y, topF + 2);
    // the stylobate's steps beside the portico (never across it: the corridor runs there)
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) boxF(carved, s * (OPEN_X + 20), 0.5 * k, -1.2 - (2 - k) * 1.1, 40, 0.5 + 0.0, 1.1 + (2 - k) * 2.2);
    // the portico's columns, engaged in the facade on either side of the opening
    for (const s of [-1, 1]) { const c = LF(s * (OPEN_X + 2.7), -1, -1.4); cylY(carved, c, 2.6, 2.4, OPEN_Y + 0.6, 24); boxF(carved, s * (OPEN_X + 3.3), 0.9, -1.4, 6.4, 1.8, 6.4); // shaft and base (its inner face clear of the corridor)
      boxF(carved, s * (OPEN_X + 2.7), OPEN_Y + 0.9, -1.4, 6.6, 2.2, 6.6); }
    // pilasters and niches with statues across the side bays
    for (const s of [-1, 1]) for (const x of [OPEN_X + 14, OPEN_X + 30]) { boxF(carved, s * x, OPEN_Y / 2, -0.8, 3.2, OPEN_Y, 1.6); }
    const statue = (g, c, q, hgt, col = STONE) => { // a robed figure standing on a plinth, arms at its sides, a headdress
      const L = (x, y, z) => v3(x, y, z).applyQuat(q).add(c); const s = hgt / 10;
      g.atV(L(0, 0.6 * s, 0), q).box(3.4 * s, 1.2 * s, 3 * s, col);
      g.atV(L(0, 4.6 * s, 0), q.clone().multiply(new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2))).cyl(1.45 * s, 0.95 * s, 6.8 * s, 14, col, true);
      g.atV(L(0, 8.1 * s, 0), q).box(2.6 * s, 1.1 * s, 1.5 * s, col);
      g.atV(L(0, 9.1 * s, 0.1 * s), q).sphere(0.72 * s, 12, 9, col); g.atV(L(0, 9.7 * s, -0.15 * s), q).box(1.7 * s, 1.2 * s, 1.5 * s, col);
      for (const sx of [-1, 1]) g.atV(L(sx * 1.45 * s, 5.8 * s, 0.1 * s), q.clone().multiply(new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2 + 0.05))).cyl(0.42 * s, 0.36 * s, 4.4 * s, 8, col, true);
      stats.statues++; };
    for (const s of [-1, 1]) for (const x of [OPEN_X + 7, OPEN_X + 22]) { boxF(carved, s * x, 9.5, 0.6, 8.6, 19, 1.4, SHADE); statue(carved, LF(s * x, 1.6, -0.4), qF.clone().multiply(new Quat().setAxisAngle(0, 1, 0, Math.PI)), 15); }
    // entablature, frieze, cornice, pediment
    boxF(carved, 0, OPEN_Y + 2.6, -1.6, 2 * (OPEN_X + 6), 3.2, 3.4); boxF(carved, 0, OPEN_Y + 5.4, -1.3, 2 * (OPEN_X + 5.5), 2.4, 2.8, SHADE); boxF(carved, 0, OPEN_Y + 7.2, -2.1, 2 * (OPEN_X + 7.5), 1.2, 4.4);
    for (let k = -8; k <= 8; k++) boxF(carved, k * (OPEN_X + 5) / 8.5, OPEN_Y + 5.4, -2.85, 1.2, 2.2, 0.4); // triglyphs
    { const py0 = OPEN_Y + 7.8, ph = 12, half = OPEN_X + 7; for (let k = 0; k < 12; k++) { const y = py0 + ph * (k + 0.5) / 12, wd = 2 * half * (1 - (k + 0.5) / 12); boxF(carved, 0, y, -1.8, wd, ph / 12 + 0.02, 2.6); } // the pediment, stepped fine
      for (const s of [-1, 1]) { const q = qF.clone().multiply(new Quat().setAxisAngle(0, 0, 1, s * -Math.atan2(ph, half))), c = LF(s * half / 2, py0 + ph / 2 + 0.6, -2.6); carved.at(c.x, c.y, c.z, q).box(Math.hypot(half, ph) + 1, 1.1, 1.6, STONE); } // its raking cornices
      statue(carved, LF(0, py0 + ph + 0.6, -1.6), qF.clone().multiply(new Quat().setAxisAngle(0, 1, 0, Math.PI)), 9); }
    // the upper storey: three tall niches with statues between engaged columns, a cornice, stepped merlons
    { const y0 = OPEN_Y + 22; for (let k = -1; k <= 1; k++) { boxF(carved, k * 16, y0 + 9, 0.8, 9.4, 18, 1.6, SHADE); statue(carved, LF(k * 16, y0 + 0.4, -0.2), qF.clone().multiply(new Quat().setAxisAngle(0, 1, 0, Math.PI)), 16); }
      for (const x of [-24, -8, 8, 24]) { cylY(carved, LF(x, y0 - 1, -1.2), 1.5, 1.35, 20, 16); boxF(carved, x, y0 + 19.6, -1.2, 3.8, 1.4, 3.8); }
      boxF(carved, 0, y0 + 21, -1.6, 62, 1.8, 3.4); for (let k = -7; k <= 7; k++) for (let st = 0; st < 3; st++) boxF(carved, k * 4.3, y0 + 22.4 + st * 1.1, -1.2 + st * 0.3, 2.9 - st * 0.8, 1.1, 2.2); }
    // the portico's deck: its roof (coffered) and its walls, carried on into the hall
  }
  // ---------------------------------------------------------------- the temple's rooms (portico, hall, apse): walls exactly along the
  // corridor's sides (pilasters and niches cut back from them), a ceiling on beams just over its top, paved floor
  const hallIds = [...ip, ...ih, ...ia], ceilOf = i => 2 * t.h[i] + 1.4;
  { const rowsW = { '-1': [], '1': [] }, matsW = { '-1': [], '1': [] }, rowsC = [], matsC = [], ids = [t.wrapIdx(hallIds[0] - 0), ...hallIds.slice(1), t.wrapIdx(hallIds[hallIds.length - 1] + 1)];
    for (const i of ids) { const w = t.w[i], cy = ceilOf(i);
      for (const s of [-1, 1]) { const row = [], mats = []; for (const y of [-2.5, 2, 8, 14, 20, cy - 1, cy, cy + 0.01]) { row.push(FP(i, s * (w + 1.25), Math.min(y, cy))); mats.push([0.92, 0.12, K25.carved, 0.6]); } rowsW[s].push(row); matsW[s].push(mats); }
      const crow = [], cm = []; for (let k = 0; k <= 8; k++) { const lat = -(w + 1.25) + 2 * (w + 1.25) * k / 8; crow.push(FP(i, lat, cy + 2.6)); cm.push([0.95, 0.08, K25.carved, 0.7]); } rowsC.push(crow); matsC.push(cm); }
    for (const s of [-1, 1]) wallStrip(carved, rowsW[s], s, ids, matsW[s]);
    // the ceiling between the beams (2.6 m over their bottom): faces down
    { const nr = rowsC.length, idg = []; for (let a = 0; a < nr; a++) { const idr = []; for (let k = 0; k <= 8; k++) { carved.M = matsC[a][k]; idr.push(carved.raw(rowsC[a][k], v3(0, -1, 0), STONE)); } idg.push(idr); }
      for (let a = 0; a < nr - 1; a++) for (let k = 0; k < 8; k++) carved.quad(idg[a][k], idg[a + 1][k], idg[a + 1][k + 1], idg[a][k + 1]); }
    floorStrip(sand, ids, ids.map(i => [-(t.w[i] + 1.25), t.w[i] + 1.25]), () => [K25.paving, 0.9, 0.12], 0);
    // beams across the ceiling every 8 m (their bottom 0.6 m over the corridor's top), pilasters and niches along the walls
    for (let n = 0; n < hallIds.length; n += 2) { const i = hallIds[n], w = t.w[i], cy = ceilOf(i), q = new Quat().fromBasis(t.bin[i].clone().scale(-1), t.nrm[i].clone(), t.tan[i].clone());
      const c = FP(i, 0, cy + 1.3); M(carved, 0.95, 0.08, K25.carved, 0.55); carved.at(c.x, c.y, c.z, q).box(2 * (w + 1.3), 2.6, 1.6, SHADE);
      if (n % 4 === 0) for (const s of [-1, 1]) { const pc = FP(i, s * (w + 0.85), cy / 2 - 1.2); carved.at(pc.x, pc.y, pc.z, q).box(1.0, cy + 2.6, 2.4, STONE); // a pilaster, its face 0.35 m beyond the corridor's side
        const cap = FP(i, s * (w + 0.75), cy - 0.2); carved.at(cap.x, cap.y, cap.z, q).box(1.2, 1.2, 3.2, SHADE); } }
    // niches with statues in the hall's walls, between the pilasters: recesses behind the wall (the wall is cut away there)
    for (let n = 2; n < ih.length - 2; n += 8) { const i = ih[n], w = t.w[i], q = new Quat().fromBasis(t.bin[i].clone().scale(-1), t.nrm[i].clone(), t.tan[i].clone());
      for (const s of [-1, 1]) { const back = FP(i, s * (w + 3.4), 9); M(carved, 0.95, 0.06, K25.carved, 0.4); carved.at(back.x, back.y, back.z, q).box(0.6, 20, 6, SHADE);
        const fr = FP(i, s * (w + 1.0), 19.6); carved.at(fr.x, fr.y, fr.z, q).box(0.6, 1.2, 7.4, STONE);
        const qs = new Quat().fromBasis(t.tan[i].clone().scale(-s), t.nrm[i].clone(), t.bin[i].clone().scale(-s)); statue(carved, FP(i, s * (w + 2.6), -0.2), qs, 16); } }
  }
  function statue(g, c, q, hgt) { const L = (x, y, z) => v3(x, y, z).applyQuat(q).add(c), s = hgt / 10, col = STONE;
    g.atV(L(0, 0.6 * s, 0), q).box(3.0 * s, 1.2 * s, 2.6 * s, col);
    g.atV(L(0, 4.6 * s, 0), q.clone().multiply(new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2))).cyl(1.3 * s, 0.85 * s, 6.8 * s, 14, col, true);
    g.atV(L(0, 8.1 * s, 0), q).box(2.4 * s, 1.1 * s, 1.4 * s, col); g.atV(L(0, 9.1 * s, 0.1 * s), q).sphere(0.68 * s, 12, 9, col);
    for (const sx of [-1, 1]) g.atV(L(sx * 1.3 * s, 5.8 * s, 0.1 * s), q.clone().multiply(new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2))).cyl(0.38 * s, 0.33 * s, 4.4 * s, 8, col, true);
    stats.statues++; }

  // ---------------------------------------------------------------- light wells through the rock over the hall, drilled along the sun's
  // path: each opens in the ceiling over the corridor's middle and comes out on the massif's top; the sun shines down it
  const wells = [];
  for (const f of [0.14, 0.38, 0.62, 0.86]) { const i = ih[Math.floor(f * ih.length)], cy = ceilOf(i), o = FP(i, 0, cy + 2.7);
    const topY = natural(o.x, o.z) + 2, len = (topY - o.y) / SUN.y, outP = o.clone().addScaled(SUN, len); wells.push({ i, o, top: outP, r: 2.6 });
    // the well's lining: a square tube along the sun's direction
    const d = SUN.clone(), x = new Vec3().crossVectors(UP, d).normalize(), y = new Vec3().crossVectors(d, x), hw = 2.7;
    M(carved, 0.9, 0.5, K25.carved, 0.9);
    for (let s = 0; s < 4; s++) { const a = s * Math.PI / 2, nx = x.clone().scale(Math.cos(a)).addScaled(y, Math.sin(a)), tx = x.clone().scale(-Math.sin(a)).addScaled(y, Math.cos(a));
      const c0 = o.clone().addScaled(nx, hw), c1 = outP.clone().addScaled(nx, hw), n = nx.clone().scale(-1);
      const p0 = carved.raw(c0.clone().addScaled(tx, -hw), n, STONE), p1 = carved.raw(c0.clone().addScaled(tx, hw), n, STONE), p2 = carved.raw(c1.clone().addScaled(tx, hw), n, STONE), p3 = carved.raw(c1.clone().addScaled(tx, -hw), n, STONE);
      carved.quad(p0, p1, p2, p3); carved.quad(p0, p3, p2, p1); }
    // the beam: from the opening down the sun's path to the floor (or the wall it meets first)
    let k = (o.y - FP(i, 0, 0).y) / SUN.y, end = o.clone().addScaled(SUN, -k); const loc = {}; t.locate(end, i, loc, 40);
    if (Math.abs(loc.x) > t.w[loc.i] + 1) { const lim = t.w[loc.i] + 1.1; k *= clamp(lim / Math.abs(loc.x), 0.2, 1); end = o.clone().addScaled(SUN, -k); }
    beamAlong(o.clone().addScaled(SUN, 6), end, 2.4, [1, 0.88, 0.66]); stats.wells++; }

  // ---------------------------------------------------------------- the ambulatory round the sanctuary, the sanctuary and its god
  const sIn = inner(isn[Math.floor(isn.length / 2)]), ctr = (() => { const i = isn[Math.floor(isn.length / 2)]; return FP(i, sIn * 85, 0); })();
  { const rowsO = [], matsO = [], rowsI = [], matsI = [], rowsC = [], matsC = [], ids = [t.wrapIdx(isn[0] - 1), ...isn, t.wrapIdx(isn[isn.length - 1] + 1)];
    for (const i of ids) { const w = t.w[i], cy = ceilOf(i), so = -sIn, row = [], mats = [];
      for (const y of [-2.5, 3, 9, 15, 21, cy, cy + 0.01]) { row.push(FP(i, so * (w + 1.25), Math.min(y, cy))); mats.push([0.95, 0.1, K25.carved, 0.62]); } rowsO.push(row); matsO.push(mats);
      const ri = [], mi = []; for (const y of [cy - 2, cy, cy + 0.01]) { ri.push(FP(i, sIn * (w + 1.25), y)); mi.push([0.95, 0.1, K25.carved, 0.62]); } rowsI.push(ri); matsI.push(mi); // the lintel over the inner colonnade
      const crow = [], cm = []; for (let k = 0; k <= 6; k++) { const lat = -(w + 1.25) + 2 * (w + 1.25) * k / 6; crow.push(FP(i, lat, cy + 1.6)); cm.push([0.97, 0.06, K25.carved, 0.7]); } rowsC.push(crow); matsC.push(cm); }
    wallStrip(carved, rowsO, -sIn, ids, matsO); wallStrip(carved, rowsI, sIn, ids, matsI);
    { const nr = rowsC.length, idg = []; for (let a = 0; a < nr; a++) { const idr = []; for (let k = 0; k <= 6; k++) { carved.M = matsC[a][k]; idr.push(carved.raw(rowsC[a][k], v3(0, -1, 0), STONE)); } idg.push(idr); }
      for (let a = 0; a < nr - 1; a++) for (let k = 0; k < 6; k++) carved.quad(idg[a][k], idg[a + 1][k], idg[a + 1][k + 1], idg[a][k + 1]); }
    floorStrip(sand, ids, ids.map(i => [-(t.w[i] + 1.25), t.w[i] + 1.25]), () => [K25.paving, 0.95, 0.06], 0);
    // the inner colonnade: square pillars every three samples, standing just beyond the corridor's inner side
    for (let n = 1; n < isn.length; n += 3) { const i = isn[n], w = t.w[i], cy = ceilOf(i), c = FP(i, sIn * (w + 2.1), cy / 2 - 1.2), q = new Quat().fromBasis(t.bin[i].clone().scale(-1), t.nrm[i].clone(), t.tan[i].clone());
      M(carved, 0.95, 0.1, K25.carved, 0.5); carved.at(c.x, c.y, c.z, q).box(1.6, cy + 2.6, 1.8, STONE); }
    // niches in the outer wall
    for (let n = 4; n < isn.length - 3; n += 7) { const i = isn[n], w = t.w[i], q = new Quat().fromBasis(t.bin[i].clone().scale(-1), t.nrm[i].clone(), t.tan[i].clone()), so = -sIn;
      const back = FP(i, so * (w + 3.2), 8); M(carved, 0.97, 0.05, K25.carved, 0.4); carved.at(back.x, back.y, back.z, q).box(0.6, 16, 5, SHADE);
      statue(carved, FP(i, so * (w + 2.5), -0.2), new Quat().fromBasis(t.tan[i].clone().scale(-so), t.nrm[i].clone(), t.bin[i].clone().scale(-so)), 13); }
    // the sanctuary: a round hall inside the ambulatory's colonnade, its roof on a ring of columns, the god enthroned in the middle
    const Rin = 85 - 15 - 3.2, cyS = ceilOf(isn[0]) + 4, flY = ctr.y;
    M(carved, 0.97, 0.05, K25.paving, 0.3); carved.at(ctr.x, flY - 0.3, ctr.z, new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2)).cyl(Rin, Rin, 0.4, 48, STONE, true);
    M(carved, 0.97, 0.05, K25.carved, 0.6); carved.at(ctr.x, flY + cyS + 1.5, ctr.z, new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2)).lathe([[Rin + 2, 0], [10, 0.01], [7.5, 3]], 48, STONE, 1, 1);
    for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283, c = v3(ctr.x + Math.cos(a) * 36, flY - 0.2, ctr.z + Math.sin(a) * 36); cylY(carved, c, 2.2, 2.0, cyS + 1.6, 16); }
    // the god: seated on a throne, hands on its knees; the oculus over it is cut along the sun's path, so the sun falls on its face
    const gq = (() => { const toward = v3(FP(isn[Math.floor(isn.length / 2)], 0, 0).x - ctr.x, 0, FP(isn[Math.floor(isn.length / 2)], 0, 0).z - ctr.z).normalize(); return new Quat().fromBasis(new Vec3().crossVectors(UP, toward).normalize(), UP.clone(), toward); })();
    const G = (x, y, z) => v3(x, y, z).applyQuat(gq).add(v3(ctr.x, flY, ctr.z)), gs = 2.4;
    const gb = (x, y, z, sx, sy, sz) => { const c = G(x * gs, y * gs, z * gs); carved.at(c.x, c.y, c.z, gq).box(sx * gs, sy * gs, sz * gs, STONE); };
    M(carved, 0.95, 0.2, K25.carved, 0.8); gb(0, 2.5, -1, 12, 5, 12); gb(0, 6.5, -2.5, 9, 12, 6); gb(0, 12, -3, 6.5, 3, 5);
    for (const sx of [-1, 1]) { gb(sx * 2.4, 5.6, 2.8, 3.6, 3.6, 8); gb(sx * 2.4, 2.2, 5.8, 3.4, 4.6, 3.4); gb(sx * 5.4, 7.5, -0.5, 2.4, 9, 2.6); gb(sx * 3.4, 5.9, 3, 2.2, 2, 5); }
    { const hc = G(0, 15.2 * gs, -2 * gs); carved.at(hc.x, hc.y, hc.z, gq).sphere(3.3 * gs, 16, 12, STONE); } gb(0, 18, -3.2, 8.4, 5, 5); stats.statues++;
    { const face = G(0, 15.2 * gs, 0), oc = face.clone().addScaled(SUN, (flY + cyS + 2 - face.y) / SUN.y), top = face.clone().addScaled(SUN, (natural(oc.x, oc.z) + 2 - face.y) / SUN.y);
      wells.push({ o: oc, top, r: 4.5 }); beamAlong(top.clone().addScaled(SUN, -(top.y - oc.y) * 0.7 / SUN.y), face.clone().addScaled(SUN, -6), 3.2, [1, 0.9, 0.7]); }
  }

  // ---------------------------------------------------------------- the rock over the temple: a lid of ground on the massif's natural
  // surface wherever the near ground is cut down over the temple, holed where the light wells and the oculus come out
  { const GSL = 6, sec = new Set(TEMPLE.filter(x => x !== 'passage')), near = (x, z) => W.near(x, z, 140), pos = [], idx = [], nor = [], col = [], mat = [];
    let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (const tg of sec) for (const i of at(tg)) { const p = t.pos[i]; mnx = Math.min(mnx, p.x); mxx = Math.max(mxx, p.x); mnz = Math.min(mnz, p.z); mxz = Math.max(mxz, p.z); }
    mnx -= 100; mxx += 100; mnz -= 100; mxz += 100;
    const nx = Math.ceil((mxx - mnx) / GSL), nz = Math.ceil((mxz - mnz) / GSL), vid = new Map();
    const want = (x, z) => { const n = near(x, z); if (!n || !sec.has(tagOf[n.i]) && !(Math.hypot(x - ctr.x, z - ctr.z) < 75)) return false; return W.gridH(x, z) < natural(x, z) - 0.8; };
    const holed = (x, z) => wells.some(o => Math.hypot(x - o.top.x, z - o.top.z) < o.r + 2.5);
    const V = (a, b) => { const k = a * 100000 + b; if (vid.has(k)) return vid.get(k); const x = mnx + a * GSL, z = mnz + b * GSL, y = natural(x, z) + 0.35;
      const e = 2, hx = natural(x + e, z) - natural(x - e, z), hz = natural(x, z + e) - natural(x, z - e), nl = Math.hypot(hx, 2 * e, hz);
      pos.push(x, y, z); nor.push(-hx / nl, 2 * e / nl, -hz / nl); col.push(1.2, 1.78, 2.05, 1); mat.push(0.9, 0.2, 0.2, 0.1); vid.set(k, pos.length / 3 - 1); return vid.get(k); };
    for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) { const x = mnx + (a + 0.5) * GSL, z = mnz + (b + 0.5) * GSL; if (!want(x, z) || holed(x, z)) continue;
      const i0 = V(a, b), i1 = V(a + 1, b), i2 = V(a, b + 1), i3 = V(a + 1, b + 1); idx.push(i0, i2, i1, i1, i2, i3); }
    if (idx.length) items.push({ mesh: gfx.mesh({ pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), mat: new Float32Array(mat), idx: new Uint32Array(idx) }), prog: 'c18sand', visible: true, cast: true, tag: 'temple roof' }); }

  // ---------------------------------------------------------------- the court's colossi: seated in alcoves of its cliffs, facing across it
  { const pz = at('plaza');
    for (const [f, s] of [[0.55, -1], [0.62, 1]]) { const i = pz[Math.floor(f * pz.length)], w = t.w[i], c = FP(i, s * (w + 15), -0.3), toward = v3(-t.bin[i].x * s, 0, -t.bin[i].z * s).normalize();
      const q = new Quat().fromBasis(new Vec3().crossVectors(UP, toward).normalize(), UP.clone(), toward), L = (x, y, z) => v3(x, y, z).applyQuat(q).add(c), bx = (x, y, z, sx, sy, sz) => { const p = L(x, y, z); carved.at(p.x, p.y, p.z, q).box(sx, sy, sz, STONE); };
      M(carved, 0.3, 0.7, K25.carved, 0.35);
      bx(0, 5, -1, 12, 10, 12); bx(0, 13, -2.5, 9, 12, 6);
      for (const sx of [-1, 1]) { bx(sx * 2.4, 11, 2.8, 3.6, 3.6, 8); bx(sx * 2.4, 5.2, 5.6, 3.4, 10, 3.4); bx(sx * 2.4, 0.6, 6.4, 3.8, 1.4, 5); bx(sx * 5.4, 14, -0.5, 2.4, 9, 2.6); bx(sx * 3.4, 12.6, 3, 2.2, 2, 5); }
      { const hp = L(0, 22.4, -2); carved.at(hp.x, hp.y, hp.z, q).sphere(3.4, 14, 10, STONE); } bx(0, 25, -3.2, 8.4, 5, 5); bx(0, 19.6, -1.2, 6, 2.4, 6);
      // the alcove: its back and sides cut into the cliff, its roof
      M(carved, 0.6, 0.4, K25.carved, 0.25); bx(0, 16, -9, 26, 34, 2); for (const sx of [-1, 1]) bx(sx * 13, 16, -1, 2, 34, 18); bx(0, 33.5, -1, 28, 3, 18); stats.statues++; } }

  // ---------------------------------------------------------------- build
  if (rock.i.length) items.push({ mesh: gfx.mesh(rock.build()), prog: 'c25rock', visible: true, cast: true, tag: 'walls' });
  if (carved.i.length) items.push({ mesh: gfx.mesh(carved.build()), prog: 'c25rock', visible: true, cast: true, tag: 'temple' });
  if (sand.i.length) items.push({ mesh: gfx.mesh(sand.build()), prog: 'c25rock', visible: true, cast: false, tag: 'canyon floor' });
  if (beams.i.length) items.push({ mesh: gfx.mesh(beams.build()), prog: 'c25beam', blend: 'add', visible: true, uniforms: { uBeamI: 0.05 }, tag: 'light shafts', layer: 1 });
  void wood; void Rin0;
  W.slot = stats; W.slotDebug = { profile, wE, hE, FP };
  return { update() {}, cull() {} };
}
const Rin0 = 0;
