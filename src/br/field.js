// GALACTIC RUSH V13 — Battle Royale: who flies. The player and the five rivals of the race's roster (config.js
// AI_ROSTER): six ships in every round. At Master and Legend the rivals fly upgraded ships, exactly as in the race
// (config.js DIFFICULTY[level].upgrades through the garage's own upgrade pipeline).
import { AI_ROSTER, DIFFICULTY, shipById } from '../config.js';
import { effectiveDef } from '../progress/upgrades.js';
import { LEVELS } from './ai.js';

// levelId: 'rookie' … 'legend'; player: { shipId, def (effective stats), livery } or null (a round of six AI pilots: tests)
export function brPilots(levelId, player) {
  const diff = DIFFICULTY[levelId] || DIFFICULTY.pro, level = LEVELS[levelId] || LEVELS.pro;
  const ai = AI_ROSTER.map(a => ({ name: a.name, shipId: a.ship, paint: a.paint, level, ...(diff.upgrades ? { def: effectiveDef(shipById(a.ship), diff.upgrades) } : {}) }));
  return player ? [{ name: 'YOU', isPlayer: true, level, ...player }, ...ai] : ai;
}
// the ship a level's rival flies (tests: the same ship at two levels)
export const rivalDef = (levelId, shipId) => { const up = (DIFFICULTY[levelId] || {}).upgrades; return up ? effectiveDef(shipById(shipId), up) : shipById(shipId); };
