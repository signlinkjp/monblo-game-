"""D10 release smoke: real touch, bilingual UI, free progression, native store mocked, audio.
Requires playwright and Chromium. Run after npm run build.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parent.parent
HTML=(ROOT/'dist/MONBLO.html').read_text()
OUT=Path(os.environ.get('MONBLO_SCREENSHOTS', str(ROOT.parent/'verification'))); OUT.mkdir(parents=True,exist_ok=True)
EXE=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=EXE if Path(EXE).is_file() else None,args=['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
 for w,h in [(320,568),(390,844),(430,932)]:
  page=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,device_scale_factor=1);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  # simulate a previous Pro entitlement; free release must neither query nor offer it
  page.evaluate('''()=>{window.storeCalls=[];window.MONBLONative={isPro:()=>{storeCalls.push('isPro');return true},purchasePro:()=>{storeCalls.push('purchase');return true},previewAvailable:()=>{storeCalls.push('preview');return true},share:()=>true,haptic:()=>true};}''')
  page.set_content(HTML);page.locator('#opening').tap();page.wait_for_function('MONBLO.screen==="home"');page.wait_for_function('document.querySelector(".homeWordmark img").naturalWidth>0')
  assert page.locator('#home .homeSubtitle').inner_text()=='Monster block battle'
  assert page.locator('#home').inner_text().find('お問い合わせ')<0
  assert page.locator('#homePro,#proGate,#proToggle,[data-mode]').count()==0
  assert page.evaluate('''()=>{const a=document.querySelector('#home .homeWordmark').getBoundingClientRect(),s=document.querySelector('#homeShare').getBoundingClientRect();return a.width>200&&s.bottom<=innerHeight+1}''')
  if w==390:page.screenshot(path=str(OUT/'d10-home-ja.png'))
  page.locator('#homeSettings2').tap();assert page.locator('#settingsContact').is_visible();assert page.evaluate('''()=>{const p=document.querySelector('#settingsContact');return p===p.parentElement.lastElementChild&&p.parentElement===p.parentElement.parentElement.lastElementChild}''')
  page.locator('#openPrivacy').tap();assert page.locator('#privacy').is_visible();page.locator('#privacy .back').tap();assert page.locator('#settings').is_visible();page.locator('#settingsContact').scroll_into_view_if_needed();assert 't.maks.ts@gmail.com' in page.locator('#settingsContact').inner_text()
  if w==390:page.screenshot(path=str(OUT/'d10-settings-bottom.png'))
  page.locator('#langSeg [data-lang="en"]').tap();assert 'Contact:' in page.locator('#settingsContact').inner_text();page.locator('#settings .back').tap();assert page.locator('#homeStart').inner_text()=='START GAME'
  if w==390:page.screenshot(path=str(OUT/'d10-home-en.png'))
  page.locator('#homeHowto').tap();assert 'All three bosses are free' in page.locator('#howto').inner_text();assert 'Pro Mode' not in page.locator('#howto').inner_text();page.locator('#howto .back').tap()
  page.locator('#homeStart').tap();page.wait_for_function('MONBLO.screen==="game"');page.wait_for_function('Object.keys(MONBLO.sound.samples).length===33');assert page.evaluate('storeCalls.length===0')
  assert page.evaluate('''()=>{const q=s=>document.querySelector(s).getBoundingClientRect(),b=q('#board'),s=q('#shield'),d=q('#launch'),f=q('#gameScreen footer');return game.width===10&&game.height===20&&d.bottom<=s.top+1&&b.bottom<=innerHeight+1&&s.bottom<=innerHeight+1&&f.bottom<=innerHeight+1}''')
  print(f'{w}x{h}: home logo, free mode, settings contact, EN, 33 audio samples, game fit PASS; '+page.evaluate('MONBLO.renderer.mode'))
  if w==390:
   # Actual touch and actual line clear to observe English attack label.
   page.evaluate('game.piece={id:2,shape:[[0,0],[1,0],[2,0],[1,1]],x:3,y:12}');old=page.evaluate('game.piece.x');page.locator('#left').tap();assert page.evaluate('game.piece.x')==old-1
   old=page.evaluate('JSON.stringify(game.piece.shape)');page.locator('#shield').tap();assert page.evaluate('JSON.stringify(game.piece.shape)')!=old
   page.evaluate('''()=>{game.board=Array.from({length:20},()=>Array(10).fill(-1));game.board[0].fill(0);game.board[0][0]=game.board[0][1]=-1;game.piece={id:1,shape:[[0,0],[1,0],[0,1],[1,1]],x:0,y:18};game.bossHP=1000;}''');page.wait_for_timeout(350);page.locator('#launch').tap();page.wait_for_function('()=>document.getElementById("warn").textContent.includes("Ice Lance")',timeout=5000);print('actual English attack label, move, rotate, hard place PASS')
   page.locator('#settingsBtn').tap();page.locator('#langSeg [data-lang="ja"]').tap();page.locator('#settings .back').tap();assert page.evaluate('MONBLO.screen==="game"')
   page.evaluate('game.playerHP=2;game.quads=0;game.bossHP=1000');
   for n,hp in [(1,2),(2,3),(3,4)]:
    page.evaluate('''()=>{game.board=Array.from({length:20},()=>Array(10).fill(-1));for(let y=0;y<4;y++){game.board[y].fill(2);game.board[y][0]=-1;}game.piece={id:0,shape:[[0,0],[0,1],[0,2],[0,3]],x:0,y:16};}''');page.wait_for_timeout(350);page.locator('#launch').tap();page.wait_for_timeout(70);assert page.evaluate('game.quads')==n;assert page.evaluate('game.playerHP')==hp
   page.wait_for_function('()=>document.getElementById("warn").textContent.includes("アースクラッシュ")',timeout=5000);print('actual JA special label / 4-line guard and repeat heal PASS')
   page.evaluate('game.enemyAttack()');assert page.evaluate('game.playerHP===4&&game.quads===0');page.evaluate('game.buffs.shield=1;game.enemyAttack()');assert page.evaluate('game.playerHP===3');
   page.evaluate('game.lines=400');assert page.evaluate('game.speed===720');page.evaluate('game.hitBoss(game.bossHP);game.playerHP=5;game.board=Array.from({length:20},()=>Array(10).fill(-1));game.spawn();game.enemyAttack()');assert page.evaluate('game.speed===720&&game.board.flat().filter(v=>v===7).length===1&&game.playerHP===4');page.evaluate('game.hitBoss(game.bossHP);game.enemyAttack()');assert page.evaluate('game.speed===720&&game.board.flat().filter(v=>v===7).length===2&&game.playerHP===3');assert page.locator('#proGate').count()==0;page.evaluate('game.hitBoss(game.bossHP)');assert page.evaluate('game.round===2&&game.speed===576&&game.bossIndex===0');page.evaluate('game.hitBoss(game.bossHP);game.hitBoss(game.bossHP)');assert page.evaluate('game.speed===576');print('first round fixed 720, great boss free, second round fixed 576, garbage 0/1/1 PASS')
   page.evaluate('MONBLO.sound.setSeEnabled(false)');assert page.evaluate('MONBLO.sound.bgmTimer!==null&&MONBLO.sound.seGain.gain.value===0');page.evaluate('MONBLO.sound.setSeEnabled(true);MONBLO.sound.sample("guard",2)');assert page.evaluate('MONBLO.sound.activeSamples.size>0');page.locator('#pause').tap();page.wait_for_timeout(200);assert page.evaluate('MONBLO.sound.bgmTimer===null&&MONBLO.sound.activeSamples.size===0');print('audio independence and pause PASS');page.screenshot(path=str(OUT/'d10-game.png'))
  assert not errors,errors;page.close()
 b.close()
