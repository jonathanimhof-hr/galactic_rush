"""V32: what TAA costs per frame, paired: in one page and one view, TAA switched on and off in turn (a few frames to
settle, then timed frames, the frame forced to finish before the clock is read: the V11 method), six times over, so that
the machine's drift between runs cancels out. Software WebGL: what the pass costs on a graphics card is not measured here.
usage: python3 tests/v32-taacost.py BUILD.html [courses] [preset]   (prints the median frame time with and without TAA)"""
import sys, json, pathlib, statistics
from playwright.sync_api import sync_playwright
build = pathlib.Path(sys.argv[1]).resolve().as_uri(); courses = (sys.argv[2] if len(sys.argv) > 2 else 'foundry,belt').split(','); preset = sys.argv[3] if len(sys.argv) > 3 else 'medium'
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
SYNC = """(n) => new Promise(res => { const gl = __game.gfx.gl, px = new Uint8Array(4), ts = []; let k = 0; const f = () => { const fb = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); ts.push(performance.now()); if (++k > n) res(ts.slice(1).map((v, i) => v - ts[i])); else requestAnimationFrame(f); }; requestAnimationFrame(f); })"""
GRID = "(d) => { const g = __game, r = g.scene.race, t = r.track, p = r.player, i = p.ti, f = t.tan[i], n = t.nrm[i], s = p.ship.pos, [b, u, a] = d; g.shotCam = { pos: [s.x - f.x * b + n.x * u, s.y - f.y * b + n.y * u, s.z - f.z * b + n.z * u], at: [s.x + f.x * a, s.y + f.y * a, s.z + f.z * a], up: [n.x, n.y, n.z], fov: 60 }; }"
def paired(pg):
    on, off = [], []
    for rep in range(6):
        for flag, acc in ((True, on), (False, off)):
            pg.evaluate("f => { __game.gfx.taaOn = f; }", flag); pg.evaluate(SYNC, 3); acc.extend(pg.evaluate(SYNC, 5))
    return round(statistics.median(on), 1), round(statistics.median(off), 1)
res = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    for trk in courses:
        pg = b.new_page(viewport={'width': 960, 'height': 540}); pg.set_default_timeout(900000)
        if trk == 'garage':
            pg.goto(build + f'?autotest=1&nointro=1&quality={preset}'); pg.wait_for_function('() => window.__game && __game.ready && __game.state === "title"', timeout=600000)
            pg.evaluate("() => { __game.action('sec', 'pilot'); __game.action('garage'); }"); pg.wait_for_function("() => __game.state === 'ship'")
            pg.evaluate("() => { const g = __game; g.settings.dynRes = 'off'; g.res = 1; g.gfx.setRes(+g.settings.resScale); if (g.hangar) g.hangar.freezeSpin = 0; }")
        else:
            pg.goto(build + f'?skipmenu=1&autotest=1&track={trk}&laps=1&quality={preset}&nointro=1'); pg.wait_for_function("() => window.__game && __game.ready && __game.scene && __game.scene.race && __game.scene.race.player", timeout=600000)
            pg.evaluate("() => { const g = __game; g.timeScale = 0; g.settings.dynRes = 'off'; g.res = 1; g.gfx.setRes(+g.settings.resScale); }"); pg.evaluate(GRID, [14, 4, 30])
        a, c = paired(pg); res[trk] = {'taa': a, 'off': c, 'extra_ms': round(a - c, 1), 'extra_pct': round((a / c - 1) * 100, 1)}; print(trk, res[trk], flush=True); pg.close()
    b.close()
print(json.dumps(res))
