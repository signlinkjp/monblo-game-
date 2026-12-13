from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':320,'height':568},device_scale_factor=2,has_touch=True,is_mobile=True)
    pg.goto('file:///workspace/work/monblo/monblo-work/dist/MONBLO.html'); pg.wait_for_timeout(600)
    pg.locator('#opening').tap(); pg.wait_for_timeout(250)
    pg.locator('#homeHowto').tap(); pg.wait_for_timeout(300)
    pg.screenshot(path='shots/sheet-howto-320.png')
    print(pg.evaluate("""() => { const h=document.querySelector('#howto .sheetTop').getBoundingClientRect();
      const btns=[...document.querySelectorAll('#howto .sheetTop button')].map(b=>{const r=b.getBoundingClientRect(); return [b.textContent.trim(), Math.round(r.left), Math.round(r.right)];});
      return {header:[h.width,h.height], btns, innerW:innerWidth, overflow: document.documentElement.scrollWidth>innerWidth}; }"""))
    b.close()
