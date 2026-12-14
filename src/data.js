/* MONBLO!! No.001-B — weapon / boss definitions and combat rules.
   Shared by browser (globalThis.MonbloData) and node tests (module.exports).
   Shapes and ids follow No.001-A src/engine.js order; names/effects follow
   spec/01-weapons.md + spec/weapons.json (No.001-B adopted design). */
(function (root) {
  'use strict';

  const WEAPONS = [
    {
      id: 0, type: 'I', name: '蒼晶槍', nameEn: 'Azure Frost Spear', elementEn: 'Ice', roleEn: 'Pierce', element: '氷', role: '貫通', attack: 'アイスランス', attackEn: 'Ice Lance', special: 'フロストピアス', specialEn: 'Frost Pierce',
      color: '#54c9e5', core: '#0d3b52', edge: '#e8fbff', glyph: 'spear',
      shape: [[0, 0], [1, 0], [2, 0], [3, 0]],
      mult: 1.10, hits: 'pierce',
      desc: '貫通・攻撃+10%'
    },
    {
      id: 1, type: 'O', name: '黄金守護盾', nameEn: 'Golden Aegis', elementEn: 'Light', roleEn: 'Light strike', element: '光', role: '光属性攻撃', attack: 'ライトバッシュ', attackEn: 'Light Bash', special: 'ホーリーバースト', specialEn: 'Holy Burst',
      color: '#c9a35a', core: '#3a2b12', edge: '#fff1c9', glyph: 'shield',
      shape: [[0, 0], [1, 0], [0, 1], [1, 1]],
      mult: 0.75, hits: 'single',
      desc: '攻撃75%・防御は4ライン同時消し共通'
    },
    {
      id: 2, type: 'T', name: '紫鋼戦槌', nameEn: 'Violet Steel Maul', elementEn: 'Earth', roleEn: 'Armour Break', element: '土', role: '装甲破壊', attack: 'ロックスマッシュ', attackEn: 'Rock Smash', special: 'アースクラッシュ', specialEn: 'Earth Crush',
      color: '#a98ad2', core: '#2c2140', edge: '#efe2ff', glyph: 'hammer',
      shape: [[0, 0], [1, 0], [2, 0], [1, 1]],
      mult: 1.00, hits: 'single', buff: 'hammer',
      desc: '攻撃・次のライン攻撃+15%(1回)'
    },
    {
      id: 3, type: 'L', name: '紅蓮戦斧', nameEn: 'Crimson War Axe', elementEn: 'Flame', roleEn: 'Heavy Strike', element: '炎', role: '重量攻撃', attack: 'フレイムアックス', attackEn: 'Flame Axe', special: 'ファイアブレイク', specialEn: 'Fire Break',
      color: '#d86d42', core: '#3d170e', edge: '#ffe0c4', glyph: 'axe',
      shape: [[0, 0], [0, 1], [0, 2], [1, 2]],
      mult: 1.15, hits: 'single', fire: true,
      desc: '攻撃+15%（炎の追加打撃表示）'
    },
    {
      id: 4, type: 'J', name: '疾風ブーメラン', nameEn: 'Gale Boomerang', elementEn: 'Wind', roleEn: 'Round Trip', element: '風', role: '往復攻撃', attack: 'ウィンドカッター', attackEn: 'Wind Cutter', special: 'ゲイルツイン', specialEn: 'Gale Twin',
      color: '#b6d6db', core: '#20383d', edge: '#f2ffff', glyph: 'boomerang',
      shape: [[1, 0], [1, 1], [0, 2], [1, 2]],
      mult: 1.00, hits: 'boomerang', split: [0.6, 0.4],
      desc: '攻撃を60%+40%の2ヒットに分割'
    },
    {
      id: 5, type: 'S', name: '翡翠魔弓', nameEn: 'Jade Arc Bow', elementEn: 'Wood', roleEn: 'Ranged', element: '樹', role: '遠距離・弱点攻撃', attack: 'ジェイドアロー', attackEn: 'Jade Arrow', special: 'メテオアロー', specialEn: 'Meteor Arrow',
      color: '#47b88d', core: '#0f3a2c', edge: '#dcfff2', glyph: 'bow',
      shape: [[1, 0], [2, 0], [0, 1], [1, 1]],
      mult: 1.10, hits: 'arrow', split: [1 / 3, 1 / 3, 1 / 3],
      desc: '攻撃+10%・光の照準から矢を発射'
    },
    {
      id: 6, type: 'Z', name: '雷鳴魔剣', nameEn: 'Thunder Blade', elementEn: 'Thunder', roleEn: 'Multi Slash', element: '雷', role: '連続斬撃', attack: 'サンダースラッシュ', attackEn: 'Thunder Slash', special: 'ボルトストライク', specialEn: 'Bolt Strike',
      color: '#dfc55e', core: '#3b3208', edge: '#fffbd8', glyph: 'sword',
      shape: [[0, 0], [1, 0], [1, 1], [2, 1]],
      mult: 1.05, hits: 'slash', split: [0.6, 0.4],
      desc: '攻撃+5%・2斬撃に分割'
    }
  ];

  /* No.001-D3 battle design: the player has 5 hearts, a boss hit takes 1, and
     the defence comes from skill — every 4-line clear adds a shield charge
     (guardAt of them block the next attack completely) and enough charges also
     heal one heart (healAt). Boss HP / interval / guard / heal values are the
     No.001-D3 specification (temporary balance, see README). */
  const PLAYER_MAX_HP = 5;
  const BOSSES = [
    {
      id: 0, name: 'フロスト', nameEn: 'Frost', rank: '小ボス', rankEn: 'MINI BOSS',
      hp: 1000, interval: 50000, damage: 1, guardAt: 1, healAt: 2, garbage: 0,
      asset: 'ice', element: '氷',
      palette: { rim: '#9fe9ff', emissive: '#2fb8ff', hit: '#e6fbff', aura: 'rgba(70,190,255,0.55)' },
      mouth: [0.52, 0.47], aura: 'ice'
    },
    {
      id: 1, name: 'マグマ', nameEn: 'Magma', rank: '中ボス', rankEn: 'MID BOSS',
      hp: 1800, interval: 40000, damage: 1, guardAt: 1, healAt: 2, garbage: 1,
      asset: 'lava', element: '土',
      palette: { rim: '#ffcf8a', emissive: '#ff6a1f', hit: '#fff0d6', aura: 'rgba(255,120,40,0.55)' },
      mouth: [0.5, 0.42], aura: 'lava'
    },
    {
      id: 2, name: 'ドラゴ', nameEn: 'Drago', rank: '大ボス', rankEn: 'GREAT BOSS',
      hp: 2800, interval: 30000, damage: 1, guardAt: 1, healAt: 2, garbage: 1,
      asset: 'dragon', element: '炎',
      palette: { rim: '#ffb9a8', emissive: '#ff3f3f', hit: '#fff1ee', aura: 'rgba(255,70,60,0.55)' },
      mouth: [0.55, 0.4], aura: 'flame'
    }
  ];

  // No.001-C game modes. Story is the No.001-B three-boss run. Endless loops the
  // three bosses and strengthens the next one after every kill. Time attack runs
  // a 120 s countdown and counts how many bosses you fell. Both are Pro content.
  /* No.001-D3 keeps the two Pro modes. Hearts are 5, so a "heal" is 1 heart:
     story carries the remaining hearts to the next boss (D3 rule), while the
     looping modes give one heart back per kill. Time attack shortens the boss
     HP so a 120 s run can still fell one or two of the D3 bosses. */
  const MODES = {
    story: { id: 'story', pro: false, healPerWave: 0, killBonus: 0 },
    endless: {
      id: 'endless', pro: true, healPerWave: 1, killBonusBase: 250, killBonusPerWave: 50,
      hpGrowth: 0.15, damageGrowth: 0.10, damageMax: 3, intervalShrink: 900, intervalMin: 12000, hpMul: 1
    },
    timeattack: {
      id: 'timeattack', pro: true, healPerWave: 1, killBonus: 300,
      timeLimitMs: 120000, hpMul: 0.3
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
  const HAMMER_BOOST = 0.15;
  const DROP_DEBOUNCE_MS = 300;   // No.001-D3: repeat taps on the hilt are ignored
  const QUAD_LINES = 4;           // "4ライン同時消し" is what charges the shield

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
    PLAYER_MAX_HP, HAMMER_BOOST, DROP_DEBOUNCE_MS, QUAD_LINES, EMPTY_RECORD,
    normalize, rotate, cellsOf, baseDamage, splitDamage, dominantWeapon, weaponHits, computeAttack,
    isMode, modeNeedsPro, canStartMode, bossForWave, killBonus, mergeRecord
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MonbloData = api;
})(globalThis);
