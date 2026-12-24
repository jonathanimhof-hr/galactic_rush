// GALACTIC RUSH V20 — Frontline's own materials (the structures use the spaceport's c19struct, liftkit.js):
//   c20ground  the battlefield's ground: dusty soil and dry grass on the plain, ash and scorch round the craters, tracks
//              of vehicles, rock strata on steep slopes, embers glowing where it burns; land use in material.z: 0 soil,
//              .25 concrete (Bastion's aprons and the citadel's yards), .5 river mud, .75 asphalt (runway, roads), 1 the
//              shelled ground of no man's land; material.w: how much of it burns (embers) and scorch
//   c20plume   a column of smoke rising from a fire: a widening lathe drawn soft, its billows rising with time, dark and
//              lit from below by its fire (built at its real size: material.w its height)
//   c20fire    a fireball (a shell's blast, a burst of wreckage): hot core, rolling flame at its edge (uFire.x: its age 0..1)
//   c20shield  the citadel's energy shield: a faint hexagonal field, brighter at a glance, rippling where shots strike
//              it (uHit0..3: up to four points of impact on its surface, w their age 0..1, 0 none)
import { VS, LIGHT } from './v9kit.js';

const GROUND_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); vec3 gn = cross(dFdx(vW), dFdy(vW)); if (dot(gn, v) < 0.) gn = -gn; if (dot(n0, gn) < 0.) n0 = -n0;
  float fw = length(fwidth(vW)), slope = 1. - n0.y;
  float kA = 1. - smoothstep(.35, 1.4, fw*.08), kB = 1. - smoothstep(.35, 1.4, fw*.45), kD = 1. - smoothstep(.35, 1.4, fw*1.9);
  vec4 A = texture(uNoise, vec3(vW.xz*.08, .19)), B = texture(uNoise, vec3(vW.xz*.45, .43)), C = texture(uNoise, vec3(vW.xz*.006, .87)), D = texture(uNoise, vec3(vW.xz*1.9, .61));
  vec4 M = texture(uNoise, vec3(vW.xz*.0011 + .3, .13));
  float lu = vM.z, burn = vM.w;
  // the plain: dusty soil in drifts, patches of dry grass, darker stones close up
  vec3 soil = vC.rgb*(.8 + .4*mix(.5, A.r, kA))*(.88 + .24*mix(.5, B.g, kB));
  soil = mix(soil, vec3(.36, .33, .17)*(.8 + .4*A.b), smoothstep(.55, .78, C.g + (M.r - .5)*.4)*(1. - smoothstep(.6, .95, lu))*.6);
  soil = mix(soil, soil*.62, step(.82, mix(0., D.r, kD))*.6);
  vec3 alb = soil; float rough = .95, ao = .84 + .16*mix(.5, A.g, kA), emi = 0.;
  vec3 n = normalize(n0 + vec3(A.r - .5, 0., A.g - .5)*.35*kA + vec3(B.g - .5, 0., B.b - .5)*.25*kB);
  // vehicle tracks: pairs of ruts in loose bands, close up
  { vec2 q = vec2(vW.x*.94 + vW.z*.34, -vW.x*.34 + vW.z*.94); float band = smoothstep(.6, .75, texture(uNoise, vec3(q.y*.004, q.x*.0008, .55)).r);
    float rut = 1. - smoothstep(.05, .14, abs(fract(q.y*.35) - .5) - .18); alb *= 1. - band*rut*.25*kB; }
  if (lu > .12 && lu < .37) { // concrete: slabs 6 m with joints, stains, tyre marks
    vec2 q = vW.xz/6., c = floor(q), f = abs(fract(q) - .5); float px = length(fwidth(q)), k = 1. - smoothstep(.05, .25, px);
    float jt = (1. - smoothstep(.485 - px, .497, max(f.x, f.y)))*k; alb = vec3(.47, .46, .43)*(.86 + .2*mix(.5, h21(c), k))*(.88 + .24*A.r)*(1. - jt*.4);
    alb *= 1. - smoothstep(.6, .82, texture(uNoise, vec3(vW.xz*.005, .7)).g)*.3; rough = .85; n = normalize(mix(n, n0, .85)); }
  else if (lu > .37 && lu < .62) { alb = vec3(.2, .17, .13)*(.8 + .4*A.r); rough = .45; n = normalize(mix(n, n0, .6)); } // river mud, wet
  else if (lu > .62 && lu < .87) { alb = vec3(.1, .1, .105)*(.8 + .4*A.r)*(.9 + .2*B.g); rough = .82; n = normalize(mix(n, n0, .85)); // asphalt
    float pm = smoothstep(.6, .9, C.r); alb *= 1. - pm*.2; }
  // shelled ground: ash and churned earth, scorch where it burnt
  float shell = smoothstep(.87, 1., lu) + burn*.6;
  if (shell > .01) { vec3 ash = vec3(.16, .15, .14)*(.75 + .5*A.r)*(.85 + .3*B.b); alb = mix(alb, ash, clamp(shell, 0., 1.)*(.55 + .45*smoothstep(.4, .7, C.b)));
    float scorch = smoothstep(.55, .75, texture(uNoise, vec3(vW.xz*.012, .33)).r)*clamp(shell, 0., 1.); alb = mix(alb, vec3(.03, .028, .026), scorch*.8); }
  // embers where it still burns: specks glowing through the ash, flickering
  if (burn > .05) { float e = smoothstep(.86, .97, mix(0., D.g, kD*.8 + .2))*smoothstep(.2, .8, burn); float fl = .6 + .4*sin(uTime*5. + D.b*30.);
    emi = e*fl; }
  // rock where it is steep: strata, ledges
  float rk = smoothstep(.42, .62, slope + (A.r - .5)*.2*kA);
  if (rk > .002) { vec2 cp = abs(n0.x) > abs(n0.z) ? vW.zy : vW.xy; vec4 R1 = texture(uNoise, vec3(cp*.06, .29)), R2 = texture(uNoise, vec3(cp*.3, .71));
    float ly = (vW.y + (R1.g - .5)*6.)/4.5, lf = fract(ly), ledge = (1. - smoothstep(.0, .12, lf))*kA;
    vec3 rock = vec3(.38, .33, .28)*(.78 + .4*R1.r)*(.9 + .2*R2.g)*(.8 + .4*h21(vec2(floor(ly), 3.)))*(1. - ledge*.35);
    alb = mix(alb, rock, rk); rough = mix(rough, .88, rk); }
  vec3 col = lit(alb, rough, 0., n, v, vW, ao);
  col += vec3(2.6, .9, .25)*emi*1.6;
  float d = length(uCam - vW), fh = exp(-max(0., vW.y - uFogH.x)/max(1., uFogH.y - uFogH.x)*1.2);
  col = mix(col, uFogCol, (1. - exp(-uFog*d))*mix(.6, 1., fh));
  o = vec4(col, 1.); }`;

const PLUME_FS = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam, uSunDir, uSunCol, uFogCol; uniform float uFog, uTime; uniform highp sampler3D uNoise;
void main(){
  // vL: the column's own coordinates in metres (y up from its foot); material: x seed, y rise speed, z its fire's glow, w its height
  vec3 v = normalize(uCam - vW), n = normalize(vN); float h = clamp(vL.y/max(vM.w, 1.), 0., 1.), seed = vM.x;
  float edge = pow(abs(dot(n, v)), .9); // soft edges: the column fades where it is seen edge on
  vec3 q = vec3(atan(vL.z, vL.x)*.6 + seed*7., h*3.2 - uTime*vM.y, seed*3.);
  float b = texture(uNoise, q*.5).r*.6 + texture(uNoise, q*1.3 + .2).g*.3 + texture(uNoise, q*3.1 + .5).b*.1;
  float a = smoothstep(.32, .62, b)*edge*smoothstep(0., .05, h)*(1. - smoothstep(.65, 1., h))*vC.a;
  vec3 dark = vC.rgb, lit1 = dark*1.8 + uSunCol*.05*max(dot(n, uSunDir), 0.);
  vec3 c = mix(dark, lit1, b); c += vec3(1.8, .6, .15)*(1. - smoothstep(0., .12, h))*vM.z; // the fire's glow at its foot
  float d = length(uCam - vW); c = mix(c, uFogCol, (1. - exp(-uFog*d*.6))*.8);
  o = vec4(c*a, a); }`;

