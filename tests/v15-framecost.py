"""V15: frame cost of the Pelagos arena against the Pelagos race, in the same build, at the same preset, in software
WebGL (the numbers compare the two under equal conditions; they are not a GPU's frame rate). The same method as
tests/v14-framecost.py (Foundry Trench): the simulation is frozen, the preset's resolution pinned, every frame forced to
finish before the clock is read; each view: warm-up frames, then timed frames; the median per view is reported with
draw calls and triangles.
  race:  chase cameras along the racing line of Pelagos (fractions of the lap)
  arena: cameras all over the arena: a grid of places in the 2 km field at five heights from just above the sea to just
         under the ceiling, each looking toward the centre, plus views along the course's line (in the field), and right
         next to the ocean world's habitat towers and platforms (10 m off)
usage: python3 tests/v15-framecost.py BUILD.html [presets] [OUT.json|-] [frames]"""
import sys, json, pathlib, statistics
from playwright.sync_api import sync_playwright
build = pathlib.Path(sys.argv[1]).resolve().as_uri(); presets = (sys.argv[2] if len(sys.argv) > 2 else 'low,medium').split(',')
out = sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] != '-' else None; frames = int(sys.argv[4]) if len(sys.argv) > 4 else 5
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
SYNC = """(n) => new Promise(res => { const gl = __game.gfx.gl, px = new Uint8Array(4), ts = []; let k = 0; const f = () => { const fb = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); ts.push(performance.now()); if (++k > n) { const d = []; for (let i = 1; i < ts.length; i++) d.push(ts[i] - ts[i - 1]); res(d); } else requestAnimationFrame(f); }; requestAnimationFrame(f); })"""
RACECAM = "(f) => { const g = __game, t = g.scene.race.track, I = Math.round(t.N * f), P = (i, x, y) => { const v = t.pointAt(t.wrapIdx(Math.round(i)), x, y); return [v.x, v.y, v.z]; }, n = t.nrm[I]; g.shotCam = { pos: P(I - 3, 0, 4), at: P(I + 5, 0, 1.2), up: [n.x, n.y, n.z], fov: 72 }; return I; }"
# arena views: [label, pos, at]
ARENAVIEWS = """() => { const A = __game.br.round.arena, b = A.bounds, V = [], c = [b.cx, 0, b.cz], D = A.def.deck;
  for (const y of [D + 8, 60, 120, 200, b.y1 - 20]) for (const [u, v] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7], [0, 0], [0.35, -0.2]]) { const p = [b.cx + u * b.half, y, b.cz + v * b.half];
    if (!A.free(p[0], p[1], p[2], 6) || !A.inField(p[0], p[1], p[2], 2)) { let ok = false; for (let k = 1; k < 60 && !ok; k++) { const q = [p[0] + Math.cos(k) * k * 12, y, p[2] + Math.sin(k) * k * 12]; if (A.free(q[0], q[1], q[2], 6) && A.inField(q[0], q[1], q[2], 2)) { p[0] = q[0]; p[2] = q[2]; ok = true; } } }
    V.push(['field ' + u + ',' + v + ' at y ' + Math.round(y), p, [c[0] === p[0] && c[2] === p[2] ? c[0] + 100 : c[0], y, c[2]]]); }
  const t = A.track; let m = 0; for (let k = 0; k < 40 && m < 6; k++) { const i = Math.round(t.N * ((0.05 + k * 0.17) % 1)), P = t.pointAt(i, 0, 0), Q = t.pointAt(i + 6, 0, 0); if (!A.inField(P.x, P.y, P.z, 20) || !A.free(P.x, P.y, P.z, 3)) continue; V.push(['on the course at ' + (i / t.N).toFixed(2), [P.x, P.y, P.z], [Q.x, Q.y, Q.z]]); m++; }
  let n = 0; for (const s of A.play.shapes) { if (n >= 4) break; if ((s.kind !== 'round' && s.kind !== 'deck') || s.x < b.minX + 200 || s.x > b.maxX - 200 || s.z < b.minZ + 200 || s.z > b.maxZ - 200) continue;
    const r = s.kind === 'round' ? s.r : Math.max(s.w, s.d) / 2, y = s.kind === 'round' ? 60 : 32, p = [s.x + r + 10, y, s.z]; if (!A.free(p[0], p[1], p[2], 4)) continue; V.push(['10 m from a ' + (s.kind === 'round' ? 'tower' : 'platform'), p, [s.x, y, s.z]]); n++; }
  return V; }"""
res = []
with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    for preset in presets:
        for mode in ['race', 'arena']:
            pg = b.new_page(viewport={'width': 960, 'height': 540}); pg.set_default_timeout(900000); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
            q = f'?skipmenu=1&autotest=1&track=pelagos&laps=1&quality={preset}&nointro=1' if mode == 'race' else f'?skipmenu=1&mode=br&arena=pelagos&diff=pro&autotest=1&seed=5&quality={preset}'
            pg.goto(build + q); pg.wait_for_function('() => window.__game && window.__game.ready', timeout=600000)
            pg.evaluate("() => { const g = __game; g.timeScale = 0; g.settings.dynRes = 'off'; g.res = 1; g.gfx.setRes(+g.settings.resScale); }")
            views = []
            targets = [[f'lap {f}', f] for f in [0.06, 0.18, 0.31, 0.44, 0.56, 0.69, 0.81, 0.94]] if mode == 'race' else pg.evaluate(ARENAVIEWS)
            for v in targets:
                if mode == 'race': pg.evaluate(RACECAM, v[1])
                else: pg.evaluate("(v) => { __game.shotCam = { pos: v[1], at: v[2], fov: 72 }; }", v)
                pg.evaluate(SYNC, 2 if frames >= 5 else 1); d = sorted(pg.evaluate(SYNC, frames)); ms = d[len(d) >> 1]
                s = pg.evaluate("() => ({ draws: __game.gfx.stats.draws, tris: __game.gfx.stats.tris })")
                views.append({'view': v[0], 'ms': round(ms, 1), **s}); print(f'{preset} {mode} {v[0]}: {ms:.0f} ms, {s["draws"]} draws, {s["tris"] / 1e6:.2f} M triangles', flush=True)
            ms = [x['ms'] for x in views]; r = {'preset': preset, 'mode': mode, 'views': len(views), 'medianMs': statistics.median(ms), 'p90Ms': sorted(ms)[int(len(ms) * 0.9)], 'maxMs': max(ms),
                'medianDraws': statistics.median([x['draws'] for x in views]), 'medianTris': statistics.median([x['tris'] for x in views]), 'maxTris': max(x['tris'] for x in views), 'pageErrors': errs, 'all': views}
            res.append(r); print(f'== {preset} {mode}: median {r["medianMs"]} ms, 90th percentile {r["p90Ms"]} ms, slowest {r["maxMs"]} ms over {len(views)} views; median {r["medianDraws"]} draws, {r["medianTris"] / 1e6:.2f} M triangles; page errors {len(errs)}', flush=True)
            pg.close()
    b.close()
if out: pathlib.Path(out).write_text(json.dumps(res, indent=1))
