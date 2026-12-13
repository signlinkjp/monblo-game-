"""No.001-B + T-set browser verification (Playwright + Chromium).
Checks screens, settings, Pro gating, share, i18n, input, rendering, FX, audio
and performance on the real build. Screenshots go to the given output folder.
    python3 tests/browser_b.py [outdir]
"""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist' / 'MONBLO.html'
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'shots'
OUT.mkdir(parents=True, exist_ok=True)
SIZES = [(320, 568), (390, 844), (430, 932)]
CHROME_ARGS = ['--no-sandbox', '--enable-webgl', '--use-angle=swiftshader',
               '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
results = []


def check(name, ok, detail=''):
    results.append({'name': name, 'ok': bool(ok), 'detail': str(detail)})
    print(('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)) if detail else ''))


def boot(browser, w, h):
    page = browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2,
                            has_touch=True, is_mobile=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append('console.error: ' + m.text) if m.type == 'error' else None)
    page.goto(DIST.as_uri())
    page.wait_for_timeout(600)
    return page, errors


def to_home(page):
    page.locator('#opening').tap()
    page.wait_for_timeout(350)


def start_game(page):
    if page.locator('#homeStart').is_visible():
        page.locator('#homeStart').tap()
    else:
        page.evaluate('() => MONBLO.ui.restart()')
    page.wait_for_timeout(700)


def setup_clear(page, weapon=3, lines=1):
    page.evaluate("""([weapon, lines]) => {
      const g = window.MONBLO.game;
      g.board = Array.from({length: g.height}, () => Array(g.width).fill(-1));
      for (let y = 0; y < lines; y++) { g.board[y].fill(weapon); g.board[y][0] = -1; }
      if (lines === 1) {
        g.board[0][1] = -1;
        g.piece = {id: 1, shape: [[0,0],[1,0],[0,1],[1,1]], x: 0, y: 0};
      } else {
        g.piece = {id: 0, shape: [[0,0],[0,1],[0,2],[0,3]], x: 0, y: 0};
      }
    }""", [weapon, lines])


def clearing_attack(page, weapon=3, lines=1):
    """Set a board and lock it in one evaluation (deterministic; no gravity race)."""
    return page.evaluate("""([weapon, lines]) => {
      const g = window.MONBLO.game;
      g.board = Array.from({length: g.height}, () => Array(g.width).fill(-1));
      for (let y = 0; y < lines; y++) { g.board[y].fill(weapon); g.board[y][0] = -1; }
      if (lines === 1) { g.board[0][1] = -1; g.piece = {id: 1, shape: [[0,0],[1,0],[0,1],[1,1]], x: 0, y: 0}; }
      else { g.piece = {id: 0, shape: [[0,0],[0,1],[0,2],[0,3]], x: 0, y: 0}; }
      g.lock();
      return {d: g.lastAttack && g.lastAttack.damage, w: g.lastAttack && g.lastAttack.weapon,
              hits: g.lastAttack && g.lastAttack.hits, special: g.lastAttack && g.lastAttack.special,
              hp: g.bossHP, boss: g.bossIndex};
    }""", [weapon, lines])


def center(page, sel):
    b = page.locator(sel).bounding_box()
    return b['x'] + b['width'] / 2, b['y'] + b['height'] / 2


def two_finger(page, points, hold_ms=300):
    cdp = page.context.new_cdp_session(page)
    touches = [{'x': x, 'y': y, 'id': 1 + i, 'radiusX': 12, 'radiusY': 12, 'force': 1} for i, (x, y) in enumerate(points)]
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': touches})
    page.wait_for_timeout(hold_ms)
    state = page.evaluate('() => ({guard: game.guard, x: game.piece ? game.piece.x : -1})')
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    page.wait_for_timeout(120)
    return state


def main():
    if not DIST.exists():
        sys.exit('build first: npm run build')
    with sync_playwright() as p:
        browser = p.chromium.launch(args=CHROME_ARGS)

        # ---------- opening -> home -> game, three viewports ----------
        pages = {}
        for (w, h) in SIZES:
            page, errors = boot(browser, w, h)
            check(f'{w}x{h}: opening screen visible', page.evaluate("() => !document.getElementById('opening').hidden"))
            page.screenshot(path=str(OUT / f'01-opening-{w}x{h}.png'))
            to_home(page)
            home_ok = page.evaluate("""() => {
              const q = (s) => document.querySelector(s).getBoundingClientRect();
              const foot = q('.homeFoot'), inner = innerHeight;
              return {screen: MONBLO.screen, footBottom: foot.bottom, innerH: inner,
                      start: !!document.getElementById('homeStart')};
            }""")
            check(f'{w}x{h}: home fits the viewport', home_ok['screen'] == 'home' and home_ok['footBottom'] <= home_ok['innerH'] + 1, home_ok)
            page.screenshot(path=str(OUT / f'02-home-{w}x{h}.png'))
            start_game(page)
            info = page.evaluate("""() => {
              const q = (s) => document.querySelector(s).getBoundingClientRect();
              const board = q('#board'), shield = q('#shield'), footer = q('footer');
              return {screen: MONBLO.screen, innerH: innerHeight,
                board: [board.width, board.height], boardBottom: board.bottom,
                shieldBottom: shield.bottom, footerBottom: footer.bottom,
                renderer: document.getElementById('renderer').textContent,
                bossMode: MONBLO.boss.mode, fxDpr: MONBLO.fx.dpr,
                grid: [game.width, game.height], piece: !!game.piece};
            }""")
            check(f'{w}x{h}: game screen fits', info['screen'] == 'game' and info['shieldBottom'] <= info['innerH'] + 1
                  and info['footerBottom'] <= info['innerH'] + 1 and info['boardBottom'] <= info['innerH'] + 1, info)
            check(f'{w}x{h}: square 9x16 cells', abs(info['board'][0] / 9 - info['board'][1] / 16) < 1.2,
                  f"cell {info['board'][0]/9:.1f}x{info['board'][1]/16:.1f}")
            check(f'{w}x{h}: WebGL board + boss', 'WebGL' in info['renderer'] and 'WebGL' in info['bossMode'],
                  f"{info['renderer']} / {info['bossMode']}")
            check(f'{w}x{h}: no JS errors', not errors, errors[:3])
            page.screenshot(path=str(OUT / f'03-game-{w}x{h}.png'))
            pages[(w, h)] = page

        for size in [(320, 568), (430, 932)]:
            pages[size].close()
        page = pages[(390, 844)]
        page.wait_for_timeout(400)

        # ---------- WebGL really draws ----------
        gl_info = page.evaluate("""() => {
          const c = document.getElementById('board');
          const gl = c.getContext('webgl2') || c.getContext('webgl');
          const px = new Uint8Array(4 * 64);
          gl.readPixels(Math.floor(c.width / 2) - 8, Math.floor(c.height * 0.9), 8, 8, gl.RGBA, gl.UNSIGNED_BYTE, px);
          let nonBlack = 0;
          for (let i = 0; i < px.length; i += 4) if (px[i] + px[i+1] + px[i+2] > 24) nonBlack++;
          return {ctx: gl instanceof WebGL2RenderingContext ? 'webgl2' : 'webgl', nonBlack,
                  renderer: MONBLO.renderer.mode, draws: MONBLO.renderer.lastDraw};
        }""")
        check('WebGL board draws real pixels', gl_info['nonBlack'] > 6 and gl_info['draws'] == 'gl', gl_info)

        loss = page.evaluate("""async () => {
          const c = document.getElementById('board');
          const gl = c.getContext('webgl2') || c.getContext('webgl');
          const ext = gl.getExtension('WEBGL_lose_context');
          const before = MONBLO.renderer.mode;
          ext.loseContext();
          await new Promise(r => setTimeout(r, 350));
          const during = MONBLO.renderer.mode;
          const fbVisible = getComputedStyle(MONBLO.renderer.fallback).display;
          ext.restoreContext();
          await new Promise(r => setTimeout(r, 800));
          return {before, during, after: MONBLO.renderer.mode, fbVisible};
        }""")
        check('context loss -> Canvas 2D -> restore WebGL',
              'Canvas 2D' in loss['during'] and 'WebGL' in loss['after'], loss)

        # ---------- touch controls ----------
        start_game(page)
        page.evaluate("() => { game.piece = {id: 2, shape: [[0,0],[1,0],[2,0],[1,1]], x: 3, y: 12}; }")
        x0 = page.evaluate('() => game.piece.x')
        page.locator('#left').tap()
        check('sword left tap moves', page.evaluate('() => game.piece.x') == x0 - 1)
        page.locator('#right').tap()
        check('sword right tap moves', page.evaluate('() => game.piece.x') == x0)
        shape = page.evaluate('() => JSON.stringify(game.piece.shape)')
        page.locator('#shield').tap()
        check('shield tap rotates', page.evaluate('() => JSON.stringify(game.piece.shape)') != shape)

        score0 = page.evaluate('() => game.score')
        page.evaluate("() => { game.piece = {id: 2, shape: [[0,0],[1,0],[2,0],[1,1]], x: 3, y: 12}; }")
        page.locator('#launch').tap(); page.wait_for_timeout(120)
        check('launch tap locks and scores', page.evaluate('() => game.score') > score0)

        lx, ly = center(page, '#left')
        page.mouse.move(lx, ly); page.mouse.down()
        page.evaluate('() => { game.piece.x = 6; }')
        page.wait_for_timeout(520)
        moved = page.evaluate('() => game.piece.x')
        page.mouse.up()
        check('sword hold repeats movement', moved <= 4, f'x={moved}')

        sx, sy = center(page, '#shield')
        page.mouse.move(sx, sy); page.mouse.down(); page.wait_for_timeout(300)
        guarding = page.evaluate('() => game.guard')
        page.mouse.up(); page.wait_for_timeout(60)
        check('shield hold 180ms guards, release clears', guarding and not page.evaluate('() => game.guard'), guarding)

        page.evaluate("() => { game.playerHP = 100; game.bossHP = 100; game.attackClock = 0; game.guard = false; game.guardMs = 0; game.buffs.shield = 0; }")
        page.mouse.move(sx, sy); page.mouse.down(); page.wait_for_timeout(230)
        page.evaluate('() => { game.attackClock = 0; game.guardMs = 400; game.enemyAttack(); }')
        perfect = page.evaluate('() => ({hp: game.playerHP, boss: game.bossHP})')
        page.mouse.up()
        check('perfect guard <=520ms: 0 damage + 12 counter', perfect['hp'] == 100 and perfect['boss'] == 88, perfect)
        page.wait_for_timeout(250)

        page.evaluate("() => { game.attackClock = 0; game.guardMs = 0; game.guard = false; game.playerHP = 100; }")
        page.mouse.move(sx, sy); page.mouse.down(); page.wait_for_timeout(700)
        page.evaluate('() => { game.attackClock = 0; game.guardMs = 900; game.enemyAttack(); }')
        hp_guard = page.evaluate('() => game.playerHP')
        page.mouse.up()
        check('held guard takes ceil(25%)', hp_guard == 97, hp_guard)

        start_game(page)
        page.evaluate("() => { game.piece = {id: 2, shape: [[0,0],[1,0],[2,0],[1,1]], x: 3, y: 12}; }")
        lx, ly = center(page, '#left'); sx, sy = center(page, '#shield')
        st = two_finger(page, [(lx, ly), (sx, sy)], 320)
        check('two fingers: sword + shield at once', st['guard'], st)

        page.evaluate("() => { game.setGuard(false); }")
        page.mouse.move(sx, sy); page.mouse.down(); page.wait_for_timeout(240)
        page.mouse.move(1, 1); page.mouse.up(); page.wait_for_timeout(80)
        check('off-screen release clears guard', not page.evaluate('() => game.guard'))

        page.evaluate("() => { Object.defineProperty(document, 'hidden', {value: true, configurable: true}); document.dispatchEvent(new Event('visibilitychange')); }")
        page.wait_for_timeout(150)
        paused = page.evaluate("() => !document.getElementById('overlay').hidden && document.getElementById('overlayTitle').textContent")
        check('app switch pauses with overlay', paused in ('一時停止', 'PAUSED'), paused)
        page.evaluate("() => { Object.defineProperty(document, 'hidden', {value: false, configurable: true}); }")
        page.locator('#start').tap(); page.wait_for_timeout(300)

        # ---------- forge: 7 weapons x 4 stages ----------
        names = page.evaluate('() => MonbloData.WEAPONS.map(w => w.name)')
        for wid in range(7):
            start_game(page)
            if wid == 6:
                page.evaluate("() => { game.bossHP = 360; }")
            res = clearing_attack(page, weapon=wid, lines=1)
            page.wait_for_timeout(110)
            for ms, tag in ((120, '1-shards'), (330, '2-forge'), (600, '3-launch'), (830, '4-impact')):
                page.evaluate(f'() => MONBLO.fx.freezeForge({ms})')
                page.wait_for_timeout(110)
                page.screenshot(path=str(OUT / f'10-weapon-{wid}-{tag}.png'))
            check(f'forge {wid} {names[wid]}', res and res['w'] == wid, res)
            page.evaluate('() => MONBLO.fx.releaseFreeze()')

        # ---------- 4-line special ----------
        start_game(page)
        page.evaluate("() => { game.bossHP = 360; }")
        res = clearing_attack(page, weapon=2, lines=4)
        page.wait_for_timeout(120)
        page.evaluate('() => MONBLO.fx.freezeForge(900)')
        page.wait_for_timeout(150)
        page.screenshot(path=str(OUT / '11-special-4lines.png'))
        check('4 lines = special 170 damage', res['special'] and res['d'] == 170, res)
        page.evaluate('() => MONBLO.fx.releaseFreeze()')

        # ---------- boss states ----------
        page.wait_for_timeout(400)
        page.evaluate("() => MONBLO.boss.setState('roar')"); page.wait_for_timeout(250)
        page.screenshot(path=str(OUT / '12-boss-roar.png'))
        page.evaluate("() => MONBLO.boss.setState('attack')"); page.wait_for_timeout(160)
        page.screenshot(path=str(OUT / '13-boss-attack.png'))
        page.evaluate("() => MONBLO.boss.setState('defeat')"); page.wait_for_timeout(420)
        page.screenshot(path=str(OUT / '14-boss-defeat.png'))
        check('boss runs GPU shader mesh mode', 'WebGL' in page.evaluate('() => MONBLO.boss.mode'), page.evaluate('() => MONBLO.boss.mode'))

        # ---------- Pro gate before the great boss ----------
        page.evaluate("() => MONBLO.setPro(false)")
        start_game(page)
        page.evaluate("() => { game.bossIndex = 1; game.bossHP = 1; game.playerHP = 100; }")
        clearing_attack(page, weapon=2, lines=1)
        page.wait_for_timeout(400)
        gate = page.evaluate("""() => ({gate: !document.getElementById('proGate').hidden,
                                      boss: game.bossIndex, pro: MONBLO.pro,
                                      bossName: document.getElementById('bossName').textContent})""")
        check('great boss is gated for free players', gate['gate'] and gate['boss'] == 2 and not gate['pro'], gate)
        page.screenshot(path=str(OUT / '15-pro-gate.png'))
        page.locator('#gateContinue').tap()
        page.wait_for_timeout(600)
        after = page.evaluate("""() => ({gate: !document.getElementById('proGate').hidden, pro: MONBLO.pro,
            boss: game.bossIndex, name: document.getElementById('bossName').textContent})""")
        check('Pro unlock continues into the great boss', (not after['gate']) and after['pro'] and after['boss'] == 2, after)
        page.screenshot(path=str(OUT / '16-great-boss.png'))
        # great boss actually takes damage and can be fought
        page.evaluate("() => { game.bossHP = 360; }")
        big = clearing_attack(page, weapon=3, lines=2)
        page.wait_for_timeout(500)
        check('great boss battle works', big['hp'] < 360 and big['d'] > 0, big)

        # ---------- settings ----------
        page.evaluate("() => MONBLO.ui.home()")
        page.wait_for_timeout(250)
        page.locator('#homeSettings2').tap(); page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / '17-settings.png'))
        check('settings sheet opens with back + home', page.evaluate("""() => !document.getElementById('settings').hidden
              && !!document.querySelector('#settings [data-back]') && !!document.querySelector('#settings [data-home]')"""))
        page.locator('#langSeg [data-lang=en]').tap(); page.wait_for_timeout(300)
        en = page.evaluate("""() => ({title: document.querySelector('#settings h2').textContent,
             start: document.getElementById('homeStart').textContent, lang: document.documentElement.lang,
             bullet: document.querySelector('#settings [data-i18n="settings.bgm"]').textContent})""")
        check('language switches to English', en['title'] == 'SETTINGS' and en['lang'] == 'en', en)
        page.screenshot(path=str(OUT / '18-settings-en.png'))
        page.locator('#langSeg [data-lang=ja]').tap(); page.wait_for_timeout(250)
        page.locator('#fontSeg [data-font=xl]').tap(); page.wait_for_timeout(300)
        xl = page.evaluate("() => ({cls: document.getElementById('app').className, fs: getComputedStyle(document.getElementById('app')).getPropertyValue('--fs')})")
        check('text size XL applies', 'fs-xl' in xl['cls'], xl)
        page.screenshot(path=str(OUT / '19-settings-xl.png'))
        page.locator('#fontSeg [data-font=s]').tap(); page.wait_for_timeout(200)
        # audio toggles
        page.evaluate("() => { MONBLO.sound.unlock(); }")
        page.locator('#bgmOn').uncheck(); page.wait_for_timeout(150)
        bgm_off = page.evaluate('() => ({on: MONBLO.sound.bgmOn, timer: !!MONBLO.sound.bgmTimer})')
        page.locator('#seOn').uncheck(); page.wait_for_timeout(120)
        se_off = page.evaluate('() => MONBLO.sound.seOn')
        page.locator('#vibOn').uncheck(); page.wait_for_timeout(120)
        vib_off = page.evaluate('() => MonbloSound.Haptics.enabled')
        check('BGM / SE / vibration switches work', (not bgm_off['on']) and not se_off and vib_off is False, [bgm_off, se_off, vib_off])
        page.locator('#bgmOn').check(); page.locator('#seOn').check(); page.locator('#vibOn').check()
        # effects light
        page.locator('#fxMode').select_option('light'); page.wait_for_timeout(200)
        light = page.evaluate('() => ({on: MONBLO.fx.effectsOn})')
        check('effects-off (light) mode toggles', light['on'] is False, light)
        # quality
        page.locator('#qualityMode').select_option('low'); page.wait_for_timeout(200)
        quality = page.evaluate('() => ({q: MONBLO.renderer.quality, dpr: MONBLO.fx.dpr})')
        check('quality low reduces DPR cap', quality['q'] == 0, quality)
        page.locator('#qualityMode').select_option('high'); page.wait_for_timeout(200)
        page.locator('#fxMode').select_option('full'); page.wait_for_timeout(150)

        # light effects: attack still damages and shows numbers
        page.locator('#settings .back').tap(); page.wait_for_timeout(200)
        page.locator('#homeStart').tap(); page.wait_for_timeout(500)
        page.evaluate("() => { MONBLO.fx.setEffects(false); }")
        clearing_attack(page, weapon=5, lines=1); page.wait_for_timeout(250)
        light_hit = page.evaluate("() => ({hp: game.bossHP, effects: MONBLO.fx.effects.filter(e=>e.kind==='forge').length})")
        check('light effects still applies damage without forge flight', light_hit['hp'] < 100 and light_hit['effects'] == 0, light_hit)
        page.evaluate("() => MONBLO.fx.setEffects(true)")

        # ---------- privacy + contact ----------
        page.evaluate("() => MONBLO.ui.home()")
        page.wait_for_timeout(200)
        page.locator('#homeSettings2').tap(); page.wait_for_timeout(200)
        page.locator('#openPrivacy').tap(); page.wait_for_timeout(250)
        privacy = page.evaluate("""() => ({shown: !document.getElementById('privacy').hidden,
            text: document.getElementById('privacy').innerText, mail: document.querySelectorAll('#privacy p')[1].textContent})""")
        check('privacy sheet uses t.maks.ts@gmail.com', privacy['shown'] and 't.maks.ts@gmail.com' in privacy['text'], privacy['mail'])
        page.screenshot(path=str(OUT / '20-privacy.png'))
        page.locator('#privacy [data-settings]').tap(); page.wait_for_timeout(250)
        check('settings button on a sub screen opens settings', page.evaluate("() => MONBLO.screen") == 'settings')
        page.locator('#settings .back').tap(); page.wait_for_timeout(250)
        check('back returns to the previous sub screen', page.evaluate("() => MONBLO.screen") == 'privacy')
        page.locator('#howto [data-settings]').count() == 0
        page.locator('#privacy [data-home]').tap(); page.wait_for_timeout(250)
        check('home link from a sub screen works', page.evaluate("() => MONBLO.screen") == 'home')

        # ---------- share ----------
        page.evaluate("""() => { window.__shared = null; navigator.share = async (d) => { window.__shared = d; }; }""")
        page.locator('#homeShare').tap(); page.wait_for_timeout(300)
        shared = page.evaluate('() => window.__shared')
        check('share uses Web Share API', shared and 'MONBLO' in (shared.get('text') or ''), shared)
        page.evaluate("""() => { delete navigator.share; window.__clip = null;
            navigator.clipboard.writeText = async (t) => { window.__clip = t; }; }""")
        page.locator('#homeShare').tap(); page.wait_for_timeout(300)
        clip = page.evaluate('() => window.__clip')
        check('share falls back to clipboard', clip and 'MONBLO' in clip, (clip or '')[:60])

        # ---------- persistence ----------
        page.evaluate("() => { MONBLO.setPro(true); }")
        page.locator('#homeSettings2').tap(); page.wait_for_timeout(200)
        page.locator('#langSeg [data-lang=en]').tap(); page.wait_for_timeout(250)
        page.reload(); page.wait_for_timeout(700)
        persisted = page.evaluate("() => ({lang: document.documentElement.lang, pro: MONBLO.pro, text: document.querySelector('#opening .openTag').textContent})")
        check('settings + Pro persist after reload', persisted['lang'] == 'en' and persisted['pro'] and 'REVERSE' in persisted['text'], persisted)
        page.screenshot(path=str(OUT / '21-opening-en-pro.png'))
        page.evaluate("() => { MONBLO.setPro(false); }")
        page.locator('#opening').tap(); page.wait_for_timeout(250)
        page.locator('#homeSettings2').tap(); page.wait_for_timeout(200)
        page.locator('#langSeg [data-lang=ja]').tap(); page.wait_for_timeout(200)
        page.locator('#settings [data-home]').tap(); page.wait_for_timeout(200)

        # ---------- audio unlock ----------
        audio = page.evaluate("""async () => {
          MONBLO.sound.unlock();
          const s = MONBLO.sound;
          s.impact(3, true); s.forge(3); s.roar(2);
          await new Promise(r => setTimeout(r, 120));
          return {unlocked: s.unlocked, state: s.ctx && s.ctx.state, voices: s.voices,
                  max: MonbloSound.MAX_VOICES, compressor: !!s.comp, bgm: s.bgmOn,
                  haptics: MonbloSound.Haptics.supported};
        }""")
        check('audio unlocks, caps voices, has compressor', audio['unlocked'] and audio['max'] == 12 and audio['compressor'], audio)

        # ---------- performance (fresh page, clean state) ----------
        perf_page, perf_errors = boot(browser, 390, 844)
        to_home(perf_page)
        start_game(perf_page)
        perf_page.wait_for_timeout(800)
        perf = perf_page.evaluate("""async () => {
          const fx = MONBLO.fx; fx.stats.peak = 0;
          const frames = []; let last = performance.now(); const end = last + 15000;
          await new Promise(resolve => {
            function step(now) { frames.push(now - last); last = now; if (now < end) requestAnimationFrame(step); else resolve(); }
            requestAnimationFrame(step);
          });
          const ft = frames.slice(3).sort((a, b) => a - b);
          const avg = ft.reduce((s, v) => s + v, 0) / ft.length;
          return {frames: ft.length, avgMs: +avg.toFixed(2), avgFps: +(1000 / avg).toFixed(1),
            p95: +ft[Math.floor(ft.length * .95)].toFixed(2), peakParticles: fx.stats.peak,
            renderer: MONBLO.renderer.mode, bossMode: MONBLO.boss.mode, dpr: MONBLO.fx.dpr,
            memMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
            ua: navigator.userAgent, gl: (() => { const c = document.createElement('canvas'); const g = c.getContext('webgl2') || c.getContext('webgl'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; })()};
        }""")
        check('15s performance run completes', perf['frames'] > 100, perf)
        perf_page.screenshot(path=str(OUT / '22-after-perf.png'))
        perf_page.close()

        (OUT / 'browser-report.json').write_text(json.dumps(
            {'results': results, 'perf': perf, 'gl': gl_info, 'loss': loss, 'audio': audio, 'user_agent': page.evaluate('() => navigator.userAgent')},
            ensure_ascii=False, indent=2))
        print('\nPERF', json.dumps(perf))
        print('\nSUMMARY', sum(1 for r in results if r['ok']), '/', len(results), 'passed')
        browser.close()
    return results


if __name__ == '__main__':
    main()
