// GALACTIC RUSH V19 — the kit of Ascension, the space elevator: the planet beneath the course, its cloud layer and the
// sky, all following the height the camera stands for (src/sim/air.js: up to the cloud deck true metres, above it
// growing to about 1,000 km at the station). The planet is a cap of a sphere whose radius is set every frame so that
// the horizon drops as far as it would at the height the camera stands for (R = H * R_planet / h): flat at the sea, a
// curved horizon in the stratosphere, a globe from the station. Its surface is drawn in the planet's own kilometres
// (angle from the anchor times the planet's radius), so nothing swims while the radius changes; near the anchor it is
// the real sea round the platform (waves, glitter), further out islands and continents, at a glancing view the haze of
// the atmosphere. The cloud layer is a second cap above it, at the cloud deck near the sea and sinking onto the planet
// as the camera climbs. The sky dome goes from blue to black, with stars and the thin blue band of the atmosphere over
// the horizon. Programs registered on the renderer next to its others (gfx.js unchanged; the V9 kit's lighting block).
import { LIGHT } from './v9kit.js';

export const PLANET_R = 6371000;

// the cap: aPos = (cos a, s, sin a), s in 0..1 along the radius; uCapA = (R, phiMax, centre x, centre z), uCapB = (y at
// the centre, flat core radius, layer height, unused). Position: a flat core of radius d0, then the sphere of radius R.
const CAP_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aCol; layout(location=8) in vec4 aMat;
uniform mat4 uVP; uniform vec4 uCapA, uCapB;
out vec3 vN; out vec3 vW; out vec4 vC; out vec4 vM; out vec3 vL;
void main(){
  float R = uCapA.x, d0 = uCapB.y, s = aPos.y, D = s*s*(d0 + R*uCapA.y); // distance along the surface from the centre
  float ph = max(0., D - d0)/R, rp = min(D, d0) + R*sin(ph), y = uCapB.x + uCapB.z - 2.*R*sin(ph*.5)*sin(ph*.5);
  vec2 dir = vec2(aPos.x, aPos.z);
  vW = vec3(uCapA.z + dir.x*rp, y, uCapA.w + dir.y*rp); vN = vec3(dir.x*sin(ph), cos(ph), dir.y*sin(ph));
  vL = vec3(dir.x, D, dir.y); vC = aCol; vM = vec4(ph, D, 0., 0.); gl_Position = uVP*vec4(vW, 1.); }`;

// the planet: vM.x the angle from the anchor (radians), vM.y the distance along the cap (geometric metres).
// uPlanet = (altitude the camera stands for in metres, space 0..1, flat core radius, the anchor's own sea radius)
const PLANET_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
uniform vec4 uPlanet, uCapA, uCapB;
float n2(vec2 p, float z){ return texture(uNoise, vec3(p, z)).r; }
float fbm(vec2 p, float z){ float a = 0., w = .5; for (int i = 0; i < 5; i++) { a += w*texture(uNoise, vec3(p, z + float(i)*.13)).r; p *= 2.03; w *= .5; } return a; }
void main(){
  vec3 n = normalize(vN), v = normalize(uCam - vW); float dist = length(uCam - vW);
  float ph = vM.x, D = vM.y, km = (D < uCapB.y ? D : uCapB.y + ph*${(6371000).toFixed(1)})*.001; // the planet's own kilometres from the anchor
  vec2 dir = normalize(vL.xz + 1e-6), Q = dir*km;
  float alt = uPlanet.x, space = uPlanet.y;
  // continents and islands: nothing within 60 km of the anchor, more further out
  float cont = fbm(Q/2600., .11) + .35*fbm(Q/420., .41) - .55 + .12*smoothstep(60., 600., km) - .5*(1. - smoothstep(30., 120., km));
  float land = smoothstep(.0, .025, cont), coast = 1. - smoothstep(0., .06, abs(cont));
  float hum = fbm(Q/900. + 7.1, .63), hi = smoothstep(.12, .32, cont);
  vec3 forest = vec3(.08, .17, .06), grass = vec3(.26, .32, .12), desert = vec3(.62, .48, .3), rockc = vec3(.4, .36, .32), snow = vec3(.92);
  vec3 lc = mix(desert, mix(grass, forest, smoothstep(.45, .65, hum)), smoothstep(.35, .55, hum)); lc = mix(lc, rockc, hi*.6); lc = mix(lc, snow, smoothstep(.3, .42, cont)*.8);
  // the sea: deep blue, shallower over the shelves, waves near the camera
  vec3 deep = vec3(.012, .045, .1), shelf = vec3(.03, .16, .22); vec3 sea = mix(deep, shelf, smoothstep(-.12, 0., cont)*.7);
  float fw = length(fwidth(vW)), kW = 1. - smoothstep(.2, 2., fw*.15);
  vec2 wq = vW.xz*.045 + vec2(uTime*.05, uTime*.03); vec4 Wn = texture(uNoise, vec3(wq, .27)), Wf = texture(uNoise, vec3(wq*3.7 + .3, .77));
  vec3 nw = normalize(n + (vec3(Wn.r - .5, 0., Wn.g - .5)*.5 + vec3(Wf.r - .5, 0., Wf.g - .5)*.25)*kW);
  vec3 sn = land > .5 ? n : nw;
  vec3 alb = mix(sea, lc, land); alb = mix(alb, vec3(.75, .7, .6), coast*land*.4);
  vec3 col;
  if (land < .5) { // water: Fresnel sky reflection and the sun's glitter
    vec3 r = reflect(-v, sn); vec3 sky = textureLod(uEnv, r, 1.).rgb*uEnvInt; float f = .02 + .98*pow(1. - max(dot(sn, v), 0.), 5.);
    vec3 hlf = normalize(v + uSunDir); float g = pow(max(dot(sn, hlf), 0.), mix(900., 120., smoothstep(2000., 200000., alt)));
    col = alb*(uSunCol*max(dot(sn, uSunDir), 0.)*.25 + uEnvInt*.15) + sky*f*(1. - space*.6) + uSunCol*g*mix(3., .8, smoothstep(5000., 300000., alt));
  } else col = lit(alb, .9, 0., sn, v, vW, 1.);
  // the atmosphere over the planet: haze at a glancing view, more from higher up, blue
  float graze = 1. - max(dot(n, v), 0.), haze = clamp(smoothstep(.2, 1., graze)*(.25 + .75*smoothstep(1500., 60000., alt)) + smoothstep(8000., 30000., dist*(1. - space))*.0, 0., 1.);
  vec3 atm = vec3(.38, .58, .95)*(uSunCol*.25 + .05);
  col = mix(col, atm, haze*.85);
  o = vec4(fogged(col, vW, 0.), 1.); }`;

