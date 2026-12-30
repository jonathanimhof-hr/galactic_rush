"""V32: smoke test of the artifact variant (dist/galacticus-v32-artifact.html): wrapped in a page skeleton like the
artifact host's, loaded without any query (the artifact viewer ignores URL options): the start screen's three sections,
the Season pass from Pilot, then with the keyboard through Race → Special race into a special race on Paradox: course
select lists only the two special courses, the race starts, the clock runs and the ship moves; the HUD counts the
distance to go. V29: the racers on the grid are the rebuilt ships (the racers' program, the full model near, the
light one far). V30: the course is drawn with its V30 look (its sky, its grade, the particles in its air). V31: the scene in
the reversed floating-point depth buffer, with the fine shadow map round the player's ship. V32: only the title's course
built at start; Paradox built when the race starts (behind the loading screen); TAA running.
usage: python3 tests/v32-artifact-smoke.py OUTDIR"""
import sys, pathlib
from playwright.sync_api import sync_playwright
S = pathlib.Path(sys.argv[1]); S.mkdir(parents=True, exist_ok=True); art = (pathlib.Path(__file__).resolve().parent.parent / 'dist' / 'galacticus-v32-artifact.html').read_text()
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
    check(pg.title() == 'Galacticus V32', f'title: {pg.title()}')
    built = pg.evaluate("() => [...__game.courses.keys()]"); check(len(built) == 1 and built[0] == pg.evaluate('() => __game.scene.id'), f'only the title\'s course built at start: {built}')
    W = lambda c, t=600000: pg.wait_for_function(c, timeout=t)
    def tap(sel):
        pg.wait_for_selector(sel, state='attached', timeout=60000)
        pg.eval_on_selector(sel, "e => { if (!e.closest('.actbar')) e.scrollIntoView({ block: 'center', inline: 'nearest' }); }"); pg.click(sel, force=True)
    hd = pg.evaluate("() => [document.querySelector('#ui .logo').textContent, document.querySelector('#ui .kicker').textContent]")
    check(hd == ['Galacticus', 'Galactic Rush · Season 1'], f'title screen: {hd}')
    tiles = pg.evaluate("() => [...document.querySelectorAll('#ui [data-act=sec]')].map(e => e.dataset.arg)"); check(tiles == ['race', 'online', 'pilot'], f'the start screen\'s sections: {tiles}')
    pg.screenshot(path=str(S / 'artifact-title.png'))
    tap('[data-act=sec][data-arg=pilot]'); tap('[data-act=pass][data-arg=open]'); W("() => __game.state === 'pass'"); n = pg.evaluate("() => document.querySelectorAll('#ui .tier').length")
    check(n == 25, f'Pilot → the Season pass opens with its 25 tiers ({n})'); pg.screenshot(path=str(S / 'artifact-pass.png'))
    pg.keyboard.press('Escape'); W("() => __game.state === 'title' && __game.ui.section === 'pilot'"); pg.keyboard.press('Escape'); W("() => __game.ui.section === null")
    pg.keyboard.press('ArrowUp'); W("() => document.activeElement.dataset.arg === 'online'"); pg.keyboard.press('ArrowUp'); W("() => document.activeElement.dataset.arg === 'race'")  # (back on the tiles the focus is on Pilot, where it came from; one key a frame)
    pg.keyboard.press('Enter'); W("() => __game.ui.section === 'race'")
    for k in range(4): pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(150)
    W("() => document.activeElement.dataset.act === 'sec' && document.activeElement.dataset.arg === 'special'"); pg.keyboard.press('Enter'); W("() => __game.ui.section === 'special'")
    W("() => document.activeElement.dataset.arg === 'paradox'"); pg.keyboard.press('Enter'); W("() => __game.state === 'ship'"); pg.keyboard.press('Enter'); W("() => __game.state === 'track'")
    ids = pg.evaluate("() => [...document.querySelectorAll('[data-act=track]')].map(e => e.dataset.arg)")
    check(ids == ['paradox', 'hyperdrive'], f'Race → Special race → course select: {ids}')
    tap('[data-act=start]'); W("() => __game.state === 'intro' || __game.state === 'race'")
    log = [l['id'] for l in pg.evaluate("() => __game.loadLog")]
    check(('paradox' in built) or (log.count('paradox') == 1 and log[0] != 'paradox'), f'Paradox built once, on first use (when chosen), not at start: built in this order {log}')
    check(pg.evaluate("() => [__game.scene.id, __game.opts.mode, __game.scene.race.laps]") == ['paradox', 'special', 1], "a special race on Paradox, one run")
    W("() => __game.state === 'race' && __game.scene.race.time > 1", 900000)
    p0 = pg.evaluate("() => { const p = __game.scene.race.player; return [p.ti, __game.scene.race.time]; }")
    pg.evaluate(FRAMES, 30)
    p1 = pg.evaluate("() => { const p = __game.scene.race.player; return [p.ti, __game.scene.race.time]; }")
    check(p1[1] > p0[1] and p1[0] != p0[0], f'the race runs (clock {p0[1]:.1f} → {p1[1]:.1f} s, ship at sample {p0[0]} → {p1[0]})')
    hud = pg.evaluate("() => [document.querySelector('#hLapL').textContent, document.querySelector('#hLap').textContent]"); check(hud[0] == 'TO GO' and hud[1].endswith('KM'), f'the HUD: {hud}')
    sv = pg.evaluate("() => [...__game.scene.view.byRacer.values()].map(v => ({ id: v.sv.def.id, prog: v.sv.hull.prog, tris: v.sv.model.tris, lo: !!v.sv.model.meshLo }))")
    check(len(sv) >= 2 and all(v['prog'] == 'pbrRacer' and v['tris'] > 15000 and v['lo'] for v in sv), f'the rebuilt ships race: {sorted(set((v["id"], v["tris"]) for v in sv))}')
    lk = pg.evaluate("() => { const c = __game.scene.course; return { look: !!c.look30, sky30: !!c.env.sky30, con30: c.env.con30 || 1 }; }")
    check(lk['look'] and lk['sky30'] and lk['con30'] > 1, f'Paradox with its V30 look: {lk}')
    gs = pg.evaluate("() => { const g = __game.gfx; return { rz: !!g.rz, near: !!g.shadowNOn, taa: !!g.taaRun, moved: g.stats.moved || 0 }; }")
    check(gs['rz'], f'the reversed depth buffer in use (the near shadow map needs shadows on, which the artifact\'s automatic preset may leave off): {gs}')
    check(gs['taa'] and gs['moved'] > 0, f'TAA running, the ships in the motion pass: {gs}')
    pg.screenshot(path=str(S / 'artifact-paradox.png'))
    check(not errs, f'page errors: {errs[:5]}')
    b.close()
print(f'{sum(res)} of {len(res)} checks passed')
