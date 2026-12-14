// GALACTIC RUSH V13 — Battle Royale: rounds flown by the combat AI alone (src/br/ai.js), measured.
//   node tests/v13-ai-rounds.mjs                       20 rounds per level and 40 rounds per pair of neighbouring levels
//   node tests/v13-ai-rounds.mjs --rounds=40 --duels=80 --levels=ace,elite --json=out.json
//   node tests/v13-ai-rounds.mjs --arena=foundry ...   V14: the Foundry Trench arena (default: spire)
// Per level: six pilots of that level (the five rivals and a sixth in the Kestrel, the player's seat, flown by the same
// AI), Master and Legend in their upgraded ships. Reports how long a round lasts, how often a ship hits a building hard,
// how the pilots go out and how the kills are spread.
// Per pair: three pilots of the lower level against three of the higher one, everyone against everyone, every seed
// flown twice with the seats swapped so both levels fly the same ships from the same places. Reports how often a pilot
// of the higher level wins.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ORDER = ['rookie', 'pro', 'ace', 'elite', 'master', 'legend'], SHIPS6 = ['kestrel', 'lancer', 'wisp', 'halberd', 'corsair', 'kestrel'], NAMES = ['SIX', 'VEX ARDEN', 'MARA QUELL', 'DAX ORIN', 'NYLA VOSS', 'KIRO THAL'];

async function runJob(job, lib) {
  const { getArena, BattleRound, LEVELS, rivalDef, SIM_DT } = lib, arena = getArena(job.arena || 'spire');
  const lv = job.kind === 'duel' ? k => ((k % 2 === 0) !== !!job.swap ? job.lo : job.hi) : () => job.level;
  const pilots = SHIPS6.map((shipId, k) => ({ name: NAMES[k], shipId, def: rivalDef(lv(k), shipId), level: LEVELS[lv(k)], isPlayer: k === 0, lvl: lv(k) }));
  const rd = new BattleRound({ arena, pilots, seed: job.seed, handling: 'classic', autopilot: true });
  let wallDmg = 0, hard = 0, scrapes = 0, lasers = 0; const t0 = performance.now();
  while (rd.state !== 'finished' && rd.time < 900) { rd.step(SIM_DT);
    for (const e of rd.events) { if (e.type === 'hit' && e.kind !== 'ship') { wallDmg += e.dmg; if (e.power > 25) hard++; else scrapes++; } else if (e.type === 'laserHit') lasers++; }
    rd.events.length = 0; }
  const res = rd.results(), cause = { pilot: 0, zone: 0, crashed: 0 }; for (const r of res) if (r.outCause) cause[r.outCause]++;
  return { ...job, finished: rd.state === 'finished', duration: rd.time, ms: performance.now() - t0, wallDmg, hard, scrapes, lasers, cause, kills: res.map(r => r.kills), shots: res.reduce((a, r) => a + r.shots, 0), hits: res.reduce((a, r) => a + r.hits, 0),
    winner: res[0].name, winnerLvl: pilots[res[0].id].lvl, places: res.map(r => [pilots[r.id].lvl, r.place]), winnerKills: res[0].kills, zoneStage: rd.zone.stage, fp: rd.fingerprint() };
}

