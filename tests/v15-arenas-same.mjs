// GALACTIC RUSH V15 — Neon Spire's and Foundry Trench's Battle Royale in V14 and in this tree: the same rounds (AI only,
// and with a scripted player), the whole state hashed every second, must be identical.
// Usage: node tests/v15-arenas-same.mjs V14TREE . [--arena=spire,foundry]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const ARENA_IDS = (process.argv.find(a => a.startsWith('--arena=')) || '--arena=spire,foundry').split('=')[1].split(','), [A, B] = process.argv.filter(a => !a.startsWith('--')).slice(2, 4).map(d => new URL('src/', pathToFileURL(resolve(d) + '/')));
const load = async root => { const [{ getArena }, { BattleRound }, { LEVELS }, { rivalDef }, { SIM_DT }] = await Promise.all(['br/arena.js', 'br/round.js', 'br/ai.js', 'br/field.js', 'config.js'].map(f => import(new URL(f, root)))); return { getArena, BattleRound, LEVELS, rivalDef, SIM_DT }; };
const LA = await load(A), LB = await load(B), SH = ['kestrel', 'lancer', 'wisp', 'halberd', 'corsair', 'kestrel'];
const run = (L, id, level, seed, player) => { const arena = L.getArena(id), pilots = SH.map((shipId, k) => ({ name: 'P' + k, shipId, def: L.rivalDef(level, shipId), level: L.LEVELS[level], isPlayer: k === 0 }));
  const rd = new L.BattleRound({ arena, pilots, seed, handling: 'classic', autopilot: !player }), fp = []; let k = 0;
  const ctrl = { pitch: 0, yaw: 0, roll: 0, thrust: false, boost: false, brake: false, drift: false, fire: false, shield: false };
  while (rd.state !== 'finished' && rd.time < 900) { if (player) { const u = rd.tick; ctrl.thrust = u % 700 < 500; ctrl.yaw = Math.sin(u * 0.004); ctrl.pitch = Math.sin(u * 0.0031) * 0.4; ctrl.fire = u % 90 < 20; ctrl.boost = u % 1300 < 120; ctrl.shield = u % 4000 === 2000; }
    rd.step(L.SIM_DT, player ? ctrl : undefined); rd.events.length = 0; if (++k % 120 === 0) fp.push(rd.fingerprint()); }
  return { fp, end: rd.time, res: JSON.stringify(rd.results()) }; };
let same = 0, total = 0;
for (const id of ARENA_IDS) for (const [level, seed, player] of [['rookie', 11, false], ['pro', 12, true], ['ace', 13, false], ['elite', 14, true], ['master', 15, false], ['legend', 16, false]]) {
  const a = run(LA, id, level, seed, player), b = run(LB, id, level, seed, player), eq = a.fp.length === b.fp.length && a.fp.every((v, i) => v === b.fp[i]) && a.res === b.res;
  total++; if (eq) same++; console.log(`${eq ? 'same' : 'DIFFERENT'}  ${id} ${level} seed ${seed}${player ? ' (scripted player)' : ''}: ${a.fp.length} s hashed, round over at ${a.end.toFixed(2)} s / ${b.end.toFixed(2)} s`);
}
console.log(`${same} of ${total} rounds (${ARENA_IDS.join(', ')}) identical in both trees`); process.exit(same === total ? 0 : 1);
