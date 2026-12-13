"""Orientation regression checks for MONBLO!! No.001-B.

Locks the two drawing bugs fixed after the first No.001-B handoff:
  1. the boss texture was uploaded with UNPACK_FLIP_Y_WEBGL=1 while the mesh
     maps v=0 to the top row, so every boss was drawn upside down (head at the
     bottom);
  2. the Jade Arc Bow (weapon 5) sprite was drawn sideways (arrow pointing
     right) even though the forge launch travels upward to the boss.

Run after `node build.js`:
    python3 tests/verify_orientation.py
Exit code 0 = all checks pass. Prints the measured numbers so they can be
quoted in the report; nothing here is a pixel-perfect golden image.
"""
import base64
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DIST = Path(os.environ.get('MONBLO_DIST') or (ROOT / 'dist' / 'MONBLO.html'))
CHROME_ARGS = ['--no-sandbox', '--enable-webgl', '--use-angle=swiftshader',
               '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
results = []


def check(name, ok, detail=''):
    results.append(ok)
    print(('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)) if detail else ''))


def main():
    if not DIST.exists():
        sys.exit('build first: node build.js')
    with sync_playwright() as p:
        b = p.chromium.launch(args=CHROME_ARGS)
        page = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                          has_touch=True, is_mobile=True)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(DIST.as_uri())
        page.wait_for_timeout(700)

        # ---- 1. synthetic texture: a bright upper half must stay upper ----
        syn = page.evaluate("""() => {
          const t = document.createElement('canvas'); t.width = 64; t.height = 64;
          const tc = t.getContext('2d');
          tc.fillStyle = '#000000'; tc.fillRect(0, 0, 64, 64);
          tc.fillStyle = '#ffffff'; tc.fillRect(0, 0, 64, 32);
          const host = document.createElement('div');
          host.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:100px;opacity:0;pointer-events:none';
          const cv = document.createElement('canvas');
          cv.style.cssText = 'width:200px;height:100px';
          host.appendChild(cv);
          document.body.appendChild(host);
          const r = new BossRenderer(cv, { quality: 1 });
          r.upload(t);
          r.draw(performance.now(), 16);
          const gl = r.gl, w = cv.width, h = cv.height;
          const px = new Uint8Array(w * h * 4);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
          const band = (from, to) => {           // canvas-y fractions, 0 = top
            let sum = 0, n = 0;
            for (let row = 0; row < h; row++) {
              const cy = (h - 1 - row) / h;      // gl rows count from the bottom
              if (cy < from || cy > to) continue;
              for (let x = Math.floor(w * 0.3); x < Math.floor(w * 0.7); x++) {
                const i = (row * w + x) * 4;
                sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
                n++;
              }
            }
            return n ? +(sum / n).toFixed(1) : -1;
          };
          host.remove();
          return { upperBand: band(0.15, 0.40), lowerBand: band(0.65, 0.90), mode: r.mode };
        }""")
        bright = syn['upperBand'] if isinstance(syn, dict) else -1
        dark = syn['lowerBand'] if isinstance(syn, dict) else -1
        check('boss texture is not flipped on upload (bright half stays on top)',
              isinstance(syn, dict) and syn['mode'].startswith('WebGL') and bright > 60 and bright > dark + 30,
              syn)

        # ---- 2. real bosses: rendered canvas matches the source image upright ----
        page.locator('#opening').tap()
        page.wait_for_timeout(300)
        page.locator('#homeStart').tap()
        page.wait_for_timeout(900)
        real = page.evaluate("""async () => {
          const out = [];
          const mean = (get, x0f, x1f, y0f, y1f, w, h) => {
            let s = 0, n = 0;
            for (let y = Math.floor(h * y0f); y < Math.floor(h * y1f); y += 2)
              for (let x = Math.floor(w * x0f); x < Math.floor(w * x1f); x += 2) { s += get(y, x); n++; }
            return n ? s / n : 0;
          };
          for (let i = 0; i < MonbloData.BOSSES.length; i++) {
            const def = MonbloData.BOSSES[i];
            MONBLO.boss.setBoss(def, window.MONBLO_ART[def.asset]);
            await new Promise(r => setTimeout(r, 900));
            MONBLO.boss.draw(performance.now(), 16);
            const cv = MONBLO.boss.canvas, gl = MONBLO.boss.gl;
            const w = cv.width, h = cv.height;
            const px = new Uint8Array(w * h * 4);
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
            const img = MONBLO.boss.img;
            const fit = MONBLO.boss._fit || { fitX: 1, fitY: 1 };
            const iw = w * fit.fitX, ih = h * fit.fitY;
            const cx = w / 2, cy = h / 2 + h * 0.025;
            const ref = document.createElement('canvas'); ref.width = w; ref.height = h;
            ref.getContext('2d').drawImage(img, cx - iw / 2, cy - ih / 2, iw, ih);
            const rd = ref.getContext('2d').getImageData(0, 0, w, h).data;
            // gl rows count from the bottom; the reference is read in canvas order
            const glGet = (y, x) => {
              const row = h - 1 - y, i = (row * w + x) * 4, a = px[i + 3] / 255;
              return (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) * a;
            };
            const refGet = (y, x) => { const i = ((y * w) + x) * 4; return 0.299 * rd[i] + 0.587 * rd[i + 1] + 0.114 * rd[i + 2]; };
            const box = [0.35, 0.65, 0.22, 0.42];   // central band, upper third
            const box2 = [0.35, 0.65, 0.58, 0.78];  // central band, lower third
            out.push({
              name: def.name,
              glUpper: +mean(glGet, box[0], box[1], box[2], box[3], w, h).toFixed(1),
              glLower: +mean(glGet, box2[0], box2[1], box2[2], box2[3], w, h).toFixed(1),
              refUpper: +mean(refGet, box[0], box[1], box[2], box[3], w, h).toFixed(1),
              refLower: +mean(refGet, box2[0], box2[1], box2[2], box2[3], w, h).toFixed(1)
            });
          }
          return out;
        }""")
        for r in real:
            same = ((r['glUpper'] > r['glLower']) == (r['refUpper'] > r['refLower']))
            near = abs((r['glUpper'] - r['glLower']) - (r['refUpper'] - r['refLower'])) < 40
            check(f"{r['name']}: rendered boss matches the upright source art", same and near, r)

        # ---- 3. Jade Arc Bow sprite points up (arrow tip at the top centre) ----
        bow = page.evaluate("""() => {
          const c = MonbloArt.weaponSprite(5);
          const w = c.width, h = c.height;
          const d = c.getContext('2d').getImageData(0, 0, w, h).data;
          const alpha = (x, y) => d[((y * w) + x) * 4 + 3];
          const luma = (x, y) => {
            const i = ((y * w) + x) * 4, a = d[i + 3] / 255;
            return (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) * a;
          };
          // topmost solid pixel: an upward arrow starts at the centre of the art
          const cx = w / 2;
          let topY = -1, topXs = [];
          for (let y = 0; y < h && topY < 0; y++) {
            const xs = [];
            for (let x = 0; x < w; x++) if (alpha(x, y) > 140) xs.push(x);
            if (xs.length) { topY = y; topXs = xs; }
          }
          const topMid = topXs.reduce((s, v) => s + v, 0) / (topXs.length || 1);
          // brightest rows: the arrow head should be the topmost feature
          let headLuma = 0, midLuma = 0, n1 = 0, n2 = 0;
          for (let y = 0; y < h * 0.22; y++) for (let x = cx - w * .12; x < cx + w * .12; x++) { headLuma += luma(x | 0, y); n1++; }
          for (let y = h * 0.55; y < h * 0.75; y++) for (let x = cx - w * .12; x < cx + w * .12; x++) { midLuma += luma(x | 0, y); n2++; }
          return { w, h, topY, topMid: +topMid.toFixed(1), cx,
                   head: +(headLuma / n1).toFixed(1), belly: +(midLuma / n2).toFixed(1),
                   frac: +(topY / h).toFixed(3) };
        }""")
        check('Jade Arc Bow sprite: arrow tip is at the top centre',
              bow['frac'] < 0.15 and abs(bow['topMid'] - bow['cx']) < bow['w'] * 0.06, bow)
        shaft = page.evaluate("""() => {
          const c = MonbloArt.weaponSprite(5);
          const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;
          const cx = Math.floor(w / 2);
          let solid = 0, n = 0;
          for (let y = Math.floor(h * 0.10); y < Math.floor(h * 0.35); y++) {
            n++;
            for (let x = cx - 3; x <= cx + 3; x++) {
              if (d[((y * w) + x) * 4 + 3] > 120) { solid++; break; }
            }
          }
          // a bow aimed straight up is symmetric about the vertical centre line
          let m = 0, sum = 0;
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const a = d[((y * w) + x) * 4 + 3];
            if (a > 120) { m += a; sum += a * x; }
          }
          return { shaftFrac: +(solid / n).toFixed(3), comFrac: +((sum / m) / w).toFixed(3) };
        }""")
        check('Jade Arc Bow sprite: vertical shaft runs down from the arrow head',
              shaft['shaftFrac'] > 0.9, shaft)
        check('Jade Arc Bow sprite: silhouette is centred on the vertical axis',
              abs(shaft['comFrac'] - 0.5) < 0.03, shaft)

        # ---- 4. the launch frame draws the bow aimed at the boss ----
        page.evaluate("""() => {
          MONBLO.setPro(true);
          const g = window.MONBLO.game;
          g.board = Array.from({ length: g.height }, () => Array(g.width).fill(-1));
          g.board[0].fill(5); g.board[0][0] = -1; g.board[0][1] = -1;
          g.piece = { id: 1, shape: [[0, 0], [1, 0], [0, 1], [1, 1]], x: 0, y: 0 };
          g.lock();
        }""")
        page.wait_for_timeout(120)
        page.evaluate('() => MONBLO.fx.freezeForge(600)')
        page.wait_for_timeout(150)
        shot = page.evaluate("""() => {
          const e = MONBLO.fx.frozen; if (!e) return null;
          const t = MONBLO.fx.frozenT;
          return { weapon: e.weapon, t, draw: e._draw && { rot: +e._draw.wrot.toFixed(3), y: Math.round(e._draw.wy) },
                   targetY: Math.round(e.target.y), focusY: Math.round(e.focus.y) };
        }""")
        check('bow launch: sprite is near-upright and travels up to the boss',
              shot and shot['weapon'] == 5 and abs(shot['draw']['rot']) < 0.3
              and shot['targetY'] < shot['focusY'], shot)
        page.evaluate('() => MONBLO.fx.releaseFreeze()')

        check('no JS errors during the checks', not errors, errors[:3])
        b.close()
    print('\nSUMMARY %d / %d passed' % (sum(1 for r in results if r), len(results)))
    return 0 if all(results) else 1


if __name__ == '__main__':
    sys.exit(main())
