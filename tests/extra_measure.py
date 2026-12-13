"""Extra measurements + screenshots: low quality FPS, 320x568 XL font, English UI."""
from playwright.sync_api import sync_playwright

OUT = 'shots'
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])

    def fps(pg, ms=8000):
        return pg.evaluate("""async (ms) => {
          const frames=[]; let last=performance.now(); const end=last+ms;
          await new Promise(res=>{function s(n){frames.push(n-last);last=n; if(n<end)requestAnimationFrame(s); else res();} requestAnimationFrame(s);});
          const ft=frames.slice(3).sort((a,b)=>a-b); const avg=ft.reduce((a,b)=>a+b,0)/ft.length;
          return {fps:+(1000/avg).toFixed(1), avgMs:+avg.toFixed(2), p95:+ft[Math.floor(ft.length*.95)].toFixed(2), n:ft.length};
        }""", ms)

    # high vs low quality on 390x844
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg.goto('file:///workspace/work/monblo/monblo-work/dist/MONBLO.html')
    pg.wait_for_timeout(600)
    pg.locator('#opening').tap(); pg.wait_for_timeout(250)
    pg.locator('#homeStart').tap(); pg.wait_for_timeout(900)
    print('high', fps(pg))
    pg.evaluate("() => { MONBLO.renderer.setQuality(0); MONBLO.boss.quality=0; MONBLO.fx.setQuality(0); MONBLO.fx.resize(); }")
    pg.wait_for_timeout(300)
    print('low', fps(pg))
    print('dpr', pg.evaluate('() => [MONBLO.fx.dpr, MONBLO.renderer.quality]'))
    pg.close()

    # 320x568 with XL font + English
    pg = b.new_page(viewport={'width': 320, 'height': 568}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg.goto('file:///workspace/work/monblo-no001b-ui-test.html') if False else pg.goto('file:///workspace/work/monblo/monblo-work/dist/MONBLO.html')
    pg.wait_for_timeout(600)
    pg.locator('#opening').tap(); pg.wait_for_timeout(250)
    pg.locator('#homeSettings2').tap(); pg.wait_for_timeout(250)
    pg.locator('#fontSeg [data-font=xl]').tap(); pg.wait_for_timeout(300)
    pg.screenshot(path=f'{OUT}/ui-320-settings-xl.png')
    pg.locator('#settings [data-home]').tap(); pg.wait_for_timeout(250)
    pg.screenshot(path=f'{OUT}/ui-320-home-xl.png')
    pg.locator('#homeSettings2').tap(); pg.wait_for_timeout(250)
    pg.locator('#langSeg [data-lang=en]').tap(); pg.wait_for_timeout(300)
    pg.screenshot(path=f'{OUT}/ui-320-settings-en.png')
    pg.locator('#settings [data-home]').tap(); pg.wait_for_timeout(250)
    pg.screenshot(path=f'{OUT}/ui-320-home-en.png')
    pg.locator('#homeStart').tap(); pg.wait_for_timeout(800)
    pg.screenshot(path=f'{OUT}/ui-320-game-en.png')
    print('overflow', pg.evaluate("""() => { const f=document.querySelector('footer').getBoundingClientRect();
        const s=document.querySelector('#shield').getBoundingClientRect();
        return {footer:f.bottom, shield:s.bottom, innerH:innerHeight,
                overflowX: document.documentElement.scrollWidth > innerWidth}; }"""))
    pg.close()
    b.close()
