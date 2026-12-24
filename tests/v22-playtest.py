"""Galactic Rush V22 browser playtests for V22's reworks (headless Chromium, software WebGL: frame rates here mean
nothing). Runs the built game (dist/galactic-rush-v22.html, or GR_BUILD) through its own menus and race flow.
usage: python3 tests/v22-playtest.py menus|champ|vashti|classic|eden|frontline|trial|settings|all [outdir]
  menus      title -> hangar -> course select (thirteen courses, the new route of Halo of Vashti fourth, where the classic
             one was) -> a race on it; quit; the championship screen offers the same thirteen
  champ      a whole championship through the menus with Halo of Vashti, Eden Prime and Frontline in the calendar (1
             lap, autopilot, fast-forwarded): rounds in the picked order, the hub names the next round, the run closes
  vashti     the new route: its parts named on the first lap, the field through the ring and beneath it; frames at the
             carrier, the drydock, the flagship's halo, the plunge through the ring and beneath it
  classic    the classic route (raced in the online tournaments) still loads, its ring's blocks drawn with the guarded
             rock shader; a frame where V21 showed white halos with black centres
  eden       the autopilot flies through the waterfall over the tunnel's mouth: the splash heard and felt, the falls'
             roar, no drops on the lens; frames before, in and after it, and of the whole fall from the valley
  frontline  laser bolts crossing the corridor, strafing runs, crashing fighters and the air war over a stretch of race
             time: drawn as the simulation has them; frames of each
  trial      a time trial on Halo of Vashti saves a record and a ghost lap; the next trial loads and shows the ghost
  settings   every preset and graphics toggle switched at run time on Halo of Vashti (renderer configuration, WebGL
             errors, page errors, blank frames)"""
