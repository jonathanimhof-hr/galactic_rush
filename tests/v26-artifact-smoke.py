"""V26: smoke test of the artifact variant (dist/galacticus-v26-artifact.html): wrapped in a page skeleton like the
artifact host's, loaded without any query (the artifact viewer ignores URL options): the title says Galacticus and
Galactic Rush · Season 1, the Season pass opens, then through the menus into a quick race on the Battlecruiser: course
select lists the same sixteen courses, the race starts, the clock runs and the ship moves.
usage: python3 tests/v26-artifact-smoke.py OUTDIR"""
import sys, pathlib
from playwright.sync_api import sync_playwright
S = pathlib.Path(sys.argv[1]); S.mkdir(parents=True, exist_ok=True); art = (pathlib.Path(__file__).resolve().parent.parent / 'dist' / 'galacticus-v26-artifact.html').read_text()
page_file = S / 'artifact-wrapped.html'
page_file.write_text('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"></head><body>' + art + '</body></html>')
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
FRAMES = "n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })"
errs = []; res = []
def check(ok, what): res.append(ok); print(('PASS ' if ok else 'FAIL ') + what, flush=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS); pg = b.new_page(viewport={'width': 960, 'height': 540}); pg.set_default_timeout(600000)
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and 'fonts.g' not in (m.location.get('url') or '') and errs.append(m.text))
    pg.goto(page_file.as_uri()); pg.wait_for_function('() => window.__game && window.__game.ready && __game.state === "title"', timeout=600000)
    check(pg.title() == 'Galacticus V26', f'title: {pg.title()}')
    W = lambda c, t=600000: pg.wait_for_function(c, timeout=t)
    def tap(sel):
        pg.wait_for_selector(sel, state='attached', timeout=60000)
        pg.eval_on_selector(sel, "e => { if (!e.closest('.actbar')) e.scrollIntoView({ block: 'center', inline: 'nearest' }); }"); pg.click(sel, force=True)
    hd = pg.evaluate("() => [document.querySelector('#ui .logo').textContent, document.querySelector('#ui .kicker').textContent]")
    check(hd == ['Galacticus', 'Galactic Rush · Season 1'], f'title screen: {hd}')
    tap('[data-act=pass][data-arg=open]'); W("() => __game.state === 'pass'"); n = pg.evaluate("() => document.querySelectorAll('#ui .tier').length")
    check(n == 25, f'the Season pass opens with its 25 tiers ({n})'); pg.screenshot(path=str(S / 'artifact-pass.png'))
    pg.keyboard.press('Escape'); W("() => __game.state === 'title'")
    pg.keyboard.press('Enter'); W("() => __game.state === 'ship'"); pg.keyboard.press('Enter'); W("() => __game.state === 'track'")
    ids = pg.evaluate("() => [...document.querySelectorAll('[data-act=track]')].map(e => e.dataset.arg)")
    check(len(ids) == 16 and ids[-1] == "cruiser" and ids[3] == "vashti" and "ring" not in ids, f'course select: {ids}')
    pg.mouse.move(4, 4); pg.eval_on_selector('[data-act=track][data-arg=cruiser]', 'e => e.click()'); W("() => __game.opts.track === 'cruiser'")
    tap('[data-act=start]'); W("() => __game.state === 'intro' || __game.state === 'race'")
    check(pg.evaluate("() => __game.scene.id") == "cruiser", "menus → quick race → the Battlecruiser")
    W("() => __game.state === 'race' && __game.scene.race.time > 1", 900000)
    p0 = pg.evaluate("() => { const p = __game.scene.race.player; return [p.ti, __game.scene.race.time]; }")
    pg.evaluate(FRAMES, 30)
    p1 = pg.evaluate("() => { const p = __game.scene.race.player; return [p.ti, __game.scene.race.time]; }")
    check(p1[1] > p0[1] and p1[0] != p0[0], f'the race runs (clock {p0[1]:.1f} → {p1[1]:.1f} s, ship at sample {p0[0]} → {p1[0]})')
    pg.screenshot(path=str(S / 'artifact-cruiser.png'))
    check(not errs, f'page errors: {errs[:5]}')
    b.close()
print(f'{sum(res)} of {len(res)} checks passed')
