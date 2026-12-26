"""Galacticus V29 browser playtests (headless Chromium, software WebGL: frame rates here mean nothing). Runs the built game
(dist/galacticus-v29.html, or GR_BUILD) through its own menus.
usage: python3 tests/v29-playtest.py hangar|paint|race|br|all [outdir]
  hangar  the hangar through Race → Quick race: every ship in turn on the turntable (the new models, drawn with the
          racers' program, in full detail), the SOLSTICE locked as before
  paint   the garage's paint shop on the new models: a pattern previewed and a colour picked on the Kestrel and the
          Corsair (paint regions and pattern frames still line up), reverted, no errors
  race    a quick race from the menus with the five rivals: the ships on the grid, the light versions beyond 55 m in a
          chase view down the field, the new cockpit, the race running
  br      a Battle Royale round: the ships fly it too"""
import sys, json, time, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galacticus-v29.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'hangar'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr29'); out.mkdir(parents=True, exist_ok=True)
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
errors, checks, known = [], [], []
# Known and not the ships': the map code's streamed meshes (the Battle Royale arenas' building relief in src/br/view.js, the city
# blocks in src/render/courses/city.js; both unchanged since V28) can be freed in a frame whose draw list still holds them, and
# WebGL then skips that one draw with this warning. V28 logs it in the same flows; gfx.freeMesh is the only place a mesh is
# deleted and no ship code calls it. Counted and listed, not failed.
KNOWN = 'bindVertexArray: attempt to use a deleted object'
def watch(page, tag):
    page.on('console', lambda m: (known if KNOWN in m.text else errors).append(f'{tag}: [{m.type}] {m.text}') if m.type in ('error', 'warning') and 'ERR_TUNNEL' not in m.text and 'Failed to load resource' not in m.text and 'GPU stall' not in m.text and 'WebSocket' not in m.text else None)
    page.on('pageerror', lambda e: errors.append(f'{tag}: [pageerror] {e}'))
def ready(page): page.wait_for_function('() => window.__game && window.__game.ready', timeout=600000)
def shot(page, name): page.screenshot(path=str(out / f'{name}.png'), timeout=600000); print('shot', name, flush=True)
def check(ok, what): checks.append((bool(ok), what)); print(('PASS ' if ok else 'FAIL ') + what, flush=True)
def tap(page, sel):
    page.wait_for_selector(sel, state='attached', timeout=60000)
    page.eval_on_selector(sel, "e => { if (!e.closest('.actbar')) e.scrollIntoView({ block: 'center', inline: 'nearest' }); }")
    page.click(sel, force=True)
