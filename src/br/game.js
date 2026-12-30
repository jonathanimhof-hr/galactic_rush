// GALACTIC RUSH V13 — Battle Royale in the game: the menus (map, ship, difficulty), a round from the 3-2-1 countdown to
// the results, the controls of the mode, the cameras, the spectator, the pause menu, the effects of the round's events
// and the local statistics. The race's game controller (main.js) hands the frame, the input and the menu actions of
// this mode over to it; everything else of the game stays as it is.
import { Vec3, clamp, damp } from '../math.js';
import { SIM_DT, SHIPS, DIFFICULTY } from '../config.js';
import { shipAxes } from '../sim/flight.js';
import { RaceView, liveryFor } from '../render/raceview.js';
import { ARENAS, getArena } from './arena.js';
import { BattleRound } from './round.js';
import { brPilots } from './field.js';
import { ArenaView } from './view.js';
import { BRHud } from './hud.js';

const STATS_KEY = 'galactic-rush.v32.br'; // V32's own key (V31's statistics, else V30's, V29's, V28's, V27's, V26's, V25's, V24's, V23's, V22's, V21's, V20's, V19's, V18's, V17's, V16's, V15's, V14's, V13's, are copied once by src/savekeys.js) (local statistics of this mode only: no credits, no career change)
const LEVEL_IDS = ['rookie', 'pro', 'ace', 'elite', 'master', 'legend'];
const LEVEL_NOTE = { rookie: 'Slow to react, wide of the mark, rarely shields.', pro: 'Steadier aim, some evasion.', ace: 'Leads its shots, dodges, uses cover.',
  elite: 'Accurate, quick to shield, hard to pin down.', master: 'Near-perfect aim in ships upgraded one level.', legend: 'Perfect lead, instant reactions, ships upgraded three levels.' };
// the arenas offered (a definition in src/br/arena.js makes one playable): Neon Spire (V13), Foundry Trench (V14) and Pelagos (V15)
const MAPS = [{ id: 'spire', name: 'Neon Spire', sub: 'Mega City', text: 'A free 2 km arena between the towers, highways and megastructures of the megacity.' },
  { id: 'foundry', name: 'Foundry Trench', sub: 'Orbital Foundry', text: 'A 2 km arena on an orbital foundry station: the slot canyon, smelters, tank farms, stacks and cooling towers, laser gates.' }, { id: 'pelagos', name: 'Pelagos', sub: 'Ocean World', text: 'A 2 km arena over a storm-tossed sea: offshore rigs and bridges, a floating city, tankers, a harbour, two vertical loops.' }, { id: null, name: 'Orbital Nexus', sub: 'Station Ring', text: 'Coming soon.' }];
export const BR_CONTROLS = [
  ['Thrust (hold)', 'R', 'RT'], ['Boost (thrust of its own)', 'Space', 'A'], ['Pitch / turn', 'W A S D or arrows', 'Left stick'], ['Roll', 'Q E', 'Right stick'],
  ['Brake (slow reverse)', 'X', 'LT'], ['Drift', 'Shift', 'LB'], ['Fire (hold)', 'J or left mouse', 'X or RB'], ['Shield', 'K', 'Y'],
  ['Camera', 'C', 'D-pad →'], ['Look back', 'B', 'R3'], ['Pause', 'P or Esc', 'Start']];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mmss = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const PLACE = n => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
const WUP = new Vec3(0, 1, 0), F = new Vec3(), U = new Vec3(), R = new Vec3(), T = new Vec3(), T2 = new Vec3(), UPB = new Vec3();

const STYLE = `.brhelp{position:absolute;left:max(18px,env(safe-area-inset-left));top:calc(96px * var(--hud));pointer-events:none;background:var(--plate);border:1px solid var(--line);padding:10px 14px;display:grid;gap:4px;width:min(330px,60vw);font:600 11px var(--f-num);letter-spacing:.08em;color:var(--dim)}
.brhelp .key{display:flex;justify-content:space-between;gap:18px}.brhelp .key kbd{color:var(--ink)}.brhelp .big{font:400 15px var(--f-display);color:var(--good);letter-spacing:.04em;text-align:center;margin-bottom:4px}
.brspec{position:absolute;left:50%;bottom:max(24px,env(safe-area-inset-bottom));transform:translateX(-50%);pointer-events:auto;background:var(--plate-2);border:1px solid var(--line);padding:12px 18px;display:grid;gap:8px;justify-items:center;min-width:min(520px,92vw)}
.brspec b{font:400 18px var(--f-display);letter-spacing:.04em}.brspec span{font:600 11.5px var(--f-num);letter-spacing:.12em;color:var(--dim);text-align:center}.brspec .row{gap:8px}
.brmaps .card[disabled]{opacity:.45;cursor:not-allowed}.brstats{display:flex;gap:22px;flex-wrap:wrap;font:600 11px var(--f-num);letter-spacing:.16em;color:var(--dim)}.brstats b{color:var(--ink);font-size:14px;margin-left:6px}
.brres td{white-space:nowrap}`;

export function loadBRStats() { try { const s = JSON.parse(localStorage.getItem(STATS_KEY) || '{}'); return { rounds: 0, wins: 0, best: 0, kills: 0, levels: {}, ...(s && typeof s === 'object' ? s : {}) }; } catch (e) { return { rounds: 0, wins: 0, best: 0, kills: 0, levels: {} }; } }
function saveBRStats(s) { try { localStorage.setItem(STATS_KEY, JSON.stringify(s)); return true; } catch (e) { return false; } }

