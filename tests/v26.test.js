// GALACTICUS V26 — Season Points and the season pass: races pay Season Points instead of Credits (by the formulas that
// paid Credits), the Season 1 pass (25 tiers 1,000 SP apart, boxes of Credits or Style Tokens, the SOLSTICE at tier 25,
// bonus boxes after it), box contents drawn the same way by the game and the account server, a new season closing the
// old pass (opened rewards and the ship stay, unopened boxes go), the Credits economy still paid for V12-V25 games'
// race tickets, the SOLSTICE (locked until claimed, original model, a little better than the other five), and the name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Progression } from '../src/progress/index.js';
import { MemoryStorage, KEYS } from '../src/progress/store.js';
import { createProfile, sanitize, migrate, PROFILE_VERSION } from '../src/progress/profile.js';
import { singleRaceReward, trialReward, champRaceReward, champCompletionReward } from '../src/progress/rewards.js';
import { PASSES, CURRENT_PASS, BOXES, boxContent, boxAverage, rollPass, sanitizePass, freshPass, tierAt, bonusEarned, shipClaimed, passDef } from '../src/progress/pass.js';
import { checkCareer, progressDigest } from '../src/account/rules.js';
import { tournamentRewards, checkReward } from '../src/mp/rewards.js';
import { SHIP_IDS as MP_SHIPS, checkClientMessage, C, PROTOCOL } from '../src/mp/protocol.js';
import { SHIPS, BASE_SHIPS, STAT_BARS, AI_ROSTER, CHAMPIONSHIP } from '../src/config.js';
import { buildShip, SHIP_EXTENT } from '../src/render/models.js';
import { MemoryDb } from '../server/account/firestore.mjs';
import { PlayerService } from '../server/account/players.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
let clock = 1_700_000_000_000; const now = () => (clock += 1000);
const fresh = (storage = new MemoryStorage()) => new Progression(storage, { now });
const race = (P, o = {}) => P.completeRace({ finished: true, raceId: P.newRaceId(), mode: 'quick', track: 'foundry', diff: 'pro', laps: 3, ship: 'kestrel', place: 3, field: 6, time: 130, ...o });
const order = place => { const n = AI_ROSTER.map(a => a.name); n.splice(place - 1, 0, 'YOU'); return n; };
// race until the pass has at least this many points (Legend, 5 laps, wins: 703 SP a race)
function earnSP(P, sp) { let k = 0; while (P.profile.pass.points < sp) { assert.ok(race(P, { diff: 'legend', laps: 5, place: 1 }).ok); if (++k > 400) throw new Error('too many races'); } }

test('V26 data: the Season 1 pass has 25 tiers 1,000 SP apart, boxes on tiers 1-24 and the SOLSTICE on tier 25', () => {
  assert.equal(CURRENT_PASS, 'S1'); const d = passDef('S1');
  assert.equal(PASSES.length, 1); assert.equal(d.tiers.length, 25); assert.equal(d.per, 1000); assert.equal(d.league, 'Galactic Rush'); assert.equal(d.name, 'Season 1');
  for (let t = 1; t <= 24; t++) assert.equal(d.tiers[t - 1].box, t % 4 === 0 ? 'large' : t % 2 === 0 ? 'medium' : 'small', `tier ${t}`);
  assert.deepEqual(d.tiers[24], { tier: 25, ship: 'solstice' }); assert.deepEqual(d.bonus, { per: 1000, box: 'medium' });
  assert.equal(tierAt(d, 999), 0); assert.equal(tierAt(d, 1000), 1); assert.equal(tierAt(d, 99999), 25);
  assert.equal(bonusEarned(d, 24999), 0); assert.equal(bonusEarned(d, 25000), 0); assert.equal(bonusEarned(d, 26000), 1); assert.equal(bonusEarned(d, 27999), 2);
});

