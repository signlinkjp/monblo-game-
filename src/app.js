'use strict';
/* MONBLO!! No.001-D10 — free single-mode app shell. Legacy purchase code is dormant. */
(function () {
  const { Game, WEAPONS, BOSSES } = Monblo;
  const D = MonbloData;
  const L = MonbloI18N;
  const B = window.MonbloBridge;
  const $ = (id) => document.getElementById(id);
  const ART = window.MONBLO_ART || {};
  const artSrc = (b) => ART[b.asset] || ('assets/' + b.asset + '-hi.webp');
  const CONTACT = 't.maks.ts@gmail.com';

  // ---------- settings ----------
  const DEFAULTS = {
    muted: false, volume: .7, bgm: true, bgmVol: .55, se: true, seVol: .7,
    vibrate: true, effects: true, quality: 1, lang: 'ja', font: 's',
    name: ''                   // No.001-D3: player name, kept on this device
  };
  let settings = { ...DEFAULTS };
  try {
    const raw = localStorage.getItem('monblo.no001c.settings') || localStorage.getItem('monblo.no001b.settings');
    Object.assign(settings, JSON.parse(raw || '{}'));
  } catch (e) { /* ignore */ }
  delete settings.pro;
  const saveSettings = () => { try { localStorage.setItem('monblo.no001c.settings', JSON.stringify(settings)); } catch (e) { /* ignore */ } };

  // ---------- systems ----------
  const game = new Game({ onEvent: onEvent });
  const renderer = new BoardRenderer($('board'), document.querySelector('.boardwrap'), { quality: settings.quality });
  const boss = new BossRenderer($('bossCv'), { quality: settings.quality, force2d: true });
  const fx = new FX($('fx'), { quality: settings.quality });
  const sound = new MonbloSound.Sound({ muted: settings.muted, volume: settings.volume });
  const controls = new MonbloControls.Controls(game, {
    enabled: () => running && !paused && game.status === 'playing' && current === 'game',
    onTap: (kind) => { if (kind === 'launch') { sound.sample('drop'); MonbloSound.Haptics.pulse(settings.vibrate ? 8 : 0); } }
  });

  let current = 'opening';
  const sheetStack = [];
  let running = false, paused = false, last = 0, bossReady = 'init';
  let pendingClear = null, lastRoar = 0, toastUntil = 0;
  const frameTimes = [];
  let fpsFrames = 0, fpsAt = performance.now(), fps = 0;
  const hudCache = {};
  window.game = game;
  window.MONBLO = {
    game, renderer, boss, fx, sound, get screen() { return current; },
    ui: { show, openSheet, closeSheet, start, pause, restart, home, share },
    settings: () => ({ ...settings }), version: 'no001d10', native: B,
    get playerName() { return playerName(); },
    get mode() { return game.mode; }
  };

  // ---------- helpers ----------
  function fmt(n) { return n.toLocaleString(settings.lang === 'en' ? 'en-US' : 'ja-JP'); }
  function setText(id, v) { const el = $(id); if (!el) return; if (hudCache[id] !== v) { hudCache[id] = v; el.textContent = v; } }
  function toast(msg, ms = 1500) { $('warn').textContent = msg; toastUntil = performance.now() + ms; }
  // Sound button label without innerHTML (no HTML parsing of dynamic text).
  function refreshSoundButton() {
    const el = $('sound');
    if (!el) return;
    const on = !(settings.muted || !settings.se);
    const b = document.createElement('b');
    b.textContent = on ? 'ON' : 'OFF';
    el.replaceChildren('♪', b);
  }
  function stateLabel(name) { return L.t('state.' + name); }
  function setBossState(name) { const el = $('bossState'); el.className = 'state ' + name; el.textContent = stateLabel(name); }
  function rankLabel() { return L.rank(game.boss); }

  // ---------- screens ----------
  const SCREENS = ['opening', 'home', 'game', 'howto', 'settings', 'privacy'];
  const screenEl = (name) => $(name === 'game' ? 'gameScreen' : name);
  function show(name) {
    if (!SCREENS.includes(name)) return;
    current = name;
    for (const s of SCREENS) { const el = screenEl(s); if (el) el.hidden = s !== name; }
    if (name === 'game') { layoutBoard(); renderer.resize(); boss.draw(performance.now(), 16); }
    if (name !== 'game') { running = false; controls.releaseAll(); }
  }
  function openSheet(name) {
    if (!['settings','howto','privacy'].includes(name) || name === current) return;
    sheetStack.push({screen: current, resume: running});
    running = false;
    sound.stopBgm(); sound.stopSamples();
    controls.releaseAll();
    show(name);
  }
  function closeSheet() {
    const previous = sheetStack.pop() || {screen:'home',resume:false};
    show(previous.screen);
    if (previous.screen === 'game' && previous.resume) resume();
  }
  function home() {
    sheetStack.length = 0;
    running = false; paused = false;
    controls.releaseAll();
    sound.stopBgm(); sound.stopSamples();
    show('home');
  }

  // ---------- HUD ----------
  function updateHud(now) {
    const b = game.boss;
    if (bossReady !== game.bossIndex + ':' + game.wave) {
      bossReady = game.bossIndex + ':' + game.wave;
      $('bossName').textContent = L.boss(b);
      $('rank').textContent = rankLabel();
    }
    setText('bossHP', `HP ${game.bossHP}/${b.hp}`);
    // No.001-D3: five hearts, the shield charge and the heal charge.
    const max = game.maxHP;
    setText('playerHP', '♥'.repeat(game.playerHP) + '♡'.repeat(Math.max(0, max - game.playerHP)));
    $('playerHP').setAttribute('aria-label', `HP ${game.playerHP}/${max}`);
    setText('playerName', playerName());
    const guardAt = game.guardAt, healAt = game.healAt;
    setText('guardText', `${Math.min(game.quads, guardAt)}/${guardAt}`);
    setText('healText', `${Math.min(game.quads, healAt)}/${healAt}`);
    $('guardProgress').classList.toggle('ready', game.guard);
    $('shield').classList.toggle('ready', game.guard);
    $('healProgress').classList.toggle('full', game.playerHP >= max);
    const leftMs = Math.max(0, b.interval - game.attackClock);
    setText('seconds', Math.ceil(leftMs / 1000) + 's');
    $('seconds').classList.toggle('near', leftMs <= 5000 && game.status === 'playing' && running);
    setText('stage',game.round===1?`${game.level} / 3`:`${settings.lang==='en'?'FAST':'高速'} ${game.round} · ${game.level}/3`);
    $('stage').classList.remove('low');
    setText('score', fmt(game.score));
    setText('combo', game.combo ? '×' + game.combo : '—');
    setText('lines', String(game.lines));
    $('bossBar').style.width = `${(game.bossHP / b.hp) * 100}%`;
    $('enemyBar').style.width = Math.min(100, (game.attackClock / b.interval) * 100) + '%';
    const japanese=document.documentElement.lang !== 'en';
    setText('bossGuardLabel',japanese?'自動防御':'Guard');
    setText('bossHealLabel',japanese?'回復':'Heal');
    setText('bossGuardCount',`${Math.min(game.quads, guardAt)}/${guardAt}`);
    setText('bossHealCount',`${Math.min(game.quads, healAt)}/${healAt}`);
    setText('bossPenalty', (japanese?'被弾でお邪魔+':'Hit: blocks +')+(b.garbage||0));
    setText('bossTimerTop',Math.ceil(leftMs/1000)+'s');
    if (now > toastUntil) {
      const near = leftMs < 5000 && game.status === 'playing' && running;
      $('warn').textContent = near ? L.t('toast.near') : '';
    }
    $('renderer').textContent = renderer.mode;
  }

  // Player name from the settings sheet (No.001-D3); falls back to "騎士".
  function playerName() {
    const n = String(settings.name || '').trim();
    return n ? n.slice(0, 12) : L.t('hud.knight');
  }

  function drawMini(cv, id) {
    const wp = WEAPONS[id];
    const dpr = 2, S = 40;
    cv.width = S * dpr; cv.height = S * dpr;
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);
    const cells = wp.shape;
    const mx = Math.max(...cells.map(c => c[0])) + 1, my = Math.max(...cells.map(c => c[1])) + 1;
    const cs = Math.min(12, 32 / Math.max(mx, my));
    const ox = (S - mx * cs) / 2, oy = (S - my * cs) / 2;
    for (const [x, y] of cells) {
      const g = ctx.createLinearGradient(0, oy + y * cs, 0, oy + (y + 1) * cs);
      g.addColorStop(0, wp.color); g.addColorStop(1, '#16232f');
      ctx.fillStyle = g;
      ctx.beginPath();
      const rr = 2.5, px = ox + x * cs + .6, py = oy + y * cs + .6, ww = cs - 1.2, hh = cs - 1.2;
      ctx.moveTo(px + rr, py); ctx.arcTo(px + ww, py, px + ww, py + hh, rr);
      ctx.arcTo(px + ww, py + hh, px, py + hh, rr); ctx.arcTo(px, py + hh, px, py, rr);
      ctx.arcTo(px, py, px + ww, py, rr); ctx.closePath(); ctx.fill();
    }
    ctx.save();
    ctx.translate(S / 2 - cs * .55, S / 2 - cs * .6);
    ctx.scale(cs * 1.15 / 24, cs * 1.15 / 24);
    MonbloGlyph.drawPath(ctx, id, { fill: 'rgba(255,255,255,.95)', stroke: 'rgba(8,16,24,.9)', lineWidth: 1.4 });
    ctx.restore();
  }

  function drawHero() {
    const cv = $('heroArt');
    if (!cv) return;
    const dpr = 2, W = 320, H = 96;
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const n = WEAPONS.length, gap = W / (n + 1);
    WEAPONS.forEach((w, i) => {
      const x = gap * (i + 1), y = 34;
      const g = ctx.createRadialGradient(x, y, 2, x, y, 26);
      g.addColorStop(0, w.color + 'aa'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 26, 0, 7); ctx.fill();
      ctx.save();
      ctx.translate(x - 15, y - 17);
      ctx.scale(30 / 24, 30 / 24);
      MonbloGlyph.drawPath(ctx, i, { fill: w.color, stroke: '#eaf9ff', lineWidth: 1.1 });
      ctx.restore();
    });
    ctx.fillStyle = 'rgba(190,230,250,.85)';
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('7 WEAPONS  ·  3 BOSSES  ·  10 × 20', W / 2, 78);
  }

  // No.001-D3: the NEXT column shows the three coming shapes only (no text).
  function renderNext() {
    const key = game.queue.slice(0, 3).join(',');
    const box = $('next');
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.replaceChildren(...game.queue.slice(0, 3).map((id) => {
      const row = document.createElement('div');
      row.className = 'nextRow';
      const cv = document.createElement('canvas');
      cv.setAttribute('aria-label', L.weapon(WEAPONS[id]));
      drawMini(cv, id);
      row.append(cv);
      return row;
    }));
  }

  // ---------- boss stage ----------
  function bossPoint() {
    const r = $('bossCv').getBoundingClientRect();
    return { x: r.left + r.width * .5, y: r.top + r.height * .48 };
  }
  function showBoss(def = game.boss, animateIn = true) {
    const b = def || game.boss;
    boss.setBoss(b, artSrc(b));
    boss.setState('idle');
    if (animateIn) {
      $('bossCv').style.transition = 'none';
      $('bossCv').style.opacity = '0';
      requestAnimationFrame(() => {
        $('bossCv').style.transition = 'opacity .5s ease';
        $('bossCv').style.opacity = '1';
      });
    }
    bossReady = 'init';
    $('bossName').textContent = L.boss(b);
    $('rank').textContent = rankLabel();
    setBossState('idle');
  }

  // ---------- engine events ----------
  function onEvent(e) {
    switch (e.type) {
      case 'clear': {
        const cells = e.cells.map((c) => {
          const r = renderer.cellRect(game, c.x, c.y);
          return { x: r.x + r.w / 2, y: r.y + r.h / 2, id: c.id };
        });
        pendingClear = { weapon: e.weapon, special: e.special, combo: e.combo, cells };
        break;
      }
      case 'attack': {
        const target = bossPoint();
        if (pendingClear) {
          const pc = pendingClear; pendingClear = null;
          const w = WEAPONS[e.weapon];
          fx.forge({
            cells: pc.cells, weapon: e.weapon, hits: e.hits || [e.damage], special: pc.special, target,
            onStage: (stage) => {
              if (!running || paused) return;
              if (stage === 'forge') sound.forge(e.weapon);
              if (stage === 'launch') sound.launch(e.weapon);
            },
            onImpact: () => {
              if (!running || paused) return;
              sound.impact(e.weapon, !!pc.special, pc.combo);
              MonbloSound.Haptics.pulse(settings.vibrate ? (pc.special ? [26, 30, 60] : [18]) : 0);
              boss.hit(pc.special ? 1.5 : 1);
              if (pc.special || e.damage >= 95) setBossState('stagger');
              else setBossState('hit');
              $('arena').classList.remove('shake'); void $('arena').offsetWidth; $('arena').classList.add('shake');
              toast(L.t('toast.line', { n: e.n, name: pc.special ? L.special(w) : L.attack(w) }), 1600);
            }
          });
        } else if (e.counter) {
          fx.damage(target.x, target.y + 34, e.damage, '#bff6ff', 0, false);
          fx.burst(target.x, target.y, { color: '#cfefff', count: 12, speed: 160, life: 380, size: 2.4 });
        }
        break;
      }
      case 'enemy': {
        boss.setState('attack');
        setBossState('attack');
        // No.001-D3: stored 4-line charges block the hit completely.
        if (e.guard) {
          sound.guard();
          toast(L.t('toast.guarded'), 1500);
          MonbloSound.Haptics.pulse(settings.vibrate ? [10, 20, 30] : 0);
        } else {
          $('app').classList.remove('hurt'); void $('app').offsetWidth; $('app').classList.add('hurt');
          sound.hurt(); toast(L.t('toast.hit', { n: e.damage }) + (e.garbage?.length ? (document.documentElement.lang==='en'?' / Blocks +':' / 邪魔 +')+e.garbage.length : ''), 1400);
          MonbloSound.Haptics.pulse(settings.vibrate ? [40, 30, 40] : 0);
        }
        break;
      }
      case 'guardReady': {
        sound.shieldReady();
        toast(L.t('toast.guardReady'), 1600);
        break;
      }
      case 'heal': {
        sound.heal();
        toast(e.amount > 0 ? L.t('toast.heal') : L.t('toast.healFull'), 1500);
        break;
      }
      case 'defeat': {
        boss.setState('defeat');
        setBossState('defeat');
        sound.defeat();
        const more = game.status === 'playing';
        if (more) setTimeout(() => { if (game.status === 'playing') showBoss(game.boss); }, 1250);
        break;
      }
      case 'nextBoss': {
        sound.startBgm(game.bossIndex);if(game.round===2&&game.bossIndex===0&&game.kills===3)sound.sample('speed',2);
        toast(game.round>1&&game.bossIndex===0?(settings.lang==='en'?'Speed mode!':'高速モード！'):(settings.lang === 'en' ? 'Next boss!' : '次のボスが出現！'), 1600);
        setBossState('idle');
        break;
      }
      case 'buff': {
        if (e.granted) {
          sound.buff();
          if(e.granted==='hammer')toast(L.t('toast.buffHammer'),1500);
        }
        break;
      }
      case 'rotate': sound.rotate(); break;
      case 'lock': sound.lock(); break;
      case 'won': endGame('won'); break;
      case 'lost': endGame('lost', e.reason); break;
      case 'timeup': endGame('timeup'); break;
      case 'reset': break;
    }
  }

  function endGame(result, reason) {
    running = false; paused = false;
    sound.stopBgm(); sound.stopSamples();
    controls.releaseAll();
    const won = result === 'won';
    $('bossState').textContent = won ? stateLabel('won')
      : (result === 'timeup' ? stateLabel('timeup') : stateLabel('lost'));
    // The defeat dissolve needs a beat; time up should show the result at once.
    setTimeout(() => {
        $('overlayBest').hidden = true;
        $('overlayTitle').textContent = won ? L.t('overlay.winTitle') : L.t('overlay.loseTitle');
        $('overlayText').textContent = won
          ? (settings.lang === 'en' ? `Final score ${fmt(game.score)} / ${game.lines} lines` : `最終スコア ${fmt(game.score)} ／ ${game.lines} ライン`)
          : `${reason === 'hp' ? L.t('overlay.loseHp') : L.t('overlay.loseSpawn')}。 ${settings.lang === 'en' ? 'Score' : 'スコア'} ${fmt(game.score)}`;
      $('start').textContent = L.t('overlay.retry');
      $('overlay').hidden = false;
      if (won) sound.win(); else sound.lose();
    }, result === 'timeup' ? 200 : 900);
  }

  // ---------- loop ----------
  function layoutBoard() {
    const wrap = document.querySelector('.boardwrap');
    if (!wrap) return;
    const r = wrap.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const availW = Math.max(60, r.width - 6), availH = Math.max(100, r.height - 6);
    const ratio = game.width / game.height;      // D6: 10 x 20
    let h = availH, w = h * ratio;
    if (w > availW) { w = availW; h = w / ratio; }
    $('board').style.width = Math.round(w) + 'px';
    $('board').style.height = Math.round(h) + 'px';
  }

  function loop(now) {
    const dt = Math.min(90, now - (last || now));
    last = now;
    const playing = current === 'game';
    if (playing && running && !paused && game.status === 'playing') {
      game.tick(dt);
      if (now - lastRoar > 6200 && boss.state === 'idle') {
        lastRoar = now;
        boss.setState('roar');
        setBossState('roar');
        sound.roar(game.bossIndex);
        setTimeout(() => { if (boss.state === 'roar' && game.status === 'playing') setBossState('idle'); }, 1200);
      }
    }
    if (playing) {
      renderer.draw(game, now);
      if (game.piece) renderNext();
      boss.draw(now, dt);
      fx.ambient(['ice', 'lava', 'flame'][game.bossIndex] || 'ice', dt);
      updateHud(now);
    } else {
      // keep the opening/home cheap: no canvas work
    }
    if (current === 'game' || current === 'opening' || current === 'home') {
      fx.update(now, dt);
      fx.draw(now);
    }
    frameTimes.push(dt); if (frameTimes.length > 600) frameTimes.shift();
    fpsFrames++;
    if (now - fpsAt > 500) {
      fps = Math.round((fpsFrames * 1000) / (now - fpsAt));
      fpsFrames = 0; fpsAt = now;
      if (playing) $('fps').textContent = fps + ' fps';
      window.__MONBLO_FPS = fps;
    }
    requestAnimationFrame(loop);
  }

  // ---------- start / pause / restart ----------
  function start() {
    sound.unlock();
    controls.releaseAll();
    if (!paused) {
      game.reset();
      fx.effects.length = 0;
      fx.particles.forEach(p => fx.pool.push(p)); fx.particles.length = 0;
      showBoss(game.boss);
      lastRoar = 0; pendingClear = null;
      sound.sampleLoading?.then(()=>{if(running&&game.elapsed<2000)sound.sample('start',2);});
    }
    sound.startBgm(game.bossIndex);
    paused = false; running = true;
    show('game');
    $('overlay').hidden = true;
    $('overlayBest').hidden = true;
    $('pause').textContent = 'Ⅱ';
    last = performance.now();
    layoutBoard();
    renderer.draw(game, last);
    toast(L.t('toast.start'), 1400);
  }
  function resume() {
    paused = false; running = true;
    show('game');
    $('overlay').hidden = true;
    $('pause').textContent = 'Ⅱ';
    last = performance.now();
    sound.startBgm(game.bossIndex);
  }
  function pause() {
    if (!running) return;
    running = false; paused = true;
    controls.releaseAll();
    $('pause').textContent = '▶';
    $('overlayTitle').textContent = L.t('overlay.pauseTitle');
    $('overlayText').textContent = L.t('overlay.pauseBody');
    $('start').textContent = L.t('overlay.resume');
    $('overlay').hidden = false;
    sound.stopBgm(); sound.stopSamples();
  }
  function restart() {
    sound.unlock();
    paused = false;
    game.reset();
    showBoss(game.boss);
    running = true;
    show('game');
    $('overlay').hidden = true;
    $('overlayBest').hidden = true;
    $('pause').textContent = 'Ⅱ';
    last = performance.now();
    fx.effects.length = 0;
    sound.startBgm(0);
    toast(L.t('toast.start'), 1600);
  }

  // ---------- share ----------
  async function share() {
    const data = {
      title: 'MONBLO!!',
      text: L.t('share.text'),
      url: location.href.split('#')[0]
    };
    try {
      if (navigator.share) { await navigator.share(data); return true; }
    } catch (err) { if (err && err.name === 'AbortError') return false; }
    // WKWebView has no navigator.share/sheet: the wrapper's sheet comes next.
    try {
      if (B.available() && await B.share(data.text, data.url)) return true;
    } catch (err) { /* fall through */ }
    try {
      await navigator.clipboard.writeText(data.text + ' ' + data.url);
      toast(L.t('share.copied'), 1800);
      return true;
    } catch (err) { /* fall through */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = data.text + ' ' + data.url; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      toast(L.t('share.copied'), 1800);
      return true;
    } catch (err) { toast(L.t('share.failed'), 2200); return false; }
  }

  // ---------- settings application ----------
  function applySettings() {
    L.setLang(settings.lang);
    L.apply(document);
    $('app').classList.remove('fs-l', 'fs-xl');
    if (settings.font === 'l') $('app').classList.add('fs-l');
    if (settings.font === 'xl') $('app').classList.add('fs-xl');
    document.querySelectorAll('#langSeg button').forEach(b => b.classList.toggle('on', b.dataset.lang === settings.lang));
    document.querySelectorAll('#fontSeg button').forEach(b => b.classList.toggle('on', b.dataset.font === settings.font));
    drawHero();
    renderer.setQuality(settings.quality);
    boss.quality = settings.quality;
    fx.setQuality(settings.quality);
    fx.setEffects(settings.effects);
    sound.setMuted(settings.muted);
    sound.setVolume(settings.volume);
    sound.setBgmEnabled(settings.bgm);
    sound.setBgmVolume(settings.bgmVol);
    sound.setSeEnabled(settings.se);
    sound.setSeVolume(settings.seVol);
    MonbloSound.Haptics.enabled = settings.vibrate;
    $('bgmOn').checked = settings.bgm;
    $('bgmVol').value = Math.round(settings.bgmVol * 100);
    $('seOn').checked = settings.se;
    $('seVol').value = Math.round(settings.seVol * 100);
    $('vibOn').checked = settings.vibrate;
    $('playerNameInput').value = settings.name || '';
    $('fxMode').value = settings.effects ? 'full' : 'light';
    $('qualityMode').value = settings.quality ? 'high' : 'low';
    refreshSoundButton();
    saveSettings();
    updateAudioNote();
  }

  function updateAudioNote() {
    const el = $('audioState');
    if (!el) return;
    const st = sound.unlocked ? (sound.ctx && sound.ctx.state) : 'locked';
    el.textContent = L.t(st === 'locked' ? 'audio.locked' : (settings.muted ? 'audio.muted' : 'audio.on'))
      + ` / BGM ${settings.bgm ? 'ON' : 'OFF'} / SE ${settings.se ? 'ON' : 'OFF'} / Vibration ${MonbloSound.Haptics.supported ? 'API' : 'n/a'}`;
  }

  // ---------- wiring ----------
  $('opening').addEventListener('pointerdown', () => { sound.unlock(); sound.ui(); show('home'); });
  $('opening').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') show('home'); });
  $('homeStart').onclick = () => { sound.unlock(); sound.ui(); paused = false; start(); };
  $('homeHowto').onclick = () => { sound.ui(); openSheet('howto'); };
  $('homeSettings').onclick = () => { sound.ui(); openSheet('settings'); };
  $('homeSettings2').onclick = () => { sound.ui(); openSheet('settings'); };
  $('homeShare').onclick = () => { sound.ui(); share(); };
  document.querySelectorAll('[data-back]').forEach((b) => { b.onclick = () => { sound.ui(); closeSheet(); }; });
  document.querySelectorAll('[data-home]').forEach((b) => { b.onclick = () => { sound.ui(); home(); }; });
  document.querySelectorAll('[data-settings]').forEach((b) => { b.onclick = () => { sound.ui(); openSheet('settings'); }; });
  $('openPrivacy').onclick = () => { sound.ui(); openSheet('privacy'); };

  $('bgmOn').onchange = (e) => { settings.bgm = e.target.checked; sound.setBgmEnabled(settings.bgm); if (settings.bgm) sound.startBgm(game.bossIndex); else sound.stopBgm(); saveSettings(); updateAudioNote(); };
  $('bgmVol').oninput = (e) => { settings.bgmVol = e.target.value / 100; sound.setBgmVolume(settings.bgmVol); saveSettings(); };
  $('seOn').onchange = (e) => { settings.se = e.target.checked; sound.setSeEnabled(settings.se); refreshSoundButton(); saveSettings(); updateAudioNote(); };
  $('seVol').oninput = (e) => { settings.seVol = e.target.value / 100; sound.setSeVolume(settings.seVol); saveSettings(); };
  $('vibOn').onchange = (e) => { settings.vibrate = e.target.checked; MonbloSound.Haptics.enabled = settings.vibrate; saveSettings(); updateAudioNote(); };
  // No.001-D3: the player name is stored on the device and shown in the HUD.
  $('playerNameInput').oninput = (e) => {
    settings.name = String(e.target.value || '').replace(/[\r\n]/g, ' ').slice(0, 12);
    saveSettings();
    hudCache.playerName = null;
  };
  $('fxMode').onchange = (e) => { settings.effects = e.target.value === 'full'; fx.setEffects(settings.effects); saveSettings(); };
  $('qualityMode').onchange = (e) => {
    settings.quality = e.target.value === 'high' ? 1 : 0;
    renderer.setQuality(settings.quality); boss.quality = settings.quality; fx.setQuality(settings.quality); saveSettings();
  };
  document.querySelectorAll('#langSeg button').forEach((b) => {
    b.onclick = () => { settings.lang = b.dataset.lang; L.setLang(settings.lang); applySettings(); hudCache.bossHP = null; bossReady = -1; renderNext(); };
  });
  document.querySelectorAll('#fontSeg button').forEach((b) => {
    b.onclick = () => { settings.font = b.dataset.font; applySettings(); setTimeout(layoutBoard, 30); };
  });

  $('start').onclick = () => start();
  $('pause').onclick = () => { if (paused) start(); else pause(); };
  $('restart').onclick = () => { sound.ui(); restart(); };
  $('homeBtn').onclick = () => { sound.ui(); if (running) pause(); home(); };
  $('settingsBtn').onclick = () => { sound.ui(); openSheet('settings'); };
  $('sound').onclick = () => {
    settings.muted = !settings.muted;
    sound.setMuted(settings.muted); saveSettings();
    refreshSoundButton();
    if (!settings.muted) { sound.unlock(); sound.ui(); }
    updateAudioNote();
  };

  window.addEventListener('blur', () => { if (running) pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && running) pause(); });
  // No.001-D2: returning to the app must bring the audio back, not only the
  // first launch. Every gesture re-checks the AudioContext and the foreground
  // event resumes it so BGM / SE never stay silently stopped.
  const keepAudioAlive = () => {
    if (!sound.ctx) return;
    sound.ensure();
    if (current === 'game' && running && !paused) sound.startBgm(game.bossIndex);
  };
  window.addEventListener('pointerdown', keepAudioAlive, { passive: true });
  window.addEventListener('touchend', keepAudioAlive, { passive: true });
  window.addEventListener('keydown', keepAudioAlive);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    sound.ensure();
    if (current === 'game' && running && !paused && settings.bgm) sound.startBgm(game.bossIndex);
  });
  window.addEventListener('resize', () => { fx.resize(); layoutBoard(); });
  window.addEventListener('orientationchange', () => setTimeout(() => { fx.resize(); layoutBoard(); }, 120));
  if (window.ResizeObserver) new ResizeObserver(() => layoutBoard()).observe(document.querySelector('.boardwrap'));
  const unlock = () => { sound.unlock(); sound.startBgm(current === 'game' ? game.bossIndex : 0); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);

  // ---------- boot ----------
  applySettings();
  for (const b of BOSSES) { const im = new Image(); im.src = artSrc(b); }
  showBoss(game.boss, false);
  show('opening');
  layoutBoard();
  renderer.draw(game, 0);
  renderNext();
  drawHero();
  updateHud(performance.now());
  requestAnimationFrame(loop);
})();