if (!isMainThread) {
  const root = new URL('../src/', import.meta.url);
  const [{ getArena }, { BattleRound }, { LEVELS }, { rivalDef }, { SIM_DT }] = await Promise.all(['br/arena.js', 'br/round.js', 'br/ai.js', 'br/field.js', 'config.js'].map(f => import(new URL(f, root))));
  const lib = { getArena, BattleRound, LEVELS, rivalDef, SIM_DT };
  for (const [lv, o] of Object.entries(workerData.tune || {})) Object.assign(LEVELS[lv] || (lv === 'all' ? {} : {}), o), lv === 'all' && Object.values(LEVELS).forEach(L => Object.assign(L, o)); // --tune: try other values (not used for the README's numbers)
  for (const job of workerData.jobs) parentPort.postMessage(await runJob(job, lib));
} else {
  const arg = (k, d) => { const a = process.argv.find(a => a.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
  const arenaId = arg('arena', 'spire'), rounds = +arg('rounds', 20), duels = +arg('duels', 40), levels = arg('levels', ORDER.join(',')).split(','), seed0 = +arg('seed', 1000), jsonOut = arg('json', ''), pairsArg = arg('pairs', '');
  const jobs = [];
  for (const level of levels) for (let k = 0; k < rounds; k++) jobs.push({ kind: 'level', arena: arenaId, level, seed: seed0 + k * 7 + ORDER.indexOf(level) * 1000 });
  const pairs = pairsArg ? pairsArg.split(',').map(p => p.split(':')) : levels.slice(0, -1).map((l, k) => [l, levels[k + 1]]).filter(([a, b]) => ORDER.indexOf(b) === ORDER.indexOf(a) + 1 || true);
  for (const [lo, hi] of pairs) for (let k = 0; k < duels; k++) jobs.push({ kind: 'duel', arena: arenaId, lo, hi, seed: seed0 + 50000 + (k >> 1) * 13 + ORDER.indexOf(lo) * 1000, swap: k & 1 });
  const nw = Math.max(1, Math.min(+arg('workers', os.cpus().length), jobs.length)), out = [], t0 = Date.now();
  await Promise.all(Array.from({ length: nw }, (_, w) => new Promise((res, rej) => {
    const wk = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs: jobs.filter((_, k) => k % nw === w), tune: JSON.parse(arg('tune', '{}')) } });
    wk.on('message', m => { out.push(m); if (out.length % 20 === 0) process.stderr.write(`\r${out.length}/${jobs.length} rounds`); }); wk.on('error', rej); wk.on('exit', c => (c ? rej(new Error('worker exit ' + c)) : res()));
  })));
  process.stderr.write(`\r${out.length} rounds in ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
  const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), med = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; }, f = (v, d = 1) => v.toFixed(d);
  if (rounds) { console.log(`\nRounds of six pilots of one level (${rounds} rounds per level)\n`);
    console.log('| Level | Round length: median (shortest – longest) | Hard hits on buildings or traffic per round (all six ships) | Hull lost to them per round |' + (arenaId === 'foundry' ? ' Laser gate hits per round |' : '') + ' Out by a pilot | by the zone | crashed | Shots that hit | Winner\'s kills (mean) | Most kills in a round |');
    console.log('|---|---|---|---|---|---|---|---|---|---|' + (arenaId === 'foundry' ? '---|' : ''));
    for (const level of levels) { const R = out.filter(r => r.kind === 'level' && r.level === level); if (!R.length) continue; const d = R.map(r => r.duration), outs = R.reduce((a, r) => a + r.cause.pilot + r.cause.zone + r.cause.crashed, 0) || 1;
      console.log(`| ${level} | ${f(med(d) / 60, 2)} min (${f(Math.min(...d) / 60, 2)} – ${f(Math.max(...d) / 60, 2)}) | ${f(mean(R.map(r => r.hard)), 2)} | ${f(mean(R.map(r => r.wallDmg)), 1)} |${arenaId === 'foundry' ? ` ${f(mean(R.map(r => r.lasers)), 2)} |` : ''} ${f(100 * R.reduce((a, r) => a + r.cause.pilot, 0) / outs, 0)} % | ${f(100 * R.reduce((a, r) => a + r.cause.zone, 0) / outs, 0)} % | ${f(100 * R.reduce((a, r) => a + r.cause.crashed, 0) / outs, 0)} % | ${f(100 * R.reduce((a, r) => a + r.hits, 0) / (R.reduce((a, r) => a + r.shots, 0) || 1), 0)} % | ${f(mean(R.map(r => r.winnerKills)), 2)} | ${Math.max(...R.map(r => Math.max(...r.kills)))} |`);
      if (R.some(r => !r.finished)) console.log(`  (${R.filter(r => !r.finished).length} rounds of ${level} did not end)`); } }
  if (pairs.length && duels) { console.log(`\nThree pilots of one level against three of the next (${duels} rounds per pair, seats swapped)\n`);
    console.log('| Lower level | Higher level | Rounds | Won by the higher level | Mean place: lower | Mean place: higher |'); console.log('|---|---|---|---|---|---|');
    for (const [lo, hi] of pairs) { const R = out.filter(r => r.kind === 'duel' && r.lo === lo && r.hi === hi); if (!R.length) continue; const w = R.filter(r => r.winnerLvl === hi).length, pl = l => mean(R.flatMap(r => r.places.filter(p => p[0] === l).map(p => p[1])));
      console.log(`| ${lo} | ${hi} | ${R.length} | ${w} (${f(100 * w / R.length, 0)} %) | ${f(pl(lo), 2)} | ${f(pl(hi), 2)} |`); } }
  console.log(`\nsimulation speed: ${f(mean(out.map(r => r.duration / (r.ms / 1000))), 0)}x real time per worker (${nw} workers)`);
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out));
}