export class BattleRoyale {
  constructor(game) {
    this.g = game; this.hud = new BRHud(); this.views = new Map(); this.stats = loadBRStats(); this.sel = { arena: 'spire', diff: this.stats.lastDiff || 'pro' };
    this.mouse = false; this.flashes = []; this.sighted = new Set(); this.lastSeen = new Map(); this.seenT = 0; this.beep = 0;
    const st = document.createElement('style'); st.textContent = STYLE; document.head.appendChild(st);
    addEventListener('mousedown', e => { if (e.button === 0 && e.target.tagName === 'CANVAS') this.mouse = true; });
    addEventListener('mouseup', e => { if (e.button === 0) this.mouse = false; }); addEventListener('blur', () => { this.mouse = false; });
  }
  get playing() { const s = this.g.state; return s === 'brPlay' || s === 'brPaused' || s === 'brResults'; }

  // ---------- menus ----------
  act(arg) {
    const g = this.g, [a, v] = String(arg).split(':');
    switch (a) {
      case 'open': this.leaveRound(); g.opts.mode = 'br'; this.mapScreen(); break;
      case 'map': if (ARENAS[v]) { this.sel.arena = v; this.mapScreen(); } break;
      case 'mapOk': g.opts.mode = 'br'; g.garage.open(true); break; // the garage ship, with its upgrades and paint ("Fly the …" leads on)
      case 'ship': this.diffScreen(); break;
      case 'level': if (DIFFICULTY[v]) { this.sel.diff = v; this.diffScreen(); } break;
      case 'go': this.start(); break;
      case 'resume': this.resume(); break;
      case 'pause': this.pause(); break;
      case 'restart': this.start(); break;
      case 'menu': this.toMenu(); break;
      case 'controls': this.controlsScreen(); break;
      case 'results': this.skipToEnd(); break;
      case 'spec': this.spectate(+v); break;
      case 'back': // from the settings, the controls or a menu screen of the mode
        if (v === 'brpause') this.pause(); else if (v === 'brdiff') { g.opts.mode = 'br'; g.garage.open(true); } else if (v === 'brmap') this.toMenu(); else this.mapScreen(); break;
    }
  }
  mapScreen() {
    const g = this.g, S = this.stats; g.state = 'brMenu'; g.input.capture = false; this.hud.show(false);
    if (g.scene.kind !== 'course') g.startAttract('spire');
    g.ui.show(`<div class="col center" style="width:min(1000px,100%)">
      <h3>Battle Royale · six ships, one survivor</h3><h2>Choose the arena</h2>
      <div class="cards brmaps">${MAPS.map(m => `<button class="card" ${m.id ? `data-act="br" data-arg="map:${m.id}" aria-pressed="${this.sel.arena === m.id}"` : 'disabled aria-disabled="true"'}>${m.id ? `<canvas data-brmap="${m.id}" width="320" height="200"></canvas>` : '<canvas width="320" height="200"></canvas>'}
        <span class="chip">${m.id ? 'Arena' : 'Coming soon'}</span><span class="t">${esc(m.name)}</span><span class="d">${esc(m.sub)} · ${esc(m.text)}</span></button>`).join('')}</div>
      <p class="lede">You and the five rival pilots, everyone against everyone, no respawns. Hold R to thrust: without it your ship slows down and hovers. After a minute the zone starts closing in.</p>
      <div class="brstats"><span>ROUNDS<b>${S.rounds}</b></span><span>WINS<b>${S.wins}</b></span><span>BEST PLACE<b>${S.best ? PLACE(S.best) : '--'}</b></span><span>KILLS<b>${S.kills}</b></span></div>
      <div class="actbar"><div class="row"><button class="btn primary" data-act="br" data-arg="mapOk">Choose your ship</button><button class="btn" data-act="back" data-arg="brmap">Back</button></div></div></div>`, 'scrim', false);
    const f = this.g.ui.root.querySelector('.card[aria-pressed="true"]') || this.g.ui.root.querySelector('.btn.primary'); if (f) f.focus({ preventScroll: true });
    // the arena's map on its card (the arena is built once, the first time it is needed)
    const cards = [...this.g.ui.root.querySelectorAll('canvas[data-brmap]')], draw = () => { const c = cards.shift(); if (!c || !c.isConnected) return; const A = getArena(c.dataset.brmap), m = this.hud.base(A, 200), x = c.getContext('2d');
      x.fillStyle = '#05070b'; x.fillRect(0, 0, 320, 200); x.drawImage(m, 60, 0); requestAnimationFrame(draw); };
    requestAnimationFrame(draw); // one card per frame (an arena is built the first time it is needed)
  }
  diffScreen() {
    if (this.round) this.leaveRound();
    const g = this.g, d = this.sel.diff, ship = SHIPS[g.opts.ship]; g.state = 'brMenu'; g.input.capture = false;
    if (g.scene.kind !== 'course') g.startAttract('spire');
    g.ui.show(`<div class="col center" style="width:min(760px,100%)"><h3>Battle Royale · ${esc(ARENAS[this.sel.arena].name)} · ${esc(ship.name)}</h3><h2>Rival pilots</h2>
      <div class="seg wrap" role="group">${LEVEL_IDS.map(k => `<button data-act="br" data-arg="level:${k}" aria-pressed="${k === d}">${DIFFICULTY[k].label}</button>`).join('')}</div>
      <p class="diffnote">${esc(LEVEL_NOTE[d])}</p>
      ${this.helpHTML(true)}
      <div class="actbar"><div class="row"><button class="btn primary" data-act="br" data-arg="go">Launch</button><button class="btn" data-act="back" data-arg="brdiff">Back</button></div></div></div>`, 'scrim', false);
    const f = g.ui.root.querySelector('.btn.primary'); if (f) f.focus({ preventScroll: true });
  }
  helpHTML(panel) {
    return `<div class="panel keys">${BR_CONTROLS.map(([a, k, p], i) => `<div${i === 0 ? ' style="color:var(--good)"' : ''}><span>${a}</span><span>${k.split(' or ').map(x => `<kbd>${x}</kbd>`).join(' ')} <kbd style="color:var(--cyan)">${p}</kbd></span></div>`).join('')}</div>
      ${panel ? '<p class="lede small">No automatic forward flight: hold R (gamepad RT) to thrust. Released, the ship slows down and hovers, and still turns. Boost gives thrust of its own. The cannon fires while J is held and heats up: about eight shots in a row, then it cools for 2.5 s.</p>' : ''}`;
  }
  controlsScreen() {
    this.g.ui.show(`<div class="col center" style="width:min(820px,100%)"><h3>Battle Royale</h3><h2>Controls</h2>${this.helpHTML(true)}
      <div class="row"><button class="btn primary" data-act="br" data-arg="pause">Done</button></div></div>`, 'full');
  }
  pause() {
    const g = this.g; if (!this.round) return; g.state = 'brPaused'; g.input.capture = false; g.audio.engine(0, 0, false, false); g.audio.duck(0.5, 0.2);
    g.ui.show(`<div class="col center" style="width:min(560px,100%)"><h3>Paused · Battle Royale</h3><h2>Holding pattern</h2>
      <div class="menu"><button class="btn primary" data-act="br" data-arg="resume">Resume</button><button class="btn" data-act="br" data-arg="restart">Restart round</button>
      <button class="btn" data-act="settings" data-arg="brpause">Settings</button><button class="btn" data-act="br" data-arg="menu">Quit to menu</button></div>
      ${this.helpHTML(false)}</div>`, 'full');
  }
  resume() { const g = this.g; if (!this.round) return; g.state = 'brPlay'; g.ui.hide(); g.input.capture = true; this.specPanel(true); }
  toMenu() { this.leaveRound(); this.g.toMenu(); }
  leaveRound() {
    const g = this.g; this.hud.show(false); if (this.view) this.view.release(); this.round = null; this.scene = null; g.input.capture = false; g.ui.clearMessages(); g.audio.engine(0, 0, false, false); if (g.audio.rivals) g.audio.rivals([], g.rig.cam.pos, new Vec3());
    if (g.scene && g.scene.kind === 'br') g.scene = { kind: 'hangar', mode: 'showcase' };
  }

