// GALACTIC RUSH V25 — the Battlecruiser's own shaders (src/render/courses/cruiser.js builds the geometry).
// Inside a warship no sun reaches: the light comes from the ship's own fittings (the strip lights along the corridors'
// ceilings, the flood lights of the hangars, the glow of the reactor and the engines), from the red of the battle alarm
// pulsing over everything, and, in the two hangars, from the star outside, through the open mouth and the hole blown in the
// starboard door. Material x: the coordinate round the cross-section (metres), y: along the course (metres), z: kind
// (+ variant / 10), w: damage (0 intact .. 1 burnt out). Colour alpha: how open the surface is to the star (0 indoors).
//   c25ship   kind 0 wall plating (panels, seams, vents, rivets, indicator lights), 1 deck (plates, gratings, the yellow
//             and black of the safety lines, the hangars' landing marks), 2 ceiling (dark plating, recessed light panels),
//             3 light (colour = light), 4 structure (frames, beams, trusses: dark gunmetal, bolt heads), 5 hazard paint
//             (blast door frames, lift rails), 6 glass (dark, reflective: the control rooms' windows)
//   c25field  the main hangar's atmosphere field across its mouth: a faint blue shimmer, brighter at grazing angles
//   c25glow   energy: the reactor's core, the engines' throats, plasma in the conduits (animated, additive)
import { Vec3 } from '../../math.js';
import { CSHADE } from '../cshade.js';

