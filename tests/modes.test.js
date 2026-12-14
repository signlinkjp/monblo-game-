/* No.001-C tests: endless / time attack rules, Pro gate, best-score records,
   boss looping and the story mode staying untouched. */
const { test } = require('node:test');
const a = require('node:assert/strict');
const { Game, WEAPONS, BOSSES, MODES, bossForWave, killBonus, mergeRecord } = require('../src/engine');
const D = require('../src/data');
const make = (opts = {}) => new Game({ rng: () => .5, developmentModes: true, ...opts });

// Clear one line with a chosen dominant weapon (same helper style as the B tests).
function clearWith(g, id, lines = 1) {
  g.board = Array.from({ length: g.height }, () => Array(g.width).fill(-1));
  for (let y = 0; y < lines; y++) { g.board[y].fill(id); g.board[y][0] = -1; }
  if (lines === 1) { g.board[0][1] = -1; g.piece = { id: 1, shape: WEAPONS[1].shape, x: 0, y: 0 }; }
  else g.piece = { id: 0, shape: [[0, 0], [0, 1], [0, 2], [0, 3]], x: 0, y: 0 };
  g.lock();
}

test('C: mode gate — story free, endless / time attack need Pro', () => {
  a.equal(D.isMode('story'), true);
  a.equal(D.isMode('endless'), true);
  a.equal(D.isMode('timeattack'), true);
  a.equal(D.isMode('nope'), false);
  a.equal(D.modeNeedsPro('story'), false);
  a.equal(D.modeNeedsPro('endless'), true);
  a.equal(D.modeNeedsPro('timeattack'), true);
  a.equal(D.canStartMode('story', false), true);
  a.equal(D.canStartMode('endless', false), false);
  a.equal(D.canStartMode('endless', true), true);
  a.equal(D.canStartMode('timeattack', false), false);
  a.equal(D.canStartMode('timeattack', true), true);
  a.equal(D.canStartMode('bogus', true), false);
});

test('C: endless boss stats ramp per wave, damage and interval capped', () => {
  const w1 = bossForWave('endless', 1, 0);
  a.equal(w1.name, BOSSES[0].name);
  a.equal(w1.hp, 1000);
  a.equal(w1.damage, 1);
  const w2 = bossForWave('endless', 2, 1);
  a.equal(w2.name, BOSSES[1].name);
  a.equal(w2.hp, Math.round(1800 * 1.15));
  a.equal(w2.damage, 1);                       // one heart for a long time
  a.equal(w2.interval, 40000 - MODES.endless.intervalShrink);
  const w6 = bossForWave('endless', 6, 2);
  a.equal(w6.hp, Math.round(2800 * 1.75));
  a.ok(w6.interval >= MODES.endless.intervalMin);
  const w40 = bossForWave('endless', 40, 1);
  a.equal(w40.damage, MODES.endless.damageMax);
  a.equal(w40.damage, 3);
  a.equal(w40.interval, MODES.endless.intervalMin);
  // indexes wrap in both directions
  a.equal(bossForWave('endless', 1, 3).name, BOSSES[0].name);
  a.equal(bossForWave('endless', 1, -1).name, BOSSES[2].name);
});

test('C: time attack uses shortened boss HP and leaves interval/damage alone', () => {
  for (let i = 0; i < 3; i++) {
    const b = bossForWave('timeattack', 1, i);
    a.equal(b.hp, Math.round(BOSSES[i].hp * MODES.timeattack.hpMul));
    a.equal(b.interval, BOSSES[i].interval);
    a.equal(b.damage, BOSSES[i].damage);
  }
  a.equal(bossForWave('story', 3, 2), BOSSES[2]);
});

test('C: kill bonus — story 0, endless grows with the wave, time attack flat', () => {
  a.equal(killBonus('story', 1), 0);
  a.equal(killBonus('endless', 1), 250);
  a.equal(killBonus('endless', 2), 300);
  a.equal(killBonus('endless', 5), 450);
  a.equal(killBonus('timeattack', 1), 300);
  a.equal(killBonus('timeattack', 9), 300);
});

test('C: best-score record keeps the best of every field', () => {
  const first = mergeRecord(null, { score: 1200, kills: 3, wave: 4, lines: 12 });
  a.deepEqual(first.record, { score: 1200, kills: 3, wave: 4, lines: 12 });
  a.equal(first.improved, true);
  const worse = mergeRecord(first.record, { score: 900, kills: 1, wave: 2, lines: 4 });
  a.deepEqual(worse.record, first.record);
  a.equal(worse.improved, false);
  const mixed = mergeRecord(first.record, { score: 800, kills: 5, wave: 6, lines: 2 });
  a.deepEqual(mixed.record, { score: 1200, kills: 5, wave: 6, lines: 12 });
  a.equal(mixed.improved, true);
  const junk = mergeRecord({ score: 'x', kills: -3 }, { score: 5 });
  a.deepEqual(junk.record, { score: 5, kills: 0, wave: 0, lines: 0 });
});

test('C: endless loop — kill, wave up, boss cycles, heal, buffs cleared, bonus scored', () => {
  const events = [];
  const g = make({ mode: 'endless', onEvent: (e) => events.push(e) });
  a.equal(g.mode, 'endless');
  a.equal(g.wave, 1);
  a.equal(g.kills, 0);
  a.equal(g.timeLeft, 0);
  a.equal(g.boss.name, BOSSES[0].name);
  g.playerHP = 2;
  g.buffs.hammer = 1;
  g.bossHP = 1;
  const score0 = g.score;
  g.hitBoss(5, { weapon: 2 });
  a.equal(g.kills, 1);
  a.equal(g.wave, 2);
  a.equal(g.bossIndex, 1);
  a.equal(g.boss.name, BOSSES[1].name);
  a.equal(g.bossHP, Math.round(1800 * 1.15));
  a.equal(g.playerHP, 3);                      // one heart per kill (5 max)
  a.deepEqual(g.buffs, { hammer: 0, shield: 0 });
  a.equal(g.score, score0 + 250);
  a.equal(g.status, 'playing');
  const next = events.find((e) => e.type === 'nextBoss');
  a.ok(next && next.wave === 2 && next.kills === 1 && next.hp === g.bossHP);
  const defeat = events.find((e) => e.type === 'defeat');
  a.equal(defeat.bonus, 250);
});

