"""V31: a flicker finder. Renders a run of frames and measures, per pixel, how much it jumps back and forth from frame to
frame: the mean absolute second difference over time, |I(t+1) - 2 I(t) + I(t-1)|, which smooth motion keeps small and
flicker (shimmering edges and lines, depth fighting, popping detail, blinking or pulsing lights, sparkling particles)
makes large. Two kinds of run:
  still   the camera held, the clock stepping exactly 1/60 s a frame: catches what blinks, pulses or flickers by itself
  move    the clock stopped and the camera gliding slowly (1 cm a frame on a course; in the hangar the ship turning 0.2
          degrees a frame): catches what shimmers, fights or pops as it moves
Film grain is switched off (it is new noise every frame by design), and the page runs on a virtual clock that advances
exactly 1/60 s per frame, so every animation moves smoothly however long software rendering takes. Writes OUT/<name>-<kind>.png (the frame with the
flicker in red) and prints the share of pixels with a large second difference (share) and the share that turn back and
forth three times or more (flicker; something merely moving past turns once or twice).
usage: python3 tests/v31-flicker.py BUILD.html OUT/ hangar:<shipIndex> | course:<id>:<fraction> | tele:<id>:<tag regex>:<metres> ... [preset] [frames] [frozen]
(frozen: the clock stopped once the scene is set up, so only the camera or the ship's turn changes the picture: what still
jumps is aliasing, fighting or noise; js=CODE: run CODE in the page once the scene is set up, e.g. to switch a pass off)"""
import sys, json, pathlib, io
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
build = pathlib.Path(sys.argv[1]).resolve().as_uri(); out = pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
jobs = [a for a in sys.argv[3:] if ':' in a and not a.startswith('js=')]; rest = [a for a in sys.argv[3:] if ':' not in a and not a.startswith('js=')]
JS = [a[3:] for a in sys.argv[3:] if a.startswith('js=')]; JS = JS[0] if JS else ''; TAG = ('-' + str(sum(map(ord, JS)) % 10000)) if JS else ''
preset = rest[0] if rest else 'medium'; N = int(rest[1]) if len(rest) > 1 else 14
FROZEN = 'frozen' in rest; rest = [r for r in rest if r != 'frozen']; preset = rest[0] if rest else 'medium'; N = int(rest[1]) if len(rest) > 1 else 14
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
FR = "n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })"
CLOCK = """(() => { let vt = 1000, last = -1; const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(ts => { if (ts !== last) { last = ts; vt += window.__vstep ?? 1000 / 60; } cb(vt); });
  performance.now = () => vt; const D = Date.now; Date.now = () => 1.7e12 + vt; })();"""
# one frame of the virtual clock: the game's own loop runs on, but the clock only moves while a capture asks it to, so every
# captured frame is exactly 1/60 s after the one before (or none at all in the frozen mode)
TICK = "ms => new Promise(r => { window.__vstep = ms; requestAnimationFrame(() => requestAnimationFrame(() => { window.__vstep = 0; requestAnimationFrame(() => r()); })); })"
HIDE = "() => { for (const id of ['ui', 'hud', 'markers']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; } }"
CAM = """([f, s]) => { const g = __game, t = g.scene.race.track, k = m => m / t.D, I = t.N * f, P = (i, x, y) => { const j = Math.floor(i), v = t.pointAt(t.wrapIdx(j), x, y), w = t.pointAt(t.wrapIdx(j + 1), x, y), a = i - j; return [v.x + (w.x - v.x) * a, v.y + (w.y - v.y) * a, v.z + (w.z - v.z) * a]; };
  const n = t.nrm[t.wrapIdx(Math.round(I))], b = I + k(s); g.shotCam = { pos: P(b - k(11), 0, 2.6), at: P(b + k(45), 0, 1.4), up: [n.x, n.y, n.z], fov: 72 }; }"""
def grab(pg):
    return np.asarray(Image.open(io.BytesIO(pg.screenshot(type='png'))).convert('RGB'), dtype=np.float32)
