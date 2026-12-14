/* MONBLO!! No.001-D3 — game engine (pure logic, no DOM / audio / timers).
   Board 10 x 17 with reverse gravity. No.001-D3 replaces the manual shield
   guard with a skill-based defence:
     - the player has 5 hearts and a boss hit takes 1
     - every 4-line clear adds one shield charge (quads)
     - guardAt charges block the next boss attack completely
     - healAt charges also heal one heart (once per attack cycle)
   The B/C/D2 layers stay: weapon multipliers and buffs, split damage, special
   (4+ line) flag, pre-clear cell events for the forge animation, the two Pro
   modes and the score records. */
(function (root) {
  'use strict';
  const D = root.MonbloData || require('./data.js');
  const { WEAPONS, BOSSES, normalize, rotate, dominantWeapon, computeAttack, weaponHits,
    PLAYER_MAX_HP, QUAD_LINES } = D;

  class Game {
    constructor({ width = 10, height = 20, rng = Math.random, onEvent = () => {}, mode = 'story' } = {}) {
      Object.assign(this, { width, height, rng, onEvent });
      this.mode = D.isMode(mode) ? mode : 'story';
      this.reset();
    }

    reset(mode = this.mode) {
      this.mode = D.isMode(mode) ? mode : 'story';
      this.board = Array.from({ length: this.height }, () => Array(this.width).fill(-1));
      this.bag = [];
      this.queue = [];
      this.score = 0;
      this.lines = 0;
      this.combo = 0;
      this.bossIndex = 0;
      this.wave = 1;
      this.kills = 0;
      this.timeLeft = this.mode === 'timeattack' ? D.MODES.timeattack.timeLimitMs : 0;
      this.bossDef = D.bossForWave(this.mode, 1, 0);
      this.bossHP = this.bossDef.hp;
      this.playerHP = PLAYER_MAX_HP;
      this.quads = 0;              // 4-line clears since the last boss attack
      this.recoveryGranted = false;
      this.attackClock = 0;
      this.fallClock = 0;
      this.softDrop = false;       // sword top button (hold) — No.001-D2
      this.status = 'playing';
      this.elapsed = 0;
      this.piece = null;
      this.buffs = { hammer: 0, shield: 0 };
      this.attackSeq = 0;          // increments per line attack; animations tag by seq
      this.lastAttack = null;
      this.lastHeal = null;
      this.spawn();
      this.emit('reset');
    }

    emit(type, data = {}) { this.onEvent({ type, ...data }); }
    get boss() {
      if (this.mode === 'story') return BOSSES[this.bossIndex];
      return this.bossDef || BOSSES[this.bossIndex];
    }
    get level() { return this.bossIndex + 1; }
    get isMode() { return this.mode !== 'story'; }
    get speed() { return Math.max(210, 720 - this.bossIndex * 100 - Math.floor(this.lines / 6) * 40); }
    get maxHP() { return PLAYER_MAX_HP; }

    /* No.001-D3: the shield lights up once guardAt 4-line clears are stored;
       the next boss attack is then blocked completely. */
    get guard() { return this.quads >= (this.boss.guardAt || 2); }
    get guardAt() { return this.boss.guardAt || 2; }
    get healAt() { return this.boss.healAt || 4; }

    // 7-bag randomiser (A behaviour)
    draw() {
      if (!this.bag.length) {
        this.bag = WEAPONS.map((_, i) => i);
        for (let i = this.bag.length - 1; i > 0; i--) {
          const j = Math.floor(this.rng() * (i + 1));
          [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
        }
      }
      return this.bag.pop();
    }

    // Spawn at the bottom (reverse gravity). Queue holds NEXT pieces.
    spawn() {
      while (this.queue.length < 4) this.queue.push(this.draw());
      const id = this.queue.shift();
      const shape = WEAPONS[id].shape.map(p => p.slice());
      this.queue.push(this.draw());
      const w = 1 + Math.max(...shape.map(p => p[0]));
      const h = 1 + Math.max(...shape.map(p => p[1]));
      this.piece = { id, shape, x: Math.floor((this.width - w) / 2), y: this.height - h };
      this.fallClock = 0;
      if (!this.valid(this.piece)) {
        this.status = 'lost';
        this.emit('lost', { reason: 'spawn' });
      }
    }

    valid(p) {
      return p.shape.every(([dx, dy]) => {
        const x = p.x + dx, y = p.y + dy;
        return x >= 0 && x < this.width && y >= 0 && y < this.height && this.board[y][x] === -1;
      });
    }

    move(dx, dy = 0) {
      if (this.status !== 'playing') return false;
      const p = { ...this.piece, x: this.piece.x + dx, y: this.piece.y + dy };
      if (!this.valid(p)) return false;
      this.piece = p;
      return true;
    }

    // Wall kicks identical to A.
    turn() {
      if (this.status !== 'playing') return false;
      const shape = rotate(this.piece.shape);
      for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, 1], [0, -1]]) {
        const p = { ...this.piece, shape, x: this.piece.x + dx, y: this.piece.y + dy };
        if (this.valid(p)) {
          this.piece = p;
          this.emit('rotate');
          return true;
        }
      }
      return false;
    }

    ghost() {
      const p = { ...this.piece };
      while (this.valid({ ...p, y: p.y - 1 })) p.y--;
      return p;
    }

    step() {
      if (this.status !== 'playing') return;
      if (!this.move(0, -1)) this.lock();
    }

    /* No.001-D2 controls:
       sword top button (↑, hold) = soft drop (rises faster),
       sword hilt button (↓) = hard drop (rise to the ceiling and lock). */
    setSoftDrop(on) {
      this.softDrop = !!on && this.status === 'playing';
      return this.softDrop;
    }

    // Interval between automatic upward steps while the top button is held.
    get stepMs() {
      const base = this.speed;
      return this.softDrop ? Math.max(30, Math.round(base * 0.12)) : base;
    }

    // One accelerated step for a single tap / keyboard activation.
    softStep() {
      if (this.status !== 'playing') return false;
      const moved = this.move(0, -1);
      if (!moved) this.lock();
      return moved;
    }

    // Sword launch: rise to the ceiling and lock (A behaviour).
    launch() {
      if (this.status !== 'playing') return;
      this.softDrop = false;
      let n = 0;
      while (this.move(0, -1)) n++;
      this.score += n * 2;
      this.lock();
    }

    /* No.001-D3: a 4-line clear is the defensive resource. Two charges (small
       boss) block the next attack; four also heal one heart. Other clear sizes
       do not charge the shield. */
    registerClear(n) {
      if (this.status !== 'playing') return;
      if (n !== QUAD_LINES) return;
      this.quads++;
      if (this.quads === this.guardAt) this.emit('guardReady', { quads: this.quads, guardAt: this.guardAt });
      if (this.quads >= this.healAt && !this.recoveryGranted) {
        this.recoveryGranted = true;
        const before = this.playerHP;
        this.playerHP = Math.min(PLAYER_MAX_HP, this.playerHP + 1);
        const amount = this.playerHP - before;
        this.lastHeal = { amount, hp: this.playerHP, quads: this.quads };
        this.emit('heal', { amount, hp: this.playerHP, max: PLAYER_MAX_HP, quads: this.quads });
      }
    }

    lock() {
      if (this.status !== 'playing' || !this.valid(this.piece)) return;
      for (const [dx, dy] of this.piece.shape) this.board[this.piece.y + dy][this.piece.x + dx] = this.piece.id;
      this.emit('lock');

      // Collect full rows and every cell (coords + weapon id) BEFORE removal.
      const rows = [], cells = [];
      const counts = Array(WEAPONS.length).fill(0);
      for (let y = 0; y < this.height; y++) {
        const row = this.board[y];
        if (row.every(v => v >= 0)) {
          rows.push(y);
          for (let x = 0; x < this.width; x++) {
            if (row[x] < WEAPONS.length) cells.push({ x, y, id: row[x] });
            if (row[x] < WEAPONS.length) counts[row[x]]++;
          }
        }
      }
      const n = rows.length;
      if (!n) { this.combo = 0; if (this.status === 'playing') this.spawn(); return; }

      this.combo++;
      this.lines += n;
      const weaponId = dominantWeapon(counts);
      const weapon = WEAPONS[weaponId];
      const special = n >= 4;
      const comboAtClear = this.combo;

      // Forge event: animation layer receives the board state before it changes.
      this.emit('clear', { rows, cells, n, weapon: weaponId, special, combo: comboAtClear });

      // Remove cleared rows and pull the rest upward (A behaviour).
      const cleared = new Set(rows);
      const kept = this.board.filter((_, y) => !cleared.has(y));
      this.board = kept.concat(Array.from({ length: n }, () => Array(this.width).fill(-1)));

      const { total, hammerUsed } = computeAttack({
        weapon, lines: n, combo: comboAtClear, hammerReady: this.buffs.hammer > 0
      });
      if (hammerUsed) {
        this.buffs.hammer = 0;
        this.emit('buff', { ...this.buffs, spent: 'hammer' });
      }
      const hits = weaponHits(weapon, total, special);
      this.score += total * 10;
      this.registerClear(n);
      const attack = this.hitBoss(total, {
        weapon: weaponId, n, combo: comboAtClear, rows, cells, special, hits,
        hammer: hammerUsed, fire: !!weapon.fire
      });
      // The weapon's own attack grants its one-shot buff for the NEXT attack.
      // Skipped when the boss changed (buffs are cleared on boss change).
      if (attack && this.status === 'playing' && attack.boss === this.bossIndex) this.grantBuff(weaponId);
      if (this.status === 'playing') this.spawn();
    }

    // One line attack -> one HP subtraction (visual hits never subtract twice).
    hitBoss(damage, details = {}) {
      if (this.status !== 'playing') return null;
      if (!(damage > 0)) return null;
      const seq = ++this.attackSeq;
      const targetBoss = this.bossIndex;
      this.bossHP = Math.max(0, this.bossHP - damage);
      const record = { type: 'attack', damage, boss: targetBoss, seq, ...details };
      this.lastAttack = record;
      this.emit('attack', record);
      if (this.bossHP === 0) {
        const defeated = targetBoss;
        const defeatedWave = this.wave;
        this.kills++;
        const bonus = D.killBonus(this.mode, defeatedWave);
        if (bonus) this.score += bonus;
        this.emit('defeat', { boss: defeated, seq, wave: defeatedWave, kills: this.kills, bonus });
        if (this.mode === 'story') {
          if (this.bossIndex === BOSSES.length - 1) {
            this.status = 'won';
            this.emit('won');
          } else {
            this.bossIndex++;
            this.bossHP = this.boss.hp;
            // No.001-D3: hearts carry over to the next stage, no free heal.
            this.attackClock = 0;
            this.resetGuardCharges();
            this.clearBuffs();          // buffs do not carry across bosses
            this.emit('nextBoss', { boss: this.bossIndex, wave: this.wave, kills: this.kills });
          }
        } else {
          // Endless / time attack: loop the three bosses and keep going.
          this.wave++;
          this.bossIndex = (this.bossIndex + 1) % BOSSES.length;
          this.bossDef = D.bossForWave(this.mode, this.wave, this.bossIndex);
          this.bossHP = this.bossDef.hp;
          this.playerHP = Math.min(PLAYER_MAX_HP, this.playerHP + (D.MODES[this.mode].healPerWave || 0));
          this.attackClock = 0;
          this.resetGuardCharges();
          this.clearBuffs();
          this.emit('nextBoss', {
            boss: this.bossIndex, wave: this.wave, kills: this.kills,
            hp: this.bossHP, damage: this.bossDef.damage, interval: this.bossDef.interval
          });
        }
      }
      return record;
    }

    resetGuardCharges() {
      this.quads = 0;
      this.recoveryGranted = false;
    }

    clearBuffs() {
      const had = this.buffs.hammer || this.buffs.shield;
      this.buffs = { hammer: 0, shield: 0 };
      if (had) this.emit('buff', { ...this.buffs, cleared: true });
    }

    // Weapon 1 (shield) sets the next-hit block only when it attacks.
    grantBuff(weaponId) {
      const w = WEAPONS[weaponId];
      if (!w || !w.buff) return;
      this.buffs[w.buff] = 1;      // no stacking: stays 1
      this.emit('buff', { ...this.buffs, granted: w.buff });
    }

    /* Boss attack (No.001-D3). The stored shield charges block it completely;
       otherwise one heart is lost. Charges reset for the next cycle. The
       aegis weapon buff (shield) also blocks one hit. */
    // Neutral garbage occupies empty mid-board cells; never overlaps the active piece.
    placeGarbage(count) {
      const occupied = new Set(this.piece ? this.piece.shape.map(([x,y]) => `${this.piece.x+x},${this.piece.y+y}`) : []);
      const options = [], out = [];
      for (let y = Math.ceil(this.height*.30); y < Math.floor(this.height*.70); y++)
        for (let x=0; x<this.width; x++)
          if (this.board[y][x] === -1 && !occupied.has(`${x},${y}`) && this.board[y].filter(v=>v===-1).length>1) options.push([x,y]);
      while (options.length && out.length<count) {
        const [x,y] = options.splice(Math.min(options.length-1,Math.floor(this.rng()*options.length)),1)[0];
        if (this.board[y].filter(v=>v===-1).length<=1) continue;
        this.board[y][x] = WEAPONS.length; out.push({x,y});
      }
      return out;
    }
    enemyAttack() {
      if (this.status !== 'playing') return;
      const boss = this.boss;
      const charged = this.guard;
      const shieldUsed = !charged && this.buffs.shield > 0;
      if (shieldUsed) this.buffs.shield = 0;
      const damage = (charged || shieldUsed) ? 0 : boss.damage;
      const quadsAtAttack = this.quads;
      this.attackClock = 0;
      this.resetGuardCharges();
      this.playerHP = Math.max(0, this.playerHP - damage);
      const garbage = damage > 0 && this.playerHP > 0 ? this.placeGarbage(boss.garbage || 0) : [];
      this.emit('enemy', {
        garbage,
        damage, guard: charged, aegis: shieldUsed, quads: quadsAtAttack,
        boss: boss.id, hp: this.playerHP, max: PLAYER_MAX_HP
      });
      if (shieldUsed) this.emit('buff', { ...this.buffs, spent: 'shield' });
      if (this.playerHP === 0) {
        this.status = 'lost';
        this.emit('lost', { reason: 'hp' });
      }
    }

    tick(ms) {
      if (this.status !== 'playing') return;
      this.elapsed += ms;
      if (this.mode === 'timeattack') {
        this.timeLeft = Math.max(0, this.timeLeft - ms);
        if (this.timeLeft === 0) {
          this.status = 'timeup';
          this.emit('timeup', {
            score: this.score, kills: this.kills, wave: this.wave, lines: this.lines
          });
          return;
        }
      }
      this.attackClock += ms;
      if (this.attackClock >= this.boss.interval) this.enemyAttack();
      if (this.status !== 'playing') return;
      this.fallClock += ms;
      const stepMs = this.stepMs;
      while (this.fallClock >= stepMs && this.status === 'playing') {
        this.fallClock -= stepMs;
        this.step();
      }
    }

    // Compact HUD snapshot (used by app + browser tests).
    snapshot() {
      return {
        mode: this.mode, status: this.status, boss: this.bossIndex, bossName: this.boss.name, bossHP: this.bossHP,
        bossMax: this.boss.hp, playerHP: this.playerHP, maxHP: PLAYER_MAX_HP,
        score: this.score, lines: this.lines, combo: this.combo, buffs: { ...this.buffs },
        weapon: this.piece ? this.piece.id : -1, next: this.queue.slice(0, 3),
        guard: this.guard, guardAt: this.guardAt, healAt: this.healAt, quads: this.quads,
        attackSeq: this.attackSeq, wave: this.wave, kills: this.kills, timeLeft: this.timeLeft
      };
    }
  }

  const api = { Game, WEAPONS, BOSSES, MODES: D.MODES, PLAYER_MAX_HP, bossForWave: D.bossForWave, killBonus: D.killBonus, mergeRecord: D.mergeRecord, rotate, normalize, dominantWeapon, computeAttack };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Monblo = api;
})(globalThis);
