"""Compare the WebGL boss draw with the Canvas 2D fallback for all three
bosses, so both paths are known to be the same way up.
    python3 tests/boss_fallback_check.py [outdir]
"""
import base64
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'shots' / 'boss-fallback'
OUT.mkdir(parents=True, exist_ok=True)
CHROME_ARGS = ['--no-sandbox', '--enable-webgl', '--use-angle=swiftshader',
               '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']


def save(url, name):
    (OUT / name).write_bytes(base64.b64decode(url.split(',', 1)[1]))


with sync_playwright() as p:
    b = p.chromium.launch(args=CHROME_ARGS)
    page = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                      has_touch=True, is_mobile=True)
    page.goto((ROOT / 'dist' / 'MONBLO.html').as_uri())
    page.wait_for_timeout(700)
    page.locator('#opening').tap(); page.wait_for_timeout(250)
    page.locator('#homeStart').tap(); page.wait_for_timeout(900)
    for i in range(3):
        page.evaluate("""async (i) => {
          const def = MonbloData.BOSSES[i];
          MONBLO.boss.setBoss(def, window.MONBLO_ART[def.asset]);
          await new Promise(r => setTimeout(r, 700));
        }""", i)
        page.wait_for_timeout(700)
        save(page.evaluate('() => MONBLO.boss.canvas.toDataURL()'), f'boss{i}-gl.png')
        page.evaluate("""() => { MONBLO.boss.glFailed = true; MONBLO.boss.draw(performance.now(), 16); }""")
        page.wait_for_timeout(120)
        save(page.evaluate('() => MONBLO.boss.fallback.toDataURL()'), f'boss{i}-2d.png')
        print(i, page.evaluate('() => MONBLO.boss.mode'))
        page.evaluate("""() => { MONBLO.boss.glFailed = false; MONBLO.boss.draw(performance.now(), 16); }""")
    b.close()
print('out:', OUT)