test('V26 boxes: contents are Credits or Style Tokens in their range, fixed by career, pass and tier, and average what the README says', () => {
  for (const kind of Object.keys(BOXES)) {
    const b = BOXES[kind], N = 20000; let st = 0, cr = 0, tok = 0;
    for (let k = 0; k < N; k++) {
      const c = boxContent(1_700_000_000_000 + k * 7919, 'S1', 1 + (k % 24), kind);
      assert.deepEqual(boxContent(1_700_000_000_000 + k * 7919, 'S1', 1 + (k % 24), kind), c, 'same inputs, same box');
      if (c.cur === 'ST') { st++; tok += c.amt; assert.ok(Number.isInteger(c.amt) && c.amt >= b.ST[0] && c.amt <= b.ST[1], `${kind} ST ${c.amt}`); }
      else { cr += c.amt; assert.ok(c.cur === 'CR' && c.amt % 10 === 0 && c.amt >= b.CR[0] && c.amt <= b.CR[1], `${kind} CR ${c.amt}`); }
    }
    const avg = boxAverage(kind);
    assert.ok(Math.abs(st / N - b.st) < 0.015, `${kind}: Style Tokens in ${(st / N * 100).toFixed(1)} % of boxes`);
    assert.ok(Math.abs(cr / N - avg.CR) / avg.CR < 0.04, `${kind}: ${(cr / N).toFixed(0)} CR a box on average, expected ${avg.CR.toFixed(0)}`);
    assert.ok(Math.abs(tok / N - avg.ST) / avg.ST < 0.06, `${kind}: ${(tok / N).toFixed(2)} ST a box on average, expected ${avg.ST.toFixed(2)}`);
  }
  // different careers get different boxes on the same tier
  const seen = new Set(); for (let k = 0; k < 50; k++) seen.add(JSON.stringify(boxContent(1_700_000_000_000 + k * 1000, 'S1', 4, 'large'))); assert.ok(seen.size > 30);
});

test('V26 races pay Season Points by the formulas that paid Credits; Credits stay untouched', () => {
  const P = fresh();
  const q = race(P, { diff: 'ace', laps: 5, place: 2 }); assert.ok(q.ok);
  assert.equal(q.econ, 'pass'); assert.equal(q.sp, singleRaceReward({ diff: 'ace', laps: 5, place: 2 }).credits); assert.equal(q.credits, 0);
  assert.deepEqual(q.lines[0], { id: 'race', name: 'Race reward', SP: q.sp });
  assert.equal(P.wallet().CR, 0, 'no Credits from racing'); assert.equal(P.profile.pass.points, q.sp); assert.equal(P.profile.earned.CR, 0);
  assert.deepEqual(q.pass, { id: 'S1', before: 0, after: q.sp, gained: q.sp, tierBefore: 0, tierAfter: tierAt(passDef('S1'), q.sp), tiers: 25 });
  const t = race(P, { mode: 'trial', diff: null, laps: 3, place: 1 }); assert.equal(t.sp, trialReward({ laps: 3 }).credits);
  assert.equal(P.profile.stats.byMode.quick.sp, q.sp); assert.equal(P.profile.stats.byMode.trial.sp, t.sp); assert.equal(P.profile.stats.byMode.quick.credits, 0);
  assert.equal(P.profile.history.at(-1).sp, t.sp); assert.equal(P.profile.history.at(-1).credits, 0);
  // Style Tokens from wins, records and milestones are paid as before
  const w = race(P, { place: 1, record: true }); assert.ok(w.lines.some(l => l.id === 'raceWin' && l.ST === 1)); assert.ok(w.lines.some(l => l.id === 'courseRecord'));
  assert.ok(P.wallet().ST > 0);
  // a championship pays its rounds, its completion bonus and its final-standing bonus in Season Points
  const before = P.profile.pass.points, s = P.startRun({ diff: 'rookie', laps: 3, ship: 'kestrel' }); assert.ok(s.ok); let last;
  for (let k = 0; k < CHAMPIONSHIP.length; k++) last = P.completeRace({ finished: true, raceId: P.newRaceId(), mode: 'champ', runId: s.run.runId, track: CHAMPIONSHIP[k], diff: 'rookie', laps: 3, ship: 'kestrel', place: 1, field: 6, order: order(1), time: 120 });
  const round = champRaceReward({ diff: 'rookie', laps: 3, place: 1 }).credits, b = champCompletionReward({ diff: 'rookie', laps: 3, standing: 1 });
  assert.ok(last.completion.ok); assert.equal(last.completion.econ, 'pass');
  assert.equal(P.profile.pass.points - before, round * CHAMPIONSHIP.length + b.completion + b.standing);
  const run = P.runSummary(s.run.runId); assert.deepEqual(run.sp, { races: round * CHAMPIONSHIP.length, completion: b.completion, standing: b.standing, total: round * CHAMPIONSHIP.length + b.completion + b.standing });
  assert.equal(run.credits.total, 0); assert.equal(P.wallet().CR, 0);
});

