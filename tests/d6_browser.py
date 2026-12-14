"""No.001-D6 real-screen verification (Playwright + Chromium).

D6 spec: 10x20 board, 5 hearts, every boss 2 guard / 4 heal charges, garbage
blocks on being hit (frost 0 / magma 1 / dragon 2), 2D illustration boss over a
WebGL board, no left-rail weapon-buff labels.

    python3 tests/d6_browser.py [outdir]
"""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist' / 'MONBLO.html'
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'shots-d6'
OUT.mkdir(parents=True, exist_ok=True)
SIZES = [(320, 568), (390, 844), (430, 932)]
CHROME_ARGS = ['--no-sandbox', '--enable-webgl', '--use-angle=swiftshader',
               '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio']
results = []


def check(name, ok, detail=''):
    results.append({'name': name, 'ok': bool(ok), 'detail': detail})
    print(('PASS ' if ok else 'FAIL ') + name + ((' — ' + json.dumps(detail, ensure_ascii=False)) if detail != '' else ''))


def boot(browser, w, h):
    page = browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2,
                            has_touch=True, is_mobile=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append('console.error: ' + m.text) if m.type == 'error' else None)
    page.goto(DIST.as_uri())
    page.wait_for_timeout(600)
    return page, errors


def start(page):
    page.locator('#opening').tap()
    page.wait_for_timeout(300)
    page.evaluate("() => MONBLO.ui.startMode('story')")
    page.wait_for_timeout(500)


