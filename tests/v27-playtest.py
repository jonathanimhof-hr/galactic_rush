"""Galacticus V27 browser playtests (headless Chromium, software WebGL: frame rates here mean nothing). Runs the built game
(dist/galacticus-v27.html, or GR_BUILD) through its own menus.
usage: python3 tests/v27-playtest.py menus|race|courses|all [outdir]
  menus    the start screen's three sections (tiles, keyboard, Escape back, focus kept), every entry where it belongs and
           each one opening what it opened before (quick race, championship, time trial, Battle Royale, online, season
           pass, garage, career, settings, controls), the two placeholders, returning into the section it was opened from
  race     a quick race on the Battlecruiser from the Race section with its reveal: the camera starts outside the ship,
           flies in through the main hangar's mouth and ends at the player; the hull is drawn outside and in the hangars,
           not deep inside; the race runs to its results (fast-forwarded) and the menu comes back
  courses  views of the three fixed places: Neon Spire's second tunnel, Cryost's cave mouth, the Battlecruiser from outside"""
import sys, json, time, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galacticus-v27.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'menus'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr27'); out.mkdir(parents=True, exist_ok=True)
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
REVEALCAM = """(u) => { const g = __game, sc = g.scene, me = sc.race.player, pv = sc.view.visOf(me); g.rig.flyover(u, sc.track, me, pv, sc.course.camera.intro); const c = g.rig.cam, a = c.pos.clone().addScaled(c.fwd, 100);
  g.shotCam = { pos: [c.pos.x, c.pos.y, c.pos.z], at: [a.x, a.y, a.z], up: [c.up.x, c.up.y, c.up.z], fov: c.fov, near: c.near }; g.hud.show(false); }"""
