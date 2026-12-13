"""No.001-D2 preview + control verification.
    python3 tests/d2_preview.py <outdir>
Boots the built game at 390x844 (iPhone 14 class), 320x568 and 430x932, drives
the real buttons, measures the soft/hard drop and saves the screenshots.
"""
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist' / 'MONBLO.html'
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'shots-d2'
OUT.mkdir(parents=True, exist_ok=True)
EXE = os.environ.get('CHROME', '/workspace/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome')
ARGS = ['--no-sandbox', '--enable-webgl', '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
results = []


def check(name, ok, detail=''):
    results.append({'name': name, 'ok': bool(ok), 'detail': detail})
    print(('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)) if detail else ''))


def shot(page, name):
    page.screenshot(path=str(OUT / name))


def boot(browser, w, h):
    page = browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2,
                            has_touch=True, is_mobile=True)
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append('console.error: ' + m.text) if m.type == 'error' else None)
    page.goto(DIST.as_uri())
    page.wait_for_timeout(700)
    return page, errs


def to_home(page):
    page.locator('#opening').tap()
    page.wait_for_timeout(350)


def start_game(page):
    if page.locator('#homeStart').is_visible():
        page.locator('#homeStart').tap()
    else:
        page.evaluate('() => MONBLO.ui.restart()')
    page.wait_for_timeout(650)


def main():
    if not DIST.exists():
        sys.exit('build first: npm run build')
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=EXE, args=ARGS)

        # ---------- main device: 390x844 ----------
        page, errs = boot(browser, 390, 844)
        shot(page, 'd2-01-opening-390x844.png')
        to_home(page)
        shot(page, 'd2-02-home-390x844.png')
        start_game(page)

        layout = page.evaluate("""() => {
          const r = (s) => { const el = document.querySelector(s); if (!el) return null;
            const b = el.getBoundingClientRect();
            return {x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height),
                    bottom: Math.round(b.bottom), right: Math.round(b.right)}; };
          return {soft: r('#soft'), launch: r('#launch'), left: r('#left'), right: r('#right'),
                  shield: r('#shield'), board: r('#board'), footer: r('footer'),
                  innerW: innerWidth, innerH: innerHeight,
                  scrollW: document.documentElement.scrollWidth,
                  cell: r('#board') ? {w: (r('#board').w / 9), h: (r('#board').h / 16)} : null,
                  softAboveLaunch: r('#soft') && r('#launch') ? r('#soft').y < r('#launch').y : false,
                  renderer: document.getElementById('renderer').textContent};
        }""")
        check('390: sword blade sits above the hilt', layout['softAboveLaunch'], layout)
        check('390: every control inside the viewport',
              all(layout[k] and layout[k]['bottom'] <= layout['innerH'] + 1 for k in ('soft', 'launch', 'left', 'right', 'shield', 'board', 'footer'))
              and layout['scrollW'] <= layout['innerW'] + 1, layout)
        check('390: blade / hilt tap height >= 30px', layout['soft']['h'] >= 30 and layout['launch']['h'] >= 30,
              f"{layout['soft']['h']} / {layout['launch']['h']}")
        check('390: webgl board active', 'WebGL' in layout['renderer'], layout['renderer'])

        # a frozen board with blocks + ghost so the visibility shots show real content
        page.evaluate("""() => {
          const g = window.MONBLO.game;
          window.__d2tick = g.tick; g.tick = () => {};   // freeze while the shot is taken
          g.board = Array.from({length: g.height}, () => Array(g.width).fill(-1));
          for (let y = 12; y < 16; y++) for (let x = 0; x < 8; x++) if ((x + y) % 5 !== 0) g.board[y][x] = (x + y) % 7;
          g.board[11][3] = 1; g.board[11][4] = 4; g.board[10][2] = 6;
          g.piece = {id: 3, shape: [[0,0],[1,0],[0,1],[1,1]], x: 5, y: 5};
          g.fallClock = 0;
        }""")
        page.wait_for_timeout(400)
        shot(page, 'd2-03-game-board-390x844.png')
        shot(page, 'd2-04-sword-buttons-390x844.png')
        page.locator('.swordPad').screenshot(path=str(OUT / 'd2-05-swordpad-closeup.png'))
        page.locator('#board').screenshot(path=str(OUT / 'd2-05b-board-closeup.png'))
        contrast = page.evaluate("""() => {
          const c = document.getElementById('board');
          const gl = c.getContext('webgl2') || c.getContext('webgl');
          const px = new Uint8Array(4 * c.width * 4);
          gl.readPixels(0, Math.floor(c.height * 0.55), c.width, 4, gl.RGBA, gl.UNSIGNED_BYTE, px);
          let lum = 0, n = 0, max = 0;
          for (let i = 0; i < px.length; i += 4) { const v = px[i] + px[i+1] + px[i+2]; lum += v; n++; max = Math.max(max, v); }
          return {avg: Math.round(lum / n), max};
        }""")
        check('empty grid draws visible pixels (not a black void)', contrast['max'] > 120, contrast)
        page.evaluate('() => { game.tick = window.__d2tick; }')

        # ---------- soft drop: hold the blade button ----------
        page.evaluate("""() => { const g = window.MONBLO.game;
          g.board = Array.from({length: g.height}, () => Array(g.width).fill(-1));
          g.piece = {id: 2, shape: [[0,0],[1,0],[2,0],[1,1]], x: 3, y: 12};
          g.fallClock = 0; }""")
        y_before = page.evaluate('() => game.piece.y')
        cdp = page.context.new_cdp_session(page)
        b = page.locator('#soft').bounding_box()
        cx, cy = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [
            {'x': cx, 'y': cy, 'id': 1, 'radiusX': 12, 'radiusY': 12, 'force': 1}]})
        page.wait_for_timeout(120)
        held = page.evaluate('() => ({soft: game.softDrop, cls: document.getElementById("soft").className})')
        page.wait_for_timeout(520)
        y_after_soft = page.evaluate('() => game.piece ? game.piece.y : null')
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        page.wait_for_timeout(120)
        released = page.evaluate('() => game.softDrop')
        check('blade hold sets soft drop and shows the pressed state', held['soft'] and 'pressed' in held['cls'], held)
        check('blade hold raises the piece fast (>=4 cells in 640ms)',
              y_after_soft is not None and (y_before - y_after_soft) >= 4, f'{y_before} -> {y_after_soft}')
        check('release clears soft drop', released is False, released)

        # ---------- hard drop: tap the hilt ----------
        page.evaluate("""() => { const g = window.MONBLO.game;
          g.board = Array.from({length: g.height}, () => Array(g.width).fill(-1));
          g.piece = {id: 2, shape: [[0,0],[1,0],[2,0],[1,1]], x: 3, y: 11};
          g.fallClock = 0; }""")
        score0 = page.evaluate('() => game.score')
        page.locator('#launch').tap()
        page.wait_for_timeout(200)
        dropped = page.evaluate("""() => ({top: game.board[0].some(v => v >= 0), y: game.piece.y,
                                           score: game.score, soft: game.softDrop})""")
        check('hilt tap places at once (ceiling lock + score)', dropped['top'] and dropped['score'] > score0, dropped)

        # ---------- keyboard mapping ----------
        page.evaluate("""() => { const g = window.MONBLO.game;
          g.board = Array.from({length: g.height}, () => Array(g.width).fill(-1));
          g.piece = {id: 2, shape: [[0,0],[1,0],[2,0],[1,1]], x: 3, y: 12}; g.fallClock = 0; }""")
        page.keyboard.down('ArrowUp')
        page.wait_for_timeout(420)
        k_soft = page.evaluate('() => ({soft: game.softDrop, y: game.piece ? game.piece.y : null})')
        page.keyboard.up('ArrowUp')
        page.wait_for_timeout(80)
        k_off = page.evaluate('() => game.softDrop')
        check('keyboard ArrowUp = speed up while held', k_soft['soft'] and k_soft['y'] <= 9, k_soft)
        check('keyboard ArrowUp release clears speed up', k_off is False, k_off)

        page.evaluate("""() => { const g = window.MONBLO.game;
          g.board = Array.from({length: g.height}, () => Array(g.width).fill(-1));
          g.piece = {id: 2, shape: [[0,0],[1,0],[2,0],[1,1]], x: 3, y: 11}; g.fallClock = 0; }""")
        page.keyboard.press('ArrowDown')
        page.wait_for_timeout(150)
        k_hard = page.evaluate('() => ({top: game.board[0].some(v => v >= 0), y: game.piece.y})')
        check('keyboard ArrowDown = place at once', k_hard['top'] and k_hard['y'] > 10, k_hard)

        # ---------- audio state ----------
        audio = page.evaluate("""() => ({unlocked: MONBLO.sound.unlocked, state: MONBLO.sound.ctx && MONBLO.sound.ctx.state,
                                        bgm: !!MONBLO.sound.bgmTimer, mode: MONBLO.sound.mode})""")
        check('audio context unlocked and BGM timer running after taps',
              audio['unlocked'] and audio['state'] == 'running' and audio['bgm'], audio)

        page.evaluate("""() => { const s = MONBLO.sound; s.stopBgm(); s.ctx.suspend(); }""")
        page.wait_for_timeout(150)
        page.locator('#shield').tap()
        page.wait_for_timeout(250)
        resumed = page.evaluate('() => ({state: MONBLO.sound.ctx.state, bgm: !!MONBLO.sound.bgmTimer})')
        check('a later gesture resumes a suspended AudioContext', resumed['state'] == 'running', resumed)

        # ---------- how to play (ja / en) ----------
        page.evaluate('() => MONBLO.ui.openSheet("howto")')
        page.wait_for_timeout(350)
        howto = page.evaluate("""() => { const box = [...document.querySelectorAll('#howto .ctlBox li')].map(li => li.textContent);
                                      const h3 = document.querySelector('#howto .ctlBox h3').textContent;
                                      const r = document.querySelector('#howto .sheetBody').getBoundingClientRect();
                                      return {box, h3, w: r.width, h: r.height, scroll: document.querySelector('#howto .sheetBody').scrollHeight}; }""")
        check('how-to lists four controls under 操作', howto['h3'] == '操作' and len(howto['box']) == 4, howto)
        check('how-to says blade = speed up / hilt = place at once',
              'スピードアップ' in howto['box'][1] and '一気に配置' in howto['box'][2], howto['box'])
        shot(page, 'd2-06-howto-ja-390x844.png')

        page.evaluate("""() => { settings.lang = 'en'; MONBLO.settings; }""")
        page.evaluate("""() => { MONBLO.ui.openSheet('settings'); }""")
        page.wait_for_timeout(150)
        page.locator('#langSeg button[data-lang="en"]').tap()
        page.wait_for_timeout(200)
        page.locator('#settings [data-back]').tap()
        page.wait_for_timeout(200)
        page.evaluate('() => MONBLO.ui.openSheet("howto")')
        page.wait_for_timeout(300)
        howto_en = page.evaluate("""() => [...document.querySelectorAll('#howto .ctlBox li')].map(li => li.textContent)""")
        check('English how-to carries the same mapping',
              any('speed' in s.lower() for s in howto_en) and any('place at once' in s.lower() for s in howto_en), howto_en)
        shot(page, 'd2-07-howto-en-390x844.png')
        page.evaluate('() => MONBLO.ui.closeSheet()')
        page.wait_for_timeout(200)
        page.evaluate('() => { settings.lang = "ja"; MONBLO.ui.start(); }')
        page.wait_for_timeout(300)
        shot(page, 'd2-08-game-ja-390x844.png')

        check('390: no JS errors', not errs, errs[:4])
        page.close()

        # ---------- other sizes ----------
        for (w, h) in [(320, 568), (430, 932)]:
            pg, err2 = boot(browser, w, h)
            to_home(pg)
            start_game(pg)
            fit = pg.evaluate("""() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect();
                return {bottom: b.bottom, right: b.right, h: b.height, w: b.width}; };
              return {soft: r('#soft'), launch: r('#launch'), shield: r('#shield'), footer: r('footer'),
                      innerH: innerHeight, innerW: innerWidth, scrollW: document.documentElement.scrollWidth}; }""")
            ok = (fit['soft']['bottom'] <= fit['innerH'] + 1 and fit['launch']['bottom'] <= fit['innerH'] + 1
                  and fit['footer']['bottom'] <= fit['innerH'] + 1 and fit['scrollW'] <= fit['innerW'] + 1)
            check(f'{w}x{h}: controls and footer fit', ok, fit)
            check(f'{w}x{h}: no JS errors', not err2, err2[:3])
            shot(pg, f'd2-09-game-{w}x{h}.png')
            pg.evaluate('() => MONBLO.ui.openSheet("howto")')
            pg.wait_for_timeout(250)
            shot(pg, f'd2-10-howto-{w}x{h}.png')
            pg.close()

        browser.close()

    passed = sum(1 for r in results if r['ok'])
    print(f'\n{passed}/{len(results)} checks passed')
    (OUT / 'd2-checks.json').write_text(json.dumps(results, ensure_ascii=False, indent=1))
    if passed != len(results):
        sys.exit(1)


if __name__ == '__main__':
    main()
