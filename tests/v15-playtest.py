"""Galactic Rush V15 browser playtest of the Battle Royale mode (headless Chromium, software WebGL: frame rates here mean
nothing). Runs the built game (dist/galactic-rush-v15.html, or GR_BUILD). V14's own playtest is tests/v14-playtest.py.
usage: python3 tests/v15-playtest.py [menus|fight|end|presets|pad|foundry|pelagos|all] [outdir]
  menus    title -> Battle Royale -> arena choice (Neon Spire, Foundry Trench and Pelagos; Orbital Nexus "coming soon") -> the garage
           ship -> rival level
           -> launch -> the 3-2-1 countdown with the control help -> GO; held R gives thrust, releasing it stops
  fight    shots that prove bolts and hits are clearly visible: a rival's bolt on its way to the player (trail in its
           colour), the hit on the player (burst, edge flash, hit direction), the player's bolt (lock bracket, lead
           point), the hit marker; names and hull bars over opponents, an arrow to one off screen; a bolt on a wall
  end      the player is eliminated -> spectator (watching the shooter, switching pilots) -> results; restart; a won
           round -> results with the player first; the local statistics under V15's key, no V14, V13 or V12 key written
  presets  a round at every graphics preset (low, medium, high, ultra) in all three arenas: frames drawn, no page or WebGL errors
  pad      the gamepad mapping of the mode (a standard gamepad simulated): RT thrust, A boost, X/RB fire, Y shield,
           LT brake, LB drift, left stick pitch and yaw, right stick roll, Start pause
  foundry  Foundry Trench chosen in the menu -> a round there: in the trench, over the rim deck, between the towers, low
           over the station's blocks; a ship diving at the station's deck is stopped on it; a laser gate on and off with the round's clock and
           its hit; a duel over the foundry with a hit; the map; the patrol craft drawn where it collides
  pelagos  Pelagos chosen in the menu -> a round there: low over the sea among the platforms, a habitat tower, the
           harbour, the loops; a ship diving at the sea is stopped on its surface; a bolt into the sea ends there; a duel
           with a hit; the patrol craft and the spar buoys drawn where they collide; the map"""
import sys, json, time, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galactic-rush-v15.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'all'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr15'); out.mkdir(parents=True, exist_ok=True)
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
errors, checks = [], []
def watch(page, tag):
    page.on('console', lambda m: errors.append(f'{tag}: [{m.type}] {m.text}') if m.type == 'error' and 'ERR_TUNNEL' not in m.text and 'Failed to load resource' not in m.text else None)
    page.on('pageerror', lambda e: errors.append(f'{tag}: [pageerror] {e}'))
def ready(page): page.wait_for_function('() => window.__game && window.__game.ready', timeout=600000)
def check(ok, what): checks.append((bool(ok), what)); print(('PASS ' if ok else 'FAIL ') + what, flush=True)
FRAMES = "n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })"
ST = "() => { const g = __game, b = g.br, r = b.round; return { state: g.state, scene: g.scene && g.scene.kind, t: r ? +r.time.toFixed(2) : null, rs: r && r.state, alive: r && r.alive, spectating: b.spectating, speed: r && r.player ? +r.player.ship.vel.len().toFixed(1) : null, hull: r && r.player ? +r.player.ship.hull.toFixed(0) : null } }"
def shot(page, name, frames=3):
    if frames: page.evaluate(FRAMES, frames)
    page.screenshot(path=str(out / f'{name}.png'), timeout=600000); print('shot', name, json.dumps(page.evaluate(ST)), flush=True)
def tap(page, sel):
    page.wait_for_selector(sel, state='attached', timeout=60000); page.eval_on_selector(sel, "e => { if (!e.closest('.actbar')) e.scrollIntoView({ block: 'center' }); }"); page.click(sel, force=True)
