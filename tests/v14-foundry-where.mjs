// GALACTIC RUSH V14 — Battle Royale on Foundry Trench: where the AI pilots fly. Rounds flown by the AI alone (six pilots
// of one level); every half second of the fight (not the countdown), every ship still flying is sampled: in the trench or
// not, low over the station, over the station's blocks beyond the rim deck, its height; plus laser gate hits, hard hits
// and hits on the traffic.
// Usage: node tests/v14-foundry-where.mjs [level] [rounds] [seed]   (default: pro 3 77)
import { getArena } from '../src/br/arena.js';
import { BattleRound } from '../src/br/round.js';
import { LEVELS } from '../src/br/ai.js';
import { rivalDef } from '../src/br/field.js';
import { SIM_DT } from '../src/config.js';
const A = getArena('foundry'), level = process.argv[2] || 'pro', n = +(process.argv[3] || 3), seed0 = +(process.argv[4] || 77);
const SH = ['kestrel', 'lancer', 'wisp', 'halberd', 'corsair', 'kestrel'];
const tot = { samples: 0, trench: 0, lowDeck: 0, overVoid: 0, floorHold: 0, laser: 0, hard: 0, flyer: 0, wall: 0, alt: [] , trenchEntries: 0, rounds: 0, dur: 0 };
for (let k = 0; k < n; k++) {
  const pilots = SH.map((shipId, i) => ({ name: 'P' + i, shipId, def: rivalDef(level, shipId), level: LEVELS[level], isPlayer: i === 0 }));
  const rd = new BattleRound({ arena: A, pilots, seed: seed0 + k * 31, handling: 'classic', autopilot: true }); const was = new Map();
  while (rd.state !== 'finished' && rd.time < 900) { rd.step(SIM_DT);
    for (const e of rd.events) { if (e.type === 'laserHit') tot.laser++; if (e.type === 'hit' && e.kind === 'traffic') tot.flyer++; if (e.type === 'hit' && e.kind === 'wall' && e.power > 25) tot.hard++; }
    rd.events.length = 0;
    if (rd.state === 'fighting' && rd.tick % 60 === 0) for (const r of rd.racers) { if (r.wrecked) continue; const p = r.ship.pos, tr = A.inTrench(p.x, p.y, p.z), k2 = A.deckAt(p.x, p.z); tot.samples++; if (tr) tot.trench++; if (!tr && p.y < 60) tot.lowDeck++; if (k2 === 0) tot.overVoid++; if (k2 !== 2 && p.y <= A.def.deck + r.ship.def.radius + 0.01) tot.floorHold++; tot.alt.push(p.y);
      if (tr && !was.get(r)) tot.trenchEntries++; was.set(r, tr); } }
  tot.rounds++; tot.dur += rd.time; console.log(`round ${k}: ${(rd.time / 60).toFixed(2)} min, causes`, rd.results().map(r => r.outCause).join(','));
}
const s = tot.alt.sort((a, b) => a - b), q = f => s[Math.floor(f * (s.length - 1))].toFixed(0);
console.log(`${level}: samples ${tot.samples}, in trench ${(100 * tot.trench / tot.samples).toFixed(1)} %, entries ${tot.trenchEntries}, below 60 m outside ${(100 * tot.lowDeck / tot.samples).toFixed(1)} %, over the station's blocks beyond the rim deck ${(100 * tot.overVoid / tot.samples).toFixed(1)} %`);
console.log(`altitude 10/50/90 %: ${q(0.1)} / ${q(0.5)} / ${q(0.9)}; laser hits ${tot.laser}, hard wall hits ${tot.hard}, traffic hits ${tot.flyer}`);
