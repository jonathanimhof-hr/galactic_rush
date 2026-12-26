// GALACTIC RUSH V24 — Atlantis's own shaders and geometry helpers (src/render/courses/atlantis.js uses them).
// Light under water: sunlight loses its red first, then its green, the deeper it reaches (absorb(): the light at a
// point depends on that point's own depth, so the deep city lies in a blue dusk while the station on the surface stands
// in full sun); on surfaces it reaches it is broken into the dancing net of caustics (caustic(): two drifting noise
// fields, bright where they cross); the city's windows, lamps and signs light themselves. Every program fogs with the
// game's own fog (uFog, uFogCol: set per frame for the medium the camera is in), so the ships and the course kit drawn
// by the standard programs fade the same way.
//   c24build  the city's and the stations' surfaces by kind (material z): 0 glass curtain wall of a tower (mullions,
//             floor bands, lit windows), 1 pale Atlantean stone (marble veins, coursed blocks, sea growth on its upper
//             faces), 2 painted steel plating (panels, seams, rivet rows, rust and fouling), 3 lit signage and light
//             strips (colour = light), 4 windowed low-rise walls of the districts under the corridor
//   c24floor  the sea floor: sand in ripples, rock, gravel, weed patches, caustics
//   c24glass  the domes' and tubes' glass (premultiplied alpha): reflections toward grazing angles, a faint green
//             tint, a little glow from what lies behind it (colour alpha), sparkle where caustics cross it
//   c24sea    the sea's surface: swell displaced in the vertex shader; from above sky and sun reflected, from below
//             Snell's window (the sky squeezed into a cone overhead, the rest of the surface a mirror of the deep)
//   c24deep   the open water round the camera (the background under water): the fog's own colour at the horizon,
//             brighter up toward the surface, darker down into the abyss
//   c24ray    shafts of sunlight slanting down through the water (additive)
//   c24jet    the locks' flood jets: turbulent white water (additive)
//   c24kelp   kelp and sea grass swaying in the current (vertex shader sway, material w = how far up the plant)
//   c24fish   schools of fish (instanced; their bodies flex as they swim)
import { Vec3, Quat } from '../../math.js';
import { CSHADE } from '../cshade.js';

const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aCol; layout(location=8) in vec4 aMat;
layout(location=3) in vec4 aI0; layout(location=4) in vec4 aI1; layout(location=5) in vec4 aI2; layout(location=6) in vec4 aI3; layout(location=7) in vec4 aICol;
uniform mat4 uModel, uVP;
out vec3 vN; out vec3 vW; out vec4 vC; out vec4 vM; out vec3 vL;
void main(){ mat4 m = uModel*mat4(aI0, aI1, aI2, aI3); vec4 w = m*vec4(aPos, 1.); vW = w.xyz; vL = aPos; vN = mat3(m)*aNor; vC = aCol*vec4(aICol.rgb, 1.); vM = aMat; gl_Position = uVP*w; }`;

// kelp: the plant bends with the current, more the higher up it (material w: 0 at its root, 1 at its tip)
const KELP_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aCol; layout(location=8) in vec4 aMat;
layout(location=3) in vec4 aI0; layout(location=4) in vec4 aI1; layout(location=5) in vec4 aI2; layout(location=6) in vec4 aI3; layout(location=7) in vec4 aICol;
uniform mat4 uModel, uVP; uniform float uTime;
out vec3 vN; out vec3 vW; out vec4 vC; out vec4 vM; out vec3 vL;
void main(){ mat4 m = uModel*mat4(aI0, aI1, aI2, aI3); vec4 w = m*vec4(aPos, 1.); float h = aMat.w, ph = dot(w.xz, vec2(.013, .021));
  w.xz += vec2(sin(uTime*.7 + ph*6.3 + w.y*.05), cos(uTime*.55 + ph*4.1 + w.y*.04)*.6)*h*h*3.2;
  vW = w.xyz; vL = aPos; vN = mat3(m)*aNor; vC = aCol*vec4(aICol.rgb, 1.); vM = aMat; gl_Position = uVP*w; }`;

