// GALACTIC RUSH V17 — the kit of Cryost, the ice world: its own shader programs (snow-covered land, sea ice with its
// floes and the cracks ships leave in it, glacier ice, panes of thin ice, the whiteout's veil), registered on the
// renderer next to its existing programs (gfx.js is unchanged: the programs read the scene uniforms it already
// supplies; the vertex shader and the lighting block are the V9 kit's own), and geometry helpers. Nothing here is used
// by the other nine courses or the Battle Royale arenas.
import { Vec3 } from '../../math.js';
import { VS, LIGHT, fbm2 } from './v9kit.js';

// ---------------------------------------------------------------- the land
// Snow first: bright, with wind-carved ridges (sastrugi) running across the wind and drifts; a glazed crust polished by
// the wind on the exposed flats; glacier ice showing blue through it with dirt bands; moraine gravel in streaks; dark
// basalt on steep faces with snow lodged on its ledges and in its cracks; glints of crystals close up.
// Colour rgb: the snow's tint; material x glacier ice, y rock bias, z wind glaze, w moraine.
const SNOW_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
uniform vec3 uWindDir;
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); vec3 gn = cross(dFdx(vW), dFdy(vW)); if (dot(gn, v) < 0.) gn = -gn; if (dot(n0, gn) < 0.) n0 = -n0;
  float fw = length(fwidth(vW)), slope = 1. - n0.y;
  float kA = 1. - smoothstep(.35, 1.4, fw*.06), kB = 1. - smoothstep(.35, 1.4, fw*.4), kD = 1. - smoothstep(.35, 1.4, fw*2.2);
  vec2 wd = normalize(uWindDir.xz + vec2(1e-4)), wq = vec2(dot(vW.xz, wd), dot(vW.xz, vec2(-wd.y, wd.x)));
  vec4 A = texture(uNoise, vec3(vW.xz*.06, .19)), B = texture(uNoise, vec3(vW.xz*.4, .43)), C = texture(uNoise, vec3(vW.xz*.004, .87)), D = texture(uNoise, vec3(vW.xz*2.2, .61));
  vec4 S1 = texture(uNoise, vec3(wq.x*.03, wq.y*.18, .33)), S2 = texture(uNoise, vec3(wq.x*.12, wq.y*.7, .51));
  vec3 snow = vec3(.9, .93, .97)*(.93 + .07*mix(.5, A.r, kA))*(.97 + .03*mix(.5, B.g, kB));
  vec3 n = normalize(n0 + vec3(wd.x, 0., wd.y)*((S1.r - .5)*.55*kA + (S2.g - .5)*.35*kB) + vec3(B.r - .5, 0., B.b - .5)*.12*kB);
  float rough = .62 - .1*kD, ao = 1.;
  vec3 alb = snow*vC.rgb;
  float gz = vM.z*smoothstep(.55, .75, C.g + (A.b - .5)*.4);
  alb = mix(alb, vec3(.7, .8, .9), gz*.55); rough = mix(rough, .18, gz);
  float gi = vM.x*smoothstep(.35, .65, C.r + (A.g - .5)*.3);
  if (gi > .002) { vec3 ice = vec3(.5, .68, .82)*(.85 + .2*mix(.5, B.r, kB)); float band = smoothstep(.45, .5, abs(fract(dot(vW.xz, vec2(.012, .004)) + C.b*.6) - .5));
    ice = mix(ice, ice*vec3(.7, .72, .75), band*.35); alb = mix(alb, ice, gi); rough = mix(rough, .22, gi); }
  float mo = vM.w*smoothstep(.45, .6, B.a*.5 + C.a*.7 - .1);
  if (mo > .002) { vec3 gr = vec3(.33, .31, .29)*(.7 + .5*mix(.5, D.r, kD)); alb = mix(alb, gr, mo); rough = mix(rough, .9, mo); }
  float rk = smoothstep(.42, .6, slope + (A.r - .5)*.25*kA + vM.y*.4);
  if (rk > .002) { vec2 cp = abs(n0.x) > abs(n0.z) ? vW.zy : vW.xy; vec4 R1 = texture(uNoise, vec3(cp*.05, .29)), R2 = texture(uNoise, vec3(cp*.28, .71));
    float ly = (vW.y + (R1.g - .5)*9.)/(4.2 + 3.*R1.b), ledge = (1. - smoothstep(0., .12, fract(ly)))*kA*kB;
    vec3 rc = vec3(.17, .16, .155)*(.75 + .5*mix(.5, R1.r, kA))*(.85 + .3*mix(.5, R2.g, kB)); rc = mix(rc, rc*vec3(1.2, 1.05, .9), smoothstep(.6, .8, C.b)*.5);
    float lodged = smoothstep(.5, .8, n0.y + R2.b*.3);
    rc = mix(rc, snow*.95, clamp(lodged + ledge*.6, 0., 1.)*.8);
    alb = mix(alb, rc, rk); rough = mix(rough, .8, rk); ao = mix(ao, .7 + .3*R1.b, rk);
    n = normalize(mix(n, normalize(n0 + vec3(R1.r - .5, -ledge*.5, R1.g - .5)*.7*kA + vec3(R2.r - .5, 0., R2.b - .5)*.35*kB), rk)); }
  // crevasses across the glacier: lines of deep blue with snow bridges, fading out with distance
  float kC = 1. - smoothstep(.4, 1.6, fw*.03), cv = vM.x*kC*(1. - rk);
  if (cv > .01) { vec2 fp = vec2(dot(vW.xz, vec2(.8, .6)), dot(vW.xz, vec2(-.6, .8))); float s0 = fract(fp.x/34. + texture(uNoise, vec3(vW.xz*.004, .55)).r*2.5);
    float ln = smoothstep(.962, .984, s0)*smoothstep(.25, .5, texture(uNoise, vec3(fp.y*.006, fp.x*.02, .15)).g); alb = mix(alb, vec3(.06, .22, .42), ln*cv*.9); rough = mix(rough, .3, ln*cv); }
  vec3 col = lit(alb, rough, 0., n, v, vW, ao);
  float gl = (1. - rk)*step(.986, D.r)*kD*pow(max(dot(reflect(-v, n0), uSunDir), 0.), 6.); col += uSunCol*gl*1.2;
  o = vec4(fogged(col, vW, 0.), 1.); }`;

// ---------------------------------------------------------------- the sea ice
// Floes between old cracks, refrozen white; snow drifts streaming downwind over black clear ice with bubbles in it;
// and fresh cracks where ships skimmed the ice: rays from the point of impact and a ring part way out, dark water
// welling into them, fading over 40 s (uCk0..5: x, z, when, strength). Material x: extra snow.
const SEA_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
uniform vec4 uCk0, uCk1, uCk2, uCk3, uCk4, uCk5; uniform vec3 uWindDir;
vec2 h22(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p)*43758.5453); }
vec2 cells(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8., d2 = 8.; vec2 id = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), r = g + h22(i + g)*.8 + .1 - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = i + g; } else if (d < d2) d2 = d; }
  return vec2(sqrt(d2) - sqrt(d1), h22(id).x); }
float crack(vec4 c, vec2 p){ if (c.w <= 0.) return 0.; float age = uTime - c.z; if (age < 0. || age > 40.) return 0.;
  vec2 d = p - c.xy; float r = length(d), R = min(70., 12. + age*55.)*c.w; if (r > R) return 0.;
  float a = atan(d.y, d.x), k = floor(a/6.2832*9. + .5), ang = (k + (fract(sin(k*13.1 + c.x)*91.3) - .5)*.5)*6.2832/9.;
  float off = abs(sin(a - ang))*r, w = .06 + r*.004, line = 1. - smoothstep(w, w*2.5, off + abs(sin(r*.21 + k))*.8);
  float ring = (1. - smoothstep(.15, .5, abs(r - R*.55)))*step(.3, fract(sin(floor(a*4.)*7.7)*31.));
  return clamp(max(line, ring*.8), 0., 1.)*(1. - smoothstep(20., 40., age))*smoothstep(R, R*.7, r); }
void main(){
  vec3 v = normalize(uCam - vW); float fw = length(fwidth(vW));
  float kA = 1. - smoothstep(.35, 1.4, fw*.05), kB = 1. - smoothstep(.35, 1.4, fw*.4), kD = 1. - smoothstep(.35, 1.4, fw*2.);
  vec2 wd = normalize(uWindDir.xz + vec2(1e-4)), wq = vec2(dot(vW.xz, wd), dot(vW.xz, vec2(-wd.y, wd.x)));
  vec4 A = texture(uNoise, vec3(vW.xz*.02, .23)), B = texture(uNoise, vec3(vW.xz*.25, .47)), C = texture(uNoise, vec3(vW.xz*.0025, .81)), D = texture(uNoise, vec3(vW.xz*1.6, .63));
  vec4 S = texture(uNoise, vec3(wq.x*.008, wq.y*.05, .37));
  vec2 fl = cells(vW.xz/85.), fl2 = kB > .01 ? cells(vW.xz/21. + 3.1) : vec2(1.);
  float edge = (1. - smoothstep(.0, .025 + fw*.012, fl.x))*(1. - smoothstep(.3, .8, fw*.04)), edge2 = (1. - smoothstep(0., .02 + fw*.04, fl2.x))*kB;
  float sn = smoothstep(.36, .68, S.r*.7 + A.r*.5 + (fl.y - .5)*.45 + vM.x + (C.b - .5)*.35);
  vec3 black = vec3(.03, .07, .1)*(.8 + .4*mix(.5, B.g, kB)), clear = mix(black, vec3(.08, .17, .24), smoothstep(.3, .8, A.g));
  float bub = step(.9, mix(0., D.b, kD))*(1. - sn); clear = mix(clear, vec3(.5, .6, .66), bub*.5);
  vec3 snowc = vec3(.9, .93, .97)*(.94 + .06*mix(.5, B.r, kB));
  vec3 alb = mix(clear, snowc, sn); float rough = mix(.05, .6, sn);
  alb = mix(alb, vec3(.82, .87, .92), clamp(edge*.8 + edge2*.4*(1. - sn), 0., 1.)); rough = mix(rough, .5, edge*.7);
  vec2 p = vW.xz; float fc = max(max(max(crack(uCk0, p), crack(uCk1, p)), max(crack(uCk2, p), crack(uCk3, p))), max(crack(uCk4, p), crack(uCk5, p)));
  alb = mix(alb, vec3(.01, .03, .05), fc*.9); rough = mix(rough, .02, fc);
  vec3 n = normalize(vec3((B.r - .5)*.06*kB*(1. - sn*.5) + (S.g - .5)*.1*sn*kA, 1., (B.b - .5)*.06*kB + (S.b - .5)*.1*sn*kA));
  vec3 col = lit(alb, rough, 0., n, v, vW, 1.);
  col += uSunCol*sn*step(.985, D.r)*kD*pow(max(dot(reflect(-v, vec3(0., 1., 0.)), uSunDir), 0.), 8.);
  o = vec4(fogged(col, vW, 0.), 1.); }`;