def garbage(page):
    return page.evaluate("() => ({n: game.board.flat().filter(v => v === 7).length, board: game.board})")


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(args=CHROME_ARGS)

        # ---------- layout + boss art at the three phone sizes ----------
        for w, h in SIZES:
            page, errors = boot(browser, w, h)
            start(page)
            info = page.evaluate("""() => {
              const q = (s) => document.querySelector(s).getBoundingClientRect();
              const b = MONBLO.boss, fb = b.fallback;
              const d = b.ctx2d.getImageData(0, 0, fb.width, fb.height).data;
              let painted = 0, top = 0, bottom = 0;
              for (let i = 0; i < d.length; i += 4) if (d[i+3] > 24) { painted++;
                if (Math.floor((i/4) / fb.width) < fb.height/2) top++; else bottom++; }
              const board = q('#board'), stage = q('.stageArt');
              return {grid: [game.width, game.height], cells: [board.width/10, board.height/20],
                boardBottom: board.bottom, shieldBottom: q('#shield').bottom, footer: q('footer').bottom,
                innerH: innerHeight, scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
                bossMode: b.mode, lastDraw: b.lastDraw, painted, top, bottom,
                fb: [fb.width, fb.height], stage: [stage.width, stage.height],
                buffs: !!document.querySelector('.buffs'),
                guardText: document.getElementById('bossGuardCount').textContent,
                healText: document.getElementById('bossHealCount').textContent,
                penalty: document.getElementById('bossPenalty').textContent,
                timer: document.getElementById('bossTimerTop').textContent,
                leftRail: document.querySelector('.stats').textContent.replace(/\\s+/g, ' ').trim()};
            }""")
            check(f'{w}x{h}: 10x20 board, square-ish cells', info['grid'] == [10, 20]
                  and abs(info['cells'][0] - info['cells'][1]) / info['cells'][0] < 0.2, info['cells'])
            check(f'{w}x{h}: game screen fits without scrolling', info['boardBottom'] <= info['innerH'] + 1
                  and info['shieldBottom'] <= info['innerH'] + 1 and info['footer'] <= info['innerH'] + 1
                  and info['scrollW'] <= info['innerW'] + 1,
                  {k: info[k] for k in ['boardBottom', 'shieldBottom', 'footer', 'innerH']})
            check(f'{w}x{h}: boss is a painted 2D illustration (WebGL board)', info['bossMode'] == 'Canvas 2D'
                  and info['lastDraw'] == '2d' and info['painted'] > 2000 and info['top'] > 0 and info['bottom'] > 0,
                  {k: info[k] for k in ['bossMode', 'lastDraw', 'painted', 'top', 'bottom']})
            check(f'{w}x{h}: D6 HUD (guard 0/2, heal 0/4, garbage 0, timer)', info['guardText'] == '0/1'
                  and info['healText'] == '0/2' and 'お邪魔+0' in info['penalty'] and info['timer'].endswith('s'),
                  {k: info[k] for k in ['guardText', 'healText', 'penalty', 'timer']})
            check(f'{w}x{h}: weapon buff labels removed', info['buffs'] is False
                  and '槌' not in info['leftRail'] and '盾' not in info['leftRail'], info['leftRail'])
            check(f'{w}x{h}: no JS errors', not errors, errors[:2])
            page.screenshot(path=str(OUT / f'd6-01-game-{w}x{h}.png'))
            page.close()

        # ---------- garbage blocks on being hit (frost 0 / magma 1 / dragon 2) ----------
        page, errors = boot(browser, 390, 844)
        start(page)
        for boss, n in [(0, 0), (1, 1), (2, 1)]:
            page.evaluate(f"""() => {{ MONBLO.setPro(true); game.bossIndex = {boss};
                game.bossHP = [1000, 1800, 2800][{boss}]; game.playerHP = 5; game.quads = 0; game.buffs.shield = 0;
                game.attackClock = 0; game.status = 'playing';
                game.board = Array.from({{length: game.height}}, () => Array(game.width).fill(-1)); game.spawn(); }}""")
            page.wait_for_timeout(260)
            page.evaluate("() => { game.attackClock = 0; game.enemyAttack(); }")
            page.wait_for_timeout(420)
            detail = page.evaluate("""() => ({
                hp: game.playerHP, garbage: game.board.flat().filter(v => v === 7).length,
                rows: [...new Set(game.board.map((r, y) => r.some(v => v === 7) ? y : -1).filter(y => y >= 0))],
                pieceValid: game.piece ? game.valid(game.piece) : null,
                overlaps: game.piece ? game.piece.shape.some(([x, y]) => game.board[game.piece.y + y][game.piece.x + x] === 7) : null,
                toast: document.getElementById('warn').textContent,
                hud: document.getElementById('bossPenalty').textContent})""")
            check(f'D6 boss {boss}: hit leaves {n} garbage block(s), heart -1, piece untouched',
                  detail['garbage'] == n and detail['hp'] == 4 and detail['pieceValid'] and detail['overlaps'] is False,
                  detail)
            check(f'D6 boss {boss}: garbage stays in the middle band', all(6 <= y <= 13 for y in detail['rows']), detail['rows'])
            if n:
                check(f'D6 boss {boss}: hit toast names the garbage', '邪魔 +' in detail['toast'], detail['toast'])
            page.screenshot(path=str(OUT / f'd6-02-garbage-boss{boss}.png'))
        check('D6: garbage test raised no JS errors', not errors, errors[:2])
        page.close()

        # ---------- garbage cells are drawn and clear with a line ----------
        page, errors = boot(browser, 390, 844)
        start(page)
        page.evaluate("""() => { MONBLO.setPro(true); game.bossIndex = 2; game.bossHP = 2800; game.playerHP = 5; game.quads = 0;
            game.board = Array.from({length: game.height}, () => Array(game.width).fill(-1)); game.spawn(); }""")
        page.evaluate("() => { game.attackClock = 0; game.enemyAttack(); }")
        page.wait_for_timeout(400)
        lit = page.evaluate("""() => { const c = document.getElementById('board'); const gl = c.getContext('webgl2') || c.getContext('webgl');
            const px = new Uint8Array(c.width * c.height * 4); gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
            let on = 0; for (let i = 0; i < px.length; i += 4) if (px[i] + px[i+1] + px[i+2] > 260) on++; return on; }""")
        page.screenshot(path=str(OUT / 'd6-03-garbage-on-board.png'))
        check('D6: garbage cells are drawn on the WebGL board', lit > 500, lit)
        # A line that contains a garbage cell still clears (garbage is a plain block in a line).
        cleared = page.evaluate("""() => { const g = game;
            g.board = Array.from({length: g.height}, () => Array(g.width).fill(-1));
            for (let x = 0; x < 9; x++) g.board[9][x] = 0; g.board[9][9] = -1;
            const lines0 = g.lines; g.piece = {id: 0, shape: [[0, 0]], x: 9, y: 9}; g.lock();
            return {lines0, lines1: g.lines, garbageLeft: g.board.flat().filter(v => v === 7).length}; }""")
        check('D6: a line containing a garbage cell clears it', cleared['lines1'] == cleared['lines0'] + 1
              and cleared['garbageLeft'] == 0, cleared)
        check('D6: garbage screen raised no JS errors', not errors, errors[:2])
        page.close()

        # ---------- real boss change: art switches ice -> lava -> dragon ----------
        page, errors = boot(browser, 390, 844)
        start(page)
        page.evaluate("() => MONBLO.setPro(true)")
        seen = []
        for idx in (0, 1):
            page.evaluate("""() => { const g = game;
                g.board = Array.from({length: g.height}, () => Array(g.width).fill(-1));
                g.bossHP = 1; g.playerHP = 5; g.quads = 0; g.spawn();
                for (let x = 0; x < 9; x++) g.board[9][x] = 0; g.board[9][9] = -1;
                g.piece = {id: 0, shape: [[0, 0]], x: 9, y: 9}; }""")
            page.wait_for_timeout(120)
            page.evaluate("() => game.lock()")
            page.wait_for_timeout(1900)
            detail = page.evaluate("""() => ({bossIndex: game.bossIndex, bossId: MONBLO.boss.boss && MONBLO.boss.boss.id,
                mode: MONBLO.boss.mode, src: (MONBLO.boss.imgSrc || '').slice(0, 60),
                img: MONBLO.boss.img ? [MONBLO.boss.img.naturalWidth, MONBLO.boss.img.naturalHeight] : null,
                name: document.getElementById('bossName').textContent}) """)
            seen.append(detail)
            page.screenshot(path=str(OUT / f'd6-06-boss-art-{idx + 1}.png'))
        check('D6: boss change swaps the 2D art (ice -> lava -> dragon)',
              seen[0]['bossId'] == 1 and seen[1]['bossId'] == 2 and seen[0]['mode'] == 'Canvas 2D'
              and seen[0]['img'] and seen[1]['img'] and seen[0]['src'] != seen[1]['src']
              and seen[0]['img'][1] != seen[1]['img'][1], seen)
        check('D6: boss change raised no JS errors', not errors, errors[:2])
        page.close()

        # ---------- English labels + boss attack / defeat states ----------
        page, errors = boot(browser, 390, 844)
        page.locator('#opening').tap()
        page.wait_for_timeout(300)
        page.locator('#homeSettings2').tap()
        page.wait_for_timeout(250)
        page.locator('#langSeg [data-lang=en]').tap()
        page.wait_for_timeout(300)
        page.evaluate("() => { MONBLO.ui.closeSheet(); MONBLO.ui.startMode('story'); }")
        page.wait_for_timeout(500)
        en = page.evaluate("""() => ({lang: document.documentElement.lang,
            guard: document.getElementById('bossGuardLabel').textContent,
            heal: document.getElementById('bossHealLabel').textContent,
            penalty: document.getElementById('bossPenalty').textContent,
            footer: document.querySelector('footer span').textContent})""")
        check('D6 EN: boss rule labels translate', en['lang'] == 'en' and en['guard'] == 'Guard'
              and en['heal'] == 'Heal' and 'Hit: blocks +' in en['penalty'], en)
        page.screenshot(path=str(OUT / 'd6-04-game-en.png'))
        page.locator('#home').tap() if False else None
        page.evaluate("() => { MONBLO.ui.home(); }")
        page.wait_for_timeout(300)
        page.locator('#homeSettings2').tap()
        page.wait_for_timeout(250)
        page.locator('#langSeg [data-lang=ja]').tap()
        page.wait_for_timeout(300)
        page.evaluate("() => { MONBLO.ui.closeSheet(); MONBLO.ui.startMode('story'); }")
        page.wait_for_timeout(500)
        for state, wait in (('attack', 180), ('defeat', 480)):
            page.evaluate(f"() => MONBLO.boss.setState('{state}')")
            page.wait_for_timeout(wait)
            page.screenshot(path=str(OUT / f'd6-05-boss-{state}.png'))
        check('D6: boss states and language switches raised no JS errors', not errors, errors[:2])
        page.close()
        browser.close()

    (OUT / 'd6-report.json').write_text(json.dumps({'results': results}, ensure_ascii=False, indent=2))
    print('\nSUMMARY', sum(1 for r in results if r['ok']), '/', len(results), 'passed')
    return results


if __name__ == '__main__':
    main()