  // ---------- a round ----------
  start() {
    const g = this.g, arena = getArena(this.sel.arena), course = g.courseOf(arena.def.track); // V32: built on first use
    let view = this.views.get(arena.id); if (!view) { view = new ArenaView(g.gfx, course, arena); this.views.set(arena.id, view); } view.release(); this.view = view;
    const shipId = SHIPS[g.opts.ship].id, player = { shipId, def: g.progress.effectiveDef(shipId), livery: g.progress.livery(shipId) };
    const seed = g.autotest && g.brSeed ? g.brSeed : (Math.random() * 2 ** 31) >>> 0;
    const round = this.round = new BattleRound({ arena, pilots: brPilots(this.sel.diff, player), seed, handling: g.settings.handling, sens: +g.settings.sens, autopilot: g.autotest });
    const rv = new RaceView(g.gfx, round); round.racers.forEach(r => { r.accent = (r.isPlayer ? liveryFor(r).accent : r.ship.def.accent) || [1, 0.6, 1]; });
    g.fx.clear(); this.flashes.length = 0; this.sighted.clear(); this.lastSeen.clear(); this.hud.feed.length = 0;
    this.scene = g.scene = { kind: 'br', round, view, rv, arena, course: { cull: (cam, dt) => view.cull(cam, dt) } };
    this.acc = 0; this.focus = round.player; this.spectating = false; this.endT = -1; this.helpT = 7; this.camMode = g.settings.cam || 'chase'; g.rig.snap = true; g.rig.trauma = 0;
    g.state = 'brPlay'; g.input.capture = true; g.ui.hide(); g.ui.clearMessages(); g.hud.show(false); this.hud.show(true); g.audio.music('race'); g.audio.setEnv(arena.deck ? 'trench' : arena.def.theme === 'ocean' ? 'open' : 'city');
    this.stats.lastDiff = this.sel.diff; saveBRStats(this.stats);
    g.ui.root.innerHTML = `<div class="brhelp"><div class="big">HOLD R TO THRUST</div>${BR_CONTROLS.slice(0, 7).map(([a, k, p]) => `<div class="key"><span>${a}</span><span><kbd>${k}</kbd> · <kbd style="color:var(--cyan)">${p}</kbd></span></div>`).join('')}</div>`;
  }
  accentOf(r) { return r && r.accent ? r.accent : [1, 0.5, 1]; }

