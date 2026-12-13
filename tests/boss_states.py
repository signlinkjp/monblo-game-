"""Dump every boss in every pose (idle/roar/attack/hit/stagger/defeat) plus the
seven weapon sprites and a Jade Arc Bow launch frame, so orientation and look
can be inspected image by image.
    python3 tests/boss_states.py [outdir]     # default shots/boss-states
"""
import base64
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist' / 'MONBLO.html'
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'shots' / 'boss-states'
OUT.mkdir(parents=True, exist_ok=True)
CHROME_ARGS = ['--no-sandbox', '--enable-webgl', '--use-angle=swiftshader',
               '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']


def save_data_url(url, name):
    head, b64 = url.split(',', 1)
    (OUT / name).write_bytes(base64.b64decode(b64))


with sync_playwright() as p:
    b = p.chromium.launch(args=CHROME_ARGS)
    page = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                      has_touch=True, is_mobile=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(DIST.as_uri())
    page.wait_for_timeout(700)
    page.locator('#opening').tap()
    page.wait_for_timeout(300)
    page.locator('#homeStart').tap()
    page.wait_for_timeout(900)

    # weapon sprites (Canvas 2D art, straight from MonbloArt)
    for wid in range(7):
        save_data_url(page.evaluate(f'() => MonbloArt.weaponSprite({wid}).toDataURL()'),
                      f'sprite-{wid}.png')

    # boss canvas for all three bosses, idle
    for idx in (0, 1, 2):
        page.evaluate("""(i) => {
          const b = MonbloData.BOSSES[i];
          MONBLO.boss.setBoss(b, window.MONBLO_ART[b.asset]);
          MONBLO.boss.setState('idle');
        }""", idx)
        page.wait_for_timeout(900)
        page.locator('#bossCv').screenshot(path=str(OUT / f'boss{idx}-idle.png'))
        save_data_url(page.evaluate('() => MONBLO.boss.canvas.toDataURL()'), f'boss{idx}-gl.png')

    # each boss state (roar / attack / hit / stagger / defeat)
    for idx in (0, 1, 2):
        page.evaluate("""(i) => {
          const b = MonbloData.BOSSES[i];
          MONBLO.boss.setBoss(b, window.MONBLO_ART[b.asset]);
        }""", idx)
        page.wait_for_timeout(600)
        for st in ('roar', 'attack', 'hit', 'stagger', 'defeat'):
            page.evaluate(f"() => MONBLO.boss.setState('{st}')")
            page.wait_for_timeout(300 if st != 'defeat' else 500)
            save_data_url(page.evaluate('() => MONBLO.boss.canvas.toDataURL()'),
                          f'boss{idx}-{st}.png')

    # bow launch frame on the real game screen
    page.evaluate("() => { window.MONBLO.setPro(true); }")
    page.evaluate("""() => {
      const g = window.MONBLO.game;
      g.piece = {id: 1, shape: [[0,0],[1,0],[0,1],[1,1]], x: 0, y: 0};
      g.board = Array.from({length: g.height}, () => Array(g.width).fill(-1));
      g.board[0].fill(5); g.board[0][0] = -1; g.board[0][1] = -1;
      g.lock();
    }""")
    page.wait_for_timeout(150)
    for ms, tag in ((330, 'forge'), (560, 'launch-a'), (660, 'launch-b'), (760, 'launch-c')):
        page.evaluate(f'() => MONBLO.fx.freezeForge({ms})')
        page.wait_for_timeout(140)
        page.screenshot(path=str(OUT / f'bow-{tag}.png'))
    page.evaluate('() => MONBLO.fx.releaseFreeze()')
    print('errors:', errors[:5])
    print('out:', OUT)
    b.close()
