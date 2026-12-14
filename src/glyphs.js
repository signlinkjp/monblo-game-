/* MONBLO!! No.001-B — weapon glyphs. The same paths feed the WebGL crest atlas,
   the Canvas 2D fallback, the NEXT previews and the HUD, so a weapon always reads
   the same. Shapes are drawn in a 24x24 box; colour is applied by the caller. */
(function (root) {
  'use strict';
  const P = (s) => new Path2D(s);

  // Each entry: outline path (filled with the weapon colour) + detail strokes.
  const GLYPHS = [
    { // 0 蒼晶槍 spear
      fill: 'M12 1.6 15.6 8.2 12.9 10.4 12.9 21.6 11.1 21.6 11.1 10.4 8.4 8.2Z',
      detail: 'M11.1 8.9 8.2 11.2 11.1 12.8M12.9 8.9 15.8 11.2 12.9 12.8M11.6 14.2H12.4M11.6 17.4H12.4'
    },
    { // 1 黄金守護盾 shield
      fill: 'M12 2 20.4 5.2 20.4 11.6C20.4 16.9 16.4 20.9 12 22.6 7.6 20.9 3.6 16.9 3.6 11.6L3.6 5.2Z',
      detail: 'M12 5.2 17.6 7.3 17.6 11.7C17.6 15.3 15.2 18.1 12 19.5 8.8 18.1 6.4 15.3 6.4 11.7L6.4 7.3Z M12 6.6V18 M8 11.4H16'
    },
    { // 2 紫鋼戦槌 hammer
      fill: 'M3.4 3.2H20.6L18.8 9.4H5.2Z M10.4 9.4H13.6V21.8H10.4Z',
      detail: 'M5.6 5.4H18.4 M6.2 7.4H17.8 M10.4 12.2H13.6'
    },
    { // 3 紅蓮戦斧 axe
      fill: 'M10.3 3.4H13.7V21.8H10.3Z M13.7 4.6C19.4 4.6 22 7.4 22 10.6 22 13.6 19.2 15.4 13.7 14.6Z',
      detail: 'M13.7 7 19.4 8.2 M13.7 10.4 19.8 10.6 M10.3 15.6H13.7'
    },
    { // 4 疾風ブーメラン boomerang
      fill: 'M3.6 5.2 10.2 7.2 11.2 13.4 20.4 7.6 21.2 11.6 11.6 19.8 9.2 12.4 4.4 9.2Z',
      detail: 'M6.4 6.6 9.6 8.4 M17.6 10.4 19.6 9.6'
    },
    { // 5 翡翠魔弓 bow
      fill: 'M8.2 2.6C17.6 6.2 17.6 17.8 8.2 21.4L9.4 19.2C16.2 15.9 16.2 8.1 9.4 4.8Z M10.6 11.2H20.4L18.2 9.2H21.6V13.2H18.2L20.4 11.2H10.6Z',
      detail: 'M8.2 2.6 8.2 21.4 M10.8 11.2H19 M12.6 9.6H13.4M12.6 12.8H13.4'
    },
    { // 6 雷鳴魔剣 sword
      fill: 'M12 1.6 14.6 7.2 13.2 15.4 12 17 10.8 15.4 9.4 7.2Z M7.2 16.4H16.8V18.6H7.2Z M10.9 18.6H13.1V22.4H10.9Z',
      detail: 'M12 3.4 13.4 8 12.2 13.6 M8.4 17.5H15.6'
    },
    { // 7 お邪魔ブロック garbage (No.001-D6): a cracked cross, never a weapon
      fill: 'M4.6 2.8 8.8 2.8 12 7.6 15.2 2.8 19.4 2.8 13.8 12 19.4 21.2 15.2 21.2 12 16.4 8.8 21.2 4.6 21.2 10.2 12Z',
      detail: 'M6.6 5.4 9.4 8.2 M17.4 5.4 14.6 8.2 M6.6 18.6 9.4 15.8 M17.4 18.6 14.6 15.8'
    }
  ];

  function drawPath(ctx, id, { fill, stroke, lineWidth = 1.2, detail = true } = {}) {
    const g = GLYPHS[id];
    if (!g) return;
    ctx.save();
    if (fill) { ctx.fillStyle = fill; ctx.fill(P(g.fill)); }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = 'round';
      ctx.stroke(P(g.fill));
    }
    if (detail) {
      ctx.strokeStyle = stroke || fill || '#fff';
      ctx.globalAlpha = (ctx.globalAlpha || 1) * 0.85;
      ctx.lineWidth = Math.max(0.7, lineWidth * 0.62);
      ctx.stroke(P(g.detail));
    }
    ctx.restore();
  }

  // Atlas used by the board shader: 7 tiles of 64px, white glyph + soft outline.
  function makeAtlas(tile = 64) {
    const c = document.createElement('canvas');
    c.width = tile * GLYPHS.length; c.height = tile;
    const ctx = c.getContext('2d');
    for (let i = 0; i < GLYPHS.length; i++) {
      const x = i * tile, s = tile / 24;
      ctx.save();
      ctx.translate(x + tile * 0.20, tile * 0.20);
      ctx.scale(s * 0.60, s * 0.60);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.fill(P(GLYPHS[i].fill));
      ctx.stroke(P(GLYPHS[i].fill));
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.1;
      ctx.stroke(P(GLYPHS[i].detail));
      ctx.restore();
    }
    return c;
  }

  root.MonbloGlyph = { GLYPHS, drawPath, makeAtlas, count: GLYPHS.length };
})(globalThis);
