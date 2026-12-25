// GALACTICUS V28 — the kit of the special races (Paradox, Hyperdrive): their own shader programs, registered on the
// renderer next to its existing ones (gfx.js is unchanged; the programs read the scene uniforms it already supplies),
// and the helpers both courses share. Nothing here is used by the other courses or the Battle Royale arenas.
//   v28tunnel    Hyperdrive's hyperspace: the tunnel's wall, an opaque field of streaming light (vM.x: metres along the
//                course, vM.y: 0..1 round the tunnel, vC.rgb: its tint, from the entry's blue to the exit's gold)
//   v28membrane  the energy sheet across a gate (Hyperdrive's rings, Paradox's gates): additive, a swirl round the
//                centre (vL: local position, the sheet in its xy plane; vM.x: its radius); uTint, uI per item
//   v28mirror    Paradox's mirror lake: a dark, almost perfect mirror (the reflections are geometry under it, drawn
//                upside down: a lake of glass over them), ripples, a sheen toward the light
import { Vec3, Quat } from '../../math.js';
import { VS, LIGHT } from './v9kit.js';

const TUNNEL_FS = `#version 300 es
precision highp float; in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam; uniform float uTime, uHypI; uniform highp sampler3D uNoise;
void main(){
  float s = vM.x, a = vM.y, d = length(uCam - vW), fw = max(fwidth(a)*9., fwidth(s)*.004);
  float f = s*.0035 + uTime*1.9; // the pattern streams toward the pilot on top of its own motion
  vec4 A = texture(uNoise, vec3(a*3., f*.22, .17)), B = texture(uNoise, vec3(a*11. + .3, f*1.3, .61)), C = texture(uNoise, vec3(a*1.5 + uTime*.04, s*.0005, .83));
  float lod = smoothstep(.3, 1.2, fw);
  float streak = smoothstep(.56, .96, mix(B.r*.75 + A.g*.45, .55, lod));
  float spiral = pow(.5 + .5*sin((a*3. + s*.0009 - uTime*.8)*6.2832), 8.), spiral2 = pow(.5 + .5*sin((-a*5. + s*.0016 - uTime*1.3)*6.2832), 14.);
  float pulse = .5 + .5*sin(s*.018 - uTime*14.);
  vec3 deep = vC.rgb*.07, mid = vC.rgb*.55, hot = mix(vC.rgb, vec3(1.), .55)*2.1, vio = vec3(.62, .22, 1.3);
  vec3 col = mix(deep, mid, A.r*A.r*1.4) + vio*spiral*.55*C.g + vec3(.5, .9, 1.4)*spiral2*.5 + hot*streak*(.7 + .5*pulse);
  col *= .8 + .4*smoothstep(.3, .8, C.b);
  col = mix(col, mix(vC.rgb, vec3(1.), .6)*1.6, smoothstep(700., 4200., d)); // far down the tunnel its light runs together into the glow ahead
  o = vec4(col*uHypI, 1.); }`;

const MEMBRANE_FS = `#version 300 es
precision highp float; in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
uniform vec3 uCam, uTint; uniform float uTime, uI; uniform highp sampler3D uNoise;
void main(){
  float R = vM.x, r = length(vL.xy)/R, an = atan(vL.y, vL.x), d = length(uCam - vW);
  float n1 = texture(uNoise, vec3(cos(an)*r*1.6 + .3, sin(an)*r*1.6 + .7, uTime*.07)).r, n2 = texture(uNoise, vec3(r*3. - uTime*.35, an*.32, .41)).g;
  float swirl = .5 + .5*sin(an*7. + r*18. - uTime*5. + n1*6.), arms = pow(swirl, 3.);
  float rim = smoothstep(.78, .99, r)*smoothstep(1.01, .97, r), core = (1. - smoothstep(0., .5, r));
  float a = (.18 + .55*arms*(.4 + .6*n2) + .9*rim + .35*core)*smoothstep(1.01, .96, r)*smoothstep(4., 40., d);
  o = vec4(uTint*a*uI, 1.); }`;