// ---------------------------------------------------------------- glacier ice
// Ice cliffs, crevasse walls, the tunnel's lining, icebergs, seracs, icicles: deep blue where you look straight into it,
// pale and glossy at a grazing angle, with seams and fractures, bands of older dirtier ice, melt scallops, snow on
// whatever faces up, and light glowing through the thin parts (the sun behind it and the sky's blue). Colour rgb: the
// deep tint, alpha: glow; material x snow cover, y band spacing (m; 0 none), z scallops, w deepness (0 pale, 1 deep blue).
const ICE_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); vec3 gn = cross(dFdx(vW), dFdy(vW)); if (dot(gn, v) < 0.) gn = -gn; if (dot(n0, gn) < 0.) n0 = -n0;
  float fw = length(fwidth(vW)), nv = max(dot(n0, v), 0.);
  float kA = 1. - smoothstep(.35, 1.4, fw*.08), kB = 1. - smoothstep(.35, 1.4, fw*.5);
  vec2 cp = abs(n0.x) > abs(n0.z) ? vW.zy : vW.xy;
  vec4 A = texture(uNoise, vec3(cp*.03, .17)), B = texture(uNoise, vec3(cp*.2, .53));
  float fr = (1. - smoothstep(.0, .06, abs(fract(cp.x*.07 + A.r*1.2) - .5)*2.))*kA;
  float band = vM.y > 0. ? smoothstep(.35, .5, abs(fract(vW.y/vM.y + A.g*.8) - .5)) : 0.;
  vec4 Cv = texture(uNoise, vec3(cp*.012, .41)); float cav = smoothstep(.35, .75, Cv.r*.7 + A.b*.5 - .1);
  vec3 deep = vC.rgb, pale = mix(vC.rgb, vec3(.84, .91, .97), .78);
  float dk = clamp(vM.w*.7 + cav*.45 + band*.25 + fr*.3, 0., 1.);
  vec3 alb = mix(pale, deep, dk);
  alb = mix(alb, vec3(.9, .95, .99), pow(1. - nv, 2.)*.45);
  alb = mix(alb, alb*vec3(.8, .82, .84) + vec3(.025, .025, .02), band*.3);
  float sc = 0.; if (vM.z > 0.) sc = smoothstep(.25, .8, texture(uNoise, vec3(cp*.11, .91)).r)*vM.z*kA;
  vec3 n = normalize(n0 + (A.rgb - .5)*.25*kA + (B.rgb - .5)*.15*kB + vec3(sc - .5*vM.z)*.12);
  float rough = .14 + .2*B.a + fr*.15;
  float sn = vM.x*smoothstep(.45, .75, n0.y + (A.b - .5)*.4);
  alb = mix(alb, vec3(.9, .93, .97), sn); rough = mix(rough, .6, sn);
  vec3 col = lit(alb, rough, 0., n, v, vW, 1.);
  float glow = vC.a*(1. - sn)*(.4 + .6*dk);
  col += deep*glow*(uSunCol*.18*pow(max(dot(-v, uSunDir), 0.), 3.) + textureLod(uEnv, -n0, 5.).rgb*.6*(.35 + .65*(1. - nv)));
  o = vec4(fogged(col, vW, 0.), 1.); }`;

// ---------------------------------------------------------------- a pane of thin ice across the course
// Frosted from its rim, feathery crystals, clear and glossy toward the middle; uPaneA fades it in as it freezes over.
// Colour alpha: 0 at the rim .. 1 in the middle.
const PANE_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
uniform float uPaneA;
void main(){ vec3 n0 = normalize(vN), v = normalize(uCam - vW); if (dot(n0, v) < 0.) n0 = -n0; float nv = max(dot(n0, v), 0.);
  vec2 cp = vec2(dot(vW.xz, normalize(vec2(-n0.z, n0.x) + vec2(1e-4))), vW.y); float kind = vM.x, rim = vC.a;
  // streaks: the frozen spray and the icicle curtains run down, the membranes and the ridge are plates
  float streaky = step(1.5, kind)*step(kind, 2.5) + step(3.5, kind);
  vec2 q = mix(cp*vec2(.09, .09), cp*vec2(.35, .03), streaky);
  vec4 A = texture(uNoise, vec3(q, .3)), B = texture(uNoise, vec3(q*4., .6)), D = texture(uNoise, vec3(cp*1.4, .8));
  float plate = step(.5, kind)*step(kind, 1.5)*.35; // the pressure ridge: a plate of new ice heaved up, frostier
  float frost = clamp(smoothstep(.45, .8, A.r*.6 + B.g*.4) + (1. - rim)*.75*(1. - step(.5, vM.y)) + plate*.6, 0., 1.), fern = smoothstep(.6, .66, D.r)*frost;
  vec3 alb = mix(vec3(.55, .74, .88), vec3(.93, .96, .99), clamp(frost*.85 + fern*.3, 0., 1.));
  vec3 n = normalize(n0 + (B.rgb - .5)*.35);
  vec3 col = lit(alb, mix(.04, .5, frost), 0., n, v, vW, 1.);
  col += vec3(.5, .8, 1.)*pow(1. - nv, 3.)*.35*uEnvInt;
  float a = (mix(.06, .62, frost) + pow(1. - nv, 2.)*.3 + plate*.2)*uPaneA; if (vM.y > .5) a *= smoothstep(0., .6, rim);
  o = vec4(fogged(col, vW, 0.), clamp(a, 0., .95)); }`;