// fish: each instance's alpha is its phase; the body (model z forward, x across) flexes side to side, more toward the tail
const FISH_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aCol; layout(location=8) in vec4 aMat;
layout(location=3) in vec4 aI0; layout(location=4) in vec4 aI1; layout(location=5) in vec4 aI2; layout(location=6) in vec4 aI3; layout(location=7) in vec4 aICol;
uniform mat4 uModel, uVP; uniform float uTime;
out vec3 vN; out vec3 vW; out vec4 vC; out vec4 vM; out vec3 vL;
void main(){ vec3 p = aPos; float tail = clamp(.3 - p.z, 0., 2.); p.x += sin(uTime*9. + aICol.a*40. - p.z*2.4)*.16*tail*tail;
  mat4 m = uModel*mat4(aI0, aI1, aI2, aI3); vec4 w = m*vec4(p, 1.); vW = w.xyz; vL = aPos; vN = mat3(m)*aNor; vC = aCol*vec4(aICol.rgb, 1.); vM = aMat; gl_Position = uVP*w; }`;

const LIGHT = `
uniform vec3 uCam, uSunDir, uSunCol, uFogCol; uniform float uFog, uEnvInt, uTime; uniform vec2 uFogH;
uniform samplerCube uEnv; uniform sampler2DShadow uShadow; uniform mat4 uShadowVP; uniform float uShadowOn;
uniform vec4 uPL[4]; uniform vec3 uPLc[4]; uniform int uNPL; uniform highp sampler3D uNoise;
uniform vec4 uSea; /* x: the surface's height, y: how strongly the water absorbs light, z: caustics, w: 1 with the camera under water */
const vec3 ABSK = vec3(.0034, .00145, .00098);
vec3 absorb(float y){ return exp(-ABSK*uSea.y*max(uSea.x - y, 0.)); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
// the caustic net on a surface at W (k: 1 close up, fading to its average where it would shimmer)
float caustic(vec3 W, float k){
  if (W.y > uSea.x - .5 || uSea.z <= 0.) return 1.;
  vec2 p = W.xz + uSunDir.xz/max(uSunDir.y, .35)*(uSea.x - W.y);
  float a = texture(uNoise, vec3(p*.017 + uTime*vec2(.009, .006), uTime*.018)).r, b = texture(uNoise, vec3(p*.023 - uTime*vec2(.007, .01), .41 + uTime*.014)).g;
  float c = clamp(1. - abs(a - b)*3.4, 0., 1.); c = c*c*c*c;
  float a2 = texture(uNoise, vec3(p*.051 + uTime*vec2(-.02, .013), .7 + uTime*.03)).b; c = c*(.7 + .6*a2);
  return mix(1., .6 + c*1.9, k*uSea.z*exp(-(uSea.x - W.y)*.0016)); }
float D_GGX(float nh, float a){ float a2 = a*a, d = nh*nh*(a2 - 1.) + 1.; return a2/(3.14159*d*d); }
${CSHADE}
float shadowAt0(vec3 w, vec3 n); /* V30: the cloud deck's shade on top of the shadow map (cshade.js) */
float shadowAt(vec3 w, vec3 n){ return shadowAt0(w, n)*cloudShade(w); }
float shadowAt0(vec3 w, vec3 n){ if (uShadowOn < .5) return 1.; vec4 s = uShadowVP*vec4(w + n*.3, 1.); vec3 p = s.xyz/s.w*.5 + .5;
  float edge = max(abs(p.x - .5), abs(p.y - .5))*2.; if (edge > 1. || p.z > 1. || p.z < 0.) return 1.;
  vec2 t = 1./vec2(textureSize(uShadow, 0)); float acc = 0.;
  for (int i = -1; i <= 1; i += 2) for (int j = -1; j <= 1; j += 2) acc += texture(uShadow, vec3(p.xy + vec2(i, j)*t*.75, p.z - .00012));
  return mix(acc*.25, 1., smoothstep(.8, 1., edge)); }
// sunlight reaching W (absorbed with depth, broken by caustics), the lamps nearby, the water's or the sky's ambient light
float uIndoor = 0.; /* set by a program before lighting: 1 inside the closed steel works (no sun reaches in) */
vec3 lit(vec3 alb, float rough, float metal, vec3 n, vec3 v, vec3 W, float ao, float ck){
  vec3 L = uSunDir, h = normalize(L + v); float nl = max(dot(n, L), 0.), nv = max(dot(n, v), 1e-3), nh = max(dot(n, h), 0.);
  vec3 f0 = mix(vec3(.04), alb, metal); float a = max(rough*rough, .002), k = (rough + 1.)*(rough + 1.)/8.;
  vec3 F = f0 + (1. - f0)*pow(1. - max(dot(v, h), 0.), 5.); float G = nv/(nv*(1. - k) + k)*nl/(nl*(1. - k) + k);
  vec3 spec = min(D_GGX(nh, a)*G*F/max(4.*nv*nl, 1e-3), vec3(30.))*smoothstep(0., .12, nv);
  vec3 ab = absorb(W.y); float sh = nl > 0. && uIndoor < .5 ? shadowAt(W, n)*caustic(W, ck) : 0.;
  vec3 col = ((1. - F)*(1. - metal)*alb/3.14159 + spec)*uSunCol*ab*nl*sh*3.14159;
  for (int i = 0; i < 4; i++) { if (i >= uNPL) break; vec3 Lp = uPL[i].xyz - W; float d = length(Lp); Lp /= d; float at = clamp(1. - d/uPL[i].w, 0., 1.); at *= at;
    col += (1. - metal)*alb*uPLc[i]*max(dot(n, Lp), 0.)*at; }
  vec3 irr = textureLod(uEnv, n, 5.).rgb, pre = min(textureLod(uEnv, reflect(-v, n), rough*5.).rgb, vec3(6.));
  vec3 Fr = f0 + (max(vec3(1. - rough), f0) - f0)*pow(1. - nv, 5.);
  vec3 amb = ((1. - Fr)*(1. - metal)*alb*irr + pre*Fr*(1. - rough*.7))*uEnvInt*ao;
  if (W.y < uSea.x) amb *= sqrt(ab)*1.15; /* deeper, dimmer */
  amb *= 1. - uIndoor*.55;
  return col + amb; }
vec3 fogC(vec3 v){ return uFogCol + uSunCol*.045*pow(max(dot(-v, uSunDir), 0.), 6.); }
float fogK(vec3 W){ float dist = length(uCam - W), fog = 1. - exp(-uFog*uFog*dist*dist);
  if (uFogH.y > 0.) { float hc = (uCam.y - uFogH.x)/uFogH.y, hp = (W.y - uFogH.x)/uFogH.y, dh = hp - hc, od = abs(dh) > 1e-3 ? (exp(-hc) - exp(-hp))/dh : exp(-hc); fog = 1. - exp(-uFog*uFog*dist*dist*clamp(od, 0., 1.)*2.4); }
  return fog; }
vec3 fogged(vec3 col, vec3 W, float emi){ vec3 v = normalize(uCam - W); return mix(col, fogC(v), fogK(W)*(1. - min(emi, 1.)*.6)); }`;

// ---------------------------------------------------------------- the city's and the stations' surfaces
const BUILD_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); vec3 gn = cross(dFdx(vW), dFdy(vW)); if (dot(gn, v) < 0.) gn = -gn; if (dot(n0, gn) < 0.) n0 = -n0;
  float kind = floor(vM.z + .01), vari = fract(vM.z + .01)*10., fw = length(fwidth(vW));
  float kA = 1. - smoothstep(.3, 1.2, fw*.08), kB = 1. - smoothstep(.3, 1.2, fw*.5);
  vec4 A = texture(uNoise, vW*.031 + .19), B = texture(uNoise, vW*.27 + .43);
  vec3 alb = vC.rgb, n = n0; float rough = .6, metal = 0., ao = 1., emi = 0.; vec3 glow = vec3(0.); uIndoor = vM.x; /* material x: indoors */
  vec3 tU = abs(n0.x) > abs(n0.z) ? vec3(0., 0., 1.) : vec3(1., 0., 0.); float wall = step(abs(n0.y), .55), up = smoothstep(.35, .9, n0.y);
  // sea growth: on upper faces and in patches, a green-brown film with flecks of coral colour; less on glass
  float growth = smoothstep(.45, .75, A.g*.75 + B.r*.35 + up*.25 - vM.y*.3)*(.35 + .65*up); /* material y: how clean (1: no growth) */
  if (kind < .5) { // glass curtain wall: slim mullions, floor slabs every 3.8 m, offices lit here and there (more on some floors)
    float u = vM.w > 0. ? atan(n0.x, n0.z)*vM.w : dot(vW, tU), y = vW.y, bw = 1.5 + mod(vari, 3.)*.35; /* round towers: material w = the radius */
    vec2 q = vec2(u/bw, y/3.8), c = floor(q), f = fract(q), px = fwidth(q); float lod = smoothstep(.1, .45, max(px.x, px.y));
    float mull = 1. - smoothstep(.03, .05 + px.x*1.5, min(f.x, 1. - f.x)), slab = 1. - smoothstep(.1, .14 + px.y*1.5, min(f.y, 1. - f.y));
    float frame = max(mull*.7, slab)*(1. - lod);
    float floorLit = h21(vec2(c.y, vari*7.)), on = step(.86 - floorLit*.28, h21(c + vari)), warm = h21(c*1.7 + 3.1);
    vec3 R = reflect(-v, n0); float fres = pow(1. - max(dot(n0, v), 0.), 3.); vec3 refl = min(textureLod(uEnv, R, 1.2).rgb, vec3(5.))*uEnvInt*(.18 + .75*fres);
    vec3 inner = mix(vec3(.5, .8, 1.), vec3(1., .78, .52), step(.55, warm))*(.3 + .4*h21(c + 9.))*(.7 + .3*smoothstep(.2, .9, f.y));
    alb = mix(vec3(.015, .03, .035), vC.rgb*.55, frame); rough = mix(.06, .45, frame); metal = mix(.1, .85, frame);
    emi = on*(1. - frame)*(1. - lod) + lod*.16*(.6 + .8*floorLit);
    glow = (inner*on*(1. - frame)*(1. - lod) + mix(vec3(.6, .8, .9), vec3(1., .85, .6), .4)*lod*.16*(.6 + .8*floorLit))*.95 + refl*(1. - frame)*(1. - on*.6) + vec3(.15, .7, 1.)*slab*(1. - lod)*vC.a*.9;
    growth *= .12; }
  else if (kind < 1.5) { // pale Atlantean stone: marble veins, coursed blocks, worn edges
    float vein = smoothstep(.47, .5, abs(A.r - .5) + .45)*kA*.22;
    vec2 bq = vec2(dot(vW, tU)/2.4 + floor(vW.y/1.1)*.5, vW.y/1.1), bf = fract(bq); float bpx = length(fwidth(bq)), jk = 1. - smoothstep(.15, .45, bpx);
    float joint = (1. - smoothstep(.02, .02 + bpx*1.5, min(min(bf.x, 1. - bf.x)*2.2, min(bf.y, 1. - bf.y))))*jk*wall;
    alb = vC.rgb*(.88 + .16*mix(.5, A.g, kA))*(1. - vein)*(1. - joint*.22); rough = .55 + .12*B.r; ao = .92 + .08*A.b; }
  else if (kind < 2.5) { // painted steel plating: panels, seams, rivet rows, rust streaks, fouling
    vec2 pq = vec2(dot(vW, tU)/3., vW.y/2.); if (abs(n0.y) > .55) pq = vW.xz/vec2(3., 2.); vec2 pf = fract(pq); float ppx = length(fwidth(pq)), kp = 1. - smoothstep(.2, .6, ppx);
    float seam = (1. - smoothstep(.015, .03 + ppx, min(min(pf.x, 1. - pf.x), min(pf.y, 1. - pf.y))))*kp;
    float riv = (1. - smoothstep(.05, .08 + ppx*6., length(vec2(fract(pq.x*6.) - .5, (pf.y - .06)*6.))))*(1. - smoothstep(.06, .2, ppx*6.))*.5;
    float rust = smoothstep(.6, .85, texture(uNoise, vec3(vW.x*.08, vW.y*.02, vW.z*.08) + .7).g)*wall;
    alb = vC.rgb*(.9 + .14*h21(floor(pq)))*(1. - seam*.18)*(1. + riv*.2); alb = mix(alb, vec3(.32, .16, .08), rust*.35); rough = .4 + .3*rust + .1*B.g; metal = .55*(1. - rust); }
  else if (kind < 3.5) { // light: signage, strips, lamps (colour = light)
    float pulse = vari > 5. ? .75 + .25*sin(uTime*2.2 + dot(vW, vec3(.05))) : 1.;
    o = vec4(fogged(vC.rgb*pulse*(.85 + .3*B.g), vW, 1.), 1.); return; }
  else { // low-rise walls: rows of windows (every few lit, warm or cool), plaster between, a band at each floor
    float u = dot(vW, tU), y = vW.y - vM.w, bw = 2.6 + mod(vari, 3.)*.4;
    vec2 q = vec2(u/bw, y/3.4), c = floor(q), f = fract(q), px = fwidth(q); float lod = smoothstep(.08, .35, max(px.x, px.y));
    float win = step(abs(f.x - .5), .2)*step(.3, f.y)*step(f.y, .78)*wall*step(.35, h21(vec2(c.x, 5.) + vari));
    float on = step(.68, h21(c + vari*3.)), warm = h21(c + 13.), band = (1. - smoothstep(.02, .05 + px.y, abs(f.y - .05)))*wall*(1. - lod);
    win *= 1. - lod; vec3 R = reflect(-v, n0); vec3 refl = min(textureLod(uEnv, R, 2.).rgb, vec3(4.))*uEnvInt*.35;
    alb = mix(vC.rgb*(.9 + .14*A.g)*(1. - band*.15), vec3(.02, .035, .04), win); rough = mix(.7, .1, win);
    emi = win*on + lod*wall*.07;
    glow = mix(vec3(.5, .85, 1.), vec3(1., .78, .5), step(.45, warm))*(win*on*(.55 + .45*h21(c + 2.)) + lod*wall*.07)*.9 + refl*win*(1. - on);
    growth *= 1. - win; }
  vec3 gcol = mix(vec3(.12, .22, .1), vec3(.45, .22, .24), smoothstep(.6, .8, B.b));
  alb = mix(alb, gcol, growth*.55*step(vW.y, uSea.x)); rough = mix(rough, .85, growth*.5);
  vec3 col = lit(alb, rough, metal, n, v, vW, ao, kA*up + kA*.35) + glow;
  o = vec4(fogged(col, vW, emi), 1.); }`;

// ---------------------------------------------------------------- the sea floor
// colour: base tint; alpha: rock (0 sand .. 1 rock); material y: gravel, z: weed, w: city paving
const FLOOR_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); float fw = length(fwidth(vW)), kA = 1. - smoothstep(.4, 1.5, fw*.06), kB = 1. - smoothstep(.4, 1.5, fw*.35);
  vec4 A = texture(uNoise, vW*.011 + .3), B = texture(uNoise, vW*.09 + .6), C = texture(uNoise, vW*.45 + .1);
  // sand ripples across the current, broken up
  vec2 rd = vec2(dot(vW.xz, vec2(.94, .34)), dot(vW.xz, vec2(-.34, .94)));
  float rip = sin(rd.x*1.15 + A.r*7. + sin(rd.y*.05)*2.)*.5 + .5, ripK = kB*(1. - vC.a)*(1. - vM.w);
  vec3 n = normalize(n0 + vec3(.94, 0., .34)*cos(rd.x*1.15 + A.r*7. + sin(rd.y*.05)*2.)*.18*ripK);
  vec3 sand = vC.rgb*(.86 + .2*mix(.5, A.g, kA))*(.92 + .1*rip*ripK);
  vec3 rock = vec3(.36, .37, .36)*(.7 + .5*B.r)*(.9 + .2*C.g);
  float rk = clamp(vC.a + (B.g - .5)*.5*vC.a, 0., 1.);
  vec3 alb = mix(sand, rock, rk);
  float grav = smoothstep(.55, .75, C.r)*vM.y*kB; alb = mix(alb, vec3(.42, .4, .36)*(.7 + .6*C.b), grav*.6);
  float weed = smoothstep(.45, .7, A.b*.8 + B.b*.4)*vM.z; alb = mix(alb, mix(vec3(.13, .2, .08), vec3(.3, .26, .1), B.r), weed*.7);
  // the city's paving: large slabs with joints
  if (vM.w > .01) { vec2 pq = vW.xz/vec2(6., 6.), pf = fract(pq); float px = length(fwidth(pq)), jk = 1. - smoothstep(.15, .5, px);
    float jt = (1. - smoothstep(.02, .03 + px, min(min(pf.x, 1. - pf.x), min(pf.y, 1. - pf.y))))*jk;
    vec3 pav = vec3(.62, .64, .6)*(.85 + .2*h21(floor(pq)))*(1. - jt*.3); alb = mix(alb, pav, vM.w*(1. - weed*.5)); }
  float rough = mix(.92, .7, rk);
  vec3 col = lit(alb, rough, 0., n, v, vW, .9 + .1*A.b, kA);
  o = vec4(fogged(col, vW, 0.), 1.); }`;

// ---------------------------------------------------------------- glass (premultiplied alpha; colour alpha: the glow of what lies behind it)
const GLASS_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
void main(){ vec3 n = normalize(vN), v = normalize(uCam - vW); if (dot(n, v) < 0.) n = -n;
  float nv = max(dot(n, v), 0.), F = .03 + .97*pow(1. - nv, 5.), fw = length(fwidth(vW)), k = 1. - smoothstep(.3, 1.2, fw*.2);
  vec3 R = reflect(-v, n), refl = min(textureLod(uEnv, R, .8).rgb, vec3(5.))*uEnvInt + uSunCol*absorb(vW.y)*pow(max(dot(R, uSunDir), 0.), 300.)*2.;
  float cs = caustic(vW, k*max(n.y, 0.)) - 1., streak = smoothstep(.58, .8, texture(uNoise, vec3(vW.x*.05, vW.y*.02, vW.z*.05) + .2).g)*k;
  vec3 col = refl*F + vC.rgb*vC.a + vec3(.6, .9, 1.)*max(cs, 0.)*.06*uSunCol*absorb(vW.y) + vec3(.1, .16, .14)*streak*.08;
  float a = clamp(F*.85 + .06 + vC.a*.4 + streak*.05 + max(cs, 0.)*.02, 0., 1.);
  float f = fogK(vW); col = mix(col, fogC(v)*a, f);
  o = vec4(col, a); }`;

