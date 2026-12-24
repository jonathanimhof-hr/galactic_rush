// GALACTIC RUSH V16 — the kit of Eden Prime, the garden world: its own shader programs (the land, still and running
// water, waterfalls, the city's stone, a rainbow), registered on the renderer next to its existing programs (gfx.js is
// unchanged: the programs read the scene uniforms it already supplies; the vertex shader and the lighting block are the
// V9 kit's own), and geometry helpers (conifers, cypresses, classical columns, domes). Nothing here is used by the
// eight V2-V10 courses or the Battle Royale arenas.
import { Vec3 } from '../../math.js';
import { Geo, QX } from '../geo.js';
import { VS, LIGHT } from './v9kit.js';
import { blob } from './v10kit.js';

// ---------------------------------------------------------------- the land
// Grass in many greens (lush, yellow-green, dry patches) with meadow flowers close up; bare limestone on steep ground
// in pale strata with ledges and lichen; snow high up (only where the ground is gentle enough to hold it); sand and
// pebbles at the shores, darker where wet; the cultivated land: vine rows on the terraces, a patchwork of fields,
// orchard grass, and the city's paving. Colour rgb: the grass's own tint; material x snow, y shore, z land use
// (0 wild, .25 vines, .5 fields, .75 orchard and park, 1 paving), w bare rock bias. Detail is band-limited by distance.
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
  // grass: the vertex tint varied in drifts and tufts; dry, yellower patches; darker clumps
  vec3 grass = vC.rgb*(.78 + .44*mix(.5, A.r, kA))*(.86 + .28*mix(.5, B.g, kB));
  grass = mix(grass, grass*vec3(1.35, 1.12, .55), smoothstep(.6, .82, C.g + (M.r - .5)*.3)*.55);
  grass = mix(grass, grass*vec3(.75, .9, .8), smoothstep(.62, .8, C.b)*.35);
  // meadow flowers: specks a few decimetres across in drifts, only close up (they average into the grass beyond)
  float drift = smoothstep(.55, .72, C.r + (A.b - .5)*.4), spk = step(.86, mix(0., D.a, kD))*drift*(1. - step(.5, vM.z)*.7);
  vec3 fcol = mix(mix(vec3(.95, .93, .85), vec3(.98, .82, .2), step(.5, fract(D.r*7.))), vec3(.62, .42, .9), step(.78, fract(D.g*5.3)));
  grass = mix(grass, fcol, spk*.85*kD);
  vec3 alb = grass; float rough = .92, ao = .82 + .18*mix(.5, A.g, kA);
  vec3 n = normalize(n0 + vec3(A.r - .5, 0., A.g - .5)*.35*kA + vec3(B.g - .5, 0., B.b - .5)*.25*kB);
  // land use
  float lu = vM.z;
  if (lu > .12 && lu < .37) { // vines: rows along the terrace (across the slope's fall line), green leaves over brown soil
    vec2 fl = normalize(n0.xz + vec2(1e-4)), ac = vec2(-fl.y, fl.x); float r = dot(vW.xz, fl)/2.4, fr = fwidth(r) + 1e-4, k = 1. - smoothstep(.25, .7, fr);
    float row = smoothstep(.06, .24, abs(fract(r) - .5))*k + .7*(1. - k); vec3 soil = vec3(.34, .27, .19)*(.8 + .3*B.r), vine = vec3(.2, .36, .08)*(.8 + .45*A.b);
    alb = mix(soil, vine, row*(.75 + .25*smoothstep(.3, .6, texture(uNoise, vec3(dot(vW.xz, ac)*.35, r*.2, .7)).r))); rough = .95; ao *= .85 + .15*row; }
  else if (lu > .37 && lu < .62) { // fields: a patchwork of plots, each its own crop, with furrows
    vec2 q = vec2(vW.x*.866 + vW.z*.5, -vW.x*.5 + vW.z*.866)/vec2(78., 52.), c = floor(q), f = fract(q); float hc = h21(c), fp = length(fwidth(q))*30. + 1e-4;
    vec3 crop = hc < .3 ? vec3(.62, .52, .24) : hc < .5 ? vec3(.26, .4, .11) : hc < .58 ? vec3(.42, .38, .48) : hc < .8 ? vec3(.5, .45, .21) : vec3(.2, .34, .09);
    float fur = .5 + .5*sin((hc < .5 ? f.x*78. : f.y*52.)*2.6); fur = mix(fur, .5, smoothstep(.2, .8, fp*2.6/6.283));
    float hedge = 1. - smoothstep(.0, .03 + fp*.02, min(min(f.x, 1. - f.x)*1.5, min(f.y, 1. - f.y)));
    alb = mix(crop*(.82 + .3*fur)*(.85 + .3*B.r), vec3(.08, .2, .05), hedge*.85); rough = .9; }
  else if (lu > .62 && lu < .87) { alb = mix(alb, alb*vec3(1.08, 1.12, .92), .5); } // orchard and park lawns: kept grass
  else if (lu > .87) { // paving: pale stone slabs in courses, joints darker, a few worn and stained
    vec2 q = vW.xz/vec2(2.6, 1.3); q.x += floor(q.y)*.5; vec2 c = floor(q), f = fract(q); float fp = length(fwidth(q)) + 1e-4, k = 1. - smoothstep(.15, .5, fp);
    float jt = (1. - smoothstep(.02, .02 + fp*1.5, min(min(f.x, 1. - f.x)*2.6, min(f.y, 1. - f.y)*1.3)))*k;
    vec3 stone = vec3(.6, .56, .49)*(.86 + .22*h21(c)*k + .11*(1. - k))*(.92 + .16*B.r);
    alb = mix(stone*(1. - jt*.35), stone*vec3(.9, .95, .92)*.8, smoothstep(.65, .85, C.a)*.4); rough = .7; n = normalize(mix(n, n0, .85)); ao = .9 - jt*.2; }
  // forest floor and shade under groves (rock bias channel below .5 is the floor's darkness)
  // bare limestone: pale strata with ledges where the ground is steep, more of it where the rock bias says so
  float rk = smoothstep(.36, .58, slope + (A.r - .5)*.22*kA + vM.w*.32 - step(.87, lu)*.5);
  if (rk > .002) { vec2 cp = abs(n0.x) > abs(n0.z) ? vW.zy : vW.xy; vec4 R1 = texture(uNoise, vec3(cp*.06, .29)), R2 = texture(uNoise, vec3(cp*.3, .71));
    float ly = (vW.y + (R1.g - .5)*6.)/5.5, lf = fract(ly), ledge = (1. - smoothstep(.0, .1, lf))*kA;
    vec3 rc = mix(vec3(.4, .39, .36), vec3(.52, .49, .43), h21(vec2(floor(ly), 3.)))*(.72 + .45*mix(.5, R1.r, kA))*(.86 + .22*mix(.5, R2.g, kB));
    rc = mix(rc, rc*vec3(1.12, .98, .85), smoothstep(.55, .75, C.b)*.6); /* warmer, iron-stained bands */
    rc = mix(rc, vec3(.4, .44, .3), smoothstep(.62, .8, R2.b)*.4*kB); rc *= 1. - ledge*.35; /* lichen; the shadow under each ledge */
    if (lu > .12 && lu < .37) { // on the terraces the risers are dry-stone walls: courses of blocks
      vec2 wq = vec2(dot(vW.xz, normalize(vec2(-n0.z, n0.x) + 1e-4))/1.1, vW.y/.55); wq.x += floor(wq.y)*.5; vec2 wf = fract(wq); float wpx = length(fwidth(wq)), wk = 1. - smoothstep(.2, .6, wpx);
      float jt = (1. - smoothstep(.04, .04 + wpx, min(min(wf.x, 1. - wf.x), min(wf.y, 1. - wf.y)*.6)))*wk; rc = vec3(.62, .57, .48)*(.8 + .3*h21(floor(wq)))*(1. - jt*.5); ledge = 0.; }
    alb = mix(alb, rc, rk); rough = mix(rough, .85, rk); ao = mix(ao, .7 + .3*R1.b, rk);
    n = normalize(mix(n, normalize(n0 + vec3(R1.r - .5, -ledge*.6, R1.g - .5)*.6*kA + vec3(R2.r - .5, 0., R2.b - .5)*.3*kB), rk)); }
  // shore: sand and pebbles just above the water, dark where wet
  float sh = vM.y*smoothstep(.5, .25, slope);
  if (sh > .002) { vec3 sand = vec3(.72, .64, .5)*(.85 + .25*mix(.5, B.r, kB)), peb = vec3(.55, .52, .48)*(.7 + .5*D.b);
    vec3 sc = mix(sand, peb, smoothstep(.55, .7, mix(.5, B.a, kB))*.6); float wet = 1. - smoothstep(.3, 1.6, vW.y);
    sc *= 1. - wet*.42; alb = mix(alb, sc, sh); rough = mix(rough, mix(.9, .35, wet), sh); }
  // snow: on gentle ground high up, thinning on steep faces into streaks; bluish in shade, a sparkle close up
  float sn = vM.x*(1. - smoothstep(.32, .62, slope + (A.b - .5)*.3*kA + (C.r - .5)*.2));
  if (sn > .002) { vec3 snow = vec3(.92, .94, .98)*(.92 + .1*mix(.5, B.g, kB)); alb = mix(alb, snow, sn); rough = mix(rough, .55, sn); n = normalize(mix(n, n0, sn*.6)); }
  vec3 col = lit(alb, rough, 0., n, v, vW, ao);
  float spark = sn*step(.985, D.r)*kD*pow(max(dot(reflect(-v, n0), uSunDir), 0.), 4.); col += uSunCol*spark*.6;
  o = vec4(fogged(col, vW, 0.), 1.); }`;

// ---------------------------------------------------------------- still and running water
// The lake, the rivers and the canals: ripples from two noise layers (drifting with the wind on still water, carried
// along the flow on running water), Fresnel reflection of the sky with the banks' green mirrored near the shores, sun
// glitter, a body colour from deep blue to turquoise over the shallows, a lip of foam at the shoreline, and on fast
// water white streaks along the flow. Colour rgb: the water's shallow tint, a: depth/20; material x flow speed (m/s),
// yz flow direction, w closeness of a bank (0..1).
const WATER_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
uniform vec3 uBank, uDeepW;
void main(){
  vec3 v = normalize(uCam - vW); float fw = length(fwidth(vW.xz)), sp = vM.x, depth = vC.a*20.;
  vec2 fd = length(vM.yz) > .01 ? normalize(vM.yz) : vec2(.8, .6), fs = vec2(-fd.y, fd.x);
  vec2 q = vec2(dot(vW.xz, fd), dot(vW.xz, fs)), flow = vec2(uTime*(sp + .25), 0.);
  vec2 q1 = (q - flow)*vec2(.05, .07), q2 = (q - flow*1.3)*vec2(.19, .26);
  float k1 = 1. - smoothstep(.3, 1.2, fw*.05*4.), k2 = 1. - smoothstep(.3, 1.2, fw*.19*4.);
  vec4 A = texture(uNoise, vec3(q1, uTime*.02)), Bn = texture(uNoise, vec3(q2, .5 + uTime*.05));
  float rough_w = .25 + min(sp*.12, .6);
  vec2 g = ((A.rg - .5)*.55*k1 + (Bn.rg - .5)*.4*k2)*rough_w*2.;
  vec3 n = normalize(vec3(g.x*fd.x + g.y*fs.x, 1., g.x*fd.y + g.y*fs.y));
  if (dot(n, v) < .02) n = normalize(n + v*(.02 - dot(n, v)));
  float nv = max(dot(n, v), 0.), F = .02 + .98*pow(1. - nv, 5.); vec3 R = reflect(-v, n); R.y = abs(R.y);
  float blur = clamp(log2(1. + fw*.25), 0., 3.);
  vec3 sky = min(textureLod(uEnv, R, 1. + blur).rgb, vec3(8.))*uEnvInt;
  float bank = vM.w*(1. - smoothstep(.02, .18 + vM.w*.12, R.y)); vec3 refl = mix(sky, uBank*(.55 + .45*max(uSunDir.y, 0.)), bank*.85);
  float sunUp = max(uSunDir.y, 0.), sh = shadowAt(vW, vec3(0., 1., 0.));
  vec3 skyI = textureLod(uEnv, vec3(0., 1., 0.), 5.).rgb*uEnvInt;
  vec3 body = mix(vC.rgb*(.55 + .5*sunUp*sh), uDeepW*(.6 + .5*sunUp), smoothstep(1.5, 14., depth))*(.75 + .4*min(dot(skyI, vec3(.33)), 1.));
  vec3 col = mix(body, refl, F);
  vec3 h = normalize(uSunDir + v); float rgh = .04 + clamp(fw*.003, 0., .2) + sp*.02;
  col += uSunCol*D_GGX(max(dot(n, h), 0.), rgh*rgh)*.05*sh;
  // whitewater on fast water: streaks drawn out along the flow, and a lip of foam at the shoreline
  float st = texture(uNoise, vec3((q - flow*1.6)*vec2(.04, .5), .33)).b, kw = 1. - smoothstep(.4, 1.5, fw*.25);
  float white = smoothstep(.55, .85, st*mix(.6, 1., kw) + (Bn.b - .5)*.3)*smoothstep(2.5, 9., sp);
  float lip = (1. - smoothstep(.05, .5 + fw*.04, depth))*smoothstep(.35, .65, A.b + (Bn.g - .5)*.5*k2)*(1. - smoothstep(4., 20., fw));
  float foam = clamp(max(white, lip*.8), 0., 1.);
  vec3 foamC = vec3(.85, .88, .9)*(skyI*.9 + uSunCol*sunUp*.35*sh);
  col = mix(col, foamC, foam*.85);
  o = vec4(fogged(col, vW, 0.), 1.); }`;

