/* No.001-D3 tests: hearts, automatic guard from 4-line clears, the heal charge,
   the 10 x 20 board, heart carry-over between stages and the screen changes
   (hearts HUD, guard / heal meters, player name, no control caption). */
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { Game, WEAPONS, BOSSES } = require('../src/engine');
const D = require('../src/data');
const L = require('../src/i18n');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const make = (opts = {}) => new Game({ rng: () => .5, ...opts });

// Fill `lines` full rows, leaving one column open for an I piece, then lock.
function quad(g, lines = 4, id = 2) {
  g.board = Array.from({ length: g.height }, () => Array(g.width).fill(-1));
  for (let y = 0; y < lines; y++) { g.board[y].fill(id); g.board[y][0] = -1; }
  g.piece = { id: 0, shape: [[0, 0], [0, 1], [0, 2], [0, 3]], x: 0, y: 0 };
  g.lock();
}

test('D3: a new game starts with 5 hearts and a 10 x 20 board', () => {
  const g = make();
  a.equal(g.playerHP, 5);
  a.equal(g.maxHP, 5);
  a.equal(g.width, 10);
  a.equal(g.height, 20);
  a.equal(g.bossHP, 1000);
  a.equal(g.boss.name, 'フロスト');
  a.equal(g.guard, false);
  a.equal(g.quads, 0);
});

test('D3: hearts are lost one at a time and never go below zero', () => {
  const g = make();
  for (let i = 0; i < 4; i++) g.enemyAttack();
  a.equal(g.playerHP, 1);
  g.enemyAttack();
  a.equal(g.playerHP, 0);
  a.equal(g.status, 'lost');
});

test('D3: 4-line clears charge the shield; other clears do not', () => {
  const g = make();
  g.registerClear(1); g.registerClear(2); g.registerClear(3);
  a.equal(g.quads, 0);
  g.registerClear(4);
  a.equal(g.quads, 1);
  a.equal(g.guard, false, 'one charge is not enough');
  g.registerClear(4);
  a.equal(g.guard, true, 'two charges block the next attack');
});

test('D3: the charged shield blocks the next attack and then resets', () => {
  const g = make();
  g.quads = 2;
  g.enemyAttack();
  a.equal(g.playerHP, 5);
  a.equal(g.quads, 0);
  g.enemyAttack();
  a.equal(g.playerHP, 4);
});

test('D3: floor clear (4 lines) heals one heart, once per cycle', () => {
  const g = make();
  g.playerHP = 2;
  const events = [];
  g.onEvent = (e) => events.push(e);
  g.registerClear(4); g.registerClear(4);
  a.equal(g.playerHP, 2);
  g.registerClear(4);                       // 3rd
  a.equal(g.playerHP, 2);
  g.registerClear(4);                       // 4th -> healAt 4
  a.equal(g.playerHP, 3);
  g.registerClear(4);                       // stays 3 (already granted)
  a.equal(g.playerHP, 3);
  a.equal(events.filter(e => e.type === 'heal').length, 1);
  g.enemyAttack();                          // a new cycle allows another heal
  a.equal(g.recoveryGranted, false);
});

test('D3: heal never exceeds 5 hearts', () => {
  const g = make();
  g.playerHP = 5;
  for (let i = 0; i < 4; i++) g.registerClear(4);
  a.equal(g.playerHP, 5);
});

test('D3: all bosses need 2 guard charges and 4 heal charges', () => {
  const g = make();
  g.bossIndex = 1; g.bossDef = BOSSES[1]; g.bossHP = BOSSES[1].hp;
  a.equal(g.guardAt, 2);
  a.equal(g.healAt, 4);
  g.quads = 1;
  a.equal(g.guard, false);
  g.quads = 2;
  a.equal(g.guard, true);
  g.bossIndex = 2; g.bossDef = BOSSES[2]; g.bossHP = BOSSES[2].hp;
  a.equal(g.guardAt, 2);
  a.equal(g.healAt, 4);
});

test('D3: story keeps the remaining hearts when the next boss appears', () => {
  const g = make();
  g.playerHP = 3;
  g.bossHP = 1;
  g.hitBoss(5, { weapon: 0 });
  a.equal(g.bossIndex, 1);
  a.equal(g.playerHP, 3, 'no free heal between stages');
  a.equal(g.bossHP, 1800);
  a.equal(g.quads, 0);
});

test('D3: a 4-line clear still forges, attacks and scores', () => {
  const g = make();
  quad(g, 4, 2);
  a.equal(g.lines, 4);
  a.equal(g.lastAttack.damage, 170);
  a.equal(g.lastAttack.special, true);
  a.equal(g.bossHP, 1000 - 170);
  a.equal(g.quads, 1);
  a.ok(g.score > 0);
});

test('D3: a 5-line clear counts as damage but not as a shield charge', () => {
  const g = make();
  quad(g, 4, 2);                              // charges once
  a.equal(g.quads, 1);
  g.board = Array.from({ length: g.height }, () => Array(g.width).fill(-1));
  for (let y = 0; y < 4; y++) g.board[y].fill(2);
  g.board[4].fill(2); g.board[4][0] = -1; g.board[4][1] = -1;
  g.piece = { id: 1, shape: WEAPONS[1].shape, x: 0, y: 4 };
  g.lock();
  a.equal(g.lines, 9);
  a.equal(g.quads, 1, 'only exactly 4 lines charge the shield');
});

test('D3: hand-over constants — 5 hearts, 4-line charge, 300 ms drop guard', () => {
  a.equal(D.PLAYER_MAX_HP, 5);
  a.equal(D.QUAD_LINES, 4);
  a.equal(D.DROP_DEBOUNCE_MS, 300);
  a.deepEqual(BOSSES.map(b => [b.name, b.hp, b.interval, b.guardAt, b.healAt]), [
    ['フロスト', 1000, 50000, 2, 4],
    ['マグマ', 1800, 40000, 2, 4],
    ['ドラゴ', 2800, 30000, 2, 4]
  ]);
});

test('D3: markup keeps the hearts, guard / heal meters, name and shield glow', () => {
  for (const id of ['playerHP', 'playerName', 'guardProgress', 'healProgress', 'seconds', 'shield']) {
    a.ok(html.includes('id="' + id + '"'), 'missing #' + id);
  }
  a.ok(!/id="playerBar"/.test(html), 'the HP bar was replaced by hearts');
  a.ok(!/class="hint"/.test(html), 'the in-game caption block is gone');
  a.ok(!/id="next"[^>]*>[\s\S]{0,80}<small/.test(html), 'the NEXT column has no heading text');
  a.match(html, /id="playerNameInput"[^>]*maxlength="12"/);
});

test('D3: both languages describe hearts, auto guard and the heal', () => {
  for (const lang of ['ja', 'en']) {
    const d = L.dict(lang);
    for (const k of ['howto.p3', 'howto.ctlShield', 'toast.guarded', 'toast.guardReady',
      'toast.heal', 'toast.healFull', 'hud.knight', 'settings.name', 'settings.player']) {
      a.ok(d[k], lang + ' ' + k);
    }
    a.ok(!/Z 防御|Z guard/.test(d['howto.ctlKeys']), lang + ' no keyboard guard');
  }
  a.match(L.dict('ja')['howto.p3'], /5/);
  a.match(L.dict('en')['howto.p3'], /5 hearts/);
  a.match(L.dict('ja')['footer'], /NO\.001-D6/);
});
