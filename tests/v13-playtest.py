"""Galactic Rush V13 browser playtest of the Battle Royale mode (headless Chromium, software WebGL: frame rates here mean
nothing). Runs the built game (dist/galactic-rush-v13.html, or GR_BUILD).
usage: python3 tests/v13-playtest.py [menus|fight|end|presets|pad|all] [outdir]
  menus    title -> Battle Royale -> arena choice (Neon Spire, the others "coming soon") -> the garage ship -> rival level
           -> launch -> the 3-2-1 countdown with the control help -> GO; held R gives thrust, releasing it stops
  fight    shots that prove bolts and hits are clearly visible: a rival's bolt on its way to the player (trail in its
           colour), the hit on the player (burst, edge flash, hit direction), the player's bolt (lock bracket, lead
           point), the hit marker; names and hull bars over opponents, an arrow to one off screen; a bolt on a wall
  end      the player is eliminated -> spectator (watching the shooter, switching pilots) -> results; restart; a won
           round -> results with the player first; the local statistics under V13's key
  presets  a round at every graphics preset (low, medium, high, ultra): frames drawn, no page or WebGL errors
  pad      the gamepad mapping of the mode (a standard gamepad simulated): RT thrust, A boost, X/RB fire, Y shield,
           LT brake, LB drift, left stick pitch and yaw, right stick roll, Start pause"""
