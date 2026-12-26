"""V29: every ship under the hangar's studio light (turntable frozen, menus hidden): front three-quarter, side, rear
three-quarter, from above, and a close-up of the nose and canopy; one row per ship, all seven (the Season 1 SOLSTICE
included). For comparing the ships before and after V29's overhaul at the same angles.
usage: python3 tests/v29-shipsheet.py BUILD.html OUT.png [ships=0,1,2,3,4,5] [quality=high]"""
import sys, time, pathlib
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
build = pathlib.Path(sys.argv[1]).resolve().as_uri(); out = sys.argv[2]
SHIPS = [int(x) for x in (sys.argv[3] if len(sys.argv) > 3 else '0,1,2,3,4,5').split(',')]
Q = sys.argv[4] if len(sys.argv) > 4 else 'high'
NAMES = ['KESTREL', 'WISP', 'LANCER', 'HALBERD', 'CORSAIR', 'SOLSTICE']
VIEWS = [('front 3/4', [4.1, 2.7, 5.0], [0, 1.85, 0.2], 32), ('side', [7.0, 2.1, 0.0], [0, 1.9, 0], 30), ('rear 3/4', [-4.2, 2.9, -5.0], [0, 1.85, -0.2], 32),
         ('above', [0.01, 8.6, 0.4], [0, 1.6, 0], 32), ('close-up', [2.0, 2.45, 2.7], [0, 1.95, 0.8], 34)]
W, H = 384, 216; sheet = Image.new('RGB', (W * len(VIEWS) + 90, H * len(SHIPS) + 24), (16, 18, 24)); d = ImageDraw.Draw(sheet)
for c, v in enumerate(VIEWS): d.text((90 + c * W + 6, 6), v[0], fill=(255, 200, 90))
HIDE = "() => { for (const id of ['ui', 'hud', 'markers']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; } }"
FR = "n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })"
def snap(pg, name):
    f = str(pathlib.Path(out).with_suffix('')) + f'-{name}.png'; pg.screenshot(path=f, timeout=300000); return Image.open(f).convert('RGB').resize((W, H))
with sync_playwright() as pw:
    b = pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for row, k in enumerate(SHIPS):
        d.text((6, 24 + row * H + H // 2), NAMES[k], fill=(220, 225, 235))
        pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.set_default_navigation_timeout(600000)
        pg.goto(build + f'?menu=1&view=hangar&quality={Q}&ship={k}'); pg.wait_for_function('() => window.__game && window.__game.ready', timeout=600000)
        pg.wait_for_function("() => __game.state === 'ship'", timeout=600000)
        pg.evaluate(HIDE); pg.evaluate('() => { __game.hangar.freezeSpin = 0; }'); pg.evaluate(FR, 30)
        for c, (name, pos, at, fov) in enumerate(VIEWS):
            pg.evaluate('(s) => { __game.shotCam = { pos: s[0], at: s[1], fov: s[2] }; }', [pos, at, fov]); pg.evaluate(FR, 12)
            sheet.paste(snap(pg, f'{NAMES[k].lower()}-{c}'), (90 + c * W, 24 + row * H))
        pg.close(); print(NAMES[k], 'done', flush=True)
    b.close()
sheet.save(out); print('saved', out)
