// GALACTIC RUSH V25 — the Battlecruiser (src/sim/tracks-v25.js): a warship of the Imperium under attack, raced through from
// inside. Its interior is built along the course from cross-sections, one per sample of the course, by section:
//   the corridors of its decks (octagonal: plated walls, the deck's grating and safety lines, strip lights in the upper
//     chamfers, frames every 12 m, pipes along the walls, doors), the spine (the same, larger), the lift shafts (square,
//     hazard-striped rails at their corners, rings of light), the coolant conduits (round, lit green);
//   the rooms: the main hangar (its mouth open to space behind an atmosphere field, fighters parked along its inner side,
//     trusses, cranes and flood lights under its roof, its control room's windows), the starboard hangar (its outer door
//     blown in: the door's leaves lie twisted on its deck, the hole open to space, holes torn in its roof, wrecked fighters
//     burning), the reactor's chamber round the core, the troop deck's assembly hall, the gun deck (the breeches of the
//     batteries recoiling as they fire), the cargo hold (stacks of containers, gantry cranes), the engine room (the cores
//     of the engines across the stern), the shield generator's chamber;
//   where one kind of section meets another, a bulkhead wall closes the space between their cross-sections.
// Outside (V27): the whole warship round all of it (src/render/courses/cruiserhull.js), its turrets firing; the rebel fleet
// (corvettes, a frigate, fighters swarming) attacking it, bolts crossing both ways, explosions on the hulls; a gas giant and
// its moon. The race opens with a reveal from far off the ship's port bow, in through the main hangar's mouth.
// Every surface inside stands clear of the racing corridor (at least 0.35 m beyond its sides, 0.6 m above its top, under
// its floor) except the obstacles, which are drawn exactly where they collide (tests/v25-cruiser-audit.mjs).
import { Vec3, Quat, makeRng } from '../../math.js';
import { Geo } from '../geo.js';
import { hexField, gates, pickups, routeGuides, v3 } from './common.js';
import { Frustum, projPx } from '../lod.js';
import { ensureFrontPrograms } from './frontkit.js';
import { ensureCruiserPrograms, KS } from './cruiserkit.js';
import { shellAt, wreckAt } from '../../sim/front.js';
import { CRUISER } from '../../sim/tracks-v25.js';
import { fleetShip, buildRaider23, buildTender23 } from '../fleetkit.js';
import { buildCruiserHull, fighterEdge, insideHull, inRoom, hullSeen, cruiserIntro, VANTAGE } from './cruiserhull.js';
import { buildPatrol, buildHauler } from '../props.js';
import { rockGeo } from './belt.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const UP = v3(0, 1, 0), LIGHTC = { red: [1.8, 0.12, 0.06], green: [0.12, 1.6, 0.45], white: [1.7, 1.7, 1.8], amber: [1.5, 0.85, 0.25] };
// the style of each section
const STYLE = { hangar: 'hangar', hangar2: 'hangar2', reactor: 'reactor', conduit: 'tube', hall: 'hall', battery: 'battery', cargo: 'cargo', engine: 'engine', spine: 'spine', shield: 'shield', lift1: 'lift', lift2: 'lift', lift3: 'lift', lift4: 'lift' };
const ROOM = { hangar: CRUISER.HANGAR, hangar2: [40, 20], reactor: CRUISER.REACTOR, hall: CRUISER.HALL, battery: CRUISER.BATTERY, cargo: CRUISER.CARGO, engine: CRUISER.ENGINE, shield: CRUISER.SHIELD };
const PAINT = [0.42, 0.44, 0.47], DECKC = [0.3, 0.31, 0.33], CEILC = [0.34, 0.35, 0.37], STRUCT = [0.3, 0.31, 0.34], WHITE = [1.6, 1.7, 1.9];