import sys, json, time, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galactic-rush-v13.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'all'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr13'); out.mkdir(parents=True, exist_ok=True)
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
        W("() => __game.state === 'title'"); check('Galactic Rush V13' in page.title(), f'page title: {page.title()}')
        tap(page, '[data-act=br][data-arg=open]'); W("() => __game.state === 'brMenu'"); time.sleep(1.5)
        cards = page.evaluate("() => [...document.querySelectorAll('.brmaps .card')].map(c => [c.querySelector('.t').textContent, c.disabled])")
        check(cards[0] == ['Neon Spire', False] and all(c[1] for c in cards[1:]) and len(cards) >= 3, f'arena choice: Neon Spire, the others coming soon: {cards}'); shot(page, 'v13-01-arena-choice')
        tap(page, '[data-act=br][data-arg=mapOk]'); W("() => __game.state === 'ship'"); shot(page, 'v13-02-garage-ship')
        tap(page, '[data-act=shipOk]'); W("() => __game.state === 'brMenu' && !!document.querySelector('[data-arg^=\"level:\"]')")
        lv = page.evaluate("() => [...document.querySelectorAll('[data-arg^=\"level:\"]')].map(e => e.textContent)"); check(lv == ['ROOKIE', 'PRO', 'ACE', 'ELITE', 'MASTER', 'LEGEND'], f'the six levels: {lv}')
        tap(page, '[data-arg="level:ace"]'); W("() => __game.br.sel.diff === 'ace'"); shot(page, 'v13-03-rival-level')
        tap(page, '[data-act=br][data-arg=go]'); W("() => __game.state === 'brPlay'"); page.evaluate(FRAMES, 8)
        help_ = page.evaluate("() => (document.querySelector('.brhelp') || {}).textContent || ''"); check('HOLD R TO THRUST' in help_, 'the control help at the start shows the thrust key'); shot(page, 'v13-04-countdown')
        W("() => __game.br.round.state === 'fighting'", 60000); s = page.evaluate(ST); check(s['speed'] < 0.01, f'after GO, without R, the ship stays at rest ({s["speed"]} m/s)')
        page.keyboard.down('KeyR'); page.evaluate(FRAMES, 40); s1 = page.evaluate(ST); page.keyboard.up('KeyR'); check(s1['speed'] > 5, f'holding R gives thrust ({s1["speed"]} m/s)'); shot(page, 'v13-05-thrust')
        page.evaluate(FRAMES, 60); s2 = page.evaluate(ST); check(s2['speed'] < s1['speed'], f'released, it slows down ({s1["speed"]} -> {s2["speed"]} m/s)')
        page.keyboard.press('Escape'); W("() => __game.state === 'brPaused'"); ph = page.evaluate("() => document.querySelector('#ui').textContent"); check('Thrust (hold)' in ph and 'RT' in ph, 'the pause menu shows the controls with the thrust key'); shot(page, 'v13-06-pause')
        page.keyboard.press('Escape'); W("() => __game.state === 'brPlay'"); check(True, 'Esc resumes')
        page.close()
    if scenario in ('fight', 'all'):
        page = ctx.new_page(); watch(page, 'fight'); page.set_default_timeout(600000); page.goto(BUILD + '?quality=medium&skipmenu=1&mode=br&diff=pro&seed=11'); ready(page)
        W = lambda cond, t=300000: page.wait_for_function(cond, timeout=t)
        W("() => __game.state === 'brPlay'"); page.evaluate("() => { const r = __game.br.round; while (r.state === 'countdown') r.step(1 / 120, null); r.step(1/120, null); __game.br.events(r, true); }")
        page.evaluate(STAGE, [1, 150]); page.evaluate(STEP, 1); page.evaluate("() => { __game.ui.root.innerHTML = ''; }"); page.evaluate(FRAMES, 10)
        tags = page.evaluate("() => [...__game.br.sighted].map(r => r.name)"); check(len(tags) >= 1, f'opponents in sight: {tags}'); shot(page, 'v13-10-opponent-in-sight')
        # the rival fires at the player: the bolt on its way, then the hit
        page.evaluate("() => { const r = __game.br.round; r.fire(r.racers[1]); __game.br.events(r, false); }"); page.evaluate(STEP, 12); page.evaluate(FRAMES, 1); shot(page, 'v13-11-incoming-bolt', 0)
        page.evaluate("() => { const r = __game.br.round, me = r.player; let k = 0; while (me.ship.hull === me.hull0 && k++ < 200) { r.step(1 / 120, null); __game.br.events(r, false); } return me.ship.hull; }")
        page.evaluate(FRAMES, 1); h = page.evaluate(ST)['hull']; check(h < 100, f'the bolt hits the player (hull {h})'); shot(page, 'v13-12-hit-on-player', 0)
        hud = page.evaluate("() => ({ dmg: __game.br.hud.dmg.length, msg: document.querySelector('#msg').textContent })"); check(hud['dmg'] > 0, f'the hit shows where it came from ({hud})')
        # the player fires at the rival: lock bracket and lead point, the bolt, the hit marker
        page.evaluate("() => { const r = __game.br.round; r.player.fireCd = 0; r.player.ship.stun = 0; }"); page.evaluate(FRAMES, 4); shot(page, 'v13-13-lock-and-lead')
        page.evaluate("() => { const r = __game.br.round; r.fire(r.player); __game.br.events(r, false); }"); page.evaluate(STEP, 10); page.evaluate(FRAMES, 1); shot(page, 'v13-14-player-bolt', 0)
        page.evaluate("() => { const r = __game.br.round, o = r.racers[1]; let k = 0; while (o.ship.hull === o.hull0 && k++ < 200) { r.step(1 / 120, null); __game.br.events(r, false); } }")
        page.evaluate(FRAMES, 1); hm = page.evaluate("() => __game.br.hud.hitT > 0"); check(hm, 'the hit marker shows'); shot(page, 'v13-15-hit-marker', 0)
        # a bolt on a wall
        page.evaluate("""() => { const g = __game, r = g.br.round, A = r.arena, me = r.player, s = me.ship; for (const I of A.buildings) { if (I.y1 < 60 || I.x0 < A.bounds.minX + 150 || I.x1 > A.bounds.maxX - 150) continue;
          const y = Math.min(I.y1 - 20, 40), p = [I.x1 + 45, y, (I.z0 + I.z1) / 2]; if (!A.free(p[0], p[1], p[2], 6) || A.world.raycast(p[0], p[1], p[2], -1, 0, 0, 60) < 0) continue;
          s.pos.set(...p); s.prevPos.copy(s.pos); s.quat.setAxisAngle(0, 1, 0, -Math.PI / 2); s.prevQuat.copy(s.quat); s.vel.set(0, 0, 0); me.safe.copy(s.pos); g.rig.snap = true; break; }
          me.fireCd = 0; me.overheat = 0; s.stun = 0; r.fire(me); g.br.events(r, false); }""")
        page.evaluate(STEP, 4); page.evaluate(FRAMES, 1); shot(page, 'v13-16-bolt-in-flight', 0); page.evaluate(STEP, 6); page.evaluate(FRAMES, 1); shot(page, 'v13-17-bolt-on-wall', 0)
        page.close()
    if scenario in ('end', 'all'):
        page = ctx.new_page(); watch(page, 'end'); page.set_default_timeout(600000); page.goto(BUILD + '?quality=low&skipmenu=1&mode=br&diff=rookie&seed=3'); ready(page)
        W = lambda cond, t=300000: page.wait_for_function(cond, timeout=t)
        W("() => __game.state === 'brPlay'"); page.evaluate("() => localStorage.removeItem('galactic-rush.v13.br')")
        page.evaluate("() => { const r = __game.br.round; while (r.state === 'countdown') r.step(1 / 120, null); for (let k = 0; k < 120 * 4; k++) r.step(1 / 120, null); __game.br.events(r, true); r.hurt(r.player, r.racers[2], 1000, 'bolt'); r.step(1 / 120, null); __game.br.events(r, false); }")
        page.evaluate(FRAMES, 10); s = page.evaluate(ST); foc = page.evaluate("() => __game.br.focus && __game.br.focus.name")
        check(s['spectating'] and foc == 'MARA QUELL', f'eliminated: spectating the shooter ({foc})'); shot(page, 'v13-20-spectator')
        page.keyboard.press('ArrowRight'); page.evaluate(FRAMES, 4); foc2 = page.evaluate("() => __game.br.focus && __game.br.focus.name"); check(foc2 != foc, f'→ watches another pilot ({foc2})')
        tap(page, '.brspec [data-arg=results]'); W("() => __game.state === 'brResults'")
        rows = page.evaluate("() => [...document.querySelectorAll('#ui table.res tr')].slice(1).map(tr => [...tr.children].map(td => td.textContent))")
        check(len(rows) == 6 and [r[0] for r in rows] == ['1', '2', '3', '4', '5', '6'] and rows[5][1] == 'YOU', f'results: six places, the player last: {[r[:2] for r in rows]}')
        hdr = page.evaluate("() => [...document.querySelectorAll('#ui table.res th')].map(t => t.textContent)"); check(all(k in hdr for k in ['KILLS', 'DAMAGE DEALT', 'TAKEN', 'HITS / SHOTS', 'SURVIVED']), f'results columns: {hdr}'); shot(page, 'v13-21-results-out')
        st = page.evaluate("() => JSON.parse(localStorage.getItem('galactic-rush.v13.br'))"); check(st['rounds'] == 1 and st['best'] == 6, f'local statistics under galactic-rush.v13.br: {st}')
        tap(page, '#ui [data-arg=restart]'); W("() => __game.state === 'brPlay' && __game.br.round.state === 'countdown'"); check(True, 'Fly again starts a new round with the countdown')
        page.evaluate("() => { const r = __game.br.round; while (r.state === 'countdown') r.step(1 / 120, null); for (const o of r.racers) if (!o.isPlayer) { r.hurt(o, r.player, 1000, 'bolt'); r.step(1 / 120, null); __game.br.events(r, false); } }")
        W("() => __game.state === 'brResults'", 60000); rows = page.evaluate("() => [...document.querySelectorAll('#ui table.res tr')].slice(1).map(tr => [...tr.children].map(td => td.textContent))")
        head = page.evaluate("() => document.querySelector('#ui h2').textContent"); check(head == 'Victory' and rows[0][1] == 'YOU' and rows[0][3] == '5', f'a won round: {head}, {rows[0][:4]}'); shot(page, 'v13-22-results-win')
        st = page.evaluate("() => JSON.parse(localStorage.getItem('galactic-rush.v13.br'))"); check(st['wins'] == 1 and st['best'] == 1 and st['kills'] == 5, f'statistics after the win: {st}')
        keys = page.evaluate("() => Object.keys(localStorage).filter(k => k.startsWith('galactic-rush'))"); check(not any(k in keys for k in ['galactic-rush.v12', 'galactic-rush.profile.v12']), f'no V12 key written: {keys}')
        tap(page, '#ui [data-act=br][data-arg=menu]'); W("() => __game.state === 'title'"); check(page.evaluate("() => document.getElementById('brhud').hidden"), 'back on the title, the HUD of the mode is gone')
        page.close()
    if scenario in ('presets', 'all'):
        for q in ['low', 'medium', 'high', 'ultra']:
            page = ctx.new_page(); watch(page, 'preset-' + q); page.set_default_timeout(900000); n0 = len(errors)
            page.goto(BUILD + f'?quality={q}&skipmenu=1&mode=br&diff=elite&autotest=1&seed=21'); ready(page)
            page.wait_for_function("() => __game.state === 'brPlay'", timeout=300000)
            page.evaluate("() => { const r = __game.br.round; while (r.state === 'countdown') r.step(1 / 120, null); for (let k = 0; k < 120 * 25; k++) r.step(1 / 120, null); __game.br.events(r, true); }")
            page.evaluate(FRAMES, 12); glerr = page.evaluate("() => __game.gfx.gl.getError()")
            draws = page.evaluate("() => __game.gfx.stats.draws"); check(draws > 50 and glerr == 0 and len(errors) == n0, f'{q}: drawn ({draws} draws), WebGL error {glerr}, page errors {len(errors) - n0}'); shot(page, f'v13-30-preset-{q}')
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
    b.close()
print('\n'.join(errors[:30]) or 'no page errors', flush=True)
bad = [w for ok, w in checks if not ok]
print(f'{len(checks) - len(bad)} of {len(checks)} checks passed' + (': FAILED ' + '; '.join(bad) if bad else ''), flush=True)
sys.exit(1 if bad or errors else 0)
