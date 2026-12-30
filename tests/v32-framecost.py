"""V32: what a frame costs with TAA (V31 against V32, and V32 with ?taa=0), as tests/v29-framecost.py measured V29's ships: the
V11 frame-cost method (tests/v11-framecost.py: software WebGL, race frozen, the preset's resolution pinned, every frame
forced to finish before the clock is read; 2 warm-up frames, then 7 timed, the median reported with draw calls and
triangles), from three cameras on each course's starting grid with all six racers on it:
  near   14 m behind the player, 4 m up, looking down the grid (the near ships in full detail)
  far    95 m behind, 12 m up (every ship beyond 55 m: V29's light versions)
  map    the V11 tool's view at half the lap (no ship in sight: the course alone, as a control)
and the garage (the ship on the turntable, close).
usage: python3 tests/v32-framecost.py BUILD.html [courses] [preset] [OUT.json|-] [extra query, e.g. taa=0]"""
import sys, json, pathlib
from playwright.sync_api import sync_playwright
build = pathlib.Path(sys.argv[1]).resolve().as_uri(); courses = (sys.argv[2] if len(sys.argv) > 2 else 'foundry,belt,canopy').split(',')
preset = sys.argv[3] if len(sys.argv) > 3 else 'medium'; out = sys.argv[4] if len(sys.argv) > 4 and sys.argv[4] != '-' else None; EXTRA = ('&' + sys.argv[5]) if len(sys.argv) > 5 else ''
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
SYNC = """(n) => new Promise(res => { const gl = __game.gfx.gl, px = new Uint8Array(4), ts = []; let k = 0; const f = () => { const fb = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); ts.push(performance.now()); if (++k > n) res(ts.slice(1).map((v, i) => v - ts[i])); else requestAnimationFrame(f); }; requestAnimationFrame(f); })"""
GRID = "(d) => { const g = __game, r = g.scene.race, t = r.track, p = r.player, i = p.ti, f = t.tan[i], n = t.nrm[i], s = p.ship.pos, [b, u, a] = d; g.shotCam = { pos: [s.x - f.x * b + n.x * u, s.y - f.y * b + n.y * u, s.z - f.z * b + n.z * u], at: [s.x + f.x * a, s.y + f.y * a, s.z + f.z * a], up: [n.x, n.y, n.z], fov: 60 }; }"
MAP = "() => { const g = __game, t = g.scene.race.track, I = Math.round(t.N * 0.5), P = (i, x, y) => { const v = t.pointAt(t.wrapIdx(Math.round(i)), x, y); return [v.x, v.y, v.z]; }, n = t.nrm[I]; g.shotCam = { pos: P(I - 3, 0, 4), at: P(I + 5, 0, 1.2), up: [n.x, n.y, n.z], fov: 70 }; }"
STATS = "() => ({ draws: __game.gfx.stats.draws, tris: __game.gfx.stats.tris, taa: !!__game.gfx.taaRun, moved: __game.gfx.stats.moved || 0 })"
def timed(pg):
    pg.evaluate(SYNC, 2); d = sorted(pg.evaluate(SYNC, 7)); return {'ms': round(d[len(d) >> 1], 1), 'min': round(d[0], 1), **pg.evaluate(STATS)}
res = []
with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    for trk in courses:
        pg = b.new_page(viewport={'width': 960, 'height': 540}); pg.set_default_timeout(900000); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        pg.goto(build + f'?skipmenu=1&autotest=1&track={trk}&laps=1&quality={preset}&nointro=1{EXTRA}'); pg.wait_for_function('() => window.__game && window.__game.ready', timeout=600000)
        pg.wait_for_function("() => __game.scene && __game.scene.race && __game.scene.race.player", timeout=600000)
        pg.evaluate("() => { const g = __game; g.timeScale = 0; g.settings.dynRes = 'off'; g.res = 1; g.gfx.setRes(+g.settings.resScale); }")
        row = {'track': trk, 'preset': preset}
        for name, d in (('near', [14, 4, 30]), ('far', [95, 12, 10])):
            pg.evaluate(GRID, d); row[name] = timed(pg); print(trk, name, row[name], flush=True)
        pg.evaluate(MAP); row['map'] = timed(pg); print(trk, 'map', row['map'], flush=True)
        row['pageErrors'] = errs; res.append(row); pg.close()
    pg = b.new_page(viewport={'width': 960, 'height': 540}); pg.set_default_timeout(900000)
    pg.goto(build + f'?autotest=1&nointro=1&quality={preset}{EXTRA}'); pg.wait_for_function('() => window.__game && __game.ready && __game.state === "title"', timeout=600000)
    pg.evaluate("() => { __game.action('sec', 'pilot'); __game.action('garage'); }"); pg.wait_for_function("() => __game.state === 'ship'")
    pg.evaluate("() => { const g = __game; g.settings.dynRes = 'off'; g.res = 1; g.gfx.setRes(+g.settings.resScale); if (g.hangar) g.hangar.freezeSpin = 0; }")
    gar = {}
    for k in range(6):
        gar[pg.evaluate('() => __game.showSV.def.id')] = timed(pg); pg.evaluate("() => __game.action('ship', 1)"); pg.evaluate("() => new Promise(r => setTimeout(r, 300))")
    print('garage', gar, flush=True); res.append({'garage': gar, 'preset': preset})
    b.close()
if out: pathlib.Path(out).write_text(json.dumps(res, indent=1))