FRAMES = "n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })"
scenarios = ['menus', 'race', 'courses'] if scenario == 'all' else [scenario]

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 1100, 'height': 620})
    for sc in scenarios:
        print('==', sc, flush=True)
        if sc == 'menus':
            page = ctx.new_page(); watch(page, 'menus'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low&autotest=1&nointro=1'); ready(page)
            W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); page.evaluate(FRAMES, 10)
            check(page.title() == 'Galacticus V27', f'page title: {page.title()}')
            a = acts(page); tiles = [x for x in a if x.startswith('sec:')]
            check(tiles == ['sec:race', 'sec:online', 'sec:pilot'] and not any(x.startswith(('mode', 'garage', 'mp:', 'pass:')) for x in a), f'the start screen: three sections and nothing else to choose ({tiles})')
            t0 = text(page)
            check(all(w in t0 for w in ['Race', 'Quick race', 'Championship', 'Time trial', 'Battle Royale', 'Special race', 'Online', 'Online race', 'Online Battle Royale', 'Pilot', 'Season pass', 'Garage', 'Career', 'Settings', 'Controls', 'Tier 0 of 25']), 'each tile lists what is in it (the pilot tile with the pass\'s tier)')
            check(page.evaluate("() => document.querySelector('#ui .logo').textContent") == 'Galacticus' and page.evaluate("() => document.querySelector('#ui .kicker').textContent") == 'Galactic Rush · Season 1', 'the logo and the league header as in V26')
            check(focus(page) == 'sec:race', f'the Race tile has the focus ({focus(page)})')
            shot(page, 'v27-title')
            page.keyboard.press('ArrowDown'); time.sleep(0.2); f1 = focus(page); page.keyboard.press('ArrowDown'); time.sleep(0.2); f2 = focus(page); page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowUp'); time.sleep(0.2)
            check(f1 == 'sec:online' and f2 == 'sec:pilot' and focus(page) == 'sec:race', 'arrow keys move between the tiles')
            # Race
            page.keyboard.press('Enter'); W("() => __game.ui.section === 'race'"); time.sleep(0.4); a = acts(page)
            check([x for x in a if x != 'sec:top'] == ['mode:quick', 'mode:champ', 'mode:trial', 'br:open', 'sec:special'] and focus(page) == 'mode:quick', f'Enter opens Race: {a}')
            check('Main menu › Race' in text(page) and 'Coming in a later update' in text(page), 'its heading and the placeholder\'s note')
            shot(page, 'v27-race')
            tap(page, '#ui [data-act=sec][data-arg=special]'); W("() => __game.ui.section === 'special'"); t = text(page)
            check('Special race' in t and 'nothing to fly here yet' in t and acts(page) == ['sec:race'], 'Special race: a placeholder with only the way back')
            shot(page, 'v27-special')
            page.keyboard.press('Escape'); W("() => __game.ui.section === 'race'"); time.sleep(0.3); check(focus(page) == 'sec:special', 'Escape: back to Race, on Special race')
            page.keyboard.press('Escape'); W("() => __game.ui.section === null"); time.sleep(0.3); check(focus(page) == 'sec:race', 'Escape again: back to the tiles, on Race')
            # each Race entry opens what it opened before, and coming back lands in Race
            tap(page, '#ui [data-act=sec][data-arg=race]'); tap(page, '#ui [data-act=mode][data-arg=quick]'); W("() => __game.state === 'ship' && __game.opts.mode === 'quick'")
            check(True, 'Quick race opens the hangar'); page.keyboard.press('Escape'); W("() => __game.state === 'title'"); time.sleep(0.5); check(page.evaluate('() => __game.ui.section') == 'race', 'back from the hangar: in Race')
            tap(page, '#ui [data-act=mode][data-arg=trial]'); W("() => __game.state === 'ship' && __game.opts.mode === 'trial'"); check(True, 'Time trial opens the hangar'); page.keyboard.press('Escape'); W("() => __game.state === 'title'")
            tap(page, '#ui [data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship' && __game.opts.mode === 'champ'"); check(True, 'Championship opens the hangar'); page.keyboard.press('Escape'); W("() => __game.state === 'title'")
            tap(page, '#ui [data-act=br][data-arg=open]'); W("() => __game.state !== 'title'"); time.sleep(1); st = page.evaluate('() => __game.state'); t = text(page)
            check('Battle Royale' in t, f'Battle Royale opens its screen ({st})'); page.evaluate("() => { const b = document.querySelector('#ui [data-act=back]'); if (b) b.click(); }"); W("() => __game.state === 'title'", 120000); time.sleep(0.5)
            check(page.evaluate('() => __game.ui.section') == 'race', 'back from the Battle Royale: in Race')
            # Online
            page.keyboard.press('Escape'); W("() => __game.ui.section === null"); tap(page, '#ui [data-act=sec][data-arg=online]'); W("() => __game.ui.section === 'online'"); a = acts(page)
            check([x for x in a if x != 'sec:top'] == ['mp:open', 'sec:onlinebr'], f'Online: {a}')
            shot(page, 'v27-online')
            tap(page, '#ui [data-act=sec][data-arg=onlinebr]'); W("() => __game.ui.section === 'onlinebr'"); t = text(page)
            check('Online Battle Royale' in t and 'later update' in t and acts(page) == ['sec:online'], 'Online Battle Royale: a placeholder with only the way back'); page.keyboard.press('Escape'); W("() => __game.ui.section === 'online'")
            tap(page, '#ui [data-act=mp][data-arg=open]'); W("() => __game.mp && __game.mp.view !== null", 60000); v = page.evaluate('() => __game.mp.view')
            check(v is not None, f'Online race opens the online screens ({v})'); shot(page, 'v27-online-open')
            page.evaluate("() => __game.action('back', 'mp')"); W("() => __game.state === 'title'", 60000); time.sleep(0.5); check(page.evaluate('() => __game.ui.section') == 'online', 'back from online: in Online')
            # Pilot
            page.keyboard.press('Escape'); W("() => __game.ui.section === null"); tap(page, '#ui [data-act=sec][data-arg=pilot]'); W("() => __game.ui.section === 'pilot'"); a = [x for x in acts(page) if x != 'sec:top']
            check(a[:3] == ['pass:open', 'garage', 'career'] and a[-2:] == ['settings:title', 'controls:title'], f'Pilot: {a}')
            shot(page, 'v27-pilot')
            tap(page, '#ui [data-act=pass][data-arg=open]'); W("() => __game.state === 'pass'"); check(page.evaluate("() => document.querySelectorAll('#ui .tier').length") == 25, 'Season pass opens the pass (25 tiers)')
            page.keyboard.press('Escape'); W("() => __game.state === 'title'"); time.sleep(0.4); check(page.evaluate('() => __game.ui.section') == 'pilot', 'back from the pass: in Pilot')
            tap(page, '#ui [data-act=garage]'); W("() => __game.state === 'ship'"); check(True, 'Garage opens the hangar'); time.sleep(1); page.keyboard.press('Escape'); W("() => __game.state === 'title' && !!document.querySelector('#ui [data-act=career]')", 300000)
            tap(page, '#ui [data-act=career]'); W("() => __game.state === 'career'", 300000); check(True, 'Career opens the career'); time.sleep(0.5); page.keyboard.press('Escape'); W("() => __game.state === 'title' && !!document.querySelector('#ui [data-act=settings]')", 300000)
            tap(page, '#ui [data-act=settings][data-arg=title]'); W("() => !!document.querySelector('#ui .tabs')"); check(True, 'Settings opens the settings'); page.keyboard.press('Escape'); W("() => !!document.querySelector('#ui [data-act=sec]')")
            tap(page, '#ui [data-act=controls][data-arg=title]'); time.sleep(0.6); check('Flight manual' in text(page) and 'Controls' in text(page), 'Controls opens the controls'); page.keyboard.press('Escape'); W("() => !!document.querySelector('#ui [data-act=sec]')"); time.sleep(0.3)
            check(page.evaluate('() => __game.ui.section') == 'pilot', 'back from them: in Pilot')
            page.set_viewport_size({'width': 420, 'height': 820}); page.evaluate("() => __game.ui.openSection(null, false)"); page.evaluate(FRAMES, 4)
            ow = page.evaluate("() => document.querySelector('#ui .screen').scrollWidth <= document.querySelector('#ui .screen').clientWidth + 1")
            check(ow, 'at phone width the tiles fit (no sideways scrolling)'); shot(page, 'v27-title-narrow'); page.set_viewport_size({'width': 1100, 'height': 620})
            page.close()
        elif sc == 'race':
            page = ctx.new_page(); watch(page, 'race'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low'); ready(page)  # (no autotest: it skips the reveal)
            W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'")
            tap(page, '#ui [data-act=sec][data-arg=race]'); tap(page, '#ui [data-act=mode][data-arg=quick]'); W("() => __game.state === 'ship'")
            tap(page, '[data-act=shipOk]'); W("() => __game.state === 'track'"); tap(page, '[data-act=track][data-arg=cruiser]'); W("() => __game.opts.track === 'cruiser'")
            tap(page, '[data-act=laps][data-arg="1"]'); W('() => __game.opts.laps === 1'); tap(page, '[data-act=start]')
            W("() => __game.state === 'intro'"); page.evaluate('() => { __game.timeScale = 0; }')
            # step the reveal by hand: where the camera is, what is drawn
            probe = """(u) => { const g = __game, sc = g.scene, me = sc.race.player, pv = sc.view.visOf(me), ci = sc.course.camera.intro; g.introT = u * ci.dur; g.rig.flyover(u, sc.track, me, pv, ci);
              const c = g.rig.cam.pos, hull = sc.course.items.filter(it => it.tag === 'hull'); sc.course.cull(g.rig.cam, 0);
              return { u, dur: ci.dur, p: [c.x, c.y, c.z], near: g.rig.cam.near, hull: hull.map(it => it.visible), toPlayer: Math.hypot(c.x - pv.p.x, c.y - pv.p.y, c.z - pv.p.z) }; }"""
            P = [page.evaluate(probe, u) for u in [0, 0.3, 0.6, 0.745, 1]]
            for p in P: print(' reveal', json.dumps(p), flush=True)
            check(P[0]['dur'] == 7 and P[0]['p'][2] > 4000 and P[0]['near'] > 5 and all(P[0]['hull']), 'the reveal (7 s) starts far off the bow, the whole hull drawn, the near plane moved out')
            check(P[3]['p'][0] < 90 and P[3]['p'][0] > 20 and all(P[3]['hull']), 'it flies in through the main hangar\'s mouth with the hull still drawn')
            check(P[4]['toPlayer'] < 8 and P[4]['near'] < 1, 'and ends behind the player, the near plane back')
            for k, u in enumerate([0, 0.3, 0.55, 0.7]):  # pictures of the reveal: its camera at u (the intro's own clock runs on real time, too fast for software frames)
                page.evaluate(REVEALCAM, u); page.evaluate(FRAMES, 4); shot(page, f'v27-reveal-{k}')
            page.evaluate('() => { __game.shotCam = null; }')
            page.evaluate('() => { __game.timeScale = 1; }'); W("() => __game.state === 'race'", 600000); check(True, 'the race starts after the reveal')
            page.close()
            # the race itself, on autopilot (autotest flies the player and skips the reveal)
            page = ctx.new_page(); watch(page, 'race2'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low&autotest=1&nointro=1'); ready(page)
            W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'")
            tap(page, '#ui [data-act=sec][data-arg=race]'); tap(page, '#ui [data-act=mode][data-arg=quick]'); W("() => __game.state === 'ship'")
            tap(page, '[data-act=shipOk]'); W("() => __game.state === 'track'"); tap(page, '[data-act=track][data-arg=cruiser]'); W("() => __game.opts.track === 'cruiser'")
            tap(page, '[data-act=laps][data-arg="1"]'); W('() => __game.opts.laps === 1'); tap(page, '[data-act=start]'); W("() => __game.state === 'race'")
            page.evaluate(FRAMES, 30); inHangar = page.evaluate("() => __game.scene.course.items.filter(it => it.tag === 'hull').every(it => it.visible)")
            seen = []
            for k in range(8):  # along the lap: where the camera is, whether the hull is drawn
                page.evaluate('() => __game.ff(5)'); page.evaluate(FRAMES, 4)
                seen.append(page.evaluate("() => { const c = __game.rig.cam.pos; return { ti: __game.scene.race.player.ti, vis: __game.scene.course.items.filter(it => it.tag === 'hull').some(it => it.visible), p: [Math.round(c.x), Math.round(c.y), Math.round(c.z)] }; }"))
                if k == 3: shot(page, 'v27-cruiser-inside')
            print(' along the lap', json.dumps(seen), flush=True)
            check(inHangar and any(not x['vis'] for x in seen), f"the hull drawn from the hangar, not deep inside ({sum(not x['vis'] for x in seen)} of {len(seen)} later views without it)")
            page.evaluate('() => __game.ff(200)'); W("() => __game.state === 'results'"); time.sleep(1); rw = page.evaluate("() => __game.result.extra.reward")
            check(rw['ok'] and rw['sp'] > 0, f"the race finishes and pays {rw.get('sp')} SP")
            tap(page, '#ui [data-act=menu]'); W("() => __game.state === 'title'"); time.sleep(0.5); check(page.evaluate('() => __game.ui.section') == 'race', 'the menu comes back in Race')
            page.close()
        elif sc == 'courses':
            for trk, views in [('spire', [('v27-spire-tunnel2-approach', 0.42, -60, 0, 8, 60), ('v27-spire-tunnel2-inside', 0.42, 6, 0, 4, 30)]), ('cryost', [('v27-cryost-mouth-approach', None, -40, 0, 6, 50), ('v27-cryost-mouth', None, -6, 0, 4, 30)]), ('cruiser', [])]:
                page = ctx.new_page(); watch(page, trk); page.set_default_timeout(900000); page.goto(BUILD + f'?skipmenu=1&autotest=1&track={trk}&laps=2&quality=medium&nointro=1'); ready(page)
                page.evaluate('() => { __game.timeScale = 0; __game.hud.show(false); }')
                for name, frac, back, side, up, ahead in views:
                    if frac is not None:  # Neon Spire: where the second tunnel begins
                        i = page.evaluate(f"() => {{ const t = __game.scene.race.track; let a = Math.round(t.N * {frac}); while (t.tunnel[t.wrapIdx(a - 1)]) a = t.wrapIdx(a - 1); return a; }}")
                    else:  # Cryost: the cave mouth, a few samples before the old bore
                        i = page.evaluate("() => __game.scene.race.track.tags.get('tunnel')[0] - 7")
                    cam = page.evaluate(f"() => {{ const t = __game.scene.race.track, i = t.wrapIdx({i} + {back}), a = t.pointAt(i, {side}, {up}), b = t.pointAt(t.wrapIdx(i + {ahead}), 0, 2); const u = t.nrm[i]; return {{ pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], up: [u.x, u.y, u.z], fov: 68 }}; }}")
                    page.evaluate('(c) => { __game.shotCam = c; }', cam); page.evaluate(FRAMES, 8); shot(page, name)
                if trk == 'cruiser':
                    for name, pos, at, near in [('v27-cruiser-bow', [-1800, 1300, 4700], [-450, 0, -100], 20), ('v27-cruiser-port', [2600, 520, -1900], [-500, 0, -400], 20), ('v27-cruiser-breach', [-1150, 60, 420], [-790, 20, 600], 1)]:
                        page.evaluate('(c) => { __game.shotCam = c; }', {'pos': pos, 'at': at, 'fov': 55, 'near': near}); page.evaluate(FRAMES, 8); shot(page, name)
                    vis = page.evaluate("() => __game.scene.course.items.filter(it => it.tag === 'hull').every(it => it.visible)"); check(vis, 'the Battlecruiser\'s hull is drawn from outside')
                check(True, f'{trk}: views rendered'); page.close()
    b.close()

fails = [c for c in checks if not c[0]]
print(f'\n{len(checks) - len(fails)} of {len(checks)} checks passed; {len(errors)} console errors')
for e in errors[:20]: print(' ', e)
(out / 'v27-playtest.json').write_text(json.dumps({'checks': checks, 'errors': errors}, indent=1))
sys.exit(1 if fails or errors else 0)
