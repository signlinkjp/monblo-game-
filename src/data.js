/* MONBLO!! No.001-B — weapon / boss definitions and combat rules.
   Shared by browser (globalThis.MonbloData) and node tests (module.exports).
   Shapes and ids follow No.001-A src/engine.js order; names/effects follow
   spec/01-weapons.md + spec/weapons.json (No.001-B adopted design). */
(function (root) {
  'use strict';

  const WEAPONS = [
    {
      id: 0, type: 'I', name: 'アズールフロストスピア', nameEn: 'Azure Frost Spear', elementEn: 'Ice', roleEn: 'Pierce', element: 'アイス', role: 'ピアース', special: 'グレイシャルピアサー', specialEn: 'Glacial Piercer',
      color: '#54c9e5', core: '#0d3b52', edge: '#e8fbff', glyph: 'spear',
      shape: [[0, 0], [1, 0], [2, 0], [3, 0]],
      mult: 1.10, hits: 'pierce',
      desc: '貫通・攻撃+10%'
    },
    {
      id: 1, type: 'O', name: 'ゴールデンイージス', nameEn: 'Golden Aegis', elementEn: 'Light', roleEn: 'Guard / Reflect', element: 'ライト', role: 'ガード・リフレクト', special: 'イージスレディアンス', specialEn: 'Aegis Radiance',
      color: '#c9a35a', core: '#3a2b12', edge: '#fff1c9', glyph: 'shield',
      shape: [[0, 0], [1, 0], [0, 1], [1, 1]],
      mult: 0.75, hits: 'single', buff: 'shield',
      desc: '攻撃75%・次の被攻撃30%軽減(1回)'
    },
    {
      id: 2, type: 'T', name: 'ヴァイオレットスチールモール', nameEn: 'Violet Steel Maul', elementEn: 'Earth', roleEn: 'Armour Break', element: 'アース', role: 'アーマーブレイク', special: 'テクトニッククラッシュ', specialEn: 'Tectonic Crush',
      color: '#a98ad2', core: '#2c2140', edge: '#efe2ff', glyph: 'hammer',
      shape: [[0, 0], [1, 0], [2, 0], [1, 1]],
      mult: 1.00, hits: 'single', buff: 'hammer',
      desc: '攻撃・次のライン攻撃+15%(1回)'
    },
    {
      id: 3, type: 'L', name: 'クリムゾンウォーアックス', nameEn: 'Crimson War Axe', elementEn: 'Flame', roleEn: 'Heavy Strike', element: 'フレイム', role: 'ヘビーストライク', special: 'クリムゾンデトネーション', specialEn: 'Crimson Detonation',
      color: '#d86d42', core: '#3d170e', edge: '#ffe0c4', glyph: 'axe',
      shape: [[0, 0], [0, 1], [0, 2], [1, 2]],
      mult: 1.15, hits: 'single', fire: true,
      desc: '攻撃+15%（炎の追加打撃表示）'
    },
    {
      id: 4, type: 'J', name: 'ゲイルブーメラン', nameEn: 'Gale Boomerang', elementEn: 'Wind', roleEn: 'Round Trip', element: 'ウィンド', role: 'ラウンドトリップ', special: 'ゲイルツインウィングス', specialEn: 'Gale Twin Wings',
      color: '#b6d6db', core: '#20383d', edge: '#f2ffff', glyph: 'boomerang',
      shape: [[1, 0], [1, 1], [0, 2], [1, 2]],
      mult: 1.00, hits: 'boomerang', split: [0.6, 0.4],
      desc: '攻撃を60%+40%の2ヒットに分割'
    },
    {
      id: 5, type: 'S', name: 'ジェイドアークボウ', nameEn: 'Jade Arc Bow', elementEn: 'Wood', roleEn: 'Ranged', element: 'ウッド', role: 'レンジド', special: 'ジェイドメテオボレー', specialEn: 'Jade Meteor Volley',
      color: '#47b88d', core: '#0f3a2c', edge: '#dcfff2', glyph: 'bow',
      shape: [[1, 0], [2, 0], [0, 1], [1, 1]],
      mult: 1.10, hits: 'arrow', split: [1 / 3, 1 / 3, 1 / 3],
      desc: '攻撃+10%・光の照準から矢を発射'
    },
    {
      id: 6, type: 'Z', name: 'サンダーブレイド', nameEn: 'Thunder Blade', elementEn: 'Thunder', roleEn: 'Multi Slash', element: 'サンダー', role: 'マルチスラッシュ', special: 'サンダーゴッドライジング', specialEn: 'Thunder God Rising',
      color: '#dfc55e', core: '#3b3208', edge: '#fffbd8', glyph: 'sword',
      shape: [[0, 0], [1, 0], [1, 1], [2, 1]],
      mult: 1.05, hits: 'slash', split: [0.6, 0.4],
      desc: '攻撃+5%・2斬撃に分割'
    }
  ];

  const BOSSES = [
    {
      id: 0, name: 'フロストファングビースト', nameEn: 'Frostfang Beast', rank: 'ミニボス', rankEn: 'MINI BOSS', hp: 100, interval: 10500, damage: 12,
      asset: 'ice', element: 'アイス',
      palette: { rim: '#9fe9ff', emissive: '#2fb8ff', hit: '#e6fbff', aura: 'rgba(70,190,255,0.55)' },
      mouth: [0.52, 0.47], aura: 'ice'
    },
    {
      id: 1, name: 'マグマコロッサス', nameEn: 'Magma Colossus', rank: 'ミドルボス', rankEn: 'MID BOSS', hp: 210, interval: 8500, damage: 18,
      asset: 'lava', element: 'アース',
      palette: { rim: '#ffcf8a', emissive: '#ff6a1f', hit: '#fff0d6', aura: 'rgba(255,120,40,0.55)' },
      mouth: [0.5, 0.42], aura: 'lava'
    },
    {
      id: 2, name: 'クリムゾンドラゴンキング', nameEn: 'Crimson Dragon King', rank: 'グレートボス', rankEn: 'GREAT BOSS', hp: 360, interval: 7000, damage: 23,
      asset: 'dragon', element: 'フレイム',
      palette: { rim: '#ffb9a8', emissive: '#ff3f3f', hit: '#fff1ee', aura: 'rgba(255,70,60,0.55)' },
      mouth: [0.55, 0.4], aura: 'flame'
    }
  ];

  // No.001-C game modes. Story is the No.001-B three-boss run. Endless loops the
  // three bosses and strengthens the next one after every kill. Time attack runs
  // a 120 s countdown and counts how many bosses you fell. Both are Pro content.
  const MODES = {
    story: { id: 'story', pro: false, healPerWave: 20, killBonus: 0 },
    endless: {
      id: 'endless', pro: true, healPerWave: 15, killBonusBase: 250, killBonusPerWave: 50,
      hpGrowth: 0.15, damageGrowth: 0.06, damageMax: 40, intervalShrink: 320, intervalMin: 4200, hpMul: 1
    },
    timeattack: {
      id: 'timeattack', pro: true, healPerWave: 10, killBonus: 300,
      timeLimitMs: 120000, hpMul: 0.7
    }
  };

  const isMode = (m) => Object.prototype.hasOwnProperty.call(MODES, m);
  const modeNeedsPro = (m) => !!(MODES[m] && MODES[m].pro);
  const canStartMode = (m, pro) => isMode(m) && (pro || !modeNeedsPro(m));

  // Boss for a wave: the three bosses repeat in order (ice -> lava -> dragon).
  // Endless scales HP / damage / attack interval with the wave; time attack
  // shortens HP so more bosses can be felled inside the countdown.
  function bossForWave(mode, wave, index) {
    const base = BOSSES[((index % BOSSES.length) + BOSSES.length) % BOSSES.length];
    const w = Math.max(1, Math.floor(wave) || 1);
    if (mode === 'endless') {
      const steps = w - 1;
      const cfg = MODES.endless;
      return {
        ...base,
        hp: Math.round(base.hp * (1 + cfg.hpGrowth * steps)),
        damage: Math.min(cfg.damageMax, Math.round(base.damage * (1 + cfg.damageGrowth * steps))),
        interval: Math.max(cfg.intervalMin, base.interval - cfg.intervalShrink * steps)
      };
    }
    if (mode === 'timeattack') {
      const hp = Math.max(1, Math.round(base.hp * MODES.timeattack.hpMul));
      return { ...base, hp };
    }
    return base;
  }

  // Kill bonus added to the score when a boss falls (0 for the story run).
  function killBonus(mode, wave) {
    const cfg = MODES[mode];
    if (!cfg) return 0;
    if (mode === 'endless') return cfg.killBonusBase + cfg.killBonusPerWave * Math.max(0, Math.floor(wave) - 1);
    return cfg.killBonus || 0;
  }

  // High-score record: keep the best of each field, so a lower score with a
  // longer run still updates the wave / kill fields independently.
  const EMPTY_RECORD = { score: 0, kills: 0, wave: 0, lines: 0 };
  function mergeRecord(prev, run) {
    const base = prev && typeof prev === 'object' ? prev : {};
    const out = {
      score: Math.max(0, Number(base.score) || 0),
      kills: Math.max(0, Number(base.kills) || 0),
      wave: Math.max(0, Number(base.wave) || 0),
      lines: Math.max(0, Number(base.lines) || 0)
    };
    const r = run || {};
    let improved = false;
    for (const k of ['score', 'kills', 'wave', 'lines']) {
      const v = Math.max(0, Number(r[k]) || 0);
      if (v > out[k]) { out[k] = v; improved = true; }
    }
    return { record: out, improved };
  }

  const DAMAGE = [0, 18, 48, 95, 170];
  const EXTRA_ROW = 70;
  const COMBO_STEP = 0.2;
  const COMBO_MAX = 1.0;        // +100%
  const PERFECT_GUARD_MS = 520;
  const GUARD_HOLD_MS = 180;
  const PERFECT_COUNTER = 12;
  const HAMMER_BOOST = 0.15;
  const SHIELD_REDUCE = 0.30;
  const SHIELD_GUARD_DAMAGE = 0.25; // guarded (non-perfect) damage ratio, A baseline

  const normalize = (s) => {
    const x = Math.min(...s.map(p => p[0])), y = Math.min(...s.map(p => p[1]));
    return s.map(p => [p[0] - x, p[1] - y]);
  };
  const rotate = (s) => normalize(s.map(([x, y]) => [-y, x]));
  const cellsOf = (shape) => shape.map(p => p.join(','));

  // Base damage for a clear, before weapon multiplier and hammer boost.
  function baseDamage(lines, combo) {
    const n = Math.max(0, Math.min(lines, 4));
    const extra = Math.max(0, lines - 4) * EXTRA_ROW;
    const comboMul = 1 + Math.min(COMBO_MAX / COMBO_STEP, Math.max(1, combo) - 1) * COMBO_STEP;
    return (DAMAGE[n] + extra) * comboMul;
  }

  // Integer split whose parts add up to the rounded total exactly.
  function splitDamage(total, ratios) {
    if (!ratios || ratios.length < 2) return [total];
    const out = [];
    let used = 0;
    for (let i = 0; i < ratios.length - 1; i++) {
      const part = Math.round(total * ratios[i]);
      out.push(part);
      used += part;
    }
    out.push(total - used);
    return out;
  }

  // Dominant weapon of a cleared set: most cells; tie -> lowest id (A behaviour).
  function dominantWeapon(counts) {
    let best = 0;
    for (let i = 1; i < counts.length; i++) if (counts[i] > counts[best]) best = i;
    return best;
  }

  function weaponHits(weapon, total, special) {
    if (weapon.hits === 'boomerang') return splitDamage(total, weapon.split);        // out 60 / return 40
    if (weapon.hits === 'arrow') return special ? splitDamage(total, weapon.split) : [total];
    if (weapon.hits === 'slash') return splitDamage(total, weapon.split);            // 2 cuts
    return [total];
  }

  // Damage of one line attack. Pure: buffs are passed in, the caller consumes them.
  function computeAttack({ weapon, lines, combo, hammerReady }) {
    const raw = baseDamage(lines, combo);
    const boosted = hammerReady ? raw * (1 + HAMMER_BOOST) : raw;
    const total = Math.max(1, Math.round(boosted * weapon.mult));
    return { base: raw, total, hammerUsed: !!hammerReady };
  }

  const api = {
    WEAPONS, BOSSES, MODES, DAMAGE, EXTRA_ROW, COMBO_STEP, COMBO_MAX,
    PERFECT_GUARD_MS, GUARD_HOLD_MS, PERFECT_COUNTER, HAMMER_BOOST, SHIELD_REDUCE,
    SHIELD_GUARD_DAMAGE, EMPTY_RECORD,
    normalize, rotate, cellsOf, baseDamage, splitDamage, dominantWeapon, weaponHits, computeAttack,
    isMode, modeNeedsPro, canStartMode, bossForWave, killBonus, mergeRecord
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MonbloData = api;
})(globalThis);