test('C: endless keeps looping past the third boss', () => {
  const g = make({ mode: 'endless' });
  const hp = [];
  for (let i = 0; i < 4; i++) {
    hp.push(g.bossHP);
    g.bossHP = 1;
    g.hitBoss(5, { weapon: 0 });
  }
  a.equal(g.kills, 4);
  a.equal(g.wave, 5);
  a.equal(g.bossIndex, 1);                 // ice -> lava -> dragon -> ice -> lava
  a.deepEqual(hp, [1000, Math.round(1800 * 1.15), Math.round(2800 * 1.3), Math.round(1000 * 1.45)]);
  a.equal(g.boss.name, BOSSES[1].name);
  a.equal(g.status, 'playing');
});

test('C: endless ends only by losing — no victory after many kills', () => {
  const g = make({ mode: 'endless' });
  for (let i = 0; i < 7; i++) { g.bossHP = 1; g.hitBoss(5, { weapon: 0 }); }
  a.equal(g.status, 'playing');
  g.playerHP = 1;
  g.enemyAttack();
  a.equal(g.status, 'lost');
});

test('C: time attack counts down and ends at exactly 0', () => {
  const events = [];
  const g = make({ mode: 'timeattack', onEvent: (e) => events.push(e) });
  a.equal(g.timeLeft, 120000);
  // keep the boss from ending the run while the clock is tested
  g.bossDef = { ...g.boss, interval: 1e9 };
  g.tick(119000);
  a.equal(g.status, 'playing');
  a.equal(g.timeLeft, 1000);
  g.tick(1000);
  a.equal(g.timeLeft, 0);
  a.equal(g.status, 'timeup');
  const up = events.find((e) => e.type === 'timeup');
  a.ok(up);
  a.equal(up.score, g.score);
  // frozen after time up
  const hp = g.playerHP;
  g.enemyAttack();
  a.equal(g.playerHP, hp);
  g.tick(5000);
  a.equal(g.timeLeft, 0);
});

test('C: time attack kill scores the flat bonus and loops bosses', () => {
  const g = make({ mode: 'timeattack' });
  g.playerHP = 2;
  g.bossHP = 1;
  const score0 = g.score;
  g.hitBoss(5, { weapon: 0 });
  a.equal(g.kills, 1);
  a.equal(g.wave, 2);
  a.equal(g.bossIndex, 1);
  a.equal(g.bossHP, Math.round(1800 * 0.3));
  a.equal(g.playerHP, 3);
  a.equal(g.score, score0 + 300);
  a.equal(g.timeLeft, 120000);
});

test('D9: story no kill bonus, stage progression, second round', () => {
  const g = make();
  const score0 = g.score;
  g.bossHP = 1;
  g.hitBoss(5, { weapon: 0 });
  a.equal(g.kills, 1);
  a.equal(g.wave, 1);
  a.equal(g.bossIndex, 1);
  a.equal(g.bossHP, 1800);
  a.equal(g.score, score0);
  a.equal(g.playerHP, 5, 'D3: hearts carry over, no free heal between bosses');
  a.equal(g.timeLeft, 0);
  g.hitBoss(BOSSES[1].hp, { weapon: 0 });
  g.hitBoss(BOSSES[2].hp, { weapon: 0 });
  a.equal(g.status, 'playing'); a.equal(g.round,2); a.equal(g.wave,2); a.equal(g.bossIndex,0);
});

test('C: reset switches mode and clears wave / kills / timer', () => {
  const g = make({ mode: 'endless' });
  g.bossHP = 1; g.hitBoss(5, { weapon: 0 });
  g.reset('timeattack');
  a.equal(g.mode, 'timeattack');
  a.equal(g.wave, 1);
  a.equal(g.kills, 0);
  a.equal(g.timeLeft, 120000);
  a.equal(g.bossHP, Math.round(1000 * 0.3));
  g.reset();
  a.equal(g.mode, 'timeattack');
  g.reset('story');
  a.equal(g.mode, 'story');
  a.equal(g.timeLeft, 0);
  a.equal(g.bossHP, 1000);
  // invalid mode falls back to story
  g.reset('bogus');
  a.equal(g.mode, 'story');
});

test('C: snapshot exposes mode, wave, kills and time left', () => {
  const g = make({ mode: 'timeattack' });
  const s = g.snapshot();
  a.equal(s.mode, 'timeattack');
  a.equal(s.wave, 1);
  a.equal(s.kills, 0);
  a.equal(s.timeLeft, 120000);
  a.equal(s.bossMax, 300);
  const e = make({ mode: 'endless' });
  e.bossHP = 1; e.hitBoss(5, { weapon: 0 });
  a.equal(e.snapshot().wave, 2);
  a.equal(e.snapshot().kills, 1);
  a.equal(e.snapshot().bossMax, Math.round(1800 * 1.15));
});

test('C: clearing a line in endless still forges, attacks and scores', () => {
  const g = make({ mode: 'endless' });
  clearWith(g, 2);
  a.equal(g.lines, 1);
  a.ok(g.lastAttack && g.lastAttack.damage > 0);
  a.equal(g.bossHP, 1000 - g.lastAttack.damage);
  a.equal(g.status, 'playing');
});
