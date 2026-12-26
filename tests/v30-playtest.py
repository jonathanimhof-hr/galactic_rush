"""Galacticus V30 browser playtests (headless Chromium, software WebGL: frame rates here mean nothing). Runs the built game
(dist/galacticus-v30.html, or GR_BUILD) through its own menus; one page at a time (two software-rendered pages at once
run out of memory here).
usage: python3 tests/v30-playtest.py menus|race|br|all [outdir] [V29_BUILD]
  menus  the title, then the hangar (Race -> Quick race) with the ship on the turntable: with V29's build given, the same
         hangar frame in both versions must match (the menus, the hangar and the ships are V29's)
  race   quick races from the menus on Verdant Canopy, Cryost and Cinder Belt: each map's V30 look on (its sky, its grade,
         the ambient particles in its air drawn round the camera), the race running, no errors
  br     a Battle Royale round on Neon Spire: the arena's world with its V30 look"""
import sys, json, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galacticus-v30.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'menus'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr30'); out.mkdir(parents=True, exist_ok=True)
REF = pathlib.Path(sys.argv[3]).resolve().as_uri() if len(sys.argv) > 3 else None
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
errors, checks, known = [], [], []
# V28 and V29 logged 'bindVertexArray: attempt to use a deleted object' in Battle Royale rounds: the arenas' and the city's
# streamed building relief (src/br/view.js, src/render/courses/city.js) freed a mesh that the frame's draw list still held.
# V30 frees such a mesh a frame later, so the warning now counts as an error like any other.
KNOWN = '\x00 nothing is known and excused'
def watch(page, tag):
    page.on('console', lambda m: (known if KNOWN in m.text else errors).append(f'{tag}: [{m.type}] {m.text}') if m.type in ('error', 'warning') and 'ERR_TUNNEL' not in m.text and 'Failed to load resource' not in m.text and 'GPU stall' not in m.text and 'WebSocket' not in m.text else None)
    page.on('pageerror', lambda e: errors.append(f'{tag}: [pageerror] {e}'))
def check(ok, what): checks.append((bool(ok), what)); print(('PASS ' if ok else 'FAIL ') + what, flush=True)
FRAMES = "n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })"
HIDE = "() => { for (const id of ['ui', 'hud', 'markers']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; } }"
scenarios = ['menus', 'race', 'br'] if scenario == 'all' else [scenario]