import sys, json, time, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galactic-rush-v22.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'menus'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr16'); out.mkdir(parents=True, exist_ok=True)
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
ALL13 = ['foundry', 'belt', 'spire', 'vashti', 'pelagos', 'ignara', 'canopy', 'nexus', 'eden', 'cryost', 'skyreach', 'ascension', 'frontline']
NAMES = {'foundry': 'foundry trench', 'belt': 'cinder belt', 'spire': 'neon spire', 'vashti': 'halo of vashti', 'pelagos': 'pelagos', 'ignara': 'ignara', 'canopy': 'verdant canopy', 'nexus': 'orbital nexus', 'eden': 'eden prime', 'cryost': 'cryost', 'skyreach': 'skyreach', 'ascension': 'ascension', 'frontline': 'frontline'}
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
scenarios = ['menus', 'champ', 'vashti', 'classic', 'eden', 'frontline', 'trial', 'settings'] if scenario == 'all' else [scenario]

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 960, 'height': 540})
    for sc in scenarios:
        print('==', sc, flush=True)
        if sc == 'menus':
            page = ctx.new_page(); watch(page, 'menus'); page.set_default_timeout(600000); page.goto(BUILD + '?quality=low'); ready(page)
            W = lambda cond, t=600000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); check('Galactic Rush V22' in page.title(), f'page title: {page.title()}')
            page.keyboard.press('Enter'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'")
            ids = page.evaluate("() => [...document.querySelectorAll('[data-act=track]')].map(e => e.dataset.arg)")
            check(ids == ALL13, f'course select lists thirteen courses, the new route of Halo of Vashti fourth: {ids}')
            card = page.evaluate("() => { const e = document.querySelector('[data-act=track][data-arg=vashti]'); return e ? e.textContent : ''; }").lower()
            check('halo of vashti' in card and 'figure of eight' in card, 'its card names it and describes the new route')
            page.mouse.move(4, 4); page.eval_on_selector('[data-act=track][data-arg=vashti]', 'e => e.click()'); W("() => __game.opts.track === 'vashti'")
            try: W("() => __game.scene && __game.scene.id === 'vashti'", 120000)
            except Exception: pass
            page.evaluate(SCROLL); page.evaluate(FRAMES, 3); shot(page, 'v22-menu-course-select-vashti')
            prev = page.evaluate("() => __game.scene && __game.scene.id"); check(prev == 'vashti', f'the menu preview flies over the new route ({prev})')
            tap(page, '[data-act=laps][data-arg=\"1\"]'); W('() => __game.opts.laps === 1')
            tap(page, '[data-act=start]'); W("() => __game.state === 'intro'"); page.evaluate(FRAMES, 4); shot(page, 'v22-vashti-flyover')
            page.keyboard.press('Space'); W("() => __game.state === 'race'"); check(st(page)['track'] == 'vashti', 'a race on the new route starts from the menus')
            W('() => __game.scene.race.time > 0', 300000); page.evaluate(FRAMES, 4); s1 = st(page); check(s1['t'] and s1['t'] > 0, f"the race clock runs after the countdown ({s1['t']} s)"); shot(page, 'v22-vashti-race-start')
            page.keyboard.press('Escape'); W("() => __game.state === 'paused'"); tap(page, '[data-act=menu]'); W("() => __game.state === 'title'"); check(True, 'quit to the menu from the pause menu')
            tap(page, '[data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'"); time.sleep(2)
            cards = page.evaluate("() => [...document.querySelectorAll('#ui .card[data-act=champPick]')].map(e => e.dataset.arg)")
            check(cards == ALL13, f'the championship screen offers the same thirteen courses: {cards}')
            t2 = page.evaluate("() => document.querySelector('#ui').textContent").lower(); check('pick six of the 13 courses' in t2, 'the screen asks for six of the thirteen courses')
            seen = set()
            for k in range(14): tap(page, '[data-act=champRandom]'); W("() => __game.opts.champTracks.length === 6"); seen |= set(page.evaluate('() => __game.opts.champTracks'))
            check(seen <= set(ALL13) and 'ring' not in seen and len(seen) >= 12, f'Random picks from the thirteen courses, never the classic route (fourteen draws covered {sorted(seen)})')
            page.close()
        elif sc == 'champ':
            page = ctx.new_page(); watch(page, 'champ'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low&autotest=1&nointro=1'); ready(page)
            W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); P0 = page.evaluate("() => ({ cr: __game.progress.wallet().CR })")
            tap(page, '[data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'")
            picks = ['vashti', 'eden', 'frontline', 'spire', 'pelagos', 'belt']
            for trk in picks: tap(page, f'#ui .card[data-arg={trk}]'); time.sleep(0.4)
            W("() => (__game.opts.champTracks || []).length === 6"); tap(page, '[data-act=laps][data-arg=\"1\"]'); W('() => __game.opts.laps === 1')
            tap(page, '[data-act=start]'); rounds = []
            for rnd in range(6):
                W("() => __game.state === 'race' || __game.state === 'intro'")
                if page.evaluate("() => __game.state") == 'intro': page.keyboard.press('Space')
                trk = page.evaluate('() => __game.scene.race.track.id'); page.evaluate('() => __game.ff(200)')
                W("() => __game.state === 'results'"); time.sleep(2)
                rounds.append(trk); print('round', rnd + 1, trk, flush=True)
                if trk == 'vashti': shot(page, 'v22-champ-vashti-results')
                tap(page, '[data-act=champHub]'); W("() => __game.state === 'champ'"); time.sleep(3); page.evaluate(FRAMES, 4)
                hub = page.evaluate("() => document.querySelector('#ui').textContent").lower()
                if rnd < 5:
                    nxt = NAMES[picks[rnd + 1]]
                    check(f'round {rnd + 2}: {nxt}' in hub and f'after round {rnd + 1} of 6' in hub, f'after round {rnd + 1} the hub offers round {rnd + 2}: {nxt}')
                    tap(page, '[data-act=nextRound]')
                else: shot(page, 'v22-champ-final')
            check(rounds == picks, f'rounds raced in the picked order: {rounds}')
            P1 = page.evaluate("() => ({ cr: __game.progress.wallet().CR, active: !!__game.progress.activeRun(), champDone: __game.champDone, last: __game.progress.profile.championships.runs.at(-1), vashti: __game.progress.profile.stats.byTrack.vashti, ring: __game.progress.profile.stats.byTrack.ring })")
            check(not P1['active'], 'the run is closed after round 6')
            check(P1['champDone'] and P1['champDone'].get('ok'), 'the completion was recorded and paid')
            check(P1['last'] and P1['last'].get('tracks') == picks and P1['last'].get('status') == 'completed', f"the finished run keeps its calendar: {P1['last'].get('tracks') if P1['last'] else None}")
            check(P1['vashti'] and P1['vashti'].get('races') == 1 and P1['ring'].get('races') == 0, f"the career counts the race on the new route, not on the classic one: {P1['vashti']} / {P1['ring']}")
            check(P1['cr'] > P0['cr'], f"credits earned over the championship: {P1['cr'] - P0['cr']}")
            page.close()
        elif sc == 'vashti':
            page = ctx.new_page(); watch(page, 'vashti'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=vashti&laps=2&quality=medium&nointro=1'); ready(page); page.evaluate(FRAMES, 3); page.evaluate('() => { __game.timeScale = 0; }')
            names = page.evaluate(GOTO, 1700); print('notices', names, flush=True)
            check(all(n in names for n in ['The Drydock', "The Flagship's Halo", 'Through the Ring', 'Beneath the Ring', 'Back Through the Ring', 'The Graveyard']), f'the parts of the route are named on the first lap: {names}')
            ys = page.evaluate("() => { const r = __game.scene.race; return r.racers.filter(q => !q.wrecked).map(q => +q.ship.pos.y.toFixed(1)); }")
            low = page.evaluate("""() => { const g = __game, r = g.scene.race, t = r.track, seen = { below: 0, above: 0 }; for (let n = 0; n < 120 * 40; n++) { r.step(1 / 120, null); g.racefx.events(r, true); for (const q of r.racers) { if (q.wrecked) continue; if (q.ship.pos.y < -40) seen.below++; if (q.ship.pos.y > 40) seen.above++; } } return seen; }""")
            check(low['below'] > 1000 and low['above'] > 1000, f"the field flies beneath the ring and over it ({low})")
            CAMS = {'carrier': (-10, 0, 8, 40, 0), 'drydock': (300, 0, 3, 25, 0), 'halo': (600, 0, 2, 30, 0), 'dive': (812, 0, 6, 30, 0), 'beneath': (940, 0, 0, 20, 70)}
            for nm, (i, side, up, ahead, lookUp) in CAMS.items():
                cam = page.evaluate(f"() => {{ const t = __game.scene.race.track, i = (({i} % t.N) + t.N) % t.N, a = t.pointAt(i, {side}, {up}), b = t.pointAt((i + {ahead}) % t.N, 0, {lookUp}); return {{ pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], fov: 66 }}; }}")
                page.evaluate('(c) => { __game.shotCam = c; }', cam); page.evaluate(FRAMES, 5); shot(page, f'v22-vashti-{nm}')
            page.evaluate('() => { __game.shotCam = null; }'); page.close()
        elif sc == 'classic':
            page = ctx.new_page(); watch(page, 'classic'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=ring&laps=1&quality=high&nointro=1'); ready(page); page.evaluate(FRAMES, 3); page.evaluate('() => { __game.timeScale = 0; }')
            info = page.evaluate("() => { const c = __game.racefx.course, t = __game.scene.race.track; return { id: t.id, n: t.N, rocks: [...new Set(c.items.filter(it => it.mesh && it.mesh.inst && /Rock/.test(it.prog || '')).map(it => it.prog))] }; }")
            check(info['id'] == 'ring' and info['rocks'] == ['pbrRockSafe'], f'the classic route loads, its ring blocks drawn with the guarded shader: {info}')
            cam = page.evaluate("() => { const t = __game.scene.race.track, i = Math.round(t.N * 0.3), a = t.pointAt(i - 14, 0, 8), b = t.pointAt(i + 40, 0, 2); return { pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], fov: 66 }; }")
            page.evaluate('(c) => { __game.shotCam = c; }', cam); page.evaluate(FRAMES, 5); shot(page, 'v22-classic-ring-blocks')
            page.evaluate('() => { __game.shotCam = null; }'); page.close()
        elif sc == 'eden':
            page = ctx.new_page(); watch(page, 'eden'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=eden&laps=2&quality=medium&nointro=1'); ready(page); page.evaluate('() => { __game.timeScale = 0; }')
            page.evaluate("() => { __game._snd = []; const a = __game.audio, p = a.play.bind(a), f = a.falls.bind(a); a.play = (n, k, q) => { __game._snd.push(n); return p(n, k, q); }; __game._falls = 0; a.falls = k => { __game._falls = Math.max(__game._falls, k); return f(k); }; }")
            zi = page.evaluate("() => __game.scene.race.track.soft.find(s => s.kind === 'spray').i")
            page.evaluate(GOTO, zi - 40); shot(page, 'v22-eden-before-waterfall'); page.evaluate('() => { __game.timeScale = 1; }')
            n, rows = 0, []
            while n < 160:
                page.evaluate(FRAMES, 1); n += 1; r = page.evaluate("() => { const g = __game, p = g.scene.race.player; return { ti: p.ti, lens: !!document.getElementById('lens'), trauma: +g.rig.trauma.toFixed(3) }; }"); rows.append(r)
                if r['ti'] >= zi and not any(x.get('shot') for x in rows): page.evaluate('() => { __game.timeScale = 0; }'); shot(page, 'v22-eden-through-waterfall'); rows[-1]['shot'] = True; page.evaluate('() => { __game.timeScale = 1; }')
                if r['ti'] > zi + 40: break
            page.evaluate('() => { __game.timeScale = 0; }'); shot(page, 'v22-eden-after-waterfall')
            snd = page.evaluate('() => __game._snd.slice()'); falls = page.evaluate('() => __game._falls')
            check(any(r['ti'] > zi for r in rows), f'the autopilot flew through the waterfall (sample {zi})')
            check('splash' in snd, f"the splash is heard: {sorted(set(snd))}")
            check(not any(r['lens'] for r in rows), 'no drops on the lens (no lens canvas at all)')
            check(max(r['trauma'] for r in rows if r['ti'] >= zi - 2) > 0.1, f"the camera is shaken ({max(r['trauma'] for r in rows if r['ti'] >= zi - 2)})")
            check(falls > 0.6, f'the falls roar near it (up to {falls:.2f} of full)')
            A = page.evaluate("() => { const A = __game.racefx.course.W.archAt; return { lip: [A.top.x, A.top.y, A.top.z], base: [A.base.x, A.base.y, A.base.z] }; }")
            cam = {'pos': [A['lip'][0] + 36, 120, A['lip'][2] + 200], 'at': [A['lip'][0], (A['lip'][1] + A['base'][1]) / 2, A['lip'][2] + 12], 'fov': 62}
            page.evaluate('(c) => { __game.shotCam = c; __game.timeScale = 1; }', cam); page.evaluate(FRAMES, 6); page.evaluate('() => { __game.timeScale = 0; }'); shot(page, 'v22-eden-waterfall-from-the-valley')
            page.evaluate('() => { __game.shotCam = null; }'); page.close()
        elif sc == 'frontline':
            page = ctx.new_page(); watch(page, 'frontline'); page.set_default_timeout(900000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&track=frontline&laps=2&quality=medium&nointro=1'); ready(page)
            page.wait_for_function('() => __game.scene.race.state === "racing"', timeout=600000); page.evaluate('() => { __game.timeScale = 0; }')
            seen = page.evaluate("""() => { const g = __game, r = g.scene.race, c = g.racefx.course, it = tag => c.items.filter(x => x.tag === tag), s = { bolts: 0, fighters: 0, gunships: 0, wreckage: 0, steps: 0 };
              for (let n = 0; n < 400; n++) { r.time = 40 + n * 0.1; c.update(0.1, r.time, r, g.fx, g.rig.cam, r.player); s.steps++; s.bolts += it('bolts').filter(x => x.visible).length > 0 ? 1 : 0; s.fighters = Math.max(s.fighters, it('fighters').filter(x => x.visible).length); s.gunships = Math.max(s.gunships, it('gunships').filter(x => x.visible).length); s.wreckage += it('wreckage').filter(x => x.visible).length > 0 ? 1 : 0; }
              return s; }""")
            check(seen['bolts'] > 60, f"laser bolts cross the corridor over 40 s of race time ({seen['bolts']} of {seen['steps']} moments)")
            check(seen['fighters'] >= 12 and seen['gunships'] == 4, f"fighters and gunships in the air ({seen['fighters']} fighters, {seen['gunships']} gunships at most)")
            SH = page.evaluate("""() => { const t = __game.scene.race.track, F = t.front, mod = (a, p) => ((a % p) + p) % p, at = (u, o) => { let T = 60; return T + mod(u - (T + o.phase), o.period); }, out = [];
              const b = F.bolts[1], fly = 2 * (t.w[b.i] + 8) / b.speed; out.push({ name: 'bolt', i: b.i, T: at(1.1 + fly * 0.45, b), up: 6, back: 26 });
              const L = F.shells.filter(o => o.strafe === 0); out.push({ name: 'strafe', i: L[0].i, T: at(1.95, L[0]), up: 6, back: 60 });
              const w = F.wrecks.find(o => o.crash); out.push({ name: 'crash', i: w.i, T: at(w.fall * 0.3, w), up: 10, back: 70 }); return out; }""")
            for s in SH:
                cam = page.evaluate("(s) => { const t = __game.scene.race.track, a = t.pointAt(((s.i - Math.round(s.back / t.D)) % t.N + t.N) % t.N, 0, s.up), b = t.pointAt(s.i, 0, s.up); return { pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], fov: 70 }; }", s)
                page.evaluate('(c) => { __game.shotCam = c.cam; __game.scene.race.time = c.T; }', {'cam': cam, 'T': s['T']}); page.evaluate(FRAMES, 5); shot(page, f"v22-frontline-{s['name']}")
            page.evaluate('() => { __game.shotCam = null; }'); page.close()
        elif sc == 'trial':
            page = ctx.new_page(); watch(page, 'trial'); page.set_default_timeout(2400000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&mode=trial&track=vashti&laps=1&quality=low&ts=4&nointro=1'); ready(page)
            page.wait_for_function("() => __game.state === 'results'", timeout=2400000)
            key = page.evaluate("() => __game.recKey('vashti')"); g = page.evaluate('(k) => { const s = __game.save, gh = s.ghosts && s.ghosts[k]; return { frames: gh ? (gh.f || gh.frames || []).length : 0, best: s.best[k] || null }; }', key)
            check(g['frames'] > 100 and g['best'], f'Halo of Vashti: the time trial saved a record lap and its ghost ({g})'); page.close()
            page = ctx.new_page(); watch(page, 'trial2'); page.set_default_timeout(2400000)
            page.goto(BUILD + '?skipmenu=1&autotest=1&mode=trial&track=vashti&laps=2&quality=low&ts=2&nointro=1'); ready(page)
            n = page.evaluate('() => !!__game.ghost && (__game.ghost.f || []).length'); page.evaluate('() => __game.ff(8)'); page.evaluate(FRAMES, 4)
            vis = page.evaluate('() => !!(__game.scene.view.ghost && __game.scene.view.ghost.visible)')
            check(n and n > 100 and vis, f'Halo of Vashti: the next trial loads the ghost ({n} frames) and shows it'); shot(page, 'v22-trial-ghost-vashti'); page.close()
        elif sc == 'settings':
            PRESETS = {'low': (0, 0, 1.7, 45), 'medium': (2, 1024, 1.25, 90), 'high': (4, 2048, 1, 120), 'ultra': (4, 4096, 0.85, 160)}
            STEPS = [('opt', 'preset', p) for p in ['medium', 'high', 'ultra', 'low', 'high']] + [('opt', k, v) for k in ['shadows', 'ao', 'volumetrics', 'motionBlur', 'grain', 'ca', 'flare'] for v in ['off', 'on']] + [('set', 'resScale', '0.5'), ('set', 'resScale', '1'), ('set', 'fov', '95'), ('set', 'fov', '72')]
            STATE = "() => { const g = __game, c = g.gfx.cfg; return { preset: g.settings.preset, msaa: c.msaa, shadow: c.shadow, ao: !!c.ao, shafts: !!c.shafts, grain: g.gfx.post.grain, flare: g.gfx.post.flare, glError: g.gfx.gl.getError(), lod: g.gfx.lodBias, hazeCap: c.hazeCap }; }"
            from PIL import Image, ImageStat
            pg = ctx.new_page(); watch(pg, 'settings'); pg.set_default_timeout(900000); pg.set_default_navigation_timeout(300000)
            pg.goto(BUILD + '?skipmenu=1&autotest=1&laps=1&quality=low&track=vashti&nointro=1'); ready(pg); pg.evaluate(FRAMES, 2)
            cam = pg.evaluate("() => { const t = __game.scene.race.track, a = t.pointAt(600, 0, 2), b = t.pointAt(630, 0, 0); return { pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], fov: 66 }; }"); pg.evaluate('(c) => { __game.timeScale = 0; __game.shotCam = c; }', cam)
            for kind, k, v in STEPS:
                n0 = len(errors); pg.evaluate('([a, b]) => __game.action(a, b)', [kind, f'{k}:{v}']); pg.evaluate(FRAMES, 3); s_ = pg.evaluate(STATE); why = []
                if s_['glError'] != 0: why.append(f"WebGL error {s_['glError']}")
                if len(errors) > n0: why.append('page/console errors')
                if k == 'preset':
                    ms, sh, lod, hc = PRESETS[v]
                    if s_['msaa'] != ms or s_['shadow'] != sh or abs(s_['lod'] - lod) > 1e-6 or s_['hazeCap'] != hc: why.append('renderer configuration does not follow the preset')
                    f = out / f'settings-vashti-{v}.png'; pg.screenshot(path=str(f), timeout=900000); mean = sum(ImageStat.Stat(Image.open(f).convert('L')).mean)
                    if mean < 3: why.append('blank frame')
                exp = {('shadows', 'off'): s_['shadow'] == 0, ('shadows', 'on'): s_['shadow'] > 0, ('ao', 'off'): not s_['ao'], ('ao', 'on'): s_['ao'], ('volumetrics', 'off'): not s_['shafts'], ('volumetrics', 'on'): s_['shafts'],
                       ('grain', 'off'): s_['grain'] == 0, ('grain', 'on'): s_['grain'] > 0, ('flare', 'off'): s_['flare'] == 0, ('flare', 'on'): s_['flare'] > 0}.get((k, v), True)
                if not exp: why.append('setting not applied')
                check(not why, f'vashti: {kind} {k}:{v}' + (f" — {'; '.join(why)}" if why else ''))
            pg.close()
    b.close()
print('\n'.join(errors[:30]) if errors else 'no console errors')
fails = [w for ok, w in checks if not ok]
print(f'{len(checks) - len(fails)} of {len(checks)} checks passed' + (': FAILED ' + '; '.join(fails) if fails else ''))
sys.exit(1 if fails or errors else 0)
