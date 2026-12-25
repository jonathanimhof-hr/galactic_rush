"""Galacticus V26 browser playtests (headless Chromium, software WebGL: frame rates here mean nothing). Runs the built game
(dist/galacticus-v26.html, or GR_BUILD) through its own menus: the new name, Season Points, the season pass and the SOLSTICE.
usage: python3 tests/v26-playtest.py menus|pass|champ|all [outdir]
  menus   the title and loading screens say Galacticus and Galactic Rush · Season 1; the menu has the Season pass; the
          SOLSTICE is in the hangar but locked (it cannot be flown); a quick race through the menus pays Season Points (no
          Credits), its results show the pass bar
  pass    a career with 25,400 SP: the pass screen shows 24 boxes and the ship ready; one box opens and pays what it shows,
          Open all opens the other 23, the ship is claimed and flies a race from the menus; a bonus box after 26,000 SP
  champ   a whole championship through the menus (1 lap, autopilot, fast-forwarded): rounds and bonuses in Season Points,
          the pass moves by exactly that, Credits stay"""
import sys, json, time, pathlib, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = pathlib.Path(os.environ.get('GR_BUILD') or ROOT / 'dist' / 'galacticus-v26.html').resolve().as_uri()
scenario = sys.argv[1] if len(sys.argv) > 1 else 'menus'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/gr26'); out.mkdir(parents=True, exist_ok=True)
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
errors, checks = [], []
def watch(page, tag):
    page.on('console', lambda m: errors.append(f'{tag}: [{m.type}] {m.text}') if m.type in ('error', 'warning') and 'ERR_TUNNEL' not in m.text and 'Failed to load resource' not in m.text and 'GPU stall' not in m.text else None)
    page.on('pageerror', lambda e: errors.append(f'{tag}: [pageerror] {e}'))
def ready(page): page.wait_for_function('() => window.__game && window.__game.ready', timeout=600000)
def shot(page, name): page.screenshot(path=str(out / f'{name}.png'), timeout=600000); print('shot', name, flush=True)
def check(ok, what): checks.append((bool(ok), what)); print(('PASS ' if ok else 'FAIL ') + what, flush=True)
def tap(page, sel):
    page.wait_for_selector(sel, state='attached', timeout=60000)
    page.eval_on_selector(sel, "e => { if (!e.closest('.actbar')) e.scrollIntoView({ block: 'center', inline: 'nearest' }); }")
    page.click(sel, force=True)
