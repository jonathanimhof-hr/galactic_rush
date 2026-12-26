"""V30: a gallery of every course (and the Battle Royale arenas' worlds) for judging the maps' look: per course a chase view
just behind and above the racing line at a few points of the lap, and a wide establishing view from high above and behind.
Race frozen at the start, HUD hidden, the preset's resolution pinned. Software WebGL: slow, and frame rates mean nothing.
usage: python3 tests/v30-gallery.py BUILD.html OUTDIR [courses|all] [preset] [fractions]"""
import sys, json, pathlib
from playwright.sync_api import sync_playwright
build = pathlib.Path(sys.argv[1]).resolve().as_uri(); out = pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
ALL = 'foundry,belt,spire,ring,pelagos,ignara,canopy,nexus,eden,cryost,skyreach,ascension,frontline,vashti,dune2,atlantis2,cruiser,paradox,hyperdrive'
courses = (sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] != 'all' else ALL).split(',')
preset = sys.argv[4] if len(sys.argv) > 4 else 'high'
fracs = [float(f) for f in (sys.argv[5] if len(sys.argv) > 5 else '0.22,0.62').split(',')]
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
# chase: 11 m behind, 2.6 m up, looking 45 m ahead (inside the course, like the game's chase camera); wide: 220 m behind, 90 m up,
# looking 150 m ahead (distances along the line; outside the course its hex boundary may show)
CAM = """([f, back, up, ahead, aup, fov]) => { const g = __game, t = g.scene.race.track, I = Math.round(t.N * f), k = m => Math.round(m / t.D),
  P = (i, x, y) => { const v = t.pointAt(t.wrapIdx(i), x, y); return [v.x, v.y, v.z]; }, n = t.nrm[t.wrapIdx(I)];
  g.shotCam = { pos: P(I - k(back), 0, up), at: P(I + k(ahead), 0, aup), up: [n.x, n.y, n.z], fov }; }"""
FR = "n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })"
log = []
with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    for trk in courses:
        pg = b.new_page(viewport={'width': 960, 'height': 540}); pg.set_default_timeout(900000); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
        pg.goto(build + f'?skipmenu=1&autotest=1&track={trk}&laps=1&quality={preset}&nointro=1'); pg.wait_for_function('() => window.__game && window.__game.ready', timeout=900000)
        pg.wait_for_function("() => __game.scene && __game.scene.race && __game.scene.race.player", timeout=900000)
        pg.evaluate("() => { const g = __game; g.timeScale = 0; g.settings.dynRes = 'off'; g.res = 1; g.gfx.setRes(+g.settings.resScale); for (const id of ['ui', 'hud', 'markers']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; } }")
        shots = [('chase', f, [f, 11, 2.6, 45, 1.4, 72]) for f in fracs] + [('wide', fracs[-1], [fracs[-1], 220, 90, 150, 0, 65])]
        for name, f, a in shots:
            pg.evaluate(CAM, a); pg.evaluate(FR, 4)
            p = out / f'{trk}-{name}-{int(f * 100):02d}.png'; pg.screenshot(path=str(p), type='png'); print(trk, name, f, flush=True)
        log.append({'track': trk, 'errors': errs}); pg.close()
    b.close()
(out / 'gallery.json').write_text(json.dumps(log, indent=1))
print('errors:', {l['track']: l['errors'] for l in log if l['errors']})