test('V26 the Credits economy is still there for the race tickets of V12-V25 games (econ "credits"), exactly as V25 paid', () => {
  const P = fresh(), r = race(P, { econ: 'credits', diff: 'ace', laps: 5, place: 2 });
  assert.equal(r.econ, 'credits'); assert.equal(r.credits, singleRaceReward({ diff: 'ace', laps: 5, place: 2 }).credits); assert.equal(r.sp, 0);
  assert.deepEqual(r.lines[0], { id: 'race', name: 'Race reward', CR: r.credits }); assert.equal(P.wallet().CR, r.credits); assert.equal(P.profile.pass.points, 0);
  assert.equal(r.pass, null);
});

test('V26 claiming: a box once, only when reached, the contents the pass screen shows; the SOLSTICE unlocks at tier 25', () => {
  const P = fresh(); assert.equal(P.shipOk('solstice'), false); assert.equal(P.shipKnown('solstice'), true);
  assert.match(P.shipLock('solstice'), /tier 25 \(25,000 SP\)/);
  assert.equal(P.buyUpgrade('solstice', 'engine', 0).ok, false, 'no upgrades before it is won'); assert.equal(P.selectShip('solstice'), false);
  assert.equal(race(P, { ship: 'solstice' }).code, 'bad-ship', 'no race in it is paid before it is won');
  assert.equal(P.claimTier('S1', 1).code, 'locked');
  earnSP(P, 1000); const v1 = P.passView(); assert.deepEqual(v1.ready, [1]);
  const c1 = P.claimTier('S1', 1); assert.ok(c1.ok, c1.message);
  const want = boxContent(P.profile.createdAt, 'S1', 1, 'small'); assert.deepEqual({ cur: c1.cur, amt: c1.amt }, want);
  assert.equal(P.wallet()[want.cur], want.amt + (want.cur === 'ST' ? P.profile.earned.ST - want.amt : 0));
  assert.deepEqual(P.passView().list[0].content, want); assert.equal(P.passView().list[0].state, 'claimed');
  const again = P.claimTier('S1', 1); assert.equal(again.ok, false); assert.equal(P.claimTier('S1', 2).code, 'locked');
  assert.equal(P.claimTier('S2', 1).code, 'bad-pass'); assert.equal(P.claimTier('S1', 26).code, 'bad-tier'); assert.equal(P.claimTier('S1', 0).code, 'bad-tier');
  earnSP(P, 25000); const v = P.passView(); assert.equal(v.tier, 25); assert.equal(v.complete, true); assert.equal(v.ready.length, 24);
  let cr = P.wallet().CR, st = P.wallet().ST;
  for (const t of v.ready) { const r = P.claimTier('S1', t); assert.ok(r.ok, `tier ${t}: ${r.message}`); if (r.cur === 'CR') cr += r.amt; else if (r.cur === 'ST') st += r.amt; }
  assert.equal(P.wallet().CR, cr); assert.equal(P.wallet().ST, st); assert.equal(P.wallet().CR, P.profile.earned.CR - P.profile.spent.CR);
  assert.ok(P.shipOk('solstice'), 'tier 25 claimed: the SOLSTICE is owned');
  assert.ok(P.selectShip('solstice')); assert.equal(P.profile.selectedShip, 'solstice');
  // bonus boxes: one every 1,000 SP after tier 25
  assert.equal(P.claimBonus('S1').code, 'locked'); earnSP(P, 26000); const b = P.claimBonus('S1'); assert.ok(b.ok, b.message); assert.equal(b.bonusBox, 1);
  assert.deepEqual({ cur: b.cur, amt: b.amt }, boxContent(P.profile.createdAt, 'S1', 'b1', 'medium')); assert.equal(P.claimBonus('S1').code, 'locked');
  // the SOLSTICE races and is paid like any ship; its upgrades cost Credits as on every ship
  assert.ok(race(P, { ship: 'solstice' }).ok); assert.ok(P.buyUpgrade('solstice', 'engine', 0).ok);
});