def text(page): return page.evaluate("() => document.querySelector('#ui').textContent")
FRAMES = "n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })"
WALLET = "() => ({ ...__game.progress.wallet(), sp: __game.progress.profile.pass.points, earnedCR: __game.progress.profile.earned.CR })"
SOL = 5  # SHIPS index of the SOLSTICE
scenarios = ['menus', 'pass', 'champ'] if scenario == 'all' else [scenario]

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 1100, 'height': 620})
    for sc in scenarios:
        print('==', sc, flush=True)
        if sc == 'menus':
            page = ctx.new_page(); watch(page, 'menus'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low&autotest=1&nointro=1'); ready(page)
            W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); page.evaluate(FRAMES, 10)
            check(page.title() == 'Galacticus V26', f'page title: {page.title()}')
            ld = page.evaluate("() => document.querySelector('#loading').textContent")
            check('GALACTICUS' in ld and 'Galactic Rush · Season 1' in ld and 'GALACTIC RUSH' not in ld, f'loading screen: {ld[:60]!r}')
            logo = page.evaluate("() => document.querySelector('#ui .logo').textContent"); kick = page.evaluate("() => document.querySelector('#ui .kicker').textContent")
            check(logo == 'Galacticus' and kick == 'Galactic Rush · Season 1', f'title screen: logo {logo!r}, header {kick!r}')
            t0 = text(page); check('Season pass' in t0 and 'Tier 0 of 25 · 0 SP' in t0, 'the menu offers the Season pass (tier 0 of 25)')
            shot(page, 'v26-title')
            # the SOLSTICE in the hangar: shown, locked, not flown
            tap(page, '[data-act=mode][data-arg=quick]'); W("() => __game.state === 'ship'")
            for _ in range(SOL): tap(page, '[data-act=ship][data-arg="1"]'); time.sleep(0.3)
            W(f"() => __game.opts.ship === {SOL}"); page.evaluate(FRAMES, 40)
            g = text(page); dis = page.evaluate("() => document.querySelector('[data-act=shipOk]').disabled")
            check('SOLSTICE' in g and 'Season pass reward' in g and dis, 'the SOLSTICE is in the hangar, marked as the season pass reward, and cannot be flown')
            shot(page, 'v26-garage-solstice-locked')
            page.evaluate("() => __game.action('shipOk')"); time.sleep(0.5); check(page.evaluate("() => __game.state") == 'ship', 'flying it is refused while it is locked')
            # back to the KESTREL: a quick race pays Season Points
            for _ in range(1): tap(page, '[data-act=ship][data-arg="1"]'); time.sleep(0.3)
            W("() => __game.opts.ship === 0"); w0 = page.evaluate(WALLET)
            tap(page, '[data-act=shipOk]'); W("() => __game.state === 'track'"); tap(page, '[data-act=track][data-arg=spire]'); W("() => __game.opts.track === 'spire'")
            tap(page, '[data-act=laps][data-arg="1"]'); W('() => __game.opts.laps === 1'); tap(page, '[data-act=start]')
            W("() => __game.state === 'race' || __game.state === 'intro'"); page.evaluate('() => __game.ff(200)'); W("() => __game.state === 'results'"); time.sleep(2); page.evaluate(FRAMES, 10)
            w1 = page.evaluate(WALLET); rw = page.evaluate("() => __game.result.extra.reward"); r = text(page)
            check(rw['ok'] and rw['econ'] == 'pass' and rw['sp'] > 0 and w1['sp'] - w0['sp'] == rw['sp'], f"the race paid {rw.get('sp')} Season Points into the pass ({w0['sp']} → {w1['sp']})")
            check(w1['CR'] == w0['CR'] and w1['earnedCR'] == w0['earnedCR'], 'and no Credits')
            check(f"+{rw['sp']:,} SP" in r and 'Season 1 pass' in r and 'Tier 0 of 25' in r, 'the results show the Season Points and the pass bar')
            shot(page, 'v26-results-sp')
            page.close()
        elif sc == 'pass':
            page = ctx.new_page(); watch(page, 'pass'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low&autotest=1&nointro=1'); ready(page)
            W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'")
            # a career that has raced its way to 25,400 SP (adopt: the game's own loader checks it)
            ok = page.evaluate("() => { const p = JSON.parse(JSON.stringify(__game.progress.profile)); p.pass.points = 25400; return __game.progress.adopt(p); }"); check(ok, 'test career loaded (25,400 SP)')
            page.evaluate("() => __game.ui.title(false)"); tap(page, '[data-act=pass][data-arg=open]'); W("() => __game.state === 'pass'"); page.evaluate(FRAMES, 6)
            t = text(page); ready_n = page.evaluate("() => document.querySelectorAll('#ui .tier.ready').length")
            check(ready_n == 25 and 'Open all · 24' in t and 'Claim the SOLSTICE' in t and 'Galactic Rush · Season 1' in t, f'the pass shows 24 boxes and the ship ready ({ready_n} ready tiers)')
            shot(page, 'v26-pass-ready')
            w0 = page.evaluate(WALLET); tap(page, '[data-act=pass][data-arg="claim:1"]'); W("() => document.querySelector('#ui .reveal') !== null"); time.sleep(1)
            c1 = page.evaluate("() => __game.progress.passView().list[0].content"); w1 = page.evaluate(WALLET)
            check(c1 and w1[c1['cur']] - w0[c1['cur']] == c1['amt'], f"tier 1 opened: {c1} paid into the wallet")
            rv = page.evaluate("() => document.querySelector('#ui .reveals').textContent"); check(f"+{c1['amt']:,} {c1['cur']}" in rv, 'the reveal shows what was in the box')
            shot(page, 'v26-pass-box-opened')
            tap(page, '[data-act=pass][data-arg=all]'); W("() => __game.progress.passView().ready.length === 1"); time.sleep(1)
            v = page.evaluate("() => { const v = __game.progress.passView(); return { list: v.list.map(t => t.content), ready: v.ready }; }"); w2 = page.evaluate(WALLET)
            gain = {'CR': 0, 'ST': 0}
            for cnt in v['list'][1:24]: gain[cnt['cur']] += cnt['amt']
            check(v['ready'] == [25] and w2['CR'] - w1['CR'] == gain['CR'] and w2['ST'] - w1['ST'] == gain['ST'], f"Open all opened tiers 2-24: +{gain['CR']} CR, +{gain['ST']} ST")
            n_rev = page.evaluate("() => document.querySelectorAll('#ui .reveal').length"); check(n_rev == 23, f'the reveal lists the 23 boxes ({n_rev})')
            shot(page, 'v26-pass-open-all')
            tap(page, '[data-act=pass][data-arg="claim:25"]'); W("() => __game.progress.shipOk('solstice')"); time.sleep(1)
            check(page.evaluate("() => __game.progress.profile.selectedShip") == 'solstice' and 'SOLSTICE is yours' in text(page), 'tier 25: the SOLSTICE is claimed and becomes the selected ship')
            shot(page, 'v26-pass-ship-claimed')
            tap(page, '#ui .reveal.ship [data-act=garage]'); W("() => __game.state === 'ship'"); page.evaluate(FRAMES, 50)
            g = text(page); check('SOLSTICE' in g and 'Season pass reward' not in g and 'Upgrades 0/25' in g, 'the garage shows it owned (upgrades open)')
            shot(page, 'v26-garage-solstice-owned')
            tap(page, '[data-act=g][data-arg=done]'); W("() => __game.state === 'title'")
            tap(page, '[data-act=mode][data-arg=quick]'); W("() => __game.state === 'ship'"); check(page.evaluate("() => __game.opts.ship") == SOL, 'the hangar opens on it')
            tap(page, '[data-act=shipOk]'); W("() => __game.state === 'track'"); tap(page, '[data-act=track][data-arg=pelagos]'); W("() => __game.opts.track === 'pelagos'")
            tap(page, '[data-act=laps][data-arg="1"]'); W('() => __game.opts.laps === 1'); tap(page, '[data-act=start]')
            W("() => __game.state === 'race' && __game.scene.race.time > 2", 600000)
            check(page.evaluate("() => __game.scene.race.player.ship.def.id") == 'solstice', 'a race in the SOLSTICE starts from the menus')
            cam = page.evaluate("() => { const r = __game.scene.race, p = r.player.ship.pos, q = r.player.ship.quat, F = new (p.constructor)(0, 0, 1).applyQuat(q), U = new (p.constructor)(0, 1, 0).applyQuat(q), R = new (p.constructor)(1, 0, 0).applyQuat(q); return { pos: [p.x - F.x * 7 + U.x * 2.2 + R.x * 4, p.y - F.y * 7 + U.y * 2.2 + R.y * 4, p.z - F.z * 7 + U.z * 2.2 + R.z * 4], at: [p.x, p.y, p.z], up: [U.x, U.y, U.z], fov: 55 }; }")
            page.evaluate('(c) => { __game.timeScale = 0; __game.shotCam = c; }', cam); page.evaluate(FRAMES, 20); shot(page, 'v26-solstice-race'); page.evaluate('() => { __game.shotCam = null; __game.timeScale = 1; }')
            page.evaluate('() => __game.ff(200)'); W("() => __game.state === 'results'"); time.sleep(1)
            rw = page.evaluate("() => __game.result.extra.reward"); check(rw['ok'] and rw['sp'] > 0, f"the SOLSTICE's race is paid like any ship's ({rw.get('sp')} SP)")
            # bonus boxes after tier 25
            page.evaluate("() => { const p = JSON.parse(JSON.stringify(__game.progress.profile)); p.pass.points = 26500; __game.progress.adopt(p); }")
            tap(page, '[data-act=menu]'); W("() => __game.state === 'title'"); tap(page, '[data-act=pass][data-arg=open]'); W("() => __game.state === 'pass'")
            t = text(page); check('Bonus boxes' in t and '1 ready' in t, 'after 26,000 SP a bonus box is ready')
            w3 = page.evaluate(WALLET); tap(page, '[data-act=pass][data-arg=bonus]'); W("() => __game.progress.profile.pass.bonus === 1"); w4 = page.evaluate(WALLET)
            check(w4['CR'] + w4['ST'] > w3['CR'] + w3['ST'], 'the bonus box pays out'); shot(page, 'v26-pass-bonus')
            page.close()
        elif sc == 'champ':
            page = ctx.new_page(); watch(page, 'champ'); page.set_default_timeout(900000); page.goto(BUILD + '?quality=low&autotest=1&nointro=1'); ready(page)
            W = lambda cond, t=900000: page.wait_for_function(cond, timeout=t)
            W("() => __game.state === 'title'"); w0 = page.evaluate(WALLET)
            tap(page, '[data-act=mode][data-arg=champ]'); W("() => __game.state === 'ship'"); page.keyboard.press('Enter'); W("() => __game.state === 'track'")
            ladder = text(page); check('Completion bonus' in ladder and ' SP · +' in ladder, 'the championship ladder names its bonuses in Season Points')
            picks = ['spire', 'belt', 'foundry', 'pelagos', 'ignara', 'nexus']
            for trk in picks: tap(page, f'#ui .card[data-arg={trk}]'); time.sleep(0.4)
            W("() => (__game.opts.champTracks || []).length === 6"); tap(page, '[data-act=laps][data-arg="1"]'); W('() => __game.opts.laps === 1')
            tap(page, '[data-act=start]'); sp_rounds = 0
            for rnd in range(6):
                W("() => __game.state === 'race' || __game.state === 'intro'")
                if page.evaluate("() => __game.state") == 'intro': page.keyboard.press('Space')
                page.evaluate('() => __game.ff(200)'); W("() => __game.state === 'results'"); time.sleep(1.5)
                rw = page.evaluate("() => __game.result.extra.reward"); sp_rounds += rw['sp']
                tap(page, '[data-act=champHub]'); W("() => __game.state === 'champ'"); time.sleep(1)
                if rnd < 5: hub = text(page); check(f"{sp_rounds:,} SP" in hub, f'after round {rnd + 1} the hub shows {sp_rounds:,} SP from races'); tap(page, '[data-act=nextRound]')
            final = text(page); shot(page, 'v26-champ-final')
            done = page.evaluate("() => __game.champDone"); s = done['run']['sp']; w1 = page.evaluate(WALLET)
            check(done['ok'] and done['econ'] == 'pass' and s['races'] == sp_rounds and s['total'] == s['races'] + s['completion'] + s['standing'], f'the run paid {s} in Season Points')
            check(w1['sp'] - w0['sp'] == s['total'], f"the pass moved by exactly the championship's total ({w1['sp'] - w0['sp']})")
            check(w1['CR'] == w0['CR'], 'Credits unchanged'); check(f"{s['total']:,} SP" in final, 'the final screen shows the total in Season Points')
            page.close()
    b.close()
print('\n'.join(errors[:30]) if errors else 'no console errors')
fails = [w for ok, w in checks if not ok]
print(f'{len(checks) - len(fails)} of {len(checks)} checks passed' + (': FAILED ' + '; '.join(fails) if fails else ''))
sys.exit(1 if fails or errors else 0)
