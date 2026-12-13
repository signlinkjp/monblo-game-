/* MONBLO!! No.001-B — weapon / boss definitions and combat rules.
   Shared by browser (globalThis.MonbloData) and node tests (module.exports).
   Shapes and ids follow No.001-A src/engine.js order; names/effects follow
   spec/01-weapons.md + spec/weapons.json (No.001-B adopted design). */
(function (root) {
  'use strict';

  const WEAPONS = [
    {
      id: 0, type: 'I', name: '蒼晶槍', nameEn: 'Azure Frost Spear', elementEn: 'Ice', roleEn: 'Pierce', element: '氷', role: '貫通', special: '氷晶貫通槍', specialEn: 'Glacial Piercer',
      color: '#54c9e5', core: '#0d3b52', edge: '#e8fbff', glyph: 'spear',
      shape: [[0, 0], [1, 0], [2, 0], [3, 0]],
      mult: 1.10, hits: 'pierce',
      desc: '貫通・攻撃+10%'
    },
    {
      id: 1, type: 'O', name: '黄金守護盾', nameEn: 'Golden Aegis', elementEn: 'Light', roleEn: 'Guard / Reflect', element: '光', role: '防御・反射', special: '聖光反射陣', specialEn: 'Aegis Radiance',
      color: '#c9a35a', core: '#3a2b12', edge: '#fff1c9', glyph: 'shield',
      shape: [[0, 0], [1, 0], [0, 1], [1, 1]],
      mult: 0.75, hits: 'single', buff: 'shield',
      desc: '攻撃75%・次の被攻撃30%軽減(1回)'
    },
    {
      id: 2, type: 'T', name: '紫鋼戦槌', nameEn: 'Violet Steel Maul', elementEn: 'Earth', roleEn: 'Armour Break', element: '土', role: '装甲破壊', special: '大地粉砕撃', specialEn: 'Tectonic Crush',
      color: '#a98ad2', core: '#2c2140', edge: '#efe2ff', glyph: 'hammer',
      shape: [[0, 0], [1, 0], [2, 0], [1, 1]],
      mult: 1.00, hits: 'single', buff: 'hammer',
      desc: '攻撃・次のライン攻撃+15%(1回)'
    },
    {
      id: 3, type: 'L', name: '紅蓮戦斧', nameEn: 'Crimson War Axe', elementEn: 'Flame', roleEn: 'Heavy Strike', element: '炎', role: '重量攻撃', special: '紅蓮爆砕斬', specialEn: 'Crimson Detonation',
      color: '#d86d42', core: '#3d170e', edge: '#ffe0c4', glyph: 'axe',
      shape: [[0, 0], [0, 1], [0, 2], [1, 2]],
      mult: 1.15, hits: 'single', fire: true,
      desc: '攻撃+15%（炎の追加打撃表示）'
    },
    {
      id: 4, type: 'J', name: '疾風ブーメラン', nameEn: 'Gale Boomerang', elementEn: 'Wind', roleEn: 'Round Trip', element: '風', role: '往復攻撃', special: '疾風双翼刃', specialEn: 'Gale Twin Wings',
      color: '#b6d6db', core: '#20383d', edge: '#f2ffff', glyph: 'boomerang',
      shape: [[1, 0], [1, 1], [0, 2], [1, 2]],
      mult: 1.00, hits: 'boomerang', split: [0.6, 0.4],
      desc: '攻撃を60%+40%の2ヒットに分割'
    },
    {
      id: 5, type: 'S', name: '翡翠魔弓', nameEn: 'Jade Arc Bow', elementEn: 'Wood', roleEn: 'Ranged', element: '樹', role: '遠距離・弱点攻撃', special: '翡翠流星矢', specialEn: 'Jade Meteor Volley',
      color: '#47b88d', core: '#0f3a2c', edge: '#dcfff2', glyph: 'bow',
      shape: [[1, 0], [2, 0], [0, 1], [1, 1]],
      mult: 1.10, hits: 'arrow', split: [1 / 3, 1 / 3, 1 / 3],
      desc: '攻撃+10%・光の照準から矢を発射'
    },
    {
      id: 6, type: 'Z', name: '雷鳴魔剣', nameEn: 'Thunder Blade', elementEn: 'Thunder', roleEn: 'Multi Slash', element: '雷', role: '連続斬撃', special: '雷神天昇斬', specialEn: 'Thunder God Rising',
      color: '#dfc55e', core: '#3b3208', edge: '#fffbd8', glyph: 'sword',
      shape: [[0, 0], [1, 0], [1, 1], [2, 1]],
      mult: 1.05, hits: 'slash', split: [0.6, 0.4],
      desc: '攻撃+5%・2斬撃に分割'
    }
  ];

  const BOSSES = [
    {
      id: 0, name: '氷牙獣', nameEn: 'Frostfang Beast', rank: '小ボス', rankEn: 'MINI BOSS', hp: 100, interval: 10500, damage: 12,
      asset: 'ice', element: '氷',
      palette: { rim: '#9fe9ff', emissive: '#2fb8ff', hit: '#e6fbff', aura: 'rgba(70,190,255,0.55)' },
      mouth: [0.52, 0.47], aura: 'ice'
    },
    {
      id: 1, name: '溶岩巨人', nameEn: 'Magma Colossus', rank: '中ボス', rankEn: 'MID BOSS', hp: 210, interval: 8500, damage: 18,
      asset: 'lava', element: '土',
      palette: { rim: '#ffcf8a', emissive: '#ff6a1f', hit: '#fff0d6', aura: 'rgba(255,120,40,0.55)' },
      mouth: [0.5, 0.42], aura: 'lava'
    },
    {
      id: 2, name: '紅蓮竜王', nameEn: 'Crimson Dragon King', rank: '大ボス', rankEn: 'GREAT BOSS', hp: 360, interval: 7000, damage: 23,
      asset: 'dragon', element: '炎',
      palette: { rim: '#ffb9a8', emissive: '#ff3f3f', hit: '#fff1ee', aura: 'rgba(255,70,60,0.55)' },
      mouth: [0.55, 0.4], aura: 'flame'
    }
  ];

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
    WEAPONS, BOSSES, DAMAGE, EXTRA_ROW, COMBO_STEP, COMBO_MAX,
    PERFECT_GUARD_MS, GUARD_HOLD_MS, PERFECT_COUNTER, HAMMER_BOOST, SHIELD_REDUCE,
    SHIELD_GUARD_DAMAGE,
    normalize, rotate, cellsOf, baseDamage, splitDamage, dominantWeapon, weaponHits, computeAttack
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MonbloData = api;
})(globalThis);