// ---------------------------------------------------------------- the whiteout's veil: a dome round the camera, drawn
// over the sky and under everything else, in the fog's colour (uVeil: how much of the sky the blizzard hides)
const VS_POS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uModel, uVP; out vec3 vW; void main(){ vec4 w = uModel*vec4(aPos, 1.); vW = w.xyz; gl_Position = uVP*w; }`;
const VEIL_FS = `#version 300 es
precision highp float; in vec3 vW; out vec4 o; uniform vec3 uCam, uVeilCol; uniform float uVeil;
void main(){ vec3 d = normalize(vW - uCam); o = vec4(uVeilCol, uVeil*(.82 + .18*smoothstep(.6, -.1, d.y))); }`;

export function ensureCryoPrograms(gfx) {
  if (gfx.P.c17snow) return gfx.P;
  gfx.P.c17snow = gfx.prog(VS, SNOW_FS); gfx.P.c17sea = gfx.prog(VS, SEA_FS); gfx.P.c17ice = gfx.prog(VS, ICE_FS);
  gfx.P.c17pane = gfx.prog(VS, PANE_FS); gfx.P.c17veil = gfx.prog(VS_POS, VEIL_FS);
  return gfx.P;
}

// ---------------------------------------------------------------- geometry helpers
const v3 = (x, y, z) => new Vec3(x, y, z);
// A wall of ice along a plan polyline (an ice cliff, a calving front): vertical columns of ice, each its own slab
// leaning a little in or out, between a bottom and a top that follow the given functions; an overhanging lip of snow
// on top reaching back over the land. pts: [[x, z], ...] with the outside (the face) to the left of the walking
// direction; top(x, z), bottom(x, z) give the heights; col: the ice's colour.
export function iceWall(g, pts, top, bottom, col, seed = 1, opt = {}) {
  const rnd = k => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }, colW = opt.col ?? 9, outA = opt.out ?? 3.2, lean = opt.lean ?? 0, deep = opt.deep ?? 0.3;
  const path = []; let acc = 0; for (let s2 = 0; s2 < pts.length - 1; s2++) { const [ax, az] = pts[s2], [bx, bz] = pts[s2 + 1]; path.push({ ax, az, bx, bz, L: Math.hypot(bx - ax, bz - az), s0: acc }); acc += path[path.length - 1].L; }
  const pointAt = d => { let seg = path[path.length - 1]; for (const p of path) if (d <= p.s0 + p.L) { seg = p; break; } const u = clamp01((d - seg.s0) / (seg.L || 1)), dx = (seg.bx - seg.ax) / (seg.L || 1), dz = (seg.bz - seg.az) / (seg.L || 1);
    return { x: seg.ax + (seg.bx - seg.ax) * u, z: seg.az + (seg.bz - seg.az) * u, ox: dz, oz: -dx }; };
  const raw = (p, nn, c, M) => { g.M = M; return g.raw(p, nn, c); };
  let d = 0, k = 0;
  while (d < acc - 0.5) {
    const wcol = colW * (0.45 + rnd(k) * 1.1), d1 = Math.min(acc, d + wcol), A = pointAt(d), B = pointAt(d1), ox = (A.ox + B.ox) / 2, oz = (A.oz + B.oz) / 2;
    const y0 = Math.min(bottom(A.x, A.z), bottom(B.x, B.z)), yt = Math.min(top(A.x, A.z), top(B.x, B.z)) - rnd(k + 0.3) * (opt.notch ?? 4);
    if (yt - y0 < 1) { d = d1; k++; continue; }
    const strips = Math.max(1, Math.min(5, Math.round((yt - y0) / (opt.strip ?? 14)))), ys = [y0]; for (let m = 1; m < strips; m++) ys.push(y0 + (yt - y0) * (m + (rnd(k + m * 0.17) - 0.5) * 0.5) / strips); ys.push(yt);
    const offs = ys.map((y, m) => (rnd(k + m * 0.31 + 0.5) - 0.5) * 2 * outA + lean * (y - y0));
    const M = [opt.snow ?? 0.9, opt.band ?? 4.5, 0, deep];
    let prevA = null, prevB = null;
    for (let m = 0; m <= strips; m++) { const y = ys[m], o = offs[m], a = { x: A.x + A.ox * o, y, z: A.z + A.oz * o }, b = { x: B.x + B.ox * o, y, z: B.z + B.oz * o };
      const pa = { x: a.x, y, z: a.z }, pb = { x: b.x, y, z: b.z };
      const dfA = (yt - (prevA ? prevA.y : y)) / Math.max(1, yt - y0), dfB = (yt - y) / Math.max(1, yt - y0), ao = opt.ao ?? 0, cA = col.map((c, q) => q < 3 ? c * (1 - ao * dfA) : c), cB = col.map((c, q) => q < 3 ? c * (1 - ao * dfB) : c), MA = [M[0], M[1], M[2], Math.min(1, deep + ao * 0.6 * dfA)], MB = [M[0], M[1], M[2], Math.min(1, deep + ao * 0.6 * dfB)];
      if (prevA) { // the face between this strip edge and the last: its normal from its own corners
        const e1 = [pb.x - prevA.x, pb.y - prevA.y, pb.z - prevA.z], e2 = [prevB.x - prevA.x, prevB.y - prevA.y, prevB.z - prevA.z];
        let nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...nn) || 1; nn = nn.map(v => v / l); if (nn[0] * ox + nn[2] * oz < 0) nn = nn.map(v => -v);
        const N3 = v3(nn[0], nn[1], nn[2]); g.quad(raw(v3(prevA.x, prevA.y, prevA.z), N3, cA, MA), raw(v3(prevB.x, prevB.y, prevB.z), N3, cA, MA), raw(v3(pb.x, pb.y, pb.z), N3, cB, MB), raw(v3(pa.x, pa.y, pa.z), N3, cB, MB)); }
      prevA = pa; prevB = pb; }
    // the lip: snow from the top back over the land
    const back = opt.lip ?? 16, o = offs[offs.length - 1], e = v3(A.x + A.ox * o, yt, A.z + A.oz * o), f = v3(B.x + B.ox * o, yt, B.z + B.oz * o), e1 = v3(e.x + ox * 0.7, yt + 0.5, e.z + oz * 0.7), f1 = v3(f.x + ox * 0.7, yt + 0.5, f.z + oz * 0.7), e2 = v3(e.x - ox * back, yt + 1.2, e.z - oz * back), f2 = v3(f.x - ox * back, yt + 1.2, f.z - oz * back);
    const SN = [1, 0, 0, 0]; g.quad(raw(e, v3(ox, 0.6, oz).normalize(), col, SN), raw(f, v3(ox, 0.6, oz).normalize(), col, SN), raw(f1, v3(0, 1, 0), col, SN), raw(e1, v3(0, 1, 0), col, SN));
    g.quad(raw(e1, v3(0, 1, 0), col, SN), raw(f1, v3(0, 1, 0), col, SN), raw(f2, v3(0, 1, 0), col, SN), raw(e2, v3(0, 1, 0), col, SN));
    // the side where this column stands out from the next one
    const o0 = offs[0], sb = v3(B.x + B.ox * o0, y0, B.z + B.oz * o0), st = v3(B.x + B.ox * offs[offs.length - 1], yt, B.z + B.oz * offs[offs.length - 1]), sb2 = v3(B.x - B.ox * 6, y0, B.z - B.oz * 6), st2 = v3(B.x - B.ox * 6, yt, B.z - B.oz * 6), sn = v3(B.oz, 0, -B.ox);
    const MS = [opt.snow ?? 0.9, opt.band ?? 4.5, 0, Math.min(1, deep + 0.3)]; g.quad(raw(sb, sn, col, MS), raw(sb2, sn, col, MS), raw(st2, sn, col, MS), raw(st, sn, col, MS));
    d = d1; k++;
  }
}
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;

// A continuous face of ice along a plan polyline: a grid along it and up it, pushed out and in by noise (bulges,
// hollows), stepped into ledges, leaning back with height (opt.lean, m per m); darker and deeper blue toward its foot
// (opt.ao). The face looks to the left of the walking direction; it never comes more than opt.min (m) in front of the line.
export function iceFace(g, pts, top, bottom, col, seed = 1, opt = {}) {
  const amp = opt.amp ?? 3, lean = opt.lean ?? 0, step = opt.step ?? 3, deep = opt.deep ?? 0.3, ao = opt.ao ?? 0, ledge = opt.ledge ?? 6, maxIn = opt.min ?? amp;
  const S = [0]; for (let k = 1; k < pts.length; k++) S.push(S[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const L = S[S.length - 1], ns = Math.max(1, Math.round(L / step));
  const at2 = d => { let k = 1; while (k < S.length - 1 && S[k] < d) k++; const u = (d - S[k - 1]) / ((S[k] - S[k - 1]) || 1), a = pts[k - 1], b = pts[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, ox: (b[1] - a[1]) / l, oz: -(b[0] - a[0]) / l }; };
  const cols = []; for (let c = 0; c <= ns; c++) { const d = L * c / ns, q = at2(d); q.y0 = bottom(q.x, q.z); q.yt = top(q.x, q.z); q.d = d; cols.push(q); }
  const nv = Math.max(2, Math.round(Math.max(...cols.map(q => q.yt - q.y0)) / step));
  const off = (d, y, y0) => { const n = fbm2(d / 22 + seed * 3.1, y / 16, seed, 3) - 0.5, n2 = fbm2(d / 7 + seed, y / 5, seed + 9, 2) - 0.5, q = Math.floor((y - y0) / ledge + n * 1.4);
    return Math.min(maxIn, n * 2 * amp + n2 * amp * 0.5 + (fbm2(q * 1.7 + seed, d / 40, seed + 4, 2) - 0.5) * amp * 1.2) - lean * (y - y0); };
  const grid = cols.map(q => { const row = []; for (let r = 0; r <= nv; r++) { const f = r / nv, y = q.y0 + (q.yt - q.y0) * f, o = off(q.d, y, q.y0); row.push({ p: v3(q.x + q.ox * o, y, q.z + q.oz * o), f, o: [q.ox, q.oz] }); } return row; });
  const idx = grid.map(() => []);
  for (let c = 0; c <= ns; c++) for (let r = 0; r <= nv; r++) { const P0 = grid[c][r].p, A = grid[Math.min(ns, c + 1)][r].p, B = grid[Math.max(0, c - 1)][r].p, U = grid[c][Math.min(nv, r + 1)].p, D = grid[c][Math.max(0, r - 1)].p;
    const tx = new Vec3().subVectors(A, B), ty = new Vec3().subVectors(U, D), n = new Vec3().crossVectors(ty, tx).normalize(); const [ox, oz] = grid[c][r].o; if (n.x * ox + n.z * oz < 0) n.scale(-1);
    const dpt = 1 - grid[c][r].f, cc = col.map((v, q) => q < 3 ? v * (1 - ao * dpt) : v); g.M = [opt.snow ?? 0.8, opt.band ?? 3.5, 0, Math.min(1, deep + ao * 0.6 * dpt)]; idx[c].push(g.raw(P0, n, cc)); }
  for (let c = 0; c < ns; c++) for (let r = 0; r < nv; r++) g.quad(idx[c][r], idx[c + 1][r], idx[c + 1][r + 1], idx[c][r + 1]);
  if (opt.lip !== 0) { const back = opt.lip ?? 16; for (let c = 0; c < ns; c++) { const a = grid[c][nv].p, b = grid[c + 1][nv].p, [ox, oz] = grid[c][nv].o, a2 = v3(a.x - ox * back, a.y + 1, a.z - oz * back), b2 = v3(b.x - ox * back, b.y + 1, b.z - oz * back);
    g.M = [1, 0, 0, 0]; const up = v3(0, 1, 0); g.quad(g.raw(a, up, col), g.raw(b, up, col), g.raw(b2, up, col), g.raw(a2, up, col)); } }
}
