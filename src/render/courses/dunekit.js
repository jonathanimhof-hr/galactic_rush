// GALACTIC RUSH V25 — Dune Expanse's own shaders for the slot canyon and the temple carved into its rock
// (src/render/courses/duneslot.js builds the geometry).
// Navajo-like sandstone: the rock was laid down as wind-blown dunes, so it is banded in thin laminae (a few centimetres to a
// few decimetres), swept in long curving sets of cross-beds, and coloured from cream through orange to deep red and plum by
// the iron in it. In a slot the walls are carved smooth by flash floods; almost no sunlight reaches down, so the light inside
// is sunlight bounced from wall to wall, which reddens with every bounce: the walls glow orange where the sky is near and sink
// to red and violet deep down. Material x: enclosure (0 open sky .. 1 under rock), y: how much sky the point sees (0..1),
// z: kind (+ variant / 10), w: a per-surface seed.
//   c25rock   kind 0 slot walls (flood-polished, laminated, cross-bedded); 1 carved stone of the temple (the same rock, its
//             surfaces dressed smooth by chisels, worn and dusty, the bands still showing); 2 the temple's floor (worn
//             rock-cut paving, sand drifted over it); 3 sand (ripples, grains glinting); 4 weathered cliff faces outside the
//             slot (desert varnish streaking down from the ledges)
//   c25beam   shafts of sunlight falling through the slot's slit and the temple's light wells, dust in them (additive)
//   c25wood   the flood-jammed log: grey sun-bleached wood, cracked along its grain
import { Vec3 } from '../../math.js';
import { CSHADE } from '../cshade.js';

const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aCol; layout(location=8) in vec4 aMat;
layout(location=3) in vec4 aI0; layout(location=4) in vec4 aI1; layout(location=5) in vec4 aI2; layout(location=6) in vec4 aI3; layout(location=7) in vec4 aICol;
uniform mat4 uModel, uVP;
out vec3 vN; out vec3 vW; out vec4 vC; out vec4 vM; out vec3 vL;
void main(){ mat4 m = uModel*mat4(aI0, aI1, aI2, aI3); vec4 w = m*vec4(aPos, 1.); vW = w.xyz; vL = aPos; vN = mat3(m)*aNor; vC = aCol*vec4(aICol.rgb, 1.); vM = aMat; gl_Position = uVP*w; }`;

const LIGHT = `
uniform vec3 uCam, uSunDir, uSunCol, uFogCol; uniform float uFog, uEnvInt, uTime; uniform vec2 uFogH;
uniform samplerCube uEnv; uniform sampler2DShadow uShadow; uniform mat4 uShadowVP; uniform float uShadowOn;
uniform vec4 uPL[4]; uniform vec3 uPLc[4]; uniform int uNPL; uniform highp sampler3D uNoise;
float D_GGX(float nh, float a){ float a2 = a*a, d = nh*nh*(a2 - 1.) + 1.; return a2/(3.14159*d*d); }
${CSHADE}
float shadowAt0(vec3 w, vec3 n); /* V30: the cloud deck's shade on top of the shadow map (cshade.js) */
float shadowAt(vec3 w, vec3 n){ return shadowAt0(w, n)*cloudShade(w); }
float shadowAt0(vec3 w, vec3 n){ if (uShadowOn < .5) return 1.; vec4 s = uShadowVP*vec4(w + n*.3, 1.); vec3 p = s.xyz/s.w*.5 + .5;
  float edge = max(abs(p.x - .5), abs(p.y - .5))*2.; if (edge > 1. || p.z > 1. || p.z < 0.) return 1.;
  vec2 t = 1./vec2(textureSize(uShadow, 0)); float acc = 0.;
  for (int i = -1; i <= 1; i += 2) for (int j = -1; j <= 1; j += 2) acc += texture(uShadow, vec3(p.xy + vec2(i, j)*t*.75, p.z - .00012));
  return mix(acc*.25, 1., smoothstep(.8, 1., edge)); }
