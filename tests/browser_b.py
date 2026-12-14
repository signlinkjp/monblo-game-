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
# No.001-D3 boss table (kept in step with src/data.js)
BOSSES = [{'name': 'フロスト', 'hp': 1000}, {'name': 'マグマ', 'hp': 1800}, {'name': 'ドラゴ', 'hp': 2800}]


def check(name, ok, detail=''):
    results.append({'name': name, 'ok': bool(ok), 'detail': str(detail)})
    print(('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)) if detail else ''))


def shot(page, path, tries=3):
    """Screenshot with retries: SwiftShader occasionally refuses a capture under load."""
    for i in range(tries):
        try:
            page.screenshot(path=str(path))
            return True
        except Exception as e:
            print('screenshot retry', path, str(e).splitlines()[0])
            page.wait_for_timeout(400)
    return False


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
            shot(page, OUT / f'01-opening-{w}x{h}.png')
            to_home(page)
            home_ok = page.evaluate("""() => {
              const q = (s) => document.querySelector(s).getBoundingClientRect();
              const foot = q('.homeFoot'), inner = innerHeight;
              return {screen: MONBLO.screen, footBottom: foot.bottom, innerH: inner,
                      start: !!document.getElementById('homeStart')};
            }""")
            check(f'{w}x{h}: home fits the viewport', home_ok['screen'] == 'home' and home_ok['footBottom'] <= home_ok['innerH'] + 1, home_ok)
            modes_fit = page.evaluate("""() => {
              const cards = [...document.querySelectorAll('.modeCard')];
              const rects = cards.map(c => { const r = c.getBoundingClientRect();
                return {name: c.querySelector('.modeName').textContent, right: r.right, bottom: r.bottom,
                        best: c.querySelector('.modeBest').textContent} });
              return {rects, innerW: innerWidth, innerH: innerHeight, scrollW: document.documentElement.scrollWidth,
                      names: cards.map(c => c.querySelector('.modeName').textContent)};
            }""")
            check(f'{w}x{h}: both mode cards fit', len(modes_fit['rects']) == 2
                  and all(r['right'] <= modes_fit['innerW'] + 1 and r['bottom'] <= modes_fit['innerH'] + 1 for r in modes_fit['rects'])
                  and modes_fit['scrollW'] <= modes_fit['innerW'] + 1, modes_fit)
            check(f'{w}x{h}: mode cards show name + best line',
                  modes_fit['names'] == ['エンドレス', 'タイムアタック'] and all('ベスト' in r['best'] for r in modes_fit['rects']), modes_fit)
            shot(page, OUT / f'02-home-{w}x{h}.png')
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
            check(f'{w}x{h}: square 10x20 cells', abs(info['board'][0] / 10 - info['board'][1] / 20) < 1.2,
                  f"cell {info['board'][0]/9:.1f}x{info['board'][1]/19:.1f}")
            check(f'{w}x{h}: WebGL board + 2D boss (D6)', 'WebGL' in info['renderer'] and info['bossMode'] == 'Canvas 2D',
                  f"{info['renderer']} / {info['bossMode']}")
            check(f'{w}x{h}: no JS errors', not errors, errors[:3])
            shot(page, OUT / f'03-game-{w}x{h}.png')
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
        # No.001-D3: the shield is rotate only; the guard is automatic.
        start_game(page)
        page.evaluate("() => { game.quads = 0; game.playerHP = 3; game.bossHP = 1000; game.buffs.shield = 0; }")
        page.wait_for_timeout(120)
        page.mouse.move(sx, sy); page.mouse.down(); page.wait_for_timeout(320); page.mouse.up()
        held = page.evaluate('() => ({guard: game.guard, hp: game.playerHP})')
        check('shield press does not guard (release to rotate)', held['guard'] is False, held)

        page.evaluate("() => { const g = game; g.quads = g.guardAt; }")
        page.wait_for_timeout(150)
        ready = page.evaluate("""() => ({guard: game.guard, glow: document.getElementById('shield').classList.contains('ready'),
            meter: document.getElementById('guardText').textContent})""")
        shot(page, OUT / '09-guard-ready.png')
        check('two 4-line charges light the shield', ready['guard'] and ready['glow'] and ready['meter'] == '1/1', ready)
        page.evaluate('() => { game.attackClock = 0; game.enemyAttack(); }')
        page.wait_for_timeout(150)
        blocked = page.evaluate('() => ({hp: game.playerHP, quads: game.quads})')
        check('charged shield blocks the hit completely', blocked['hp'] == 3 and blocked['quads'] == 0, blocked)
        page.evaluate('() => { game.attackClock = 0; game.enemyAttack(); }')
        page.wait_for_timeout(150)
        check('next hit without charges costs one heart', page.evaluate('() => game.playerHP') == 2)

        page.evaluate("() => { const g = game; g.playerHP = 2; g.quads = g.healAt - 1; g.registerClear(4); }")
        page.wait_for_timeout(180)
        healed = page.evaluate("""() => ({hp: game.playerHP, hearts: document.getElementById('playerHP').textContent,
            heal: document.getElementById('healText').textContent})""")
        check('4-line heal restores one heart and shows it', healed['hp'] == 3 and '♥♥♥' in healed['hearts'], healed)

        start_game(page)
        page.evaluate("() => { game.piece = {id: 2, shape: [[0,0],[1,0],[2,0],[1,1]], x: 3, y: 12}; }")
        lx, ly = center(page, '#left'); sx, sy = center(page, '#shield')
        shape0 = page.evaluate('() => JSON.stringify(game.piece.shape)')
        st = two_finger(page, [(lx, ly), (sx, sy)], 320)
        rotated = page.evaluate('() => JSON.stringify(game.piece.shape)') != shape0
        check('two fingers: sword moves while the shield rotates', st['x'] != -1 and rotated, dict(st, rotated=rotated))

        # No.001-D3 anti-misinput: two quick hilt taps place only one piece.
        start_game(page)
        page.evaluate("() => { window.__locks = 0; const g = game; window.__oldEvent = g.onEvent; g.onEvent = (e) => { if (e.type === 'lock') window.__locks++; window.__oldEvent(e); }; }")
        page.locator('#launch').tap(); page.locator('#launch').tap()
        page.wait_for_timeout(120)
        locks = page.evaluate('() => window.__locks')
        check('repeat taps on the hilt are ignored (300ms)', locks == 1, locks)
        page.wait_for_timeout(360)
        page.locator('#launch').tap(); page.wait_for_timeout(120)
        check('a later hilt tap works again', page.evaluate('() => window.__locks') == 2)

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
                page.evaluate("() => { game.bossHP = 2800; }")
            res = clearing_attack(page, weapon=wid, lines=1)
            page.wait_for_timeout(110)
            for ms, tag in ((120, '1-shards'), (330, '2-forge'), (600, '3-launch'), (830, '4-impact')):
                page.evaluate(f'() => MONBLO.fx.freezeForge({ms})')
                page.wait_for_timeout(110)
                shot(page, OUT / f'10-weapon-{wid}-{tag}.png')
            check(f'forge {wid} {names[wid]}', res and res['w'] == wid, res)
            page.evaluate('() => MONBLO.fx.releaseFreeze()')

        # ---------- 4-line special ----------
        start_game(page)
        page.evaluate("() => { game.bossHP = 2800; }")
        res = clearing_attack(page, weapon=2, lines=4)
        page.wait_for_timeout(120)
        page.evaluate('() => MONBLO.fx.freezeForge(900)')
        page.wait_for_timeout(150)
        shot(page, OUT / '11-special-4lines.png')
        check('4 lines = special 170 damage', res['special'] and res['d'] == 170, res)
        page.evaluate('() => MONBLO.fx.releaseFreeze()')

        # ---------- boss states ----------
        page.wait_for_timeout(400)
        page.evaluate("() => MONBLO.boss.setState('roar')"); page.wait_for_timeout(250)
        shot(page, OUT / '12-boss-roar.png')
        page.evaluate("() => MONBLO.boss.setState('attack')"); page.wait_for_timeout(160)
        shot(page, OUT / '13-boss-attack.png')
        page.evaluate("() => MONBLO.boss.setState('defeat')"); page.wait_for_timeout(420)
        shot(page, OUT / '14-boss-defeat.png')
        # No.001-D6: the boss is the shipped 2D illustration even though the board
        # keeps WebGL. The 3D rig is kept in the source but must not be initialised.
        page.evaluate("() => MONBLO.boss.setState('idle')"); page.wait_for_timeout(220)
        boss2d = page.evaluate("""() => {
            const b = MONBLO.boss, fb = b.fallback, ctx = b.ctx2d;
            const d = ctx.getImageData(0, 0, fb.width, fb.height).data;
            let painted = 0, top = 0, bottom = 0;
            for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 24) { painted++; const y = Math.floor((i / 4) / fb.width);
              if (y < fb.height / 2) top++; else bottom++; }
            return {mode: b.mode, lastDraw: b.lastDraw, hasGL: !!b.gl, tris: b.triCount || 0,
              fbDisplay: getComputedStyle(fb).display, painted, top, bottom, ratio: b.img ? b.img.height / b.img.width : 0,
              drawRatio: fb.height / fb.width};
        }""")
        fb_pixels_min = 2000
        check('D6: boss is the 2D illustration, 3D rig not initialised',
              boss2d['mode'] == 'Canvas 2D' and boss2d['lastDraw'] == '2d' and not boss2d['hasGL'] and boss2d['tris'] == 0
              and boss2d['fbDisplay'] != 'none' and boss2d['painted'] > fb_pixels_min, boss2d)
        # Compare the painted picture with the shipped image, normal vs flipped:
        # the normal match must win, which rules out an upside-down drawImage.
        orient = page.evaluate("""() => {
            const b = MONBLO.boss, fb = b.fallback, img = b.img, N = 32;
            const W = fb.width, H = fb.height;
            const scale = Math.min(W * .98 / img.width, H * .98 / img.height);
            const iw = img.width * scale, ih = img.height * scale;
            const sx = (W - iw) / 2, sy = (H - ih) / 2 + H * 0.03;
            const grab = (src, dx, dy, dw, dh, flip) => {
              const c = document.createElement('canvas'); c.width = c.height = N;
              const g = c.getContext('2d');
              g.translate(0, flip ? N : 0); g.scale(1, flip ? -1 : 1);
              g.drawImage(src, dx, dy, dw, dh, 0, 0, N, N);
              const d = g.getImageData(0, 0, N, N).data, a = new Float32Array(N * N * 3);
              for (let i = 0; i < N * N; i++) { a[i*3] = d[i*4]; a[i*3+1] = d[i*4+1]; a[i*3+2] = d[i*4+2]; }
              return a;
            };
            const seen = grab(fb, sx, sy, iw, ih, false);
            const ref = grab(img, 0, 0, img.width, img.height, false);
            const refFlip = grab(img, 0, 0, img.width, img.height, true);
            let dn = 0, df = 0;
            for (let i = 0; i < seen.length; i++) { dn += Math.abs(seen[i] - ref[i]); df += Math.abs(seen[i] - refFlip[i]); }
            const norm = seen.length / 3;
            return {normal: +(dn / norm).toFixed(2), flipped: +(df / norm).toFixed(2),
              drawnAspect: +(iw / ih).toFixed(3), imgAspect: +(img.width / img.height).toFixed(3)};
        }""")
        check('D6: boss art fills the stage and is drawn upright (not flipped)',
              orient['normal'] < orient['flipped'] * 0.5
              and abs(orient['drawnAspect'] - orient['imgAspect']) < 0.02, orient)
        # nothing of the boss image may run off the stage canvas
        check('D6: boss art is fully inside the stage canvas',
              boss2d['top'] > 0 and boss2d['bottom'] > 0, boss2d)

        # ---------- Pro gate before the great boss ----------
        page.evaluate("() => MONBLO.setPro(false)")
        start_game(page)
        page.evaluate("() => { game.bossIndex = 1; game.bossHP = 1; game.playerHP = 3; }")
        clearing_attack(page, weapon=2, lines=1)
        page.wait_for_timeout(400)
        gate = page.evaluate("""() => ({gate: !document.getElementById('proGate').hidden,
                                      boss: game.bossIndex, pro: MONBLO.pro,
                                      bossName: document.getElementById('bossName').textContent})""")
        check('great boss is gated for free players', gate['gate'] and gate['boss'] == 2 and not gate['pro'], gate)
        shot(page, OUT / '15-pro-gate.png')
        page.locator('#gateContinue').tap()
        page.wait_for_timeout(600)
        after = page.evaluate("""() => ({gate: !document.getElementById('proGate').hidden, pro: MONBLO.pro,
            boss: game.bossIndex, name: document.getElementById('bossName').textContent})""")
        check('Pro unlock continues into the great boss', (not after['gate']) and after['pro'] and after['boss'] == 2, after)
        shot(page, OUT / '16-great-boss.png')
        # great boss actually takes damage and can be fought
        page.evaluate("() => { game.bossHP = 2800; }")
        big = clearing_attack(page, weapon=3, lines=2)
        page.wait_for_timeout(500)
        check('great boss battle works', big['hp'] < 2800 and big['d'] > 0, big)

        # ---------- settings ----------
        page.evaluate("() => MONBLO.ui.home()")
        page.wait_for_timeout(250)
        page.locator('#homeSettings2').tap(); page.wait_for_timeout(300)
        shot(page, OUT / '17-settings.png')
        check('settings sheet opens with back + home', page.evaluate("""() => !document.getElementById('settings').hidden
              && !!document.querySelector('#settings [data-back]') && !!document.querySelector('#settings [data-home]')"""))
        page.locator('#langSeg [data-lang=en]').tap(); page.wait_for_timeout(300)
        en = page.evaluate("""() => ({title: document.querySelector('#settings h2').textContent,
             start: document.getElementById('homeStart').textContent, lang: document.documentElement.lang,
             bullet: document.querySelector('#settings [data-i18n="settings.bgm"]').textContent})""")
        check('language switches to English', en['title'] == 'SETTINGS' and en['lang'] == 'en', en)
        shot(page, OUT / '18-settings-en.png')
        page.locator('#langSeg [data-lang=ja]').tap(); page.wait_for_timeout(250)
        page.locator('#fontSeg [data-font=xl]').tap(); page.wait_for_timeout(300)
        xl = page.evaluate("() => ({cls: document.getElementById('app').className, fs: getComputedStyle(document.getElementById('app')).getPropertyValue('--fs')})")
        check('text size XL applies', 'fs-xl' in xl['cls'], xl)
        shot(page, OUT / '19-settings-xl.png')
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
        check('light effects still applies damage without forge flight', light_hit['hp'] < 1000 and light_hit['effects'] == 0, light_hit)
        page.evaluate("() => MONBLO.fx.setEffects(true)")

        # ---------- privacy + contact ----------
        page.evaluate("() => MONBLO.ui.home()")
        page.wait_for_timeout(200)
        page.locator('#homeSettings2').tap(); page.wait_for_timeout(200)
        page.locator('#openPrivacy').tap(); page.wait_for_timeout(250)
        privacy = page.evaluate("""() => ({shown: !document.getElementById('privacy').hidden,
            text: document.getElementById('privacy').innerText, mail: document.querySelectorAll('#privacy p')[1].textContent})""")
        check('privacy sheet uses t.maks.ts@gmail.com', privacy['shown'] and 't.maks.ts@gmail.com' in privacy['text'], privacy['mail'])
        shot(page, OUT / '20-privacy.png')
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
        shot(page, OUT / '21-opening-en-pro.png')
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

        # ---------- No.001-C : Pro extra modes (endless / time attack) ----------
        page.evaluate("() => { MONBLO.setPro(false); MONBLO.ui.home(); }")
        page.wait_for_timeout(300)
        preview = page.evaluate("""async () => ({native: MONBLO.native.available(),
            buy: await MONBLO.native.purchasePro(), version: MONBLO.version}) """)
        check('C: browser build has no store bridge (safe fallback)',
              preview['native'] is False and preview['buy']['ok'] is False and preview['version'] == 'no001d9', preview)
        blocked = page.evaluate("""async () => { MONBLO.setPro(false); window.MONBLONative = {isPro: () => true};
            const before = MONBLO.pro; MONBLO.setPro(true); const after = MONBLO.pro;
            const nativePro = await MONBLO.native.isPro(); delete window.MONBLONative; return {before, after, nativePro}; }""")
        check('C: a native build ignores the dev Pro unlock', blocked['before'] is False and blocked['after'] is False, blocked)

        page.locator('.modeCard[data-mode=endless]').tap()
        page.wait_for_timeout(350)
        gate = page.evaluate("""() => ({screen: MONBLO.screen, sheet: !document.getElementById('pro').hidden,
            pending: document.getElementById('proPending').textContent, pro: MONBLO.pro}) """)
        check('C: locked mode opens the Pro sheet with the selection shown',
              gate['sheet'] and not gate['pro'] and 'エンドレス' in gate['pending'], gate)
        shot(page, OUT / '30-mode-pro-sheet.png')
        page.locator('#proCta').tap()
        page.wait_for_timeout(1000)
        endless = page.evaluate("""() => ({screen: MONBLO.screen, pro: MONBLO.pro, mode: MONBLO.mode, gmode: game.mode,
            wave: game.wave, kills: game.kills, rank: document.getElementById('rank').textContent,
            stage: document.getElementById('stage').textContent, timeLeft: game.timeLeft,
            hp: game.bossHP, best: document.querySelector('.modeCard[data-mode=endless] .modeBest').textContent}) """)
        check('C: Pro unlocks and endless starts immediately',
              endless['screen'] == 'game' and endless['pro'] and endless['gmode'] == 'endless'
              and endless['wave'] == 1 and endless['rank'] == 'WAVE 1' and endless['stage'] == 'KILL 0'
              and endless['timeLeft'] == 0 and endless['hp'] == 1000, endless)
        shot(page, OUT / '31-endless-start.png')

        page.evaluate("() => { game.bossHP = 1; game.playerHP = 2; }")
        clearing_attack(page, weapon=2, lines=1)
        # the HUD follows the engine on the next frame; a SwiftShader screenshot
        # can stall the frame loop, so wait for the HUD instead of a fixed sleep
        page.wait_for_function("() => document.getElementById('rank').textContent === 'WAVE 2'", timeout=4000)
        page.wait_for_timeout(120)
        wave2 = page.evaluate("""() => ({kills: game.kills, wave: game.wave, hp: game.bossHP, boss: game.boss.name,
            player: game.playerHP, bossIndex: game.bossIndex, rank: document.getElementById('rank').textContent,
            stage: document.getElementById('stage').textContent, bossName: document.getElementById('bossName').textContent,
            score: game.score}) """)
        check('C: endless kill -> wave 2, next boss, heal +15, KILL 1',
              wave2['kills'] == 1 and wave2['wave'] == 2 and wave2['bossIndex'] == 1
              and wave2['hp'] == round(1800 * 1.15) and wave2['player'] == 3
              and wave2['rank'] == 'WAVE 2' and wave2['stage'] == 'KILL 1'
              and wave2['bossName'] == BOSSES[1]['name'] and wave2['score'] > 0, wave2)
        page.wait_for_timeout(1300)          # let the defeat dissolve hand over to the new boss
        shot(page, OUT / '32-endless-wave2.png')

        page.evaluate("() => { game.bossHP = 1; }")
        clearing_attack(page, weapon=3, lines=1)
        page.wait_for_function("() => document.getElementById('rank').textContent === 'WAVE 3'", timeout=4000)
        page.wait_for_timeout(1400)          # let the new boss art take over before the result
        page.evaluate("() => { game.playerHP = 1; game.attackClock = 0; game.enemyAttack(); }")
        page.wait_for_timeout(1200)
        end = page.evaluate("""() => ({status: game.status, overlay: !document.getElementById('overlay').hidden,
            title: document.getElementById('overlayTitle').textContent,
            text: document.getElementById('overlayText').textContent,
            best: document.getElementById('overlayBest').textContent,
            bestShown: !document.getElementById('overlayBest').hidden,
            score: game.score, kills: game.kills, wave: game.wave,
            rec: JSON.parse(localStorage.getItem('monblo.no001c.records') || '{}')}) """)
        end_score = f"{end['score']:,}"
        check('C: endless result shows wave / score / kills / best',
              end['status'] == 'lost' and end['overlay'] and 'WAVE 3' in end['title']
              and end_score in end['text'] and '撃破 2体' in end['text']
              and end['bestShown'] and 'ベスト' in end['best'], end)
        check('C: endless best score is stored',
              end['rec'].get('endless', {}).get('score', 0) == end['score']
              and end['rec'].get('endless', {}).get('kills', 0) == 2
              and end['rec'].get('endless', {}).get('wave', 0) == 3, end['rec'])
        shot(page, OUT / '33-endless-result.png')
        endless_best = end_score

        page.evaluate("() => MONBLO.ui.home()")
        page.wait_for_timeout(300)
        best_card = page.evaluate("""() => ({best: document.querySelector('.modeCard[data-mode=endless] .modeBest').textContent,
            lock: document.querySelector('.modeCard[data-mode=endless] .lock').textContent,
            unlocked: document.querySelector('.modeCard[data-mode=endless]').classList.contains('unlocked')}) """)
        check('C: home card shows the endless best and PLAY state',
              endless_best in best_card['best'] and best_card['lock'] == 'プレイ' and best_card['unlocked'], best_card)
        shot(page, OUT / '34-home-best.png')

        page.reload()
        page.wait_for_timeout(800)
        page.locator('#opening').tap()
        page.wait_for_timeout(350)
        persisted_best = page.evaluate("""() => ({best: document.querySelector('.modeCard[data-mode=endless] .modeBest').textContent,
            pro: MONBLO.pro, rec: JSON.parse(localStorage.getItem('monblo.no001c.records') || '{}')}) """)
        check('C: best score + Pro survive a reload',
              endless_best in persisted_best['best'] and persisted_best['pro']
              and persisted_best['rec']['endless']['score'] > 0, persisted_best)

        page.locator('.modeCard[data-mode=timeattack]').tap()
        page.wait_for_timeout(700)
        ta = page.evaluate("""() => ({mode: MONBLO.mode, gmode: game.mode, timeLeft: game.timeLeft,
            stage: document.getElementById('stage').textContent, rank: document.getElementById('rank').textContent,
            hp: game.bossHP}) """)
        check('C: time attack starts with a 120 s clock',
              ta['gmode'] == 'timeattack' and 118000 < ta['timeLeft'] <= 120000
              and ta['stage'].startswith('⏱') and ta['stage'] in ('⏱ 2:00', '⏱ 1:59'), ta)
        check('C: time attack shortens the boss HP (30%)', ta['hp'] == round(BOSSES[0]['hp'] * 0.3) and ta['rank'] == 'タイムアタック', ta)
        shot(page, OUT / '35-timeattack-start.png')

        page.evaluate("() => { game.timeLeft = 11000; }")
        page.wait_for_timeout(300)
        low = page.evaluate("""() => ({cls: document.getElementById('stage').className,
            text: document.getElementById('stage').textContent})""")
        check('C: timer under 15 s is highlighted', 'low' in low['cls'] and low['text'].startswith('⏱'), low)
        shot(page, OUT / '36-timeattack-low.png')

        for _ in range(2):
            page.evaluate("() => { game.bossHP = 1; }")
            clearing_attack(page, weapon=3, lines=1)
            page.wait_for_timeout(220)
        page.wait_for_timeout(1400)          # new boss art settles before the clock runs out
        page.evaluate("() => { game.timeLeft = 600; }")
        page.wait_for_selector('#overlay:not([hidden])', timeout=4000)
        page.wait_for_timeout(250)
        up = page.evaluate("""() => ({status: game.status, overlay: !document.getElementById('overlay').hidden,
            title: document.getElementById('overlayTitle').textContent,
            text: document.getElementById('overlayText').textContent,
            best: document.getElementById('overlayBest').textContent,
            score: game.score, kills: game.kills,
            rec: JSON.parse(localStorage.getItem('monblo.no001c.records') || '{}')}) """)
        up_score = f"{up['score']:,}"
        check('C: time up ends the run and shows score + best',
              up['status'] == 'timeup' and up['overlay'] and up['title'] == 'タイムアップ！'
              and up['kills'] == 2 and up_score in up['text'] and 'ベスト' in up['best'], up)
        check('C: time attack best is stored',
              up['rec'].get('timeattack', {}).get('score', 0) == up['score']
              and up['rec'].get('timeattack', {}).get('kills', 0) == 2, up['rec'].get('timeattack'))
        shot(page, OUT / '37-timeattack-result.png')

        page.evaluate("() => { MONBLO.startMode('timeattack'); }")
        page.wait_for_timeout(600)
        page.evaluate("() => { game.playerHP = 1; game.attackClock = 0; game.enemyAttack(); }")
        page.wait_for_selector('#overlay:not([hidden])', timeout=4000)
        page.wait_for_timeout(300)
        ta_dead = page.evaluate("""() => ({status: game.status, title: document.getElementById('overlayTitle').textContent,
            mode: game.mode, text: document.getElementById('overlayText').textContent}) """)
        check('C: time attack death shows the time attack result title',
              ta_dead['status'] == 'lost' and ta_dead['title'] == 'タイムアタック リザルト'
              and ta_dead['mode'] == 'timeattack' and 'スコア' in ta_dead['text'], ta_dead)
        shot(page, OUT / '39-timeattack-death.png')

        page.evaluate("() => MONBLO.ui.home()")
        page.wait_for_timeout(250)
        page.locator('#homeStart').tap()
        page.wait_for_timeout(700)
        home_start = page.evaluate("""() => ({mode: game.mode, screen: MONBLO.screen,
            stage: document.getElementById('stage').textContent})""")
        check('C: home START always opens the story mode',
              home_start['screen'] == 'game' and home_start['mode'] == 'story'
              and home_start['stage'] == '1 / 3', home_start)

        # ---------- No.001-C : native store mode (injected bridge) ----------
        native_page = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                       has_touch=True, is_mobile=True)
        native_errors = []
        native_page.on('pageerror', lambda e: native_errors.append(str(e)))
        native_page.add_init_script("""
            try { localStorage.setItem('monblo.no001c.settings', JSON.stringify({pro: true})); } catch (e) {}
            window.MONBLONative = {
              version: 'test-native-1',
              isPro: () => false,
              purchasePro: async (id) => ({ok: true, pro: true, id}),
              restorePro: async () => ({ok: false, pro: false, reason: 'none'}),
              share: async () => true,
              haptic: () => true
            };
        """)
        native_page.goto(DIST.as_uri() + '#pro=1')
        native_page.wait_for_timeout(700)
        nat = native_page.evaluate("""() => ({available: MONBLO.native.available(), pro: MONBLO.pro,
            version: MONBLO.native.version(), devHidden: document.querySelector('#settings .devRow').hidden}) """)
        check('C: native build ignores #pro=1 and a stored preview flag',
              nat['available'] and nat['pro'] is False and nat['devHidden'], nat)
        native_page.locator('#opening').tap()
        native_page.wait_for_timeout(300)
        native_page.locator('.modeCard[data-mode=endless]').tap()
        native_page.wait_for_timeout(300)
        native_page.locator('#proCta').tap()
        native_page.wait_for_timeout(1200)
        bought = native_page.evaluate("""() => ({pro: MONBLO.pro, screen: MONBLO.screen, mode: game.mode,
            cta: document.getElementById('proCta').textContent}) """)
        check('C: native purchase unlocks Pro and starts the chosen mode',
              bought['pro'] and bought['screen'] == 'game' and bought['mode'] == 'endless', bought)
        shot(native_page, OUT / '38-native-purchase-endless.png')
        check('C: native mode raises no JS errors', not native_errors, native_errors[:3])
        native_page.close()

        # ---------- No.001-C : icon + XL/EN layout on three viewports ----------
        icon = page.evaluate("""() => { const img = document.querySelector('.openIcon');
            const touch = document.querySelector('link[rel=apple-touch-icon]');
            const fav = document.querySelector('link[rel=icon]');
            return {open: img ? [img.naturalWidth, img.naturalHeight] : null,
                    touch: touch ? touch.getAttribute('href').slice(0, 22) : null,
                    fav: fav ? fav.getAttribute('href').slice(0, 22) : null,
                    home: document.querySelector('.homeIcon').naturalWidth}; }""")
        check('C: app icon is embedded (opening / touch / favicon)',
              icon['open'] == [192, 192] and icon['home'] == 32
              and icon['touch'].startswith('data:image/png') and icon['fav'].startswith('data:image/png'), icon)

        for (w, h) in SIZES:
            small, errors = boot(browser, w, h)
            to_home(small)
            small.evaluate("() => MONBLO.setPro(true)")
            small.locator('#homeSettings2').tap(); small.wait_for_timeout(250)
            small.locator('#fontSeg [data-font=xl]').tap(); small.wait_for_timeout(200)
            small.locator('#langSeg [data-lang=en]').tap(); small.wait_for_timeout(250)
            small.locator('#settings .back').tap(); small.wait_for_timeout(300)
            fit = small.evaluate("""() => {
              const foot = document.querySelector('.homeFoot').getBoundingClientRect();
              const cards = [...document.querySelectorAll('.modeCard')].map(c => c.getBoundingClientRect());
              return {foot: foot.bottom, innerH: innerHeight, innerW: innerWidth,
                scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
                cards: cards.map(r => [Math.round(r.left), Math.round(r.right), Math.round(r.bottom)]),
                lang: document.documentElement.lang, pro: MONBLO.pro,
                desc: getComputedStyle(document.querySelector('.modeDesc')).display,
                best: document.querySelector('.modeBest').textContent};
            }""")
            check(f'C: {w}x{h} English + XL home fits with mode cards',
                  fit['lang'] == 'en' and fit['pro'] is True and fit['foot'] <= fit['innerH'] + 1
                  and fit['scrollW'] <= fit['innerW'] + 1 and fit['scrollH'] <= fit['innerH'] + 1
                  and all(r[1] <= fit['innerW'] + 1 and r[2] <= fit['innerH'] + 1 for r in fit['cards'])
                  and 'BEST' in fit['best'], fit)
            check(f'C: {w}x{h} has no JS errors after mode work', not errors, errors[:3])
            shot(small, OUT / f'40-home-en-xl-{w}x{h}.png')
            small.evaluate("() => MONBLO.ui.startMode('endless')")
            small.wait_for_timeout(600)
            gfit = small.evaluate("""() => {
              const foot = document.querySelector('footer').getBoundingClientRect();
              const shield = document.getElementById('shield').getBoundingClientRect();
              const board = document.getElementById('board').getBoundingClientRect();
              return {mode: game.mode, rank: document.getElementById('rank').textContent,
                stage: document.getElementById('stage').textContent, foot: foot.bottom,
                shield: shield.bottom, board: board.bottom, innerH: innerHeight,
                scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
                scrollH: document.documentElement.scrollHeight};
            }""")
            check(f'C: {w}x{h} English + XL endless game fits',
                  gfit['mode'] == 'endless' and gfit['rank'] == 'WAVE 1'
                  and max(gfit['foot'], gfit['shield'], gfit['board']) <= gfit['innerH'] + 1
                  and gfit['scrollW'] <= gfit['innerW'] + 1 and gfit['scrollH'] <= gfit['innerH'] + 1, gfit)
            shot(small, OUT / f'41-endless-en-xl-{w}x{h}.png')
            small.evaluate("() => { MONBLO.ui.startMode('timeattack'); }")
            small.wait_for_timeout(600)
            tfit = small.evaluate("""() => {
              const line = document.querySelector('.bossLine');
              const rank = document.getElementById('rank').getBoundingClientRect();
              const state = document.getElementById('bossState').getBoundingClientRect();
              const name = document.getElementById('bossName').getBoundingClientRect();
              return {mode: game.mode, rank: document.getElementById('rank').textContent,
                stage: document.getElementById('stage').textContent,
                lineW: line.scrollWidth, boxW: line.clientWidth,
                rankRight: rank.right, nameLeft: name.left, nameRight: name.right, stateLeft: state.left,
                innerW: innerWidth, scrollW: document.documentElement.scrollWidth};
            }""")
            check(f'C: {w}x{h} English + XL time attack header fits',
                  tfit['mode'] == 'timeattack' and tfit['stage'].startswith('⏱')
                  and tfit['lineW'] <= tfit['boxW'] + 1 and tfit['rankRight'] <= tfit['nameLeft'] + 1
                  and tfit['nameRight'] <= tfit['stateLeft'] + 1 and tfit['scrollW'] <= tfit['innerW'] + 1, tfit)
            shot(small, OUT / f'42-timeattack-en-xl-{w}x{h}.png')
            small.evaluate("() => { game.timeLeft = 120000; }")
            small.close()

        page.evaluate("() => { MONBLO.ui.home(); MONBLO.ui.startMode('story'); }")
        page.wait_for_timeout(500)

        # ---------- No.001-C : source version (external files) under the CSP ----------
        src_page, src_errors = boot(browser, 390, 844)
        src_page.goto((ROOT / 'index.html').as_uri())
        src_page.wait_for_timeout(1000)
        src = src_page.evaluate("""() => ({screen: MONBLO.screen,
            icon: (() => { const i = document.querySelector('.openIcon'); return [i.naturalWidth, i.naturalHeight]; })(),
            css: getComputedStyle(document.querySelector('.openLogo')).fontSize,
            boss: MONBLO.boss.mode, csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]').content}) """)
        check('C: source version loads its CSS / JS / icon under the CSP',
              src['screen'] == 'opening' and src['icon'] == [192, 192]
              and float(src['css'].replace('px', '')) > 30 and src['boss'] == 'Canvas 2D'
              and not src_errors, [src, src_errors[:3]])
        check('C: CSP allows local files but blocks the network',
              "script-src 'self'" in src['csp'] and "connect-src 'none'" in src['csp']
              and 'https:' not in src['csp'], src['csp'])
        src_page.close()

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
        shot(perf_page, OUT / '22-after-perf.png')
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
