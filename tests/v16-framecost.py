"""V16: frame cost of Eden Prime against the other courses, in the same build, at the same preset, in software WebGL
(the numbers compare the courses under equal conditions; they are not a GPU's frame rate). The method of
tests/v15-framecost.py: the simulation is frozen, the preset's resolution pinned, every frame forced to finish before the
clock is read; per view warm-up frames, then timed frames; the median per view is reported with draw calls and triangles.
Views: chase cameras along each course's racing line at twelve fractions of the lap.
usage: python3 tests/v16-framecost.py BUILD.html [presets=low,medium] [courses=eden,canopy,ignara,pelagos,nexus,spire] [OUT.json|-] [frames=5]"""
import sys, json, pathlib, statistics
from playwright.sync_api import sync_playwright
build = pathlib.Path(sys.argv[1]).resolve().as_uri(); presets = (sys.argv[2] if len(sys.argv) > 2 else 'low,medium').split(',')
courses = (sys.argv[3] if len(sys.argv) > 3 else 'eden,canopy,ignara,pelagos,nexus,spire').split(',')
out = sys.argv[4] if len(sys.argv) > 4 and sys.argv[4] != '-' else None; frames = int(sys.argv[5]) if len(sys.argv) > 5 else 5
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
SYNC = """(n) => new Promise(res => { const gl = __game.gfx.gl, px = new Uint8Array(4), ts = []; let k = 0; const f = () => { const fb = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); ts.push(performance.now()); if (++k > n) { const d = []; for (let i = 1; i < ts.length; i++) d.push(ts[i] - ts[i - 1]); res(d); } else requestAnimationFrame(f); }; requestAnimationFrame(f); })"""
RACECAM = "(f) => { const g = __game, t = g.scene.race.track, I = Math.round(t.N * f), P = (i, x, y) => { const v = t.pointAt(t.wrapIdx(Math.round(i)), x, y); return [v.x, v.y, v.z]; }, n = t.nrm[I]; g.shotCam = { pos: P(I - 3, 0, 4), at: P(I + 5, 0, 1.2), up: [n.x, n.y, n.z], fov: 72 }; return I; }"
res = []
with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    for preset in presets:
        for course in courses:
            pg = b.new_page(viewport={'width': 960, 'height': 540}); pg.set_default_timeout(900000); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
            pg.goto(build + f'?skipmenu=1&autotest=1&track={course}&laps=1&quality={preset}&nointro=1'); pg.wait_for_function('() => window.__game && window.__game.ready', timeout=600000)
            pg.evaluate("() => { const g = __game; g.timeScale = 0; g.settings.dynRes = 'off'; g.res = 1; g.gfx.setRes(+g.settings.resScale); }")
            views = []
            for f in [0.04 + k / 12 for k in range(12)]:
                pg.evaluate(RACECAM, f); pg.evaluate(SYNC, 2 if frames >= 5 else 1); d = sorted(pg.evaluate(SYNC, frames)); ms = d[len(d) >> 1]
                s = pg.evaluate("() => ({ draws: __game.gfx.stats.draws, tris: __game.gfx.stats.tris })")
                views.append({'view': f'lap {f:.2f}', 'ms': round(ms, 1), **s}); print(f'{preset} {course} lap {f:.2f}: {ms:.0f} ms, {s["draws"]} draws, {s["tris"] / 1e6:.2f} M triangles', flush=True)
            ms = [x['ms'] for x in views]; r = {'preset': preset, 'course': course, 'views': len(views), 'medianMs': statistics.median(ms), 'p90Ms': sorted(ms)[int(len(ms) * 0.9)], 'maxMs': max(ms),
                'medianDraws': statistics.median([x['draws'] for x in views]), 'medianTris': statistics.median([x['tris'] for x in views]), 'maxTris': max(x['tris'] for x in views), 'pageErrors': errs, 'all': views}
            res.append(r); print(f'== {preset} {course}: median {r["medianMs"]} ms, 90th percentile {r["p90Ms"]} ms, slowest {r["maxMs"]} ms over {len(views)} views; median {r["medianDraws"]} draws, {r["medianTris"] / 1e6:.2f} M triangles; page errors {len(errs)}', flush=True)
            pg.close()
    b.close()
if out: pathlib.Path(out).write_text(json.dumps(res, indent=1))