// sunlight (shadowed), the sky's light scaled by how much sky the point sees, and the warm light bounced off the walls
vec3 lit(vec3 alb, float rough, vec3 n, vec3 v, vec3 W, float encl, float sky, float ao){
  vec3 L = uSunDir, h = normalize(L + v); float nl = max(dot(n, L), 0.), nv = max(dot(n, v), 1e-3), nh = max(dot(n, h), 0.);
  vec3 f0 = vec3(.035); float a = max(rough*rough, .002), k = (rough + 1.)*(rough + 1.)/8.;
  vec3 F = f0 + (1. - f0)*pow(1. - max(dot(v, h), 0.), 5.); float G = nv/(nv*(1. - k) + k)*nl/(nl*(1. - k) + k);
  vec3 spec = min(D_GGX(nh, a)*G*F/max(4.*nv*nl, 1e-3), vec3(20.))*smoothstep(0., .12, nv);
  float sh = nl > 0. ? shadowAt(W, n) : 0.;
  vec3 col = ((1. - F)*alb/3.14159 + spec)*uSunCol*nl*sh*3.14159;
  for (int i = 0; i < 4; i++) { if (i >= uNPL) break; vec3 Lp = uPL[i].xyz - W; float d = length(Lp); Lp /= d; float at = clamp(1. - d/uPL[i].w, 0., 1.); at *= at;
    col += alb*uPLc[i]*max(dot(n, Lp), 0.)*at; }
  vec3 irr = textureLod(uEnv, n, 5.).rgb, pre = min(textureLod(uEnv, reflect(-v, n), rough*5.).rgb, vec3(6.));
  float open = mix(1., sky, encl);
  vec3 amb = (alb*irr*(.1 + .9*open) + pre*F*(1. - rough*.7)*open)*uEnvInt*ao;
  // bounced sunlight: strongest where the sky is near but the sun is not; each bounce reddens it (the slot's glow)
  float b1 = sky*(1. - .35*sky), deep = encl*(1. - sky);
  vec3 tint = mix(vec3(1., .66, .44), vec3(.9, .42, .36), deep);
  float shape = .3 + .7*pow(clamp(n.y*.5 + .5, 0., 1.), 1.6); /* the bounced light comes down from above: faces turned up catch it, faces turned down lie dark */
  col += alb*uSunCol*tint*(.02 + .42*b1)*shape*encl*ao;
  col += alb*uSunCol*vec3(.55, .42, .62)*.012*deep*ao; /* the faint violet of the deepest shade */
  return col + amb; }
vec3 fogC(vec3 v){ return uFogCol + uSunCol*.045*pow(max(dot(-v, uSunDir), 0.), 6.); }
float fogK(vec3 W){ float dist = length(uCam - W), fog = 1. - exp(-uFog*uFog*dist*dist);
  if (uFogH.y > 0.) { float hc = (uCam.y - uFogH.x)/uFogH.y, hp = (W.y - uFogH.x)/uFogH.y, dh = hp - hc, od = abs(dh) > 1e-3 ? (exp(-hc) - exp(-hp))/dh : exp(-hc); fog = 1. - exp(-uFog*uFog*dist*dist*clamp(od, 0., 1.)*2.4); }
  return fog; }