const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aCol; layout(location=8) in vec4 aMat;
layout(location=3) in vec4 aI0; layout(location=4) in vec4 aI1; layout(location=5) in vec4 aI2; layout(location=6) in vec4 aI3; layout(location=7) in vec4 aICol;
uniform mat4 uModel, uVP;
out vec3 vN; out vec3 vW; out vec4 vC; out vec4 vM; out vec3 vL;
void main(){ mat4 m = uModel*mat4(aI0, aI1, aI2, aI3); vec4 w = m*vec4(aPos, 1.); vW = w.xyz; vL = aPos; vN = mat3(m)*aNor; vC = aCol*vec4(aICol.rgb, 1.); vM = aMat; gl_Position = uVP*w; }`;

const COMMON = `
uniform vec3 uCam, uSunDir, uSunCol, uFogCol; uniform float uFog, uEnvInt, uTime; uniform vec2 uFogH;
uniform samplerCube uEnv; uniform sampler2DShadow uShadow; uniform mat4 uShadowVP; uniform float uShadowOn;
uniform vec4 uPL[4]; uniform vec3 uPLc[4]; uniform int uNPL; uniform highp sampler3D uNoise;
uniform vec4 uFit; /* rgb: the fittings' light, a: the alarm's pulse 0..1 */
float D_GGX(float nh, float a){ float a2 = a*a, d = nh*nh*(a2 - 1.) + 1.; return a2/(3.14159*d*d); }
${CSHADE}
float shadowAt0(vec3 w, vec3 n); /* V30: the cloud deck's shade on top of the shadow map (cshade.js) */
float shadowAt(vec3 w, vec3 n){ return shadowAt0(w, n)*cloudShade(w); }
float shadowAt0(vec3 w, vec3 n){ if (uShadowOn < .5) return 1.; vec4 s = uShadowVP*vec4(w + n*.3, 1.); vec3 p = s.xyz/s.w*.5 + .5;
  float edge = max(abs(p.x - .5), abs(p.y - .5))*2.; if (edge > 1. || p.z > 1. || p.z < 0.) return 1.;
  vec2 t = 1./vec2(textureSize(uShadow, 0)); float acc = 0.;
  for (int i = -1; i <= 1; i += 2) for (int j = -1; j <= 1; j += 2) acc += texture(uShadow, vec3(p.xy + vec2(i, j)*t*.75, p.z - .00012));
  return mix(acc*.25, 1., smoothstep(.8, 1., edge)); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
vec3 fogged(vec3 col, vec3 W){ float d = length(uCam - W), f = 1. - exp(-uFog*uFog*d*d); return mix(col, uFogCol, f); }`;

// ---------------------------------------------------------------- the ship's surfaces
const SHIP_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${COMMON}
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); vec3 gn = cross(dFdx(vW), dFdy(vW)); if (dot(gn, v) < 0.) gn = -gn; if (dot(n0, gn) < 0.) n0 = -n0;
  float kind = floor(vM.z + .01), vari = fract(vM.z + .01)*10., dmg = vM.w, fw = length(fwidth(vW));
  float kA = 1. - smoothstep(.3, 1.2, fw*.25), kB = 1. - smoothstep(.3, 1.2, fw*1.2);
  vec2 q = vM.xy; /* round the section, along the course */
  vec4 A = texture(uNoise, vW*.037 + .21), Bn = texture(uNoise, vW*.19 + .55);
  vec3 alb = vC.rgb, n = n0, emi = vec3(0.); float rough = .5, metal = .65, ao = 1.;
  if (kind < .5) { // wall plating: panels 2.4 x 3.2 m, seams, a bevel, here and there a vent or a lit indicator
    vec2 pq = q/vec2(2.4, 3.2), pc = floor(pq), pf = fract(pq), e = min(pf, 1. - pf)*vec2(2.4, 3.2); float seam = 1. - smoothstep(.02, .07, min(e.x, e.y));
    float r = h21(pc + vari), vent = step(.86, r)*step(.25, pf.x)*step(pf.x, .75)*step(.2, pf.y)*step(pf.y, .8)*(.5 + .5*sin(pf.y*3.2*38.));
    alb *= .88 + .18*r; alb *= 1. - seam*.55*kA; alb *= 1. - vent*.45*kB;
    vec3 t1 = normalize(cross(n0, vec3(0., 1., 0.)) + vec3(1e-4)); n = normalize(n0 + t1*(smoothstep(.0, .12, e.x) - 1.)*.25*kA*sign(pf.x - .5));
    float led = step(.97, h21(pc*1.7 + 3.1))*(1. - smoothstep(.0, .08, length((pf - vec2(.9, .85))*vec2(2.4, 3.2))));
    emi += led*mix(vec3(.2, 1., .5), vec3(1., .25, .1), step(.5, h21(pc + 9.)))*3.*(.6 + .4*sin(uTime*3. + r*20.));
    rough = .42 + .2*A.r; metal = .7;
  } else if (kind < 1.5) { // deck: plates, a grating down the middle, safety lines; in the hangars (variant 1) landing marks
    vec2 pq = q/vec2(1.8, 1.8), pc = floor(pq), pf = fract(pq), e = min(pf, 1. - pf)*1.8; float seam = 1. - smoothstep(.02, .06, min(e.x, e.y));
    alb *= (.85 + .12*h21(pc))*(1. - seam*.5*kA);
    float grate = step(abs(q.x), 3.2)*step(vari, .5); float bars = step(.55, fract(q.y*3.))*grate; alb *= 1. - bars*.5*kB; rough = .55;
    float line = step(abs(abs(q.x) - (vari > .5 ? 30. : 3.6)), .18 + (vari > .5 ? .5 : 0.)); vec3 lineC = vari > .5 ? vec3(.95, .82, .3) : vec3(.9, .75, .15);
    alb = mix(alb, lineC, line*.8); float chev = step(.5, fract((q.y + abs(q.x))*.25))*step(abs(q.x), 1.6)*step(.5, vari)*step(fract(q.y/40.), .25); alb = mix(alb, vec3(.9, .9, .85), chev*.6);
    metal = .6;
  } else if (kind < 2.5) { // ceiling: dark plating with recessed light panels every 6 m
    vec2 pq = vec2(q.x/1.6, q.y/6.), pf = fract(pq); float panel = step(abs(pf.x - .5), .32)*step(abs(pf.y - .5), .18)*step(abs(q.x), 4.);
    alb *= .7; emi += uFit.rgb*panel*2.2*(1. - dmg*.9*step(.5, h21(floor(pq) + 4.)));
    rough = .6;
  } else if (kind < 3.5) { // light: the colour is the light's
    o = vec4(fogged(vC.rgb*(1.6 + .4*sin(uTime*2. + vW.x))*(1. - dmg*.85*step(.6, h21(floor(vW.xz*.3)))), vW), 1.); return;
  } else if (kind < 4.5) { // structure: dark gunmetal, bolt heads
    float bolt = step(.82, fract(q.y*1.25))*step(.82, fract(q.x*1.25)); alb *= .55 + .1*A.g; alb *= 1. - bolt*.3*kB; rough = .38 + .2*Bn.r; metal = .85;
  } else if (kind < 5.5) { // hazard paint: yellow and black bands
    float band = step(.5, fract((q.x + q.y)*.35)); alb = mix(vec3(.08), vec3(.95, .72, .1), band); rough = .55; metal = .3;
  } else { // glass
    alb = vec3(.02, .03, .04); rough = .08; metal = 1.; emi += vec3(.05, .09, .12);
  }
  // battle damage: soot and scorching, burnt-out patches
  float soot = smoothstep(.35, .75, A.r*.7 + Bn.g*.4 + dmg*.5 - .3)*dmg; alb = mix(alb, alb*vec3(.18, .16, .15), soot); rough = mix(rough, .9, soot); metal *= 1. - soot*.7;
  float ember = step(.93, Bn.b)*soot*dmg; emi += vec3(2.4, .7, .15)*ember*(.5 + .5*sin(uTime*4. + Bn.r*30.));
  // light: the fittings (from above), the alarm, a little of the space outside in reflections, the star where it reaches
  float nv = max(dot(n, v), 1e-3), open = vC.a; vec3 f0 = mix(vec3(.04), alb, metal);
  vec3 F = f0 + (1. - f0)*pow(1. - nv, 5.);
  float up = clamp(n.y*.5 + .5, 0., 1.); vec3 fit = uFit.rgb*(.35 + .65*up)*(.75 + .25*A.b);
  vec3 alarm = vec3(1., .12, .06)*uFit.a*.32*(.4 + .6*(1. - up));
  vec3 diff = alb*(1. - metal*.6)*(fit + alarm)*ao;
  vec3 pre = min(textureLod(uEnv, reflect(-v, n), rough*5.).rgb, vec3(4.));
  vec3 spec = pre*F*(1. - rough*.6)*(.25 + .75*open)*uEnvInt + fit*F*.35*(1. - rough);
  vec3 col = diff + spec;
  if (open > .01) { vec3 L = uSunDir, h = normalize(L + v); float nl = max(dot(n, L), 0.), nh = max(dot(n, h), 0.), a = max(rough*rough, .003);
    float sh = nl > 0. ? shadowAt(vW, n) : 0.; col += (alb*(1. - metal)/3.14159 + D_GGX(nh, a)*F*.25)*uSunCol*nl*sh*3.14159*open; }
  for (int i = 0; i < 4; i++) { if (i >= uNPL) break; vec3 Lp = uPL[i].xyz - vW; float d = length(Lp); Lp /= d; float at = clamp(1. - d/uPL[i].w, 0., 1.); at *= at; col += alb*uPLc[i]*max(dot(n, Lp), 0.)*at; }
  o = vec4(fogged(col + emi, vW), 1.); }`;

// ---------------------------------------------------------------- the atmosphere field over the hangar's mouth (additive)
const FIELD_FS = `#version 300 es
precision highp float; in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam; uniform float uTime, uFieldI; uniform highp sampler3D uNoise;
void main(){ vec3 n = normalize(vN), v = normalize(uCam - vW); float g = 1. - abs(dot(n, v)), d = length(uCam - vW);
  float w = texture(uNoise, vW*.012 + vec3(0., uTime*.05, uTime*.03)).r, rip = .5 + .5*sin(vW.y*.8 + uTime*3. + w*8.);
  float edge = smoothstep(0., .06, vC.a)*smoothstep(1., .94, vC.a);
  o = vec4(vec3(.25, .55, 1.)*uFieldI*(.15 + .85*g*g)*(.6 + .4*rip)*edge*smoothstep(6., 40., d), 1.); }`;

// ---------------------------------------------------------------- energy (additive): colour = its hue, alpha = intensity
const GLOW_FS = `#version 300 es
precision highp float; in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam; uniform float uTime, uGlowI; uniform highp sampler3D uNoise;
void main(){ vec3 n = normalize(vN), v = normalize(uCam - vW); float f = pow(abs(dot(n, v)), .7);
  float a = texture(uNoise, vec3(vL.x*.05, vL.y*.02 - uTime*.35, vL.z*.05) + vM.w).r, b = texture(uNoise, vec3(vL.x*.11 + uTime*.1, vL.y*.07, vL.z*.11) + .5).g;
  float flow = smoothstep(.35, .75, a*.7 + b*.5), pulse = .8 + .2*sin(uTime*(3. + vM.w*2.) + vL.y*.1);
  o = vec4(vC.rgb*vC.a*uGlowI*(.35 + 1.3*flow)*pulse*(.5 + .5*f), 1.); }`;

export function ensureCruiserPrograms(gfx) {
  if (gfx.P.c25ship) return gfx.P;
  gfx.P.c25ship = gfx.prog(VS, SHIP_FS); gfx.P.c25field = gfx.prog(VS, FIELD_FS); gfx.P.c25glow = gfx.prog(VS, GLOW_FS);
  return gfx.P;
}
export const KS = Object.freeze({ wall: 0, deck: 1, ceil: 2, light: 3, struct: 4, hazard: 5, glass: 6 });
export const v3 = (x, y, z) => new Vec3(x, y, z);