// ---------------------------------------------------------------- the sea's surface
const SEA_VS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uModel, uVP; uniform vec3 uCam; uniform float uTime;
out vec3 vW; out vec3 vNw; out float vCrest;
const vec4 WV[4] = vec4[4](vec4(.8, .6, 62., .34), vec4(-.3, .95, 37., .22), vec4(.95, -.2, 21., .14), vec4(.2, .98, 11., .07));
void main(){ vec4 w = uModel*vec4(aPos, 1.); float d = length(w.xz - uCam.xz), att = 1. - smoothstep(700., 2600., d); vec3 p = vec3(w.x, 0., w.z), dx = vec3(1., 0., 0.), dz = vec3(0., 0., 1.); float cr = 0.;
  for (int i = 0; i < 4; i++) { vec2 dir = normalize(WV[i].xy); float k = 6.2832/WV[i].z, c = sqrt(9.8/k), a = WV[i].w*att, f = k*(dot(dir, w.xz) - c*uTime), q = .55;
    p.x += dir.x*a*q*cos(f); p.z += dir.y*a*q*cos(f); p.y += a*sin(f); cr += a*sin(f);
    dx += vec3(-dir.x*dir.x*q*a*k*sin(f), dir.x*a*k*cos(f), -dir.x*dir.y*q*a*k*sin(f)); dz += vec3(-dir.x*dir.y*q*a*k*sin(f), dir.y*a*k*cos(f), -dir.y*dir.y*q*a*k*sin(f)); }
  p.y += w.y; vW = p; vNw = normalize(cross(dz, dx)); vCrest = cr; gl_Position = uVP*vec4(p, 1.); }`;
const SEA_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW; in vec3 vNw; in float vCrest; out vec4 o;
${LIGHT}
uniform vec3 uDeepC, uShallowC; uniform vec4 uHoleA, uHoleB; /* xz centre, radius: the shaft heads standing in the sea */
void main(){
  if (length(vW.xz - uHoleA.xy) < uHoleA.z || length(vW.xz - uHoleB.xy) < uHoleB.z) discard;
  vec3 v = normalize(uCam - vW); float dist = length(uCam - vW), fw = length(fwidth(vW.xz)), k1 = 1. - smoothstep(.3, 1.2, fw*.05), k2 = 1. - smoothstep(.3, 1.2, fw*.2);
  vec4 A = texture(uNoise, vec3(vW.xz*.019 + uTime*vec2(.01, .006), uTime*.005)), B = texture(uNoise, vec3(vW.xz*.071 - uTime*vec2(.025, -.017), .5 + uTime*.008));
  vec3 n = normalize(vNw + vec3((A.r - .5)*.4*k1 + (B.g - .5)*.25*k2, 0., (A.g - .5)*.4*k1 + (B.r - .5)*.25*k2));
  bool below = uCam.y < vW.y;
  if (!below) { if (dot(n, v) < .02) n = normalize(n + v*(.02 - dot(n, v)));
    float nv = max(dot(n, v), 0.), F = .02 + .98*pow(1. - nv, 5.); vec3 R = reflect(-v, n); R.y = abs(R.y);
    vec3 sky = min(textureLod(uEnv, R, 1. + clamp(log2(1. + fw*.3), 0., 3.)).rgb, vec3(8.));
    float thin = clamp(vCrest*.9 + .5, 0., 1.);
    vec3 body = mix(uDeepC, uShallowC, thin*.6)*(textureLod(uEnv, vec3(0., 1., 0.), 5.).rgb*uEnvInt*.6 + uSunCol*max(uSunDir.y, 0.)*.08);
    vec3 glint = uSunCol*pow(max(dot(R, uSunDir), 0.), 600.)*18.*smoothstep(0., .05, uSunDir.y);
    float foam = smoothstep(.62, .8, A.b*.6 + B.b*.5 + vCrest*.6)*k1*.6;
    vec3 col = mix(body*(1. - F) + sky*F + glint, vec3(.8, .85, .87)*(uSunCol*.25 + textureLod(uEnv, vec3(0., 1., 0.), 4.).rgb*uEnvInt), foam);
    o = vec4(fogged(col, vW, 0.), 1.); return; }
  // from below: inside Snell's window the sky, bent into a cone of 48.6 degrees round the zenith; outside it the surface
  // mirrors the deep; the window's edge rimmed with colour, the whole surface rippling with light
  vec3 nd = -n; /* facing the camera, below */
  float c = dot(-v, vec3(0., 1., 0.)), win = smoothstep(.62, .68, c + (A.r - .5)*.06);
  vec3 R = refract(-v, nd, 1.33); vec3 sky = R == vec3(0.) ? vec3(0.) : min(textureLod(uEnv, R, 2.).rgb, vec3(6.))*uEnvInt*1.2 + uSunCol*pow(max(dot(R, uSunDir), 0.), 80.)*3.;
  vec3 deep = uFogCol*(.8 + .4*B.g);
  vec3 col = mix(deep, sky*(.7 + .5*A.g), win) + uSunCol*.08*smoothstep(.55, .9, A.b*.6 + B.b*.5)*win;
  o = vec4(fogged(col, vW, 0.), 1.); }`;

