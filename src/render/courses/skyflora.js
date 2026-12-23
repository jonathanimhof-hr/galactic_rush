// GALACTIC RUSH V18 — the trees of Skyreach's islands: Eden Prime's tree meshes and their instanced, level-of-detail
// sets (src/render/courses/edenflora.js, copied here so that Eden Prime's own code stays exactly as it is), fed with a
// list of trees placed by skyreach.js. kind: 0 broadleaf (crown variant v 0/1), 1 conifer, 2 cypress, 3 small round
// tree, 4 willow-like drooping crown (the rainforest's giants); near: within the band that casts shadows.
import { Quat, mat4 } from '../../math.js';
import { Geo } from '../geo.js';
import { v3 } from './common.js';
import { NearFirst } from './canopy.js';
import { woodTube, crownCluster, blob } from './v10kit.js';
import { conifer, cypress } from './edenkit.js';

const BARK = [[0.34, 0.27, 0.2], [0.4, 0.33, 0.25], [0.3, 0.26, 0.22], [0.45, 0.4, 0.34]];
const WIND = { uWindL: [0.55, 0, 0, 0], uDapple: [0, 300, 0.01, 0] }, DAP = { uDapple: [0, 300, 0.01, 0] };

export function buildTrees(gfx, trees, items) {
  // ---------------------------------------------------------------- meshes (unit size), levels of detail
  const trunkMesh = [[10, [0, 0.08, 0.3, 0.6, 1]], [6, [0, 0.3, 1]], [4, [0, 1]]].map(([seg, us]) => { const g = new Geo(); g.M = [0, 0, 1, 0]; woodTube(g, us.map(u => v3(0, u, 0)), us.map(u => 1 - 0.45 * u + (u < 0.08 ? 0.4 * (1 - u / 0.08) : 0)), seg, [1, 1, 1, 0.3], 0, false); return g.build(); });
  const crownMesh = [0, 1].map(v => [[12, 2, 2], [9, 1, 1], [5, 0, 0]].map(([n, d, cd]) => { const g = new Geo(); crownCluster(g, v3(0, 0, 0), 0.92, 5 + v * 9, [1, 1, 1], n, d, { squash: v ? 0.78 : 0.62, sway: 0.22, coreDetail: cd }); return g.build(); }).concat([(() => { const g = new Geo(); blob(g, v3(0, 0, 0), 0.95, 77 + v, [1, 1, 1], { detail: 0, squash: v ? 0.75 : 0.62, sway: 0.2 }); return g.build(); })()]));
  const conMesh = [conifer(8, 12, 3), conifer(6, 8, 3), conifer(4, 6, 3), conifer(2, 5, 3)];
  const cypMesh = [cypress(2, 3), cypress(1, 3), cypress(0, 3)];
  const willowMesh = [[10, 2], [7, 1], [4, 0]].map(([n, d]) => { const g = new Geo(); crownCluster(g, v3(0, 0, 0), 0.92, 31, [1, 1, 1], n, d, { squash: 0.9, sway: 0.45, coreDetail: d }); for (let k = 0; k < g.p.length; k += 3) { if (g.p[k + 1] < 0) g.p[k + 1] *= 1.6; } return g.build(); });
  const sets = [], m = mat4.create(), q = new Quat(), qt = new Quat();
  const nearShadows = set => { for (let l = 2; l < set.items.length; l++) set.items[l].cast = false; return set; };
  for (const nearSet of [true, false]) {
    const list = trees.filter(tr => tr.near === nearSet), cast = nearSet;
    const nT = Math.max(1, list.filter(tr => tr.kind !== 2).length), trunks = nearShadows(new NearFirst(gfx, [{ mesh: gfx.mesh(trunkMesh[0], nT), px: 500 }, { mesh: gfx.mesh(trunkMesh[1], nT), px: 120 }, { mesh: gfx.mesh(trunkMesh[2], nT), px: 0 }], nT, { prog: 'v10barkTree', cast, cullPx: 6 }));
    const crowns = [0, 1].map(v => { const n = Math.max(1, list.filter(tr => (tr.kind === 0 || tr.kind === 3) && tr.v === v).length); return nearShadows(new NearFirst(gfx, [{ mesh: gfx.mesh(crownMesh[v][0], n), px: 150 }, { mesh: gfx.mesh(crownMesh[v][1], n), px: 55 }, { mesh: gfx.mesh(crownMesh[v][2], n), px: 20 }, { mesh: gfx.mesh(crownMesh[v][3], n), px: 0 }], n, { prog: 'v10leaf', cast, cullPx: 1.2 })); });
    const nC = Math.max(1, list.filter(tr => tr.kind === 1).length), cons = nearShadows(new NearFirst(gfx, [{ mesh: gfx.mesh(conMesh[0], nC), px: 160 }, { mesh: gfx.mesh(conMesh[1], nC), px: 60 }, { mesh: gfx.mesh(conMesh[2], nC), px: 22 }, { mesh: gfx.mesh(conMesh[3], nC), px: 0 }], nC, { prog: 'v10leaf', cast, cullPx: 1.2 }));
    const nY = Math.max(1, list.filter(tr => tr.kind === 2).length), cyps = nearShadows(new NearFirst(gfx, [{ mesh: gfx.mesh(cypMesh[0], nY), px: 120 }, { mesh: gfx.mesh(cypMesh[1], nY), px: 40 }, { mesh: gfx.mesh(cypMesh[2], nY), px: 0 }], nY, { prog: 'v10leaf', cast, cullPx: 1.2 }));
    const nW = Math.max(1, list.filter(tr => tr.kind === 4).length), wils = nearShadows(new NearFirst(gfx, [{ mesh: gfx.mesh(willowMesh[0], nW), px: 140 }, { mesh: gfx.mesh(willowMesh[1], nW), px: 45 }, { mesh: gfx.mesh(willowMesh[2], nW), px: 0 }], nW, { prog: 'v10leaf', cast, cullPx: 1.2 }));
    for (const tr of list) { const bk = BARK[Math.floor(tr.rot * 7) % BARK.length].map(c => c * (0.8 + 0.4 * ((tr.rot * 13) % 1)));
      const tint = 0.82 + 0.36 * ((tr.rot * 5.3) % 1), col = tr.col.map(c => c * tint);
      if (tr.kind === 2) { q.setAxisAngle(0, 1, 0, tr.rot); mat4.compose(m, v3(tr.x, tr.fy - 0.5, tr.z), q, tr.cr, tr.H, tr.cr); cyps.add(m, tr.x, tr.fy + tr.H / 2, tr.z, tr.H * 0.55, col[0], col[1], col[2]); continue; }
      const crownC = tr.kind === 1 ? null : v3(tr.x, tr.fy + tr.H - tr.cr * 0.75, tr.z), topT = tr.kind === 1 ? tr.fy + tr.H * 0.55 : crownC.y - tr.cr * 0.2, L = topT - tr.fy + 2, lean = (tr.rot % 0.1) - 0.05;
      q.setAxisAngle(0, 1, 0, tr.rot); qt.setAxisAngle(Math.cos(tr.rot), 0, Math.sin(tr.rot), lean * 0.6); q.premultiply(qt);
      mat4.compose(m, v3(tr.x, tr.fy - 2, tr.z), q, tr.tr, L, tr.tr); trunks.add(m, tr.x, tr.fy + L / 2, tr.z, L / 2 + tr.tr, bk[0], bk[1], bk[2]);
      q.setAxisAngle(0, 1, 0, tr.rot);
      if (tr.kind === 1) { mat4.compose(m, v3(tr.x, tr.fy + tr.H * 0.08, tr.z), q, tr.cr, tr.H * 0.94, tr.cr); cons.add(m, tr.x, tr.fy + tr.H * 0.5, tr.z, tr.H * 0.55, col[0], col[1], col[2]); }
      else if (tr.kind === 4) { mat4.compose(m, crownC, q, tr.cr, tr.cr, tr.cr); wils.add(m, crownC.x, crownC.y, crownC.z, tr.cr * 1.3, col[0], col[1], col[2]); }
      else { mat4.compose(m, crownC, q, tr.cr, tr.cr * (tr.kind === 3 ? 0.8 : 1), tr.cr); crowns[tr.v].add(m, crownC.x, crownC.y, crownC.z, tr.cr * 1.2, col[0], col[1], col[2]); } }
    for (const it of trunks.items) it.uniforms = DAP; for (const s of [...crowns, cons, cyps, wils]) for (const it of s.items) it.uniforms = WIND;
    for (const s of [trunks, ...crowns, cons, cyps, wils]) { for (const it of s.items) it.tag = nearSet ? 'trees near' : 'trees'; sets.push(s); items.push(...s.items); } }


  // ---------------------------------------------------------------- the two ancient trees in the boulevard: the trunk exactly
  // the obstacle's radius along the corridor's up axis through it, buttress roots on the paving below, limbs and a crown
  // of blossom spreading above the roof (none of it reaches into the corridor)
  return { count: trees.length, cull(fr) { for (const s of sets) s.update(fr); } };
}