  // the player's controls in this mode: thrust only while R (RT) is held; boost on Space (A); fire while J, the left
  // mouse button, X or RB is held
  controls(raw) {
    const I = this.g.input, s = this.g.settings, c = I.controls(raw, s);
    c.thrust = I.key('KeyR') || I.btn(7) > 0.3;
    c.boost = I.key('Space') || I.btn(0) > 0.5;
    c.fire = c.fire || I.key('KeyJ') || this.mouse || I.btn(2) > 0.5 || I.btn(5) > 0.5;
    delete c.throttleDelta; delete c.reset;
    return c;
  }
  // keys while a round is shown; true when handled
  keys(I, padStart, padBack, padA) {
    const g = this.g, st = g.state;
    if (st === 'brPlay') {
      if (I.hit('Escape') || I.hit('KeyP') || padStart) { this.pause(); return true; }
      if (this.spectating) { if (I.hit('ArrowLeft') || I.padHit(14)) this.spectate(-1); if (I.hit('ArrowRight') || I.padHit(15)) this.spectate(1); if (I.hit('Enter') || padA) this.start(); }
      else if (I.hit('KeyC') || I.padHit(15)) { const m = ['chase', 'far', 'cockpit']; this.camMode = m[(m.indexOf(this.camMode) + 1) % 3]; g.rig.snap = true; }
      return true;
    }
    if (st === 'brPaused' && (I.hit('KeyP') || padStart || ((I.hit('Escape') || padBack) && g.ui.root.querySelector('[data-arg="resume"]')))) { this.resume(); return true; }
    return false;
  }
  spectate(dir) {
    const rd = this.round; if (!rd || !this.spectating) return; const alive = rd.racers.filter(r => !r.wrecked); if (!alive.length) return;
    const i = alive.indexOf(this.focus); this.focus = alive[((i < 0 ? 0 : i) + dir + alive.length) % alive.length]; this.g.rig.snap = true; this.specPanel(true);
  }
  specPanel(show) {
    const g = this.g, rd = this.round, me = rd && rd.player; if (!rd || !me || !this.spectating || g.state !== 'brPlay') return;
    const by = me.outBy ? `by ${esc(me.outBy.name)}` : me.outCause === 'zone' ? 'by the zone' : 'crashed';
    g.ui.root.innerHTML = show ? `<div class="brspec"><b>Eliminated ${by} · ${PLACE(me.place)}</b><span>Watching ${esc(this.focus ? this.focus.name : '')} · ← → other pilots · Enter restart · Esc pause</span>
      <div class="row"><button class="btn sm" data-act="br" data-arg="spec:-1">‹</button><button class="btn sm" data-act="br" data-arg="spec:1">›</button><button class="btn sm primary" data-act="br" data-arg="restart">Restart</button><button class="btn sm" data-act="br" data-arg="results">Skip to results</button><button class="btn sm" data-act="br" data-arg="menu">Menu</button></div></div>` : '';
  }
  // the rest of the round at full speed (the player is out): the results come at once
  skipToEnd() {
    const rd = this.round; if (!rd) return; let n = 0;
    while (rd.state !== 'finished' && n < 120 * 900) { rd.step(SIM_DT, null); n++; if (rd.events.length) this.events(rd, true); }
    this.events(rd, true); this.endT = 0;
  }

