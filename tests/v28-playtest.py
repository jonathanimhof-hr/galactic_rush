"""Galacticus V28 browser playtests (headless Chromium, software WebGL: frame rates here mean nothing). Runs the built game
(dist/galacticus-v28.html, or GR_BUILD) through its own menus.
usage: python3 tests/v28-playtest.py menus|paradox|hyperdrive|courses|all [outdir]
  menus       Race → Special race lists the two courses (no longer a placeholder); a course opens the hangar, then the
              course screen with only the two special courses and no laps; Escape walks back into Special race; a quick
              race still lists the sixteen courses and none of the special ones
  paradox     a special race on Paradox from the menus, on autopilot: the HUD counts the distance to go instead of laps,
              the worlds change at the gates (dusk, the void, the mirror lake, dusk again), the race ends at the finish
              line and pays, the menu comes back in Special race
  hyperdrive  the same on Hyperdrive: the field catapulted far past top speed in the tunnel, the other star system
              after it
  courses     views: Paradox's three worlds, Hyperdrive's tunnel, Frontline's floor where the ground used to stand up"""
import sys, json, time, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galacticus-v28.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'menus'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr28'); out.mkdir(parents=True, exist_ok=True)
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
errors, checks = [], []
def watch(page, tag):
    page.on('console', lambda m: errors.append(f'{tag}: [{m.type}] {m.text}') if m.type in ('error', 'warning') and 'ERR_TUNNEL' not in m.text and 'Failed to load resource' not in m.text and 'GPU stall' not in m.text and 'WebSocket' not in m.text else None)
    page.on('pageerror', lambda e: errors.append(f'{tag}: [pageerror] {e}'))
def ready(page): page.wait_for_function('() => window.__game && window.__game.ready', timeout=600000)
def shot(page, name): page.screenshot(path=str(out / f'{name}.png'), timeout=600000); print('shot', name, flush=True)
def check(ok, what): checks.append((bool(ok), what)); print(('PASS ' if ok else 'FAIL ') + what, flush=True)
def tap(page, sel):
    page.wait_for_selector(sel, state='attached', timeout=60000)
    page.eval_on_selector(sel, "e => { if (!e.closest('.actbar')) e.scrollIntoView({ block: 'center', inline: 'nearest' }); }")
    page.click(sel, force=True)
def text(page): return page.evaluate("() => document.querySelector('#ui').textContent")
def focus(page): return page.evaluate("() => { const a = document.activeElement; return a ? (a.dataset.act || '') + ':' + (a.dataset.arg || '') : ''; }")
def acts(page): return page.evaluate("() => [...document.querySelectorAll('#ui [data-act]')].map(e => e.dataset.act + (e.dataset.arg ? ':' + e.dataset.arg : ''))")
FRAMES = "n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })"
VIEW = """([i, side, up, ahead, lookUp]) => { const t = __game.scene.race.track, a = t.pointAt(t.wrapIdx(i), side, up), b = t.pointAt(t.wrapIdx(i + ahead), side * 0.5, lookUp), u = t.nrm[t.wrapIdx(i)];
  __game.shotCam = { pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], up: [u.x, u.y, u.z], fov: 70 }; __game.hud.show(false); }"""
scenarios = ['menus', 'paradox', 'hyperdrive', 'courses'] if scenario == 'all' else [scenario]