// ---------------------------------------------------------------- the open water round the camera
const DEEP_FS = `#version 300 es
precision highp float; in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam, uSunDir, uSunCol, uFogCol; uniform float uTime; uniform highp sampler3D uNoise; uniform vec4 uSea;
void main(){ vec3 d = normalize(vW - uCam); float y = d.y;
  vec3 col = uFogCol*(y > 0. ? 1. + 1.6*pow(y, 1.6) : 1. - .55*pow(-y, .7)) + uSunCol*.045*pow(max(dot(d, uSunDir), 0.), 6.);
  // far overhead, the surface's glimmer and rays fanning down from it (only where the surface is near enough to see)
  float shallow = exp(-(uSea.x - uCam.y)*.006), m = texture(uNoise, vec3(d.xz/(.25 + max(y, .05))*.6 + uTime*.01, .3 + uTime*.02)).r;
  col += uSunCol*smoothstep(.75, 1., y)*shallow*(.03 + .06*m) + uSunCol*smoothstep(.2, .9, y)*.02*shallow*smoothstep(.45, .7, texture(uNoise, vec3(atan(d.x, d.z)*1.3, uTime*.03, .7)).g);
  o = vec4(col, 1.); }`;

// ---------------------------------------------------------------- light shafts (additive): colour alpha 0 at the shaft's top, 1 at its foot
const RAY_FS = `#version 300 es
precision highp float; in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam, uSunCol; uniform float uTime, uRayI; uniform highp sampler3D uNoise;
void main(){ vec3 n = normalize(vN), v = normalize(uCam - vW); float f = pow(abs(dot(n, v)), 1.5), h = vC.a;
  float fade = smoothstep(0., .15, h)*smoothstep(1., .35, h), dist = length(uCam - vW), near = smoothstep(10., 70., dist)*(1. - smoothstep(900., 1800., dist));
  float flick = texture(uNoise, vec3(vW.x*.004 + uTime*.015, vW.z*.004, uTime*.02)).r, m = texture(uNoise, vW*.02 + vec3(0., -uTime*.02, uTime*.006)).g;
  o = vec4(vC.rgb*uSunCol*uRayI*f*fade*near*(.35 + .9*flick)*(.7 + .5*m), 1.); }`;