test('V26 saving: the pass and the ship survive a reload; a V25 career starts Season 1 at zero with the SOLSTICE locked', () => {
  const st = new MemoryStorage(), P = fresh(st); earnSP(P, 25000); for (const t of P.passView().ready) assert.ok(P.claimTier('S1', t).ok); P.flush();
  const Q = fresh(st); assert.equal(Q.loadStatus, 'loaded'); assert.deepEqual(Q.profile.pass, P.profile.pass); assert.ok(Q.shipOk('solstice'));
  assert.equal(Q.profile.version, PROFILE_VERSION); assert.equal(PROFILE_VERSION, 2, 'still version 2: V12-V25 games keep reading account careers');
  // a career saved by V25: no pass, five ships
  const v25 = JSON.parse(JSON.stringify(createProfile(1_699_000_000_000))); delete v25.pass; delete v25.passLog; delete v25.ships.solstice;
  for (const t of Object.values(v25.stats.byMode)) delete t.sp; v25.wallet.CR = 1234; v25.earned.CR = 1234;
  const R = fresh(new MemoryStorage({ [KEYS.main]: JSON.stringify(v25) })); assert.equal(R.loadStatus, 'loaded');
  assert.equal(R.profile.pass.id, 'S1'); assert.equal(R.profile.pass.points, 0); assert.equal(R.shipOk('solstice'), false); assert.equal(R.wallet().CR, 1234);
  // forged files cannot claim what was not reached or own the ship without its claim
  const forged = JSON.parse(JSON.stringify(P.profile)); forged.pass.points = 500; forged.pass.claimed = [1, 2, 25];
  const fs = sanitize(forged).profile; assert.deepEqual(fs.pass.claimed, []); assert.ok(fs.ships.solstice.unlocked, 'the flag is kept by the loader…');
  assert.equal(checkCareer(forged).ok, false, '…but an account import refuses a ship with no claim behind it');
  assert.ok(checkCareer(JSON.parse(JSON.stringify(P.profile))).ok, checkCareer(JSON.parse(JSON.stringify(P.profile))).problems.join('; '));
  const sel = JSON.parse(JSON.stringify(createProfile())); sel.selectedShip = 'solstice'; assert.equal(sanitize(sel).profile.selectedShip, 'kestrel', 'a locked ship is never the selected one');
});

test('V26 a new season: the old pass closes (opened rewards and the ship stay, unopened boxes go), a newer season is left alone', () => {
  const P = fresh(); earnSP(P, 25000); for (const t of [1, 2, 3, 25]) assert.ok(P.claimTier('S1', t).ok);
  const p = JSON.parse(JSON.stringify(P.profile)), cr = p.wallet.CR, st = p.wallet.ST;
  // what a later version with Season 2 does with this career's pass (rollPass with that version's current pass)
  const r = rollPass(sanitizePass(p.pass), [], 1_800_000_000_000, 'S2');
  assert.equal(r.pass.id, 'S2'); assert.equal(r.pass.points, 0); assert.deepEqual(r.pass.claimed, []); assert.equal(r.closed.id, 'S1');
  assert.deepEqual(r.log.map(e => [e.id, e.points, e.claimed]), [['S1', p.pass.points, [1, 2, 3, 25]]], 'the closed pass is kept with what was claimed');
  p.pass = r.pass; p.passLog = r.log;
  const after = sanitize(p).profile; assert.equal(after.wallet.CR, cr); assert.equal(after.wallet.ST, st); assert.ok(after.ships.solstice.unlocked, 'the SOLSTICE stays');
  assert.ok(shipClaimed('solstice', after.pass, after.passLog)); assert.ok(checkCareer(p).ok, checkCareer(p).problems.join('; '));
  // tiers 4-24 were reached but never opened: nothing of them is left to open in Season 2
  assert.ok(!r.pass.claimed.length && r.pass.points === 0);
  // this version (Season 1) loading a career already in a newer season keeps that season untouched and shows it is newer
  const newer = JSON.parse(JSON.stringify(P.profile)); newer.pass = freshPass('S2', 1); newer.pass.points = 4321; newer.passLog = r.log;
  const Q = fresh(new MemoryStorage({ [KEYS.main]: JSON.stringify(newer) })); assert.equal(Q.profile.pass.id, 'S2'); assert.equal(Q.profile.pass.points, 4321);
  const v = Q.passView(); assert.equal(v.ok, false); assert.equal(v.newer, true); assert.equal(Q.claimTier('S1', 1).code, 'bad-pass');
  assert.ok(race(Q).ok, 'races are still paid (their points go to the stored season)'); assert.ok(Q.profile.pass.points > 4321);
  // the pass only changes with a version: loading again does not close anything by itself
  const S = fresh(new MemoryStorage({ [KEYS.main]: JSON.stringify(P.profile) })); assert.deepEqual(S.profile.pass, P.profile.pass);
});

