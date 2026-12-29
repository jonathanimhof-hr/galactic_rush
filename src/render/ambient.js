// V30: ambient particles round the camera, the life in a map's air: snow, ash, embers, dust motes, pollen and
// fireflies, sea spray, rain, sparks, space dust. Each field is a fixed set of points in a box that travels with
// the camera: a point's place is its seed position plus its drift over time, wrapped into the box, so the field
// never runs out, never pops and costs no allocation. Purely visual: nothing here touches the race.
import { makeRng } from '../math.js';

// size in metres, colour (linear, may exceed 1 for additive glow), alpha, add (additive) or blended, velocity (m/s),
// jitter (random extra velocity), streak (motion stretch), R (box half-size, m). V31: no particle pulses any more (the
// embers', motes', fireflies', sparks' and dust's glow flickered): each burns steadily
export const KINDS = {
  snow: { n: 900, R: 34, size: 0.07, col: [0.95, 0.97, 1.0], a: 0.85, add: false, vel: [1.6, -2.1, 0.6], jit: 0.7, sway: 0.6 },
  ash: { n: 700, R: 38, size: 0.09, col: [0.16, 0.14, 0.13], a: 0.8, add: false, vel: [2.2, -0.9, 1.1], jit: 0.6, sway: 0.8 },
  embers: { n: 380, R: 44, size: 0.06, col: [3.2, 1.25, 0.32], a: 0.9, add: true, vel: [1.4, 2.4, 0.8], jit: 1.1, sway: 1.1 },
  dust: { n: 520, R: 30, size: 0.05, col: [1.0, 0.86, 0.66], a: 0.35, add: false, vel: [1.1, 0.12, 0.5], jit: 0.35, sway: 0.5 },
  motes: { n: 420, R: 26, size: 0.035, col: [1.4, 1.35, 1.1], a: 0.55, add: true, vel: [0.25, 0.08, 0.15], jit: 0.22, sway: 0.4 },
  fireflies: { n: 160, R: 40, size: 0.09, col: [1.6, 2.6, 0.7], a: 0.9, add: true, vel: [0.2, 0.1, 0.1], jit: 0.45, sway: 1.4 },
  spray: { n: 420, R: 32, size: 0.12, col: [0.8, 0.88, 0.95], a: 0.28, add: false, vel: [3.2, 0.25, 1.6], jit: 0.9, sway: 0.7 },
  rain: { n: 900, R: 26, size: 0.018, col: [0.62, 0.7, 0.8], a: 0.38, add: false, vel: [1.8, -16, 1.2], jit: 0.8, streak: 0.045 },
  sparks: { n: 220, R: 36, size: 0.04, col: [3.6, 2.0, 0.7], a: 0.9, add: true, vel: [0.6, 1.6, 0.4], jit: 1.3, sway: 0.6 },
  spacedust: { n: 520, R: 40, size: 0.05, col: [0.75, 0.8, 0.95], a: 0.4, add: true, vel: [0, 0, 0], jit: 0.12 },
  bubbles: { n: 380, R: 26, size: 0.06, col: [0.55, 0.85, 0.95], a: 0.5, add: true, vel: [0.15, 1.3, 0.1], jit: 0.35, sway: 0.5 },
};

export class Ambient {
  // o overrides any field of the kind (n, R, size, col, a, vel, ...); o.scale multiplies n (the preset's share)
  constructor(kind, o = {}, seed = 1) {
    const K = this.k = { ...KINDS[kind], ...o }, rng = makeRng(seed * 7919 + 13), n = this.n = Math.max(0, Math.round(K.n * (o.scale ?? 1)));
    this.p = new Float32Array(n * 8); const R = K.R, j = K.jit || 0;
    for (let i = 0; i < n; i++) { const b = i * 8; for (let a = 0; a < 3; a++) this.p[b + a] = rng() * 2 * R; for (let a = 0; a < 3; a++) this.p[b + 3 + a] = K.vel[a] + (rng() * 2 - 1) * j;
      this.p[b + 6] = rng() * 6.283; this.p[b + 7] = 0.6 + rng() * 0.8; }
    this.on = true; this.mul = 1;
  }
  // draws the field round cam.pos into the frame's billboards (fx.bbAdd or fx.bbNorm); t is the course clock
  draw(fx, cam, t) {
    if (!this.on || !this.n || !cam || !fx) return; const K = this.k, B = K.add ? fx.bbAdd : fx.bbNorm, R = K.R, W = 2 * R, P = this.p, c = cam.pos;
    if (!B || typeof B.add !== 'function' || !(B.n + this.n <= B.cap - 600)) return; // leave room for the race's own effects (and draw nothing into a stand-in)
    const sway = K.sway || 0, fl = 0, st = K.streak || 0, near = 1.2, A = K.a * this.mul, col = K.col;
    for (let i = 0; i < this.n; i++) {
      const b = i * 8, ph = P[b + 6], sc = P[b + 7], sw = sway ? Math.sin(t * 0.9 * sc + ph) * sway : 0;
      let x = P[b] + P[b + 3] * t + sw - c.x, y = P[b + 1] + P[b + 4] * t - c.y, z = P[b + 2] + P[b + 5] * t + Math.cos(t * 0.7 * sc + ph) * sway * 0.6 - c.z;
      x = ((x % W) + W) % W - R; y = ((y % W) + W) % W - R; z = ((z % W) + W) % W - R;
      const d = Math.sqrt(x * x + y * y + z * z), fade = Math.min(1, Math.max(0, (d - near) / 2.5)) * Math.min(1, Math.max(0, (R - d) / (R * 0.35)));
      if (fade <= 0.01) continue;
      const f = fl ? 1 - fl * 0.5 + fl * 0.5 * Math.sin(t * 5.3 * sc + ph * 3.1) : 1, a = A * fade * f;
      if (st) B.add(c.x + x, c.y + y, c.z + z, K.size * sc, col[0], col[1], col[2], a, P[b + 3], P[b + 4], P[b + 5], Math.hypot(P[b + 3], P[b + 4], P[b + 5]) * st + 0.05);
      else B.add(c.x + x, c.y + y, c.z + z, K.size * sc, col[0] * f, col[1] * f, col[2] * f, a);
    }
  }
}

// the share of particles a preset draws (low draws fewer)
export const ambientScale = gfx => (gfx && gfx.cfg ? (gfx.cfg.msaa ? (gfx.cfg.msaa >= 4 ? 1 : 0.8) : 0.45) : 1);
