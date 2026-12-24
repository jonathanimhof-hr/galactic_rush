"""Galactic Rush V21 browser playtests for V21's reworks (headless Chromium, software WebGL: frame rates here mean
nothing). Runs the built game (dist/galactic-rush-v21.html, or GR_BUILD) through its own menus and race flow.
usage: python3 tests/v21-playtest.py menus|champ|ascension|eden|pelagos|trial|settings|all [outdir]
  menus      title -> hangar -> course select (thirteen courses) -> a race on Ascension; quit; the championship screen
  champ      a whole championship through the menus with Ascension, Eden Prime and Pelagos in the calendar (1 lap,
             autopilot, fast-forwarded): rounds in the picked order, the hub names the next round, the run closes
  ascension  the platform drawn at the planet's scale: frames from the sea, from 1,000 m and from the station's height,
             the scale the scene sets at each; in a race the ships climb slower than they dive (gravity)
  eden       the autopilot flies through the curtain of falling water: the splash is heard, felt (camera, lens water)
             and the falls roar near them; frames before, in and after the curtain
  pelagos    frames through the first loop's entry and exit: the sky is in view (the narrows deck no longer crosses it)
  trial      a time trial on Ascension saves a record and a ghost lap; the next trial loads and shows the ghost
  settings   every preset and graphics toggle switched at run time on Eden Prime by its falls (renderer configuration,
             WebGL errors, page errors, blank frames)"""
