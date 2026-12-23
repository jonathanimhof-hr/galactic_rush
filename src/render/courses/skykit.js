// GALACTIC RUSH V18 — the kit of Skyreach, the world of floating islands: its own shader programs (the rock of the
// islands' cliffs and undersides and of the stone pillars, the red sand of the desert mesa, the sea of cloud far below),
// registered on the renderer next to its existing programs (gfx.js is unchanged: the programs read the scene uniforms it
// already supplies; the vertex shader and the lighting block are the V9 kit's own), and the generators of the islands
// and pillars (raw meshes: position, normal, colour, material). Nothing here is used by the other ten courses or the
// Battle Royale arenas.
import { Vec3 } from '../../math.js';
import { VS, LIGHT, fbm2 } from './v9kit.js';

// ---------------------------------------------------------------- rock
// Sedimentary rock in strata: bands of lighter and darker beds with thin ledges between them, wavering with the noise;
// rain streaks running down the faces; moss and grass lodged on the ledges and up-facing rock; darker, damp rock with
// hanging moss on the undersides; wet streaks under waterfalls. Colour rgb: the rock's own colour; material x strata
// contrast, y moss, z wet streaks, w underside (0 the sunlit top of a cliff .. 1 the tip of an island's underside).
const ROCK_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); vec3 gn = cross(dFdx(vW), dFdy(vW)); if (dot(gn, v) < 0.) gn = -gn; if (dot(n0, gn) < 0.) n0 = -n0;
  float fw = length(fwidth(vW)), kA = 1. - smoothstep(.35, 1.4, fw*.05), kB = 1. - smoothstep(.35, 1.4, fw*.22), kD = 1. - smoothstep(.35, 1.4, fw*1.1);
  vec3 an = abs(n0); vec2 cp = an.y > .72 ? vW.xz : (an.x > an.z ? vW.zy : vW.xy);
  vec4 R1 = texture(uNoise, vec3(cp*.028, .29)), R2 = texture(uNoise, vec3(cp*.14, .71)), R3 = texture(uNoise, vec3(cp*.7, .53));
  vec4 C = texture(uNoise, vec3(vW.xz*.0021, vW.y*.0009 + .11));
  // the beds: thickness and colour vary with the noise, so the strata waver and pinch out across a face
  float ly = (vW.y + (R1.g - .5)*16. + (C.r - .5)*40.)/(5. + 4.*R1.b), bed = floor(ly), fb = fract(ly), hb = fract(sin(bed*12.9898)*43758.5453);
  vec3 alb = vC.rgb*(.78 + .38*hb*vM.x + .22*(1. - vM.x))*(.84 + .3*mix(.5, R2.g, kB))*(.9 + .2*mix(.5, R3.r, kD));
  alb = mix(alb, alb*vec3(1.12, 1.03, .9), smoothstep(.55, .8, C.g)*.45);
  float ledge = (1. - smoothstep(0., .09, fb))*kA, lip = smoothstep(.9, 1., fb)*kA;
  alb *= 1. - ledge*.35*vM.x;
  // rain streaks down the faces
  float st = texture(uNoise, vec3(dot(vW.xz, vec2(.07, .05)), vW.y*.006, .83)).r, steep = 1. - an.y;
  alb = mix(alb, alb*.62, smoothstep(.55, .8, st)*steep*.55*kA);
  // damp undersides: darker, cooler, hanging moss in tufts
  float uw = vM.w; alb = mix(alb, alb*vec3(.62, .66, .64), uw*.55);
  float hang = uw*smoothstep(.55, .75, R2.b + (R1.r - .5)*.4)*kB;
  alb = mix(alb, vec3(.13, .19, .08)*(.8 + .4*R3.g), hang*.7);
  // moss and grass on the ledges and up-facing rock
  float up = smoothstep(.35, .75, n0.y + ledge*.4 + (R2.r - .5)*.3), mo = clamp(vM.y*up*smoothstep(.35, .6, R1.a + C.b*.4), 0., 1.);
  vec3 moss = mix(vec3(.17, .24, .07), vec3(.28, .33, .12), R3.b)*(.8 + .4*R2.g);
  alb = mix(alb, moss, mo*.9);
  // wet streaks under the falls
  float wet = vM.z*smoothstep(.4, .7, st + .2); alb *= 1. - wet*.45;
  float rough = mix(.86, .35, wet), ao = (.75 + .25*mix(.5, R1.b, kA))*(1. - uw*.35)*(1. - ledge*.3);
  vec3 n = normalize(n0 + vec3(R2.r - .5, (R2.g - .5)*.6 - ledge*.9 + lip*.4, R2.b - .5)*.55*kB + vec3(R3.g - .5, 0., R3.r - .5)*.3*kD);
  vec3 col = lit(alb, rough, 0., n, v, vW, ao);
  o = vec4(fogged(col, vW, 0.), 1.); }`;

// ---------------------------------------------------------------- desert sand
// The red mesa: sand from deep orange to rust, rippled across the wind with dunes in drifts; pale cracked hardpan in the
// hollows; banded red and white sandstone where the ground is steep, with dark desert varnish; pebbles and dry tufts
// close up. Colour rgb: the sand's tint; material x rock bias, y ripples, z hardpan, w scrub.
const SAND_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); vec3 gn = cross(dFdx(vW), dFdy(vW)); if (dot(gn, v) < 0.) gn = -gn; if (dot(n0, gn) < 0.) n0 = -n0;
  float fw = length(fwidth(vW)), slope = 1. - n0.y, kA = 1. - smoothstep(.35, 1.4, fw*.06), kB = 1. - smoothstep(.35, 1.4, fw*.5), kD = 1. - smoothstep(.35, 1.4, fw*2.4);
  vec4 A = texture(uNoise, vec3(vW.xz*.05, .19)), B = texture(uNoise, vec3(vW.xz*.4, .43)), C = texture(uNoise, vec3(vW.xz*.004, .87)), D = texture(uNoise, vec3(vW.xz*2.4, .61));
  vec2 wd = vec2(.83, .56); float ph = dot(vW.xz, wd)*1.6 + (A.r - .5)*9. + (B.g - .5)*2.;
  float rip = sin(ph)*vM.y*kB, dune = (C.g - .5);
  vec3 sand = vec3(.66, .3, .14)*vC.rgb*(.86 + .24*mix(.5, A.g, kA) + .12*dune)*(.95 + .1*mix(.5, B.r, kB));
  sand = mix(sand, sand*vec3(1.1, 1.08, 1.05), smoothstep(.6, .8, C.r)*.4);
  vec3 alb = sand; float rough = .9, ao = 1.;
  vec3 n = normalize(n0 + vec3(wd.x, 0., wd.y)*rip*.22 + vec3(A.r - .5, 0., A.b - .5)*.25*kA);
  // hardpan: pale clay cracked into polygons
  float hp = vM.z*smoothstep(.5, .7, C.b + (A.a - .5)*.3);
  if (hp > .002) { vec2 q = vW.xz*.45; vec4 P = texture(uNoise, vec3(q*.25, .37)); float cr = smoothstep(.47, .5, abs(fract(q.x + P.r*1.7) - .5))*smoothstep(.47, .5, abs(fract(q.y + P.g*1.7) - .5));
    vec3 cl = vec3(.78, .6, .44)*(.9 + .15*B.g); cl *= 1. - (1. - cr)*.45*kB; alb = mix(alb, cl, hp); }
  // sandstone on steep ground: red and white beds, varnish streaks
  float rk = smoothstep(.32, .55, slope + vM.x*.4 + (A.r - .5)*.2);
  if (rk > .002) { vec2 cp = abs(n0.x) > abs(n0.z) ? vW.zy : vW.xy; vec4 R1 = texture(uNoise, vec3(cp*.04, .29)), R2 = texture(uNoise, vec3(cp*.22, .71));
    float ly = (vW.y + (R1.g - .5)*6.)/(3.5 + 2.5*R1.b), bed = floor(ly), hb = fract(sin(bed*7.13)*43758.5453), fb = fract(ly);
    vec3 rc = mix(vec3(.62, .26, .12), vec3(.86, .66, .48), smoothstep(.7, .9, hb))*(.85 + .3*R2.g);
    float varn = smoothstep(.55, .8, texture(uNoise, vec3(cp.x*.08, cp.y*.008, .83)).r); rc = mix(rc, rc*vec3(.45, .32, .28), varn*.5);
    rc *= 1. - (1. - smoothstep(0., .08, fb))*.3*kA;
    alb = mix(alb, rc, rk); rough = mix(rough, .82, rk); ao = mix(ao, .75 + .25*R1.b, rk);
    n = normalize(mix(n, normalize(n0 + vec3(R2.r - .5, -(1. - smoothstep(0., .08, fb))*.8, R2.b - .5)*.6*kA), rk)); }
  // pebbles and dry tufts, close up
  float pb = step(.88, D.r)*kD*(1. - rk); alb = mix(alb, vec3(.35, .22, .16)*(.7 + .6*D.g), pb*.8);
  float tf = vM.w*step(.83, D.b)*smoothstep(.5, .7, B.a)*kD*(1. - rk); alb = mix(alb, vec3(.62, .52, .28)*(.8 + .4*D.a), tf);
  vec3 col = lit(alb, rough, 0., n, v, vW, ao);
  o = vec4(fogged(col, vW, 0.), 1.); }`;

