/* No.001-D2 tests: the sword's two buttons are swapped and documented.
   - top (blade) button  = soft drop: while held the piece rises faster
   - bottom (hilt) button = hard drop: rise to the ceiling and lock
   Also checks the How-to-Play copy exists in Japanese and English and that the
   markup keeps the two buttons apart inside the vertical sword column.
   The 80 earlier A/B/C expectations stay in their own files. */
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { Game, WEAPONS } = require('../src/engine');
const L = require('../src/i18n');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const make = () => new Game({ rng: () => .5 });

test('D2: one automatic step without soft drop', () => {
  const g = make();
  const y0 = g.piece.y;
  g.tick(g.speed - 1);
  a.equal(g.piece.y, y0);
  g.tick(1);
  a.equal(g.piece.y, y0 - 1);
  a.equal(g.softDrop, false);
});

test('D2: holding the blade button (soft drop) raises much faster', () => {
  const normal = make();
  normal.tick(normal.speed);
  const oneStep = normal.piece.y;

  const fast = make();
  a.equal(fast.setSoftDrop(true), true);
  a.ok(fast.stepMs < fast.speed / 4, 'soft interval must be far shorter');
  fast.tick(fast.speed);
  a.ok(fast.piece.y <= oneStep - 5, `soft drop moved ${oneStep - fast.piece.y} cells`);
});

test('D2: releasing the blade button returns to the normal speed', () => {
  const g = make();
  g.setSoftDrop(true);
  const soft = g.stepMs;
  g.setSoftDrop(false);
  a.equal(g.stepMs, g.speed);
  a.ok(soft < g.speed);
});

test('D2: the hilt button still places the piece at once', () => {
  const g = make();
  const y0 = g.piece.y;
  const score0 = g.score;
  g.setSoftDrop(true);
  g.launch();
  a.equal(g.softDrop, false, 'a hard drop ends the soft-drop state');
  a.ok(g.board[0].some(v => v >= 0), 'rises to the ceiling and locks');
  a.ok(g.piece.y > 10, 'next piece spawned at the bottom');
  a.ok(g.score >= score0);
  a.ok(y0 > 0);
});

test('D2: a single tap on the blade steps once (softStep)', () => {
  const g = make();
  const y0 = g.piece.y;
  a.equal(g.softStep(), true);
  a.equal(g.piece.y, y0 - 1);
});

test('D2: reset and non-playing states clear soft drop', () => {
  const g = make();
  g.setSoftDrop(true);
  g.reset();
  a.equal(g.softDrop, false);
  g.status = 'lost';
  a.equal(g.setSoftDrop(true), false);
  a.equal(g.softDrop, false);
});

test('D2: soft drop never breaks the board rules (no overflow)', () => {
  const g = make();
  g.board = Array.from({ length: g.height }, () => Array(g.width).fill(-1));
  g.piece = { id: WEAPONS[1].id, shape: WEAPONS[1].shape.map(p => p.slice()), x: 4, y: 4 };
  g.setSoftDrop(true);
  for (let i = 0; i < 40; i++) g.tick(50);
  for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) a.ok(g.board[y][x] === -1 || g.board[y][x] >= 0);
  a.ok(['playing', 'lost', 'won'].includes(g.status));
});

test('D2/D3: the sword is vertical — long blade, move row, hilt button, grip', () => {
  const body = html.match(/<div class="swordPad">([\s\S]*?)<span class="hiltBar"[^>]*><\/span>\s*<\/div>/);
  a.ok(body, 'swordPad present');
  const inner = body[1];
  const soft = inner.indexOf('id="soft"');
  const left = inner.indexOf('id="left"');
  const launch = html.indexOf('id="launch"');
  a.ok(soft >= 0 && launch >= 0 && inner.indexOf('id="launch"')<0, 'blade on sword, launch outside');
  a.ok(soft < left && launch < html.indexOf('id="shield"') && html.includes('class="pad launch decorative"'), 'decorative hilt, launch above shield');
  a.ok(/class="moveRow"/.test(inner), 'move row groups ◀ ▶');
  a.ok(!/id="launch"[^>]*>\s*<span>▲/.test(html), 'the hilt button no longer shows ▲');
  a.ok(!/id="shield"[\s\S]{0,400}<small/.test(html), 'the shield has no label text');
  a.ok(!/<small[^>]*data-i18n="game.turnGuard"/.test(html), 'no rotate/guard caption');
  a.ok(!/<small[^>]*data-i18n="game.soft"/.test(html), 'no small label inside the blade');
});

test('D2: the how-to screen lists the new controls in both languages', () => {
  for (const k of ['howto.controlsTitle', 'howto.ctlMove', 'howto.ctlSoft', 'howto.ctlDrop', 'howto.ctlShield', 'howto.ctlKeys']) {
    a.ok(html.includes('data-i18n="' + k + '"'), 'markup uses ' + k);
    a.ok(L.dict('ja')[k], 'ja ' + k);
    a.ok(L.dict('en')[k], 'en ' + k);
  }
  const ja = L.dict('ja');
  const en = L.dict('en');
  a.ok(/スピードアップ/.test(ja['howto.ctlSoft']));
  a.ok(/一気に配置/.test(ja['howto.ctlDrop']));
  a.ok(/盾/.test(ja['howto.ctlDrop']));
  a.ok(/speed/i.test(en['howto.ctlSoft']));
  a.ok(/place at once/i.test(en['howto.ctlDrop']));
  a.ok(/shield/i.test(en['howto.ctlDrop']));
});

test('D2: in-game hint and button labels follow the same mapping', () => {
  for (const lang of ['ja', 'en']) {
    const d = L.dict(lang);
    a.ok(/↑/.test(d['game.hintDrop']), lang + ' hint shows ↑');
    a.ok(/盾上|gold ↑/.test(d['game.hintDrop']), lang + ' hint shows new placement button');
    a.ok(d['game.soft'] && d['game.drop'], lang + ' button labels');
    a.ok(d['game.softAria'] && d['game.dropAria'], lang + ' aria labels');
  }
  a.equal(L.dict('ja')['game.soft'], '加速');
  a.equal(L.dict('en')['game.soft'], 'SPEED');
});
