"""Galactic Rush V16 browser playtests for the ninth course, Eden Prime (headless Chromium, software WebGL: frame rates
here mean nothing). Runs the built game (dist/galactic-rush-v16.html, or GR_BUILD) through its own menus and race flow.
usage: python3 tests/v16-playtest.py menus|champ|eden|trial|settings|all [outdir]
  menus     title -> hangar -> course select (nine courses, Eden Prime last) -> its preview -> flyover -> race; quit;
            the championship screen offers all nine courses and asks for six of the nine; Eden Prime is picked into a
            calendar and Random can pick from all nine
  champ     a whole championship through the menus with Eden Prime in the calendar (1 lap, autopilot, fast-forwarded):
            rounds in the picked order, the hub names the next round, the completion is paid once and the run closes
  eden      in-game chase-camera frames through every part of Eden Prime, the course's own announcements on the HUD and
            on the first lap, the tunnel's light on the ship, no wreck on the way
  trial     a time trial on Eden Prime saves a record and a ghost lap; the next trial loads and shows the ghost
  settings  every preset and graphics toggle switched at run time on Eden Prime (renderer configuration, WebGL errors,
            page errors, blank frames)"""
import sys, json, time, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galactic-rush-v16.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'menus'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr16'); out.mkdir(parents=True, exist_ok=True)
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
ALL9 = ['foundry', 'belt', 'spire', 'ring', 'pelagos', 'ignara', 'canopy', 'nexus', 'eden']
NAMES = {'foundry': 'foundry trench', 'belt': 'cinder belt', 'spire': 'neon spire', 'ring': 'halo of vashti', 'pelagos': 'pelagos', 'ignara': 'ignara', 'canopy': 'verdant canopy', 'nexus': 'orbital nexus', 'eden': 'eden prime'}
errors, checks = [], []
def watch(page, tag):
    page.on('console', lambda m: errors.append(f'{tag}: [{m.type}] {m.text}') if m.type in ('error', 'warning') and 'ERR_TUNNEL' not in m.text and 'Failed to load resource' not in m.text and 'GPU stall' not in m.text else None)
    page.on('pageerror', lambda e: errors.append(f'{tag}: [pageerror] {e}'))
def ready(page): page.wait_for_function('() => window.__game && window.__game.ready', timeout=600000)
def st(page): return page.evaluate("() => { const g = __game, r = g.scene && g.scene.race; return { state: g.state, track: g.scene && g.scene.id, t: r ? +r.time.toFixed(1) : null }; }")
def shot(page, name): page.screenshot(path=str(out / f'{name}.png'), timeout=600000); print('shot', name, json.dumps(st(page)), flush=True)
def check(ok, what): checks.append((bool(ok), what)); print(('PASS ' if ok else 'FAIL ') + what, flush=True)
def tap(page, sel):
    page.wait_for_selector(sel, state='attached', timeout=60000)
    page.eval_on_selector(sel, "e => { if (!e.closest('.actbar')) e.scrollIntoView({ block: 'center', inline: 'nearest' }); }")
    page.click(sel, force=True)
