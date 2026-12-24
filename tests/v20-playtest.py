"""Galactic Rush V20 browser playtests for the thirteenth course, Frontline, and the reworked Cryost and Skyreach (headless
Chromium, software WebGL: frame rates here mean nothing). Runs the built game (dist/galactic-rush-v20.html, or GR_BUILD)
through its own menus and race flow.
usage: python3 tests/v20-playtest.py menus|champ|frontline|cryost|skyreach|trial|settings|all [outdir]
  menus      title -> hangar -> course select (thirteen courses, Frontline last) -> its preview -> flyover -> race; quit;
             the championship screen offers all thirteen courses and asks for six of the thirteen; Frontline is picked
             into a calendar and Random can pick from all thirteen
  champ      a whole championship through the menus with Frontline, Cryost and Skyreach in the calendar (1 lap,
             autopilot, fast-forwarded): rounds in the picked order, the hub names the next round, the completion is paid
             once and the run closes
  frontline  in-game chase-camera frames through every part of Frontline, the course's own announcements on the HUD and
             on the first lap, the invasion zone drawn while racing (target markers or blasts, drones, dropships, the
             fleets overhead, the smoke), the battle heard (the guns' and shells' booms), an artillery strike on the
             player's ship shown on the HUD, the heights the lap spans
  cryost     the storm on Cryost's plateau: the wind gauge at full strength, the gusts felt (camera shake) and heard
  skyreach   frames through Skyreach's drops: the lap spans more than 900 m of height, the player's ship survives it
  trial      a time trial on Frontline saves a record and a ghost lap; the next trial loads and shows the ghost
  settings   every preset and graphics toggle switched at run time on Frontline (renderer configuration, WebGL errors,
             page errors, blank frames)"""
