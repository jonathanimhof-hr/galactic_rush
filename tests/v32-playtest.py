"""Galacticus V32 browser playtests (headless Chromium, software WebGL: frame rates here mean nothing). Runs the built game
(dist/galacticus-v32.html, or GR_BUILD) through its own menus; one page at a time (two software-rendered pages at once
run out of memory here).
usage: python3 tests/v32-playtest.py menus|race|br|all [outdir]
  menus  the title with only its own course built and TAA running; the hangar; the track list: hovering over a course not
         built yet changes nothing, choosing it shows the loading screen, builds it and flies over it; TAA switched off and
         on in the settings, and off with ?taa=0
  race   quick races started from the menus on Cinder Belt, Halo of Vashti and the Battlecruiser (each built when the race
         starts, behind the loading screen): the race running, TAA on, the motion pass finding the ships, the cockpit
         camera, no errors
  br     a Battle Royale round on Neon Spire (its arena built when first needed): the same"""
import sys, json, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galacticus-v32.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'menus'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr32'); out.mkdir(parents=True, exist_ok=True)
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
errors, checks = [], []
def watch(page, tag):
    page.on('console', lambda m: errors.append(f'{tag}: [{m.type}] {m.text}') if m.type in ('error', 'warning') and 'ERR_TUNNEL' not in m.text and 'Failed to load resource' not in m.text and 'GPU stall due to ReadPixels' not in m.text else None)
    page.on('pageerror', lambda e: errors.append(f'{tag}: [pageerror] {e}'))