// the cloud layer: cumulus fields in the planet's kilometres; none near the tether (the climb's clear eye), thin
// sheets and broken fields further out, weather systems far away. Alpha blended.
const CLOUD_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
uniform vec4 uPlanet, uCapA, uCapB, uClouds;
void main(){
  vec3 n = normalize(vN), v = normalize(uCam - vW);
  float ph = vM.x, D = vM.y, km = (D < uCapB.y ? D : uCapB.y + ph*${(6371000).toFixed(1)})*.001;
  vec2 dir = normalize(vL.xz + 1e-6), Q = dir*km + vec2(uTime*.002, 0.);
  float fw = length(fwidth(vW)), kD = 1. - smoothstep(.3, 1.5, fw*.01);
  float big = texture(uNoise, vec3(Q/700., .15)).r, mid = texture(uNoise, vec3(Q/40., .45)).r, sm = texture(uNoise, vec3(Q/4., .75)).r, fine = texture(uNoise, vec3(Q*1.4, .35)).r;
  float cov = big*.55 + mid*.35 + mix(.5, sm, .8)*.2 + mix(.5, fine, kD)*.08 - uClouds.x;
  cov *= smoothstep(uClouds.y, uClouds.y*2.2, D); // the clear eye round the tether
  float a = smoothstep(.0, .18, cov);
  float sun = clamp(dot(n, uSunDir)*.5 + .5, 0., 1.), thick = smoothstep(.0, .4, cov);
  vec3 skyI = textureLod(uEnv, vec3(0., 1., 0.), 4.).rgb*uEnvInt;
  vec3 c = mix(vec3(.62, .68, .8)*(skyI*1.2 + uSunCol*.08), vec3(1., .99, .97)*(uSunCol*(.3 + .45*sun) + skyI*.9), smoothstep(.0, .9, sun*.6 + (1. - thick)*.3 + (sm - .5)*.3*kD));
  float graze = 1. - max(dot(n, v), 0.); c = mix(c, vec3(.5, .66, .95)*(uSunCol*.3), smoothstep(.3, 1., graze)*smoothstep(3000., 60000., uPlanet.x)*.6);
  o = vec4(fogged(c, vW, 0.)*a, a*uClouds.z); }`;

// the sky: uSkyA = (space 0..1, the horizon's elevation (radians, below 0 from height), band width, stars), the dome
// is drawn round the camera; the sun's disc and glow, the blue of the day thinning to black, the band of air over
// the horizon, stars where the sky is dark enough
const SKY_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aCol; layout(location=8) in vec4 aMat;
uniform mat4 uVP; uniform vec3 uCam; out vec3 vD;
void main(){ vD = aPos; gl_Position = uVP*vec4(uCam + aPos*52000., 1.); }`; // in front of the far plane (60 km): behind everything the course draws
const SKY_FS = `#version 300 es
precision highp float;
in vec3 vD; out vec4 o;
uniform vec3 uSunDir, uSunCol; uniform vec4 uSkyA; uniform highp sampler3D uNoise;
float hash(vec3 p){ p = fract(p*.3183099 + .1); p *= 17.; return fract(p.x*p.y*p.z*(p.x + p.y + p.z)); }
void main(){
  vec3 d = normalize(vD); float el = asin(clamp(d.y, -1., 1.)), sp = uSkyA.x, dip = uSkyA.y, mu = max(dot(d, uSunDir), 0.);
  // the day sky: zenith to horizon
  float h = clamp((el - dip)/1.5708, 0., 1.);
  vec3 zen = mix(vec3(.11, .27, .68), vec3(.004, .007, .02), sp), hor = mix(vec3(.62, .75, .92), vec3(.02, .04, .09), smoothstep(.0, .85, sp));
  vec3 c = mix(hor, zen, pow(h, mix(.45, .25, sp)));
  // the band of air over the horizon, thinner and brighter seen from higher up
  float w = uSkyA.z, band = exp(-max(el - dip, 0.)/w)*step(dip - .02, el);
  c += vec3(.25, .52, 1.)*band*(.35 + .9*sp)*(.6 + .4*mu);
  // the sun: disc, corona, the glow of the air round it
  c += uSunCol*(pow(mu, 3000.)*60. + pow(mu, 300.)*mix(.5, 1.6, sp) + pow(mu, 12.)*(1. - sp)*.35);
  // stars where the sky is dark
  vec3 g = floor(d*260.); float s = hash(g), b = smoothstep(.9965, 1., s)*smoothstep(.0, .9, uSkyA.w)*(1. - smoothstep(.0, .5, mu));
  vec3 f = fract(d*260.) - .5; b *= smoothstep(.45, .1, length(f));
  c += vec3(.8, .85, 1.)*b*(1.5 + 3.*hash(g + 7.));
  if (el < dip - .02) c = mix(c, hor*.4, smoothstep(dip - .02, dip - .1, el));
  o = vec4(c, 1.); }`;

