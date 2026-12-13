"""V14: smoke test of the artifact variant (dist/galactic-rush-v14-artifact.html): wrapped in a page skeleton like the
artifact host's, loaded without any query (the artifact viewer ignores URL options), through the menus into a Battle
Royale round on Foundry Trench. usage: python3 tests/v14-artifact-smoke.py OUTDIR"""
import sys, json, pathlib, time
from playwright.sync_api import sync_playwright
S = pathlib.Path(sys.argv[1]); S.mkdir(parents=True, exist_ok=True); art = (pathlib.Path(__file__).resolve().parent.parent / 'dist' / 'galactic-rush-v14-artifact.html').read_text()
page_file = S / 'artifact-wrapped.html'
page_file.write_text('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"></head><body>' + art + '</body></html>')
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
errs = []; res = []
def check(ok, what): res.append(ok); print(('PASS ' if ok else 'FAIL ') + what, flush=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS); pg = b.new_page(viewport={'width': 960, 'height': 540}); pg.set_default_timeout(600000)
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and 'fonts.g' not in (m.location.get('url') or '') and errs.append(m.text))
    pg.goto(page_file.as_uri()); pg.wait_for_function('() => window.__game && window.__game.ready && __game.state === "title"', timeout=600000)
    check('Galactic Rush V14' in pg.title(), f'title: {pg.title()}')
    tap = lambda sel: pg.click(sel)
    W = lambda c, t=300000: pg.wait_for_function(c, timeout=t)
    tap('[data-act=br][data-arg=open]'); W("() => __game.state === 'brMenu'")
    tap('[data-act=br][data-arg="map:foundry"]'); W("() => __game.br.sel.arena === 'foundry'"); tap('[data-act=br][data-arg=mapOk]'); W("() => __game.state === 'ship'")
    tap('[data-act=shipOk]'); W("() => __game.state === 'brMenu' && !!document.querySelector('[data-arg^=\"level:\"]')")
    tap('[data-arg="level:pro"]'); tap('[data-act=br][data-arg=go]'); W("() => __game.state === 'brPlay'")
    nm = pg.evaluate("() => __game.br.round.arena.name"); check(nm == 'Foundry Trench', f'menus → Foundry Trench → garage ship → level → round on {nm}')
    W("() => __game.br.round.state === 'fighting'", 120000)
    pg.keyboard.down('KeyR'); pg.evaluate("n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })", 40)
    sp = pg.evaluate("() => __game.br.round.player.ship.vel.len()"); pg.keyboard.up('KeyR'); check(sp > 5, f'R gives thrust ({sp:.0f} m/s)')
    pg.screenshot(path=str(S / 'artifact-round.png'))
    st = pg.evaluate("() => ({ alive: __game.br.round.alive, t: __game.br.round.time })"); check(st['alive'] == 6, f'round running: {st}')
    check(not errs, f'page errors: {errs[:5]}')
    b.close()
print(f'{sum(res)} of {len(res)} checks passed')