// ---------------------------------------------------------------- flood jets (additive): material y = 0..1 along the jet
const JET_FS = `#version 300 es
precision highp float; in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam; uniform float uTime, uJetI; uniform highp sampler3D uNoise;
void main(){ vec3 n = normalize(vN), v = normalize(uCam - vW); float rim = 1. - abs(dot(n, v));
  float a = texture(uNoise, vec3(vL.x*.35 - uTime*2.6, vL.y*.35, vL.z*.35 + uTime*.4)).r, b = texture(uNoise, vec3(vL.x*.9 - uTime*4.1, vL.y*.9 + .3, vL.z*.9)).g;
  float foam = smoothstep(.35, .75, a*.7 + b*.5)*(.5 + .8*rim);
  o = vec4(vec3(.75, .9, 1.)*foam*uJetI*vC.a, 1.); }`;

// ---------------------------------------------------------------- kelp and fish
const KELP_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
void main(){ vec3 n = normalize(vN), v = normalize(uCam - vW); if (dot(n, v) < 0.) n = -n;
  float vein = smoothstep(.45, .5, abs(fract(vL.y*.4 + vL.x*.1) - .5));
  vec3 alb = vC.rgb*(.8 + .3*vM.w)*(1. - vein*.1);
  vec3 col = lit(alb, .7, 0., n, v, vW, .8 + .2*vM.w, .5) + vC.rgb*uSunCol*absorb(vW.y)*.12*max(dot(-n, uSunDir), 0.); /* light through the frond */
  o = vec4(fogged(col, vW, 0.), 1.); }`;
const FISH_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
void main(){ vec3 n = normalize(vN), v = normalize(uCam - vW); if (dot(n, v) < 0.) n = -n;
  float belly = smoothstep(.1, -.2, vL.y), stripe = smoothstep(.45, .5, abs(fract(vL.z*1.6) - .5))*(1. - belly);
  vec3 alb = mix(vC.rgb*(1. - stripe*.3), vec3(.85, .88, .9), belly*.7);
  vec3 col = lit(alb, .25, .55, n, v, vW, 1., .3);
  o = vec4(fogged(col, vW, 0.), 1.); }`;