export function ensureLiftPrograms(gfx) {
  if (gfx.P.c19planet) return gfx.P;
  gfx.P.c19planet = gfx.prog(CAP_VS, PLANET_FS); gfx.P.c19cloud = gfx.prog(CAP_VS, CLOUD_FS); gfx.P.c19sky = gfx.prog(SKY_VS, SKY_FS);
  return gfx.P;
}

// the cap's mesh: NA directions round, K rings out to the edge (denser near the centre, s squared in the shader)
export function capMesh(NA = 160, K = 120) {
  const p = [], n = [], c = [], m = [], idx = [];
  for (let k = 0; k <= K; k++) { const s = k / K; for (let j = 0; j < NA; j++) { const a = j / NA * Math.PI * 2; p.push(Math.cos(a), s, Math.sin(a)); n.push(0, 1, 0); c.push(1, 1, 1, 1); m.push(0, 0, 0, 0); } }
  for (let k = 0; k < K; k++) for (let j = 0; j < NA; j++) { const a = k * NA + j, b = k * NA + (j + 1) % NA, d = (k + 1) * NA + j, e = (k + 1) * NA + (j + 1) % NA; idx.push(a, d, b, b, d, e); }
  return { pos: Float32Array.from(p), nor: Float32Array.from(n), col: Float32Array.from(c), mat: Float32Array.from(m), idx: new Uint32Array(idx) };
}

// the cap's shape for a camera at height H above the sea that stands for the altitude h (metres): the sphere's
// radius (R = H * R_planet / h, so that the horizon drops as far as it would), how far out to draw it (to just past
// the horizon), and the horizon's elevation seen from there
export function capShape(H, h) {
  const Hc = Math.max(2, H), hc = Math.max(2, h), R = Math.min(PLANET_R, Hc * PLANET_R / hc), phiH = Math.acos(R / (R + Hc));
  return { R, phiMax: Math.min(1.45, phiH * 1.25 + 0.002), dip: -phiH };
}
