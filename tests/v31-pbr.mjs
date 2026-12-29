// V31: what V31 changed in the shader the ships are drawn with (PBR_FS in src/render/gfx.js), undone: the fine shadow map round
// the player's ship and the wide map's offset for ships, the box-filtered panel lines, and the bump that no longer tilts the
// normal for detail finer than a pixel. Used by tests/v30.test.js (whose checks are against V30's shader) and tests/v31.test.js
// (the shader with these undone is exactly V30's).
const cut = (s, from, to, by) => { const a = s.indexOf(from), b = to ? s.indexOf(to, a) + to.length : a + from.length; if (a < 0 || b < a) throw new Error('marker ' + from.slice(0, 40)); return s.slice(0, a) + by + s.slice(b); };
export function v31toV30(p) {
  p = cut(p, '\n#ifdef M_RACER\nuniform sampler2DShadow uShadowN;', '#endif', '');
  p = cut(p, '/* V31: detail whose height', 'float hx = ex*k*keep, hy = ey*k*keep;', 'vec3 bump(vec3 p, vec3 n, float h, float k){ vec3 dx = dFdx(p), dy = dFdy(p); float hx = dFdx(h)*k, hy = dFdy(h)*k;');
  p = cut(p, '/* V31: panel lines on a grid', 'where a cell is only a few pixels across */\n', '');
  p = cut(p, 'float seamsR(vec3 p, vec3 n, vec3 s){ return gridLines(p/s, n, 83.3, vec2(.25, .5)); }', '', 'float seamsR(vec3 p, vec3 n, vec3 s){ vec3 g = abs(fract(p/s) - .5); vec3 an = abs(n);\n  float a = an.x > an.y && an.x > an.z ? max(g.y, g.z) : an.y > an.z ? max(g.x, g.z) : max(g.x, g.y);\n  vec3 w = fwidth(p/s); float aa = max(max(w.x, w.y), w.z); return smoothstep(.5 - aa*1.5 - .006, .5 - .006, a)*(1. - smoothstep(.25, .5, aa)); }');
  p = cut(p, 'float seams(vec3 p, vec3 n, vec3 s){ return gridLines(p/s, n, 41.7, vec2(.3, .6)); }', '', 'float seams(vec3 p, vec3 n, vec3 s){ vec3 g = abs(fract(p/s) - .5); vec3 an = abs(n);\n  float a = an.x > an.y && an.x > an.z ? max(g.y, g.z) : an.y > an.z ? max(g.x, g.z) : max(g.x, g.y);\n  vec3 w = fwidth(p/s); float aa = max(max(w.x, w.y), w.z); return smoothstep(.5 - aa*1.5 - .012, .5 - .012, a)*(1. - smoothstep(.3, .6, aa)); }');
  p = cut(p, 'float shadowAt0(vec3 w, vec3 n, float off){ if (uShadowOn < .5) return 1.;\n#ifdef M_RACER', 'vec4 s = uShadowVP*vec4(w + n*off, 1.); vec3 p = s.xyz/s.w*.5 + .5;', 'float shadowAt0(vec3 w, vec3 n, float off){ if (uShadowOn < .5) return 1.; vec4 s = uShadowVP*vec4(w + n*off, 1.); vec3 p = s.xyz/s.w*.5 + .5;');
  p = cut(p, 'if (edge > 1. || p.z > 1. || p.z < 0.) return nearS;', '', 'if (edge > 1. || p.z > 1. || p.z < 0.) return 1.;');
  p = cut(p, 'return mix(acc*.25, 1., smoothstep(.8, 1., edge))*nearS; }', '', 'return mix(acc*.25, 1., smoothstep(.8, 1., edge)); }');
  // the guards against broken pixels on parts thinner than a pixel
  p = cut(p, 'vec3 r = ad*n - g; float l = length(r); return l > 1e-24 ? r/l : n; }', '', 'return normalize(ad*n - g); }');
  p = cut(p, ', r = abs(det)*n - g; float l = length(r); return l > 1e-24 ? r/l : n; } /* V31: and where a part', 'black dots) */', '; return normalize(abs(det)*n - g); }');
  p = cut(p, 'vec3 n = vN/max(length(vN), 1e-12);', '', 'vec3 n = normalize(vN);');
  p = cut(p, 'alb = pow(clamp(vC.rgb, 0., 1.), vec3(2.2)); metal = clamp(metal, 0., 1.); rough = clamp(rough, 0., 1.); emi = clamp(emi, 0., 12.); /* V31: clamped above too: on a part thinner than a pixel the colour can extrapolate far out of range */', '', 'alb = pow(max(vC.rgb, 0.), vec3(2.2)); metal = clamp(metal, 0., 1.); rough = clamp(rough, 0., 1.);');
  p = cut(p, 'float fq = max(length(fwidth(q)), 1e-6); /* V31: never 0 (a part thinner than a pixel), so no smoothstep below gets equal edges */', '', 'float fq = length(fwidth(q));');
  p = cut(p, 'fwq = max(length(fwidth(g2)), 1e-6), mark = 0.;', '', 'fwq = length(fwidth(g2)), mark = 0.;');
  for (let k = 0; k < 3; k++) p = cut(p, 'float fq = max(length(fwidth(q)), 1e-6)', '', 'float fq = length(fwidth(q))');
  p = cut(p, '  /* V31: a needle-thin triangle', 'discard;\n', '');
  return p;
}