export function buildCruiser(gfx, t) {
  ensureFrontPrograms(gfx); ensureCruiserPrograms(gfx);
  const rng = makeRng(t.def.seed * 53 + 11), R = () => rng(), N = t.N, items = [];
  const tagOf = new Array(N); for (const [tag, ids] of t.tags) for (const i of ids) tagOf[i] = tag;
  const at = tag => t.tags.get(tag) || [];
  const styleOf = i => STYLE[tagOf[i]] || 'corr';
  const U = { uFit: [0.9, 0.95, 1.05, 0] }; // the fittings' light, the alarm (shared by every c25ship item)
  const ship = new Geo(), struct = new Geo(), glow = new Geo();
  const W = { t, tagOf, stats: { rows: 0, bulkheads: 0, parked: 0, guns: 0, containers: 0, engines: 0 } };
  const nb = (a, i) => Math.max(a[t.wrapIdx(i - 2)], a[t.wrapIdx(i - 1)], a[i], a[t.wrapIdx(i + 1)], a[t.wrapIdx(i + 2)]), wE = i => nb(t.w, i), hE = i => nb(t.h, i); // the largest corridor round a sample: walls between rows clear both rows' corridors
  // where the floor of the course rises or falls (as where the corridor's height changes), a floor between two rows could rise above the nearer row's: lower it by the difference
  const flY = i => t.pos[i].y - t.nrm[i].y * t.h[i], floorDrop = i => { const f = flY(i); let m = 0; for (let k = -2; k <= 2; k++) m = Math.max(m, f - flY(t.wrapIdx(i + k))); return m; };
  const FP = (i, lat, up = 0) => { const p = t.pos[i], B = t.bin[i], Nn = t.nrm[i], h = t.h[i]; return v3(p.x + B.x * lat + Nn.x * (up - h), p.y + B.y * lat + Nn.y * (up - h), p.z + B.z * lat + Nn.z * (up - h)); };
  // the side of a room toward what it is built round (the reactor's core, the shield generator): the inside of its first bend, the same all through the room
  const sideOf = {}; for (const tg of ['reactor', 'shield']) { const ids = at(tg); let k = 0; for (const i of ids) k += t.kLatS[i] * (i < ids[0] + ids.length / 2 ? 1 : 0); sideOf[tg] = Math.sign(k) || 1; }
  const inner = i => sideOf[tagOf[i]] || Math.sign(t.kLatS[i]) || 1;
  const qOf = i => new Quat().fromBasis(t.bin[i].clone().scale(-1), t.nrm[i], t.tan[i]); // x to the left, y up, z along
  const dmgOf = i => { const tg = tagOf[i], s = i * t.D, n = 0.5 + 0.5 * Math.sin(s * 0.013 + 1.7) * Math.sin(s * 0.031); return tg === 'hangar2' ? 0.55 + 0.35 * n : tg === 'spine' ? Math.max(0, n - 0.35) * 1.4 : tg === 'reactor' || tg === 'engine' ? 0.25 * n : tg === 'deck' || tg === 'deck3' ? Math.max(0, n - 0.6) : 0; };
  const openOf = i => tagOf[i] === 'hangar' || tagOf[i] === 'hangar2' ? 1 : 0;

  // ---------------------------------------------------------------- cross-sections: edges [lat0, up0, lat1, up1, kind(+variant/10), u-axis]
  // (u-axis: 0 the lateral coordinate, 1 the height, for the shader's panel grid); every edge stands clear of the corridor
  function section(i, st = styleOf(i), tg0 = tagOf[i]) {
    const w = wE(i), h = hE(i), E = [];
    const room = ROOM[ROOM[st] ? st : tg0], Wn = room ? Math.max(w, room[0]) : w, Hn = room ? Math.max(h, room[1]) : h;
    const oct = (mx, my, c, c2 = 0) => { const L = w + mx, T = 2 * h + my, F = -0.4 - floorDrop(i);
      if (c2) { E.push([-(L - c2), F, L - c2, F, KS.deck, 0], [L - c2, F, L, F + c2, KS.wall, 1]); } else E.push([-L, F, L, F, KS.deck, 0]);
      E.push([L, F + c2, L, T - c, KS.wall, 1], [L, T - c, L - c, T, KS.light, 1], [L - c, T, -(L - c), T, KS.ceil, 0], [-(L - c), T, -L, T - c, KS.light, 1], [-L, T - c, -L, F + c2, KS.wall, 1]);
      if (c2) E.push([-L, F + c2, -(L - c2), F, KS.wall, 1]); };
    if (st === 'corr') oct(1.4, 1.2, 1.8);
    else if (st === 'spine') oct(2.4, 1.8, 3.2, 1.6);
    else if (st === 'lift') { const L = w + 1.3, T = 2 * h + 1.3, Fl = -0.25 - floorDrop(i); E.push([-L, Fl, L, Fl, KS.deck, 0], [L, -0.25, L, T, KS.wall, 1], [L, T, -L, T, KS.wall + 0.1, 0], [-L, T, -L, -0.25, KS.wall, 1]); }
    else if (st === 'tube') { const Rr = (Math.hypot(w, h) + 0.7) / 0.96, n = 12; const pt = k => { const a = -Math.PI / 2 + (k + 0.5) * 2 * Math.PI / n; return [Math.cos(a) * Rr, h + Math.sin(a) * Rr]; };
      for (let k = 0; k < n; k++) { const a = pt(k), b = pt(k + 1), kind = k === n - 1 || k === 0 ? KS.deck : KS.wall; E.push([a[0], a[1], b[0], b[1], kind, kind === KS.deck ? 0 : 1]); } }
    else { // rooms: a floor, walls, a ceiling; the hangars' mouths open on the left, the reactor's and the shield room's inner side open
      const F = -0.55, sIn = inner(i); // (a room's deck a little lower: across a wide room a slight rise of the course lifts the far side of a row's chord)
      let L = -(Wn + 3), Rt = Wn + 3, C = 2 * Hn + 4, openL = false, openR = false;
      if (st === 'hangar') { L = -(Wn + 22); Rt = Wn + 34; C = 2 * Hn + 9; openL = true; }
      else if (st === 'hangar2') { L = -(Wn + 18); Rt = Wn + 30; C = 2 * Hn + 9; openL = true; }
      else if (st === 'reactor' || st === 'shield') { const edge = Wn + 5; if (sIn > 0) { Rt = edge; openR = true; } else { L = -edge; openL = true; } C = 2 * Hn + (st === 'reactor' ? 12 : 8); }
      else if (st === 'battery') { Rt = Wn + 34; C = 2 * Hn + 10; }
      else if (st === 'cargo') { L = -(Wn + 18); Rt = Wn + 18; C = 2 * Hn + 10; }
      else if (st === 'engine') { Rt = Wn + 70; C = 2 * Hn + 16; }
      const Fd = F - floorDrop(i); E.push([L, Fd, Rt, Fd, KS.deck + (st === 'hangar' || st === 'hangar2' ? 0.1 : 0), 0]);
      if (!openR) E.push([Rt, F, Rt, C, KS.wall, 1]);
      E.push([Rt, C, L, C, KS.ceil, 0]);
      if (!openL) E.push([L, C, L, F, KS.wall, 1]);
    }
    return E;
  }
  // a deck's point under the corridor's floor wherever it lies (where the course pitches, as where a corridor shrinks to
  // a smaller one, a row's floor lies over the next samples' corridor): lowered along that sample's up if it is not
  const lc = {};
  const underFloor = (p, i) => { t.locate(p, i, lc, 10); const j = lc.i, Nj = t.nrm[j], q = t.pos[j], yb = (p.x - q.x) * Nj.x + (p.y - q.y) * Nj.y + (p.z - q.z) * Nj.z, lim = -t.h[j] - 0.3;
    if (Math.abs(lc.x) < t.w[j] + 0.5 && yb > lim) p.addScaled(Nj, lim - yb); return p; };
  // a run of samples of one style: every edge extruded from row to row (sharp between edges, smooth along the course)
  function buildRun(ids) {
    let prev = null;
    for (const i of ids) { const E = section(i), T = t.tan[i], ctr = FP(i, 0, t.h[i]), s = i * t.D, d = dmgOf(i), op = openOf(i), row = [];
      for (const e of E) { const a = FP(i, e[0], e[1]), b = FP(i, e[2], e[3]); if (e[1] < 2) underFloor(a, i); if (e[3] < 2) underFloor(b, i); /* every point near the floor: decks, and walls' feet */ const ev = new Vec3().subVectors(b, a), n = new Vec3().crossVectors(ev, T).normalize();
        const mid = a.clone().add(b).scale(0.5); if (n.dot(new Vec3().subVectors(ctr, mid)) < 0) n.scale(-1);
        const kind = e[4], col = kind === KS.deck ? DECKC : kind === KS.ceil ? CEILC : kind === KS.light ? WHITE : PAINT, ua = e[5] ? e[1] : e[0], ub = e[5] ? e[3] : e[2];
        ship.M = [ua, s, kind, d]; const ia = ship.raw(a, n, [...col, op]); ship.M = [ub, s, kind, d]; const ib = ship.raw(b, n, [...col, op]); row.push([ia, ib]); }
      if (prev && prev.length === row.length) for (let k = 0; k < row.length; k++) { const [a0, b0] = prev[k], [a1, b1] = row[k]; ship.quad(a0, b0, b1, a1); }
      prev = row; W.stats.rows++; }
  }
  // the bulkhead where two styles meet at sample i: the ring between the two cross-sections (by angle round the corridor's
  // centre), with a hazard-painted frame round the smaller opening
  function bulkhead(i, styleA, styleB) {
    const h = t.h[i], A = section(i, styleA, styleA), B = section(i, styleB, styleB);
    const hit = (E, ang) => { const dx = Math.cos(ang), dy = Math.sin(ang); let best = null;
      for (const e of E) { const ax = e[0], ay = e[1] - h, bx = e[2], by = e[3] - h, ex = bx - ax, ey = by - ay, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
        const tt = (ax * ey - ay * ex) / den, uu = (ax * dy - ay * dx) / den; if (tt > 0 && uu >= -1e-6 && uu <= 1 + 1e-6 && (!best || tt < best)) best = tt; } return best; };
    const M = 64, T = t.tan[i], n = T.clone().scale(-1), s = i * t.D; let pa = null;
    const angs = []; for (let k = 0; k <= M; k++) angs.push(k / M * Math.PI * 2);
    for (const e of [...A, ...B]) for (const [x, y] of [[e[0], e[1]], [e[2], e[3]]]) { let a = Math.atan2(y - h, x); if (a < 0) a += Math.PI * 2; angs.push(a - 1e-4, a + 1e-4); } // the corners themselves (a chord across a corner would cut into the corridor)
    angs.sort((a, b) => a - b);
    for (let k = 0; k < angs.length; k++) { const ang = angs[k], ra = hit(A, ang), rb = hit(B, ang);
      if (ra == null || rb == null) { pa = null; continue; } const r0 = Math.min(ra, rb), r1 = Math.max(ra, rb), dx = Math.cos(ang), dy = Math.sin(ang);
      const p0 = FP(i, dx * r0, h + dy * r0), p1 = FP(i, dx * r1, h + dy * r1), fw = h + dy * r0 < 3 ? 0 : 1.6, pf = FP(i, dx * (r0 + fw), h + dy * (r0 + fw)); /* the frame round the opening, not along its foot */ for (const [p, r] of [[p0, r0], [p1, r1], [pf, r0 + fw]]) if (h + dy * r < 2) underFloor(p, i);
      ship.M = [k * 2, s, KS.wall, 0]; const i1 = ship.raw(p1, n, [...PAINT, 0]); ship.M = [k * 2, s, KS.hazard, 0]; const i0 = ship.raw(p0, n, [0.9, 0.7, 0.1, 0]), if_ = ship.raw(pf, n, [0.9, 0.7, 0.1, 0]);
      ship.M = [k * 2, s, KS.wall, 0]; const iw = ship.raw(pf, n, [...PAINT, 0]);
      const cur = [i0, if_, iw, i1]; if (pa) { ship.quad(pa[0], cur[0], cur[1], pa[1]); ship.quad(pa[2], cur[2], cur[3], pa[3]); ship.quad(pa[0], pa[1], cur[1], cur[0]); ship.quad(pa[2], pa[3], cur[3], cur[2]); } pa = cur; }
    W.stats.bulkheads++;
  }
  { // runs of one style, round the lap; a bulkhead where the style changes
    const st0 = styleOf(0); let start = 0; while (styleOf(start) === st0 && start < N) start++;
    let run = [start], cur = styleOf(start);
    for (let k = 1; k <= N; k++) { const i = (start + k) % N, st = styleOf(i);
      if (st !== cur || k === N) { run.push(i); buildRun(run); bulkhead(i, cur, st); run = [i]; cur = st; } else run.push(i); }
  }

  // ---------------------------------------------------------------- fittings along the corridors: frames, pipes, doors
  const edgeBox = (g, i, a, b, inset, thick, depth, col, kind, d = 0) => { // a slab along a cross-section edge, inset toward the corridor
    const pa = FP(i, a[0], a[1]), pb = FP(i, b[0], b[1]), e = new Vec3().subVectors(pb, pa), len = e.len(); if (len < 0.05) return; e.scale(1 / len);
    const ctr = FP(i, 0, t.h[i]), mid = pa.clone().add(pb).scale(0.5), nn = new Vec3().crossVectors(e, t.tan[i]).normalize(); if (nn.dot(new Vec3().subVectors(ctr, mid)) < 0) nn.scale(-1);
    const z = new Vec3().crossVectors(e, nn); const c = mid.addScaled(nn, inset - thick / 2 - 0.02); g.M = [0, i * t.D, kind, d]; g.at(c.x, c.y, c.z, new Quat().fromBasis(e, nn, z)).box(len, thick, depth, [...col, 0]); };
  for (let i = 0; i < N; i++) { const st = styleOf(i); if (st !== 'corr' && st !== 'spine' && st !== 'lift' && st !== 'tube') continue;
    const every = st === 'spine' ? 6 : st === 'lift' ? 2 : 3; if (i % every) continue; if ([-2, -1, 1, 2].some(k => styleOf(t.wrapIdx(i + k)) !== st)) continue;
    if (st === 'tube') { const Rr = (Math.hypot(wE(i), hE(i)) + 0.7) / 0.96; for (const sx of [-1, 1]) { const a = Math.PI / 2 - sx * 1.0, c = FP(i, Math.cos(a) * (Rr - 0.4), hE(i) + Math.sin(a) * (Rr - 0.4)); struct.M = [0, i * t.D, KS.light, 0]; struct.at(c.x, c.y, c.z, qOf(i)).box(0.5, 0.3, t.D * every * 0.9, [0.4, 1.6, 0.9, 0]); } continue; } // a green strip light along each upper side of the conduit
    const E = section(i), inset = st === 'spine' ? 1.1 : st === 'lift' ? 0.6 : 0.55; for (const e of E) if (e[4] === KS.wall || Math.floor(e[4]) === KS.ceil || (st === 'lift' && e[4] !== KS.deck)) edgeBox(struct, i, [e[0], e[1]], [e[2], e[3]], inset, inset, st === 'spine' ? 2.2 : 0.9, STRUCT, KS.struct, dmgOf(i));
    if (st === 'lift') for (const sx of [-1, 1]) for (const sy of [0, 1]) { const w = wE(i), h = hE(i), c = FP(i, sx * (w + 0.95), sy ? 2 * h + 1.0 : 0.4); struct.M = [0, i * t.D, KS.hazard, 0]; struct.at(c.x, c.y, c.z, new Quat().fromBasis(t.bin[i].clone().scale(-1), t.nrm[i], t.tan[i])).box(0.5, 0.5, t.D * 2.05, [0.9, 0.7, 0.1, 0]); } }
  // pipes along the corridors' upper walls (one tube per run of corridor), doors in their walls
  { let run = []; const flush = () => { if (run.length > 3) for (const s of [-1, 1]) { const pts = run.map(i => FP(i, s * (wE(i) + 0.95), 2 * hE(i) + 1.2 - 1.8 - 0.6)); struct.M = [0, 0, KS.struct, 0]; struct.tube(pts, 0.32, 8, [0.36, 0.3, 0.24, 0]); } run = []; };
    for (let i = 0; i < N; i++) { if (styleOf(i) === 'corr') run.push(i); else flush(); } flush(); }
  for (let i = 0; i < N; i += 15) { if (styleOf(i) !== 'corr' || styleOf(t.wrapIdx(i - 2)) !== 'corr' || styleOf(t.wrapIdx(i + 2)) !== 'corr') continue; const s = (i / 15) % 2 ? 1 : -1, w = wE(i), q = new Quat().fromBasis(t.bin[i].clone().scale(-1), t.nrm[i], t.tan[i]);
    const c = FP(i, s * (w + 1.3), 3.2); struct.M = [0, i * t.D, KS.hazard, 0]; struct.at(c.x, c.y, c.z, q).box(0.2, 6.6, 5.4, [0.9, 0.7, 0.1, 0]); // the door's frame
    const d = FP(i, s * (w + 1.25), 3.2); struct.M = [0, i * t.D, KS.struct, 0]; struct.at(d.x, d.y, d.z, q).box(0.12, 5.6, 4.4, [0.25, 0.26, 0.28, 0]);
    const l = FP(i, s * (w + 1.2), 4.4); struct.M = [0, i * t.D, KS.light, 0]; struct.at(l.x + t.tan[i].x * 2.9, l.y, l.z + t.tan[i].z * 2.9, q).box(0.1, 0.5, 0.5, [R() < 0.5 ? 2 : 0.2, R() < 0.5 ? 0.3 : 2, 0.2, 0]); }

  // ---------------------------------------------------------------- the rooms' fittings
  const boxAt = (g, i, lat, up, sx, sy, sz, col, kind, d = 0, along = 0) => { const c = FP(i, lat, up).addScaled(t.tan[i], along); g.M = [0, i * t.D, kind, d]; g.at(c.x, c.y, c.z, qOf(i)).box(sx, sy, sz, [...col, 0]); };
  const midOf = tag => { const a = at(tag); return a[Math.floor(a.length / 2)]; };
  // trusses across the hangars' roofs, flood lights under them; parked fighters along the inner side; the mouth's frame
  const patrolMesh = gfx.mesh(buildPatrol()), haulMesh = gfx.mesh(buildHauler());
  for (const tag of ['hangar', 'hangar2']) { const ids = at(tag).filter(i => styleOf(i) === tag), broken = tag === 'hangar2', Wn = tag === 'hangar' ? 46 : 40, Hn = 20, L = -(Wn + (broken ? 18 : 22)), Rt = Wn + (broken ? 30 : 34), C = 2 * Hn + 9;
    for (let k = 2; k < ids.length - 2; k += 5) { const i = ids[k], d = dmgOf(i); if (broken && (k % 15 === 7)) continue; // a truss missing over the holes torn in the roof
      boxAt(struct, i, (L + Rt) / 2, C - 1.8, Rt - L, 3.4, 2.2, STRUCT, KS.struct, d); boxAt(struct, i, (L + Rt) / 2, C - 3.9, Rt - L, 0.6, 0.8, STRUCT, KS.struct, d);
      for (const x of [L * 0.6, 0, Rt * 0.6]) boxAt(struct, i, x, C - 4.6, 3, 0.5, 1.2, [2.2, 2.3, 2.5], KS.light, broken && R() < 0.4 ? 1 : 0); }
    // the inner wall: a gallery with a control room's windows high up, racks
    for (let k = 4; k < ids.length - 4; k += 9) { const i = ids[k]; boxAt(struct, i, Rt - 2.2, 2 * Hn - 2, 4, 1.2, 30, STRUCT, KS.struct, dmgOf(i)); boxAt(struct, i, Rt - 0.3, 2 * Hn + 3, 0.3, 4, 24, [0.05, 0.06, 0.08], KS.glass); }
    // parked fighters and shuttles on the deck beside the corridor (outside it)
    for (let k = 4; k < ids.length - 8; k += 7) { const big = k % 21 === 4, i = ids[k], p = FP(i, Wn + (big ? 14 : 12) + (k % 14 ? 0 : 9), 0), q = new Quat().setAxisAngle(0, 1, 0, Math.atan2(t.tan[i].x, t.tan[i].z)); // nose along the hangar
      items.push({ mesh: big ? haulMesh : patrolMesh, prog: 'pbr', pos: v3(p.x, p.y + (big ? 2.2 : 1.6), p.z), quat: q, scale: big ? 0.22 : 1.1, visible: true, cast: true, tag: 'parked', br: 30 }); W.stats.parked++; }
    // the mouth's frame on the left: a massive hazard-painted portal; across it in the main hangar the atmosphere field
    const i0 = ids[0], i1 = ids[ids.length - 1];
    { const fld = new Geo(); for (let k = 0; k < ids.length; k += 2) { const i = ids[k], a = FP(i, L - 0.5, -0.25), b = FP(i, L - 0.5, C), f = k / (ids.length - 1), n = t.bin[i].clone();
        fld.M = [0, 0, 0, 0]; fld.raw(a, n, [1, 1, 1, f]); fld.raw(b, n, [1, 1, 1, f]); }
      for (let k = 0; k < fld.count / 2 - 1; k++) fld.quad(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2);
      if (!broken) items.push({ mesh: gfx.mesh(fld.build()), prog: 'c25field', blend: 'add', visible: true, uniforms: { uFieldI: 0.09 }, tag: 'field', layer: 1 }); }
    for (const i of [i0, i1]) boxAt(struct, i, L - 2, C / 2 - 0.5, 4, C + 2, 6, [0.9, 0.7, 0.1], KS.hazard);
    for (let k = 0; k < ids.length; k += 3) { const i = ids[k]; boxAt(struct, i, L - 2, C + 1.2, 4, 2.4, t.D * 3.05, STRUCT, KS.struct); boxAt(struct, i, L - 2, -1.4, 4, 2.4, t.D * 3.05, STRUCT, KS.struct); }
    if (broken) { // the outer door's leaves, blown in and lying twisted on the deck beyond the corridor's side; the holes in the roof
      for (const [f, tilt] of [[0.25, 0.5], [0.5, -0.35], [0.78, 0.6]]) { const i = ids[Math.floor(f * ids.length)], c = FP(i, L + 3.5, 3), q = qOf(i).multiply(new Quat().setAxisAngle(0, 0, 1, tilt)).multiply(new Quat().setAxisAngle(0, 1, 0, tilt * 0.6));
        struct.M = [0, i * t.D, KS.wall, 0.9]; struct.at(c.x, c.y, c.z, q).box(2.4, 22, 26, [...PAINT, 0]); }
      W.fires = []; for (let k = 0; k < 14; k++) { const i = ids[Math.floor(R() * ids.length)], side = R() < 0.5 ? -1 : 1, lat = side > 0 ? Wn + 4 + R() * 24 : -(Wn + 2 + R() * 14); W.fires.push({ p: FP(i, lat, 0.5), k: 0.8 + R() * 1.5 }); } } }
  // the obstacles: drawn exactly where they collide (the crashed fighter's hull on its spheres, the gantry, the debris, the hall's pillars, the engine room's mains)
  const wreckMesh = [0, 1, 2].map(s => gfx.mesh(rockGeo({ fam: 'frac', c: [0.22, 0.22, 0.24], craters: 0, fresh: 1.05, rough: 0.85 }, 2, 800 + s * 17, 0.97, 1.0).build()));
  for (const o of t.obstacles) { const i = o.i, w = t.w[i], h = t.h[i];
    if (o.type === 'sphere') items.push({ mesh: wreckMesh[o.seed % 3], prog: 'pbrRock', pos: o.p, quat: new Quat().setAxisAngle(0.37, 0.92, 0.12, o.seed % 7), scale: o.r, cast: true, br: 1.0, visible: true, tag: 'obstacles' });
    else if (o.type === 'vbeam') { const a = FP(i, o.x, -1), b = FP(i, o.x, 2 * h + 4.6), d = b.clone().sub(a), c = a.clone().add(b).scale(0.5); struct.M = [0, i * t.D, KS.struct, 0];
      struct.at(c.x, c.y, c.z, new Quat().fromBasis(t.bin[i].clone().scale(-1), t.tan[i].clone().scale(-1), t.nrm[i])).cyl(o.r, o.r, d.len(), 20, [...STRUCT, 0], true);
      for (const y of [0.15, 2 * h - 0.15]) { const r0 = FP(i, o.x, y); struct.M = [0, i * t.D, KS.light, 0]; struct.at(r0.x, r0.y, r0.z, new Quat().fromBasis(t.bin[i].clone().scale(-1), t.tan[i].clone().scale(-1), t.nrm[i])).cyl(o.r * 1.003, o.r * 1.003, 0.3, 20, [1.4, 0.35, 0.15, 0], false); } }
    else if (o.type === 'hbeam') { const ext = w + (styleOf(i) === 'engine' ? 70 : styleOf(i) === 'hangar2' ? 17 : 3), a = FP(i, -ext, h + o.y), b = FP(i, ext, h + o.y), c = a.clone().add(b).scale(0.5); struct.M = [0, i * t.D, KS.struct, o.kind === 'gantry' ? 0.8 : 0];
      struct.at(c.x, c.y, c.z, new Quat().fromBasis(t.tan[i].clone(), t.nrm[i], t.bin[i])).cyl(o.r, o.r, 2 * ext, 16, [...(o.kind === 'main' ? [0.45, 0.4, 0.3] : STRUCT), 0], true); } }
  // the reactor: the core (a column of light in its containment rings), the chamber's roof and pit, the conduits to the core
  { const ids = at('reactor').filter(i => styleOf(i) === 'reactor'), i = ids[Math.floor(ids.length / 2)], sIn = inner(i), ctr = FP(i, sIn * 140, 0), rc = CRUISER.CORE;
    const lathe = (g, prof, kind, col, d = 0) => { g.M = [0, 0, kind, d]; g.at(ctr.x, ctr.y, ctr.z, new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2)).lathe(prof, 48, [...col, 0]); };
    glow.M = [0, 0, 0, 0.3]; glow.at(ctr.x, ctr.y + 60, ctr.z, new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2)).cyl(rc * 0.55, rc * 0.55, 220, 40, [0.5, 0.8, 1.6, 1], false);
    for (let k = 0; k < 9; k++) lathe(struct, [[rc * 0.62, -60 + k * 22], [rc, -59 + k * 22], [rc, -54 + k * 22], [rc * 0.62, -53 + k * 22]], KS.struct, STRUCT);
    const rOut = 140 + 26 + 4; lathe(ship, [[140 - 26 - 5, 2 * 18 + 12], [rc + 2, 2 * 18 + 12 + 0.01]], KS.ceil, CEILC); lathe(ship, [[rc + 2, -60], [rOut + 8, -60.01]], KS.deck, DECKC);
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, pa = v3(ctr.x + Math.cos(a) * rc, ctr.y + 2 * 18 + 6, ctr.z + Math.sin(a) * rc), pb = v3(ctr.x + Math.cos(a) * (140 - 26 - 6), pa.y, ctr.z + Math.sin(a) * (140 - 26 - 6)); // to the edge of the walkway round the core
      struct.M = [0, 0, KS.struct, 0]; struct.tube([pa, pb], 1.6, 10, [...STRUCT, 0]); }
    W.core = { ctr, rc }; }
  // the hall's banners and racks; the gun deck's breeches (animated: recoil); the cargo hold's containers; the engines' cores; the shield generator
  { const ids = at('hall'); for (let k = 6; k < ids.length - 6; k += 10) for (const s of [-1, 1]) { const i = ids[k]; boxAt(struct, i, s * (24 + 2.9), 14, 0.2, 18, 6, [0.5, 0.08, 0.06], KS.wall, 0); boxAt(struct, i, s * (24 + 2.85), 18, 0.1, 3, 3, [1.2, 1.0, 0.6], KS.light); } }
  const guns = []; { const ids = at('battery').filter(i => styleOf(i) === 'battery'); for (let k = 6; k < ids.length - 4; k += 14) { const i = ids[k], Wb = CRUISER.BATTERY[0], base = FP(i, Wb + 21, 12);
      const g = new Geo(); g.M = [0, 0, KS.struct, 0]; g.at(0, 0, 0).cyl(5.5, 5.5, 16, 24, [...STRUCT, 0], true); g.at(0, 0, 11).cyl(3.4, 3.4, 8, 20, [0.25, 0.26, 0.28, 0], true); g.at(0, 0, -11).box(14, 14, 8, [0.32, 0.33, 0.36, 0]);
      const q = new Quat().fromBasis(t.tan[i].clone(), t.nrm[i], t.bin[i].clone()); const it = { mesh: gfx.mesh(g.build()), prog: 'c25ship', uniforms: U, pos: base.clone(), quat: q, scale: 1, visible: true, cast: true, tag: 'guns' };
      items.push(it); guns.push({ it, base, dir: t.bin[i].clone(), ph: k * 0.7 }); W.stats.guns++; } }
  { const ids = at('cargo').filter(i => styleOf(i) === 'cargo'), cont = new Geo(), Wc = CRUISER.CARGO[0]; for (let k = 1; k < ids.length - 1; k += 2) for (const s of [-1, 1]) { const i = ids[k], n = 1 + Math.floor(R() * 3);
      for (let j = 0; j < n; j++) { const col = [[0.55, 0.22, 0.12], [0.2, 0.32, 0.45], [0.5, 0.48, 0.42], [0.3, 0.38, 0.22]][Math.floor(R() * 4)]; boxAt(cont, i, s * (Wc + 4.6 + R() * 1.5), 1.4 + j * 5.3, 6.4, 5.2, 7.4, col, KS.wall, 0.1); W.stats.containers++; } }
    items.push({ mesh: gfx.mesh(cont.build()), prog: 'c25ship', uniforms: U, visible: true, cast: true, tag: 'containers' }); }
  { const ids = at('engine').filter(i => styleOf(i) === 'engine'), We = CRUISER.ENGINE[0]; for (let k = 10; k < ids.length - 10; k += 34) { const i = ids[k], c = FP(i, We + 40, 18), q = new Quat().fromBasis(t.tan[i].clone(), t.nrm[i], t.bin[i].clone());
      struct.M = [0, i * t.D, KS.struct, 0.15]; struct.at(c.x, c.y, c.z, q).cyl(16, 16, 48, 32, [...STRUCT, 0], true);
      for (const z of [-20, -8, 4, 16]) { const p = c.clone().addScaled(t.bin[i], z); glow.M = [0, 0, 0, k * 0.1]; glow.at(p.x, p.y, p.z, q).cyl(16.4, 16.4, 2.2, 32, [0.45, 0.7, 1.6, 1], false); }
      boxAt(struct, i, We + 14, 8, 6, 16, 12, STRUCT, KS.struct, 0.1); W.stats.engines++; } }
  { const ids = at('shield').filter(i => styleOf(i) === 'shield'), i = ids[Math.floor(ids.length / 4)], sIn = inner(i), c = FP(i, sIn * 150, CRUISER.SHIELD[1]);
    glow.M = [0, 0, 0, 0.7]; glow.at(c.x, c.y, c.z).sphere(52, 40, 24, [0.4, 0.9, 1.4, 0.9]); struct.M = [0, 0, KS.struct, 0];
    for (let k = 0; k < 8; k++) struct.at(c.x, c.y, c.z, new Quat().setAxisAngle(0, 1, 0, k * Math.PI / 8)).torus(60, 1.4, 64, 8, [...STRUCT, 0]); W.shieldC = c; }

  // ---------------------------------------------------------------- outside: the flank round the hangars' openings, the rebel fleet, the planet
  const env = { sunDir: v3(-0.6, 0.35, 0.72).normalize(), sunCol: [3.2, 2.9, 2.5], fogCol: [0.01, 0.012, 0.016], fog: 0.00006, envInt: 0.55, expo: 1.05, shafts: 0.3, reverb: 'hall',
    nebA: [0.35, 0.12, 0.3], nebB: [0.06, 0.16, 0.34], nebC: [0.9, 0.7, 0.9], base: [0.004, 0.005, 0.009], neb: 0.9, seed: 25.1, sat: 1.05, lift: [0.003, 0.004, 0.008], gain: [1.02, 1.0, 0.98],
    planet: { dir: v3(-0.75, -0.12, 0.65).normalize(), dist: 16000, r: 7000, type: 1, bands: 12, tilt: 0.3, bright: 0.85, ringTilt: 0, a: [0.55, 0.62, 0.72], b: [0.3, 0.36, 0.48], c: [0.85, 0.88, 0.92], atmo: [0.5, 0.7, 1], ring: [0.7, 0.7, 0.72], ring2: [0.4, 0.42, 0.45] } };
  W.env = env;
  // V27: the whole warship round the interior (src/render/courses/cruiserhull.js), in place of V25's plates round the hangars'
  // openings; its port turrets fire on the rebel fleet
  const HULL = buildCruiserHull(gfx), turrets = HULL.turrets; items.push(...HULL.items);
  // the rebel fleet: two corvettes and a frigate on long passes past the flank, fighters swarming
  const fleet = []; { const mid = FP(at('hangar')[60], 0, 0), out = t.bin[at('hangar')[60]].clone().scale(-1);
    const add = (key, build, d, side, h, sc, sp) => { const pos = mid.clone().addScaled(out, d).addScaled(UP, h); const sh = fleetShip(gfx, key, build, { pos, quat: new Quat() }, { tag: 'fleet', scale: sc, len: 820, hot: true }); items.push(...sh.items); fleet.push({ sh, pos, d, side, h, sp, ph: R() * 6 }); };
    add('c25raiderA', l => buildRaider23(l), 2400, 1, 300, 0.45, 0.05); add('c25raiderB', l => buildRaider23(l), 3600, -1, -200, 0.38, 0.04); add('c25tender', l => buildTender23(l), 5200, 1, 600, 0.6, 0.025); W.fleetMid = mid; W.fleetOut = out; }
  const fighters = []; { const fm = patrolMesh; for (let k = 0; k < 14; k++) { const it = { mesh: fm, prog: 'pbr', pos: v3(0, -9999, 0), quat: new Quat(), scale: 1.3, visible: true, cast: false, tag: 'fighters', br: 20 }; items.push(it); fighters.push({ it, r: 400 + R() * 900, h: (R() - 0.5) * 500, sp: 0.18 + R() * 0.2, ph: R() * 6.28, d: 600 + R() * 1400 }); } }
  // beams for bolts, a pool of fireballs
  const beamG = new Geo(); beamG.at(0, 0, 0.5).cyl(1, 1, 1, 8, [1, 1, 1, 1], false); const beamMesh = gfx.mesh(beamG.build()), beams = [];
  for (let k = 0; k < 40; k++) { const it = { mesh: beamMesh, prog: 'unlit', blend: 'add', intensity: 6, color: [1, 1, 1, 1], opacity: 1, pos: new Vec3(), quat: new Quat(), sx: 1, sy: 1, sz: 1, visible: false, layer: 3, tag: 'beams' }; items.push(it); beams.push(it); }
  const fbG = new Geo(); fbG.sphere(1, 24, 16, [1, 1, 1, 1]); const fbMesh = gfx.mesh(fbG.build()), fballs = [];
  for (let k = 0; k < 16; k++) { const it = { mesh: fbMesh, prog: 'c20fire', blend: 'add', pos: new Vec3(), quat: new Quat(), scale: 1, uniforms: { uFire: [0, k * 0.37, 1, 1] }, visible: false, layer: 2, tag: 'fireballs' }; items.push(it); fballs.push(it); }
  const tmp = new Vec3(), toward = (d, q) => { const z = d.clone().normalize(), u = Math.abs(z.y) > 0.95 ? v3(1, 0, 0) : UP, x = new Vec3().crossVectors(u, z).normalize(); q.fromBasis(x, new Vec3().crossVectors(z, x), z); };
  let beamN = 0, fbN = 0; const beam = (a, b, r, col, op = 1) => { const it = beams[beamN++]; if (!it) return; const d = tmp.subVectors(b, a); it.pos.copy(a); toward(d, it.quat); it.sx = it.sy = r; it.sz = d.len(); it.color = col; it.opacity = op; it.visible = true; };
  const fireball = (p, r, age, inten = 1) => { const it = fballs[fbN++]; if (!it) return; it.pos.copy(p); it.scale = r; it.uniforms.uFire[0] = age; it.uniforms.uFire[2] = inten; it.visible = true; };
  // the hazards' sites: an overloading conduit box on the wall beside each shell, a burning piece of roof over each wreck
  const F = t.front, shells = F.shells.map(o => { const i = o.i, side = Math.sign(o.x) || 1, wall = FP(i, side * (wE(i) + (styleOf(i) === 'corr' ? 1.2 : 2.8)), t.h[i] + o.y); boxAt(struct, i, side * (wE(i) + (styleOf(i) === 'corr' ? 0.95 : 2.4)), t.h[i] + o.y, 0.6, 2.6, 3.4, [0.4, 0.3, 0.2], KS.struct, 0.4); return { o, wall, c: FP(i, o.x, t.h[i] + o.y), last: -1 }; });
  const wreckIts = F.wrecks.map(o => { const it = { mesh: wreckMesh[1], prog: 'pbrRock', pos: v3(0, -9999, 0), quat: new Quat(), scale: o.r, visible: false, tag: 'falling', br: 1 }; items.push(it); return { o, it, last: -1 }; });

  // ---------------------------------------------------------------- build
  items.push({ mesh: gfx.mesh(ship.build()), prog: 'c25ship', uniforms: U, visible: true, cast: true, tag: 'interior' });
  items.push({ mesh: gfx.mesh(struct.build()), prog: 'c25ship', uniforms: U, visible: true, cast: true, tag: 'fittings' });
  if (glow.i.length) items.push({ mesh: gfx.mesh(glow.build()), prog: 'c25glow', blend: 'add', visible: true, uniforms: { uGlowI: 1 }, tag: 'energy', layer: 1 });
  const hex = hexField(gfx, t, () => true, [0.5, 0.75, 1]);
  const gt = gates(gfx, t), pk = pickups(gfx, t), rg = routeGuides(gfx, t, { colL: [1, 0.55, 0.2], colR: [0.35, 0.75, 1], corners: () => [0, 1, 2, 3], open: () => true });
  items.push(...hex.items, ...gt.items, ...pk.items, ...rg.items);

  const notes = [['hangar', 'Main Hangar'], ['deck', 'Gun Deck Corridors'], ['lift1', 'Lift Shaft'], ['reactor', 'The Reactor'], ['conduit', 'Coolant Conduits'], ['hangar2', 'Starboard Hangar: Hull Breach'], ['hall', 'Assembly Hall'], ['battery', 'Main Battery'], ['cargo', 'Cargo Hold'], ['engine', 'Engine Room'], ['spine', 'The Spine'], ['shield', 'Shield Generator']]
    .map(([tag, text]) => ({ i: tag === 'hangar' ? 0 : at(tag)[0], text }));
  let lastTi = -1; const notice = me => { if (!me || me.wrecked || me.lap > 1) return null; const ti = me.ti, prev = lastTi; lastTi = ti; if (prev < 0 || ti === prev) return null;
    for (const n of notes) if (n.i > prev && n.i <= ti && ti - prev < 40) return { text: n.text, style: '', dur: 1.8 }; return null; };

  const fr = new Frustum(), sfx = []; let sparkT = 0, fireT = 0;
  return { items, env, notice, W, sfx, camera: { intro: cruiserIntro(), enclosed: true, vantage: VANTAGE },
    cull(cam) { fr.set(cam, gfx); const seen = hullSeen(cam.pos); for (const it of HULL.items) it.visible = seen; }, // V27: the hull only where it can be seen
    hexState: me => { hex.state.ship.copy(me ? me.ship.pos : v3(0, 0, 0)); return hex.state; }, hexHit: (p, time) => hex.hit(p, time),
    update(dt, time, race, fx, cam) {
      gt.update(race, time); pk.update(dt, time, fx); rg.update(fx, cam, race, time);
      const rt = race ? race.time : time, inRace = race && race.state === 'racing';
      // the alarm: a slow red pulse over everything; the fittings' light flickers where the ship is hurt
      U.uFit[3] = 0.5 + 0.5 * Math.sin(time * 3.1); U.uFit[0] = 0.9; U.uFit[1] = 0.95; U.uFit[2] = 1.05;
      beamN = 0; fbN = 0; for (const b of beams) b.visible = false; for (const f of fballs) f.visible = false;
      // the guns recoil and flash
      for (const g of guns) { const u = (time * 0.45 + g.ph) % 1, rec = u < 0.06 ? u / 0.06 : Math.max(0, 1 - (u - 0.06) / 0.5); g.it.pos.copy(g.base).addScaled(g.dir, -rec * 3);
        if (fx && u < 0.05 && cam && cam.pos.dist(g.base) < 700) { const m = g.base.clone().addScaled(g.dir, 16); fx.bbAdd.add(m.x, m.y, m.z, 9, 3, 2, 1, 1); } }
      // outside: the fleet passing, fighters swarming, bolts both ways, explosions
      const mid = W.fleetMid, out = W.fleetOut, along = t.tan[at('hangar')[60]];
      for (const f of fleet) { const a = time * f.sp + f.ph; f.pos.copy(mid).addScaled(out, f.d + Math.sin(a * 0.7) * 300).addScaled(along, Math.sin(a) * 1800 * f.side).addScaled(UP, f.h + Math.cos(a * 0.8) * 120);
        toward(along.clone().scale(Math.cos(a) * f.side).addScaled(out, -0.15), f.sh.full.quat); f.sh.lite.quat.copy(f.sh.full.quat); f.sh.update(gfx, cam, time, fx); }
      for (const fi of fighters) { const a = time * fi.sp + fi.ph, p = mid.clone().addScaled(out, fi.d + Math.sin(a * 1.3) * fi.r * 0.4).addScaled(along, Math.cos(a) * fi.r * 2).addScaled(UP, fi.h + Math.sin(a * 2.1) * 120);
        const v = along.clone().scale(-Math.sin(a) * 2).addScaled(out, Math.cos(a * 1.3) * 0.5).addScaled(UP, Math.cos(a * 2.1) * 0.5); p.x = Math.max(p.x, fighterEdge(p.z)); fi.it.pos.copy(p); toward(v, fi.it.quat); // V27: off the hull's port flank
        if (fx && cam && cam.pos.dist(p) < 6000) { const e = p.clone().addScaled(v.normalize(), -6); fx.bbAdd.add(e.x, e.y, e.z, 4, 0.4, 0.9, 2.2, 1); } }
      if (cam) { for (let k = 0; k < 14; k++) { const ph = (time * (0.7 + k * 0.05) + k * 0.31) % 1; if (ph > 0.25) continue;
          const tr = turrets[k % turrets.length], f = fleet[k % fleet.length], fi = fighters[k % fighters.length], tgt = k % 3 ? fi.it.pos : f.pos, from = k % 2 ? tr.c : tgt, to = k % 2 ? tgt : tr.c;
          const d = to.clone().sub(from), a = from.clone().addScaled(d, ph * 3); d.normalize(); beam(a, a.clone().addScaled(d, 120), k % 2 ? 1.6 : 1.2, k % 2 ? [1, 0.55, 0.15, 1] : [0.3, 0.75, 1, 1], 0.9); }
        if (fx && (fireT -= dt) < 0) { fireT = 0.5 + Math.random() * 1.5; const f = fleet[Math.floor(Math.random() * fleet.length)], p = f.pos.clone().add(v3((Math.random() - 0.5) * 200, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 200)); fx.explosion(p, null, 6); } }
      // V27: the hull's engines glowing and its running lights blinking, seen from outside or out of the hangars
      if (fx && cam && (!insideHull(cam.pos, 2) || inRoom(cam.pos))) { for (const e of HULL.engines) fx.bbAdd.add(e.p.x, e.p.y, e.p.z, e.r * 1.7, 0.3, 0.5, 1.3, 0.7);
        const on = time % 1.7 < 0.2; for (const l of HULL.lights) { if (l.kind !== 'amber' && !on) continue; const c = LIGHTC[l.kind]; fx.bbAdd.add(l.p.x, l.p.y, l.p.z, l.kind === 'amber' ? 5 : 16, c[0], c[1], c[2], 1); } }
      // fires and sparks in the starboard hangar and the damaged corridors
      if (fx && cam && W.fires) { for (const f of W.fires) { const d = cam.pos.dist(f.p); if (d > 700) continue; const fl = 0.9 + 0.1 * Math.sin(time * 1.7 + f.p.x); /* V31: a slow sway, not a flicker */
          fx.bbAdd.add(f.p.x, f.p.y + 2 * f.k, f.p.z, 4 * f.k * fl, 3.2, 1.3, 0.35, 1); fx.bbAdd.add(f.p.x, f.p.y + 4 * f.k, f.p.z, 2.4 * f.k, 2.4, 0.8, 0.2, 0.8 * fl);
          if (Math.random() < dt * 3) fx.smoke(v3(f.p.x, f.p.y + 4 * f.k, f.p.z), v3(0, 4, 0), 3 * f.k, 4, 0.08); } }
      if (fx && cam && race && (sparkT -= dt) < 0) { sparkT = 0.06; const me = race.player || race.racers[0]; if (me) { const i = t.wrapIdx(me.ti + 6 + Math.floor(Math.random() * 30)), d = dmgOf(i);
          if (d > 0.3 && Math.random() < d) { const side = Math.random() < 0.5 ? -1 : 1, p = FP(i, side * (wE(i) + 0.4), 2 * hE(i) * Math.random()); for (let k = 0; k < 6; k++) fx.spawn(p.x, p.y, p.z, (Math.random() - 0.5) * 16 - t.bin[i].x * side * 8, Math.random() * 10, (Math.random() - 0.5) * 16 - t.bin[i].z * side * 8, 0.5 + Math.random() * 0.4, 0.25, 0.05, 3, 1.8, 0.6, 1, true, 0.5, 0.04, 18); } } }
      // the hazards, where the simulation has them: a conduit glows and spits sparks, then bursts; wreckage falls and bursts
      for (const s of shells) { const st = inRace ? shellAt(s.o, rt) : { state: 0 }, o = s.o;
        if (st.state === 1 && fx && cam && cam.pos.dist(s.c) < 500) { const k = st.k, pulse = 0.55 + 0.45 * k; /* V31: swells steadily (it pulsed ever faster, a flicker) */ fx.bbAdd.add(s.wall.x, s.wall.y, s.wall.z, 2 + 4 * k * pulse, 2.5, 1.2, 0.4, 1);
          if (Math.random() < 0.5) fx.spawn(s.wall.x, s.wall.y, s.wall.z, (Math.random() - 0.5) * 14, Math.random() * 8, (Math.random() - 0.5) * 14, 0.4, 0.2, 0.05, 3, 1.6, 0.5, 1, true, 0.3, 0.04, 14); }
        if (st.state === 2) { fireball(s.c, st.rad, st.k, 1.4); const cyc = Math.floor((rt + o.phase) / o.period); if (cyc !== s.last) { s.last = cyc; if (fx) fx.explosion(s.c, null, 2.6); sfx.push({ kind: 'blast', pos: s.c.clone(), k: 1 }); } } }
      for (const w of wreckIts) { const o = w.o, st = inRace ? wreckAt(t, o, rt) : { state: 0 };
        if (st.state === 1) { w.it.pos.copy(FP(o.i, o.x, t.h[o.i] + st.y)); w.it.visible = true; w.it.quat.setAxisAngle(0.6, 0.48, 0.64, rt * 2.2 + o.i); if (fx && Math.random() < 0.8) fx.spawn(w.it.pos.x, w.it.pos.y + 2, w.it.pos.z, (Math.random() - 0.5) * 3, 10, (Math.random() - 0.5) * 3, 0.35, 3, 1, 3, 1.4, 0.4, 1, true); }
        else w.it.visible = false;
        if (st.state === 2) { const c = FP(o.i, o.x, t.h[o.i] + st.y); fireball(c, st.rad, st.k, 1.3); const cyc = Math.floor((rt + o.phase) / o.period); if (cyc !== w.last) { w.last = cyc; if (fx) fx.explosion(c, null, 2.5); sfx.push({ kind: 'blast', pos: c.clone(), k: 0.8 }); } } }
      void projPx;
    } };
}
