from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True)
    errors=[]; page.on('pageerror',lambda e: errors.append(str(e)))
    page.set_content(Path('dist/MONBLO.html').read_text());page.wait_for_timeout(250)
    print('renderer',page.locator('#renderer').inner_text()); assert page.locator('#bossArt').evaluate('(e)=>e.complete&&e.naturalWidth>0');print('art PASS')
    for w,h in [(390,844),(360,640),(430,932)]:
        page.set_viewport_size({'width':w,'height':h});page.wait_for_timeout(80)
        assert page.evaluate('document.querySelector(".controls").getBoundingClientRect().bottom<=innerHeight+1'); print(f'layout {w}x{h} PASS')
    page.set_viewport_size({'width':390,'height':844});page.locator('#start').tap();assert page.locator('#overlay').is_hidden()
    page.evaluate('game.piece={id:2,shape:WEAPONS[2].shape.map(p=>p.slice()),x:3,y:12}')
    page.locator('#left').tap();assert page.evaluate('game.piece.x')==2
    old=page.evaluate('JSON.stringify(game.piece.shape)');page.locator('#shield').tap();assert page.evaluate('JSON.stringify(game.piece.shape)')!=old
    page.locator('#launch').tap();page.wait_for_timeout(100);assert int(page.locator('#score').inner_text())>0;print('start / actual touch move / rotate / launch PASS')
    shield=page.locator('#shield').bounding_box();page.mouse.move(shield['x']+shield['width']/2,shield['y']+shield['height']/2);page.mouse.down();page.wait_for_timeout(250);assert page.evaluate('game.guard');page.mouse.up();assert not page.evaluate('game.guard');print('shield hold/release PASS')
    # Deterministic line setup, then real launch control and resulting UI damage.
    page.evaluate('''game.board=Array.from({length:game.height},()=>Array(game.width).fill(-1));game.board[0].fill(0);game.board[0][0]=game.board[0][1]=-1;game.piece={id:1,shape:WEAPONS[1].shape,x:0,y:12};game.bossHP=100;game.lines=0;game.combo=0;''')
    page.locator('#launch').tap();page.wait_for_timeout(500);assert page.locator('#lines').inner_text()=='1';assert page.locator('#bossHP').inner_text()=='HP 82/100';print('line clear / damage UI PASS')
    page.locator('#pause').tap();assert page.locator('#overlayTitle').inner_text()=='一時停止';page.locator('#start').tap();assert page.locator('#overlay').is_hidden();page.locator('#restart').tap();assert page.locator('#score').inner_text()=='0';print('pause/resume/reset PASS')
    # Screenshot after actual launches, showing upper stacking.
    for i in range(4):
        page.locator('#left' if i%2==0 else '#right').tap();page.locator('#launch').tap();page.wait_for_timeout(80)
    page.screenshot(path=os.environ.get('SCREENSHOT','/mnt/data/MONBLO-No001A-preview.png'))
    assert not errors, errors;print('JS errors 0');b.close()