def energy(frames):
    F = np.stack(frames); d2 = np.abs(F[2:] - 2 * F[1:-1] + F[:-2]).mean(axis=0).mean(axis=2)
    # back and forth: per pixel, how often its brightness turns (up then down, or down then up, each step over 8 levels);
    # something passing by turns once or twice, a flicker turns again and again
    d1 = (F[1:] - F[:-1]).mean(axis=3); big = np.abs(d1) > 8; sg = np.sign(d1) * big
    turns = ((sg[1:] * sg[:-1]) < 0).sum(axis=0); return d2, F[len(F) // 2], turns
def save(name, d2, mid, turns):
    m = np.clip((d2 - 6) / 24, 0, 1)[..., None]; img = mid * (1 - m * 0.85) + np.array([255, 30, 30]) * m * 0.85
    Image.fromarray(img.astype(np.uint8)).save(out / f'{name}.png')
    return {'share': round(float((d2 > 12).mean()) * 100, 3), 'p99': round(float(np.percentile(d2, 99)), 1), 'max': round(float(d2.max()), 1),
            'flicker': round(float((turns >= 3).mean()) * 100, 4)}  # flicker: the share of pixels turning back and forth three times or more
res = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    for job in jobs:
        kind, *a = job.split(':'); ctx = b.new_context(viewport={'width': 960, 'height': 540}); ctx.add_init_script(CLOCK); pg = ctx.new_page(); pg.set_default_timeout(900000)
        if kind == 'hangar':
            pg.goto(build + f'?menu=1&view=hangar&quality={preset}&ship={a[0]}&autotest=1&nointro=1'); pg.wait_for_function('() => window.__game && __game.ready && __game.hangar', timeout=900000)
            pg.evaluate("() => { const g = __game; g.gfx.post.grain = 0; g.hangar.freezeSpin = 0.6; }"); pg.evaluate(HIDE); pg.evaluate(FR, 20)
            pg.evaluate("() => { window.__vstep = 0; }"); pg.evaluate(FR, 2)
            if JS: pg.evaluate('() => { ' + JS + ' }'); pg.evaluate(FR, 2)
            still = []
            for i in range(N): pg.evaluate(TICK, 0 if FROZEN else 1000 / 120); still.append(grab(pg))
            move = []
            for i in range(N): pg.evaluate(f"() => {{ __game.hangar.freezeSpin = 0.6 + {i} * 0.0035; }}"); pg.evaluate(TICK, 0); move.append(grab(pg))
            name = f'hangar-{a[0]}{TAG}'
        elif kind == 'tele':  # tele:<course>:<tag regex>:<metres>: a distant model (the largest whose tag matches) through a long lens
            trk, rx, dist = a[0], a[1], float(a[2])
            pg.goto(build + f'?skipmenu=1&autotest=1&track={trk}&laps=1&quality={preset}&nointro=1'); pg.wait_for_function('() => window.__game && __game.ready && __game.scene && __game.scene.race && __game.scene.race.player', timeout=900000)
            pg.evaluate("() => { const g = __game; g.timeScale = 0; g.gfx.post.grain = 0; g.settings.dynRes = 'off'; g.res = 1; g.gfx.setRes(+g.settings.resScale); }"); pg.evaluate(HIDE)
            info = pg.evaluate('''([rx, d]) => { const g = __game, re = new RegExp(rx); let best = null;
              for (const it of g.scene.course.items) { if (!it.mesh || !re.test((it.tag || '') + '|' + (it.prog || ''))) continue; const sp = g.gfx.sphereOf(it); if (sp && sp.r < 2000 && (!best || sp.r > best.r)) best = { x: sp.x, y: sp.y, z: sp.z, r: sp.r, tag: it.tag }; }
              if (!best) return null; window.__tele = { ...best, d, fov: Math.min(60, 2 * Math.atan(best.r * 1.2 / d) * 180 / Math.PI) }; return window.__tele; }''', [rx, dist])
            TCAM = "k => { const t = window.__tele, g = __game, s = 0.02 * k; g.shotCam = { pos: [t.x + t.d * 0.6 + s, t.y + t.d * 0.35, t.z + t.d * 0.72 - s], at: [t.x, t.y, t.z], up: [0, 1, 0], fov: t.fov, near: 0.3 }; }"
            pg.evaluate(TCAM, 0); pg.evaluate(FR, 6); pg.evaluate("() => { window.__vstep = 0; }"); pg.evaluate(FR, 2)
            still = []
            for i in range(N): pg.evaluate(TICK, 0 if FROZEN else 1000 / 120); still.append(grab(pg))
            move = []
            for i in range(N): pg.evaluate(TCAM, i); pg.evaluate(TICK, 0); move.append(grab(pg))
            name = f'tele-{trk}-{int(dist)}{TAG}'; print(name, json.dumps(info), flush=True)
        else:
            trk, f = a[0], float(a[1])
            pg.goto(build + f'?skipmenu=1&autotest=1&track={trk}&laps=1&quality={preset}&nointro=1'); pg.wait_for_function('() => window.__game && __game.ready && __game.scene && __game.scene.race && __game.scene.race.player', timeout=900000)
            pg.evaluate("() => { const g = __game; g.timeScale = 0; g.gfx.post.grain = 0; g.settings.dynRes = 'off'; g.res = 1; g.gfx.setRes(+g.settings.resScale); }"); pg.evaluate(HIDE)
            pg.evaluate(CAM, [f, 0]); pg.evaluate(FR, 6)
            pg.evaluate("() => { window.__vstep = 0; }"); pg.evaluate(FR, 2)
            if JS: pg.evaluate('() => { ' + JS + ' }'); pg.evaluate(FR, 2)
            still = []
            for i in range(N): pg.evaluate(TICK, 0 if FROZEN else 1000 / 120); still.append(grab(pg))
            move = []
            for i in range(N): pg.evaluate(CAM, [f, i * 0.01]); pg.evaluate(TICK, 0); move.append(grab(pg))
            name = f'{trk}-{int(f * 100):02d}{TAG}'
        r = {}
        for k, fr in (('still', still), ('move', move)): d2, mid, turns = energy(fr); r[k] = save(f'{name}-{k}', d2, mid, turns)
        res[name] = r; print(name, json.dumps(r), flush=True); ctx.close()
    b.close()
(out / 'flicker.json').write_text(json.dumps(res, indent=1))
