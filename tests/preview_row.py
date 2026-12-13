"""Check the TestFlight preview row of MONBLO!! in a native-injected page.

Runs the built single file with a fake window.MONBLONative and asserts:
  1. the preview row stays hidden when previewAvailable() is false
  2. with previewAvailable() true it is shown, and switching it on turns Pro on
     through window.MonbloBridge.setPro (the same path the iOS plugin uses)
"""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
DIST = Path(os.environ.get('MONBLO_DIST') or (Path('/workspace/work/monblo/monblo-work/dist/MONBLO.html')))
CHROME_ARGS = ['--no-sandbox', '--enable-webgl', '--use-angle=swiftshader',
               '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']

FAKE_OFF = """
window.MONBLONative = {
  version: 'fake-ios',
  isPro: function () { return Promise.resolve(false); },
  previewAvailable: function () { return Promise.resolve(false); },
  previewPro: function () { return Promise.resolve(false); },
  share: function () { return Promise.resolve(true); },
  haptic: function () { return true; }
};
"""

FAKE_ON = """
window.MONBLONative = {
  version: 'fake-ios',
  isPro: function () { return Promise.resolve(false); },
  previewAvailable: function () { return Promise.resolve(true); },
  previewPro: function (on) {
    if (on) { window.MonbloBridge.setPro(true); }
    else { window.MonbloBridge.setPro(false); }
    return Promise.resolve(!!on);
  },
  share: function () { return Promise.resolve(true); },
  haptic: function () { return true; }
};
"""

FAKE_RESTORE_OK = """
window.MONBLONative = {
  version: 'fake-ios',
  isPro: function () { return Promise.resolve(false); },
  restorePro: function () {
    window.MonbloBridge.setPro(true);
    return Promise.resolve({ ok: true, pro: true, reason: 'purchased' });
  },
  previewAvailable: function () { return Promise.resolve(false); },
  share: function () { return Promise.resolve(true); },
  haptic: function () { return true; }
};
"""

FAKE_RESTORE_NONE = """
window.MONBLONative = {
  version: 'fake-ios',
  isPro: function () { return Promise.resolve(false); },
  restorePro: function () {
    return Promise.resolve({ ok: false, pro: false, reason: 'none' });
  },
  previewAvailable: function () { return Promise.resolve(false); },
  share: function () { return Promise.resolve(true); },
  haptic: function () { return true; }
};
"""

results = []


def check(name, ok, detail=''):
    results.append(ok)
    print(('PASS ' if ok else 'FAIL ') + name + ((' — ' + str(detail)) if detail else ''))


def open_page(browser, script):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                            has_touch=True, is_mobile=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(script)
    page.goto('file://' + str(DIST))
    page.wait_for_timeout(600)
    page.evaluate("document.getElementById('opening').dispatchEvent(new PointerEvent('pointerdown', {bubbles:true}))")
    page.wait_for_timeout(200)
    return page, errors


def main():
    if not DIST.exists():
        sys.exit('build first: node build.js')
    with sync_playwright() as p:
        browser = p.chromium.launch(args=CHROME_ARGS)

        page, errors = open_page(browser, FAKE_OFF)
        hidden = page.evaluate("document.getElementById('proPreviewRow').hidden")
        check('preview row hidden when the wrapper does not offer it', hidden is True, hidden)
        check('no JS errors (row hidden)', not errors, errors)
        page.close()

        page, errors = open_page(browser, FAKE_ON)
        page.wait_for_timeout(300)
        shown = page.evaluate("document.getElementById('proPreviewRow').hidden === false")
        check('preview row shown when previewAvailable() is true', shown is True, shown)
        state = page.evaluate("""() => {
          const box = document.getElementById('proPreviewToggle');
          box.checked = true;
          box.dispatchEvent(new Event('change'));
          return new Promise((r) => setTimeout(() => r({
            pro: !document.getElementById('homeProBadge').hidden,
            cta: document.getElementById('proCta').textContent,
            locked: document.getElementById('modeLockEndless') ? document.getElementById('modeLockEndless').textContent : '',
            modeText: (document.querySelector('.modeCard[data-mode=endless] .lock') || {}).textContent || ''
          }), 400));
        }""")
        check('switching the row on activates Pro', state['pro'] is True, state)
        check('endless card is unlocked after the preview', 'PRO' not in (state['modeText'] or ''), state['modeText'])
        check('no JS errors (preview on)', not errors, errors)
        page.close()

        page, errors = open_page(browser, FAKE_RESTORE_OK)
        page.wait_for_timeout(300)
        restored = page.evaluate("""() => {
          document.getElementById('proRestore').click();
          return new Promise((r) => setTimeout(() => r({
            pro: !document.getElementById('homeProBadge').hidden,
            visible: !document.getElementById('proRestore').hidden
          }), 400));
        }""")
        check('restore button is offered in a store build', restored['visible'] is True, restored)
        check('restore of a real purchase turns Pro on', restored['pro'] is True, restored)
        check('no JS errors (restore ok)', not errors, errors)
        page.close()

        page, errors = open_page(browser, FAKE_RESTORE_NONE)
        page.wait_for_timeout(300)
        nothing = page.evaluate("""() => {
          document.getElementById('proRestore').click();
          return new Promise((r) => setTimeout(() => r({
            pro: !document.getElementById('homeProBadge').hidden,
            toast: (document.getElementById('warn') || {}).textContent || ''
          }), 400));
        }""")
        check('restore with no purchase keeps Pro off', nothing['pro'] is False, nothing)
        check('restore with no purchase says so', '復元' in nothing['toast'], nothing['toast'])
        check('no JS errors (restore none)', not errors, errors)
        page.close()
        browser.close()

    print('SUMMARY %d / %d passed' % (sum(1 for r in results if r), len(results)))
    sys.exit(0 if all(results) else 1)


if __name__ == '__main__':
    main()