  update(raw) {
    const g = this.g, sc = this.scene, rd = sc.round, me = rd.player, fx = g.fx, playing = g.state === 'brPlay' || g.state === 'brResults';
    if (playing) {
      const pc = g.state === 'brPlay' && me && !me.wrecked && rd.state !== 'finished' ? this.controls(raw) : null;
      this.thrust = !!(pc && pc.thrust);
      this.acc += raw * g.timeScale; let n = 0;
      while (this.acc >= SIM_DT && n < 240) { rd.step(SIM_DT, pc); this.acc -= SIM_DT; n++; if (pc) { pc.shield = false; } }
      this.events(rd, false);
      if (this.scene !== sc) return null;
    }
    // the countdown's GO and the control help go once the round is under way (also when the clock was moved on by a test)
    if (rd.state !== 'countdown' && rd.time > 0.7 && g.ui.countEl.textContent) g.ui.count('');
    if (rd.time > 4.5 && g.state === 'brPlay' && g.ui.root.querySelector('.brhelp')) g.ui.root.innerHTML = '';
    if (this.endT > 0 && (this.endT -= raw) <= 0) this.showResults();
    if (this.endT === 0) this.showResults();
    const alpha = clamp(this.acc / SIM_DT, 0, 1), focus = this.focus && !this.focus.wrecked ? this.focus : (rd.winner || me), cockpit = this.camMode === 'cockpit' && !this.spectating && g.state === 'brPlay' && me && !me.wrecked;
    sc.rv.update(raw, g.t, alpha, g.rig.cam.pos, fx, cockpit, g.settings.preset === 'low' ? 0.5 : 1);
    sc.view.update(raw, g.t, rd, fx, g.rig.cam);
    sc.view.bolts(rd, fx, g.rig.cam, r => this.accentOf(r), innerHeight);
    for (let k = this.flashes.length - 1; k >= 0; k--) if ((this.flashes[k].ttl -= raw) <= 0) this.flashes.splice(k, 1);
    // camera
    const v = sc.rv.visOf(focus), lookBack = g.input.key('KeyB') || g.input.btn(11) > 0.5;
    if (v) { if (rd.state === 'finished' || g.state === 'brResults') g.rig.follow(raw, v, 'orbit', { settings: g.settings, maxSpeed: focus.ship.def.maxSpeed }); else this.follow(raw, v, this.spectating ? 'far' : this.camMode, lookBack && !this.spectating, focus); }
    // post: speed blur and aberration with the player's speed (off in reduced motion)
    const pm = g.gfx.post, s = focus.ship, fr = s.vel.len() / s.def.maxSpeed, boost = s.boosting || s.padTimer > 0;
    pm.radial = g.reduced || g.settings.motionBlur !== 'on' ? 0 : clamp((fr - 0.75), 0, 0.45) + (boost ? 0.25 : 0); pm.ca = g.reduced || g.settings.ca !== 'on' ? 0 : clamp((fr - 0.6) * 1.5, 0, 0.8) + (boost ? 0.4 : 0); pm.heat = null;
    // sound
    if (me && !me.wrecked && g.state === 'brPlay') g.audio.engine(me.ship.vel.len() / me.ship.def.maxSpeed / 1.4, me.ship.throttle, boost && focus === me, true, me.ship.hull / me.ship.def.hull); else g.audio.engine(0, 0, false, false);
    g.audio.rivals(rd.racers.filter(r => r !== me && !r.wrecked).map(r => ({ id: r.id, pos: r.ship.pos, vel: r.ship.vel })), g.rig.cam.pos, me && !me.wrecked ? me.ship.vel : new Vec3());
    const overlay = cockpit ? this.cockpit(v, me) : null;
    const items = sc.view.items().concat(sc.rv.items());
    return { items, lights: sc.view.lights(focus, v, g.rig.cam, rd, this.flashes, r => this.accentOf(r)), overlay, env: sc.view.env, shadowCenter: v ? v.p : g.rig.cam.pos, shadowNear: v ? 9 : 0, hex: null };
  }
  // the cockpit's glass and its instrument screen (speed, boost, hull, ships left)
  cockpit(v, me) { const g = this.g, c = g.cockpit, s = me.ship; for (const it of c.items) { it.pos.copy(g.rig.cam.pos); it.quat.copy(v.q); }
    if ((this.ckT = (this.ckT || 0) + 1) % 3 === 0) { c.inst.draw(s.vel.len() * 3.6, s.boost / s.def.boostCap, Math.max(0, s.hull / s.def.hull), this.round.alive, 1, 1, me.overheat > 0 ? 'HEAT' : s.hull < s.def.hull * 0.3 ? 'HULL' : s.stun > 0 ? 'ION' : ''); g.gfx.updateTexture(c.tex, c.inst.canvas); }
    return c.items; }
  // the chase cameras of this mode: the world's vertical is up (rolled a little with the ship), never inside a building (nor under the sea)
  follow(dt, v, mode, lookBack, r) {
    const g = this.g, rig = g.rig, cam = rig.cam, s = g.settings, W = this.round.arena.world; rig.t += dt;
    shipAxes(v.q, F, U, R); const sp = v.vel.len();
    if (mode === 'cockpit') { T.set(v.eye.x, v.eye.y, v.eye.z).applyQuat(v.q); cam.pos.copy(v.p).add(T); cam.fwd.copy(F); if (lookBack) cam.fwd.scale(-1); cam.up.copy(U); }
    else {
      const far = mode === 'far', dist = (far ? 10.5 : 6.2) + sp * (far ? 0.011 : 0.0065) + (v.boost ? 0.9 : 0), hgt = far ? 2.8 : 1.6;
      UPB.copy(WUP).lerp(U, 0.3).normalize();
      T.copy(F).scale(lookBack ? dist : -dist).addScaled(UPB, hgt);
      if (rig.snap) { rig.off.copy(T); rig.offV.set(0, 0, 0); }
      else { const k = 70, c = 2 * Math.sqrt(k) * 0.95; T2.subVectors(T, rig.off).scale(k).addScaled(rig.offV, -c); rig.offV.addScaled(T2, Math.min(dt, 0.05)); rig.off.addScaled(rig.offV, Math.min(dt, 0.05)); }
      // never behind a wall: the camera comes in along its arm to just before the first solid surface
      const L = rig.off.len(); if (L > 1e-3) { T.copy(rig.off).scale(1 / L); let hit = W.raycast(v.p.x, v.p.y, v.p.z, T.x, T.y, T.z, L + 0.9); const hs = this.round.arena.seaRay(v.p.x, v.p.y, v.p.z, T.x, T.y, T.z, L + 0.9, this.round.time); if (hs >= 0 && (hit < 0 || hs < hit)) hit = hs; cam.pos.copy(v.p).addScaled(T, hit >= 0 ? Math.max(0.7, hit - 0.9) : L); } else cam.pos.copy(v.p);
      T.copy(v.vel); const vl = T.len(); if (vl > 4) T.scale(1 / vl); else T.copy(F); if (lookBack) T.copy(F).scale(-1);
      rig.look.copy(v.p).addScaled(T, lookBack ? -14 : 9 + sp * 0.03).addScaled(UPB, lookBack ? 1.2 : 0.7);
      cam.fwd.subVectors(rig.look, cam.pos).normalize();
      rig.upS.lerp(UPB, rig.snap ? 1 : damp(4.5, dt)).normalize();
      rig.roll += (clamp(-v.bank * 0.3, -0.25, 0.25) - rig.roll) * damp(3, dt);
      T.crossVectors(cam.fwd, rig.upS).normalize(); cam.up.copy(rig.upS).scale(Math.cos(rig.roll)).addScaled(T, Math.sin(rig.roll)).normalize();
    }
    const frac = sp / r.ship.def.maxSpeed, base = +s.fov || 72, target = mode === 'cockpit' ? base + 4 : base + clamp(frac - 0.5, 0, 1) * 9 + (v.boost ? 7 : 0) - rig.punch * 6;
    rig.fovS += (target - rig.fovS) * (rig.snap ? 1 : damp(v.boost ? 5 : 2.5, dt)); cam.fov = rig.fovS;
    rig.applyShake(dt, s); rig.snap = false;
  }

