// GALACTICUS V28 — the kit of Paradox (src/render/courses/paradox.js): its own shader programs and generators.
//   v28ground  the anomaly zone's ground: grass and dust over dark rock, the fissures of the shattered plain glowing
//              from inside. It works for land that hangs upside down too: "up" for slope and grass is the land's own
//              (vM.w = 1: the land's up is the world's down), and such land is lit as well by the sun mirrored in the
//              horizon, the anomaly's own light. vC.rgb: the grass's tint; vM.x rock (cliffs and scree), vM.y the
//              fissures' glow, vM.z dust (bare ground).
//   v28fall    water falling the wrong way: a sheet flowing away from its source, foam at the source, mist at its end;
//              vC.rgb its tint, vC.a 0..1 across it; vM: metres across, metres along, its length, the flow's speed
//   v28abyss   the glowing depths under the broken plain (additive)
import { Vec3, Quat } from '../../math.js';
import { VS, LIGHT } from './v9kit.js';

const GROUND_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); vec3 gn = cross(dFdx(vW), dFdy(vW)); if (dot(gn, v) < 0.) gn = -gn; if (dot(n0, gn) < 0.) n0 = -n0;
  float inv = step(.5, vM.w); vec3 up = vec3(0., inv > .5 ? -1. : 1., 0.);
  float fw = length(fwidth(vW)), slope = 1. - dot(n0, up);
  float kA = 1. - smoothstep(.35, 1.4, fw*.08), kB = 1. - smoothstep(.35, 1.4, fw*.45), kD = 1. - smoothstep(.35, 1.4, fw*1.9);
  vec4 A = texture(uNoise, vec3(vW.xz*.08, .19)), B = texture(uNoise, vec3(vW.xz*.45, .43)), C = texture(uNoise, vec3(vW.xz*.006, .87)), D = texture(uNoise, vec3(vW.xz*1.9, .61));
  vec3 grass = vC.rgb*(.76 + .46*mix(.5, A.r, kA))*(.86 + .28*mix(.5, B.g, kB));
  grass = mix(grass, grass*vec3(1.3, 1.08, .62), smoothstep(.6, .82, C.g)*.5);
  vec3 dust = vec3(.46, .4, .44)*(.8 + .3*mix(.5, A.b, kA));
  vec3 rockC = vec3(.26, .24, .28)*(.75 + .45*mix(.5, B.r, kB))*(.85 + .3*C.r);
  float rock = clamp(vM.x + smoothstep(.32, .6, slope + (A.g - .5)*.25), 0., 1.);
  vec3 alb = mix(mix(grass, dust, clamp(vM.z + smoothstep(.62, .8, C.b)*.4, 0., 1.)), rockC, rock);
  // the fissures: a network of thin glowing cracks (ridged noise), wider and brighter where the plain is most broken
  vec2 q = vW.xz*.021; float r1 = abs(texture(uNoise, vec3(q, .33)).r - .5), r2 = abs(texture(uNoise, vec3(q*2.3 + .4, .57)).g - .5);
  float crack = (1. - smoothstep(.0, .012 + .02*vM.y, r1))*.8 + (1. - smoothstep(0., .008 + .012*vM.y, r2))*.5;
  crack *= smoothstep(.05, .4, vM.y)*mix(.35, 1., kB);
  float rough = .9 - rock*.15, ao = .8 + .2*mix(.5, A.g, kA);
  vec3 n = normalize(n0 + vec3(A.r - .5, 0., A.g - .5)*.3*kA*(1. - rock) + vec3(B.g - .5, 0., B.b - .5)*.3*kB*rock);
  alb *= 1. - crack*.6;
  vec3 col = lit(alb, rough, 0., n, v, vW, ao);
  // the anomaly's light: the sun mirrored in the horizon lights land that faces down (all land, a little)
  vec3 Lm = vec3(uSunDir.x, -uSunDir.y, uSunDir.z); col += alb*uSunCol*max(dot(n, Lm), 0.)*(.12 + .6*inv);
  float pulse = .75 + .25*sin(uTime*1.3 + vW.x*.01 + vW.z*.013);
  vec3 emi = mix(vec3(1., .45, .12), vec3(.7, .3, 1.), smoothstep(.4, .7, C.r))*crack*2.4*pulse;
  o = vec4(fogged(col + emi, vW, crack), 1.); }`;

const FALL_FS = `#version 300 es
precision highp float; in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam, uSunCol, uFogCol; uniform float uTime, uFog; uniform highp sampler3D uNoise;
void main(){
  float across = vM.x, along = vM.y, len = vM.z, sp = vM.w, u = along/len, d = length(uCam - vW);
  vec4 A = texture(uNoise, vec3(across*.05, along*.012 - uTime*sp*.012, .2)), B = texture(uNoise, vec3(across*.16 + .3, along*.04 - uTime*sp*.03, .6));
  float streak = smoothstep(.35, .8, A.r*.65 + B.g*.55), edge = smoothstep(0., .12, vC.a)*smoothstep(1., .88, vC.a);
  float foamLo = smoothstep(.1, 0., u)*(.6 + .4*B.b), mist = smoothstep(.6, 1., u);
  vec3 col = mix(vC.rgb*.5, vec3(.95, .97, 1.), streak*.55 + foamLo)*(.5 + .22*uSunCol.r);
  float a = clamp((.3 + .55*streak + foamLo)*edge*(1. - mist*.85), 0., .9);
  float fog = 1. - exp(-uFog*uFog*d*d); col = mix(col, uFogCol, fog);
  o = vec4(col*a, a); }`;

// the abyss under the broken plain: veins of light drifting in the dark far below (additive: where it is dark the sky
// below shows through); vM.x fades it out toward its rim
const ABYSS_FS = `#version 300 es
precision highp float; in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam, uFogCol; uniform float uTime, uFog; uniform highp sampler3D uNoise;
void main(){
  vec2 q = vW.xz*.0016; float t = uTime*.015;
  vec4 A = texture(uNoise, vec3(q + vec2(t, -t*.7), .21)), B = texture(uNoise, vec3(q*3.1 - vec2(t*1.3, t), .47)), C = texture(uNoise, vec3(q*.3, .77 + t*.1));
  float d = length(uCam - vW), fw = clamp(d/4000., 0., 1.);
  float r1 = 1. - smoothstep(0., .05 + .06*fw, abs(A.r - .5)), r2 = (1. - smoothstep(0., .035 + .05*fw, abs(B.g - .5)))*(1. - fw);
  vec3 hot = mix(vec3(1., .36, .07), vec3(.72, .22, 1.), smoothstep(.35, .7, C.r));
  vec3 col = hot*(.03 + .16*C.g*C.g) + hot*(r1*.9 + r2*.55*A.b)*1.8*(.75 + .25*sin(uTime*.7 + C.b*12.));
  o = vec4(col*vM.x*(1. - .6*smoothstep(1500., 6000., d)), 1.); }`;

export function ensureParadoxPrograms(gfx) {
  if (gfx.P.v28ground) return gfx.P;
  gfx.P.v28ground = gfx.prog(VS, GROUND_FS); gfx.P.v28fall = gfx.prog(VS, FALL_FS); gfx.P.v28abyss = gfx.prog(VS, ABYSS_FS);
  return gfx.P;
}
export const v3 = (x, y, z) => new Vec3(x, y, z);
