"""Galactic Rush V25 browser playtests for V25 (headless Chromium, software WebGL: frame rates here mean nothing). Runs
the built game (dist/galactic-rush-v25.html, or GR_BUILD) through its own menus and race flow.
usage: python3 tests/v25-playtest.py menus|champ|cruiser|dune|trial|settings|all [outdir]
  menus      title -> hangar -> course select (sixteen courses: the Battlecruiser last) -> a race on the Battlecruiser;
             quit; the championship screen offers the same sixteen
  champ      a whole championship through the menus with the Battlecruiser, Dune Expanse and Atlantis in the calendar
             (1 lap, autopilot, fast-forwarded): rounds in the picked order, the hub names the next round, the run closes,
             the career counts the new courses
  cruiser    the parts named on the first lap; the field dives straight down two lift shafts and climbs straight up the
             other two; the conduits burst and wreckage falls where the simulation has them; frames of every part of the lap
  dune       Dune Expanse's new canyon named on the first lap (the slot, the dry falls, the temple, its hall and sanctuary,
             the gorge); no ship ever below the sand; frames of the slot and the temple
  trial      a time trial on the Battlecruiser saves a record and a ghost lap; the next trial loads and shows the ghost
  settings   every preset and graphics toggle switched at run time on the Battlecruiser (renderer configuration, WebGL
             errors, page errors, blank frames)"""