  // ---------- the round's events: effects, sounds, messages, the kill feed ----------
  sfx(f1, f2) { const A = this.g.audio; if (!A.ctx || A.muted) return; A.tone(f1, 0.05, 'square', 0.06); A.tone(f2, 0.09, 'sine', 0.05, 1, 0.03); } // the hit marker's own sound: a bright double tick
  flash(pos, col, range, ttl) { this.flashes.push({ pos: pos.clone(), col, range, ttl, max: ttl }); if (this.flashes.length > 6) this.flashes.shift(); }
  near(p) { return p ? Math.max(0, 1 - this.g.rig.cam.pos.dist(p) / 320) : 0; }
  events(rd, silent) {
    const g = this.g, me = rd.player, A = g.audio, ui = g.ui, fx = g.fx, rig = g.rig, rm = g.reduced, name = r => (r === me ? 'YOU' : r.name);
    const rumble = (s, w, ms) => { if (g.settings.rumble === 'on') g.input.rumble(s, w, ms); };
    for (const e of rd.events) {
      const mine = e.r && e.r === me;
      if (e.type === 'eliminated') { // always: the feed, the spectator, the results
        const t = e.by ? `${name(e.by)} eliminated ${name(e.r)}` : e.cause === 'zone' ? `${name(e.r)} was lost to the zone` : `${name(e.r)} crashed`; this.hud.kill(t, mine || e.by === me);
        if (e.by === me && !silent) { this.hud.hitMarker(true); ui.banner(`Eliminated ${e.r.name}`, 'good', 1.8); this.sfx(1760, 2350); }
        if (mine) { this.spectating = true; this.focus = e.by && !e.by.wrecked ? e.by : rd.racers.find(r => !r.wrecked) || null; g.rig.snap = true; if (!silent) { ui.banner(`Eliminated · ${PLACE(e.place)}`, 'warn', 2.4); this.specPanel(true); } }
        else if (this.spectating && this.focus === e.r) { this.focus = (e.by && !e.by.wrecked ? e.by : null) || rd.racers.find(r => !r.wrecked) || null; this.specPanel(true); }
        continue; }
      if (e.type === 'roundOver') { this.endT = silent ? 0 : 3.2; if (!silent) { g.slowmo = 0; if (e.r === me) { ui.banner('Victory · last ship flying', 'good', 3); A.play('finish'); } else ui.banner(`${e.r.name} wins`, 'amber', 3); A.music('finish'); g.ui.root.innerHTML = ''; } continue; }
      if (silent) continue;
      switch (e.type) {
        case 'count': ui.count(e.n); A.play('count'); break;
        case 'go': ui.count('GO'); A.play('go'); rumble(0.3, 0.5, 200); break;
        case 'zone': if (e.stage === 1) ui.banner('The zone is closing', 'amber', 2.2); else if (e.stage > 5) ui.banner('The zone collapses', 'warn', 2.4); else ui.banner(`Zone stage ${e.stage}`, 'amber', 1.8); A.play('warn'); break;
        case 'hit': { const k = Math.min(1, e.power / 90); if (e.power > 10 || mine) fx.sparks(e.pos, e.power, e.r.ship.vel.clone().scale(0.6));
          if (mine) { rig.addTrauma(0.15 + k * 0.55); if (e.power > 45) rig.kick(k); A.play(e.power > 22 ? 'hit' : 'scrape', k); rumble(k, 0.3 + k * 0.5, 120 + k * 200); }
          else if (this.near(e.pos) > 0.4 && e.power > 30) A.play('hit', k * this.near(e.pos), e.pos); break; }
        case 'bump': if (mine) { rig.addTrauma(0.25); A.play('scrape', 0.5); } break;
        case 'explode': fx.explosion(e.pos, e.r.ship.vel, 1.5); this.flash(e.pos, [9, 4.5, 1.6], 160, 0.9);
          if (mine) { rig.addTrauma(1); rig.kick(1); rumble(1, 1, 600); if (!rm) { g.gfx.post.flash = 0.35; g.gfx.post.flashCol = [1, 0.55, 0.25]; } A.play('explode', 1); }
          else { const n = this.near(e.pos); if (n > 0.02) { A.play('explode', n, e.pos); rig.addTrauma(n * 0.6); } } break;
        case 'fire': { const col = this.accentOf(e.r); shipAxes(e.r.ship.quat, F, U); // muzzle flash
          fx.burst(e.pos, 8, 14, 0.18, 0.5, col.map(c => c * 2.6), { streak: 0.03, vel: e.r.ship.vel.clone().addScaled(F, 40) }); fx.ring(e.pos, 0.4, 3.2, 0.12, [...col.map(c => c * 3), 0.9]);
          this.flash(e.pos, col.map(c => c * 3), 30, 0.14); if (mine || this.near(e.pos) > 0.2) A.play('fire', mine ? 1 : 0.6, e.pos); if (mine) rumble(0.05, 0.25, 60); break; }
        case 'ionHit': { const col = this.accentOf(e.by); fx.burst(e.pos, 36, 34, 0.6, 0.45, col.map(c => c * 2.8), { streak: 0.04 }); fx.ring(e.pos, 0.6, 12, 0.3, [...col.map(c => c * 2.6), 0.9]); this.flash(e.pos, col.map(c => c * 5), 55, 0.35);
          if (mine) { // where it came from, an edge flash, shake, sound
            const cam = rig.cam; T.subVectors(e.by.ship.pos, me.ship.pos); R.crossVectors(cam.fwd, cam.up).normalize(); this.hud.damage(Math.atan2(T.dot(R), T.dot(cam.up)));
            ui.message(`Hit by ${e.by.name} · systems stunned`, 'ion', 1.1); A.play('ionHit'); rig.addTrauma(0.55); rumble(0.6, 0.6, 450); }
          else if (e.by === me) { this.hud.hitMarker(false); this.sfx(2400, 3300); } // the hit marker's own sound
          else if (this.near(e.pos) > 0.3) A.play('ionHit', 0.4 * this.near(e.pos), e.pos); break; }
        case 'shieldBlock': fx.burst(e.pos, 22, 25, 0.4, 0.35, [0.6, 1.6, 2.8]); fx.ring(e.pos, 0.5, 7, 0.3, [0.6, 1.6, 2.8, 0.9]); if (e.by === me) ui.message('Blocked by a shield', '', 0.8); break;
        case 'boltEnd': if (e.edge) { fx.ring(e.pos, 0.5, 9, 0.35, [0.5, 1.4, 2.6, 0.8]); fx.burst(e.pos, 12, 16, 0.4, 0.25, [0.6, 1.5, 2.6]); } else if (e.solid && rd.arena.def.swell && e.pos.y < rd.arena.seaY(e.pos.x, e.pos.z, rd.time) + 0.3) { const p = e.pos; for (let n = 0; n < 18; n++) fx.spawn(p.x + (Math.random() - 0.5) * 2, p.y, p.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 9, 7 + Math.random() * 13, (Math.random() - 0.5) * 9, 0.7 + Math.random() * 0.6, 1.1, 5, 0.62, 0.68, 0.72, 0.4, false, 1.1, 0, 9.8); fx.ring(p, 0.5, 7, 0.4, [0.6, 0.8, 1, 0.5]); } // V15: a bolt into the sea throws up a splash
          else if (e.solid) { fx.burst(e.pos, 14, 22, 0.35, 0.3, this.accentOf(e.by).map(c => c * 2.4), { streak: 0.02 }); fx.sparks(e.pos, 30); this.flash(e.pos, this.accentOf(e.by).map(c => c * 2.5), 24, 0.18); } else fx.burst(e.pos, 8, 18, 0.3, 0.2, [2.4, 0.8, 2.6]); break;
        case 'shield': if (mine) { A.play('shield'); ui.message('Shield up', 'good', 0.8); } else if (this.near(e.r.ship.pos) > 0.3) A.play('shield'); break;
        case 'overheat': if (mine) { ui.message('Cannon overheated', 'warn', 1.4); A.play('warn'); } break;
        case 'cooled': if (mine) ui.message('Cannon ready', 'good', 0.8); break;
        case 'cell': { const c = e.kind === 'ion' ? [2.6, 0.7, 2.6] : e.kind === 'shield' ? [0.7, 2.6, 1] : [0.6, 2.4, 2.8]; fx.ring(e.pos, 0.5, 10, 0.35, [...c, 0.9]); fx.burst(e.pos, 18, 22, 0.5, 0.25, c, { drag: 3 });
          if (mine) { A.play('cell'); ui.message(e.kind === 'shield' ? 'Shield charge +1' : e.kind === 'ion' ? 'Boost +30 % · cannon cooled' : 'Boost +30 %', e.kind === 'shield' ? 'good' : 'ion', 0.9); } break; }
        case 'pad': fx.ring(e.r.ship.pos, 1, 14, 0.4, [2.2, 1.4, 0.4, 0.8]); if (mine) { A.play('pad'); ui.message('Speed surge', 'amber', 0.9); rumble(0.2, 0.6, 250); } break;
        case 'driftBoost': if (mine) { A.play('boost'); ui.message('Drift boost', 'good', 0.9); } break;
      }
    }
    rd.events.length = 0;
  }