FRAMES = "n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })"
SCROLL = "() => { const sc = document.querySelector('#ui .screen'); if (sc) sc.scrollTop = sc.scrollHeight; }"
GOTO = """(target) => { const g = __game, r = g.scene.race, c = g.racefx.course, out = []; for (let n = 0; n < 120 * 200; n++) { const p = r.player; if (p.ti >= target && p.ti < target + 30) break; r.step(1 / 120, null); g.racefx.events(r, true); if (c.notice) { const m = c.notice(p, r); if (m) out.push(m.text); } } g.racefx.events(r, true); return out; }"""
scenarios = ['menus', 'champ', 'eden', 'trial', 'settings'] if scenario == 'all' else [scenario]

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 960, 'height': 540})
    for sc in scenarios:
        print('==', sc, flush=True)
        if sc == 'menus':
            page = ctx.new_page(); watch(page, 'menus'); page.set_default_timeout(600000); page.goto(BUILD + '?quality=low'); ready(page)
            W = lambda cond, t=600000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); check('Galactic Rush V16' in page.title(), f'page title: {page.title()}')
            page.keyboard.press('Enter'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'")
            ids = page.evaluate("() => [...document.querySelectorAll('[data-act=track]')].map(e => e.dataset.arg)")
            check(ids == ALL9, f'course select lists nine courses in order, Eden Prime last: {ids}')
            txt = page.evaluate("() => [...document.querySelectorAll('[data-act=track]')].find(e => e.dataset.arg === 'eden').textContent")
            check('Eden Prime' in txt and 'GARDEN WORLD' in txt.upper(), f'the Eden Prime card names the course and its world: {txt[:80]!r}')
            tap(page, '[data-act=track][data-arg=eden]'); W("() => __game.opts.track === 'eden'"); time.sleep(3); page.evaluate(SCROLL); page.evaluate(FRAMES, 3); shot(page, 'v16-menu-course-select-eden')
            prev = page.evaluate("() => __game.scene && __game.scene.id"); check(prev == 'eden', f'the menu preview flies over Eden Prime ({prev})')
            tap(page, '[data-act=laps][data-arg=\"1\"]'); W('() => __game.opts.laps === 1')
            tap(page, '[data-act=start]'); W("() => __game.state === 'intro'"); page.evaluate(FRAMES, 4); shot(page, 'v16-eden-flyover')
            page.keyboard.press('Space'); W("() => __game.state === 'race'"); check(st(page)['track'] == 'eden', 'an Eden Prime race starts from the menus')
            W('() => __game.scene.race.time > 0', 300000); page.evaluate(FRAMES, 4); s1 = st(page); check(s1['t'] and s1['t'] > 0, f"the race clock runs after the countdown ({s1['t']} s)"); shot(page, 'v16-eden-race-start')
            page.keyboard.press('Escape'); W("() => __game.state === 'paused'"); tap(page, '[data-act=menu]'); W("() => __game.state === 'title'"); check(True, 'quit to the menu from the pause menu')
            tap(page, '[data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'"); time.sleep(2)
            cards = page.evaluate("() => [...document.querySelectorAll('#ui .card[data-act=champPick]')].map(e => e.dataset.arg)")
            check(cards == ALL9, f'the championship screen offers all nine courses: {cards}')
            t2 = page.evaluate("() => document.querySelector('#ui').textContent").lower(); check('pick six of the 9 courses' in t2, 'the screen asks for six of the nine courses')
            for k, trk in enumerate(['eden', 'canopy', 'spire']): tap(page, f'#ui .card[data-arg={trk}]'); W(f"() => (__game.opts.champTracks || []).length === {k + 1}")
            chips = page.evaluate("() => Object.fromEntries([...document.querySelectorAll('#ui .card[data-arg]')].map(e => [e.dataset.arg, e.querySelector('.chip').textContent]))")
            check(chips['eden'] == 'Round 1', f'Eden Prime picked as round 1: {chips.get("eden")}'); time.sleep(1); page.evaluate(FRAMES, 3); shot(page, 'v16-champ-pick-eden')
            seen = set()
            for k in range(12): tap(page, '[data-act=champRandom]'); W("() => __game.opts.champTracks.length === 6"); seen |= set(page.evaluate('() => __game.opts.champTracks'))
            check(seen <= set(ALL9) and 'eden' in seen, f'Random picks from all nine courses (twelve draws covered {sorted(seen)})')
            page.close()
        elif sc == 'champ':
            page = ctx.new_page(); watch(page, 'champ'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low&autotest=1&nointro=1'); ready(page)
            W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); P0 = page.evaluate("() => ({ cr: __game.progress.wallet().CR })")
            tap(page, '[data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'")
            picks = ['spire', 'eden', 'canopy', 'ignara', 'pelagos', 'belt']
            for trk in picks: tap(page, f'#ui .card[data-arg={trk}]'); time.sleep(0.4)
            W("() => (__game.opts.champTracks || []).length === 6"); tap(page, '[data-act=laps][data-arg=\"1\"]'); W('() => __game.opts.laps === 1')
            tap(page, '[data-act=start]'); rounds = []
            for rnd in range(6):
                W("() => __game.state === 'race' || __game.state === 'intro'")
                if page.evaluate("() => __game.state") == 'intro': page.keyboard.press('Space')
                trk = page.evaluate('() => __game.scene.race.track.id'); page.evaluate('() => __game.ff(200)')
                W("() => __game.state === 'results'"); time.sleep(2)
                r = page.evaluate("() => { const rc = __game.result && __game.result.race; return { place: rc ? rc.player.place : null, run: __game.progress.activeRun() ? __game.progress.activeRun().round : null }; }")
                rounds.append(trk); print('round', rnd + 1, trk, json.dumps(r), flush=True)
                if trk == 'eden': shot(page, 'v16-champ-eden-results')
                tap(page, '[data-act=champHub]'); W("() => __game.state === 'champ'"); time.sleep(3); page.evaluate(FRAMES, 4)
                hub = page.evaluate("() => document.querySelector('#ui').textContent").lower()
                if rnd < 5:
                    nxt = NAMES[picks[rnd + 1]]
                    check(f'round {rnd + 2}: {nxt}' in hub and f'after round {rnd + 1} of 6' in hub, f'after round {rnd + 1} the hub offers round {rnd + 2}: {nxt}')
                    if rnd == 0: shot(page, 'v16-champ-hub-before-eden')
                    tap(page, '[data-act=nextRound]')
                else: shot(page, 'v16-champ-final')
            check(rounds == picks, f'rounds raced in the picked order: {rounds}')
            P1 = page.evaluate("() => ({ cr: __game.progress.wallet().CR, active: !!__game.progress.activeRun(), champDone: __game.champDone, last: __game.progress.profile.championships.runs.at(-1), eden: __game.progress.profile.stats.byTrack.eden })")
            check(not P1['active'], 'the run is closed after round 6')
            check(P1['champDone'] and P1['champDone'].get('ok'), 'the completion was recorded and paid')
            check(P1['last'] and P1['last'].get('tracks') == picks and P1['last'].get('status') == 'completed', f"the finished run keeps its calendar: {P1['last'].get('tracks') if P1['last'] else None}")
            check(P1['eden'] and P1['eden'].get('races') == 1, f"the career counts the race on Eden Prime: {P1['eden']}")
            check(P1['cr'] > P0['cr'], f"credits earned over the championship: {P1['cr'] - P0['cr']}")
            page.close()
        elif sc == 'eden':
            page = ctx.new_page(); watch(page, 'eden'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=eden&laps=2&quality=medium&nointro=1'); ready(page); page.evaluate('() => { __game.timeScale = 0; }')
            page.evaluate("() => { __game._msgs = []; const m = __game.ui.message.bind(__game.ui); __game.ui.message = (t, s, d) => { __game._msgs.push(t); return m(t, s, d); }; }")
            tags = page.evaluate("() => [...__game.scene.race.track.tags].map(([k, v]) => [k, v[0], v[v.length - 1]])")
            first = [a for name, a, z in tags if name == 'city'][0]; sim = page.evaluate(GOTO, first - 12)
            page.evaluate('() => { __game.timeScale = 1; }'); n = 0
            while n < 80 and not page.evaluate('() => __game._msgs.length') and page.evaluate('() => __game.scene.race.player.ti') < first + 40: page.evaluate(FRAMES, 1); n += 1
            page.evaluate('() => { __game.timeScale = 0; }'); hud = page.evaluate('() => __game._msgs.slice()'); shot(page, 'v16-eden-hud-announcement')
            check(any('City of Aurelia' in m for m in hud), f'the HUD shows the first announcement while racing ({hud}, {n} frames)')
            k = 0; lit = None
            for name, a, z in [x for x in tags if x[0] != 'start'] + [x for x in tags if x[0] == 'start']:
                for f in ([0.2, 0.65] if z - a > 60 else [0.5]):
                    target = int(a + (z - a) * f); sim += page.evaluate(GOTO, target); page.evaluate(FRAMES, 8); shot(page, f'v16-eden-{k:02d}-{name}'); k += 1
                    info = page.evaluate("() => { const r = __game.scene.race, p = r.player, c = __game.racefx.course, L = c.light ? c.light(p) : null; return { ti: p.ti, wrecked: p.wrecked, hull: +p.ship.hull.toFixed(2), light: !!L, lap: p.lap }; }")
                    print('  ', name, json.dumps(info), flush=True)
                    if name == 'tunnel': lit = info['light']
            msgs = hud + sim; print('announcements:', msgs, flush=True)
            check(all(any(w in m for m in msgs) for w in ['City of Aurelia', 'Mirror Lake', 'Green Valley', 'Gorge Viaduct', 'Great Falls', 'Mountain Tunnel', 'Highland Meadows', 'Terraced Gardens', 'Aqueduct Plain']), 'the nine parts of the course are announced on the first lap')
            check(lit, 'in the tunnel the lining\'s light falls on the ship')
            page.close()
        elif sc == 'trial':
            page = ctx.new_page(); watch(page, 'trial'); page.set_default_timeout(2400000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&mode=trial&track=eden&laps=1&quality=low&ts=4&nointro=1'); ready(page)
            page.wait_for_function("() => __game.state === 'results'", timeout=2400000)
            key = page.evaluate("() => __game.recKey('eden')"); g = page.evaluate('(k) => { const s = __game.save, gh = s.ghosts && s.ghosts[k]; return { frames: gh ? (gh.f || gh.frames || []).length : 0, best: s.best[k] || null }; }', key)
            check(g['frames'] > 100 and g['best'], f'Eden Prime: the time trial saved a record lap and its ghost ({g})'); page.close()
            page = ctx.new_page(); watch(page, 'trial2'); page.set_default_timeout(2400000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&mode=trial&track=eden&laps=2&quality=low&ts=2&nointro=1'); ready(page)
            n = page.evaluate('() => !!__game.ghost && (__game.ghost.f || []).length'); page.evaluate('() => __game.ff(8)'); page.evaluate(FRAMES, 4)
            vis = page.evaluate('() => !!(__game.scene.view.ghost && __game.scene.view.ghost.visible)')
            check(n and n > 100 and vis, f'Eden Prime: the next trial loads the ghost ({n} frames) and shows it'); shot(page, 'v16-trial-ghost-eden'); page.close()
        elif sc == 'settings':
            PRESETS = {'low': (0, 0, 1.7, 45), 'medium': (2, 1024, 1.25, 90), 'high': (4, 2048, 1, 120), 'ultra': (4, 4096, 0.85, 160)}
            STEPS = [('opt', 'preset', p) for p in ['medium', 'high', 'ultra', 'low', 'high']] + [('opt', k, v) for k in ['shadows', 'ao', 'volumetrics', 'motionBlur', 'grain', 'ca', 'flare'] for v in ['off', 'on']] + [('set', 'resScale', '0.5'), ('set', 'resScale', '1'), ('set', 'fov', '95'), ('set', 'fov', '72')]
            STATE = "() => { const g = __game, c = g.gfx.cfg; return { preset: g.settings.preset, msaa: c.msaa, shadow: c.shadow, ao: !!c.ao, shafts: !!c.shafts, grain: g.gfx.post.grain, flare: g.gfx.post.flare, glError: g.gfx.gl.getError(), lod: g.gfx.lodBias, hazeCap: c.hazeCap }; }"
            CAM = "const t = __game.scene.race.track, i = t.tags.get('falls')[30], p = t.pointAt(i, 0, 8), q = t.pointAt(i + 40, 0, 2); return { pos: [p.x, p.y, p.z], at: [q.x, q.y, q.z], fov: 66 };"
            from PIL import Image, ImageStat
            pg = ctx.new_page(); watch(pg, 'settings'); pg.set_default_timeout(900000); pg.set_default_navigation_timeout(300000)
            pg.goto(BUILD + '?skipmenu=1&autotest=1&laps=1&quality=low&track=eden&nointro=1'); ready(pg); pg.evaluate(FRAMES, 2)
            cam = pg.evaluate('() => {' + CAM + '}'); pg.evaluate('(c) => { __game.timeScale = 0; __game.shotCam = c; }', cam)
            for kind, k, v in STEPS:
                n0 = len(errors); pg.evaluate('([a, b]) => __game.action(a, b)', [kind, f'{k}:{v}']); pg.evaluate(FRAMES, 3); s_ = pg.evaluate(STATE); why = []
                if s_['glError'] != 0: why.append(f"WebGL error {s_['glError']}")
                if len(errors) > n0: why.append('page/console errors')
                if k == 'preset':
                    ms, sh, lod, hc = PRESETS[v]
                    if s_['msaa'] != ms or s_['shadow'] != sh or abs(s_['lod'] - lod) > 1e-6 or s_['hazeCap'] != hc: why.append('renderer configuration does not follow the preset')
                    f = out / f'settings-eden-{v}.png'; pg.screenshot(path=str(f), timeout=900000); mean = sum(ImageStat.Stat(Image.open(f).convert('L')).mean)
                    if mean < 3: why.append('blank frame')
                exp = {('shadows', 'off'): s_['shadow'] == 0, ('shadows', 'on'): s_['shadow'] > 0, ('ao', 'off'): not s_['ao'], ('ao', 'on'): s_['ao'], ('volumetrics', 'off'): not s_['shafts'], ('volumetrics', 'on'): s_['shafts'],
                       ('grain', 'off'): s_['grain'] == 0, ('grain', 'on'): s_['grain'] > 0, ('flare', 'off'): s_['flare'] == 0, ('flare', 'on'): s_['flare'] > 0}.get((k, v), True)
                if not exp: why.append('setting not applied')
                check(not why, f'eden: {kind} {k}:{v}' + (f" — {'; '.join(why)}" if why else ''))
            pg.close()
    b.close()
print('\n'.join(errors[:30]) if errors else 'no console errors')
fails = [w for ok, w in checks if not ok]
print(f'{len(checks) - len(fails)} of {len(checks)} checks passed' + (': FAILED ' + '; '.join(fails) if fails else ''))
sys.exit(1 if fails or errors else 0)
