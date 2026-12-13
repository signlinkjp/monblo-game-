from playwright.sync_api import sync_playwright

def measure(pg, label, js_setup='', ms=5000):
    pg.evaluate(js_setup)
    pg.wait_for_timeout(300)
    r = pg.evaluate("""async (ms) => {
      const frames=[]; let last=performance.now(); const end=last+ms;
      await new Promise(res=>{function s(n){frames.push(n-last);last=n; if(n<end)requestAnimationFrame(s); else res();} requestAnimationFrame(s);});
      const ft=frames.slice(2).sort((a,b)=>a-b); const avg=ft.reduce((a,b)=>a+b,0)/ft.length;
      return {fps:+(1000/avg).toFixed(1), p95:+ft[Math.floor(ft.length*.95)].toFixed(1), n:ft.length};
    }""", ms)
    print(label, r)
    return r

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg.goto('file:///workspace/work/monblo/monblo-work/dist/MONBLO.html')
    pg.wait_for_timeout(600)
    pg.locator('#opening').tap(); pg.wait_for_timeout(250)
    pg.locator('#homeStart').tap(); pg.wait_for_timeout(1000)
    measure(pg, 'all')
    measure(pg, 'no-fx', "() => { document.getElementById('fx').style.display='none'; }")
    measure(pg, 'no-fx-no-boss', "() => { document.getElementById('bossCv').style.display='none'; }")
    measure(pg, 'board-only', "() => { document.getElementById('bossCv').style.display='none'; }")
    measure(pg, 'no-board', "() => { document.getElementById('fx').style.display='block'; document.getElementById('board').style.display='none'; }")
    measure(pg, 'low-quality', "() => { document.getElementById('board').style.display='block'; MONBLO.renderer.setQuality(0); MONBLO.boss.quality=0; MONBLO.fx.setQuality(0); MONBLO.fx.resize(); }")
    b.close()
