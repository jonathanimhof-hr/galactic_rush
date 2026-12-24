"""Galactic Rush V23 browser playtests for V23 (headless Chromium, software WebGL: frame rates here mean nothing). Runs
the built game (dist/galactic-rush-v23.html, or GR_BUILD) through its own menus and race flow.
usage: python3 tests/v23-playtest.py menus|champ|vashti|dune|skyreach|trial|settings|all [outdir]
  menus      title -> hangar -> course select (fourteen courses: Halo of Vashti fourth, Dune Expanse last) -> a race on
             Dune Expanse; quit; the championship screen offers the same fourteen
  champ      a whole championship through the menus with Dune Expanse, Halo of Vashti and Skyreach in the calendar (1 lap,
             autopilot, fast-forwarded): rounds in the picked order, the hub names the next round, the run closes
  vashti     the grid in the carrier's hangar, the launch out of its bow; the parts named on the first lap; the battle over
             race time (bolts, flak, fighters shot down) drawn as the simulation has it; frames of the hangar, the launch, the
             battle line, the flagship's halo and the broken cruiser
  dune       the parts named on the first lap; the field leaps off the crests (airborne over the sand); the storm thickens
             the air; the sandworm out of the sand during a breach, drawn as the simulation has it; frames of each
  skyreach   the harbour town loads; frames of its streets and square from the course and above
  trial      a time trial on Dune Expanse saves a record and a ghost lap; the next trial loads and shows the ghost
  settings   every preset and graphics toggle switched at run time on Dune Expanse (renderer configuration, WebGL errors,
             page errors, blank frames)"""
