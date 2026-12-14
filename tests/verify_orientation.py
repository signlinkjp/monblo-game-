"""Orientation and framing regression checks for MONBLO!! No.001-D5.

The boss is now a real 3D rig, so there is no texture to flip. The checks lock
what can actually break instead:
  1. the projected anchors of every boss are upright (crown above head above
     chin above the ground anchor, left eye left of the right eye);
  2. the glowing eyes really render brighter than the surrounding skull, i.e.
     the 3D scene is drawn (not an empty canvas) and the emissive pass works;
  3. the Jade Arc Bow sprite points up (kept from No.001-B);
  4. the launch frame draws the bow aimed at the boss (kept from No.001-B).

Run after `node build.js`:
    python3 tests/verify_orientation.py
Exit code 0 = all checks pass.
"""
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
        page.locator('#opening').tap()
        page.wait_for_timeout(300)
        page.locator('#homeStart').tap()
        page.wait_for_timeout(1100)

        # ---- 1 + 2. every boss: upright anchors, drawn scene, bright eyes ----
        for i, name in enumerate(['フロスト', 'マグマ', 'ドラゴ']):
            res = page.evaluate("""async (i) => {
              const d = MonbloData.BOSSES[i];
              MONBLO.boss.setBoss(d, window.MONBLO_ART[d.asset]);
              MONBLO.boss.setState('idle');
              await new Promise(r => setTimeout(r, 260));
              MONBLO.boss.draw(performance.now(), 16);
              const pr = MONBLO.boss.debugProjection();
              const gl = MONBLO.boss.gl, cv = MONBLO.boss.canvas;
              const w = cv.width, h = cv.height;
              const px = new Uint8Array(w * h * 4);
              gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
              const lum = (x, y) => {                 // x,y in canvas pixels (y down)
                x = Math.max(0, Math.min(w - 1, Math.round(x)));
                y = Math.max(0, Math.min(h - 1, Math.round(y)));
                const row = h - 1 - y, k = (row * w + x) * 4, a = px[k + 3] / 255;
                return (0.299 * px[k] + 0.587 * px[k + 1] + 0.114 * px[k + 2]) * a;
              };
              const box = (cx, cy, rad) => {
                let s = 0, n = 0;
                for (let y = cy - rad; y <= cy + rad; y += 1) for (let x = cx - rad; x <= cx + rad; x += 1) { s += lum(x, y); n++; }
                return s / n;
              };
              const cover = (() => {
                let n = 0, t = 0;
                for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { t++; if (px[((h - 1 - y) * w + x) * 4 + 3] > 40) n++; }
                return n / t;
              })();
              const eye = (box(pr.eyeL[0], pr.eyeL[1], Math.max(3, w * 0.012)) + box(pr.eyeR[0], pr.eyeR[1], Math.max(3, w * 0.012))) / 2;
              const chest = box(pr.head[0], pr.head[1] + h * 0.22, Math.max(4, w * 0.02));
              return { pr, cover, eye, chest, mode: MONBLO.boss.mode };
            }""", i)
            pr = res['pr']
            upright = (pr['crown'][1] < pr['head'][1] < pr['chin'][1] < pr['ground'][1])
            eyes_lr = pr['eyeL'][0] < pr['eyeR'][0]
            check(f'{name}: 3D anchors run crown → head → chin → ground (upright)',
                  upright and eyes_lr, {k: [round(v) for v in pr[k]] for k in ['crown', 'head', 'chin', 'ground', 'eyeL', 'eyeR']})
            check(f'{name}: real 3D mesh drawn ({pr["tris"]} tris / {pr["meshes"]} parts, {res["mode"]})',
                  pr['tris'] > 2000 and pr['meshes'] >= 8 and '3D' in res['mode'] and res['cover'] > 0.05,
                  {'tris': pr['tris'], 'meshes': pr['meshes'], 'coverage': round(res['cover'], 3), 'mode': res['mode']})
            check(f'{name}: emissive eyes are brighter than the skull',
                  res['eye'] > res['chest'] * 1.5 + 6, {'eye': round(res['eye'], 1), 'skull': round(res['chest'], 1)})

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