const MIRROR_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vC; in vec4 vM; in vec3 vL; out vec4 o;
${LIGHT}
void main(){
  vec3 v = normalize(uCam - vW); float t = uTime*.3;
  vec2 q = vW.xz*.045; vec4 a = texture(uNoise, vec3(q + vec2(t*.2, t*.13), .3)), b = texture(uNoise, vec3(q*2.7 - vec2(t*.17, -t*.21), .7));
  vec3 n = normalize(vec3((a.r - .5)*.035 + (b.g - .5)*.02, 1., (a.g - .5)*.035 + (b.r - .5)*.02));
  float nv = max(dot(n, v), 0.), fres = .04 + .96*pow(1. - nv, 5.);
  vec3 refl = textureLod(uEnv, reflect(-v, n), .6).rgb*uEnvInt;
  float sun = pow(max(dot(reflect(-v, n), uSunDir), 0.), 600.)*8.;
  vec3 col = vC.rgb*.02*(1. - fres) + (refl*vec3(.4, .45, .5) + uSunCol*sun)*fres;
  // the glass over the reflected world: mostly clear, a faint tint and the light's sheen; alpha grows at grazing angles
  float alpha = clamp(.18 + .78*fres, 0., .96);
  o = vec4(fogged(col, vW, 0.)*alpha, alpha); }`;

export function ensureSpecialPrograms(gfx) {
  if (gfx.P.v28tunnel) return gfx.P;
  gfx.P.v28tunnel = gfx.prog(VS, TUNNEL_FS); gfx.P.v28membrane = gfx.prog(VS, MEMBRANE_FS); gfx.P.v28mirror = gfx.prog(VS, MIRROR_FS);
  return gfx.P;
}

// ---------------------------------------------------------------- worlds
// A course whose look changes from one stretch to the next (Paradox's three worlds, Hyperdrive's two star systems):
// each world is a preset of the scene's environment (sky, sun, fog, grading) and the items that belong to it. The
// course's update() calls set(name) with the world the camera is in; the environment fields are read every frame by
// the renderer, so the change takes effect at once (behind a gate or inside the tunnel, where the pilot cannot see it
// happen). Items of the other worlds are hidden.
// The sky's nebula and the image-based light are baked by the renderer into cube maps once per environment
// (gfx.buildEnv: env._ibl); prepare(gfx) bakes one set per world (at the start of a race, under the countdown) and
// set() hands the renderer the set of the world it switches to, so the sky and the light change with the world too.
export function worlds(env, presets) {
  const items = new Map(Object.keys(presets).map(k => [k, []])), ibl = new Map(); let cur = null;
  const keys = new Set(); for (const p of Object.values(presets)) for (const k of Object.keys(p)) keys.add(k);
  const copy = v => Array.isArray(v) ? v.slice() : v instanceof Vec3 ? v.clone() : v;
  return { items, presets, get current() { return cur; },
    add(name, ...its) { items.get(name).push(...its); return its; },
    prepare(gfx) { if (!gfx || !gfx.buildEnv || !gfx.gl) return;
      if (cur && env._ibl && !ibl.has(cur)) ibl.set(cur, env._ibl);
      for (const name of Object.keys(presets)) { if (ibl.has(name)) continue; const e = { ...env }; delete e._ibl;
        for (const k of keys) if (presets[name][k] !== undefined) e[k] = copy(presets[name][k]);
        gfx.buildEnv(e); ibl.set(name, e._ibl); }
      if (cur && ibl.has(cur)) { env._ibl = ibl.get(cur); gfx.envTex = env._ibl.pre; } },
    set(name) { if (name === cur || !presets[name]) return false; cur = name; const p = presets[name];
      for (const k of keys) if (p[k] !== undefined) env[k] = copy(p[k]);
      if (ibl.has(name)) env._ibl = ibl.get(name);
      for (const [k, list] of items) for (const it of list) it.visible = k === name;
      return true; } };
}
// the course sample nearest a camera: searched near the last one, and over the whole course when the camera has jumped
// (a restart puts it back on the grid, a replay or a photo camera can be anywhere)
export function locateCam(t, p, hint, loc) {
  t.locate(p, hint, loc, 80); const q = t.pos[loc.i];
  if ((p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2 < 150 * 150) return loc;
  let best = loc.i, bd = Infinity; for (let i = 0; i < t.N; i += 2) { const r = t.pos[i], d = (p.x - r.x) ** 2 + (p.y - r.y) ** 2 + (p.z - r.z) ** 2; if (d < bd) { bd = d; best = i; } }
  t.locate(p, best, loc, 4); return loc;
}

// a quaternion that turns local +y to the direction d (for things standing out of a surface)
export function qUp(d) { const u = new Vec3(0, 1, 0), c = u.dot(d); if (c > 0.9999) return new Quat(); if (c < -0.9999) return new Quat().setAxisAngle(1, 0, 0, Math.PI);
  const ax = new Vec3().crossVectors(u, d).normalize(); return new Quat().setAxisAngle(ax.x, ax.y, ax.z, Math.acos(Math.max(-1, Math.min(1, c)))); }