import sys, json, time, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galactic-rush-v25.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'menus'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr16'); out.mkdir(parents=True, exist_ok=True)
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
ALL16 = ['foundry', 'belt', 'spire', 'vashti', 'pelagos', 'ignara', 'canopy', 'nexus', 'eden', 'cryost', 'skyreach', 'ascension', 'frontline', 'dune2', 'atlantis2', 'cruiser']
NAMES = {'cruiser': 'battlecruiser', 'atlantis2': 'atlantis', 'dune2': 'dune expanse', 'foundry': 'foundry trench', 'belt': 'cinder belt', 'spire': 'neon spire', 'vashti': 'halo of vashti', 'pelagos': 'pelagos', 'ignara': 'ignara', 'canopy': 'verdant canopy', 'nexus': 'orbital nexus', 'eden': 'eden prime', 'cryost': 'cryost', 'skyreach': 'skyreach', 'ascension': 'ascension', 'frontline': 'frontline', 'dune': 'dune expanse'}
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
scenarios = ['menus', 'champ', 'cruiser', 'dune', 'trial', 'settings'] if scenario == 'all' else [scenario]

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 960, 'height': 540})
    for sc in scenarios:
        print('==', sc, flush=True)
        if sc == 'menus':
            page = ctx.new_page(); watch(page, 'menus'); page.set_default_timeout(600000); page.goto(BUILD + '?quality=low'); ready(page)
            W = lambda cond, t=600000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); check('Galactic Rush V25' in page.title(), f'page title: {page.title()}')
            page.keyboard.press('Enter'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'")
            ids = page.evaluate("() => [...document.querySelectorAll('[data-act=track]')].map(e => e.dataset.arg)")
            check(ids == ALL16, f'course select lists sixteen courses, the Battlecruiser last: {ids}')
            card = page.evaluate("() => { const e = document.querySelector('[data-act=track][data-arg=cruiser]'); return e ? e.textContent : ''; }").lower()
            check('battlecruiser' in card and 'warship' in card, 'its card names it and describes it')
            page.eval_on_selector('[data-act=track][data-arg=cruiser]', "e => e.scrollIntoView({ block: 'center' })"); bb = page.eval_on_selector('[data-act=track][data-arg=cruiser]', 'e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }')
            page.mouse.move(bb[0], bb[1]); page.mouse.click(bb[0], bb[1]); W("() => __game.opts.track === 'cruiser'")  # the pointer on the card itself: a hover elsewhere after the list scrolls must not preview another course
            try: W("() => __game.scene && __game.scene.id === 'cruiser'", 120000)
            except Exception: pass
            page.evaluate(SCROLL); page.evaluate(FRAMES, 3); shot(page, 'v25-menu-course-select-cruiser')
            prev = page.evaluate("() => __game.scene && __game.scene.id"); check(prev == 'cruiser', f'the menu preview shows the Battlecruiser ({prev})')
            tap(page, '[data-act=laps][data-arg=\"1\"]'); W('() => __game.opts.laps === 1')
            tap(page, '[data-act=start]'); W("() => __game.state === 'intro'"); page.evaluate(FRAMES, 4); shot(page, 'v25-cruiser-flyover')
            page.keyboard.press('Space'); W("() => __game.state === 'race'"); check(st(page)['track'] == 'cruiser', 'a race on the Battlecruiser starts from the menus')
            W('() => __game.scene.race.time > 0', 300000); page.evaluate(FRAMES, 4); s1 = st(page); check(s1['t'] and s1['t'] > 0, f"the race clock runs after the countdown ({s1['t']} s)"); shot(page, 'v25-cruiser-race-start')
            page.keyboard.press('Escape'); W("() => __game.state === 'paused'"); tap(page, '[data-act=menu]'); W("() => __game.state === 'title'"); check(True, 'quit to the menu from the pause menu')
            tap(page, '[data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'"); time.sleep(2)
            cards = page.evaluate("() => [...document.querySelectorAll('#ui .card[data-act=champPick]')].map(e => e.dataset.arg)")
            check(cards == ALL16, f'the championship screen offers the same sixteen courses: {cards}')
            t2 = page.evaluate("() => document.querySelector('#ui').textContent").lower(); check('pick six of the 16 courses' in t2, 'the screen asks for six of the sixteen courses')
            page.close()
        elif sc == 'champ':
            page = ctx.new_page(); watch(page, 'champ'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low&autotest=1&nointro=1'); ready(page)
            W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); P0 = page.evaluate("() => ({ cr: __game.progress.wallet().CR })")
            tap(page, '[data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'")
            picks = ['cruiser', 'dune2', 'atlantis2', 'spire', 'pelagos', 'belt']
            for trk in picks: tap(page, f'#ui .card[data-arg={trk}]'); time.sleep(0.4)
            W("() => (__game.opts.champTracks || []).length === 6"); tap(page, '[data-act=laps][data-arg=\"1\"]'); W('() => __game.opts.laps === 1')
            tap(page, '[data-act=start]'); rounds = []
            for rnd in range(6):
                W("() => __game.state === 'race' || __game.state === 'intro'")
                if page.evaluate("() => __game.state") == 'intro': page.keyboard.press('Space')
                trk = page.evaluate('() => __game.scene.race.track.id'); page.evaluate('() => __game.ff(200)')
                W("() => __game.state === 'results'"); time.sleep(2)
                rounds.append(trk); print('round', rnd + 1, trk, flush=True)
                if trk == 'cruiser': shot(page, 'v25-champ-cruiser-results')
                tap(page, '[data-act=champHub]'); W("() => __game.state === 'champ'"); time.sleep(3); page.evaluate(FRAMES, 4)
                hub = page.evaluate("() => document.querySelector('#ui').textContent").lower()
                if rnd < 5:
                    nxt = NAMES[picks[rnd + 1]]
                    check(f'round {rnd + 2}: {nxt}' in hub and f'after round {rnd + 1} of 6' in hub, f'after round {rnd + 1} the hub offers round {rnd + 2}: {nxt}')
                    tap(page, '[data-act=nextRound]')
                else: shot(page, 'v25-champ-final')
            check(rounds == picks, f'rounds raced in the picked order: {rounds}')
            P1 = page.evaluate("() => ({ cr: __game.progress.wallet().CR, active: !!__game.progress.activeRun(), champDone: __game.champDone, last: __game.progress.profile.championships.runs.at(-1), vashti: __game.progress.profile.stats.byTrack.vashti, ring: __game.progress.profile.stats.byTrack.ring, atlantis: __game.progress.profile.stats.byTrack.atlantis2, dune: __game.progress.profile.stats.byTrack.dune2, cruiser: __game.progress.profile.stats.byTrack.cruiser })")
            check(not P1['active'], 'the run is closed after round 6')
            check(P1['champDone'] and P1['champDone'].get('ok'), 'the completion was recorded and paid')
            check(P1['last'] and P1['last'].get('tracks') == picks and P1['last'].get('status') == 'completed', f"the finished run keeps its calendar: {P1['last'].get('tracks') if P1['last'] else None}")
            check(P1['cruiser'] and P1['cruiser'].get('races') == 1 and P1['atlantis'].get('races') == 1 and P1['dune'].get('races') == 1, f"the career counts the races on the Battlecruiser, Atlantis and Dune Expanse: {P1['cruiser']} / {P1['atlantis']} / {P1['dune']}")
            check(P1['cr'] > P0['cr'], f"credits earned over the championship: {P1['cr'] - P0['cr']}")
            page.close()
        elif sc == 'cruiser':
            page = ctx.new_page(); watch(page, 'cruiser'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=cruiser&laps=2&quality=medium&nointro=1'); ready(page); page.evaluate(FRAMES, 3); page.evaluate('() => { __game.timeScale = 0; }')
            ori = page.evaluate("""() => { const g = __game, r = g.scene.race, t = r.track, dn = new Set([...t.tags.get('lift1'), ...t.tags.get('lift3')]), upS = new Set([...t.tags.get('lift2'), ...t.tags.get('lift4')]), out = { down: 0, up: 0, names: [] }, c = g.racefx.course, p = r.player;
              for (let n = 0; n < 120 * 220; n++) { if (p.lap > 1 && p.ti > 100) break; r.step(1 / 120, null); g.racefx.events(r, true); if (c.notice) { const m = c.notice(p, r); if (m) out.names.push(m.text); }
                for (const q of r.racers) { if (q.wrecked) continue; const fy = new (q.ship.pos.constructor)(0, 0, 1).applyQuat(q.ship.quat).y; if (dn.has(q.ti)) out.down = Math.min(out.down, fy); if (upS.has(q.ti)) out.up = Math.max(out.up, fy); } }
              return out; }""")
            print('notices', ori['names'], flush=True)
            check(all(n in ori['names'] for n in ['Gun Deck Corridors', 'Lift Shaft', 'The Reactor', 'Coolant Conduits', 'Starboard Hangar: Hull Breach', 'Assembly Hall', 'Main Battery', 'Cargo Hold', 'Engine Room', 'The Spine', 'Shield Generator']), f"the parts are named on the first lap: {ori['names']}")
            check(ori['down'] < -0.97 and ori['up'] > 0.97, f"the field dives straight down two lift shafts (nose {ori['down']:.3f}) and climbs straight up the others ({ori['up']:.3f})")
            seen = page.evaluate("""() => { const g = __game, r = g.scene.race, c = g.racefx.course, it = tag => c.items.filter(x => x.tag === tag), s = { blasts: 0, falling: 0, steps: 0 }; r.state = 'racing';
              for (let n = 0; n < 300; n++) { r.time = 30 + n * 0.1; c.update(0.1, r.time, r, g.fx, g.rig.cam, r.player); s.steps++; s.blasts += it('fireballs').some(x => x.visible) ? 1 : 0; s.falling += it('falling').some(x => x.visible) ? 1 : 0; }
              return s; }""")
            check(seen['blasts'] > 20 and seen['falling'] > 10, f'over 30 s of race time the conduits burst and wreckage falls ({seen})')
            CAMS = {'start': (20, 0, 8, 20, 8), 'mouth': (30, 20, 10, 0, 10), 'deck': (100, 0, 4, 18, 5), 'lift': (270, 0, 3, 10, 3), 'reactor': (320, 0, 6, 20, 8), 'conduit': (400, 0, 3, 14, 3), 'breach': (630, 10, 8, 0, 8),
                    'hall': (850, 0, 5, 22, 5), 'battery': (1020, 0, 6, 20, 6), 'cargo': (1190, 0, 6, 22, 6), 'engine': (1450, 0, 6, 24, 8), 'spine': (1720, 0, 4, 22, 4), 'shield': (1850, 0, 6, 20, 6)}
            for nm, (i, side, up, ahead, lookUp) in CAMS.items():
                cam = page.evaluate(f"() => {{ const t = __game.scene.race.track, i = (({i} % t.N) + t.N) % t.N, a = t.pointAt(i, {side}, {up}), b = t.pointAt((i + {ahead}) % t.N, 0, {lookUp}), u = t.nrm[i]; return {{ pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], up: [u.x, u.y, u.z], fov: 68 }}; }}")
                page.evaluate('(c) => { __game.shotCam = c; }', cam); page.evaluate(FRAMES, 30); shot(page, f'v25-cruiser-{nm}')
            page.evaluate('() => { __game.shotCam = null; }'); page.close()
        elif sc == 'dune':
            page = ctx.new_page(); watch(page, 'dune'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=dune2&laps=2&quality=medium&nointro=1'); ready(page); page.evaluate(FRAMES, 3); page.evaluate('() => { __game.timeScale = 0; }')
            ori = page.evaluate("""() => { const g = __game, r = g.scene.race, t = r.track, out = { names: [], under: 999 }, c = g.racefx.course, p = r.player;
              for (let n = 0; n < 120 * 200; n++) { if (p.lap > 1 && p.ti > 100) break; r.step(1 / 120, null); g.racefx.events(r, true); if (c.notice) { const m = c.notice(p, r); if (m) out.names.push(m.text); }
                for (const q of r.racers) { if (q.wrecked) continue; const i = q.ti, f = t.pos[i], nn = t.nrm[i], s = q.ship.pos, y = (s.x - f.x) * nn.x + (s.y - f.y) * nn.y + (s.z - f.z) * nn.z + t.h[i]; out.under = Math.min(out.under, y); } }
              return out; }""")
            print('notices', ori['names'], flush=True)
            check(all(n in ori['names'] for n in ['Into the Slot', 'Dry Falls', 'The Temple of the First Ones', 'The Great Hall', 'The Sanctuary', 'The Gorge']), f"the new canyon is named on the first lap: {ori['names']}")
            check(ori['under'] > 1, f"no ship ever below the floor of the course: the lowest a ship's centre flew over the floor anywhere on the lap: {ori['under']:.2f} m")
            CAMS = {'wash': (730, 0, 4, 24, 2), 'slot': (800, 0, 2, 14, 8), 'slotup': (880, 0, 2, 8, 40), 'falls': (920, 0, 5, 25, -4), 'facade': (995, 0, 2, 14, 22), 'hall': (1040, 6, 3, 28, 4), 'gorge': (1200, 0, 6, 40, 4), 'dunes': (420, 0, 6, 40, 4)}
            for nm, (i, side, up, ahead, lookUp) in CAMS.items():
                cam = page.evaluate(f"() => {{ const t = __game.scene.race.track, i = (({i} % t.N) + t.N) % t.N, a = t.pointAt(i, {side}, {up}), b = t.pointAt((i + {ahead}) % t.N, 0, {lookUp}), u = t.nrm[i]; return {{ pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], up: [u.x, u.y, u.z], fov: 68 }}; }}")
                page.evaluate('(c) => { __game.shotCam = c; }', cam); page.evaluate(FRAMES, 30); shot(page, f'v25-dune-{nm}')
            page.evaluate('() => { __game.shotCam = null; }'); page.close()
        elif sc == 'trial':
            page = ctx.new_page(); watch(page, 'trial'); page.set_default_timeout(2400000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&mode=trial&track=cruiser&laps=1&quality=low&ts=4&nointro=1'); ready(page)
            page.wait_for_function("() => __game.state === 'results'", timeout=2400000)
            key = page.evaluate("() => __game.recKey('cruiser')"); g = page.evaluate('(k) => { const s = __game.save, gh = s.ghosts && s.ghosts[k]; return { frames: gh ? (gh.f || gh.frames || []).length : 0, best: s.best[k] || null }; }', key)
            check(g['frames'] > 100 and g['best'], f'the Battlecruiser: the time trial saved a record lap and its ghost ({g})'); page.close()
            page = ctx.new_page(); watch(page, 'trial2'); page.set_default_timeout(2400000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&mode=trial&track=cruiser&laps=2&quality=low&ts=2&nointro=1'); ready(page)
            n = page.evaluate('() => !!__game.ghost && (__game.ghost.f || []).length'); page.evaluate('() => __game.ff(8)'); page.evaluate(FRAMES, 4)
            vis = page.evaluate('() => !!(__game.scene.view.ghost && __game.scene.view.ghost.visible)')
            check(n and n > 100 and vis, f'the Battlecruiser: the next trial loads the ghost ({n} frames) and shows it'); shot(page, 'v25-trial-ghost-cruiser'); page.close()
        elif sc == 'settings':
            PRESETS = {'low': (0, 0, 1.7, 45), 'medium': (2, 1024, 1.25, 90), 'high': (4, 2048, 1, 120), 'ultra': (4, 4096, 0.85, 160)}
            STEPS = [('opt', 'preset', p) for p in ['medium', 'high', 'ultra', 'low', 'high']] + [('opt', k, v) for k in ['shadows', 'ao', 'volumetrics', 'motionBlur', 'grain', 'ca', 'flare'] for v in ['off', 'on']] + [('set', 'resScale', '0.5'), ('set', 'resScale', '1'), ('set', 'fov', '95'), ('set', 'fov', '72')]
            STATE = "() => { const g = __game, c = g.gfx.cfg; return { preset: g.settings.preset, msaa: c.msaa, shadow: c.shadow, ao: !!c.ao, shafts: !!c.shafts, grain: g.gfx.post.grain, flare: g.gfx.post.flare, glError: g.gfx.gl.getError(), lod: g.gfx.lodBias, hazeCap: c.hazeCap }; }"
            from PIL import Image, ImageStat
            pg = ctx.new_page(); watch(pg, 'settings'); pg.set_default_timeout(900000); pg.set_default_navigation_timeout(300000)
            pg.goto(BUILD + '?skipmenu=1&autotest=1&laps=1&quality=low&track=cruiser&nointro=1'); ready(pg); pg.evaluate(FRAMES, 2)
            cam = pg.evaluate("() => { const t = __game.scene.race.track, a = t.pointAt(600, 0, 8), b = t.pointAt(630, 0, 4); return { pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], fov: 66 }; }"); pg.evaluate('(c) => { __game.timeScale = 0; __game.shotCam = c; }', cam)
            for kind, k, v in STEPS:
                n0 = len(errors); pg.evaluate('([a, b]) => __game.action(a, b)', [kind, f'{k}:{v}']); pg.evaluate(FRAMES, 3); s_ = pg.evaluate(STATE); why = []
                if s_['glError'] != 0: why.append(f"WebGL error {s_['glError']}")
                if len(errors) > n0: why.append('page/console errors')
                if k == 'preset':
                    ms, sh, lod, hc = PRESETS[v]
                    if s_['msaa'] != ms or s_['shadow'] != sh or abs(s_['lod'] - lod) > 1e-6 or s_['hazeCap'] != hc: why.append('renderer configuration does not follow the preset')
                    f = out / f'settings-cruiser-{v}.png'; pg.screenshot(path=str(f), timeout=900000); mean = sum(ImageStat.Stat(Image.open(f).convert('L')).mean)
                    if mean < 3: why.append('blank frame')
                exp = {('shadows', 'off'): s_['shadow'] == 0, ('shadows', 'on'): s_['shadow'] > 0, ('ao', 'off'): not s_['ao'], ('ao', 'on'): s_['ao'], ('volumetrics', 'off'): not s_['shafts'], ('volumetrics', 'on'): s_['shafts'],
                       ('grain', 'off'): s_['grain'] == 0, ('grain', 'on'): s_['grain'] > 0, ('flare', 'off'): s_['flare'] == 0, ('flare', 'on'): s_['flare'] > 0}.get((k, v), True)
                if not exp: why.append('setting not applied')
                check(not why, f'cruiser: {kind} {k}:{v}' + (f" — {'; '.join(why)}" if why else ''))
            pg.close()
    b.close()
print('\n'.join(errors[:30]) if errors else 'no console errors')
fails = [w for ok, w in checks if not ok]
print(f'{len(checks) - len(fails)} of {len(checks)} checks passed' + (': FAILED ' + '; '.join(fails) if fails else ''))
sys.exit(1 if fails or errors else 0)