def special_race(ctx, trk):
    page = ctx.new_page(); watch(page, trk); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low&autotest=1&nointro=1'); ready(page)
    W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
    W("() => __game.state === 'title'")
    tap(page, '#ui [data-act=sec][data-arg=race]'); tap(page, '#ui [data-act=sec][data-arg=special]'); tap(page, f'#ui [data-act=special][data-arg={trk}]'); W("() => __game.state === 'ship'")
    tap(page, '[data-act=shipOk]'); W("() => __game.state === 'track'"); tap(page, '[data-act=start]'); W("() => __game.state === 'race'")
    W("() => __game.scene.race.time > 0.5"); page.evaluate(FRAMES, 10)  # (past the countdown: a fast-forward through it would leave its last digit on the screen)
    hud = page.evaluate("() => [document.querySelector('#hLapL').textContent, document.querySelector('#hLap').textContent]")
    km = page.evaluate("() => (__game.trackLen(__game.opts.track) / 1000)")
    hud.append(page.evaluate("() => document.querySelector('#hCurL').textContent"))
    check(hud[0] == 'TO GO' and hud[1].endswith('KM') and abs(float(hud[1].split()[0]) - km) < 0.6 and hud[2] == 'TIME', f'{trk}: the HUD counts the distance to go ({hud}, {km:.2f} km)')
    check(page.evaluate("() => __game.scene.race.laps") == 1 and page.evaluate("() => __game.opts.mode") == 'special', f'{trk}: one run, start to finish, in its own mode')
    seen, worlds = [], []
    for k in range(24):
        page.evaluate('() => __game.ff(3)'); page.evaluate(FRAMES, 3)
        s = page.evaluate("() => { const g = __game, sc = g.scene, me = sc && sc.race && sc.race.player; if (!me || !sc.course || !sc.course.W) return { ti: -1, v: 0, w: null, fin: true, state: g.state }; return { ti: me.ti, v: Math.round(me.ship.vel.len() * 3.6), w: sc.course.W.current, fin: !!me.finished, state: g.state }; }")
        if s['w'] is None: break
        seen.append(s); worlds.append(s['w'])
        if k == 6: shot(page, f'v28-{trk}-race')
        if s['fin'] or s['state'] != 'race': break
    print(' along the race', json.dumps(seen), flush=True)
    page.evaluate("() => { if (__game.state === 'race') __game.ff(200); }"); W("() => __game.state === 'results'"); time.sleep(1); rw = page.evaluate("() => __game.result.extra.reward")
    check(rw['ok'] and (rw.get('sp', 0) > 0 or rw.get('credits', 0) > 0), f"{trk}: the race finishes at the finish line and pays ({rw.get('sp')} SP)")
    head = page.evaluate("() => document.querySelector('#ui h3').textContent"); check(head.endswith('km') and 'special race' in head and 'BEST LAP' not in text(page), f'{trk}: the results headed as a special race ({head})')
    shot(page, f'v28-{trk}-results')
    tap(page, '#ui [data-act=menu]'); W("() => __game.state === 'title'"); time.sleep(0.5); sec = page.evaluate('() => __game.ui.section')
    check(sec == 'special', f'{trk}: the menu comes back in Special race ({sec})')
    page.close(); return seen, worlds

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 1100, 'height': 620})
    for sc in scenarios:
        print('==', sc, flush=True)
        if sc == 'menus':
            page = ctx.new_page(); watch(page, 'menus'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low&autotest=1&nointro=1'); ready(page)
            W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); page.evaluate(FRAMES, 10)
            check(page.title() == 'Galacticus V28', f'page title: {page.title()}')
            tap(page, '#ui [data-act=sec][data-arg=race]'); W("() => __game.ui.section === 'race'"); a = acts(page)
            check([x for x in a if x != 'sec:top'] == ['mode:quick', 'mode:champ', 'mode:trial', 'br:open', 'sec:special'], f'Race: {a}')
            check('Coming in a later update' not in text(page) and 'Paradox' in text(page) and 'Hyperdrive' in text(page), 'Special race is no longer a placeholder: its two courses named on it')
            tap(page, '#ui [data-act=sec][data-arg=special]'); W("() => __game.ui.section === 'special'"); a = acts(page); t = text(page)
            check(a == ['special:paradox', 'special:hyperdrive', 'sec:race'] and focus(page) == 'special:paradox', f'Special race: the two courses and the way back ({a}, focus {focus(page)})')
            check('no laps' in t and 'km' in t and 'Anomaly zone' in t and 'Hyperspace' in t, 'each with its length and its description')
            shot(page, 'v28-special')
            tap(page, '#ui [data-act=special][data-arg=hyperdrive]'); W("() => __game.state === 'ship'")
            check(page.evaluate("() => [__game.opts.mode, __game.opts.track]") == ['special', 'hyperdrive'], 'a course opens the hangar for a special race on it')
            tap(page, '[data-act=shipOk]'); W("() => __game.state === 'track'"); a = acts(page)
            check([x for x in a if x.startswith('track:')] == ['track:paradox', 'track:hyperdrive'] and not any(x.startswith('laps:') for x in a), f'the course screen: the two special courses, no laps ({[x for x in a if x.startswith(("track:", "laps:"))]})')
            check('Special race' in text(page) and 'no laps' in text(page), 'headed Special race, start to finish')
            shot(page, 'v28-special-course')
            page.keyboard.press('Escape'); W("() => __game.state === 'ship'"); page.keyboard.press('Escape'); W("() => __game.state === 'title'"); time.sleep(0.4)
            check(page.evaluate('() => __game.ui.section') == 'special', 'Escape walks back into Special race')
            page.keyboard.press('Escape'); W("() => __game.ui.section === 'race'"); time.sleep(0.3)
            tap(page, '#ui [data-act=mode][data-arg=quick]'); W("() => __game.state === 'ship' && __game.opts.mode === 'quick'"); check(page.evaluate('() => __game.opts.track') not in ('paradox', 'hyperdrive'), 'a quick race after it is on one of the sixteen courses')
            tap(page, '[data-act=shipOk]'); W("() => __game.state === 'track'"); tr = [x for x in acts(page) if x.startswith('track:')]
            check(len(tr) == 16 and 'track:paradox' not in tr and 'track:hyperdrive' not in tr and any(x.startswith('laps:') for x in acts(page)), f'the quick race\'s course screen: the sixteen courses and laps ({len(tr)})')
            page.close()
        elif sc == 'paradox':
            seen, worlds = special_race(ctx, 'paradox')
            order = [w for k, w in enumerate(worlds) if k == 0 or w != worlds[k - 1]]
            check(order[:4] == ['dusk', 'void', 'mirror', 'dusk'], f'the worlds change at the gates: {order}')
        elif sc == 'hyperdrive':
            seen, worlds = special_race(ctx, 'hyperdrive')
            vmax = max(s['v'] for s in seen); check(vmax > 1800, f'catapulted far past top speed in the tunnel ({vmax} km/h)')
            check('dest' in worlds and worlds[0] == 'origin', f'the other star system after the tunnel ({sorted(set(worlds))})')
        elif sc == 'courses':
            for trk, views in [('paradox', [('v28-paradox-plain', [200, 0, 8, 50, 0]), ('v28-paradox-inverted', [650, 0, 4, 50, 0]), ('v28-paradox-gate', [1005, 0, 4, 40, 2]), ('v28-paradox-twist', [1400, 0, 3, 40, 0]), ('v28-paradox-tower', [1528, 0, 4, 30, 0]), ('v28-paradox-mirror', [1760, 0, 6, 60, -3])]),
                               ('hyperdrive', [('v28-hyperdrive-rail', [-60, 0, 6, 40, 2]), ('v28-hyperdrive-tunnel', [1700, 0, 4, 60, 0]), ('v28-hyperdrive-arrival', [4300, 0, 6, 50, 2])]),
                               ('frontline', [('v28-frontline-start-floor', [110, -20, -11, 30, -12]), ('v28-frontline-home-floor', [2060, 0, -9, 40, -11])])]:
                page = ctx.new_page(); watch(page, trk); page.set_default_timeout(900000)
                page.goto(BUILD + f'?skipmenu=1&autotest=1&track={trk}&laps=2&quality=medium&nointro=1' + ('&mode=special' if trk != 'frontline' else '')); ready(page)
                page.evaluate('() => { __game.timeScale = 0; __game.hud.show(false); }')
                ws = []
                for name, v in views:
                    page.evaluate(VIEW, v); page.evaluate(FRAMES, 8); shot(page, name); ws.append(page.evaluate("() => __game.scene.course.W ? __game.scene.course.W.current : null"))
                if trk == 'paradox': check(ws == ['dusk', 'dusk', 'dusk', 'void', 'void', 'mirror'], f'Paradox: each view in its world ({ws})')
                if trk == 'hyperdrive': check(ws == ['origin', 'origin', 'dest'], f'Hyperdrive: the two star systems ({ws})')
                check(True, f'{trk}: views rendered'); page.close()
    b.close()

fails = [c for c in checks if not c[0]]
print(f'\n{len(checks) - len(fails)} of {len(checks)} checks passed; {len(errors)} console errors')
for e in errors[:20]: print(' ', e)
(out / 'v28-playtest.json').write_text(json.dumps({'checks': checks, 'errors': errors}, indent=1))
sys.exit(1 if fails or errors else 0)