// ---------------------------------------------------------------- the sea of cloud
// A floor of cumulus far below the islands: the mesh carries the billows (rounded mounds tens of metres high), the
// shader the soft light on them: bright where the sun falls, blue-grey in their own shade, a silver rim against the sun,
// fine cauliflower detail only close up; in the troughs between them the cloud thins into the blue haze of the depth.
// Colour r: how deep in a trough (0 top .. 1 floor of the trough). uCloudSea: x detail scale, y drift, z, w unused.
const CLOUD_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
uniform vec4 uCloudSea;
void main(){
  vec3 v = normalize(uCam - vW); float fw = length(fwidth(vW)), kA = 1. - smoothstep(.3, 1.5, fw*.02), kB = 1. - smoothstep(.3, 1.5, fw*.08);
  vec2 q = vW.xz*uCloudSea.x + vec2(uTime*uCloudSea.y, uTime*uCloudSea.y*.6);
  vec4 A = texture(uNoise, vec3(q, .23)), B = texture(uNoise, vec3(q*3.1 + .31, .57)), C = texture(uNoise, vec3(q*9.3 + .77, .81));
  vec3 n = normalize(normalize(vN) + vec3(A.r - .5, 0., A.g - .5)*.5*kA + vec3(B.r - .5, 0., B.g - .5)*.3*kB + vec3(C.r - .5, 0., C.g - .5)*.12*kB);
  float nl = dot(n, uSunDir), wrap = clamp((nl + .45)/1.45, 0., 1.), back = pow(clamp(dot(-v, uSunDir), 0., 1.), 4.)*(1. - abs(dot(n, v)));
  vec3 skyI = textureLod(uEnv, vec3(0., 1., 0.), 4.).rgb*uEnvInt;
  float trough = clamp(vC.r + (A.b - .5)*.25, 0., 1.);
  vec3 lit = vec3(1., .985, .96)*(uSunCol*(.18 + .5*wrap*wrap) + skyI*1.05);
  vec3 shade = vec3(.6, .67, .8)*(skyI*1.2 + uSunCol*.06);
  vec3 cloud = mix(shade, lit, smoothstep(.05, .95, wrap*(1. - trough*.6) + (B.b - .5)*.12*kB)) + uSunCol*back*.35;
  vec3 haze = vec3(.42, .52, .68)*(skyI*1.1 + .05);
  vec3 col = mix(cloud, haze, smoothstep(.55, 1., trough)*.8);
  o = vec4(fogged(col, vW, 0.), 1.); }`;

export function ensureSkyPrograms(gfx) {
  if (gfx.P.c18rock) return gfx.P;
  gfx.P.c18rock = gfx.prog(VS, ROCK_FS); gfx.P.c18sand = gfx.prog(VS, SAND_FS); gfx.P.c18cloud = gfx.prog(VS, CLOUD_FS);
  return gfx.P;
}

// ---------------------------------------------------------------- a raw mesh under construction
export class Raw {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; }
  get count() { return this.p.length / 3; }
  append(r) { const o = this.p.length / 3; for (const [d, q] of [[this.p, r.p], [this.n, r.n], [this.c, r.c], [this.m, r.m]]) for (let k = 0; k < q.length; k++) d.push(q[k]); for (const k of r.i) this.i.push(k + o); return this; }
  vert(x, y, z, c, m) { this.p.push(x, y, z); this.n.push(0, 0, 0); this.c.push(c[0], c[1], c[2], c[3] ?? 1); this.m.push(m[0], m[1], m[2], m[3]); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // smooth normals from the faces (area weighted), then each oriented by a hint direction function (outward)
  normals(out) {
    const P = this.p, N = this.n, I = this.i;
    for (let k = 0; k < I.length; k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; } }
    for (let q = 0; q < N.length; q += 3) { let x = N[q], y = N[q + 1], z = N[q + 2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      if (out) { const o = out(P[q], P[q + 1], P[q + 2]); if (x * o[0] + y * o[1] + z * o[2] < 0) { x = -x; y = -y; z = -z; } }
      N[q] = x; N[q + 1] = y; N[q + 2] = z; }
    return this;
  }
  bounds() { let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; const P = this.p; for (let k = 0; k < P.length; k += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], P[k + a]); hi[a] = Math.max(hi[a], P[k + a]); }
    return { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2, r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 }; }
  mesh(gfx) { return gfx.mesh({ pos: Float32Array.from(this.p), nor: Float32Array.from(this.n), col: Float32Array.from(this.c), mat: Float32Array.from(this.m), idx: new Uint32Array(this.i) }); }
  // triangles as flat arrays (for the collision audit and the clearance checks)
  get empty() { return this.i.length === 0; }
}

// ---------------------------------------------------------------- a floating island
// Star-shaped round its centre (cx, cz): the outline R(a) (a: angle in plan, x = cos a, z = sin a), the top surface
// top(x, z) on a polar grid out to the rim (rounded off over its last metres), then the cliff and the underside on the
// same angular grid: nearly vertical for the first part of its depth, then tapering in strata and ledges to one or
// more hanging tips (depth(a) from the rim down). fix(x, y, z, part) may move a vertex (the course's corridor); it
// returns the new y or null. Returns { top: Raw, under: Raw, rimY: Float32Array, ring } (top: the ground's program,
// under: the rock's).
export function islandMesh(o) {
  const NA = o.na ?? 256, K = o.rings ?? 48, L = o.layers ?? 40, cx = o.cx, cz = o.cz, top = new Raw(), under = new Raw();
  const Rs = new Float32Array(NA), rimY = new Float32Array(NA), Ds = new Float32Array(NA);
  for (let j = 0; j < NA; j++) { const a = j / NA * Math.PI * 2; Rs[j] = o.R(a); Ds[j] = o.depth(a); }
  const dir = j => { const a = j / NA * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; };
  const rim = o.rim ?? 10, upd = o.fix || (() => null);
  // the top: a centre vertex and K rings (denser toward the rim)
  const HY = new Float32Array((K + 1) * NA);
  const topIdx = []; const centreY = o.top(cx, cz); { const y = upd(cx, centreY, cz, 'top') ?? centreY; HY.fill(y, 0, NA); const a = o.groundAttr(cx, cz, y, 0, 1); topIdx.push(top.vert(cx, y, cz, a.c, a.m)); }
  for (let k = 1; k <= K; k++) { const u = Math.pow(k / K, 0.8), row = [];
    for (let j = 0; j < NA; j++) { const [dx, dz] = dir(j), r = Rs[j] * u, x = cx + dx * r, z = cz + dz * r; let y = o.top(x, z);
      const toRim = Rs[j] * (1 - u); if (toRim < rim) { const e = 1 - toRim / rim; y -= (o.rimDrop ?? 4) * e * e; }
      const y2 = upd(x, y, z, 'top'); if (y2 != null) y = y2; if (k === K) rimY[j] = y; HY[k * NA + j] = y;
      const at = o.groundAttr(x, z, y, toRim, u); row.push(top.vert(x, y, z, at.c, at.m)); }
    topIdx.push(row); }
  for (let j = 0; j < NA; j++) top.tri(topIdx[0], topIdx[1][(j + 1) % NA], topIdx[1][j]);
  for (let k = 1; k < K; k++) for (let j = 0; j < NA; j++) { const j1 = (j + 1) % NA; top.quad(topIdx[k][j], topIdx[k][j1], topIdx[k + 1][j1], topIdx[k + 1][j]); }
  // the cliff and the underside
  const rows = [], seed = o.seed ?? 1;
  for (let l = 0; l <= L; l++) { const v = l / L, row = [];
    for (let j = 0; j < NA; j++) { const [dx, dz] = dir(j), a = j / NA * Math.PI * 2, D = Ds[j];
      const y0 = rimY[j] - (l === 0 ? 0 : 0.5), y = y0 - D * Math.pow(v, 1.15);
      // the profile: a near-vertical cliff over its first part, then the taper to the tip; ledges at the strata
      const cliff = o.cliff ?? 0.14, sh = v < cliff ? 1 - 0.12 * (v / cliff) : 0.88 * Math.pow(Math.max(0, 1 - (v - cliff) / (1 - cliff)), o.taper ?? 0.62);
      const n1 = fbm2(a * 6 + seed, y / 40, seed + 3, 3), n2 = fbm2(a * 22 + seed * 3, y / 9, seed + 9, 2), step = (Math.floor((y + n1 * 9) / 7) % 2) ? 1 : 0;
      let r = Rs[j] * sh * (1 + (n1 - 0.5) * 0.16 * Math.min(1, v * 6)) + (n2 - 0.5) * 5 * Math.min(1, v * 8) + step * 1.6 * Math.min(1, v * 8);
      if (l === 0) r = Rs[j];
      r = Math.max(0.5, r); let x = cx + dx * r, z = cz + dz * r, yy = y;
      const y2 = upd(x, yy, z, 'under'); if (y2 != null) yy = y2;
      const at = o.rockAttr(x, yy, z, v); row.push(under.vert(x, yy, z, at.c, at.m)); }
    rows.push(row); }
  for (let l = 0; l < L; l++) for (let j = 0; j < NA; j++) { const j1 = (j + 1) % NA; under.quad(rows[l][j], rows[l + 1][j], rows[l + 1][j1], rows[l][j1]); }
  // the tip: a fan to a point below the lowest ring
  { let sx = 0, sy = 1e9, sz = 0; for (let j = 0; j < NA; j++) { const q = rows[L][j] * 3; sx += under.p[q]; sz += under.p[q + 2]; sy = Math.min(sy, under.p[q + 1]); }
    const at = o.rockAttr(sx / NA, sy - 6, sz / NA, 1), tip = under.vert(sx / NA, sy - 6, sz / NA, at.c, at.m); for (let j = 0; j < NA; j++) under.tri(rows[L][j], tip, rows[L][(j + 1) % NA]); }
  top.normals(() => [0, 1, 0]);
  under.normals((x, y, z) => { const dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz) || 1; return [dx / l, -0.3, dz / l]; });
  // the ground's height at a point of the top (bilinear on the polar grid), null outside the rim
  const hAt = (x, z) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz); let a = Math.atan2(dz, dx); if (a < 0) a += Math.PI * 2;
    const fj = a / (Math.PI * 2) * NA, j0 = Math.floor(fj) % NA, j1 = (j0 + 1) % NA, fa = fj - Math.floor(fj), Rr = Rs[j0] * (1 - fa) + Rs[j1] * fa; if (d >= Rr) return null;
    const fk = Math.pow(d / Rr, 1 / 0.8) * K, k0 = Math.min(K - 1, Math.floor(fk)), fu = fk - k0, g = (k, j) => HY[k * NA + j];
    return (g(k0, j0) * (1 - fa) + g(k0, j1) * fa) * (1 - fu) + (g(k0 + 1, j0) * (1 - fa) + g(k0 + 1, j1) * fa) * fu; };
  const toRim = (x, z) => { const dx = x - cx, dz = z - cz; let a = Math.atan2(dz, dx); if (a < 0) a += Math.PI * 2; const j = Math.round(a / (Math.PI * 2) * NA) % NA; return Rs[j] - Math.hypot(dx, dz); };
  return { top, under, rimY, Rs, NA, hAt, toRim };
}

// ---------------------------------------------------------------- a stone pillar
// A tower of rock rising from the depths: its radius along its height r(y) from a base radius with strata ledges,
// erosion grooves and a slight lean, a cap of ground on top. Returns { rock: Raw, cap: Raw } (cap: the ground's program).
export function pillarMesh(o) {
  const NA = o.na ?? 48, y0 = o.y0, y1 = o.y1, H = y1 - y0, L = Math.max(8, Math.ceil(H / (o.dy ?? 10))), rock = new Raw(), cap = new Raw(), rows = [], seed = o.seed ?? 1;
  const lean = o.lean ?? [0, 0];
  for (let l = 0; l <= L; l++) { const u = l / L, y = y0 + H * u, row = [], cxl = o.x + lean[0] * u * H, czl = o.z + lean[1] * u * H;
    for (let j = 0; j < NA; j++) { const a = j / NA * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), n1 = fbm2(ca * 1.6 + seed, sa * 1.6 + y / 90, seed + 5, 3), n2 = fbm2(ca * 5 + seed, sa * 5 + y / 14, seed + 7, 2), st = (Math.floor((y + n1 * 14) / Math.max(8 + seed % 5, 2.6 * (o.dy ?? 10))) % 2) ? 1 : 0; // a bed at least 2.6 rings deep (no aliasing)
      // fissures: narrow grooves down the tower at a few angles
      let fis = 0; for (let f = 0; f < 4; f++) { const fa = (seed * 1.7 + f * 1.9) % (Math.PI * 2), d = Math.atan2(Math.sin(a - fa), Math.cos(a - fa)); fis += Math.exp(-d * d / 0.006) * (0.5 + 0.5 * Math.sin(y / 40 + f)); }
      let r = o.r(u) * (1 + (n1 - 0.5) * 0.5 - fis * 0.16) + (n2 - 0.5) * o.r(u) * 0.14 + st * o.r(u) * 0.06;
      if (u > 0.985) r *= 0.96;
      const x = cxl + Math.cos(a) * r, z = czl + Math.sin(a) * r, at = o.rockAttr(x, y, z, u); row.push(rock.vert(x, y, z, at.c, at.m)); }
    rows.push(row); }
  for (let l = 0; l < L; l++) for (let j = 0; j < NA; j++) { const j1 = (j + 1) % NA; rock.quad(rows[l][j], rows[l][j1], rows[l + 1][j1], rows[l + 1][j]); }
  // the cap: a gently domed disc over the top ring
  { const cxl = o.x + lean[0] * H, czl = o.z + lean[1] * H, ring = rows[L]; let ty = 0; for (const q of ring) ty += rock.p[q * 3 + 1]; ty /= NA;
    const R = Math.max(...ring.map(q => Math.hypot(rock.p[q * 3] - cxl, rock.p[q * 3 + 2] - czl))), ca = o.capAttr(cxl, ty + R * 0.08, czl, 0), c0 = cap.vert(cxl, ty + R * 0.08, czl, ca.c, ca.m), mid = [];
    for (const q of ring) { const x = rock.p[q * 3], y = rock.p[q * 3 + 1], z = rock.p[q * 3 + 2], mx = cxl + (x - cxl) * 0.6, mz = czl + (z - czl) * 0.6, a1 = o.capAttr(mx, y + R * 0.06, mz, 0.6); mid.push(cap.vert(mx, y + R * 0.06, mz, a1.c, a1.m)); }
    const edge = ring.map(q => { const x = rock.p[q * 3], y = rock.p[q * 3 + 1], z = rock.p[q * 3 + 2], a1 = o.capAttr(x, y + 0.3, z, 1); return cap.vert(x, y + 0.3, z, a1.c, a1.m); });
    for (let j = 0; j < NA; j++) { const j1 = (j + 1) % NA; cap.tri(c0, mid[j1], mid[j]); cap.quad(mid[j], mid[j1], edge[j1], edge[j]); } }
  rock.normals((x, y, z) => [x - o.x, 0, z - o.z]); cap.normals(() => [0, 1, 0]);
  // a point on the face at angle a (plan) and height y, and the face's outward direction there
  const surf = (a, y) => { const l = clamp01((y - y0) / H) * L, j = Math.round(((a / (Math.PI * 2)) % 1 + 1) % 1 * NA) % NA, l0 = Math.min(L - 1, Math.floor(l)), f = l - l0, q0 = rows[l0][j] * 3, q1 = rows[l0 + 1][j] * 3, P = rock.p, Nn = rock.n;
    return { p: new Vec3(P[q0] + (P[q1] - P[q0]) * f, P[q0 + 1] + (P[q1 + 1] - P[q0 + 1]) * f, P[q0 + 2] + (P[q1 + 2] - P[q0 + 2]) * f), n: new Vec3(Nn[q0], Nn[q0 + 1], Nn[q0 + 2]) }; };
  return { rock, cap, top: y1, surf };
}

export const v3 = (x, y, z) => new Vec3(x, y, z);
const clamp01 = x => Math.max(0, Math.min(1, x));