const FIRE_FS = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam; uniform float uTime; uniform vec4 uFire; uniform highp sampler3D uNoise;
void main(){
  vec3 v = normalize(uCam - vW), n = normalize(vN); float fr = abs(dot(n, v)), age = clamp(uFire.x, 0., 1.);
  vec3 q = normalize(vL)*1.4 + vec3(0., -uTime*1.6, uFire.y*7.);
  float b = texture(uNoise, q*.6).r*.55 + texture(uNoise, q*1.7 + .3).g*.3 + texture(uNoise, q*4. + .7).b*.15;
  float heat = pow(fr, 1.2)*(1. - age*.85) + (b - .5)*.6;
  vec3 c = mix(vec3(.55, .1, .02), vec3(3.2, 1.3, .35), smoothstep(.1, .6, heat)); c = mix(c, vec3(5., 4., 2.8), smoothstep(.7, 1., heat)*(1. - age));
  float a = clamp(smoothstep(.18, .5, b + fr*.5)*(1. - smoothstep(.75, 1., age)), 0., 1.);
  c = mix(c, vec3(.08, .07, .065), smoothstep(.45, .95, age)*(1. - heat*.5)); // smoke as it cools
  o = vec4(c*a*uFire.z, a*uFire.w); }`;

const SHIELD_FS = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam; uniform float uTime; uniform vec4 uHit0, uHit1, uHit2, uHit3; uniform vec4 uShield;
float hexd(vec2 p){ p = abs(p); return max(p.x*.866 + p.y*.5, p.y); }
void main(){
  vec3 v = normalize(uCam - vW), n = normalize(vN); float fr = 1. - abs(dot(n, v));
  vec3 d = normalize(vL); vec2 uv = vec2(atan(d.z, d.x)*uShield.y, asin(clamp(d.y, -1., 1.))*uShield.y);
  vec2 g = vec2(uv.x + mod(floor(uv.y/1.5), 2.)*.866, uv.y); vec2 c = vec2(mod(g.x, 1.732) - .866, mod(g.y, 1.5) - .75);
  float cell = 1. - smoothstep(.36, .43, hexd(c)), edge = smoothstep(.38, .45, hexd(c));
  float a = (.025 + .25*pow(fr, 3.))*(.6 + .4*edge) + edge*.02*(.5 + .5*sin(uTime*1.3 + uv.y*.3));
  for (int i = 0; i < 4; i++) { vec4 h = i == 0 ? uHit0 : i == 1 ? uHit1 : i == 2 ? uHit2 : uHit3; if (h.w <= 0.) continue; float age = h.w, dist = acos(clamp(dot(d, normalize(h.xyz)), -1., 1.))*uShield.x;
    float ring = exp(-pow((dist - age*140.)/(12. + age*30.), 2.))*(1. - age), core = exp(-dist*dist/900.)*(1. - age)*(1. - age);
    a += (ring*.8 + core*1.5)*(.5 + .5*edge); }
  vec3 col = mix(vec3(.25, .55, 1.), vec3(.6, .85, 1.), edge)*uShield.z;
  o = vec4(col*a, a); }`;

export function ensureFrontPrograms(gfx) {
  if (gfx.P.c20ground) return gfx.P;
  gfx.P.c20ground = gfx.prog(VS, GROUND_FS); gfx.P.c20plume = gfx.prog(VS, PLUME_FS); gfx.P.c20fire = gfx.prog(VS, FIRE_FS); gfx.P.c20shield = gfx.prog(VS, SHIELD_FS);
  return gfx.P;
}
