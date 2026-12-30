// Menus, banners and messages (DOM). The in-race HUD lives in hud.js.
import { SHIPS, STAT_BARS, DIFFICULTY, DIFF_NOTE, CHAMPIONSHIP, CHAMPIONSHIP_ROUNDS } from './config.js';
const ROUNDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][CHAMPIONSHIP.length] || String(CHAMPIONSHIP.length); // V9: the calendar has six rounds
import { TRACK_DEFS, SOLO_DEFS, SPECIAL_DEFS } from './sim/tracks.js';
import { walletHTML, rewardHTML, ladderHTML, DIFF_LABEL } from './ui-garage.js';

const $ = s => document.querySelector(s);
export const fmt = t => (!isFinite(t) || t <= 0) ? '--:--.--' : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const seg = (act, opts, cur, id) => `<div class="seg" role="group"${id ? ` id="${id}"` : ''}>${opts.map(([v, l]) => `<button data-act="${act}" data-arg="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
const statVal = { SPEED: s => `${Math.round(s.maxSpeed * 3.6)}`, ACCEL: s => `${s.accel}`, HANDLING: s => s.yawRate.toFixed(2), BOOST: s => `${s.boostCap}`, ARMOUR: s => `${s.hull}` };

export const CONTROLS = [
  ['Pitch (nose up / down)', 'W S or ↑ ↓', 'Left stick'], ['Yaw (turn)', 'A D or ← →', 'Left stick'], ['Roll', 'Q E', 'Right stick'], ['Boost', 'Space', 'A or RT'],
  ['Drift / air-brake', 'Shift', 'LB'], ['Brake', 'X', 'LT'], ['Throttle up / down', 'R F', 'D-pad ↑ ↓'], ['Fire ion bolt', 'J or click', 'X or RB'],
  ['Shield', 'K', 'Y'], ['Camera view', 'C', 'D-pad →'], ['Look back', 'B', 'R3'], ['Reset to course', 'T', 'D-pad ←'], ['Pause', 'P or Esc', 'Start'],
];

// V26: the title's kicker names the league and its season; the menu line says where the pass stands
const passKicker = P => { const v = P.passView(), d = v.def; return d ? `${d.league} · ${d.name}` : 'Galactic Rush · Season 1'; };
function passLine(P) {
  const v = P.passView(); if (!v.ok) return 'A newer season is running: play the newest version';
  const ready = v.ready.length + v.bonus.ready;
  return `Tier ${v.tier} of ${v.tiers} · ${v.points.toLocaleString('en-US')} SP${ready ? ` · ${ready} to open` : ''}`;
}

// V27: the start screen's sections (ui.title); parent: the section a placeholder belongs to; soon: what it will hold
const SECTIONS = {
  race: { name: 'Race', lede: 'Against five rivals on sixteen courses, against your own ghost, or the last ship flying in the arena.' },
  online: { name: 'Online', lede: 'Against real pilots over the internet.' },
  pilot: { name: 'Pilot', lede: 'Your season pass, your ships, your record, your account and your settings.' },
  special: { name: 'Special race', parent: 'race', lede: 'One course, raced once from the start to the finish: no laps, five rivals, your Season Points.' }, // V28: Paradox and Hyperdrive
  onlinebr: { name: 'Online Battle Royale', parent: 'online', lede: 'Six ships, one survivor, against real pilots.', soon: 'The Battle Royale against real pilots arrives with a later update of the game. Until then the Battle Royale against rivals flown by the game is under Race.' },
};