vec3 fogged(vec3 col, vec3 W, float emi){ vec3 v = normalize(uCam - W); return mix(col, fogC(v), fogK(W)*(1. - min(emi, 1.)*.6)); }`;

// ---------------------------------------------------------------- the rock, the carved stone, the paving, the sand
const ROCK_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
// the sandstone's colour at a height (world y, warped by the cross-beds): coarse bands from the iron, fine laminae
vec3 sandstone(vec3 W, float seed, out float lam){
  vec4 A = texture(uNoise, W*vec3(.006, .011, .006) + seed*.13);
  float warp = (A.r - .5)*9. + (A.g - .5)*3.5 + sin(W.x*.011 + W.z*.017 + seed)*2.2; /* the cross-bed sets curve and wander */
  float y = W.y + warp, band = fract(y*.12 + A.b*.6), fine = fract(y*2.1 + A.r*1.7), finer = fract(y*6.3 + A.g*3.);
  vec3 cream = vec3(.93, .76, .56), orng = vec3(.88, .52, .3), red = vec3(.72, .34, .2), plum = vec3(.56, .33, .32);
  float t = .5 + .5*sin(y*.35 + A.a*4.), u = smoothstep(.2, .8, texture(uNoise, vec3(y*.021, seed*.07, .3)).r);
  vec3 c = mix(mix(orng, red, t), mix(cream, plum, t*.8), u*.55);
  lam = smoothstep(.0, .12, fine)*smoothstep(1., .75, fine);
  c *= .9 + .1*lam; c *= .96 + .04*smoothstep(.2, .5, finer)*smoothstep(.9, .6, finer);
  c = mix(c, cream*.95, smoothstep(.93, 1., band)*.5); /* now and then a pale bed */
  return c; }
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); vec3 gn = cross(dFdx(vW), dFdy(vW)); if (dot(gn, v) < 0.) gn = -gn; if (dot(n0, gn) < 0.) n0 = -n0;
  float kind = floor(vM.z + .01), vari = fract(vM.z + .01)*10., encl = vM.x, sky = vM.y, seed = vM.w, fw = length(fwidth(vW));
  float kA = 1. - smoothstep(.4, 1.4, fw*.15), kB = 1. - smoothstep(.3, 1.2, fw*.9);
  vec4 A = texture(uNoise, vW*.043 + seed*.07), Bn = texture(uNoise, vW*.21 + .37);
  vec3 alb, n = n0; float rough = .75, ao = 1.; float lam;
  if (kind < .5) { // slot walls: polished by floods, swept in laminae; darker where water has stained them
    alb = sandstone(vW, seed, lam)*vC.rgb;
    vec3 up = vec3(0., 1., 0.), tt = normalize(cross(up, n0) + vec3(1e-4)); float ridge = (lam - .5)*.14*kA;
    n = normalize(n0 + up*ridge + tt*(A.r - .5)*.05*kA);
    alb *= .9 + .12*mix(.5, A.g, kA); rough = .62 + .12*A.b;
    ao = .78 + .22*clamp(sky*1.8 + .25, 0., 1.);
  } else if (kind < 1.5) { // carved stone: the same rock, dressed smooth, worn at its edges, dusty on top, darkened by age
    alb = mix(sandstone(vW, seed + 3., lam), vec3(.86, .62, .42), .35)*vC.rgb;
    alb *= .9 + .1*mix(.5, A.g, kA) - .06*smoothstep(.55, .8, Bn.r)*kB; /* chisel marks */
    float dust = smoothstep(.55, .9, n0.y)*(.5 + .5*A.b); alb = mix(alb, vec3(.86, .66, .45), dust*.6);
    n = normalize(n0 + (Bn.rgb - .5)*.06*kB); rough = .8; ao = .85 + .15*sky;
  } else if (kind < 2.5) { // the temple's floor: rock-cut slabs, worn smooth down the middle, sand drifted over it
    vec2 q = vW.xz/vec2(2.4, 1.6); vec2 f = abs(fract(q) - .5); float joint = (1. - smoothstep(.44, .49, max(f.x, f.y)))*kB;
    alb = mix(sandstone(vW*vec3(1., 0., 1.) + vec3(0., vW.y + floor(q.x)*.7 + floor(q.y)*1.3, 0.), seed, lam), vec3(.82, .6, .4), .45)*vC.rgb;
    alb *= 1. - (1. - joint)*.22*kB; alb *= .92 + .1*A.g;
    float drift = smoothstep(.45, .75, A.r*.8 + texture(uNoise, vW*.011 + .5).g*.5); alb = mix(alb, vec3(.9, .7, .48), drift*.75);
    rough = mix(.55, .9, drift); ao = .62; /* (a floor under rock: the light bounced down onto it is less than its upward face would take from an open sky) */
  } else if (kind < 3.5) { // sand: wind ripples, a glint of quartz
    float rip = sin(dot(vW.xz, vec2(.82, .57))*2.2 + (A.r - .5)*6.)*.5 + .5;
    alb = vC.rgb*(.92 + .08*rip*kB)*(.95 + .07*A.g); n = normalize(n0 + vec3(.82, 0., .57)*(rip - .5)*.08*kB);
    rough = .9; float gl = step(.985, texture(uNoise, vW*1.9).r)*kB; alb += gl*.25;
  } else { // weathered cliffs: the bands, faded by the sun; desert varnish streaking down the faces from the ledges
    alb = mix(sandstone(vW, seed + 7., lam), vec3(.8, .55, .36), .25)*vC.rgb;
    float streak = smoothstep(.5, .85, texture(uNoise, vec3(vW.x*.05, vW.y*.004, vW.z*.05) + .2).r)*(1. - smoothstep(.4, .9, n0.y));
    alb = mix(alb, alb*vec3(.42, .3, .26), streak*.7); alb *= .9 + .12*mix(.5, A.g, kA);
    n = normalize(n0 + (A.rgb - .5)*.12*kA + (Bn.rgb - .5)*.05*kB); rough = .85;
  }
  vec3 col = lit(alb, rough, n, v, vW, encl, sky, ao);
  o = vec4(fogged(col, vW, 0.), 1.); }`;