  // the HUD, after the frame is drawn (it uses the frame's projection)
  drawHud(raw) {
    const g = this.g, sc = this.scene; if (!sc || !(g.state === 'brPlay' || g.state === 'brPaused')) return;
    const rd = sc.round, me = rd.player, focus = this.focus && !this.focus.wrecked ? this.focus : me, W = innerWidth, H = innerHeight, m = g.gfx.vpU, cam = g.rig.cam; // V32: without the TAA jitter
    const project = p => { const x = m[0] * p.x + m[4] * p.y + m[8] * p.z + m[12], y = m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13], w = m[3] * p.x + m[7] * p.y + m[11] * p.z + m[15];
      if (w <= 0.1) return { behind: true, x: (x / Math.max(1e-3, Math.abs(w)) * 0.5 + 0.5) * W, y: (1 - (y / Math.max(1e-3, Math.abs(w)) * 0.5 + 0.5)) * H }; return { x: (x / w * 0.5 + 0.5) * W, y: (1 - (y / w * 0.5 + 0.5)) * H }; };
    // who is in sight of the ship the camera follows (10 times a second): a free line, within 1.3 km
    if ((this.seenT -= raw) <= 0) { this.seenT = 0.1; this.sighted.clear(); const p = focus.ship.pos;
      for (const r of rd.racers) { if (r === focus || r.wrecked) continue; if (r.ship.pos.distSq(p) < 1.69e6 && rd.sees(p, r.ship.pos)) { this.sighted.add(r); this.lastSeen.set(r, r.ship.pos.clone()); } } }
    for (const [r] of this.lastSeen) if (r.wrecked) this.lastSeen.delete(r);
    let lock = null, lead = null; const live = me && !me.wrecked && !this.spectating;
    if (live) { lock = rd.lockTarget(me); const tg = lock || [...this.sighted].filter(r => { T.subVectors(r.ship.pos, me.ship.pos); shipAxes(me.ship.quat, F, U); return T.len() < 650 && T.dot(F) / T.len() > 0.85; }).sort((a, b) => a.ship.pos.distSq(me.ship.pos) - b.ship.pos.distSq(me.ship.pos))[0];
      if (tg) { shipAxes(me.ship.quat, F, U); const d = tg.ship.pos.dist(me.ship.pos), tl = d / (rd.rules.boltSpeed + Math.max(0, me.ship.vel.dot(F))); lead = new Vec3().copy(tg.ship.pos).addScaled(tg.ship.vel, tl).addScaled(me.ship.vel, -tl); } }
    const incoming = live && rd.projectiles.some(p => p.target === me && p.pos.dist(me.ship.pos) < 260);
    if (incoming && (this.beep -= raw) <= 0) { this.beep = 0.35; g.audio.play('warn'); }
    this.hud.draw(raw, { round: rd, me, focus, project, sighted: this.sighted, lastSeen: this.lastSeen, settings: g.settings, cam, lockTarget: lock, lead, thrust: this.thrust, spectating: !live, accentOf: r => this.accentOf(r), incoming, reduced: g.reduced });
  }

  // ---------- the end of a round ----------
  showResults() {
    const g = this.g, rd = this.round; if (!rd || g.state === 'brResults') return; this.endT = -1;
    const rows = rd.results(), me = rows.find(r => r.isPlayer), S = this.stats;
    if (me && !g.autotest) { S.rounds++; if (me.place === 1) S.wins++; S.best = S.best ? Math.min(S.best, me.place) : me.place; S.kills += me.kills;
      const L = S.levels[this.sel.diff] || (S.levels[this.sel.diff] = { rounds: 0, wins: 0, best: 0 }); L.rounds++; if (me.place === 1) L.wins++; L.best = L.best ? Math.min(L.best, me.place) : me.place; saveBRStats(S); }
    this.lastResults = rows;
    g.state = 'brResults'; g.input.capture = false; this.hud.show(false); g.audio.engine(0, 0, false, false); g.audio.music('finish'); this.focus = rd.winner || this.focus;
    const win = rows[0], head = me && me.place === 1 ? 'Victory' : `${PLACE(me ? me.place : 6)} place`;
    g.ui.show(`<div class="col" style="width:min(860px,100%)">
      <h3>Battle Royale · ${esc(rd.arena.name)} · ${DIFFICULTY[this.sel.diff].label} rivals · ${mmss(rd.endTime ?? rd.time)}</h3>
      <h2>${head}</h2><p class="lede">${me && me.place === 1 ? `Last ship flying, with ${me.kills} kill${me.kills === 1 ? '' : 's'}.` : `${esc(win.name)} won the round.`}</p>
      <div class="tablewrap panel"><table class="res brres"><tr><th>PLACE</th><th>PILOT</th><th>SHIP</th><th>KILLS</th><th>DAMAGE DEALT</th><th>TAKEN</th><th>HITS / SHOTS</th><th>SURVIVED</th><th>OUT</th></tr>
      ${rows.map(r => `<tr class="${r.isPlayer ? 'me' : ''}"><td class="p">${r.place}</td><td>${esc(r.isPlayer ? 'YOU' : r.name)}</td><td>${esc(rd.racers[r.id].ship.def.name)}</td><td class="n"><b>${r.kills}</b></td><td class="n">${r.dealt}</td><td class="n">${r.taken}</td>
        <td class="n">${r.hits} / ${r.shots}${r.shots ? ` · ${Math.round(r.accuracy * 100)} %` : ''}</td><td class="n">${mmss(r.survived)}</td><td>${r.place === 1 ? 'Winner' : r.outBy ? `by ${esc(r.outBy)}` : r.outCause === 'zone' ? 'zone' : 'crashed'}</td></tr>`).join('')}</table></div>
      <div class="brstats"><span>ROUNDS<b>${S.rounds}</b></span><span>WINS<b>${S.wins}</b></span><span>BEST PLACE<b>${S.best ? PLACE(S.best) : '--'}</b></span><span>KILLS<b>${S.kills}</b></span></div>
      <div class="actbar"><div class="row"><button class="btn primary" data-act="br" data-arg="restart">Fly again</button><button class="btn" data-act="br" data-arg="ship">Change rivals</button><button class="btn" data-act="br" data-arg="menu">Main menu</button></div></div></div>`, 'scrim');
  }
}