import sys, json, time, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galactic-rush-v23.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'menus'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr16'); out.mkdir(parents=True, exist_ok=True)
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
ALL14 = ['foundry', 'belt', 'spire', 'vashti', 'pelagos', 'ignara', 'canopy', 'nexus', 'eden', 'cryost', 'skyreach', 'ascension', 'frontline', 'dune']
NAMES = {'foundry': 'foundry trench', 'belt': 'cinder belt', 'spire': 'neon spire', 'vashti': 'halo of vashti', 'pelagos': 'pelagos', 'ignara': 'ignara', 'canopy': 'verdant canopy', 'nexus': 'orbital nexus', 'eden': 'eden prime', 'cryost': 'cryost', 'skyreach': 'skyreach', 'ascension': 'ascension', 'frontline': 'frontline', 'dune': 'dune expanse'}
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
scenarios = ['menus', 'champ', 'vashti', 'dune', 'skyreach', 'trial', 'settings'] if scenario == 'all' else [scenario]

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 960, 'height': 540})
    for sc in scenarios:
        print('==', sc, flush=True)
        if sc == 'menus':
            page = ctx.new_page(); watch(page, 'menus'); page.set_default_timeout(600000); page.goto(BUILD + '?quality=low'); ready(page)
            W = lambda cond, t=600000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); check('Galactic Rush V23' in page.title(), f'page title: {page.title()}')
            page.keyboard.press('Enter'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'")
            ids = page.evaluate("() => [...document.querySelectorAll('[data-act=track]')].map(e => e.dataset.arg)")
            check(ids == ALL14, f'course select lists fourteen courses, Halo of Vashti fourth, Dune Expanse last: {ids}')
            card = page.evaluate("() => { const e = document.querySelector('[data-act=track][data-arg=dune]'); return e ? e.textContent : ''; }").lower()
            check('dune expanse' in card and 'sandworm' in card, 'its card names it and describes it')
            page.eval_on_selector('[data-act=track][data-arg=dune]', "e => e.scrollIntoView({ block: 'center' })"); bb = page.eval_on_selector('[data-act=track][data-arg=dune]', 'e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }')
            page.mouse.move(bb[0], bb[1]); page.mouse.click(bb[0], bb[1]); W("() => __game.opts.track === 'dune'")  # the pointer on the card itself: a hover elsewhere after the list scrolls must not preview another course
            try: W("() => __game.scene && __game.scene.id === 'dune'", 120000)
            except Exception: pass
            page.evaluate(SCROLL); page.evaluate(FRAMES, 3); shot(page, 'v23-menu-course-select-dune')
            prev = page.evaluate("() => __game.scene && __game.scene.id"); check(prev == 'dune', f'the menu preview flies over Dune Expanse ({prev})')
            tap(page, '[data-act=laps][data-arg=\"1\"]'); W('() => __game.opts.laps === 1')
            tap(page, '[data-act=start]'); W("() => __game.state === 'intro'"); page.evaluate(FRAMES, 4); shot(page, 'v23-dune-flyover')
            page.keyboard.press('Space'); W("() => __game.state === 'race'"); check(st(page)['track'] == 'dune', 'a race on Dune Expanse starts from the menus')
            W('() => __game.scene.race.time > 0', 300000); page.evaluate(FRAMES, 4); s1 = st(page); check(s1['t'] and s1['t'] > 0, f"the race clock runs after the countdown ({s1['t']} s)"); shot(page, 'v23-dune-race-start')
            page.keyboard.press('Escape'); W("() => __game.state === 'paused'"); tap(page, '[data-act=menu]'); W("() => __game.state === 'title'"); check(True, 'quit to the menu from the pause menu')
            tap(page, '[data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'"); time.sleep(2)
            cards = page.evaluate("() => [...document.querySelectorAll('#ui .card[data-act=champPick]')].map(e => e.dataset.arg)")
            check(cards == ALL14, f'the championship screen offers the same fourteen courses: {cards}')
            t2 = page.evaluate("() => document.querySelector('#ui').textContent").lower(); check('pick six of the 14 courses' in t2, 'the screen asks for six of the fourteen courses')
            page.close()
        elif sc == 'champ':
            page = ctx.new_page(); watch(page, 'champ'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low&autotest=1&nointro=1'); ready(page)
            W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); P0 = page.evaluate("() => ({ cr: __game.progress.wallet().CR })")
            tap(page, '[data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'")
            picks = ['dune', 'vashti', 'skyreach', 'spire', 'pelagos', 'belt']
            for trk in picks: tap(page, f'#ui .card[data-arg={trk}]'); time.sleep(0.4)
            W("() => (__game.opts.champTracks || []).length === 6"); tap(page, '[data-act=laps][data-arg=\"1\"]'); W('() => __game.opts.laps === 1')
            tap(page, '[data-act=start]'); rounds = []
            for rnd in range(6):
                W("() => __game.state === 'race' || __game.state === 'intro'")
                if page.evaluate("() => __game.state") == 'intro': page.keyboard.press('Space')
                trk = page.evaluate('() => __game.scene.race.track.id'); page.evaluate('() => __game.ff(200)')
                W("() => __game.state === 'results'"); time.sleep(2)
                rounds.append(trk); print('round', rnd + 1, trk, flush=True)
                if trk == 'dune': shot(page, 'v23-champ-dune-results')
                tap(page, '[data-act=champHub]'); W("() => __game.state === 'champ'"); time.sleep(3); page.evaluate(FRAMES, 4)
                hub = page.evaluate("() => document.querySelector('#ui').textContent").lower()
                if rnd < 5:
                    nxt = NAMES[picks[rnd + 1]]
                    check(f'round {rnd + 2}: {nxt}' in hub and f'after round {rnd + 1} of 6' in hub, f'after round {rnd + 1} the hub offers round {rnd + 2}: {nxt}')
                    tap(page, '[data-act=nextRound]')
                else: shot(page, 'v23-champ-final')
            check(rounds == picks, f'rounds raced in the picked order: {rounds}')
            P1 = page.evaluate("() => ({ cr: __game.progress.wallet().CR, active: !!__game.progress.activeRun(), champDone: __game.champDone, last: __game.progress.profile.championships.runs.at(-1), vashti: __game.progress.profile.stats.byTrack.vashti, ring: __game.progress.profile.stats.byTrack.ring, dune: __game.progress.profile.stats.byTrack.dune })")
            check(not P1['active'], 'the run is closed after round 6')
            check(P1['champDone'] and P1['champDone'].get('ok'), 'the completion was recorded and paid')
            check(P1['last'] and P1['last'].get('tracks') == picks and P1['last'].get('status') == 'completed', f"the finished run keeps its calendar: {P1['last'].get('tracks') if P1['last'] else None}")
            check(P1['dune'] and P1['dune'].get('races') == 1 and P1['vashti'].get('races') == 1 and P1['ring'].get('races') == 0, f"the career counts the races on Dune Expanse and Halo of Vashti: {P1['dune']} / {P1['vashti']} / {P1['ring']}")
            check(P1['cr'] > P0['cr'], f"credits earned over the championship: {P1['cr'] - P0['cr']}")
            page.close()
        elif sc == 'vashti':
            page = ctx.new_page(); watch(page, 'vashti'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=vashti&laps=2&quality=medium&nointro=1'); ready(page); page.evaluate(FRAMES, 3); page.evaluate('() => { __game.timeScale = 0; }')
            zs = page.evaluate("() => __game.scene.race.racers.map(q => +q.ship.pos.z.toFixed(0))"); check(all(-250 < z < 440 for z in zs), f'the grid stands in the carrier\'s hangar ({zs})')
            cam = page.evaluate("() => { const t = __game.scene.race.track, a = t.pointAt(t.N - 30, 0, 6), b = t.pointAt(12, 0, 0); return { pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], fov: 66 }; }")
            page.evaluate('(c) => { __game.shotCam = c; }', cam); page.evaluate(FRAMES, 5); shot(page, 'v23-vashti-hangar-grid'); page.evaluate('() => { __game.shotCam = null; }')
            names = page.evaluate(GOTO, 1950); print('notices', names, flush=True)
            check(all(n in names for n in ['Launch', 'The Battle Line', 'The Drydock', "The Flagship's Halo", 'Through the Ring', 'Beneath the Ring', 'Back Through the Ring', 'The Broken Cruiser']), f'the parts of the route are named on the first lap: {names}')
            seen = page.evaluate("""() => { const g = __game, r = g.scene.race, c = g.racefx.course, it = tag => c.items.filter(x => x.tag === tag), s = { bolts: 0, flak: 0, fire: 0, fighters: 0, steps: 0 };
              for (let n = 0; n < 400; n++) { r.time = 40 + n * 0.1; c.update(0.1, r.time, r, g.fx, g.rig.cam, r.player); s.steps++; s.bolts += it('bolts').some(x => x.visible) ? 1 : 0; s.flak += it('flak').some(x => x.visible) ? 1 : 0; s.fire += it('fireballs').some(x => x.visible) ? 1 : 0; s.fighters = Math.max(s.fighters, it('fighters').filter(x => x.visible).length); }
              return s; }""")
            check(seen['bolts'] > 60 and seen['flak'] > 30 and seen['fire'] > 60 and seen['fighters'] >= 16, f'the battle over 40 s of race time: bolts, flak, explosions and fighters ({seen})')
            CAMS = {'launch': (100, 0, 8, 40, 0), 'line': (200, 0, 6, 40, 0), 'halo': (700, 0, 4, 30, 4), 'cruiser': (1872, 0, 4, 30, 0)}
            for nm, (i, side, up, ahead, lookUp) in CAMS.items():
                cam = page.evaluate(f"() => {{ const t = __game.scene.race.track, i = (({i} % t.N) + t.N) % t.N, a = t.pointAt(i, {side}, {up}), b = t.pointAt((i + {ahead}) % t.N, 0, {lookUp}); return {{ pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], fov: 66 }}; }}")
                page.evaluate('(c) => { __game.shotCam = c; }', cam); page.evaluate(FRAMES, 5); shot(page, f'v23-vashti-{nm}')
            page.evaluate('() => { __game.shotCam = null; }'); page.close()
        elif sc == 'dune':
            page = ctx.new_page(); watch(page, 'dune'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=dune&laps=2&quality=medium&nointro=1'); ready(page); page.evaluate(FRAMES, 3); page.evaluate('() => { __game.timeScale = 0; }')
            names = page.evaluate(GOTO, 2300); print('notices', names, flush=True)
            check(all(n in names for n in ['The Great Dunes', 'The Plateau', 'Into the Canyon', 'The Temple of the First Ones', 'The Arches', 'Out of the Canyon', 'Sandstorm', 'Worm Country']), f'the parts of the course are named on the first lap: {names}')
            jump = page.evaluate("""() => { const g = __game, r = g.scene.race, t = r.track, J = new Set(t.sky.leaps.flatMap(l => t.tags.get(l.tag))); let air = 0;
              for (let n = 0; n < 120 * 60; n++) { r.step(1 / 120, null); g.racefx.events(r, true); for (const q of r.racers) { if (q.wrecked || !J.has(q.ti)) continue; const i = q.ti, u = t.nrm[i], p = q.ship.pos; air = Math.max(air, (p.x - t.pos[i].x) * u.x + (p.y - t.pos[i].y) * u.y + (p.z - t.pos[i].z) * u.z + t.h[i]); } } return +air.toFixed(1); }""")
            check(jump > 12, f'the field leaps off the crests: up to {jump} m over the sand')
            fog = page.evaluate("""() => { const g = __game, c = g.racefx.course, t = g.scene.race.track, out = {}; for (const [k, tag] of [['dunes', 'dunes'], ['storm', 'storm']]) { const ids = t.tags.get(tag), i = ids[Math.floor(ids.length * 0.5)], cam = { pos: t.pointAt(i, 0, 4), fwd: t.tan[i].clone(), up: t.nrm[i].clone(), fov: 66 };
              for (let n = 0; n < 60; n++) c.update(0.05, n * 0.05, g.scene.race, g.fx, cam, null); out[k] = c.env.fog; } return out; }""")
            check(fog['storm'] > fog['dunes'] * 20, f"the sandstorm thickens the air ({fog})")
            W0 = page.evaluate("() => { const t = __game.scene.race.track, o = t.front.worms[0]; return { i: o.i, T: 100 * o.period - o.phase + o.warn + o.rise * 0.55, n: o.n }; }")
            vis = page.evaluate("(w) => { const g = __game, r = g.scene.race, c = g.racefx.course; r.time = w.T; c.update(0.016, w.T, r, g.fx, g.rig.cam, r.player); return c.items.filter(x => x.tag === 'sandworm' && x.visible).length; }", W0)
            check(vis >= 8, f'the sandworm is out of the sand during a breach ({vis} segments drawn)')
            CAMS = {'dunes': (300, 0, 10, 40, 0, None), 'jump': (392, 0, 4, 30, 0, None), 'canyon': (870, 0, 4, 25, 0, None), 'temple': (925, 0, 4, 20, 0, None), 'arches': (1050, 0, 4, 30, 10, None), 'storm': (1500, 0, 6, 40, 0, None), 'worm': (W0['i'] - 35, 0, 8, 35, 0, W0['T'])}
            for nm, (i, side, up, ahead, lookUp, T) in CAMS.items():
                cam = page.evaluate(f"() => {{ const t = __game.scene.race.track, i = (({i} % t.N) + t.N) % t.N, a = t.pointAt(i, {side}, {up}), b = t.pointAt((i + {ahead}) % t.N, 0, {lookUp}); return {{ pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], fov: 66 }}; }}")
                if T: page.evaluate('(T) => { __game.scene.race.time = T; }', T)
                page.evaluate('(c) => { __game.shotCam = c; }', cam); page.evaluate(FRAMES, 6); shot(page, f'v23-dune-{nm}')
            page.evaluate('() => { __game.shotCam = null; }'); page.close()
        elif sc == 'skyreach':
            page = ctx.new_page(); watch(page, 'skyreach'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=skyreach&laps=1&quality=medium&nointro=1'); ready(page); page.evaluate(FRAMES, 3); page.evaluate('() => { __game.timeScale = 0; }')
            n = page.evaluate('() => __game.racefx.course.W.buildings'); check(n > 120, f'Skyreach Harbour: {n} buildings')
            for nm, cam in {'town-course': None, 'town-air': {'pos': [-40, 320, -170], 'at': [-110, 215, 124], 'fov': 60}, 'town-street': {'pos': [-80, 217, 20], 'at': [-80, 216, 200], 'fov': 66}}.items():
                if cam is None: cam = page.evaluate("() => { const t = __game.scene.race.track, a = t.pointAt(8, 0, 5), b = t.pointAt(38, 45, 4); return { pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], fov: 66 }; }")
                page.evaluate('(c) => { __game.shotCam = c; }', cam); page.evaluate(FRAMES, 5); shot(page, f'v23-skyreach-{nm}')
            page.evaluate('() => { __game.shotCam = null; }'); page.close()
        elif sc == 'trial':
            page = ctx.new_page(); watch(page, 'trial'); page.set_default_timeout(2400000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&mode=trial&track=dune&laps=1&quality=low&ts=4&nointro=1'); ready(page)
            page.wait_for_function("() => __game.state === 'results'", timeout=2400000)
            key = page.evaluate("() => __game.recKey('dune')"); g = page.evaluate('(k) => { const s = __game.save, gh = s.ghosts && s.ghosts[k]; return { frames: gh ? (gh.f || gh.frames || []).length : 0, best: s.best[k] || null }; }', key)
            check(g['frames'] > 100 and g['best'], f'Dune Expanse: the time trial saved a record lap and its ghost ({g})'); page.close()
            page = ctx.new_page(); watch(page, 'trial2'); page.set_default_timeout(2400000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&mode=trial&track=dune&laps=2&quality=low&ts=2&nointro=1'); ready(page)
            n = page.evaluate('() => !!__game.ghost && (__game.ghost.f || []).length'); page.evaluate('() => __game.ff(8)'); page.evaluate(FRAMES, 4)
            vis = page.evaluate('() => !!(__game.scene.view.ghost && __game.scene.view.ghost.visible)')
            check(n and n > 100 and vis, f'Dune Expanse: the next trial loads the ghost ({n} frames) and shows it'); shot(page, 'v23-trial-ghost-dune'); page.close()
        elif sc == 'settings':
            PRESETS = {'low': (0, 0, 1.7, 45), 'medium': (2, 1024, 1.25, 90), 'high': (4, 2048, 1, 120), 'ultra': (4, 4096, 0.85, 160)}
            STEPS = [('opt', 'preset', p) for p in ['medium', 'high', 'ultra', 'low', 'high']] + [('opt', k, v) for k in ['shadows', 'ao', 'volumetrics', 'motionBlur', 'grain', 'ca', 'flare'] for v in ['off', 'on']] + [('set', 'resScale', '0.5'), ('set', 'resScale', '1'), ('set', 'fov', '95'), ('set', 'fov', '72')]
            STATE = "() => { const g = __game, c = g.gfx.cfg; return { preset: g.settings.preset, msaa: c.msaa, shadow: c.shadow, ao: !!c.ao, shafts: !!c.shafts, grain: g.gfx.post.grain, flare: g.gfx.post.flare, glError: g.gfx.gl.getError(), lod: g.gfx.lodBias, hazeCap: c.hazeCap }; }"
            from PIL import Image, ImageStat
            pg = ctx.new_page(); watch(pg, 'settings'); pg.set_default_timeout(900000); pg.set_default_navigation_timeout(300000)
            pg.goto(BUILD + '?skipmenu=1&autotest=1&laps=1&quality=low&track=dune&nointro=1'); ready(pg); pg.evaluate(FRAMES, 2)
            cam = pg.evaluate("() => { const t = __game.scene.race.track, a = t.pointAt(300, 0, 6), b = t.pointAt(330, 0, 0); return { pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], fov: 66 }; }"); pg.evaluate('(c) => { __game.timeScale = 0; __game.shotCam = c; }', cam)
            for kind, k, v in STEPS:
                n0 = len(errors); pg.evaluate('([a, b]) => __game.action(a, b)', [kind, f'{k}:{v}']); pg.evaluate(FRAMES, 3); s_ = pg.evaluate(STATE); why = []
                if s_['glError'] != 0: why.append(f"WebGL error {s_['glError']}")
                if len(errors) > n0: why.append('page/console errors')
                if k == 'preset':
                    ms, sh, lod, hc = PRESETS[v]
                    if s_['msaa'] != ms or s_['shadow'] != sh or abs(s_['lod'] - lod) > 1e-6 or s_['hazeCap'] != hc: why.append('renderer configuration does not follow the preset')
                    f = out / f'settings-dune-{v}.png'; pg.screenshot(path=str(f), timeout=900000); mean = sum(ImageStat.Stat(Image.open(f).convert('L')).mean)
                    if mean < 3: why.append('blank frame')
                exp = {('shadows', 'off'): s_['shadow'] == 0, ('shadows', 'on'): s_['shadow'] > 0, ('ao', 'off'): not s_['ao'], ('ao', 'on'): s_['ao'], ('volumetrics', 'off'): not s_['shafts'], ('volumetrics', 'on'): s_['shafts'],
                       ('grain', 'off'): s_['grain'] == 0, ('grain', 'on'): s_['grain'] > 0, ('flare', 'off'): s_['flare'] == 0, ('flare', 'on'): s_['flare'] > 0}.get((k, v), True)
                if not exp: why.append('setting not applied')
                check(not why, f'dune: {kind} {k}:{v}' + (f" — {'; '.join(why)}" if why else ''))
            pg.close()
    b.close()
print('\n'.join(errors[:30]) if errors else 'no console errors')
fails = [w for ok, w in checks if not ok]
print(f'{len(checks) - len(fails)} of {len(checks)} checks passed' + (': FAILED ' + '; '.join(fails) if fails else ''))
sys.exit(1 if fails or errors else 0)