// ---------------------------------------------------------------- shafts of sunlight (additive): colour alpha = 0 at the opening .. 1 on the floor
const BEAM_FS = `#version 300 es
precision highp float; in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam, uSunCol; uniform float uTime, uBeamI; uniform highp sampler3D uNoise;
void main(){ vec3 n = normalize(vN), v = normalize(uCam - vW); float f = pow(abs(dot(n, v)), 1.3), h = vC.a;
  float fade = smoothstep(0., .08, h)*(1. - .55*h)*smoothstep(1., .9, h), dist = length(uCam - vW), near = smoothstep(4., 30., dist)*(1. - smoothstep(600., 1400., dist));
  float dust = texture(uNoise, vW*.09 + vec3(uTime*.01, -uTime*.025, uTime*.008)).r, motes = step(.82, texture(uNoise, vW*.7 + vec3(0., -uTime*.05, 0.)).g);
  o = vec4(vC.rgb*uSunCol*uBeamI*f*fade*near*(.55 + .7*dust + .8*motes), 1.); }`;

// ---------------------------------------------------------------- the flood-jammed log
const WOOD_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); float fw = length(fwidth(vW)), kB = 1. - smoothstep(.3, 1.2, fw*.9);
  vec4 A = texture(uNoise, vec3(vL.x*1.5, vL.y*1.5, vL.z*.06) + .3); /* the grain runs along the log (local z) */
  float crack = smoothstep(.62, .7, A.r)*kB, grain = .85 + .15*A.g;
  vec3 alb = vC.rgb*grain*(1. - crack*.55); vec3 n = normalize(n0 + (A.rgb - .5)*.15*kB);
  o = vec4(fogged(lit(alb, .85, n, v, vW, vM.x, vM.y, 1.), vW, 0.), 1.); }`;

export function ensureDunePrograms(gfx) {
  if (gfx.P.c25rock) return gfx.P;
  gfx.P.c25rock = gfx.prog(VS, ROCK_FS); gfx.P.c25beam = gfx.prog(VS, BEAM_FS); gfx.P.c25wood = gfx.prog(VS, WOOD_FS);
  return gfx.P;
}
// kinds of c25rock (material z)
export const K25 = Object.freeze({ slot: 0, carved: 1, paving: 2, sand: 3, cliff: 4 });
export const v3 = (x, y, z) => new Vec3(x, y, z);
// the course's sections inside the massif's rock: the temple (its roof the rock over it) and the passage out of it
export const TEMPLE = ['portal', 'hall', 'apse', 'sanctum', 'passage'];