def text(page): return page.evaluate("() => document.querySelector('#ui').textContent")
FRAMES = "n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })"
HIDE = "() => { for (const id of ['ui', 'hud', 'markers']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; } }"
SHOW = "() => { for (const id of ['ui', 'hud', 'markers']) { const e = document.getElementById(id); if (e) e.style.visibility = ''; } }"
# the ship on the turntable: its id, program, mesh (full or light) and triangle count
HANGAR_SHIP = "() => { const g = __game, v = g.showSV; const it = v && v.hull; return it ? { id: v.def.id, prog: it.prog, full: it.mesh === v.model.mesh, tris: v.model.tris, visible: it.visible } : null; }"
scenarios = ['hangar', 'paint', 'race', 'br'] if scenario == 'all' else [scenario]

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 1100, 'height': 620})
    for sc in scenarios:
        print('==', sc, flush=True)
        page = ctx.new_page(); watch(page, sc); page.set_default_timeout(900000)
        W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
        if sc == 'hangar':
            page.goto(BUILD + '?quality=medium&autotest=1&nointro=1'); ready(page); W("() => __game.state === 'title'")
            check(page.title() == 'Galacticus V29', f'page title: {page.title()}')
            tap(page, '#ui [data-act=sec][data-arg=race]'); tap(page, '#ui [data-act=mode][data-arg=quick]'); W("() => __game.state === 'ship'"); page.evaluate(FRAMES, 20)
            seen = []
            for k in range(6):
                page.evaluate(FRAMES, 25); h = page.evaluate(HANGAR_SHIP)
                if h: seen.append(h)
                page.evaluate(HIDE); shot(page, f'v29-hangar-{h["id"] if h else k}'); page.evaluate(SHOW)
                tap(page, '#ui [data-act=ship][data-arg="1"]')
            print(' hangar ships', json.dumps(seen), flush=True)
            ids = [s['id'] for s in seen]
            check(sorted(ids) == sorted(['kestrel', 'wisp', 'lancer', 'halberd', 'corsair', 'solstice']), f'every ship on the turntable: {ids}')
            check(all(s['prog'] == 'pbrRacer' and s['full'] and s['visible'] for s in seen), 'each in full detail with the racers\' program')
            check(all(s['tris'] > 15000 for s in seen), f'the new models ({[s["tris"] for s in seen]} triangles)')
            page.evaluate("() => { while (__game.opts.ship !== 5) __game.action('ship', 1); }"); page.evaluate(FRAMES, 10)
            check('locked' in text(page).lower() or 'season pass' in text(page).lower(), 'the SOLSTICE still locked behind its pass')
        elif sc == 'paint':
            page.goto(BUILD + '?quality=medium&autotest=1&nointro=1'); ready(page); W("() => __game.state === 'title'")
            tap(page, '#ui [data-act=sec][data-arg=pilot]'); tap(page, '#ui [data-act=garage]'); W("() => __game.state === 'ship'"); page.evaluate(FRAMES, 10)
            for ship in (0, 4):
                page.evaluate(f"() => {{ while (__game.opts.ship !== {ship}) __game.action('ship', 1); }}"); page.evaluate(FRAMES, 10)
                page.evaluate("() => { const G = __game.garage; G.act('tab:paint'); G.act('try:pattern.chevron'); G.act('slot:primary'); G.act('sw:#2a6bd1'); G.act('slot:secondary'); G.act('sw:#f2f2ee'); }"); page.evaluate(FRAMES, 30)
                c = page.evaluate("() => { const v = __game.showSV; return v && v.hull.cust ? { on: v.hull.cust.on, pattern: v.hull.cust.pattern, primary: Array.from(v.hull.cust.data.slice(0, 3)).map(x => Math.round(x * 255)), frame: Array.from(v.hull.cust.data.slice(18, 21)), flaps: v.flaps.length, fcust: v.flaps.every(f => !!f.it.cust) } : null; }")
                check(c and c['on'] == 1 and c['pattern'] > 0 and c['primary'] == [42, 107, 209] and c['fcust'] and c['frame'][2] > c['frame'][1], f'ship {ship}: the previewed paint job (pattern, colour, its frame) on the hull and every control surface ({c})')
                page.evaluate(HIDE); shot(page, f'v29-paint-{ship}'); page.evaluate(SHOW)
                page.evaluate("() => __game.garage.act('revert')"); page.evaluate(FRAMES, 5)
        elif sc == 'race':
            page.goto(BUILD + '?quality=medium&autotest=1&nointro=1&track=foundry'); ready(page); W("() => __game.state === 'title'")
            tap(page, '#ui [data-act=sec][data-arg=race]'); tap(page, '#ui [data-act=mode][data-arg=quick]'); W("() => __game.state === 'ship'")
            tap(page, '[data-act=shipOk]'); W("() => __game.state === 'track'"); tap(page, '[data-act=start]'); W("() => __game.state === 'race'")
            W("() => __game.scene.race.time > 0.5"); page.evaluate(FRAMES, 10)
            page.evaluate('() => { __game.timeScale = 0; }'); page.evaluate(HIDE)
            # behind the grid: the field in front of the camera, the far ones in their light version
            page.evaluate("() => { const g = __game, r = g.scene.race, t = r.track, p = r.player, i = p.ti, f = t.tan[i], n = t.nrm[i], s = p.ship.pos; g.shotCam = { pos: [s.x - f.x * 14 + n.x * 4, s.y - f.y * 14 + n.y * 4, s.z - f.z * 14 + n.z * 4], at: [s.x + f.x * 30, s.y + f.y * 30, s.z + f.z * 30], fov: 55 }; }")
            page.evaluate(FRAMES, 12); shot(page, 'v29-race-grid')
            lod = page.evaluate("() => { const g = __game, c = g.shotCam.pos, out = []; for (const [r, v] of g.scene.view.byRacer) { const d = Math.hypot(v.p.x - c[0], v.p.y - c[1], v.p.z - c[2]); out.push({ d: Math.round(d), full: v.sv.hull.mesh === v.sv.model.mesh, prog: v.sv.hull.prog }); } return out; }")
            print(' lod', json.dumps(lod), flush=True)
            check(len(lod) == 6 and all((x['d'] <= 55) == x['full'] for x in lod) and all(x['prog'] == 'pbrRacer' for x in lod), 'six ships, each in full detail within 55 m and in its light version beyond')
            page.evaluate("() => { __game.shotCam = null; __game.timeScale = 1; }"); page.evaluate(SHOW)
            page.evaluate("() => { __game.camMode = 'cockpit'; }"); page.evaluate(FRAMES, 30); shot(page, 'v29-cockpit')
            page.evaluate("() => { __game.camMode = 'chase'; }"); t0 = page.evaluate('() => __game.scene.race.time'); page.evaluate('() => __game.ff(4)'); page.evaluate(FRAMES, 20); t1 = page.evaluate('() => __game.scene.race.time')
            check(t1 > t0 + 3, f'the race runs ({t0:.1f} → {t1:.1f} s)'); shot(page, 'v29-race-chase')
        elif sc == 'br':
            page.goto(BUILD + '?quality=medium&autotest=1&nointro=1'); ready(page); W("() => __game.state === 'title'")
            tap(page, '#ui [data-act=sec][data-arg=race]'); tap(page, '#ui [data-act=br][data-arg=open]'); page.evaluate(FRAMES, 10)
            page.evaluate("() => __game.br.act('mapOk')"); W("() => __game.state === 'ship'"); page.evaluate("() => __game.action('shipOk')"); page.evaluate(FRAMES, 20)
            page.evaluate("() => __game.br.act('go')"); W("() => __game.state === 'brPlay'"); page.evaluate(FRAMES, 60)
            t0 = page.evaluate("() => __game.br.round ? __game.br.round.time || 0 : -1"); page.evaluate(FRAMES, 30); t1 = page.evaluate("() => __game.br.round ? __game.br.round.time || 0 : -1")
            check(t1 > t0 >= 0 or t1 > 0, f'a Battle Royale round runs with the ships ({t0:.2f} → {t1:.2f} s)'); shot(page, 'v29-br')
        page.close()
    b.close()

fails = [c for c in checks if not c[0]]
print(f'\n{len(checks) - len(fails)} of {len(checks)} checks passed; {len(errors)} console errors; {len(known)} known map-streaming warnings (not the ships\')')
for e in errors[:20]: print(' ', e)
(out / 'v29-playtest.json').write_text(json.dumps({'checks': checks, 'errors': errors, 'known': known}, indent=1))
sys.exit(1 if fails or errors else 0)