# (presets: Foundry Trench is drawn from fewer, larger meshes than Neon Spire's instanced city: a view between its towers
# takes about 30 draw calls where the city takes 100 or more)
# step the frozen round by hand (the game's clock is stopped, the effects keep running) and hand the events to the game
STEP = "(n) => { const b = __game.br, r = b.round; for (let k = 0; k < n; k++) { r.step(1 / 120, b.frozenCtrl || null); b.events(r, false); } return r.time; }"
# a duel in the open, high over the street grid: the player at P facing Q, the rival `id` at Q facing the player
STAGE = """([id, dist]) => { const g = __game, b = g.br, r = b.round, A = r.arena, me = r.player, o = r.racers[id], V = me.ship.pos.constructor;
  let P = null; for (let k = 0; k < 400 && !P; k++) { const x = A.bounds.cx + Math.cos(k) * k * 4, z = A.bounds.cz + Math.sin(k) * k * 4, y = 150 + (k % 5) * 20, d = [Math.cos(k * 0.7), 0, Math.sin(k * 0.7)];
    if (A.free(x, y, z, 20) && A.world.raycast(x, y, z, d[0], d[1], d[2], dist + 60) < 0 && A.free(x + d[0] * dist, y, z + d[2] * dist, 20)) P = [x, y, z, d]; }
  const [x, y, z, d] = P, set = (r, p, f) => { const s = r.ship; s.pos.set(...p); s.prevPos.copy(s.pos); s.vel.set(0, 0, 0); s.ang.set(0, 0, 0); s.quat.setAxisAngle(0, 1, 0, Math.atan2(f[0], f[2])); s.prevQuat.copy(s.quat); r.safe.copy(s.pos); s.invuln = 0; s.shield = 0; r.fireCd = 0; r.heat = 0; r.overheat = 0; };
  set(me, [x, y, z], d); set(o, [x + d[0] * dist, y + 2, z + d[2] * dist], [-d[0], 0, -d[2]]);
  for (const q of r.racers) if (q !== me && q !== o) { q.ship.pos.set(x - d[0] * 400 + (q.id - 3) * 60, y + 30, z - d[2] * 400); q.ship.prevPos.copy(q.ship.pos); q.ship.vel.set(0, 0, 0); q.ai = { update: () => ({ pitch: 0, yaw: 0, roll: 0, thrust: false, boost: false, brake: false, drift: false, fire: false, shield: false }) }; }
  o.ai = { update: () => ({ pitch: 0, yaw: 0, roll: 0, thrust: false, boost: false, brake: false, drift: false, fire: false, shield: false }) };
  g.timeScale = 0; b.camMode = 'chase'; g.rig.snap = true; b.seenT = 0; return [x, y, z]; }"""

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 960, 'height': 540})
    W = None
    if scenario in ('menus', 'all'):
        page = ctx.new_page(); watch(page, 'menus'); page.set_default_timeout(600000); page.goto(BUILD + '?quality=low'); ready(page)
        W = lambda cond, t=300000: page.wait_for_function(cond, timeout=t)
        W("() => __game.state === 'title'"); check('Galactic Rush V15' in page.title(), f'page title: {page.title()}')
        tap(page, '[data-act=br][data-arg=open]'); W("() => __game.state === 'brMenu'"); time.sleep(1.5)
        cards = page.evaluate("() => [...document.querySelectorAll('.brmaps .card')].map(c => [c.querySelector('.t').textContent, c.disabled])")
        check(cards[0] == ['Neon Spire', False] and cards[1] == ['Foundry Trench', False] and cards[2] == ['Pelagos', False] and all(c[1] for c in cards[3:]) and len(cards) >= 4, f'arena choice: Neon Spire, Foundry Trench and Pelagos, the other coming soon: {cards}'); shot(page, 'v15-01-arena-choice')
        tap(page, '[data-act=br][data-arg=mapOk]'); W("() => __game.state === 'ship'"); shot(page, 'v15-02-garage-ship')
        tap(page, '[data-act=shipOk]'); W("() => __game.state === 'brMenu' && !!document.querySelector('[data-arg^=\"level:\"]')")
        lv = page.evaluate("() => [...document.querySelectorAll('[data-arg^=\"level:\"]')].map(e => e.textContent)"); check(lv == ['ROOKIE', 'PRO', 'ACE', 'ELITE', 'MASTER', 'LEGEND'], f'the six levels: {lv}')
        tap(page, '[data-arg="level:ace"]'); W("() => __game.br.sel.diff === 'ace'"); shot(page, 'v15-03-rival-level')
        tap(page, '[data-act=br][data-arg=go]'); W("() => __game.state === 'brPlay'"); page.evaluate(FRAMES, 8)
        help_ = page.evaluate("() => (document.querySelector('.brhelp') || {}).textContent || ''"); check('HOLD R TO THRUST' in help_, 'the control help at the start shows the thrust key'); shot(page, 'v15-04-countdown')
        W("() => __game.br.round.state === 'fighting'", 60000); s = page.evaluate(ST); check(s['speed'] < 0.01, f'after GO, without R, the ship stays at rest ({s["speed"]} m/s)')
        page.keyboard.down('KeyR'); page.evaluate(FRAMES, 40); s1 = page.evaluate(ST); page.keyboard.up('KeyR'); check(s1['speed'] > 5, f'holding R gives thrust ({s1["speed"]} m/s)'); shot(page, 'v15-05-thrust')
        page.evaluate(FRAMES, 60); s2 = page.evaluate(ST); check(s2['speed'] < s1['speed'], f'released, it slows down ({s1["speed"]} -> {s2["speed"]} m/s)')
        page.keyboard.press('Escape'); W("() => __game.state === 'brPaused'"); ph = page.evaluate("() => document.querySelector('#ui').textContent"); check('Thrust (hold)' in ph and 'RT' in ph, 'the pause menu shows the controls with the thrust key'); shot(page, 'v15-06-pause')
        page.keyboard.press('Escape'); W("() => __game.state === 'brPlay'"); check(True, 'Esc resumes')
        page.close()
    if scenario in ('fight', 'all'):
        page = ctx.new_page(); watch(page, 'fight'); page.set_default_timeout(600000); page.goto(BUILD + '?quality=medium&skipmenu=1&mode=br&diff=pro&seed=11'); ready(page)
        W = lambda cond, t=300000: page.wait_for_function(cond, timeout=t)
        W("() => __game.state === 'brPlay'"); page.evaluate("() => { const r = __game.br.round; while (r.state === 'countdown') r.step(1 / 120, null); r.step(1/120, null); __game.br.events(r, true); }")
        page.evaluate(STAGE, [1, 150]); page.evaluate(STEP, 1); page.evaluate("() => { __game.ui.root.innerHTML = ''; }"); page.evaluate(FRAMES, 10)
        tags = page.evaluate("() => [...__game.br.sighted].map(r => r.name)"); check(len(tags) >= 1, f'opponents in sight: {tags}'); shot(page, 'v15-10-opponent-in-sight')
        # the rival fires at the player: the bolt on its way, then the hit
        page.evaluate("() => { const r = __game.br.round; r.fire(r.racers[1]); __game.br.events(r, false); }"); page.evaluate(STEP, 12); page.evaluate(FRAMES, 1); shot(page, 'v15-11-incoming-bolt', 0)
        page.evaluate("() => { const r = __game.br.round, me = r.player; let k = 0; while (me.ship.hull === me.hull0 && k++ < 200) { r.step(1 / 120, null); __game.br.events(r, false); } return me.ship.hull; }")
        page.evaluate(FRAMES, 1); h = page.evaluate(ST)['hull']; check(h < 100, f'the bolt hits the player (hull {h})'); shot(page, 'v15-12-hit-on-player', 0)
        hud = page.evaluate("() => ({ dmg: __game.br.hud.dmg.length, msg: document.querySelector('#msg').textContent })"); check(hud['dmg'] > 0, f'the hit shows where it came from ({hud})')
        # the player fires at the rival: lock bracket and lead point, the bolt, the hit marker
        page.evaluate("() => { const r = __game.br.round; r.player.fireCd = 0; r.player.ship.stun = 0; }"); page.evaluate(FRAMES, 4); shot(page, 'v15-13-lock-and-lead')
        page.evaluate("() => { const r = __game.br.round; r.fire(r.player); __game.br.events(r, false); }"); page.evaluate(STEP, 10); page.evaluate(FRAMES, 1); shot(page, 'v15-14-player-bolt', 0)
        page.evaluate("() => { const r = __game.br.round, o = r.racers[1]; let k = 0; while (o.ship.hull === o.hull0 && k++ < 200) { r.step(1 / 120, null); __game.br.events(r, false); } }")
        page.evaluate(FRAMES, 1); hm = page.evaluate("() => __game.br.hud.hitT > 0"); check(hm, 'the hit marker shows'); shot(page, 'v15-15-hit-marker', 0)
        # a bolt on a wall
        page.evaluate("""() => { const g = __game, r = g.br.round, A = r.arena, me = r.player, s = me.ship; for (const I of A.buildings) { if (I.y1 < 60 || I.x0 < A.bounds.minX + 150 || I.x1 > A.bounds.maxX - 150) continue;
          const y = Math.min(I.y1 - 20, 40), p = [I.x1 + 45, y, (I.z0 + I.z1) / 2]; if (!A.free(p[0], p[1], p[2], 6) || A.world.raycast(p[0], p[1], p[2], -1, 0, 0, 60) < 0) continue;
          s.pos.set(...p); s.prevPos.copy(s.pos); s.quat.setAxisAngle(0, 1, 0, -Math.PI / 2); s.prevQuat.copy(s.quat); s.vel.set(0, 0, 0); me.safe.copy(s.pos); g.rig.snap = true; break; }
          me.fireCd = 0; me.overheat = 0; s.stun = 0; r.fire(me); g.br.events(r, false); }""")
        page.evaluate(STEP, 4); page.evaluate(FRAMES, 1); shot(page, 'v15-16-bolt-in-flight', 0); page.evaluate(STEP, 6); page.evaluate(FRAMES, 1); shot(page, 'v15-17-bolt-on-wall', 0)
        page.close()
    if scenario in ('end', 'all'):
        page = ctx.new_page(); watch(page, 'end'); page.set_default_timeout(600000); page.goto(BUILD + '?quality=low&skipmenu=1&mode=br&diff=rookie&seed=3'); ready(page)
        W = lambda cond, t=300000: page.wait_for_function(cond, timeout=t)
        W("() => __game.state === 'brPlay'"); page.evaluate("() => localStorage.removeItem('galactic-rush.v15.br')")
        page.evaluate("() => { const r = __game.br.round; while (r.state === 'countdown') r.step(1 / 120, null); for (let k = 0; k < 120 * 4; k++) r.step(1 / 120, null); __game.br.events(r, true); r.hurt(r.player, r.racers[2], 1000, 'bolt'); r.step(1 / 120, null); __game.br.events(r, false); }")
        page.evaluate(FRAMES, 10); s = page.evaluate(ST); foc = page.evaluate("() => __game.br.focus && __game.br.focus.name")
        check(s['spectating'] and foc == 'MARA QUELL', f'eliminated: spectating the shooter ({foc})'); shot(page, 'v15-20-spectator')
        page.keyboard.press('ArrowRight'); page.evaluate(FRAMES, 4); foc2 = page.evaluate("() => __game.br.focus && __game.br.focus.name"); check(foc2 != foc, f'→ watches another pilot ({foc2})')
        tap(page, '.brspec [data-arg=results]'); W("() => __game.state === 'brResults'")
        rows = page.evaluate("() => [...document.querySelectorAll('#ui table.res tr')].slice(1).map(tr => [...tr.children].map(td => td.textContent))")
        check(len(rows) == 6 and [r[0] for r in rows] == ['1', '2', '3', '4', '5', '6'] and rows[5][1] == 'YOU', f'results: six places, the player last: {[r[:2] for r in rows]}')
        hdr = page.evaluate("() => [...document.querySelectorAll('#ui table.res th')].map(t => t.textContent)"); check(all(k in hdr for k in ['KILLS', 'DAMAGE DEALT', 'TAKEN', 'HITS / SHOTS', 'SURVIVED']), f'results columns: {hdr}'); shot(page, 'v15-21-results-out')
        st = page.evaluate("() => JSON.parse(localStorage.getItem('galactic-rush.v15.br'))"); check(st['rounds'] == 1 and st['best'] == 6, f'local statistics under galactic-rush.v15.br: {st}')
        tap(page, '#ui [data-arg=restart]'); W("() => __game.state === 'brPlay' && __game.br.round.state === 'countdown'"); check(True, 'Fly again starts a new round with the countdown')
        page.evaluate("() => { const r = __game.br.round; while (r.state === 'countdown') r.step(1 / 120, null); for (const o of r.racers) if (!o.isPlayer) { r.hurt(o, r.player, 1000, 'bolt'); r.step(1 / 120, null); __game.br.events(r, false); } }")
        W("() => __game.state === 'brResults'", 60000); rows = page.evaluate("() => [...document.querySelectorAll('#ui table.res tr')].slice(1).map(tr => [...tr.children].map(td => td.textContent))")
        head = page.evaluate("() => document.querySelector('#ui h2').textContent"); check(head == 'Victory' and rows[0][1] == 'YOU' and rows[0][3] == '5', f'a won round: {head}, {rows[0][:4]}'); shot(page, 'v15-22-results-win')
        st = page.evaluate("() => JSON.parse(localStorage.getItem('galactic-rush.v15.br'))"); check(st['wins'] == 1 and st['best'] == 1 and st['kills'] == 5, f'statistics after the win: {st}')
        keys = page.evaluate("() => Object.keys(localStorage).filter(k => k.startsWith('galactic-rush'))"); check(not any(k in keys for k in ['galactic-rush.v12', 'galactic-rush.profile.v12', 'galactic-rush.v13', 'galactic-rush.profile.v13', 'galactic-rush.v13.br', 'galactic-rush.v14', 'galactic-rush.profile.v14', 'galactic-rush.v14.br']), f'no V14, V13 or V12 key written: {keys}')
        tap(page, '#ui [data-act=br][data-arg=menu]'); W("() => __game.state === 'title'"); check(page.evaluate("() => document.getElementById('brhud').hidden"), 'back on the title, the HUD of the mode is gone')
        page.close()
    if scenario in ('presets', 'all'):
        for arena, q in [(a, q) for a in ['spire', 'foundry', 'pelagos'] for q in ['low', 'medium', 'high', 'ultra']]:
            page = ctx.new_page(); watch(page, f'preset-{arena}-{q}'); page.set_default_timeout(900000); n0 = len(errors)
            page.goto(BUILD + f'?quality={q}&skipmenu=1&mode=br&arena={arena}&diff=elite&autotest=1&seed=21'); ready(page)
            page.wait_for_function("() => __game.state === 'brPlay'", timeout=300000)
            page.evaluate("() => { const r = __game.br.round; while (r.state === 'countdown') r.step(1 / 120, null); for (let k = 0; k < 120 * 25; k++) r.step(1 / 120, null); __game.br.events(r, true); }")
            page.evaluate(FRAMES, 12); glerr = page.evaluate("() => __game.gfx.gl.getError()")
            draws = page.evaluate("() => __game.gfx.stats.draws"); name = page.evaluate("() => __game.br.round.arena.name"); check(draws > (50 if arena == 'spire' else 15) and glerr == 0 and len(errors) == n0, f'{name}, {q}: drawn ({draws} draws), WebGL error {glerr}, page errors {len(errors) - n0}'); shot(page, f'v15-30-preset-{arena}-{q}')
            page.close()
    if scenario in ('pad', 'all'):
        page = ctx.new_page(); watch(page, 'pad'); page.set_default_timeout(600000)
        page.add_init_script("""(() => { const pad = { id: 'Simulated standard gamepad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
          window.__pad = pad; navigator.getGamepads = () => [pad]; })()""")
        page.goto(BUILD + '?quality=low&skipmenu=1&mode=br&diff=pro&seed=4'); ready(page); page.wait_for_function("() => __game.state === 'brPlay'", timeout=300000)
        CT = """([btn, ax]) => { const p = window.__pad; p.buttons.forEach(b => { b.pressed = false; b.value = 0; }); p.axes = [0, 0, 0, 0]; for (const i of btn) { p.buttons[i].pressed = true; p.buttons[i].value = 1; } ax.forEach(([i, v]) => { p.axes[i] = v; });
          const I = __game.input; I.pollPad(); const c = __game.br.controls(1 / 60); I.endFrame(); return c; }"""
        tests = [([7], [], 'thrust', True, 'RT: thrust'), ([0], [], 'boost', True, 'A: boost'), ([7], [], 'boost', False, 'RT is not boost in this mode'), ([2], [], 'fire', True, 'X: fire (held)'), ([5], [], 'fire', True, 'RB: fire (held)'),
                 ([3], [], 'shield', True, 'Y: shield'), ([6], [], 'brake', True, 'LT: brake'), ([4], [], 'drift', True, 'LB: drift')]
        page.evaluate(CT, [[], []])
        for btn, ax, k, want, label in tests:
            c = page.evaluate(CT, [btn, ax]); page.evaluate(CT, [[], []]); check(bool(c[k]) == want, f'gamepad {label} ({k} = {c[k]})')
        c = page.evaluate(CT, [[], [[0, 1], [1, -1], [2, 1]]]); check(c['yaw'] > 0.5 and c['pitch'] > 0.5 and c['roll'] > 0.5, f'gamepad sticks: yaw {c["yaw"]:.2f}, pitch {c["pitch"]:.2f}, roll {c["roll"]:.2f}')
        page.evaluate("() => { const p = window.__pad; p.buttons.forEach(b => { b.pressed = false; b.value = 0; }); }"); page.evaluate(FRAMES, 2)
        page.evaluate("() => { window.__pad.buttons[9].pressed = true; window.__pad.buttons[9].value = 1; }"); page.evaluate(FRAMES, 3)
        page.evaluate("() => { window.__pad.buttons[9].pressed = false; window.__pad.buttons[9].value = 0; }"); page.evaluate(FRAMES, 3)
        check(page.evaluate("() => __game.state") == 'brPaused', 'Start pauses the round')
        page.close()
    if scenario in ('foundry', 'all'):
        page = ctx.new_page(); watch(page, 'foundry'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=medium'); ready(page)
        W = lambda cond, t=600000: page.wait_for_function(cond, timeout=t)
        W("() => __game.state === 'title'"); tap(page, '[data-act=br][data-arg=open]'); W("() => __game.state === 'brMenu'")
        tap(page, '[data-act=br][data-arg="map:foundry"]'); W("() => __game.br.sel.arena === 'foundry'"); page.evaluate(FRAMES, 6); shot(page, 'v15-40-foundry-chosen')
        tap(page, '[data-act=br][data-arg=mapOk]'); W("() => __game.state === 'ship'"); tap(page, '[data-act=shipOk]'); W("() => __game.state === 'brMenu' && !!document.querySelector('[data-arg^=\"level:\"]')")
        h3 = page.evaluate("() => document.querySelector('#ui h3').textContent"); check('Foundry Trench' in h3, f'the level screen names the arena: {h3}')
        tap(page, '[data-arg="level:pro"]'); tap(page, '[data-act=br][data-arg=go]'); W("() => __game.state === 'brPlay'")
        nm = page.evaluate("() => __game.br.round.arena.name"); check(nm == 'Foundry Trench', f'the round is on {nm}')
        W("() => __game.br.round.state === 'fighting'", 120000); page.keyboard.down('KeyR'); page.evaluate(FRAMES, 40); s1 = page.evaluate(ST); page.keyboard.up('KeyR'); check(s1['speed'] > 5, f'R gives thrust here too ({s1["speed"]} m/s)')
        page.evaluate("() => { __game.timeScale = 0; for (const o of __game.br.round.racers) if (!o.isPlayer) o.ai = { update: () => ({ pitch: 0, yaw: 0, roll: 0, thrust: false, boost: false, brake: false, drift: false, fire: false, shield: false }) }; }")
        PUT = """([x, y, z, yaw, pitch, vy]) => { const g = __game, r = g.br.round, me = r.player, s = me.ship, Q = s.quat.constructor; s.pos.set(x, y, z); s.prevPos.copy(s.pos); s.vel.set(0, vy || 0, 0); s.ang.set(0, 0, 0); s.invuln = 0; s.shield = 0;
          s.quat.copy(new Q().setAxisAngle(0, 1, 0, yaw)).multiply(new Q().setAxisAngle(1, 0, 0, pitch)); s.prevQuat.copy(s.quat); me.safe.copy(s.pos); g.rig.snap = true; g.br.camMode = 'chase'; return r.arena.inTrench(x, y, z); }"""
        # in the trench
        tr = page.evaluate(PUT, [-380, -5, 960, 3.14, 0, 0]); page.evaluate(STEP, 1); check(tr, 'a place in the trench'); shot(page, 'v15-41-in-the-trench', 6)
        # over the rim deck and among the towers
        page.evaluate(PUT, [-560, 70, 800, 1.57, 0.45, 0]); page.evaluate(STEP, 1); shot(page, 'v15-42-over-the-trench', 6)
        page.evaluate(PUT, [-900, 150, 200, 2.4, 0, 0]); page.evaluate(STEP, 1); shot(page, 'v15-43-towers', 6)
        # low over the station's blocks, and a dive at its deck: the ship is stopped on the deck's surface
        vp = page.evaluate("() => { const A = __game.br.round.arena; for (let k = 0; k < 4000; k++) { const x = A.bounds.minX + 100 + (k * 37 % 1800), z = A.bounds.minZ + 100 + (k * 61 % 1800); if (A.deckAt(x, z) === 0 && A.free(x, 60, z, 40)) return [x, 60, z]; } }")
        page.evaluate(PUT, [vp[0], 45, vp[2], 0.6, 0.12, 0]); page.evaluate(STEP, 1); shot(page, 'v15-44-blocks', 6)
        page.evaluate(PUT, [vp[0], vp[1], vp[2], 0.6, 0.5, -120]); page.evaluate(STEP, 120)
        st = page.evaluate("() => { const r = __game.br.round, s = r.player.ship, A = r.arena; return { y: s.pos.y, deck: 17 + s.def.radius, ray: A.world.raycast(s.pos.x, s.pos.y, s.pos.z, 0, -1, 0, 10) }; }")
        check(st['y'] >= st['deck'] - 0.3 and st['ray'] >= 0, f'a dive at the deck ends on its surface (y {st["y"]:.2f}, the deck at {st["deck"]:.2f} under the ship\'s centre)')
        # a laser gate: on and off with the round's clock, and its hit (thrust held: without it the ship would slow to a
        # stop before the gate, 48 m on)
        L = page.evaluate("() => { const A = __game.br.round.arena, L = A.lasers[0]; return { i: L.i, side: L.side, w: L.w, h: L.h, period: L.period, on: L.on, phase: L.phase }; }")
        page.evaluate("""(L) => { const r = __game.br.round, t = r.arena.track, me = r.player, s = me.ship; const T = Math.ceil((r.time + L.phase) / L.period) * L.period - L.phase + 0.3; while (r.time < T) { r.step(1 / 120, null); __game.br.events(r, false); }
          const x = L.side === 'L' ? -L.w / 2 : L.side === 'R' ? L.w / 2 : 0, y = L.side === 'T' ? L.h / 2 : L.side === 'B' ? -L.h / 2 : 0, a = t.pointAt(L.i - 12, x, y), q = t.pointAt(L.i, x, y);
          s.pos.copy(a); s.prevPos.copy(a); s.vel.subVectors(q, a).normalize().scale(90); s.quat.setAxisAngle(0, 1, 0, Math.atan2(q.x - a.x, q.z - a.z)); s.prevQuat.copy(s.quat); s.ang.set(0, 0, 0); s.invuln = 0; s.shield = 0; me.safe.copy(a); __game.rig.snap = true; }""", L)
        page.evaluate(STEP, 1); vis = page.evaluate("() => __game.br.view.gates[0].b.visible"); check(vis, 'the laser gate is drawn while it is on'); shot(page, 'v15-45-laser-gate-on', 6)
        hb = page.evaluate("() => __game.br.round.player.ship.hull")
        hit = page.evaluate("() => { const b = __game.br, r = b.round, c = { pitch: 0, yaw: 0, roll: 0, thrust: true, boost: false, brake: false, drift: false, fire: false, shield: false }; let hit = false; for (let k = 0; k < 120 && !hit; k++) { r.step(1 / 120, c); hit = r.events.some(e => e.type === 'laserHit'); b.events(r, false); } return { hit, hull: r.player.ship.hull }; }")
        check(hit['hit'] and abs(hb - hit['hull'] - 16) < 0.01, f'flying through the gate\'s half while it is on costs 16 hull ({hb:.0f} -> {hit["hull"]:.0f})'); shot(page, 'v15-46-laser-hit', 2)
        off = page.evaluate("(L) => { const r = __game.br.round, A = r.arena; const T = Math.ceil((r.time + L.phase) / L.period) * L.period - L.phase + L.on + 0.3; while (r.time < T) { r.step(1 / 120, null); __game.br.events(r, false); } return A.laserOn(A.lasers[0], r.time); }", L)
        page.evaluate(FRAMES, 2); vis2 = page.evaluate("() => __game.br.view.gates[0].b.visible"); check(not off and not vis2, 'and it goes off with the clock')
        # a duel over the foundry: the rival's bolt hits the player
        page.evaluate(STAGE, [1, 150]); page.evaluate(STEP, 1); page.evaluate("() => { const r = __game.br.round; r.fire(r.racers[1]); __game.br.events(r, false); }")
        hd = page.evaluate("() => { const r = __game.br.round, me = r.player, h0 = me.ship.hull; let k = 0; while (me.ship.hull === h0 && k++ < 200) { r.step(1 / 120, null); __game.br.events(r, false); } return [h0, me.ship.hull]; }")
        check(hd[1] < hd[0], f'a bolt hits over the foundry ({hd[0]:.0f} -> {hd[1]:.0f})'); shot(page, 'v15-47-duel-hit', 1)
        # the patrol craft is drawn where it collides
        pc = page.evaluate("() => { const r = __game.br.round, A = r.arena, f = A.flyers.find(x => x.name === 'patrol'), p = A.flyerPose(f, r.time).clone(); __game.br.view.update(0, 0, r, __game.fx, __game.rig.cam); const it = __game.br.view.base.find(i => i.br === 20 && i.pos); return it ? it.pos.dist(p) : -1; }")
        check(0 <= pc < 1e-6, f'the patrol craft is drawn where it collides ({pc} m apart)')
        mp = page.evaluate("() => { const c = __game.br.hud.mapBase; return c ? [c.arena, c.width] : null; }"); check(mp and mp[0] == 'foundry', f'the map is the Foundry Trench map ({mp})')
        page.close()
    if scenario in ('pelagos', 'all'):
        page = ctx.new_page(); watch(page, 'pelagos'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=medium'); ready(page)
        W = lambda cond, t=600000: page.wait_for_function(cond, timeout=t)
        W("() => __game.state === 'title'"); tap(page, '[data-act=br][data-arg=open]'); W("() => __game.state === 'brMenu'")
        tap(page, '[data-act=br][data-arg="map:pelagos"]'); W("() => __game.br.sel.arena === 'pelagos'"); page.evaluate(FRAMES, 6); shot(page, 'v15-50-pelagos-chosen')
        tap(page, '[data-act=br][data-arg=mapOk]'); W("() => __game.state === 'ship'"); tap(page, '[data-act=shipOk]'); W("() => __game.state === 'brMenu' && !!document.querySelector('[data-arg^=\"level:\"]')")
        h3 = page.evaluate("() => document.querySelector('#ui h3').textContent"); check('Pelagos' in h3, f'the level screen names the arena: {h3}')
        tap(page, '[data-arg="level:pro"]'); tap(page, '[data-act=br][data-arg=go]'); W("() => __game.state === 'brPlay'")
        nm = page.evaluate("() => __game.br.round.arena.name"); check(nm == 'Pelagos', f'the round is on {nm}')
        W("() => __game.br.round.state === 'fighting'", 120000); page.keyboard.down('KeyR'); page.evaluate(FRAMES, 40); s1 = page.evaluate(ST); page.keyboard.up('KeyR'); check(s1['speed'] > 5, f'R gives thrust here too ({s1["speed"]} m/s)')
        page.evaluate("() => { __game.timeScale = 0; for (const o of __game.br.round.racers) if (!o.isPlayer) o.ai = { update: () => ({ pitch: 0, yaw: 0, roll: 0, thrust: false, boost: false, brake: false, drift: false, fire: false, shield: false }) }; }")
        PUT = """([x, y, z, yaw, pitch, vy]) => { const g = __game, r = g.br.round, me = r.player, s = me.ship, Q = s.quat.constructor; s.pos.set(x, y, z); s.prevPos.copy(s.pos); s.vel.set(0, vy || 0, 0); s.ang.set(0, 0, 0); s.invuln = 0; s.shield = 0;
          s.quat.copy(new Q().setAxisAngle(0, 1, 0, yaw)).multiply(new Q().setAxisAngle(1, 0, 0, pitch)); s.prevQuat.copy(s.quat); me.safe.copy(s.pos); g.rig.snap = true; g.br.camMode = 'chase'; return true; }"""
        # a view toward a shape of the ocean world (kind: deck, round, ship): from `off` metres away at height y, looking at it
        TOWARD = """([kind, minD, off, y, nth]) => { const A = __game.br.round.arena, b = A.bounds; let n = 0;
          for (const s of A.play.shapes) { if (s.kind !== kind || (s.d || 0) < minD || s.x < b.minX + 200 || s.x > b.maxX - 200 || s.z < b.minZ + 200 || s.z > b.maxZ - 200) continue;
            for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283, x = s.x + Math.cos(a) * off, z = s.z + Math.sin(a) * off; if (!A.free(x, y, z, 12) || !A.inField(x, y, z, 5) || x < b.minX + 60 || x > b.maxX - 60 || z < b.minZ + 60 || z > b.maxZ - 60) continue; { const dx = s.x - x, dz = s.z - z, l = Math.hypot(dx, dz), h = A.world.raycast(x, y, z, dx / l, 0, dz / l, l); if (h >= 0 && h < l - 70) continue; } /* nothing much nearer in the way */ if (n++ < nth) break; return [x, y, z, Math.atan2(s.x - x, s.z - z)]; } } return null; }"""
        v = page.evaluate(TOWARD, ['deck', 30, 140, 26, 2]); page.evaluate(PUT, [v[0], v[1], v[2], v[3], 0.05, 0]); page.evaluate(STEP, 1); check(v, 'low over the sea, toward a platform'); shot(page, 'v15-51-platforms', 6)
        v = page.evaluate(TOWARD, ['round', 0, 110, 70, 1]); page.evaluate(PUT, [v[0], v[1], v[2], v[3], -0.15, 0]); page.evaluate(STEP, 1); shot(page, 'v15-52-towers', 6)
        v = page.evaluate(TOWARD, ['deck', 160, 230, 60, 0]); page.evaluate(PUT, [v[0], v[1], v[2], v[3], 0.12, 0]); page.evaluate(STEP, 1); shot(page, 'v15-53-harbour', 6)
        lp = page.evaluate("() => { const A = __game.br.round.arena, t = A.track, L = t.loops[0]; let iT = L.i0; for (let i = L.i0; i <= L.i1; i++) if (t.pos[i].y > t.pos[iT].y) iT = i; const p = t.pos[iT]; for (let k = 0; k < 36; k++) { const a = k / 36 * 6.283, x = p.x + Math.cos(a) * 320, z = p.z + Math.sin(a) * 320; if (A.free(x, 180, z, 20)) return [x, 180, z, Math.atan2(p.x - x, p.z - z)]; } }")
        page.evaluate(PUT, [lp[0], lp[1], lp[2], lp[3], -0.25, 0]); page.evaluate(STEP, 1); shot(page, 'v15-54-loop', 6)
        # a dive at the sea: the ship is stopped on its surface
        vp = page.evaluate("() => { const A = __game.br.round.arena, b = A.bounds; for (let k = 0; k < 4000; k++) { const x = b.minX + 100 + (k * 37 % 1800), z = b.minZ + 100 + (k * 61 % 1800); if (A.free(x, 40, z, 40) && A.world.raycast(x, 40, z, 0, -1, 0, 60) < 0) return [x, 40, z]; } return null; }")
        page.evaluate(PUT, [vp[0], vp[1], vp[2], 0.6, 0.5, -120]); page.evaluate(STEP, 120)
        st = page.evaluate("() => { const r = __game.br.round, s = r.player.ship, A = r.arena; return { bottom: s.pos.y - s.def.radius, sea: A.seaY(s.pos.x, s.pos.z, r.time) }; }")
        check(abs(st['bottom'] - st['sea']) < 0.3, f'a dive at the sea ends on the swell (the ship\'s bottom at {st["bottom"]:.2f}, the swell under it at {st["sea"]:.2f})'); shot(page, 'v15-55-on-the-sea', 4)
        # the sea is drawn on the round's clock, so the swell the ship rests on is the one on screen
        ut = page.evaluate("() => { const b = __game.br; b.view.update(0, 0, b.round, __game.fx, __game.rig.cam); const it = b.view.base.find(i => i.prog === 'v9ocean'); return it ? [it.uniforms.uTime, b.round.time] : null; }")
        check(ut and abs(ut[0] - ut[1]) < 1e-9, f'the ocean is drawn on the round\'s clock ({ut})')
        # a bolt fired down into the sea ends there, with a splash
        page.evaluate(PUT, [vp[0], 30, vp[2], 0.6, 0.6, 0]); page.evaluate(STEP, 1)
        be = page.evaluate("() => { const b = __game.br, r = b.round; r.player.fireCd = 0; r.player.heat = 0; r.fire(r.player); let e = null; for (let k = 0; k < 240 && !e; k++) { r.step(1 / 120, null); e = r.events.find(x => x.type === 'boltEnd'); b.events(r, false); } return e ? { y: e.pos.y, sea: r.arena.seaY(e.pos.x, e.pos.z, r.time), solid: !!e.solid, edge: !!e.edge } : null; }")
        check(be and be['solid'] and not be['edge'] and abs(be['y'] - be['sea']) < 0.05, f'a bolt into the sea ends on the swell ({be})'); shot(page, 'v15-56-splash', 2)
        # a duel over the sea: the rival's bolt hits the player
        page.evaluate(STAGE, [1, 150]); page.evaluate(STEP, 1); page.evaluate("() => { const r = __game.br.round; r.fire(r.racers[1]); __game.br.events(r, false); }")
        hd = page.evaluate("() => { const r = __game.br.round, me = r.player, h0 = me.ship.hull; let k = 0; while (me.ship.hull === h0 && k++ < 200) { r.step(1 / 120, null); __game.br.events(r, false); } return [h0, me.ship.hull]; }")
        check(hd[1] < hd[0], f'a bolt hits over the sea ({hd[0]:.0f} -> {hd[1]:.0f})'); shot(page, 'v15-57-duel-hit', 1)
        # the patrol craft in the field and the spar buoys are drawn where they collide
        pc = page.evaluate("() => { const r = __game.br.round, A = r.arena, f = A.flyers[0], p = A.flyerPose(f, r.time).clone(); __game.br.view.update(0, 0, r, __game.fx, __game.rig.cam); const it = __game.br.view.base.find(i => i.br === 20 && i.pos && Math.abs(i.pos.y - p.y) < 1); return it ? it.pos.dist(p) : -1; }")
        check(0 <= pc < 1e-6, f'the patrol craft is drawn where it collides ({pc} m apart)')
        bu = page.evaluate("() => { const r = __game.br.round, A = r.arena, V = r.player.ship.pos.constructor, Q = r.player.ship.quat.constructor; __game.br.view.update(0, 0, r, __game.fx, __game.rig.cam); let worst = 0, n = 0; A.pcap.moving.forEach((m, k) => { if (m.kind !== 'bob') return; const P = new V(), q = new Q(); A.caps[k].pose(r.time, P, q); const it = __game.br.view.base.find(i => i.br === 30 && i.mesh === __game.br.view.base.find(j => j === i).mesh && i.pos && Math.abs(i.pos.x - P.x) < 1e-6 && Math.abs(i.pos.y - P.y) < 1e-6); n++; if (!it) worst = 1e9; }); return [n, worst]; }")
        check(bu[0] >= 1 and bu[1] < 1e-6, f'the spar buoys are drawn where they collide ({bu[0]} buoys)')
        mp = page.evaluate("() => { const c = __game.br.hud.mapBase; return c ? [c.arena, c.width] : null; }"); check(mp and mp[0] == 'pelagos', f'the map is the Pelagos map ({mp})')
        page.close()
    b.close()
print('\n'.join(errors[:30]) or 'no page errors', flush=True)
bad = [w for ok, w in checks if not ok]
print(f'{len(checks) - len(bad)} of {len(checks)} checks passed' + (': FAILED ' + '; '.join(bad) if bad else ''), flush=True)
sys.exit(1 if bad or errors else 0)
