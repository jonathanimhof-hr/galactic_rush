// GALACTIC RUSH V15 — Battle Royale on Pelagos: where the AI pilots fly. Rounds flown by the AI alone (six pilots of one
// level); every half second of the fight (not the countdown), every ship still flying is sampled: low over the sea (under
// 30 m), among the installations (something solid within 40 m, level or slanting down), in the course's corridor, its height; plus hard hits on
// the scenery and hits on the traffic (the patrol craft, the buoys, the crane's load).
// Usage: node tests/v15-pelagos-where.mjs [level] [rounds] [seed]   (default: pro 3 77)
import { getArena } from '../src/br/arena.js';
import { BattleRound } from '../src/br/round.js';
import { LEVELS } from '../src/br/ai.js';
import { rivalDef } from '../src/br/field.js';
import { SIM_DT } from '../src/config.js';
const A = getArena('pelagos'), t = A.track, level = process.argv[2] || 'pro', n = +(process.argv[3] || 3), seed0 = +(process.argv[4] || 77);
const SH = ['kestrel', 'lancer', 'wisp', 'halberd', 'corsair', 'kestrel'], C = {};
const tot = { samples: 0, low: 0, among: 0, corridor: 0, hard: 0, flyer: 0, alt: [] };
// something solid other than the sea within 40 m: rays out in 12 directions, level and slanting down
const among = p => { for (let k = 0; k < 12; k++) { const a = k / 6 * Math.PI, dy = k < 6 ? 0 : -0.5, l = Math.hypot(1, dy), h = A.world.raycast(p.x, p.y, p.z, Math.cos(a) / l, dy / l, Math.sin(a) / l, 40, C); if (h >= 0 && C.inst && C.inst.tag.kind !== 'sea') return true; } return false; };
const inCorridor = p => { let best = 1e9, bi = 0; for (let i = 0; i < t.N; i += 4) { const q = t.pos[i], d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2; if (d < best) { best = d; bi = i; } }
  for (let i = bi - 4; i <= bi + 4; i++) { const k = t.wrapIdx(i), q = t.pos[k], B = t.bin[k], N = t.nrm[k], T = t.tan[k], dx = p.x - q.x, dy = p.y - q.y, dz = p.z - q.z;
    if (Math.abs(dx * T.x + dy * T.y + dz * T.z) < t.D && Math.abs(dx * B.x + dy * B.y + dz * B.z) < t.w[k] && Math.abs(dx * N.x + dy * N.y + dz * N.z) < t.h[k]) return true; } return false; };
for (let k = 0; k < n; k++) {
  const pilots = SH.map((shipId, i) => ({ name: 'P' + i, shipId, def: rivalDef(level, shipId), level: LEVELS[level], isPlayer: i === 0 }));
  const rd = new BattleRound({ arena: A, pilots, seed: seed0 + k * 31, handling: 'classic', autopilot: true });
  while (rd.state !== 'finished' && rd.time < 900) { rd.step(SIM_DT);
    for (const e of rd.events) { if (e.type === 'hit' && e.kind === 'traffic') tot.flyer++; if (e.type === 'hit' && e.kind === 'wall' && e.power > 25) tot.hard++; }
    rd.events.length = 0;
    if (rd.state === 'fighting' && rd.tick % 60 === 0) for (const r of rd.racers) { if (r.wrecked) continue; const p = r.ship.pos; tot.samples++; tot.alt.push(p.y);
      if (p.y < 30) tot.low++; if (among(p)) tot.among++; if (inCorridor(p)) tot.corridor++; } }
  console.log(`round ${k}: ${(rd.time / 60).toFixed(2)} min, causes`, rd.results().map(r => r.outCause).join(','));
}
const s = tot.alt.sort((a, b) => a - b), q = f => s[Math.floor(f * (s.length - 1))].toFixed(0), pc = v => (100 * v / tot.samples).toFixed(1);
console.log(`${level}: samples ${tot.samples}, under 30 m over the sea ${pc(tot.low)} %, among the installations (something solid within 40 m, level or slanting down) ${pc(tot.among)} %, in the course's corridor ${pc(tot.corridor)} %`);
console.log(`altitude 10/50/90 %: ${q(0.1)} / ${q(0.5)} / ${q(0.9)}; hard hits ${tot.hard}, traffic hits ${tot.flyer}`);