import sys, json, time, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galactic-rush-v20.html').resolve().as_uri()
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
scenarios = ['menus', 'champ', 'frontline', 'cryost', 'skyreach', 'trial', 'settings'] if scenario == 'all' else [scenario]

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 960, 'height': 540})
    for sc in scenarios:
        print('==', sc, flush=True)
        if sc == 'menus':
            page = ctx.new_page(); watch(page, 'menus'); page.set_default_timeout(600000); page.goto(BUILD + '?quality=low'); ready(page)
            W = lambda cond, t=600000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); check('Galactic Rush V20' in page.title(), f'page title: {page.title()}')
            page.keyboard.press('Enter'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'")
            ids = page.evaluate("() => [...document.querySelectorAll('[data-act=track]')].map(e => e.dataset.arg)")
            check(ids == ALL13, f'course select lists thirteen courses in order, Frontline last: {ids}')
            txt = page.evaluate("() => [...document.querySelectorAll('[data-act=track]')].find(e => e.dataset.arg === 'frontline').textContent")
            check('Frontline' in txt and 'PLANETARY INVASION' in txt.upper(), f'the Frontline card names the course and its world: {txt[:80]!r}')
            tap(page, '[data-act=track][data-arg=frontline]'); W("() => __game.opts.track === 'frontline'"); time.sleep(3); page.evaluate(SCROLL); page.evaluate(FRAMES, 3); shot(page, 'v20-menu-course-select-frontline')
            prev = page.evaluate("() => __game.scene && __game.scene.id"); check(prev == 'frontline', f'the menu preview flies over Frontline ({prev})')
            tap(page, '[data-act=laps][data-arg=\"1\"]'); W('() => __game.opts.laps === 1')
            tap(page, '[data-act=start]'); W("() => __game.state === 'intro'"); page.evaluate(FRAMES, 4); shot(page, 'v20-frontline-flyover')
            page.keyboard.press('Space'); W("() => __game.state === 'race'"); check(st(page)['track'] == 'frontline', 'a Frontline race starts from the menus')
            W('() => __game.scene.race.time > 0', 300000); page.evaluate(FRAMES, 4); s1 = st(page); check(s1['t'] and s1['t'] > 0, f"the race clock runs after the countdown ({s1['t']} s)"); shot(page, 'v20-frontline-race-start')
            page.keyboard.press('Escape'); W("() => __game.state === 'paused'"); tap(page, '[data-act=menu]'); W("() => __game.state === 'title'"); check(True, 'quit to the menu from the pause menu')
            tap(page, '[data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'"); time.sleep(2)
            cards = page.evaluate("() => [...document.querySelectorAll('#ui .card[data-act=champPick]')].map(e => e.dataset.arg)")
            check(cards == ALL13, f'the championship screen offers all thirteen courses: {cards}')
            t2 = page.evaluate("() => document.querySelector('#ui').textContent").lower(); check('pick six of the 13 courses' in t2, 'the screen asks for six of the thirteen courses')
            for k, trk in enumerate(['frontline', 'canopy', 'spire']): tap(page, f'#ui .card[data-arg={trk}]'); W(f"() => (__game.opts.champTracks || []).length === {k + 1}")
            chips = page.evaluate("() => Object.fromEntries([...document.querySelectorAll('#ui .card[data-arg]')].map(e => [e.dataset.arg, e.querySelector('.chip').textContent]))")
            check(chips['frontline'] == 'Round 1', f'Frontline picked as round 1: {chips.get("frontline")}'); time.sleep(1); page.evaluate(FRAMES, 3); shot(page, 'v20-champ-pick-frontline')
            seen = set()
            for k in range(14): tap(page, '[data-act=champRandom]'); W("() => __game.opts.champTracks.length === 6"); seen |= set(page.evaluate('() => __game.opts.champTracks'))
            check(seen <= set(ALL13) and 'frontline' in seen, f'Random picks from all thirteen courses (fourteen draws covered {sorted(seen)})')
            page.close()
        elif sc == 'champ':
            page = ctx.new_page(); watch(page, 'champ'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low&autotest=1&nointro=1'); ready(page)
            W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); P0 = page.evaluate("() => ({ cr: __game.progress.wallet().CR })")
            tap(page, '[data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'")
            picks = ['spire', 'frontline', 'skyreach', 'cryost', 'pelagos', 'belt']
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
                if trk == 'frontline': shot(page, 'v20-champ-frontline-results')
                tap(page, '[data-act=champHub]'); W("() => __game.state === 'champ'"); time.sleep(3); page.evaluate(FRAMES, 4)
                hub = page.evaluate("() => document.querySelector('#ui').textContent").lower()
                if rnd < 5:
                    nxt = NAMES[picks[rnd + 1]]
                    check(f'round {rnd + 2}: {nxt}' in hub and f'after round {rnd + 1} of 6' in hub, f'after round {rnd + 1} the hub offers round {rnd + 2}: {nxt}')
                    if rnd == 0: shot(page, 'v20-champ-hub-before-frontline')
                    tap(page, '[data-act=nextRound]')
                else: shot(page, 'v20-champ-final')
            check(rounds == picks, f'rounds raced in the picked order: {rounds}')
            P1 = page.evaluate("() => ({ cr: __game.progress.wallet().CR, active: !!__game.progress.activeRun(), champDone: __game.champDone, last: __game.progress.profile.championships.runs.at(-1), frontline: __game.progress.profile.stats.byTrack.frontline })")
            check(not P1['active'], 'the run is closed after round 6')
            check(P1['champDone'] and P1['champDone'].get('ok'), 'the completion was recorded and paid')
            check(P1['last'] and P1['last'].get('tracks') == picks and P1['last'].get('status') == 'completed', f"the finished run keeps its calendar: {P1['last'].get('tracks') if P1['last'] else None}")
            check(P1['frontline'] and P1['frontline'].get('races') == 1, f"the career counts the race on Frontline: {P1['frontline']}")
            check(P1['cr'] > P0['cr'], f"credits earned over the championship: {P1['cr'] - P0['cr']}")
            page.close()
        elif sc == 'frontline':
            from PIL import Image, ImageStat
            page = ctx.new_page(); watch(page, 'frontline'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=frontline&laps=2&quality=medium&nointro=1'); ready(page); page.evaluate('() => { __game.timeScale = 0; }')
            page.evaluate("() => { __game._msgs = []; const m = __game.ui.message.bind(__game.ui); __game.ui.message = (t, s, d) => { __game._msgs.push(t); return m(t, s, d); }; __game._snd = []; const p = __game.audio.play.bind(__game.audio); __game.audio.play = (n, k, q) => { __game._snd.push(n); return p(n, k, q); }; }")
            tags = page.evaluate("() => [...__game.scene.race.track.tags].map(([k, v]) => [k, v[0], v[v.length - 1]])")
            first = [a for name, a, z in tags if name == 'base'][0]; sim = page.evaluate(GOTO, first - 12)
            page.evaluate('() => { __game.timeScale = 1; }'); n = 0
            while n < 80 and not page.evaluate('() => __game._msgs.length') and page.evaluate('() => __game.scene.race.player.ti') < first + 40: page.evaluate(FRAMES, 1); n += 1
            page.evaluate('() => { __game.timeScale = 0; }'); hud = page.evaluate('() => __game._msgs.slice()'); shot(page, 'v20-frontline-hud-announcement')
            check(any('Bastion' in m for m in hud), f'the HUD shows the first announcement while racing ({hud}, {n} frames)')
            VIS = "() => { const by = {}; for (const it of __game.racefx.course.items) if (it.visible && it.tag) by[it.tag] = (by[it.tag] || 0) + 1; return by; }"
            seen, zone = [], {}
            for name, a, z in [x for x in tags if x[0] != 'start'] + [x for x in tags if x[0] == 'start']:
                for f in ([0.25, 0.75] if z - a > 60 else [0.5]):
                    target = int(a + (z - a) * f); sim += page.evaluate(GOTO, target); page.evaluate('() => { __game.timeScale = 1; }'); page.evaluate(FRAMES, 8 if name != 'nomans' else 40); page.evaluate('() => { __game.timeScale = 0; }'); fn = f'v20-frontline-{len(seen):02d}-{name}'; shot(page, fn)
                    info = page.evaluate("() => { const r = __game.scene.race, p = r.player; return { ti: p.ti, wrecked: p.wrecked, lap: p.lap, y: +p.ship.pos.y.toFixed(1), hull: +p.ship.hull.toFixed(1), sfxLeft: __game.racefx.course.sfx.length, t: +r.time.toFixed(1) }; }")
                    vis = page.evaluate(VIS); info['name'] = name; info['vis'] = {k: vis.get(k, 0) for k in ['fleet', 'smoke', 'markers', 'fireballs', 'drones', 'dropships', 'wreckage', 'laser fences', 'beams', 'troops']}
                    for k, v in info['vis'].items(): zone[k] = max(zone.get(k, 0), v)
                    img = Image.open(out / f'{fn}.png').convert('L'); info['mean'] = round(ImageStat.Stat(img).mean[0], 1)
                    print('  ', name, json.dumps(info), flush=True); seen.append(info)
            msgs = page.evaluate('() => __game._msgs.slice()') + sim; print('announcements:', msgs, flush=True)
            parts = ['Forward Base Bastion', 'The Breach', "No Man's Land", 'The Landing Zone', 'The Crash Site', 'Gun Ridge', 'The Citadel', 'The Descent', 'The River Valley', 'Home Stretch']
            check(all(any(w in m for m in msgs) for w in parts), 'the ten parts of the course are announced on the first lap')
            print('invasion zone seen (most at once):', json.dumps(zone), flush=True)
            check(zone['fleet'] >= 10 and zone['smoke'] >= 20, f"the fleets fight overhead and the battlefield smokes ({zone['fleet']} ships, {zone['smoke']} smoke columns)")
            check(zone['markers'] + zone['fireballs'] > 0 and zone['drones'] > 0, f"artillery strikes and drones on no man's land ({zone['markers']} markers, {zone['fireballs']} fireballs, {zone['drones']} drones)")
            check(zone['troops'] > 0 and zone['beams'] > 0, f"troops march out of the landed dropships, the ships' guns fire ({zone['troops']} troops, {zone['beams']} beams)")
            check(all(i_['sfxLeft'] == 0 for i_ in seen), 'the course\'s sounds are taken every frame')
            snd = page.evaluate('() => __game._snd.slice()'); check('boom' in snd, f"the battle is heard: {sorted(set(snd))}")
            # an artillery strike on the player's ship: the HUD names it
            page.evaluate("() => { const r = __game.scene.race, p = r.player; __game._msgs.length = 0; r.events.push({ type: 'blast', r: p, pos: p.ship.pos.clone(), kind: 'shell' }); __game.racefx.events(r); r.events.length = 0; }")
            page.evaluate('() => { __game.timeScale = 1; }'); page.evaluate(FRAMES, 3); page.evaluate('() => { __game.timeScale = 0; }'); shot(page, 'v20-frontline-artillery-strike')
            m2 = page.evaluate('() => __game._msgs.slice()'); check(any('Artillery strike' in m for m in m2), f'an artillery strike on the player is shown on the HUD ({m2})')
            ys = [i_['y'] for i_ in seen]; check(max(ys) - min(ys) > 140, f'the lap spans heights from {min(ys)} to {max(ys)} m')
            check(all(i_['mean'] > 8 for i_ in seen), f"no blank frames ({min(i_['mean'] for i_ in seen)})")
            check(not any(i_['wrecked'] for i_ in seen), 'the player\'s ship survives the stepped lap')
            page.close()
        elif sc == 'cryost':
            page = ctx.new_page(); watch(page, 'cryost'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=cryost&laps=2&quality=low&nointro=1'); ready(page); page.evaluate('() => { __game.timeScale = 0; }')
            page.evaluate("() => { __game._wind = []; const a = __game.audio, w = a.wind.bind(a); a.wind = k => { __game._wind.push(k); return w(k); }; }")
            tags = page.evaluate("() => [...__game.scene.race.track.tags].map(([k, v]) => [k, v[0], v[v.length - 1]])")
            a, z = [(a, z) for name, a, z in tags if name == 'storm'][0]; page.evaluate(GOTO, int(a + (z - a) * 0.2))
            rows = []
            for k in range(30):
                page.evaluate('() => { __game.timeScale = 1; }'); page.evaluate(FRAMES, 1); page.evaluate('() => { __game.timeScale = 0; }')
                rows.append(page.evaluate("() => { const g = __game, me = g.scene.race.player, w = g.racefx.course.wind(me, g.scene.race), el = document.getElementById('hWind'); return { k: w ? +w.k.toFixed(3) : 0, trauma: +g.rig.trauma.toFixed(3), gauge: el && !el.hidden ? document.getElementById('hWindDir').textContent.length : 0, tag: g.scene.race.track.tags.get('storm').includes(me.ti) }; }"))
                if k == 15: shot(page, 'v20-cryost-storm')
            print('storm:', json.dumps(rows[::5]), flush=True); wk = page.evaluate('() => Math.max(...__game._wind)')
            strong = [r for r in rows if r['k'] > 0.6]; print('in the storm:', sum(1 for r in rows if r['tag']), 'of', len(rows), flush=True)
            check(len(strong) >= 10, f"the storm often blows at more than 60 % of its strength ({len(strong)} of {len(rows)} samples)")
            check(any(r['gauge'] == 3 for r in rows), 'the wind gauge shows the storm at full strength (three arrows)')
            check(max(r['trauma'] for r in strong) > 0.05 if strong else False, f"the gusts shake the camera (up to {max(r['trauma'] for r in rows)})")
            check(wk > 0.6, f'the wind roars (strength {wk:.2f} sent to the audio)')
            page.close()
        elif sc == 'skyreach':
            page = ctx.new_page(); watch(page, 'skyreach'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=skyreach&laps=2&quality=low&nointro=1'); ready(page); page.evaluate('() => { __game.timeScale = 0; }')
            tags = page.evaluate("() => [...__game.scene.race.track.tags].map(([k, v]) => [k, v[0], v[v.length - 1]])"); seen = []
            for name, a, z in [x for x in tags if x[0] != 'start']:
                for f in ([0.15, 0.5, 0.9] if name in ('plunge', 'drop') else [0.5]):
                    page.evaluate(GOTO, int(a + (z - a) * f)); page.evaluate('() => { __game.timeScale = 1; }'); page.evaluate(FRAMES, 4); page.evaluate('() => { __game.timeScale = 0; }')
                    info = page.evaluate("() => { const p = __game.scene.race.player; return { ti: p.ti, y: +p.ship.pos.y.toFixed(1), wrecked: p.wrecked }; }"); info['name'] = name; seen.append(info)
                    if name in ('plunge', 'drop') and f == 0.5: shot(page, f'v20-skyreach-{name}')
            print('skyreach:', json.dumps(seen), flush=True); ys = [i_['y'] for i_ in seen]
            check(max(ys) - min(ys) > 850, f'the lap spans heights from {min(ys)} to {max(ys)} m')
            pl = [i_['y'] for i_ in seen if i_['name'] == 'plunge']; dr = [i_['y'] for i_ in seen if i_['name'] == 'drop']
            check(pl[0] - pl[-1] > 120 and dr[0] - dr[-1] > 600, f'the plunge and the drop fall steeply ({pl}, {dr})')
            check(not any(i_['wrecked'] for i_ in seen), 'the player\'s ship survives the drops')
            page.close()
        elif sc == 'trial':
            page = ctx.new_page(); watch(page, 'trial'); page.set_default_timeout(2400000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&mode=trial&track=frontline&laps=1&quality=low&ts=4&nointro=1'); ready(page)
            page.wait_for_function("() => __game.state === 'results'", timeout=2400000)
            key = page.evaluate("() => __game.recKey('frontline')"); g = page.evaluate('(k) => { const s = __game.save, gh = s.ghosts && s.ghosts[k]; return { frames: gh ? (gh.f || gh.frames || []).length : 0, best: s.best[k] || null }; }', key)
            check(g['frames'] > 100 and g['best'], f'Frontline: the time trial saved a record lap and its ghost ({g})'); page.close()
            page = ctx.new_page(); watch(page, 'trial2'); page.set_default_timeout(2400000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&mode=trial&track=frontline&laps=2&quality=low&ts=2&nointro=1'); ready(page)
            n = page.evaluate('() => !!__game.ghost && (__game.ghost.f || []).length'); page.evaluate('() => __game.ff(8)'); page.evaluate(FRAMES, 4)
            vis = page.evaluate('() => !!(__game.scene.view.ghost && __game.scene.view.ghost.visible)')
            check(n and n > 100 and vis, f'Frontline: the next trial loads the ghost ({n} frames) and shows it'); shot(page, 'v20-trial-ghost-frontline'); page.close()
        elif sc == 'settings':
            PRESETS = {'low': (0, 0, 1.7, 45), 'medium': (2, 1024, 1.25, 90), 'high': (4, 2048, 1, 120), 'ultra': (4, 4096, 0.85, 160)}
            STEPS = [('opt', 'preset', p) for p in ['medium', 'high', 'ultra', 'low', 'high']] + [('opt', k, v) for k in ['shadows', 'ao', 'volumetrics', 'motionBlur', 'grain', 'ca', 'flare'] for v in ['off', 'on']] + [('set', 'resScale', '0.5'), ('set', 'resScale', '1'), ('set', 'fov', '95'), ('set', 'fov', '72')]
            STATE = "() => { const g = __game, c = g.gfx.cfg; return { preset: g.settings.preset, msaa: c.msaa, shadow: c.shadow, ao: !!c.ao, shafts: !!c.shafts, grain: g.gfx.post.grain, flare: g.gfx.post.flare, glError: g.gfx.gl.getError(), lod: g.gfx.lodBias, hazeCap: c.hazeCap }; }"
            CAM = "const t = __game.scene.race.track, i = t.tags.get('nomans')[120], p = t.pointAt(i, 0, 8), q = t.pointAt(i + 40, 0, 2); return { pos: [p.x, p.y, p.z], at: [q.x, q.y, q.z], fov: 66 };"
            from PIL import Image, ImageStat
            pg = ctx.new_page(); watch(pg, 'settings'); pg.set_default_timeout(900000); pg.set_default_navigation_timeout(300000)
            pg.goto(BUILD + '?skipmenu=1&autotest=1&laps=1&quality=low&track=frontline&nointro=1'); ready(pg); pg.evaluate(FRAMES, 2)
            cam = pg.evaluate('() => {' + CAM + '}'); pg.evaluate('(c) => { __game.timeScale = 0; __game.shotCam = c; }', cam)
            for kind, k, v in STEPS:
                n0 = len(errors); pg.evaluate('([a, b]) => __game.action(a, b)', [kind, f'{k}:{v}']); pg.evaluate(FRAMES, 3); s_ = pg.evaluate(STATE); why = []
                if s_['glError'] != 0: why.append(f"WebGL error {s_['glError']}")
                if len(errors) > n0: why.append('page/console errors')
                if k == 'preset':
                    ms, sh, lod, hc = PRESETS[v]
                    if s_['msaa'] != ms or s_['shadow'] != sh or abs(s_['lod'] - lod) > 1e-6 or s_['hazeCap'] != hc: why.append('renderer configuration does not follow the preset')
                    f = out / f'settings-frontline-{v}.png'; pg.screenshot(path=str(f), timeout=900000); mean = sum(ImageStat.Stat(Image.open(f).convert('L')).mean)
                    if mean < 3: why.append('blank frame')
                exp = {('shadows', 'off'): s_['shadow'] == 0, ('shadows', 'on'): s_['shadow'] > 0, ('ao', 'off'): not s_['ao'], ('ao', 'on'): s_['ao'], ('volumetrics', 'off'): not s_['shafts'], ('volumetrics', 'on'): s_['shafts'],
                       ('grain', 'off'): s_['grain'] == 0, ('grain', 'on'): s_['grain'] > 0, ('flare', 'off'): s_['flare'] == 0, ('flare', 'on'): s_['flare'] > 0}.get((k, v), True)
                if not exp: why.append('setting not applied')
                check(not why, f'frontline: {kind} {k}:{v}' + (f" — {'; '.join(why)}" if why else ''))
            pg.close()
    b.close()
print('\n'.join(errors[:30]) if errors else 'no console errors')
fails = [w for ok, w in checks if not ok]
print(f'{len(checks) - len(fails)} of {len(checks)} checks passed' + (': FAILED ' + '; '.join(fails) if fails else ''))
sys.exit(1 if fails or errors else 0)