import sys, json, time, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galactic-rush-v21.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'menus'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr16'); out.mkdir(parents=True, exist_ok=True)
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
ALL13 = ['foundry', 'belt', 'spire', 'ring', 'pelagos', 'ignara', 'canopy', 'nexus', 'eden', 'cryost', 'skyreach', 'ascension', 'frontline']
NAMES = {'foundry': 'foundry trench', 'belt': 'cinder belt', 'spire': 'neon spire', 'ring': 'halo of vashti', 'pelagos': 'pelagos', 'ignara': 'ignara', 'canopy': 'verdant canopy', 'nexus': 'orbital nexus', 'eden': 'eden prime', 'cryost': 'cryost', 'skyreach': 'skyreach', 'ascension': 'ascension', 'frontline': 'frontline'}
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
scenarios = ['menus', 'champ', 'ascension', 'eden', 'pelagos', 'trial', 'settings'] if scenario == 'all' else [scenario]

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 960, 'height': 540})
    for sc in scenarios:
        print('==', sc, flush=True)
        if sc == 'menus':
            page = ctx.new_page(); watch(page, 'menus'); page.set_default_timeout(600000); page.goto(BUILD + '?quality=low'); ready(page)
            W = lambda cond, t=600000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); check('Galactic Rush V21' in page.title(), f'page title: {page.title()}')
            page.keyboard.press('Enter'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'")
            ids = page.evaluate("() => [...document.querySelectorAll('[data-act=track]')].map(e => e.dataset.arg)")
            check(ids == ALL13, f'course select lists the thirteen courses in order: {ids}')
            page.mouse.move(4, 4); page.eval_on_selector('[data-act=track][data-arg=ascension]', 'e => e.click()'); W("() => __game.opts.track === 'ascension'") # (clicked without moving the pointer: hovering a card previews that card)
            try: W("() => __game.scene && __game.scene.id === 'ascension'", 120000) # the preview builds the course first
            except Exception: pass
            page.evaluate(SCROLL); page.evaluate(FRAMES, 3); shot(page, 'v21-menu-course-select-ascension')
            prev = page.evaluate("() => __game.scene && __game.scene.id"); check(prev == 'ascension', f'the menu preview flies over Ascension ({prev})')
            tap(page, '[data-act=laps][data-arg=\"1\"]'); W('() => __game.opts.laps === 1')
            tap(page, '[data-act=start]'); W("() => __game.state === 'intro'"); page.evaluate(FRAMES, 4); shot(page, 'v21-ascension-flyover')
            page.keyboard.press('Space'); W("() => __game.state === 'race'"); check(st(page)['track'] == 'ascension', 'an Ascension race starts from the menus')
            W('() => __game.scene.race.time > 0', 300000); page.evaluate(FRAMES, 4); s1 = st(page); check(s1['t'] and s1['t'] > 0, f"the race clock runs after the countdown ({s1['t']} s)"); shot(page, 'v21-ascension-race-start')
            page.keyboard.press('Escape'); W("() => __game.state === 'paused'"); tap(page, '[data-act=menu]'); W("() => __game.state === 'title'"); check(True, 'quit to the menu from the pause menu')
            tap(page, '[data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'"); time.sleep(2)
            cards = page.evaluate("() => [...document.querySelectorAll('#ui .card[data-act=champPick]')].map(e => e.dataset.arg)")
            check(cards == ALL13, f'the championship screen offers all thirteen courses: {cards}')
            t2 = page.evaluate("() => document.querySelector('#ui').textContent").lower(); check('pick six of the 13 courses' in t2, 'the screen asks for six of the thirteen courses')
            for k, trk in enumerate(['eden', 'canopy', 'spire']): tap(page, f'#ui .card[data-arg={trk}]'); W(f"() => (__game.opts.champTracks || []).length === {k + 1}")
            chips = page.evaluate("() => Object.fromEntries([...document.querySelectorAll('#ui .card[data-arg]')].map(e => [e.dataset.arg, e.querySelector('.chip').textContent]))")
            check(chips['eden'] == 'Round 1', f'Eden Prime picked as round 1: {chips.get("eden")}'); time.sleep(1); page.evaluate(FRAMES, 3); shot(page, 'v21-champ-pick-eden')
            seen = set()
            for k in range(14): tap(page, '[data-act=champRandom]'); W("() => __game.opts.champTracks.length === 6"); seen |= set(page.evaluate('() => __game.opts.champTracks'))
            check(seen <= set(ALL13) and len(seen) >= 12, f'Random picks from all thirteen courses (fourteen draws covered {sorted(seen)})')
            page.close()
        elif sc == 'champ':
            page = ctx.new_page(); watch(page, 'champ'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low&autotest=1&nointro=1'); ready(page)
            W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); P0 = page.evaluate("() => ({ cr: __game.progress.wallet().CR })")
            tap(page, '[data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'")
            picks = ['spire', 'ascension', 'eden', 'pelagos', 'frontline', 'belt']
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
                if trk == 'ascension': shot(page, 'v21-champ-ascension-results')
                tap(page, '[data-act=champHub]'); W("() => __game.state === 'champ'"); time.sleep(3); page.evaluate(FRAMES, 4)
                hub = page.evaluate("() => document.querySelector('#ui').textContent").lower()
                if rnd < 5:
                    nxt = NAMES[picks[rnd + 1]]
                    check(f'round {rnd + 2}: {nxt}' in hub and f'after round {rnd + 1} of 6' in hub, f'after round {rnd + 1} the hub offers round {rnd + 2}: {nxt}')
                    if rnd == 0: shot(page, 'v21-champ-hub-before-ascension')
                    tap(page, '[data-act=nextRound]')
                else: shot(page, 'v21-champ-final')
            check(rounds == picks, f'rounds raced in the picked order: {rounds}')
            P1 = page.evaluate("() => ({ cr: __game.progress.wallet().CR, active: !!__game.progress.activeRun(), champDone: __game.champDone, last: __game.progress.profile.championships.runs.at(-1), eden: __game.progress.profile.stats.byTrack.eden })")
            check(not P1['active'], 'the run is closed after round 6')
            check(P1['champDone'] and P1['champDone'].get('ok'), 'the completion was recorded and paid')
            check(P1['last'] and P1['last'].get('tracks') == picks and P1['last'].get('status') == 'completed', f"the finished run keeps its calendar: {P1['last'].get('tracks') if P1['last'] else None}")
            check(P1['eden'] and P1['eden'].get('races') == 1, f"the career counts the race on Eden Prime: {P1['eden']}")
            check(P1['cr'] > P0['cr'], f"credits earned over the championship: {P1['cr'] - P0['cr']}")
            page.close()
        elif sc == 'ascension':
            from PIL import Image, ImageStat
            page = ctx.new_page(); watch(page, 'ascension'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=ascension&laps=2&quality=medium&nointro=1'); ready(page); page.evaluate(FRAMES, 3); page.evaluate('() => { __game.timeScale = 0; }')
            ks = {}
            for y in [120, 1000, 2250]:
                cam = page.evaluate(f"() => {{ const T = __game.racefx.course.W.T; return {{ pos: [T.x + 700, {y}, T.z + 500], at: [T.x, -12, T.z], fov: 60 }}; }}"); page.evaluate('(c) => { __game.shotCam = c; }', cam); page.evaluate(FRAMES, 4); shot(page, f'v21-ascension-from-{y}m')
                ks[y] = page.evaluate("() => { const S = __game.racefx.course.W.surface; return { k: S.items[0].scale, deckY: +(S.items[0].pos.y + 3.3 * S.items[0].scale).toFixed(2), cables: +S.cables.sy.toFixed(3), alt: Math.round(__game.racefx.course.view.alt) }; }")
            print('scales', json.dumps(ks), flush=True)
            check(ks[120]['k'] == 1, f"from 120 m the platform is drawn at its true size ({ks[120]})")
            check(0.2 < ks[1000]['k'] < 0.5, f"from 1,000 m (it stands for {ks[1000]['alt'] / 1000:.1f} km) the platform is drawn at a third of its size ({ks[1000]})")
            check(ks[2250]['k'] < 0.003, f"from the station's height (about 1,000 km) it is drawn a few metres across, as the planet makes it ({ks[2250]})")
            page.evaluate('() => { __game.shotCam = null; }')
            # in a race: speeds climbing and diving (the field on autopilot)
            v = page.evaluate("""() => { const g = __game, r = g.scene.race, t = r.track, acc = { up: [0, 0], down: [0, 0] }; for (let n = 0; n < 120 * 150 && r.state !== 'finished'; n++) { r.step(1 / 120, null); g.racefx.events(r, true);
                for (const q of r.racers) { if (q.wrecked) continue; const sy = t.tan[q.ti].y, sp = q.ship.vel.len(); if (sy > 0.5) { acc.up[0] += sp; acc.up[1]++; } else if (sy < -0.5) { acc.down[0] += sp; acc.down[1]++; } } }
              return { up: acc.up[0] / acc.up[1] * 3.6, down: acc.down[0] / acc.down[1] * 3.6 }; }""")
            check(v['down'] > v['up'] * 1.03, f"gravity: the field climbs at {v['up']:.0f} km/h and dives at {v['down']:.0f} km/h")
            page.close()
        elif sc == 'eden':
            page = ctx.new_page(); watch(page, 'eden'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=eden&laps=2&quality=medium&nointro=1'); ready(page); page.evaluate('() => { __game.timeScale = 0; }')
            page.evaluate("() => { __game._snd = []; const a = __game.audio, p = a.play.bind(a), f = a.falls.bind(a); a.play = (n, k, q) => { __game._snd.push(n); return p(n, k, q); }; __game._falls = 0; a.falls = k => { __game._falls = Math.max(__game._falls, k); return f(k); }; __game._splash = 0; }")
            zi = page.evaluate("() => __game.scene.race.track.soft.find(s => s.kind === 'spray').i")
            page.evaluate(GOTO, zi - 40); shot(page, 'v21-eden-before-curtain'); page.evaluate('() => { __game.timeScale = 1; }')
            n, rows = 0, []
            while n < 160:
                page.evaluate(FRAMES, 1); n += 1; r = page.evaluate("() => { const g = __game, p = g.scene.race.player, L = g.racefx.lens; return { ti: p.ti, drops: L ? L.drops.length : 0, trauma: +g.rig.trauma.toFixed(3) }; }"); rows.append(r)
                if r['ti'] >= zi + 1 and r['drops'] and not any(x.get('shot') for x in rows): page.evaluate('() => { __game.timeScale = 0; }'); shot(page, 'v21-eden-through-curtain'); rows[-1]['shot'] = True; page.evaluate('() => { __game.timeScale = 1; }')
                if r['ti'] > zi + 60: break
            page.evaluate('() => { __game.timeScale = 0; }')
            snd = page.evaluate('() => __game._snd.slice()'); falls = page.evaluate('() => __game._falls')
            print('through the curtain:', json.dumps([x for x in rows if abs(x['ti'] - zi) < 8][:6]), 'sounds', sorted(set(snd)), 'roar', round(falls, 2), flush=True)
            check(any(r['ti'] > zi for r in rows), f'the autopilot flew through the curtain (sample {zi})')
            check('splash' in snd, f"the splash is heard: {sorted(set(snd))}")
            check(max(r['drops'] for r in rows) > 20, f"water beads on the lens ({max(r['drops'] for r in rows)} drops)")
            check(max(r['trauma'] for r in rows if r['ti'] >= zi - 2) > 0.1, f"the camera is shaken ({max(r['trauma'] for r in rows if r['ti'] >= zi - 2)})")
            check(falls > 0.6, f'the falls roar near them (up to {falls:.2f} of full)')
            # the Great Falls from the climb
            page.evaluate("() => { __game.shotCam = { pos: [1097, 120.6, 2161.6], at: [1256, 141, 1880], fov: 60 }; }"); page.evaluate('() => { __game.timeScale = 1; }'); page.evaluate(FRAMES, 6); page.evaluate('() => { __game.timeScale = 0; }'); shot(page, 'v21-eden-great-falls')
            page.evaluate('() => { __game.shotCam = null; }'); page.close()
        elif sc == 'pelagos':
            from PIL import Image, ImageStat
            page = ctx.new_page(); watch(page, 'pelagos'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=pelagos&laps=1&quality=medium&nointro=1'); ready(page); page.evaluate(FRAMES, 3); page.evaluate('() => { __game.timeScale = 0; }')
            sky = []
            for i in [400, 412, 620]:
                cam = page.evaluate(f"() => {{ const t = __game.scene.race.track, a = t.pointAt({i} - 14, 0, 7), b = t.pointAt({i} + 30, 0, 2); return {{ pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], fov: 66 }}; }}")
                page.evaluate('(c) => { __game.shotCam = c; }', cam); page.evaluate(FRAMES, 4); fn = f'v21-pelagos-loop1-{i}'; shot(page, fn)
                img = Image.open(out / f'{fn}.png').convert('L'); W_, H_ = img.size; sky.append(round(ImageStat.Stat(img.crop((0, 0, W_, int(H_ * 0.4)))).mean[0], 1))
            check(min(sky) > 45, f"through the first loop's entry and exit the sky is in view (brightness of the top of the frame {sky}; V20: 3 to 40 where the deck crossed it)")
            page.evaluate('() => { __game.shotCam = null; }'); page.close()
        elif sc == 'trial':
            page = ctx.new_page(); watch(page, 'trial'); page.set_default_timeout(2400000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&mode=trial&track=ascension&laps=1&quality=low&ts=4&nointro=1'); ready(page)
            page.wait_for_function("() => __game.state === 'results'", timeout=2400000)
            key = page.evaluate("() => __game.recKey('ascension')"); g = page.evaluate('(k) => { const s = __game.save, gh = s.ghosts && s.ghosts[k]; return { frames: gh ? (gh.f || gh.frames || []).length : 0, best: s.best[k] || null }; }', key)
            check(g['frames'] > 100 and g['best'], f'Ascension: the time trial saved a record lap and its ghost ({g})'); page.close()
            page = ctx.new_page(); watch(page, 'trial2'); page.set_default_timeout(2400000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&mode=trial&track=ascension&laps=2&quality=low&ts=2&nointro=1'); ready(page)
            n = page.evaluate('() => !!__game.ghost && (__game.ghost.f || []).length'); page.evaluate('() => __game.ff(8)'); page.evaluate(FRAMES, 4)
            vis = page.evaluate('() => !!(__game.scene.view.ghost && __game.scene.view.ghost.visible)')
            check(n and n > 100 and vis, f'Ascension: the next trial loads the ghost ({n} frames) and shows it'); shot(page, 'v21-trial-ghost-ascension'); page.close()
        elif sc == 'settings':
            PRESETS = {'low': (0, 0, 1.7, 45), 'medium': (2, 1024, 1.25, 90), 'high': (4, 2048, 1, 120), 'ultra': (4, 4096, 0.85, 160)}
            STEPS = [('opt', 'preset', p) for p in ['medium', 'high', 'ultra', 'low', 'high']] + [('opt', k, v) for k in ['shadows', 'ao', 'volumetrics', 'motionBlur', 'grain', 'ca', 'flare'] for v in ['off', 'on']] + [('set', 'resScale', '0.5'), ('set', 'resScale', '1'), ('set', 'fov', '95'), ('set', 'fov', '72')]
            STATE = "() => { const g = __game, c = g.gfx.cfg; return { preset: g.settings.preset, msaa: c.msaa, shadow: c.shadow, ao: !!c.ao, shafts: !!c.shafts, grain: g.gfx.post.grain, flare: g.gfx.post.flare, glError: g.gfx.gl.getError(), lod: g.gfx.lodBias, hazeCap: c.hazeCap }; }"
            CAM = "return { pos: [1097, 120.6, 2161.6], at: [1256, 141, 1880], fov: 60 };"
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