// ---------------------------------------------------------------- falling water
// A waterfall sheet (premultiplied alpha): streaks of white water racing down it (material y: metres down the fall,
// z: speed), torn edges (colour a: 0 at the sheet's sides), a glassy greener core where the water is thick near the
// lip (material w: thickness), lit by sun and sky. Material x: across the sheet 0..1.
const FALL_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); if (dot(n0, v) < 0.) n0 = -n0;
  float u = vM.x, down = vM.y, sp = vM.z, thick = vM.w, fw = length(fwidth(vW)), k = 1. - smoothstep(.4, 1.6, fw*.12);
  vec3 q = vec3(u*vC.g*.18, down*.022 - uTime*sp*.022, .37), q2 = vec3(u*vC.g*.6, down*.08 - uTime*sp*.08, .73);
  float a1 = texture(uNoise, q).r, a2 = texture(uNoise, q2).g, a3 = texture(uNoise, q*vec3(2.1, 3.3, 1.) + .5).b;
  float streak = mix(.6, smoothstep(.25, .8, a1*.6 + a2*.55*k), .8), core = thick*(1. - smoothstep(.0, .6, down/45.));
  float edge = smoothstep(0., .3, vC.a + (a3 - .5)*.45), alpha = clamp((.55 + .45*streak)*edge, 0., 1.)*vC.r; /* colour r: the sheet's opacity (a thin curtain is mostly spray) */
  vec3 L = uSunDir, skyI = textureLod(uEnv, vec3(0., 1., 0.), 4.).rgb*uEnvInt;
  float lit = .3 + .4*max(dot(n0, L), 0.) + .35*pow(max(dot(-v, L), 0.), 3.); /* light through the spray from behind */
  vec3 foamC = vec3(.93, .96, 1.)*(skyI*1.25 + uSunCol*lit*.5);
  vec3 glassy = vec3(.3, .46, .45)*(skyI + uSunCol*.15) + textureLod(uEnv, reflect(-v, n0), 2.).rgb*uEnvInt*.3;
  vec3 col = mix(glassy, foamC, clamp(.35 + streak*.75 - core*.35, 0., 1.));
  col = fogged(col, vW, 0.); o = vec4(col*alpha, alpha); }`;

const FALL21_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
/* V21: falling water. The pattern rides with the water: tau, the seconds a parcel has been falling (sqrt(2 d / g) after d
   metres), less the clock, so it accelerates down the fall and its streaks lengthen as they speed up, with no smearing.
   Glassy and green near the lip, aerated and white within the first tens of metres, breaking into clumps and spray on a
   long fall; frayed edges; lit through from behind. vM: across (0..1), metres fallen, -, thickness; vC: opacity, width,
   -, edge fade. */
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); if (dot(n0, v) < 0.) n0 = -n0;
  float across = vM.x, down = max(vM.y, 0.), thick = vM.w, x = across*vC.g, fw = length(fwidth(vW)), k = 1. - smoothstep(.4, 1.6, fw*.12);
  float tau = sqrt(2.*down/9.8), ph = tau - uTime;
  float s1 = texture(uNoise, vec3(x*.11, ph*.85, .37)).r, s2 = texture(uNoise, vec3(x*.37, ph*2.6, .73)).g, s3 = texture(uNoise, vec3(x*.045, ph*.33, .11)).b;
  float streak = smoothstep(.28, .78, s1*.55 + s2*.5*k);
  float aer = smoothstep(1.5, 32., down), brk = smoothstep(50., 230., down);
  float clumps = smoothstep(.33 + .3*brk, .62 + .22*brk, s3*.6 + s1*.4);
  float edge = smoothstep(0., .3, vC.a + (texture(uNoise, vec3(x*.08, ph*.5, .5)).b - .5)*.5);
  float alpha = clamp((.5 + .5*streak)*mix(1., clumps, .5 + .4*brk)*edge, 0., 1.)*vC.r;
  vec3 L = uSunDir, skyI = textureLod(uEnv, vec3(0., 1., 0.), 4.).rgb*uEnvInt;
  float back = pow(max(dot(-v, L), 0.), 4.), lit = .34 + .36*max(dot(n0, L), 0.) + .5*back;
  vec3 white = vec3(.93, .96, 1.)*(skyI*1.22 + uSunCol*lit*.55);
  vec3 glass = vec3(.15, .3, .29)*(skyI*.9 + uSunCol*.12) + textureLod(uEnv, reflect(-v, n0), 2.).rgb*uEnvInt*.35;
  vec3 col = mix(glass, white, clamp(aer*.78 + streak*.45 - thick*(1. - aer)*.3, 0., 1.));
  col += uSunCol*.3*pow(max(dot(reflect(-L, n0), v), 0.), 48.)*(1. - aer)*streak;
  col = fogged(col, vW, 0.); o = vec4(col*alpha, alpha); }`;

