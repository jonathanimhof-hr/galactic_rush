// GALACTIC RUSH V19 — the kit of Ascension, the space elevator: the planet beneath the course, its cloud layer and the
// sky, all following the height the camera stands for (src/sim/air.js: up to the cloud deck true metres, above it
// growing to about 1,000 km at the station). The planet is a cap of a sphere whose radius is set every frame so that
// the horizon drops as far as it would at the height the camera stands for (R = H * R_planet / h): flat at the sea, a
// curved horizon in the stratosphere, a globe from the station. Its surface is drawn in the planet's own kilometres
// (the distance along the cap scaled by R_planet / R: true metres at the sea, and from any height a feature of the planet
// subtends the angle it would from the height the camera stands for); near the anchor it is
// the real sea round the platform (waves, glitter), further out islands and continents, at a glancing view the haze of
// the atmosphere. The cloud layer is a second cap above it, at the cloud deck near the sea and sinking onto the planet
// as the camera climbs. The sky dome goes from blue to black, with stars and the thin blue band of the atmosphere over
// the horizon. Programs registered on the renderer next to its others (gfx.js unchanged; the V9 kit's lighting block).
import { VS, LIGHT } from './v9kit.js';

export const PLANET_R = 6371000;


// the clouds of the planet, in its kilometres: weather systems (fronts bent by a warp of the field), cumulus cells in
// them, broken fields between, fine fractal edges near the camera; the clear eye round the tether is applied apart
const CLOUD_FN = `
float cn(vec2 p, float z){ return texture(uNoise, vec3(p, z)).r; }
float cloudCov(vec2 Q, float pk, float off){ // pk: planet kilometres per pixel here (each octave fades to its mean as it gets finer than that)
  vec2 w = vec2(cn(Q/2100., .15), cn(Q/2100., .55)) - .5; vec2 Qw = Q + w*1500.;
  float k2 = 1. - smoothstep(30., 120., pk); vec2 w2 = (vec2(cn(Qw/260., .31), cn(Qw/260., .71)) - .5)*k2; Qw += w2*120.;
  float sys = cn(Qw/1300., .23)*.6 + mix(.5, cn(Qw/520., .83), 1. - smoothstep(60., 250., pk))*.4;   // where the weather is
  float kc = 1. - smoothstep(3., 12., pk), kc2 = 1. - smoothstep(1., 4., pk), kf = 1. - smoothstep(.15, .6, pk);
  float cell = mix(.5, smoothstep(.3, .75, cn(Qw/22., .45)), kc), cell2 = mix(.5, cn(Qw/7., .62), kc2); // cumulus clusters (blobs, never creased) and their tufts
  float fine = mix(.5, cn(Qw/1.6, .35)*.6 + cn(Qw/.5, .91)*.4, kf);
  return sys*1.25 - .62 - off + (cell*.55 + cell2*.3 - .42)*.55*smoothstep(.25, .6, sys) + (fine - .5)*.16; }
// the same field without its finer octaves (the second warp, the tufts, the fine edges): five lookups instead of ten, for
// the clouds' relief and their shadows on the sea, where the finer detail is not seen
float cloudCovLite(vec2 Q, float pk, float off){
  vec2 w = vec2(cn(Q/2100., .15), cn(Q/2100., .55)) - .5; vec2 Qw = Q + w*1500.;
  float sys = cn(Qw/1300., .23)*.6 + mix(.5, cn(Qw/520., .83), 1. - smoothstep(60., 250., pk))*.4;
  float cell = mix(.5, smoothstep(.3, .75, cn(Qw/22., .45)), 1. - smoothstep(3., 12., pk));
  return sys*1.25 - .62 - off + (cell*.55 + .15 - .42)*.55*smoothstep(.25, .6, sys); }`;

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
uniform vec4 uPlanet, uCapA, uCapB, uClouds;
${CLOUD_FN}
float n2(vec2 p, float z){ return texture(uNoise, vec3(p, z)).r; }
float fbm(vec2 p, float z){ float a = 0., w = .5; for (int i = 0; i < 5; i++) { a += w*texture(uNoise, vec3(p, z + float(i)*.13)).r; p *= 2.03; w *= .5; } return a; }
void main(){
  vec3 n = normalize(vN), v = normalize(uCam - vW); float dist = length(uCam - vW);
  float ph = vM.x, D = vM.y, km = D*(${(6371000).toFixed(1)}/uCapA.x)*.001; // the planet's own kilometres from the anchor: one scale everywhere (true metres at the sea), so nothing is stretched
  vec2 dir = normalize(vL.xz + 1e-6), Q = dir*km; float pk = length(fwidth(Q));
  float alt = uPlanet.x, space = uPlanet.y;
  // continents and islands: nothing within 60 km of the anchor, more further out
  float cont = fbm(Q/2600., .11) + .35*mix(.48, fbm(Q/420., .41), 1. - smoothstep(40., 200., pk)) - .55 + .12*smoothstep(60., 600., km) - .5*(1. - smoothstep(30., 120., km));
  float land = smoothstep(.0, .025, cont), coast = 1. - smoothstep(0., .06, abs(cont));
  float hum = fbm(Q/900. + 7.1, .63), hi = smoothstep(.12, .32, cont);
  vec3 forest = vec3(.08, .17, .06), grass = vec3(.26, .32, .12), desert = vec3(.62, .48, .3), rockc = vec3(.4, .36, .32), snow = vec3(.92);
  vec3 lc = mix(desert, mix(grass, forest, smoothstep(.45, .65, hum)), smoothstep(.35, .55, hum)); lc = mix(lc, rockc, hi*.6); lc = mix(lc, snow, smoothstep(.3, .42, cont)*.8);
  // the sea: deep blue, shallower over the shelves, waves near the camera
  vec3 deep = vec3(.008, .03, .075), shelf = vec3(.02, .14, .2), reef = vec3(.08, .32, .34); vec3 sea = mix(deep, shelf, smoothstep(-.14, 0., cont)*.75); sea = mix(sea, reef, smoothstep(-.025, 0., cont)*.6);
  sea *= .85 + .3*mix(.48, fbm(Q/180. + 3.3, .52), 1. - smoothstep(20., 90., pk));
  float fw = length(fwidth(vW)), kW = (1. - smoothstep(.2, 2., fw*.15))*(1. - smoothstep(.004, .03, pk)); // waves only where a pixel is a few metres of real sea
  vec2 wq = vW.xz*.045 + vec2(uTime*.05, uTime*.03); vec4 Wn = texture(uNoise, vec3(wq, .27)), Wf = texture(uNoise, vec3(wq*3.7 + .3, .77));
  vec3 nw = normalize(n + (vec3(Wn.r - .5, 0., Wn.g - .5)*.5 + vec3(Wf.r - .5, 0., Wf.g - .5)*.25)*kW);
  vec3 sn = land > .5 ? n : nw;
  vec3 alb = mix(sea, lc, land); alb = mix(alb, vec3(.75, .7, .6), coast*land*.4);
  vec3 col;
  if (land < .5) { // water: Fresnel sky reflection and the sun's glitter
    vec3 r = reflect(-v, sn); vec3 sky = textureLod(uEnv, r, 1.).rgb*uEnvInt; float f = .02 + .98*pow(1. - max(dot(sn, v), 0.), 5.);
    vec3 hlf = normalize(v + uSunDir); float g = pow(max(dot(sn, hlf), 0.), mix(900., 60., smoothstep(2000., 200000., alt)));
    col = alb*(uSunCol*max(dot(sn, uSunDir), 0.)*.25 + uEnvInt*.15) + sky*f*(1. - space*.6) + uSunCol*g*mix(3., .8, smoothstep(5000., 300000., alt));
  } else col = lit(alb, .9, 0., sn, v, vW, 1.);
  // the shadows of the clouds (the same field as the cloud layer, a little toward the sun)
  { float cs = cloudCovLite(Q + uSunDir.xz*2.5 + vec2(uTime*.002, 0.), max(pk, .6), uClouds.x - .35); cs *= smoothstep(uClouds.y, uClouds.y*1.45, D); col *= 1. - .55*smoothstep(0., .25, cs)*(1. - space*.3); }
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
${CLOUD_FN}
void main(){
  vec3 n = normalize(vN), v = normalize(uCam - vW);
  float ph = vM.x, D = vM.y, km = D*(${(6371000).toFixed(1)}/uCapA.x)*.001;
  vec2 dir = normalize(vL.xz + 1e-6), Q = dir*km + vec2(uTime*.002, 0.); float pk = length(fwidth(Q));
  float eye = smoothstep(uClouds.y, uClouds.y*1.45, D);
  float cov = cloudCov(Q, pk, uClouds.x - .35)*eye;
  float a = smoothstep(.0, .14, cov);
  // relief: the side toward the sun lit, the side away and the thick middles in their own shade
  vec2 sd = normalize(uSunDir.xz + 1e-4); float up = cloudCovLite(Q + sd*max(1.2, pk*1.5), pk, uClouds.x - .35)*eye;
  float face = clamp(.55 + (cov - up)*4./max(1., pk*.6), 0., 1.), thick = smoothstep(.05, .5, cov), sunE = clamp(uSunDir.y*1.4 + .2, 0., 1.);
  vec3 skyI = textureLod(uEnv, vec3(0., 1., 0.), 4.).rgb*uEnvInt;
  vec3 lit1 = vec3(1., .985, .96)*(uSunCol*(.55 + .5*face)*sunE + skyI*.75), shade = vec3(.56, .62, .74)*(skyI*1.1 + uSunCol*.12);
  vec3 c = mix(shade, lit1, clamp(face*.85 + (1. - thick)*.35, 0., 1.));
  float graze = 1. - max(dot(n, v), 0.); c = mix(c, vec3(.5, .66, .95)*(uSunCol*.3), smoothstep(.35, 1., graze)*smoothstep(3000., 60000., uPlanet.x)*.55);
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


// the spaceport's surfaces (material: metal, roughness, kind, ground y): 0 the deck's concrete (slabs 7.5 m with
// seams, each its own shade, stains, drains), 1 a modern facade (ribbon windows between metal spandrels, mullions
// every 1.5 m, a membrane roof), 2 a hangar's corrugated cladding (ribs every 0.35 m, panel joints), 3 painted metal
// (tanks, hulls: plates welded in courses), 4 lit (signs, lamps)
const STRUCT_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); vec3 gn = cross(dFdx(vW), dFdy(vW)); if (dot(gn, v) < 0.) gn = -gn; if (dot(n0, gn) < 0.) n0 = -n0;
  float kind = floor(vM.z + .01), fw = length(fwidth(vW)), kA = 1. - smoothstep(.3, 1.2, fw*.08), kB = 1. - smoothstep(.2, 1., fw*.6);
  vec4 A = texture(uNoise, vW*.011 + .19), B = texture(uNoise, vW*.21 + .43);
  vec3 alb = vC.rgb, n = n0; float rough = vM.y, metal = vM.x, ao = 1., emi = 0.;
  vec3 tU = abs(n0.x) > abs(n0.z) ? vec3(0., 0., 1.) : vec3(1., 0., 0.); float wall = step(abs(n0.y), .5);
  if (kind < .5) { // concrete deck
    vec2 q = vW.xz/7.5, c = floor(q), f = abs(fract(q) - .5); float px = length(fwidth(q)), k = 1. - smoothstep(.05, .25, px);
    float seam = (1. - smoothstep(.485 - px, .497, max(f.x, f.y)))*k;
    alb *= (.86 + .2*mix(.5, h21(c), k))*(.88 + .24*A.r); alb *= 1. - (1. - seam)*.35;
    float stain = smoothstep(.55, .78, texture(uNoise, vec3(vW.xz*.004, .6)).g); alb *= 1. - stain*.22; alb *= .86 + .28*texture(uNoise, vec3(vW.xz*.0011, .37)).r;
    if (fract(vM.z + .01) > .05) { alb = vC.rgb*(.8 + .4*A.r)*(.9 + .2*B.g); rough = .9; }
    float drain = (1. - step(.06, length(fract(q + .5) - .5)))*k*step(.5, h21(c + 5.))*(1. - step(.05, fract(vM.z + .01))); alb *= 1. - drain*.6;
    rough = max(rough, .82 + .1*B.r); n = normalize(n0 + vec3(B.r - .5, 0., B.g - .5)*.06*kA); }
  else if (kind < 1.5) { // facade
    if (wall > .5) { float u = dot(vW, tU), y = vW.y - vM.w; vec2 q = vec2(u/1.5, y/4.2), c = floor(q), f = fract(q), px = fwidth(q); float lod = smoothstep(.08, .35, max(px.x, px.y));
      float band = step(.3, f.y)*step(f.y, .9)*step(.6, y), mull = 1. - smoothstep(.04, .07 + px.x*1.5, min(f.x, 1. - f.x));
      float glass = band*(1. - mull*(1. - lod)); glass = mix(glass, .45*step(.6, y), lod);
      vec3 R = reflect(-v, normalize(n0 + (vec3(h21(c), h21(c + 3.), h21(c + 7.)) - .5)*.04));
      vec3 gl = vec3(.02, .035, .05) + min(textureLod(uEnv, R, .5).rgb, vec3(6.))*uEnvInt*(.12 + .6*pow(1. - max(dot(n0, v), 0.), 3.));
      gl += vec3(1., .86, .6)*step(.86, h21(c + 11.))*(1. - lod)*.12;
      alb = mix(alb*(.9 + .15*A.g), gl, glass); rough = mix(.38, .05, glass); metal = mix(.6, 0., glass); ao = .85 + .15*smoothstep(0., 5., y); }
    else { alb = vec3(.42, .43, .44)*(.85 + .3*A.r)*(.9 + .2*B.g); rough = .9; metal = 0.; } }
  else if (kind < 2.5) { // corrugated hangar cladding
    if (wall > .5) { float u = dot(vW, tU)/.35; float px = fwidth(u), k = 1. - smoothstep(.2, .8, px); float s0 = sin(u*6.2832);
      n = normalize(n0 + tU*s0*.35*k); vec2 pq = vec2(dot(vW, tU)/12., (vW.y - vM.w)/6.); vec2 pf = abs(fract(pq) - .5); float pj = 1. - smoothstep(.485, .495, max(pf.x, pf.y))*kA;
      alb *= (.92 + .12*h21(floor(pq)))*(1. - (1. - pj)*.25)*(.9 + .14*A.g); float streak = smoothstep(.55, .8, texture(uNoise, vec3(vW.x*.08, vW.y*.01, vW.z*.08) + .3).g); alb *= 1. - streak*.15; }
    else { float u = dot(vW.xz, vec2(.7, .7))/.5; n = normalize(n0 + vec3(.7, 0., .7)*sin(u*6.2832)*.2*kB); alb *= .9 + .15*A.r; } }
  else if (kind < 3.5) { // painted metal plates
    float y = vW.y/2.5, px = fwidth(y), seam = 1. - smoothstep(.02, .04 + px, abs(fract(y) - .5) - .46); alb *= (.92 + .1*A.g)*(1. - seam*.18*kA);
    float dirt = smoothstep(.6, .85, texture(uNoise, vec3(vW.x*.05, vW.y*.02, vW.z*.05)).b); alb *= 1. - dirt*.12; }
  else { emi = 1.; }
  vec3 col = lit(alb, rough, metal, n, v, vW, ao) + alb*emi*vC.a*2.;
  o = vec4(fogged(col, vW, emi), 1.); }`;

export function ensureLiftPrograms(gfx) {
  if (gfx.P.c19planet) return gfx.P;
  gfx.P.c19planet = gfx.prog(CAP_VS, PLANET_FS); gfx.P.c19cloud = gfx.prog(CAP_VS, CLOUD_FS); gfx.P.c19sky = gfx.prog(SKY_VS, SKY_FS); gfx.P.c19struct = gfx.prog(VS, STRUCT_FS);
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
