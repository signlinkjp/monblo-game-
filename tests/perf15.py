from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg.goto('file:///workspace/work/monblo/monblo-work/dist/MONBLO.html')
    pg.wait_for_timeout(500)
    pg.locator('#opening').tap(); pg.wait_for_timeout(250)
    pg.locator('#homeStart').tap(); pg.wait_for_timeout(900)
    for i in range(3):
        r = pg.evaluate("""async () => {
          const frames=[]; let last=performance.now(); const end=last+15000;
          await new Promise(res=>{function s(n){frames.push(n-last);last=n; if(n<end)requestAnimationFrame(s); else res();} requestAnimationFrame(s);});
          const ft=frames.slice(3).sort((a,b)=>a-b); const avg=ft.reduce((a,b)=>a+b,0)/ft.length;
          return {fps:+(1000/avg).toFixed(1), p95:+ft[Math.floor(ft.length*.95)].toFixed(1), n:ft.length, peak:MONBLO.fx.stats.peak, hidden:document.hidden};
        }""")
        print(i, r)
    b.close()