test('V26 account server: Galacticus tickets pay Season Points, V12-V25 tickets pay Credits; boxes open as on the device', async () => {
  let t = 1_700_000_000_000; const svc = new PlayerService({ db: new MemoryDb(), now: () => (t += 1000) });
  const uid = 'pilotA'; assert.ok((await svc.start(uid)).ok);
  const play = async (o = {}) => { const tk = await svc.raceStart(uid, { mode: 'quick', track: 'spire', laps: 5, field: 6, ship: 'kestrel', diff: 'legend', ...o }); assert.ok(tk.ok, tk.message); t += 600000;
    return svc.raceFinish(uid, { ticket: tk.ticket, place: 1, time: 500, bestLap: 100 }); };
  const a = await play({ econ: 'pass' }); assert.ok(a.ok, a.message); assert.equal(a.econ, 'pass'); assert.equal(a.sp, 703); assert.equal(a.view.profile.wallet.CR, 0); assert.equal(a.view.profile.pass.points, 703);
  const b = await play(); assert.ok(b.ok); assert.equal(b.econ, 'credits'); assert.equal(b.credits, 703); assert.equal(b.view.profile.wallet.CR, 703, 'a V25 game\'s race: Credits, as it shows');
  assert.equal(b.view.profile.pass.points, 703);
  const c = await play({ econ: 'pass' }); assert.equal(c.view.profile.pass.points, 1406); assert.equal(c.view.profile.wallet.CR, 703);
  // reach tier 1 and open its box on the server: the same contents the device draws from the career
  const r = await svc.op(uid, { opId: 'claim-0001', op: 'claimPass', args: { pass: 'S1', tier: 1 } }); assert.ok(r.ok, r.message);
  const prof = r.view.profile; assert.deepEqual({ cur: r.cur, amt: r.amt }, boxContent(prof.createdAt, 'S1', 1, 'small'));
  const dev = new Progression(new MemoryStorage({ [KEYS.main]: JSON.stringify(c.view.profile) }), { now: () => t }); const d = dev.claimTier('S1', 1); assert.deepEqual({ cur: d.cur, amt: d.amt }, { cur: r.cur, amt: r.amt }, 'device and server agree');
  assert.equal((await svc.op(uid, { opId: 'claim-0002', op: 'claimPass', args: { pass: 'S1', tier: 1 } })).ok, false, 'once');
  assert.equal((await svc.op(uid, { opId: 'claim-0003', op: 'claimPass', args: { pass: 'S1', tier: 2 } })).code, 'locked');
  assert.equal((await svc.raceStart(uid, { mode: 'quick', track: 'spire', laps: 3, field: 6, ship: 'solstice', diff: 'pro', econ: 'pass' })).ok, false, 'the SOLSTICE only once claimed');
  assert.equal((await svc.op(uid, { opId: 'select-001', op: 'selectShip', args: { ship: 'solstice' } })).ok, false);
  // online tournaments: a Galacticus pilot's account gets the Season Points, an older game's the Credits
  const rw = tournamentRewards({ stages: [{ stage: 1, rows: [{ pid: 'p', place: 1, status: 'finished' }] }], winner: 'p', runnerUp: null }).p;
  const cr0 = (await svc.load(uid)).view.profile.wallet.CR, sp0 = (await svc.load(uid)).view.profile.pass.points;
  const m1 = await svc.creditTournament(uid, 't0000000001', rw, 'pass'); assert.ok(m1.ok, m1.message);
  assert.equal(m1.view.profile.wallet.CR, cr0); assert.equal(m1.view.profile.pass.points, sp0 + rw.SP);
  const m2 = await svc.creditTournament(uid, 't0000000002', rw, null); assert.ok(m2.ok); assert.equal(m2.view.profile.wallet.CR, cr0 + rw.CR);
  assert.equal((await svc.creditTournament(uid, 't0000000001', rw, 'pass')).code, 'duplicate');
});