def hangar_frame(b, url, path):
    ctx = b.new_context(viewport={'width': 960, 'height': 540}); page = ctx.new_page(); watch(page, 'menus'); page.set_default_timeout(900000)
    page.goto(url + '?quality=medium&autotest=1&nointro=1'); page.wait_for_function('() => window.__game && __game.ready && __game.state === "title"', timeout=900000)
    title = page.title()
    page.evaluate("() => { __game.action('sec', 'race'); __game.action('mode', 'quick'); }"); page.wait_for_function("() => __game.state === 'ship'")
    # one fixed frame: the turntable stopped, the clock held, the same camera
    page.evaluate("() => { const g = __game; if (g.hangar) g.hangar.freezeSpin = 0; g.timeScale = 0; g.gfx.post.grain = 0; }"); # no film grain: it is new noise every frame page.evaluate(HIDE); page.evaluate(FRAMES, 30)
    page.evaluate("() => { const g = __game; g.t = 10; g.shotCam = { pos: [4.1, 2.7, 5.0], at: [0, 1.85, 0.2], fov: 32 }; }"); page.evaluate(FRAMES, 6)
    page.screenshot(path=str(path)); ctx.close(); return title

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    for sc in scenarios:
        print('==', sc, flush=True)
        if sc == 'menus':
            t30 = hangar_frame(b, BUILD, out / 'v30-hangar.png'); check(t30 == 'Galacticus V30', f'page title: {t30}')
            if REF:
                t29 = hangar_frame(b, REF, out / 'v29-hangar.png')
                from PIL import Image, ImageChops, ImageStat, ImageFilter
                # the hangar's own flickers (engine flames, sign lights, drifting motes) are random per run: compared softened
                a, c = [Image.open(out / f).convert('RGB').filter(ImageFilter.GaussianBlur(3)) for f in ('v29-hangar.png', 'v30-hangar.png')]
                diff = ImageStat.Stat(ImageChops.difference(a, c)).mean; m = sum(diff) / 3
                check(m < 1.0, f'the hangar frame matches V29\'s ({t29}): mean difference {m:.3f} of 255 (softened)')
            continue
        ctx = b.new_context(viewport={'width': 960, 'height': 540}); page = ctx.new_page(); watch(page, sc); page.set_default_timeout(900000)
        W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
        if sc == 'race':
            for trk, kind in (('canopy', 'motes'), ('cryost', 'snow'), ('belt', 'spacedust')):
                page.goto(BUILD + f'?quality=medium&autotest=1&nointro=1&track={trk}'); W("() => window.__game && __game.ready && __game.state === 'title'")
                page.evaluate("() => { __game.action('sec', 'race'); __game.action('mode', 'quick'); }"); W("() => __game.state === 'ship'")
                page.evaluate("() => __game.action('shipOk')"); W("() => __game.state === 'track'"); page.evaluate("() => __game.action('start')"); W("() => __game.state === 'race'")
                W("() => __game.scene.race.time > 0.5"); page.evaluate(FRAMES, 10)
                st = page.evaluate("() => { const c = __game.scene.course, e = c.env; return { id: __game.scene.track.def.id, look: !!c.look30, sky30: !!e.sky30, con30: e.con30 || 1, kinds: (c.look30.ambient || []).map(a => a[0]), norm: __game.fx.bbNorm.n, add: __game.fx.bbAdd.n }; }")
                check(st['id'] == trk and st['look'] and st['sky30'] and st['con30'] > 1 and kind in st['kinds'], f'{trk}: its V30 look on ({st})')
                check(st['norm'] + st['add'] > 100, f'{trk}: its particles drawn this frame ({st["norm"]} blended, {st["add"]} additive)')
                t0 = page.evaluate('() => __game.scene.race.time'); page.evaluate('() => __game.ff(3)'); page.evaluate(FRAMES, 10); t1 = page.evaluate('() => __game.scene.race.time')
                check(t1 > t0 + 2, f'{trk}: the race runs ({t0:.1f} -> {t1:.1f} s)'); page.evaluate(HIDE); page.screenshot(path=str(out / f'v30-race-{trk}.png'))
        elif sc == 'br':
            page.goto(BUILD + '?quality=medium&autotest=1&nointro=1'); W("() => window.__game && __game.ready && __game.state === 'title'")
            page.evaluate("() => { __game.action('sec', 'race'); __game.action('br', 'open'); }"); page.evaluate(FRAMES, 10)
            page.evaluate("() => __game.br.act('mapOk')"); W("() => __game.state === 'ship'"); page.evaluate("() => __game.action('shipOk')"); page.evaluate(FRAMES, 20)
            page.evaluate("() => __game.br.act('go')"); W("() => __game.state === 'brPlay'"); page.evaluate(FRAMES, 60)
            st = page.evaluate("() => { const v = __game.br.view; return { arena: __game.br.sel.arena, sky30: !!(v && v.env && v.env.sky30), look: !!(v && v.course && v.course.look30) }; }")
            t0 = page.evaluate("() => __game.br.round ? __game.br.round.time || 0 : -1"); page.evaluate(FRAMES, 30); t1 = page.evaluate("() => __game.br.round ? __game.br.round.time || 0 : -1")
            check(st['sky30'] and st['look'] and t1 > t0, f'a Battle Royale round on {st["arena"]} with its V30 look ({t0:.2f} -> {t1:.2f} s)'); page.evaluate(HIDE); page.screenshot(path=str(out / 'v30-br.png'))
        ctx.close()
    b.close()

fails = [c for c in checks if not c[0]]
print(f'\n{len(checks) - len(fails)} of {len(checks)} checks passed; {len(errors)} console errors; {len(known)} excused')
for e in errors[:20]: print(' ', e)
(out / 'v30-playtest.json').write_text(json.dumps({'checks': checks, 'errors': errors, 'known': known}, indent=1))
sys.exit(1 if fails or errors else 0)