// ---------------------------------------------------------------- the city's stone
// Elegant buildings of pale marble, limestone and sandstone: walls with tall round-headed windows in bays between
// pilasters, a string course at every floor and coursed stone close up; plain stone (columns, cornices, balustrades);
// roof tiles; gold, copper and bronze (metal); glass; lamps. Material z: kind + variant/10 (0 windowed wall, 1 plain
// stone, 2 roof tiles, 3 metal, 4 glass, 5 lamp), w: the ground's height under the building (the ground floor's
// arcade). Colour: the stone's (or metal's, roof's) own colour.
const STONE_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
void main(){
  vec3 n0 = normalize(vN), v = normalize(uCam - vW); vec3 gn = cross(dFdx(vW), dFdy(vW)); if (dot(gn, v) < 0.) gn = -gn; if (dot(n0, gn) < 0.) n0 = -n0;
  float kind = floor(vM.z + .01), vari = fract(vM.z + .01)*10., fw = length(fwidth(vW));
  float kB = 1. - smoothstep(.3, 1.2, fw*.5), kA = 1. - smoothstep(.3, 1.2, fw*.08);
  vec4 A = texture(uNoise, vW*.07 + .19), B = texture(uNoise, vW*.5 + .43);
  vec3 alb = vC.rgb, n = n0; float rough = .62, metal = 0., ao = 1., emi = 0.;
  vec3 tU = abs(n0.x) > abs(n0.z) ? vec3(0., 0., 1.) : vec3(1., 0., 0.); float wall = step(abs(n0.y), .5);
  // stone: soft veining and weathering streaks running down from ledges
  float vein = smoothstep(.47, .5, abs(A.r - .5) + .45)*kA*.18, streak = smoothstep(.6, .85, texture(uNoise, vec3(vW.x*.15, vW.y*.012, vW.z*.15) + .3).g)*wall;
  vec3 stone = alb*(.9 + .14*mix(.5, A.g, kA))*(1. - vein)*(1. - streak*.12);
  if (kind < .5) { // windowed wall
    float u = dot(vW, tU), y = vW.y - vM.w, bw = vari < 3. ? 4.2 : vari < 6. ? 3.4 : 5.;
    vec2 q = vec2(u/bw, y/4.4), c = floor(q), f = fract(q), px = fwidth(q); float lod = smoothstep(.06, .3, max(px.x, px.y));
    float ground = step(c.y, .5); /* the ground floor: a tall arcade */
    vec2 g = ground > .5 ? vec2(f.x, y/8.8) : f;
    float wx = abs(g.x - .5), top = ground > .5 ? .78 : .72, bot = ground > .5 ? 0. : .2, wr = ground > .5 ? .36 : .24;
    float arch = length(vec2(wx/wr, max(0., (g.y - (top - wr*bw/4.4*.9))/(wr*bw/4.4*.9))));
    float win = (1. - smoothstep(.95, 1.02, arch))*step(bot, g.y)*step(wx, wr)*wall*step(.5, h21(vec2(c.x, 7.)) + .55);
    float pil = (1. - smoothstep(.04, .08 + px.x*1.5, min(f.x, 1. - f.x)))*wall, sc = (1. - smoothstep(.02, .04 + px.y*1.5, abs(f.y - .02)))*wall*(1. - ground);
    win *= 1. - lod; float glass = mix(win, .22*wall, lod);
    vec3 R = reflect(-v, normalize(n0 + (vec3(h21(c), h21(c + 3.), h21(c + 7.)) - .5)*.06));
    vec3 gl = vec3(.03, .045, .06) + min(textureLod(uEnv, R, 1.).rgb, vec3(5.))*uEnvInt*(.08 + .5*pow(1. - max(dot(n0, v), 0.), 3.));
    float lit = step(.82, h21(c + 11.))*(1. - lod);
    stone = mix(stone, stone*1.08, pil*.6); stone *= 1. - sc*.25;
    // coursed stone close up: joints between blocks
    vec2 bq = vec2(u/1.6 + floor(y/.6)*.5, y/.6), bf = fract(bq); float bpx = length(fwidth(bq)), jk = 1. - smoothstep(.15, .45, bpx);
    stone *= 1. - (1. - smoothstep(.02, .02 + bpx*1.5, min(min(bf.x, 1. - bf.x)*2.6, min(bf.y, 1. - bf.y))))*jk*.18*(1. - win);
    alb = mix(stone, gl, glass); rough = mix(.6, .08, glass); emi = win*lit*.35; alb += vec3(1., .82, .55)*emi*.4;
    ao = (1. - win*.3)*(.85 + .15*smoothstep(0., 6., y)); }
  else if (kind < 1.5) { alb = stone; rough = .55 + .1*B.r; ao = .9 + .1*A.b;
    if (vari > 8.5) { // the tunnel's lining: pale panels 3 m by 2.5 m, lit softly from behind their joints
      vec2 pq = vec2(dot(vW, tU)/3., vW.y/2.5), pf = abs(fract(pq) - .5); float px = length(fwidth(pq)), seam = 1. - smoothstep(.46 - px, .49, max(pf.x, pf.y));
      alb = vC.rgb*(.92 + .1*h21(floor(pq)))*(1. - (1. - seam)*.45); rough = .35; emi = .1 + (1. - seam)*.25; } }
  else if (kind < 2.5) { // roof tiles: rows down the slope, each tile its own shade; moss in some
    vec3 dn = normalize(vec3(n0.x, 0., n0.z) + 1e-4); float r = dot(vW.xz, dn.xz)/.42 - vW.y*.2/.42, sdv = dot(vW.xz, vec2(-dn.z, dn.x))/.3; float px = fwidth(r) + 1e-4, k = 1. - smoothstep(.2, .6, px);
    float row = mix(.5, smoothstep(.0, .35, fract(r)), k), tile = h21(vec2(floor(r), floor(sdv + floor(r)*.5)));
    alb = alb*(.75 + .35*row)*(.85 + .3*mix(.5, tile, k)); alb = mix(alb, vec3(.25, .3, .14), smoothstep(.7, .9, A.b)*.35); rough = .72; ao = .8 + .2*row;
    if (vari > 4.5) { alb = vC.rgb*(.85 + .25*A.g); metal = .55; rough = .45; float rib = 1. - smoothstep(.03, .06 + px, abs(fract(sdv*.25) - .5)*2. - .9); alb *= 1. - rib*.2; } } // copper and slate
  else if (kind < 3.5) { metal = 1.; rough = vari < 3. ? .22 + .1*B.r : .45 + .15*A.r; alb = vC.rgb*(.88 + .2*A.g);
    if (vari > 6.) { metal = .45; rough = .55; alb = mix(vC.rgb, vec3(.28, .58, .5), smoothstep(.35, .7, A.r + (B.g - .5)*.4)*.8); } } // copper gone to verdigris
  else if (kind < 4.5) { vec3 R = reflect(-v, n0); alb = vec3(.04, .06, .07) + min(textureLod(uEnv, R, .5).rgb, vec3(6.))*uEnvInt*(.1 + .6*pow(1. - max(dot(n0, v), 0.), 4.)); rough = .05; metal = 0.;
    vec2 pq = vec2(dot(vW, tU)/1.8, vW.y/1.8), pf = abs(fract(pq) - .5); float frame = smoothstep(.44, .47, max(pf.x, pf.y))*kA; alb = mix(alb, vC.rgb*.85, frame); rough = mix(.05, .4, frame); metal = frame*.8; } // panes in a bronze frame
  else { emi = 1.; alb = vC.rgb; }
  n = normalize(n + (vec3(A.r, A.g, B.r) - .5)*.08*kA);
  vec3 col = lit(alb, rough, metal, n, v, vW, ao) + alb*emi*2.;
  o = vec4(fogged(col, vW, emi), 1.); }`;

// ---------------------------------------------------------------- a rainbow (additive): bands of hue across the arc
// (colour a: 0 at the inner edge, 1 at the outer), faded at both feet (material x) and in the spray's own shimmer
const BOW_FS = `#version 300 es
precision highp float; in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam; uniform float uTime, uBowI; uniform highp sampler3D uNoise;
void main(){ float r = vC.a, foot = vM.x; vec3 c = clamp(abs(fract(vec3(r*.85) + vec3(0., .667, .333))*6. - 3.) - 1., 0., 1.);
  float band = smoothstep(0., .15, r)*smoothstep(1., .8, r), sh = .7 + .3*texture(uNoise, vW*.01 + vec3(0., uTime*.05, 0.)).r;
  float d = length(uCam - vW), near = smoothstep(60., 300., d);
  o = vec4(c*band*foot*sh*near*uBowI, 1.); }`;

// An irregular tube of rock along a path (a natural column, the arch, the stone bridge over the fall): rings of `sides`
// facets, each vertex's radius rad[j] * (1 + jit[j] * noise) (jit small where the rock stands in the corridor),
// flat-shaded, coloured by its strata.
export function rockTube(g, pts, rad, jit, sides, seed, col) {
  const n = pts.length, rows = [], T = new Vec3(), B = new Vec3(), N = new Vec3(), UP = new Vec3(0, 1, 0), X1 = new Vec3(1, 0, 0); let prevB = null;
  const hsh = (a, b) => { const x = Math.sin(a * 12.9898 + b * 78.233 + seed * 3.17) * 43758.5453; return x - Math.floor(x); };
  for (let j = 0; j < n; j++) { const a = pts[Math.max(0, j - 1)], b = pts[Math.min(n - 1, j + 1)]; T.subVectors(b, a).normalize();
    if (prevB) { B.copy(prevB).addScaled(T, -prevB.dot(T)); if (B.lenSq() < 1e-6) B.crossVectors(T, Math.abs(T.y) > 0.95 ? X1 : UP); B.normalize(); } else B.crossVectors(T, Math.abs(T.y) > 0.95 ? X1 : UP).normalize();
    prevB = B.clone(); N.crossVectors(B, T); const row = [];
    for (let k = 0; k < sides; k++) { const an = (k + 0.37 * hsh(j, 9)) / sides * Math.PI * 2, rr = rad[j] * (1 + jit[j] * (hsh(j, k) * 2 - 1)); row.push(new Vec3().copy(pts[j]).addScaled(B, Math.cos(an) * rr).addScaled(N, Math.sin(an) * rr)); }
    rows.push(row); }
  for (let j = 0; j < n - 1; j++) { const c = typeof col === 'function' ? col(j) : col;
    for (let k = 0; k < sides; k++) { const a = rows[j][k], b = rows[j][(k + 1) % sides], c2 = rows[j + 1][(k + 1) % sides], d = rows[j + 1][k];
      const nn = new Vec3().crossVectors(new Vec3().subVectors(b, a), new Vec3().subVectors(d, a)).normalize(); g.quad(g.raw(a, nn, c), g.raw(b, nn, c), g.raw(c2, nn, c), g.raw(d, nn, c)); } }
  for (const [j, s] of [[0, -1], [n - 1, 1]]) { const c = g.raw(pts[j], T.clone().scale(s), typeof col === 'function' ? col(Math.min(j, n - 2)) : col), ids = rows[j].map(p => g.raw(p, T.clone().scale(s), typeof col === 'function' ? col(Math.min(j, n - 2)) : col)); for (let k = 0; k < sides; k++) g.tri(c, ids[k], ids[(k + 1) % sides]); }
  return g;
}

export function ensureEdenPrograms(gfx) {
  if (gfx.P.e16ground) return gfx.P;
  gfx.P.e16ground = gfx.prog(VS, GROUND_FS); gfx.P.e16water = gfx.prog(VS, WATER_FS); gfx.P.e16fall = gfx.prog(VS, FALL_FS);
  gfx.P.e16stone = gfx.prog(VS, STONE_FS); gfx.P.e16bow = gfx.prog(VS, BOW_FS);
  return gfx.P;
}

// ---------------------------------------------------------------- geometry helpers
const v3 = (x, y, z) => new Vec3(x, y, z);
// A conifer's crown (unit height 1 from its base, unit radius at the bottom): stacked drooping tiers of foliage, each a
// ragged cone, the top a spire. Colour alpha: sway weight (0 at the trunk), material x: translucency (foliage shader).
export function conifer(tiers, seg, seed = 1) {
  const g = new Geo(), rnd = k => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  g.M = [0.55, rnd(1), 0, 0];
  for (let t = 0; t < tiers; t++) {
    const u0 = t / tiers, y0 = 0.05 + u0 * 0.82, y1 = y0 + 0.3 * (1 - u0 * 0.4), r = (1 - u0 * 0.82) * (0.92 + 0.12 * rnd(t + 3)), rows = [];
    for (let j = 0; j <= 2; j++) { const f = j / 2, row = [];
      for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2 + t * 0.7, rag = 1 + 0.16 * Math.sin(a * 5 + t * 2.3 + seed) * (f < 1 ? 1 : 0);
        const rr = (f === 0 ? r * rag : f === 1 ? r * 0.55 : 0.02) * (1 - 0.06 * (j === 0 ? Math.sin(a * 3 + seed) : 0)), y = f === 0 ? y0 - 0.03 * Math.sin(a * 5 + t) : f === 1 ? y0 + (y1 - y0) * 0.55 : y1;
        const nn = v3(Math.cos(a) * (f === 2 ? 0.3 : 0.75), f === 0 ? -0.2 : 0.6, Math.sin(a) * (f === 2 ? 0.3 : 0.75)).normalize();
        row.push(g.raw(v3(Math.cos(a) * rr, y, Math.sin(a) * rr), nn, [1, 1, 1, f === 2 ? 0.25 : Math.min(1, 0.5 + rr)])); }
      rows.push(row); }
    for (let j = 0; j < 2; j++) for (let k = 0; k < seg; k++) g.quad(rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]);
    // the tier's underside (seen from below on the slopes)
    const c = g.raw(v3(0, y0 + 0.06, 0), v3(0, -1, 0), [1, 1, 1, 0.1]); for (let k = 0; k < seg; k++) g.tri(rows[0][k + 1], rows[0][k], c);
  }
  return g.build();
}
// A cypress or poplar: a tall slender flame of foliage (unit height, unit radius), lumpy
export function cypress(detail, seed = 3) { const g = new Geo(); blob(g, v3(0, 0.5, 0), 0.5, seed, [1, 1, 1], { detail, squash: 1, sway: 0.35, lobes: 6, trans: 0.5 });
  for (let k = 0; k < g.p.length; k += 3) { const y = g.p[k + 1], u = Math.max(0, Math.min(1, y)), w = Math.sin(Math.PI * Math.pow(u, 0.75)) * 0.95 + 0.05; g.p[k] *= 2 * w; g.p[k + 2] *= 2 * w; g.p[k + 1] = Math.max(0, y); }
  return g.build(); }
// A classical column centred at x, z from y0 to y1, shaft radius r (fluted with `flutes` facets), a moulded base and a
// capital; the base and capital project at most 0.9 m beyond the shaft (they stand inside the column's collision
// tolerance). Material: plain stone (kind 1).
export function column(g, x, y0, y1, z, r, col, flutes = 20, capital = true) {
  g.M = [0, 0.6, 1.1, 0];
  const base = Math.min(2.2, (y1 - y0) * 0.06), cap = capital ? Math.min(2.6, (y1 - y0) * 0.07) : 0, sh0 = y0 + base, sh1 = y1 - cap, n = flutes;
  const ring = (y, rr) => { const row = []; for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2, fl = k % 2 ? 0.94 : 1; row.push(g.raw(v3(x + Math.cos(a) * rr * fl, y, z + Math.sin(a) * rr * fl), v3(Math.cos(a), 0, Math.sin(a)), col)); } return row; };
  const rows = [ring(sh0, r * 1.02), ring((sh0 + sh1) * 0.5, r), ring(sh1, r * 0.94)];
  for (let j = 0; j < 2; j++) for (let k = 0; k < n; k++) g.quad(rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]);
  const disc = (ya, yb, ra, rb) => { const A = [], B = []; for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nn = v3(c, (ra - rb) / Math.max(0.1, yb - ya) * 0.5, s).normalize();
      A.push(g.raw(v3(x + c * ra, ya, z + s * ra), nn, col)); B.push(g.raw(v3(x + c * rb, yb, z + s * rb), nn, col)); } for (let k = 0; k < 24; k++) g.quad(A[k], A[k + 1], B[k + 1], B[k]); };
  const R = Math.min(r + 0.9, r * 1.32);
  disc(y0, y0 + base * 0.45, R, R); disc(y0 + base * 0.45, y0 + base * 0.75, R, r * 1.12); disc(y0 + base * 0.75, sh0, r * 1.12, r * 1.02);
  if (capital) { disc(sh1, sh1 + cap * 0.35, r * 0.94, r * 1.08); disc(sh1 + cap * 0.35, sh1 + cap * 0.7, r * 1.08, R); const ab = 2 * Math.min(R, (r + 0.9) / Math.SQRT2); g.at(x, sh1 + cap * 0.85, z).box(ab, cap * 0.3, ab, col); } // the abacus: its corners stay within 0.9 m of the shaft's radius
  return g;
}
// A dome over a drum: radius r, its springing at y, rising to a pointed or round crown (k > 1 pointed), with ribs; the
// crown carries a small lantern. g: the stone (drum), gm: the dome's metal or tiles. Returns the top's height.
export function dome(g, gm, x, y, z, r, k = 1.1, drumH = 0, ribs = 16, colStone = [0.82, 0.8, 0.75], colDome = [1, 0.78, 0.36]) {
  if (drumH > 0) { g.M = [0, 0.6, 1.1, 0]; g.at(x, y + drumH / 2, z, QX(-90)).cyl(r * 1.02, r * 1.02, drumH, 32, colStone, false); }
  const H = r * k, prof = []; for (let j = 0; j <= 12; j++) { const a = j / 12 * Math.PI / 2; prof.push([r * Math.cos(a), drumH + H * Math.sin(a) * (k > 1 ? 1 : 1)]); }
  const rows = []; for (const [rr, yy] of prof) { const row = []; for (let s = 0; s <= 48; s++) { const a = s / 48 * Math.PI * 2, rib = 1 + (s % (48 / ribs) === 0 ? 0.012 : 0); row.push(gm.raw(v3(x + Math.cos(a) * rr * rib, y + yy, z + Math.sin(a) * rr * rib), v3(Math.cos(a) * (rr / r), (yy - drumH) / H * (r / H), Math.sin(a) * (rr / r)).normalize(), colDome)); } rows.push(row); }
  for (let j = 0; j < rows.length - 1; j++) for (let s = 0; s < 48; s++) gm.quad(rows[j][s], rows[j + 1][s], rows[j + 1][s + 1], rows[j][s + 1]);
  const top = y + drumH + H; gm.at(x, top + r * 0.08, z, QX(-90)).cyl(r * 0.1, r * 0.08, r * 0.16, 12, colDome, true); gm.at(x, top + r * 0.22, z).sphere(r * 0.05, 10, 6, colDome);
  return top + r * 0.27;
}

// V21: Eden Prime's falls (FALL21_FS), registered by its builder alone, so that every other course keeps exactly the
// programs it had (Skyreach's waterfalls keep e16fall)
export function ensureFall21(gfx) { if (!gfx.P.e21fall) gfx.P.e21fall = gfx.prog(VS, FALL21_FS); }