export class UI {
  constructor(game) {
    this.g = game; this.root = $('#ui'); this.msgEl = $('#msg'); this.countEl = $('#count'); this.bannerEl = $('#banner'); this.tab = 'graphics';
    this.root.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) { game.audio.ui('click'); game.action(b.dataset.act, b.dataset.arg, b); } });
    this.root.addEventListener('input', e => { const el = e.target; if (el.dataset.set) game.action('set', `${el.dataset.set}:${el.value}`); else if (el.dataset.gin) game.garage.input(el); });
    this.root.addEventListener('change', e => { const el = e.target; if (el.dataset.gin === 'hex') game.action('g', 'hex'); }); // V7: Enter or leaving the hex field applies it
    this.root.addEventListener('focusin', e => { if (e.target.closest('[data-act]')) game.audio.ui('move'); const c = e.target.closest('.card[data-arg]'); if (c && c.dataset.act === 'track') game.action('hoverTrack', c.dataset.arg); });
    this.root.addEventListener('mouseover', e => { const c = e.target.closest('.card[data-arg]'); if (c && c.dataset.act === 'track') game.action('hoverTrack', c.dataset.arg); });
    addEventListener('resize', () => { this.fitLogo(); this.fitBar(); });
    this.root.addEventListener('toggle', () => this.fitBar(), true); // <details> opening or closing changes the height
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { this.fitLogo(); this.fitBar(); });
  }
  // V7: a screen taller than the window keeps its action row (.actbar) pinned to the bottom edge
  fitBar() { const sc = this.root.querySelector('.screen'); if (sc && sc.querySelector('.actbar')) sc.classList.toggle('scrolls', sc.scrollHeight > sc.clientHeight + 2); }
  show(html, cls = 'scrim', focus = true, keep = false) {
    // V7: keep = re-render of the same screen (garage): no slide-in, same scroll position, focus stays on the same control
    let fk = null, top = 0; const a = document.activeElement, sc = this.root.querySelector('.screen');
    if (keep && sc) { top = sc.scrollTop; if (a && this.root.contains(a)) fk = a.dataset.gin ? `[data-gin="${a.dataset.gin}"]` : a.dataset.act ? `[data-act="${a.dataset.act}"]${a.dataset.arg != null ? `[data-arg="${CSS.escape(a.dataset.arg)}"]` : ''}` : null; }
    this.root.innerHTML = `<section class="screen ${cls}${keep ? ' still' : ''}">${html}</section>`; this.fitLogo(); this.fitBar();
    if (keep) { const s2 = this.root.querySelector('.screen'); s2.scrollTop = top; const f = fk && this.root.querySelector(fk); if (f) f.focus({ preventScroll: true }); else if (focus) { const t = this.root.querySelector('.tabs [aria-selected="true"]'); if (t) t.focus({ preventScroll: true }); } return; }
    if (focus) { const f = this.root.querySelector('.btn.primary, .card[aria-pressed="true"], .btn'); if (f) f.focus({ preventScroll: true }); }
  }
  hide() { this.root.innerHTML = ''; }
  // Fit the logo to its column whatever font actually loaded (bug fix: fallback fonts used to clip off-screen)
  fitLogo() {
    const l = this.root.querySelector('.logo'); if (!l) return;
    const box = l.parentElement.clientWidth || 400; l.style.fontSize = '72px';
    const w = Math.max(...[...l.querySelectorAll('.a, .b')].map(e => e.scrollWidth)); // V26: one word, Galacticus
    l.style.fontSize = Math.max(22, Math.min(96, 72 * (box / Math.max(1, w)) * 0.98)) + 'px';
  }
  // focus navigation with arrow keys / d-pad
  nav(dir) {
    const els = [...this.root.querySelectorAll('button, input[type=range], textarea')].filter(e => e.offsetParent !== null);
    if (!els.length) return; let i = els.indexOf(document.activeElement);
    i = i < 0 ? 0 : (i + dir + els.length) % els.length; els[i].focus({ preventScroll: false });
  }
  activate() { const a = document.activeElement; if (a && a.matches && a.matches('button')) a.click(); }

  // V27: the start screen in three sections, Race, Online and Pilot, each opened from its own tile; two placeholders
  // (Special race, Online Battle Royale) for modes that come in a later update. this.section: null (the tiles) or a
  // section's id; it stays when a screen opened from a section returns to the title.
  openSection(id, touch) { this.section = SECTIONS[id] ? id : null; this.title(touch); }
  sectionBack() { const s = SECTIONS[this.section]; return s ? s.parent || 'top' : null; }
  title(touch, keep = false) { // V12: keep = a re-render while the player is on the menu (focus and scroll stay)
    const P = this.g.progress, run = P && P.activeRun(), A = this.g.account, as = A ? A.status() : null; // V12: where the career is saved
    const chip = A && A.state !== 'off' ? `<span class="acct-chip ${A.state === 'ready' ? (A.sync === 'offline' ? 'offline' : 'ready') : A.state === 'guest' ? '' : 'attention'}" title="${as.line.replace(/"/g, '&quot;')}">${as.short}</span>` : '';
    if (A) A.ui.style();
    const sec = SECTIONS[this.section] ? this.section : null, from = this.secFrom; this.secFrom = null;
    const head = `<div class="row between"><div class="kicker">${P ? esc(passKicker(P)) : 'Galactic Rush · Season 1'}</div><div class="row" style="gap:10px;align-items:center">${chip}${P ? walletHTML(P.wallet()) : ''}</div></div>`;
    const foot = `<div class="foot">All ships, circuits, pilots, brands and music are original. Arrow keys or d-pad to move, Enter or A to select${sec ? ', Esc or B to go back' : ''}.</div>`;
    const soon = '<small>Coming in a later update</small>';
    let body;
    if (!sec) {
      const deck = (id, no, name, sub, inside, badge = '') => `<button class="deck" data-act="sec" data-arg="${id}"><span class="no">${no}</span><b>${name}</b><span class="go" aria-hidden="true">›</span>
        <span class="sub">${sub}</span><span class="inside">${inside.map(([t, later]) => `<span${later ? ' class="soon"' : ''}>${t}</span>`).join('')}</span>${badge ? `<span class="badge">${esc(badge)}</span>` : ''}</button>`;
      body = `<h1 class="logo one"><span class="a">Galacticus</span></h1>
      <p class="lede">Thread an orbital foundry trench, a drifting asteroid belt, a neon megacity and the ring plane of a gas giant at six hundred kilometres an hour.</p>
      ${touch ? '<p class="touchnote">Needs a keyboard or a gamepad to fly.</p>' : ''}
      <nav class="decks" aria-label="Main menu">
        ${deck('race', '01', 'Race', 'Against five rivals on sixteen courses, or the last ship flying in the arena', [['Quick race'], ['Championship'], ['Time trial'], ['Battle Royale'], ['Special race']], run ? `Championship in progress · round ${run.round + 1} of ${CHAMPIONSHIP.length}` : '')}
        ${deck('online', '02', 'Online', 'Against real pilots over the internet', [['Online race'], ['Online Battle Royale', 1]])}
        ${deck('pilot', '03', 'Pilot', 'Your season, your ships, your record and your settings', [['Season pass'], ['Garage'], ['Career'], ...(A && A.state !== 'off' ? [['Account']] : []), ['Settings'], ['Controls']], P ? passLine(P) : '')}
      </nav>`;
    } else {
      const S = SECTIONS[sec], up = S.parent ? SECTIONS[S.parent] : null;
      const crumb = `<div class="crumb">Main menu${up ? ` › ${up.name}` : ''} › <b>${S.name}</b></div>`;
      let inner = '';
      if (sec === 'race') inner = `<div class="menu">
        ${run ? `<button class="btn primary" data-act="champContinue">Continue championship<small>${DIFF_LABEL[run.diff]} · round ${run.round + 1} of ${CHAMPIONSHIP.length}</small></button>` : ''}
        <button class="btn${run ? '' : ' primary'}" data-act="mode" data-arg="quick">Quick race<small>One course, five rivals · earn Season Points every race</small></button>
        <button class="btn" data-act="mode" data-arg="champ">Championship<small>${run ? 'A run is in progress' : `${ROUNDS} rounds · Rookie → Legend`}</small></button>
        <button class="btn" data-act="mode" data-arg="trial">Time trial<small>Race your ghost for the course record</small></button>
        <button class="btn" data-act="br" data-arg="open">Battle Royale<small>Six ships, one survivor · the Neon Spire arena</small></button>
        <button class="btn" data-act="sec" data-arg="special">Special race<small>${SPECIAL_DEFS.map(d => d.name).join(' · ')} · start to finish, no laps</small></button></div>`;
      else if (sec === 'online') inner = `<div class="menu">
        <button class="btn primary" data-act="mp" data-arg="open">Online race<small>Tournament against real pilots · qualifier and final</small></button>
        <button class="btn later" data-act="sec" data-arg="onlinebr">Online Battle Royale${soon}</button></div>`;
      else if (sec === 'pilot') inner = `<div class="menu">
        <button class="btn primary" data-act="pass" data-arg="open">Season pass<small>${P ? esc(passLine(P)) : 'Season Points, boxes and the SOLSTICE'}</small></button>
        <button class="btn" data-act="garage">Garage<small>Upgrades, paint shop, inventory and cosmetic shop</small></button>
        <button class="btn" data-act="career">Career<small>Your record, championships and earnings</small></button>
        ${A && A.state !== 'off' ? `<button class="btn" data-act="acct" data-arg="open:title">Account<small>${as.line.replace(/</g, '&lt;')}</small></button>` : ''}
        <button class="btn" data-act="settings" data-arg="title">Settings<small>Graphics, sound, camera and assists</small></button>
        <button class="btn" data-act="controls" data-arg="title">Controls<small>Keyboard and gamepad</small></button></div>`;
      else if (sec === 'special') inner = `<div class="menu">${SPECIAL_DEFS.map((d, k) => { const b = this.g.save.best[this.recKey ? this.recKey(d.id) : d.id];
          return `<button class="btn${k ? '' : ' primary'}" data-act="special" data-arg="${d.id}">${esc(d.name)}<small>${esc(d.short.charAt(0) + d.short.slice(1).toLowerCase())} · ${(this.g.trackLen(d.id) / 1000).toFixed(1)} km${b ? ` · best ${fmt(b.lap)}` : ''}</small><small class="tag">${esc(d.tagline)}</small></button>`; }).join('')}</div>`; // V28: the special races
      else inner = `<div class="panel soonpanel"><b>Coming in a later update</b><span>${esc(S.soon)}</span></div>`;
      body = `<div class="brand">Galacticus</div>${crumb}<div class="sechead"><h2>${S.name}</h2><p class="lede">${esc(S.lede)}</p></div>${inner}
      <div class="row"><button class="btn sm" data-act="sec" data-arg="${S.parent || 'top'}">‹ ${up ? up.name : 'Main menu'}</button></div>`;
    }
    this.show(`<div class="col">${head}${body}${foot}</div>`, 'scrim', !keep, keep);
    if (!keep) { const down = sec && SECTIONS[sec].parent === from && !SECTIONS[sec].soon; // V28: into a section with entries of its own (Special race): its first entry, not the way back
      const f = (from && !down && this.root.querySelector(`[data-act="sec"][data-arg="${from}"]`)) || this.root.querySelector('.btn.primary, .deck, .btn'); if (f) f.focus({ preventScroll: true }); }
  }

  shipSelect(idx) {
    const s = SHIPS[idx];
    this.show(`<div class="col">
      <h3>Hangar · ship ${idx + 1} of ${SHIPS.length}</h3>
      <div class="shipnav"><button class="arrow" data-act="ship" data-arg="-1" aria-label="Previous ship">‹</button>
        <div><h2>${s.name}</h2><div class="row" style="margin-top:8px"><span class="chip">${s.cls}</span><span class="chip amber">Original design</span></div></div>
        <button class="arrow" data-act="ship" data-arg="1" aria-label="Next ship">›</button></div>
      <p class="lede">${s.desc}</p>
      <div class="panel stats">${STAT_BARS.map(([l, f]) => `<span>${l}</span><i><b style="width:${Math.round(Math.max(0.08, Math.min(1, f(s))) * 100)}%"></b></i><em>${statVal[l](s)}</em>`).join('')}</div>
      <div class="row"><button class="btn primary" data-act="shipOk">Fly the ${s.name}</button><button class="btn" data-act="back">Back</button></div>
      <div class="foot">← → to browse ships · Enter to choose</div>
    </div>`, 'scrim');
  }

  trackSelect(o, save, maps) {
    const champ = o.mode === 'champ', trial = o.mode === 'trial', special = o.mode === 'special', picks = champ ? o.champTracks || [] : null, full = champ && picks.length === CHAMPIONSHIP_ROUNDS;
    const list = special ? SPECIAL_DEFS : SOLO_DEFS; // V28: a special race chooses among the special courses // V10: a championship's six courses are picked from all of them; the order of the picks is the order of the rounds (V22: the new route of Halo of Vashti in place of the classic one)
    this.show(`<div class="col center" style="width:min(1000px,100%)">
      <h3>${champ ? `Championship · pick ${ROUNDS.toLowerCase()} of the ${SOLO_DEFS.length} courses` : trial ? 'Time trial · choose a course' : special ? 'Special race · start to finish, no laps' : 'Quick race · choose a course'}</h3>
      <h2>${champ ? `${picks.length} of ${CHAMPIONSHIP_ROUNDS} rounds chosen` : 'Select course'}</h2>
      ${champ ? `<div class="row" style="gap:12px"><p class="lede small" style="margin:0">Pick a course to make it the next round; pick it again to take it out. You race them in the order you pick them.</p><button class="btn" data-act="champRandom">Random ${ROUNDS.toLowerCase()}</button><button class="btn" data-act="champClear"${picks.length ? '' : ' disabled'}>Clear</button></div>` : ''}
      <div class="cards">${list.map(d => { const b = save.best[this.recKey ? this.recKey(d.id) : d.id], k = champ ? picks.indexOf(d.id) : -1;
        return `<button class="card" data-act="${champ ? 'champPick' : 'track'}" data-arg="${d.id}" aria-pressed="${champ ? k >= 0 : o.track === d.id}"${champ && k < 0 && full ? ' data-full="1"' : ''}><canvas data-map="${d.id}" width="320" height="200"></canvas>
          <span class="chip">${champ ? (k >= 0 ? 'Round ' + (k + 1) : d.short) : d.short}</span><span class="t">${d.name}</span><span class="d">${d.tagline}</span>
          <span class="m"><span>LENGTH <b>${(this.g.trackLen(d.id) / 1000).toFixed(1)} KM</b></span><span>BEST <b>${b ? fmt(b.lap) : '--'}</b></span></span></button>`; }).join('')}</div>
      <div class="row" style="gap:22px">${special ? '' : `<div class="row"><h3>Laps</h3>${seg('laps', [[1, '1'], [2, '2'], [3, '3'], [5, '5']], o.laps)}</div>`}
        ${trial || champ ? '' : `<div class="row"><h3>Rivals</h3>${seg('diff', Object.entries(DIFFICULTY).map(([k, v]) => [k, v.label]), o.diff).replace('class="seg"', 'class="seg wrap"')}</div>`}</div>
      ${trial ? '' : `<p class="diffnote">${DIFF_NOTE[o.diff] || ''}</p>`}
      ${champ ? `<div class="panel"><h3>Championship difficulty · Rookie → Pro → Ace → Elite → Master → Legend</h3>${ladderHTML(this.g.progress.profile.championships, o.diff, o.laps)}</div>` : ''}
      <div class="actbar"><div class="row"><button class="btn primary" data-act="start"${champ && (!this.g.progress.champUnlocked(o.diff) || !full) ? ' disabled' : ''}>${champ ? (full ? `Start ${DIFF_LABEL[o.diff] || ''} championship` : `Pick ${CHAMPIONSHIP_ROUNDS - picks.length} more course${CHAMPIONSHIP_ROUNDS - picks.length > 1 ? 's' : ''}`) : 'Launch'}</button><button class="btn" data-act="back">Back</button></div></div>
    </div>`, 'scrim', false);
    this.root.querySelectorAll('canvas[data-map]').forEach(c => { const m = maps(c.dataset.map); if (m) c.getContext('2d').drawImage(m, 0, 0); });
    const f = (champ && this.focusArg && this.root.querySelector(`.card[data-arg="${this.focusArg}"]`)) || this.root.querySelector('.card[aria-pressed="true"]') || this.root.querySelector('.btn.primary'); if (f) f.focus({ preventScroll: true });
    this.focusArg = null; // V10: after a championship pick the focus stays on the course just picked
  }

  preRace(name, sub) {
    this.root.innerHTML = `<div class="courseinfo"><span class="kicker">${esc(sub)}</span><b>${esc(name)}</b></div><button class="skip" data-act="skip">Skip ›</button>`;
  }

  champHub(ch) {
    const cal = ch.tracks || CHAMPIONSHIP, st = ch.c.standings(), done = ch.round >= cal.length;
    this.show(`<div class="col center">
      <h3>Championship · after round ${ch.round} of ${cal.length}</h3>
      <h2>${done ? (st[0].name === 'YOU' ? 'You are champion' : esc(st[0].name) + ' takes the title') : 'Standings'}</h2>
      <div class="tablewrap panel"><table class="res"><tr><th>POS</th><th>PILOT</th><th>WINS</th><th>POINTS</th></tr>
      ${st.map((e, k) => `<tr class="${e.name === 'YOU' ? 'me' : ''}"><td class="p">${k + 1}</td><td>${esc(e.name)}</td><td class="n">${e.wins}</td><td class="n"><b>${e.points}</b></td></tr>`).join('')}</table></div>
      <div class="row">${done ? '<button class="btn primary" data-act="menu">Main menu</button>'
        : `<button class="btn primary" data-act="nextRound">Round ${ch.round + 1}: ${TRACK_DEFS.find(d => d.id === cal[ch.round]).name}</button><button class="btn" data-act="menu">Retire to menu</button>`}</div>
    </div>`, 'full');
  }

  results(race, extra) {
    const P = this.g.progress;
    const pl = race.player, win = race.order[0];
    const head = race.mode === 'trial' ? 'Run complete' : pl.place === 1 ? 'Victory' : `Finished P${pl.place}`;
    const rows = race.order.map(r => {
      const gap = r === win ? fmt(r.finishTime) : r.finished ? '+' + (r.finishTime - win.finishTime).toFixed(2) : 'DNF';
      return `<tr class="${r.isPlayer ? 'me' : ''}"><td class="p">${r.place}</td><td>${esc(r.name)}</td><td>${r.ship.def.name}</td><td class="n">${gap}</td>${race.track.sprint ? '' : `<td class="n">${fmt(r.bestLap)}</td>`}${extra.points ? `<td class="n"><b>+${extra.points[r.name] || 0}</b></td>` : ''}</tr>`;
    }).join('');
    const laps = race.mode === 'trial' ? `<div class="panel"><h3>Lap times</h3><div class="row num" style="margin-top:8px;gap:18px">${pl.lapTimes.map((t, k) => `<span>L${k + 1} <b style="color:${t === pl.bestLap ? 'var(--good)' : 'inherit'}">${fmt(t)}</b></span>`).join('')}</div></div>` : '';
    this.show(`<div class="col" style="width:min(640px,100%)">
      <h3>${esc(race.track.name)} · ${race.track.sprint ? `special race, ${(race.track.sprint.dist / 1000).toFixed(1)} km` : `${race.laps} lap${race.laps > 1 ? 's' : ''}`}</h3>
      <h2>${head}</h2>
      ${extra.record ? `<div><span class="chip" style="color:var(--good);border-color:var(--good)">New course record ${fmt(extra.record)}</span></div>` : ''}
      ${laps}
      ${extra.reward ? rewardHTML(extra.reward, P.wallet()) : ''}
      ${extra.reward && extra.reward.ok && extra.reward.champ ? `<p class="lede small">Championship run so far: ${extra.reward.champ.round} of ${extra.reward.champ.rounds} rounds, ${(extra.reward.champ.runSP || 0).toLocaleString('en-US')} SP from races.</p>` : ''}
      <div class="tablewrap panel"><table class="res"><tr><th>POS</th><th>PILOT</th><th>SHIP</th><th>TIME</th>${race.track.sprint ? '' : '<th>BEST LAP</th>'}${extra.points ? '<th>PTS</th>' : ''}</tr>${rows}</table></div>
      <div class="actbar"><div class="row">${extra.champ ? `<button class="btn primary" data-act="champHub">${extra.reward && extra.reward.completion && extra.reward.completion.ok ? 'Championship results' : 'Championship standings'}</button>`
        : '<button class="btn primary" data-act="restart">Race again</button><button class="btn" data-act="mode" data-arg="' + race.mode + '">Change course</button>'}
        <button class="btn" data-act="menu">Main menu</button></div></div>
    </div>`, 'scrim');
  }

  pause() {
    this.show(`<div class="col center" style="width:min(420px,100%)"><h3>Paused</h3><h2>Holding pattern</h2><div class="menu">
      <button class="btn primary" data-act="resume">Resume</button><button class="btn" data-act="restart">Restart race</button>
      <button class="btn" data-act="settings" data-arg="pause">Settings</button><button class="btn" data-act="controls" data-arg="pause">Controls</button>
      <button class="btn" data-act="menu">Quit to menu</button></div></div>`, 'full');
  }

  settings(s, from) {
    const range = (k, min, max, step, label) => `<label class="setting"><span>${label}</span><input type="range" id="set-${k}" data-set="${k}" min="${min}" max="${max}" step="${step}" value="${s[k]}"></label>`;
    const opt = (k, label, opts) => `<div class="setting"><span>${label}</span>${seg('opt', opts.map(([v, l]) => [k + ':' + v, l]), k + ':' + s[k])}</div>`;
    const onoff = (k, label) => opt(k, label, [['on', 'On'], ['off', 'Off']]);
    const tabs = [['graphics', 'Graphics'], ['display', 'Display'], ['audio', 'Audio'], ['controls', 'Controls'], ['data', 'Save data']];
    let body = '';
    if (this.tab === 'graphics') body = opt('preset', 'Quality preset', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']]) + onoff('shadows', 'Shadows') + onoff('ao', 'Ambient occlusion') + onoff('volumetrics', 'Light shafts')
      + onoff('motionBlur', 'Speed blur') + onoff('grain', 'Film grain') + onoff('ca', 'Chromatic aberration') + onoff('flare', 'Lens flare') + onoff('taa', 'Temporal anti-aliasing (TAA)') + range('resScale', 0.5, 1, 0.05, 'Resolution scale') + onoff('dynRes', 'Dynamic resolution');
    else if (this.tab === 'display') body = range('fov', 60, 90, 1, 'Field of view') + range('shake', 0, 1.5, 0.05, 'Camera shake') + range('hudScale', 0.8, 1.3, 0.05, 'HUD scale')
      + onoff('reducedMotion', 'Reduced motion (no shake, blur or flashes)') + opt('cam', 'Default camera', [['chase', 'Chase'], ['far', 'Far'], ['cockpit', 'Cockpit']]) + onoff('fpsCounter', 'FPS counter');
    else if (this.tab === 'audio') body = opt('sound', 'Sound', [['on', 'On'], ['off', 'Off']]) + range('master', 0, 1, 0.05, 'Master volume') + range('music', 0, 1, 0.05, 'Music volume') + range('sfx', 0, 1, 0.05, 'Effects volume');
    else if (this.tab === 'controls') body = range('sens', 0.6, 1.4, 0.05, 'Steering sensitivity') + range('padSens', 0.6, 1.6, 0.05, 'Gamepad sensitivity') + opt('invert', 'Pitch', [['false', 'Normal'], ['true', 'Inverted']])
      + opt('handling', 'Handling', [['relaxed', 'Relaxed'], ['classic', 'Classic (V1)']]) + opt('assist', 'Steering assist', [['0', 'Off'], ['0.3', 'Low'], ['0.6', 'High']]) + opt('rumble', 'Gamepad rumble', [['on', 'On'], ['off', 'Off']]);
    else body = this.g.progress && this.g.progress.cloud
      ? `<p class="lede" style="margin:6px 0 10px">You are signed in: your career, best laps, ghosts and gameplay settings are saved to your account and follow you to other devices (Account in the main menu). Copy your best laps and ghosts out below; pasting a save goes into this device's guest career, so log out first.</p>`
      : `<p class="lede" style="margin:6px 0 10px">Best laps and ghosts are stored in this browser. Copy them out, or paste a save from Galactic Rush V1 (as the game was called then) or another browser. Pasting keeps whichever lap is faster.
      Your career (credits, Style Tokens, upgrades, cosmetics and championships) is also saved in this browser, separately, and is not part of this copy. To keep it on a server and use it on other devices, sign in under Account in the main menu.</p>`;
    if (this.tab === 'data') body += `
      <textarea class="save" id="saveText" placeholder="Paste a save here"></textarea>
      <div class="row" style="margin-top:10px"><button class="btn" data-act="saveExport">Copy my save</button><button class="btn" data-act="saveImport">Import pasted save</button></div><p class="lede" id="saveMsg" style="margin-top:6px"></p>`;
    this.show(`<div class="col center" style="width:min(680px,100%)"><h3>Settings</h3><h2>Tune the cockpit</h2>
      <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-act="tab" data-arg="${k}" aria-selected="${this.tab === k}">${l}</button>`).join('')}</div>
      <div class="panel">${body}</div><div class="row"><button class="btn primary" data-act="back" data-arg="${from}">Done</button></div></div>`, 'full', false);
    const f = this.root.querySelector('.tabs [aria-selected="true"]'); if (f) f.focus({ preventScroll: true });
  }

  controls(from) {
    this.show(`<div class="col center" style="width:min(820px,100%)"><h3>Flight manual</h3><h2>Controls</h2>
      <div class="panel keys">${CONTROLS.map(([a, k, p]) => `<div><span>${a}</span><span>${k.split(' or ').map(x => `<kbd>${x}</kbd>`).join(' ')} <kbd style="color:var(--cyan)">${p}</kbd></span></div>`).join('')}</div>
      <p class="lede">Hold Shift through a corner to slide; release after half a second for a drift boost. Fly through amber rings for a speed surge, collect cyan cells to refill boost; magenta cells add an ion bolt. Ion bolts home in on the rival ahead and stun them.</p>
      <div class="row"><button class="btn primary" data-act="back" data-arg="${from}">Done</button></div></div>`, 'full');
  }

  message(text, cls = '', dur = 1.6) {
    const d = document.createElement('div'); d.textContent = text; d.className = cls; this.msgEl.appendChild(d);
    while (this.msgEl.children.length > 3) this.msgEl.firstChild.remove();
    setTimeout(() => d.remove(), dur * 1000);
  }
  banner(text, cls = 'amber', dur = 2) {
    this.bannerEl.innerHTML = ''; const d = document.createElement('div'); d.className = 'bn ' + cls; d.textContent = text; this.bannerEl.appendChild(d);
    clearTimeout(this.bnT); this.bnT = setTimeout(() => { if (d.parentNode) d.remove(); }, dur * 1000);
  }
  clearMessages() { this.msgEl.innerHTML = ''; this.countEl.textContent = ''; this.bannerEl.innerHTML = ''; }
  count(t) { this.countEl.textContent = t; this.countEl.className = t === 'GO' ? 'go' : ''; }
}