def check(ok, what): checks.append((bool(ok), what)); print(('PASS ' if ok else 'FAIL ') + what, flush=True)
FRAMES = "n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })"
HIDE = "() => { for (const id of ['ui', 'hud', 'markers']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; } }"
STATE = "() => { const g = __game.gfx; return { taa: !!g.taaRun, moved: g.stats.moved || 0, rz: !!g.rz, courses: [...__game.courses.keys()], err: g.gl.getError() }; }"
LOADING = "() => !document.getElementById('loading').classList.contains('done')"
scenarios = ['menus', 'race', 'br'] if scenario == 'all' else [scenario]

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    for sc in scenarios:
        print('==', sc, flush=True)
        ctx = b.new_context(viewport={'width': 960, 'height': 540}); page = ctx.new_page(); watch(page, sc); page.set_default_timeout(900000)
        W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
        if sc == 'menus':
            page.goto(BUILD + '?quality=medium&autotest=1&nointro=1'); W('() => window.__game && __game.ready && __game.state === "title"'); page.evaluate(FRAMES, 5)
            check(page.title() == 'Galacticus V32', f'page title: {page.title()}')
            st = page.evaluate(STATE); first = page.evaluate('() => __game.scene.id')
            check(st['courses'] == [first] and st['taa'], f'the title: only its own course built ({st["courses"]}, flying over {first}); TAA running {st["taa"]}')
            page.evaluate("() => { __game.action('sec', 'race'); __game.action('mode', 'quick'); }"); W("() => __game.state === 'ship'"); page.evaluate(FRAMES, 10)
            st = page.evaluate(STATE); check(st['taa'] and st['err'] == 0, f'the hangar: TAA running, the ship on the turntable moving by itself ({st["moved"]} items in the motion pass)')
            page.evaluate(HIDE); page.screenshot(path=str(out / 'v32-hangar.png'))
            page.evaluate("() => __game.action('shipOk')"); W("() => __game.state === 'track' && !__game.courseLoad"); page.evaluate(FRAMES, 5)
            built = page.evaluate("() => [...__game.courses.keys()]"); pick = next(i for i in ('cryost', 'canopy', 'skyreach', 'eden', 'belt') if i not in built)
            page.evaluate("id => __game.action('hoverTrack', id)", pick); page.evaluate("() => new Promise(r => setTimeout(r, 600))"); page.evaluate(FRAMES, 3)
            check(pick not in page.evaluate("() => [...__game.courses.keys()]") and not page.evaluate(LOADING), f'hovering over {pick} (not built) builds nothing and shows no loading screen')
            page.evaluate("() => { window.__steps = []; new MutationObserver(() => { const t = document.getElementById('ldStep').textContent, L = window.__steps; if (L[L.length - 1] !== t) L.push(t); }).observe(document.getElementById('ldStep'), { childList: true, characterData: true, subtree: true });"
                          " new MutationObserver(() => { if (!document.getElementById('loading').classList.contains('done')) window.__shown = true; }).observe(document.getElementById('loading'), { attributes: true }); }")
            page.evaluate("id => __game.action('track', id)", pick); W("() => window.__shown", 60000)
            W("() => !__game.courseLoad"); page.evaluate(FRAMES, 10); shown = ' / '.join(page.evaluate("() => window.__steps"))
            st = page.evaluate(STATE); log = page.evaluate("id => __game.loadLog.find(l => l.id === id)", pick)
            check(pick in st['courses'] and page.evaluate('() => __game.scene.id') == pick and 'Building' in shown, f'choosing {pick}: the loading screen ("{shown}"), then the course built ({log}) and flown over')
            page.evaluate(HIDE); page.screenshot(path=str(out / f'v32-track-{pick}.png'))
            page.evaluate("() => __game.action('opt', 'taa:off')"); page.evaluate(FRAMES, 3); off = page.evaluate(STATE)['taa']
            page.evaluate("() => __game.action('opt', 'taa:on')"); page.evaluate(FRAMES, 3); on = page.evaluate(STATE)['taa']
            check(not off and on and page.evaluate("() => __game.save.settings.taa") == 'on', f'TAA switched off ({not off}) and on again ({on}) in the settings, and saved')
            page.goto(BUILD + '?quality=medium&autotest=1&nointro=1&taa=0'); W('() => window.__game && __game.ready && __game.state === "title"'); page.evaluate(FRAMES, 3)
            check(not page.evaluate(STATE)['taa'], '?taa=0: TAA off')
        elif sc == 'race':
            for trk in ('belt', 'vashti', 'cruiser'):
                page.goto(BUILD + f'?quality=medium&autotest=1&nointro=1&track={trk}'); W("() => window.__game && __game.ready && __game.state === 'title'")
                had = page.evaluate("id => __game.courses.has(id)", trk)
                page.evaluate("() => { __game.action('sec', 'race'); __game.action('mode', 'quick'); }"); W("() => __game.state === 'ship'")
                page.evaluate("() => __game.action('shipOk')"); W("() => __game.state === 'track' && !__game.courseLoad"); page.evaluate("() => __game.action('start')"); W("() => __game.state === 'race'")
                W("() => __game.scene.race.time > 0.5"); page.evaluate(FRAMES, 10)
                st = page.evaluate(STATE); tid = page.evaluate('() => __game.scene.track.def.id')
                check(tid == trk and st['taa'] and st['moved'] > 0 and st['err'] == 0, f'{trk} (built {"at start" if had else "when the race started"}): TAA running, {st["moved"]} moving items in the motion pass')
                t0 = page.evaluate('() => __game.scene.race.time'); page.evaluate('() => __game.ff(3)'); page.evaluate(FRAMES, 10); t1 = page.evaluate('() => __game.scene.race.time')
                check(t1 > t0 + 2, f'{trk}: the race runs ({t0:.1f} -> {t1:.1f} s)'); page.evaluate(HIDE); page.screenshot(path=str(out / f'v32-race-{trk}.png'))
                if trk == 'cruiser':
                    page.evaluate("() => { __game.camMode = 'cockpit'; }"); page.evaluate(FRAMES, 12); st = page.evaluate(STATE)
                    check(st['taa'] and st['err'] == 0, f'the cockpit camera with TAA (the cockpit has no motion of its own): {st["moved"]} moving items'); page.screenshot(path=str(out / 'v32-cockpit.png'))
        elif sc == 'br':
            page.goto(BUILD + '?quality=medium&autotest=1&nointro=1'); W("() => window.__game && __game.ready && __game.state === 'title'")
            page.evaluate("() => { __game.action('sec', 'race'); __game.action('br', 'open'); }"); page.evaluate(FRAMES, 10); W("() => !__game.courseLoad")
            page.evaluate("() => __game.br.act('mapOk')"); W("() => __game.state === 'ship'"); page.evaluate("() => __game.action('shipOk')"); page.evaluate(FRAMES, 20)
            page.evaluate("() => __game.br.act('go')"); W("() => __game.state === 'brPlay'"); page.evaluate(FRAMES, 60)
            st = page.evaluate(STATE); arena = page.evaluate('() => __game.br.sel.arena')
            t0 = page.evaluate("() => __game.br.round ? __game.br.round.time || 0 : -1"); page.evaluate(FRAMES, 30); t1 = page.evaluate("() => __game.br.round ? __game.br.round.time || 0 : -1")
            check(st['taa'] and arena in st['courses'] and t1 > t0 and st['err'] == 0, f'a Battle Royale round on {arena} (its course built on first use): TAA running, {st["moved"]} moving items ({t0:.2f} -> {t1:.2f} s)'); page.evaluate(HIDE); page.screenshot(path=str(out / 'v32-br.png'))
        ctx.close()
    b.close()

fails = [c for c in checks if not c[0]]
print(f'\n{len(checks) - len(fails)} of {len(checks)} checks passed; {len(errors)} console errors')
for e in errors[:20]: print(' ', e)
(out / 'v32-playtest.json').write_text(json.dumps({'checks': checks, 'errors': errors}, indent=1))
sys.exit(1 if fails or errors else 0)