export function ensureAtlantisPrograms(gfx) {
  if (gfx.P.c24build) return gfx.P;
  gfx.P.c24build = gfx.prog(VS, BUILD_FS); gfx.P.c24floor = gfx.prog(VS, FLOOR_FS); gfx.P.c24glass = gfx.prog(VS, GLASS_FS);
  gfx.P.c24sea = gfx.prog(SEA_VS, SEA_FS); gfx.P.c24deep = gfx.prog(VS, DEEP_FS); gfx.P.c24ray = gfx.prog(VS, RAY_FS); gfx.P.c24jet = gfx.prog(VS, JET_FS);
  gfx.P.c24kelp = gfx.prog(KELP_VS, KELP_FS); gfx.P.c24fish = gfx.prog(FISH_VS, FISH_FS);
  return gfx.P;
}

// ---------------------------------------------------------------- geometry helpers
// kinds of c24build (material z: kind + variant/10)
export const K24 = Object.freeze({ curtain: 0, stone: 1, steel: 2, light: 3, lowrise: 4 });
const v3 = (x, y, z) => new Vec3(x, y, z);
// a superellipse cross-section point (exponent e: 2 an ellipse, larger squarer) at angle a, half-axes ax, ay
export function superPt(a, ax, ay, e = 3) { const c = Math.cos(a), s = Math.sin(a); return [ax * Math.sign(c) * Math.pow(Math.abs(c), 2 / e), ay * Math.sign(s) * Math.pow(Math.abs(s), 2 / e)]; }
// the half-axes of a superellipse that holds the corridor's rectangle (w by h) with a margin m
export function tubeAxes(w, h, e = 3, m = 1) { const k = Math.pow(2, 1 / e); return [w * k + m, h * k + m]; }
// a surface of revolution about the world's Y axis at (cx, cy, cz): profile [[r, y], ...] from bottom to top
export function latheY(g, cx, cy, cz, prof, seg, col, a0 = 0, a1 = Math.PI * 2) {
  const rows = [];
  for (let j = 0; j < prof.length; j++) { const [r, y] = prof[j], pr = prof[Math.max(0, j - 1)], nx = prof[Math.min(prof.length - 1, j + 1)], dy = nx[1] - pr[1], dr = nx[0] - pr[0], l = Math.hypot(dy, dr) || 1, nr = dy / l, ny = -dr / l, row = [];
    for (let k = 0; k <= seg; k++) { const a = a0 + (a1 - a0) * k / seg, ca = Math.cos(a), sa = Math.sin(a); row.push(g.raw(v3(cx + ca * r, cy + y, cz + sa * r), v3(ca * nr, ny, sa * nr), col)); }
    rows.push(row); }
  for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < seg; k++) g.quad(rows[j][k], rows[j + 1][k], rows[j + 1][k + 1], rows[j][k + 1]);
  return g;
}
// an upright box in world space (yaw a about Y) from y0 to y1
export function boxY(g, x, z, y0, y1, sx, sz, a, col) { const q = new Quat().setAxisAngle(0, 1, 0, a); g.at(x, (y0 + y1) / 2, z, q).box(sx, y1 - y0, sz, col); return g; }
// the rotation that stands Geo's cylinders (along +Z) upright (along +Y), their first radius at the bottom
export const QV = new Quat().setAxisAngle(1, 0, 0, -Math.PI / 2);
export { v3 };