test('V26 compatibility: the protocol knows the SOLSTICE and the economy flag; account digests still match what V12-V25 games compute', () => {
  assert.deepEqual([...MP_SHIPS], ['kestrel', 'wisp', 'lancer', 'halberd', 'corsair', 'solstice']);
  assert.ok(checkClientMessage({ t: C.HELLO, v: PROTOCOL, name: 'ACE', econ: 'pass' })); assert.ok(checkClientMessage({ t: C.HELLO, v: PROTOCOL, name: 'ACE' }));
  assert.equal(checkClientMessage({ t: C.HELLO, v: PROTOCOL, name: 'ACE', econ: 'gold' }), false); assert.equal(PROTOCOL, 4);
  // a career with the SOLSTICE still to win digests without it (as a V25 game, which has no such ship, digests it)
  const p = createProfile(1);
  const v25ships = JSON.parse(JSON.stringify(p)); delete v25ships.ships.solstice;
  assert.equal(progressDigest(p), progressDigest(v25ships), 'same digest with or without a locked SOLSTICE');
  // the tournament reward check accepts the published amounts, Season Points included
  const complete = { tid: 't0123456789', stages: [{ stage: 1, rows: [{ pid: 'a', place: 2, status: 'finished' }] }], winner: null, runnerUp: null };
  const rw = tournamentRewards(complete).a; assert.equal(rw.SP, rw.CR); assert.ok(checkReward(complete, 'a', { tid: complete.tid, ...rw }).ok);
});

test('V26 the SOLSTICE: original model inside the fairness budget, the other five ships unchanged, a little better but not best at everything', () => {
  assert.equal(SHIPS.length, 6); assert.deepEqual(BASE_SHIPS.map(s => s.id), ['kestrel', 'wisp', 'lancer', 'halberd', 'corsair']);
  const s = SHIPS.find(x => x.id === 'solstice'); assert.equal(s.pass, 'S1'); assert.equal(s.name, 'SOLSTICE'); assert.equal(s.special, 'Overdrive boost'); assert.equal(s.radius, 2.2);
  const m = buildShip(s); let r = 0; for (let k = 0; k < m.geo.pos.length; k += 3) r = Math.max(r, Math.hypot(m.geo.pos[k], m.geo.pos[k + 1], m.geo.pos[k + 2]));
  assert.ok(r <= SHIP_EXTENT + 1e-4, `inside the collision budget (${r.toFixed(3)} m)`); assert.equal(m.engines.length, 3, 'three engines'); assert.equal(m.flaps.length, 4, 'two ailerons, rudder, elevator');
  const det = new Set(); for (let k = 3; k < m.geo.mat.length; k += 4) det.add(Math.round(m.geo.mat[k] * 10) / 10); assert.ok([...det].every(x => [0, 0.4, 1, 1.1, 1.2, 1.3, 2].includes(x)), `detail codes ${[...det]}`);
  const score = x => STAT_BARS.reduce((a, [, f]) => a + f(x), 0);
  for (const b of BASE_SHIPS) assert.ok(score(s) > score(b) + 0.1, `${s.name} rates above ${b.name} (${score(s).toFixed(2)} vs ${score(b).toFixed(2)})`);
  for (const [label, f] of STAT_BARS) assert.ok(f(s) <= Math.max(...BASE_SHIPS.map(f)), `${label}: not above the class leader`);
  assert.ok(BASE_SHIPS.every(b => s.boostMult > b.boostMult && s.boostRegen > b.boostRegen), 'its speciality: the strongest, fastest-refilling boost');
  assert.ok(!AI_ROSTER.some(a => a.ship === 'solstice'), 'rivals keep their ships');
});

test('V26 the name: Galacticus on the title and loading screens and in the page title; the league header reads Galactic Rush · Season 1', () => {
  const html = readFileSync(ROOT + 'index.html', 'utf8'), ui = readFileSync(ROOT + 'src/ui.js', 'utf8'), build = readFileSync(ROOT + 'build.mjs', 'utf8');
  assert.match(html, /<div class="kicker">Galactic Rush · Season 1<\/div><div class="logo-s">GALACTICUS<\/div>/);
  assert.match(html, /<title>Galacticus<\/title>/); assert.match(build, /'<title>Galacticus V(2[6-9]|3\d)<\/title>'/); // V26 named it; later versions keep the name
  assert.match(ui, /<h1 class="logo one"><span class="a">Galacticus<\/span><\/h1>/); assert.ok(!/Starlane Grand Prix/.test(ui + html), 'the old league name is gone');
  assert.equal(passDef(CURRENT_PASS).league + ' · ' + passDef(CURRENT_PASS).name, 'Galactic Rush · Season 1');
  assert.ok(migrate(createProfile()).data, 'profiles still load');
});
