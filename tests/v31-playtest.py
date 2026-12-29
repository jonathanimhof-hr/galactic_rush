"""Galacticus V31 browser playtests (headless Chromium, software WebGL: frame rates here mean nothing). Runs the built game
(dist/galacticus-v31.html, or GR_BUILD) through its own menus; one page at a time (two software-rendered pages at once
run out of memory here).
usage: python3 tests/v31-playtest.py menus|race|br|all [outdir]
  menus  the title (depthfix done on its worker thread), then the hangar (Race -> Quick race) with the ship on the turntable:
         the reversed floating-point depth buffer in use, the fine shadow map round the ship drawn, no errors; and the same with ?revz=0 (the old depth buffer)
  race   quick races from the menus on Cinder Belt, Halo of Vashti and the Battlecruiser: the reversed depth buffer, the fine
         shadow map round the player's ship, the race running, no errors
  br     a Battle Royale round on Neon Spire: the same"""
import sys, json, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galacticus-v31.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'menus'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr31'); out.mkdir(parents=True, exist_ok=True)
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
errors, checks = [], []
def watch(page, tag):
    page.on('console', lambda m: errors.append(f'{tag}: [{m.type}] {m.text}') if m.type in ('error', 'warning') and 'ERR_TUNNEL' not in m.text and 'Failed to load resource' not in m.text and 'GPU stall due to ReadPixels' not in m.text else None)
    page.on('pageerror', lambda e: errors.append(f'{tag}: [pageerror] {e}'))
def check(ok, what): checks.append((bool(ok), what)); print(('PASS ' if ok else 'FAIL ') + what, flush=True)
FRAMES = "n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })"
HIDE = "() => { for (const id of ['ui', 'hud', 'markers']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; } }"
STATE = "() => { const g = __game.gfx; return { rz: !!g.rz, near: !!g.shadowNOn, shadow: !!g.shadowOn, draws: g.stats.draws }; }"
scenarios = ['menus', 'race', 'br'] if scenario == 'all' else [scenario]

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    for sc in scenarios:
        print('==', sc, flush=True)
        ctx = b.new_context(viewport={'width': 960, 'height': 540}); page = ctx.new_page(); watch(page, sc); page.set_default_timeout(900000)
        W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
        if sc == 'menus':
            for q, want in (('', True), ('&revz=0', False)):
                page.goto(BUILD + f'?quality=medium&autotest=1&nointro=1{q}'); W('() => window.__game && __game.ready && __game.state === "title"')
                if not q:
                    check(page.title() == 'Galacticus V31', f'page title: {page.title()}')
                    W('() => __game.gfx.fixPending === 0'); fx = page.evaluate("() => ({ worker: !!__game.gfx.fixWorker, ms: Math.round(__game.gfx.fixMs), sent: __game.gfx.fixNext || 0 })")
                    check(fx['worker'] and fx['sent'] > 1000 and fx['ms'] > 0, f'depthfix ran on its worker thread and finished: {fx}')
                page.evaluate("() => { __game.action('sec', 'race'); __game.action('mode', 'quick'); }"); W("() => __game.state === 'ship'")
                page.evaluate("() => { const g = __game; g.hangar.freezeSpin = 0; g.gfx.post.grain = 0; }"); page.evaluate(FRAMES, 20)
                st = page.evaluate(STATE)
                check(st['rz'] == want and st['near'] and st['shadow'] and st['draws'] > 20, f'the hangar{" with ?revz=0" if q else ""}: reversed depth {st["rz"]}, fine shadow map round the ship {st["near"]} ({st})')
                page.evaluate(HIDE); page.screenshot(path=str(out / f'v31-hangar{"-revz0" if q else ""}.png'))
                if q:  # the old depth buffer still draws the scene: compare with the reversed one, softened
                    from PIL import Image, ImageChops, ImageStat, ImageFilter
                    a, c = [Image.open(out / f).convert('RGB').filter(ImageFilter.GaussianBlur(3)) for f in ('v31-hangar.png', 'v31-hangar-revz0.png')]
                    m = sum(ImageStat.Stat(ImageChops.difference(a, c)).mean) / 3
                    check(m < 6, f'the hangar drawn the same way with the old depth buffer: mean difference {m:.2f} of 255 (softened; the ship bobs a little between the two)')
        elif sc == 'race':
            for trk in ('belt', 'vashti', 'cruiser'):
                page.goto(BUILD + f'?quality=medium&autotest=1&nointro=1&track={trk}'); W("() => window.__game && __game.ready && __game.state === 'title'")
                page.evaluate("() => { __game.action('sec', 'race'); __game.action('mode', 'quick'); }"); W("() => __game.state === 'ship'")
                page.evaluate("() => __game.action('shipOk')"); W("() => __game.state === 'track'"); page.evaluate("() => __game.action('start')"); W("() => __game.state === 'race'")
                W("() => __game.scene.race.time > 0.5"); page.evaluate(FRAMES, 10)
                st = page.evaluate(STATE); tid = page.evaluate('() => __game.scene.track.def.id')
                check(tid == trk and st['rz'] and st['near'] and st['shadow'], f'{trk}: reversed depth and the fine shadow map round the player\'s ship ({st})')
                t0 = page.evaluate('() => __game.scene.race.time'); page.evaluate('() => __game.ff(3)'); page.evaluate(FRAMES, 10); t1 = page.evaluate('() => __game.scene.race.time')
                check(t1 > t0 + 2, f'{trk}: the race runs ({t0:.1f} -> {t1:.1f} s)'); page.evaluate(HIDE); page.screenshot(path=str(out / f'v31-race-{trk}.png'))
        elif sc == 'br':
            page.goto(BUILD + '?quality=medium&autotest=1&nointro=1'); W("() => window.__game && __game.ready && __game.state === 'title'")
            page.evaluate("() => { __game.action('sec', 'race'); __game.action('br', 'open'); }"); page.evaluate(FRAMES, 10)
            page.evaluate("() => __game.br.act('mapOk')"); W("() => __game.state === 'ship'"); page.evaluate("() => __game.action('shipOk')"); page.evaluate(FRAMES, 20)
            page.evaluate("() => __game.br.act('go')"); W("() => __game.state === 'brPlay'"); page.evaluate(FRAMES, 60)
            st = page.evaluate(STATE); arena = page.evaluate('() => __game.br.sel.arena')
            t0 = page.evaluate("() => __game.br.round ? __game.br.round.time || 0 : -1"); page.evaluate(FRAMES, 30); t1 = page.evaluate("() => __game.br.round ? __game.br.round.time || 0 : -1")
            check(st['rz'] and st['near'] and t1 > t0, f'a Battle Royale round on {arena}: reversed depth, fine shadow map ({t0:.2f} -> {t1:.2f} s, {st})'); page.evaluate(HIDE); page.screenshot(path=str(out / 'v31-br.png'))
        ctx.close()
    b.close()

fails = [c for c in checks if not c[0]]
print(f'\n{len(checks) - len(fails)} of {len(checks)} checks passed; {len(errors)} console errors')
for e in errors[:20]: print(' ', e)
(out / 'v31-playtest.json').write_text(json.dumps({'checks': checks, 'errors': errors}, indent=1))
sys.exit(1 if fails or errors else 0)
