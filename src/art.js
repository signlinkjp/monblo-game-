/* MONBLO!! No.001-B — original weapon artwork, generated with Canvas 2D so the
   same source feeds the GPU sprite textures, the Canvas 2D fallback and the
   handoff previews. No third-party art: every path is defined here.
   Style: metallic gradients + specular streaks + faceted gems + magic glow. */
(function (root) {
  'use strict';
  const D = root.MonbloData;
  const W = 200, H = 300;
  const cache = new Map();

  function linear(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([p, c]) => g.addColorStop(p, c));
    return g;
  }
  function radial(ctx, x, y, r0, r1, stops) {
    const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
    stops.forEach(([p, c]) => g.addColorStop(p, c));
    return g;
  }
  function path(ctx, d) { return new Path2D(d); }
  function fillP(ctx, d, style) { ctx.fillStyle = style; ctx.fill(path(ctx, d)); }
  function strokeP(ctx, d, style, w, alpha = 1) {
    ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = style; ctx.lineWidth = w;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(path(ctx, d)); ctx.restore();
  }
  function glow(ctx, color, blur, fn) {
    ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = blur; fn(); ctx.restore();
  }
  // deterministic speckle so metal looks brushed, identical on every run
  function speckle(ctx, n, seed, area, color, size = 1) {
    let s = seed;
    const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
    ctx.save(); ctx.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const x = area[0] + rnd() * area[2], y = area[1] + rnd() * area[3];
      ctx.globalAlpha = 0.18 + rnd() * 0.35;
      ctx.fillRect(x, y, size * (0.5 + rnd()), size * (0.5 + rnd() * 1.5));
    }
    ctx.restore();
  }

  const ART = {
    0: function spear(ctx, c) {
      // shaft
      ctx.save();
      ctx.fillStyle = linear(ctx, 91, 0, 109, 0, [[0, '#1a2430'], [.25, '#7e91a1'], [.45, '#d9edf7'], [.62, '#8ba0ae'], [1, '#1b2633']]);
      ctx.fillRect(91, 116, 18, 180);
      ctx.fillStyle = 'rgba(255,255,255,.20)'; ctx.fillRect(95, 116, 3, 180);
      for (const y of [150, 205, 262]) {
        ctx.fillStyle = linear(ctx, 0, y, 0, y + 9, [[0, '#e8f6ff'], [.5, '#8fa6b5'], [1, '#394a58']]);
        ctx.fillRect(87, y, 26, 8);
      }
      // frost collar
      glow(ctx, 'rgba(120,230,255,.9)', 16, () => {
        fillP(ctx, 'M86 108 100 96 114 108 108 124 92 124Z', linear(ctx, 0, 96, 0, 124, [[0, '#f2feff'], [.5, '#7fdcf5'], [1, '#2d7f9c']]));
      });
      // crystal blade: three facets
      glow(ctx, 'rgba(90,220,255,.85)', 22, () => {
        fillP(ctx, 'M100 14 84 96 100 116Z', linear(ctx, 84, 14, 100, 116, [[0, '#eafdff'], [.35, '#8ee7ff'], [1, '#2b7f9e']]));
        fillP(ctx, 'M100 14 116 96 100 116Z', linear(ctx, 100, 14, 118, 116, [[0, '#bff4ff'], [.4, '#54c9e5'], [1, '#155067']]));
        fillP(ctx, 'M100 18 96 98 100 112 104 98Z', 'rgba(255,255,255,.75)');
      });
      strokeP(ctx, 'M100 14 84 96 100 116 116 96Z', '#e8fdff', 2.2, .9);
      // side shards
      for (const [x, y, s] of [[82, 88, 1], [118, 84, -1], [80, 104, 1], [120, 100, -1]]) {
        glow(ctx, 'rgba(120,230,255,.8)', 10, () => {
          fillP(ctx, `M${x} ${y} ${x + 16 * s} ${y - 12} ${x + 10 * s} ${y + 8}Z`, linear(ctx, 0, y - 12, 0, y + 8, [[0, '#f4feff'], [1, '#43a9c8']]));
        });
      }
      speckle(ctx, 90, 7, [86, 20, 30, 200], '#ffffff', 1.1);
      // rune on shaft
      ctx.save(); ctx.translate(93, 160); ctx.scale(.62, .62);
      root.MonbloGlyph.drawPath(ctx, 0, { fill: 'rgba(190,245,255,.95)', stroke: 'rgba(30,80,100,.9)', lineWidth: 1.6 });
      ctx.restore();
      ctx.restore();
    },

    1: function shield(ctx, c) {
      const body = 'M100 22 186 48 186 148C186 214 146 262 100 284 54 262 14 214 14 148L14 48Z';
      glow(ctx, 'rgba(255,214,130,.8)', 26, () => {
        fillP(ctx, body, linear(ctx, 0, 22, 0, 284, [[0, '#fff3c9'], [.18, '#c9a35a'], [.55, '#8a6524'], [1, '#f4dfa4']]));
      });
      const inner = 'M100 42 170 62 170 148C170 202 138 242 100 260 62 242 30 202 30 148L30 62Z';
      fillP(ctx, inner, linear(ctx, 30, 42, 170, 260, [[0, '#3b556d'], [.45, '#1b2c3d'], [1, '#0d1721']]));
      // brushed steel
      ctx.save(); ctx.clip(path(ctx, inner));
      for (let y = 44; y < 260; y += 5) {
        ctx.globalAlpha = .08 + (y % 15 === 0 ? .08 : 0);
        ctx.fillStyle = '#cfe6f5'; ctx.fillRect(28, y, 146, 1.4);
      }
      speckle(ctx, 120, 11, [30, 44, 140, 210], '#dff4ff', 1);
      ctx.restore();
      strokeP(ctx, inner, '#f7e9b8', 3, .9);
      strokeP(ctx, 'M100 52 160 69 160 148C160 195 133 230 100 246 67 230 40 195 40 148L40 69Z', 'rgba(255,246,214,.55)', 1.4);
      // gem
      glow(ctx, 'rgba(255,226,150,1)', 24, () => {
        ctx.fillStyle = radial(ctx, 92, 132, 2, 30, [[0, '#ffffff'], [.25, '#fff3c0'], [.6, '#e7b34a'], [1, '#8d5a12']]);
        ctx.beginPath(); ctx.arc(100, 138, 26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = radial(ctx, 100, 138, 2, 26, [[0, 'rgba(255,255,255,.95)'], [.5, 'rgba(255,240,190,.25)'], [1, 'rgba(255,220,120,0)']]);
        ctx.beginPath(); ctx.arc(100, 138, 26, 0, Math.PI * 2); ctx.fill();
      });
      // refraction arcs + rays
      ctx.save(); ctx.globalAlpha = .55; ctx.strokeStyle = '#fffbe8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(100, 138, 18, -2.5, -1.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(100, 138, 12, .6, 1.9); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.globalAlpha = .30;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, r0 = 30, r1 = 56 + (i % 3) * 8;
        ctx.strokeStyle = i % 2 ? '#ffe9a8' : '#bfe9ff'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(100 + Math.cos(a) * r0, 138 + Math.sin(a) * r0);
        ctx.lineTo(100 + Math.cos(a) * r1, 138 + Math.sin(a) * r1); ctx.stroke();
      }
      ctx.restore();
      // rivets
      for (const [x, y] of [[46, 78], [154, 78], [46, 210], [154, 210]]) {
        ctx.fillStyle = radial(ctx, x - 1, y - 1, 0, 6, [[0, '#fffdf0'], [.5, '#e2c176'], [1, '#7a5416']]);
        ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
      }
      // emblem
      ctx.save(); ctx.translate(78, 170); ctx.scale(1.8, 1.8);
      root.MonbloGlyph.drawPath(ctx, 1, { fill: 'rgba(255,232,170,.9)', stroke: 'rgba(90,60,10,.8)', lineWidth: 1.2 });
      ctx.restore();
    },

    2: function hammer(ctx, c) {
      glow(ctx, 'rgba(190,150,255,.7)', 22, () => {
        fillP(ctx, 'M22 34 174 30 170 116 26 120Z', linear(ctx, 0, 30, 0, 120, [[0, '#e2d3ff'], [.22, '#a98ad2'], [.6, '#5b4382'], [1, '#2a1d3f']]));
      });
      // head bevel + rim
      strokeP(ctx, 'M22 34 174 30 170 116 26 120Z', '#efe4ff', 2.6, .85);
      fillP(ctx, 'M22 34 174 30 170 44 24 48Z', 'rgba(255,255,255,.35)');
      // cracks + rune glow
      ctx.save();
      ctx.strokeStyle = 'rgba(28,16,44,.95)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(52, 44); ctx.lineTo(64, 66); ctx.lineTo(58, 82); ctx.lineTo(70, 104); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(132, 38); ctx.lineTo(126, 62); ctx.lineTo(140, 76); ctx.lineTo(134, 108); ctx.stroke();
      ctx.restore();
      glow(ctx, 'rgba(220,170,255,.9)', 12, () => {
        ctx.save(); ctx.strokeStyle = 'rgba(226,182,255,.8)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(54, 46); ctx.lineTo(66, 68); ctx.lineTo(60, 84); ctx.stroke(); ctx.restore();
      });
      ctx.save(); ctx.translate(84, 56); ctx.scale(2.1, 2.1);
      glow(ctx, 'rgba(210,160,255,1)', 10, () => root.MonbloGlyph.drawPath(ctx, 2, { fill: 'rgba(238,220,255,.95)', stroke: 'rgba(60,34,90,.9)', lineWidth: 1.1 }));
      ctx.restore();
      // rock studs
      for (const [x, y, s] of [[34, 56, 7], [162, 52, 6], [40, 100, 6], [156, 96, 8]]) {
        fillP(ctx, `M${x - s} ${y} L${x} ${y - s} L${x + s} ${y} L${x} ${y + s}Z`, 'rgba(60,40,88,.85)');
      }
      // haft
      ctx.fillStyle = linear(ctx, 91, 120, 109, 120, [[0, '#241a12'], [.3, '#8a6b45'], [.55, '#c9a877'], [1, '#2b1f14']]);
      ctx.fillRect(92, 116, 16, 178);
      for (let y = 140; y < 290; y += 22) {
        ctx.fillStyle = 'rgba(52,34,20,.9)'; ctx.fillRect(91, y, 18, 5);
        ctx.fillStyle = 'rgba(220,190,140,.5)'; ctx.fillRect(91, y + 5, 18, 1.5);
      }
      glow(ctx, 'rgba(200,160,255,.8)', 10, () => {
        ctx.fillStyle = linear(ctx, 84, 292, 116, 292, [[0, '#2a1d3f'], [.5, '#a98ad2'], [1, '#2a1d3f']]);
        ctx.beginPath(); ctx.moveTo(84, 292); ctx.lineTo(116, 292); ctx.lineTo(100, 302); ctx.closePath(); ctx.fill();
      });
      speckle(ctx, 80, 3, [26, 34, 146, 84], '#f4e9ff', 1.2);
    },

    3: function axe(ctx, c) {
      // haft
      ctx.fillStyle = linear(ctx, 92, 0, 108, 0, [[0, '#171d24'], [.32, '#5d6a76'], [.5, '#a8b6c1'], [1, '#141a20']]);
      ctx.fillRect(92, 60, 16, 234);
      for (const y of [168, 214, 258]) {
        ctx.fillStyle = linear(ctx, 0, y, 0, y + 12, [[0, '#d9a06a'], [.5, '#8a4f28'], [1, '#3a1c0c']]);
        ctx.fillRect(88, y, 24, 11);
      }
      // back spike
      fillP(ctx, 'M96 78 54 96 58 110 96 122Z', linear(ctx, 54, 78, 96, 122, [[0, '#7d8894'], [.5, '#2b333c'], [1, '#11161b']]));
      strokeP(ctx, 'M96 78 54 96 58 110 96 122Z', '#c9d6e2', 1.6, .7);
      // crescent blade
      const blade = 'M100 30C164 38 196 74 194 112 192 150 158 176 108 178L104 150C140 146 162 130 162 110 162 88 138 74 102 68Z';
      glow(ctx, 'rgba(255,120,40,.85)', 28, () => {
        fillP(ctx, blade, linear(ctx, 100, 30, 196, 178, [[0, '#fff4d0'], [.18, '#ffb03a'], [.5, '#e2431c'], [.82, '#8d1d0d'], [1, '#3d0a05']]));
      });
      // hot edge
      strokeP(ctx, 'M100 30C164 38 196 74 194 112 192 150 158 176 108 178', '#fff0b8', 3.4, .95);
      strokeP(ctx, 'M104 150C140 146 162 130 162 110 162 88 138 74 102 68', 'rgba(255,200,120,.9)', 2.4, .85);
      // inner groove
      strokeP(ctx, 'M112 84C150 92 172 104 172 112 172 126 150 146 112 152', 'rgba(90,18,8,.85)', 5, .8);
      // embers
      for (const [x, y, r] of [[150, 60, 2.6], [176, 88, 2], [138, 168, 2.2], [186, 128, 1.8], [120, 52, 1.6]]) {
        glow(ctx, 'rgba(255,170,60,1)', 10, () => { ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); });
      }
      ctx.save(); ctx.translate(86, 128); ctx.scale(1.7, 1.7);
      glow(ctx, 'rgba(255,190,120,.9)', 8, () => root.MonbloGlyph.drawPath(ctx, 3, { fill: 'rgba(255,226,180,.92)', stroke: 'rgba(80,28,10,.85)', lineWidth: 1.2 }));
      ctx.restore();
      speckle(ctx, 70, 19, [100, 34, 90, 140], '#ffe6b0', 1.1);
    },

    4: function boomerang(ctx, c) {
      const up = 'M96 54C138 66 168 96 176 138L148 150C140 118 118 96 90 88Z';
      const low = 'M96 54C64 72 40 110 34 152L62 160C68 126 82 104 92 92Z';
      glow(ctx, 'rgba(150,235,255,.9)', 24, () => {
        fillP(ctx, up, linear(ctx, 96, 54, 176, 150, [[0, '#ffffff'], [.35, '#c3eef6'], [.7, '#6fa9b8'], [1, '#33505c']]));
        fillP(ctx, low, linear(ctx, 96, 54, 34, 160, [[0, '#ffffff'], [.35, '#b6d6db'], [.7, '#5f8e9c'], [1, '#2b444e']]));
      });
      strokeP(ctx, up, '#f2ffff', 2.2, .95); strokeP(ctx, low, '#f2ffff', 2.2, .95);
      // wind notches
      ctx.save(); ctx.strokeStyle = 'rgba(40,80,92,.75)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(150, 132); ctx.lineTo(160, 116); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(132, 116); ctx.lineTo(140, 100); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(62, 150); ctx.lineTo(52, 134); ctx.stroke();
      ctx.restore();
      // energy core
      glow(ctx, 'rgba(190,255,255,1)', 16, () => {
        ctx.fillStyle = radial(ctx, 96, 74, 1, 20, [[0, '#ffffff'], [.5, '#bff9ff'], [1, 'rgba(120,220,240,0)']]);
        ctx.beginPath(); ctx.arc(96, 74, 20, 0, 7); ctx.fill();
      });
      // motion streaks
      ctx.save(); ctx.globalAlpha = .45; ctx.strokeStyle = '#dffcff'; ctx.lineWidth = 1.6;
      for (const d of ['M120 74C150 86 168 106 174 128', 'M74 80C54 96 44 122 42 146']) { ctx.stroke(path(ctx, d)); }
      ctx.restore();
      ctx.save(); ctx.translate(78, 132); ctx.scale(1.6, 1.6);
      root.MonbloGlyph.drawPath(ctx, 4, { fill: 'rgba(235,255,255,.85)', stroke: 'rgba(30,70,80,.8)', lineWidth: 1.2 });
      ctx.restore();
    },

    5: function bow(ctx, c) {
      // Held upright and aimed at the boss above: both limbs sweep up and out
      // from the belly, the string is the chord across the top, and the arrow
      // points up (-y) so the launch reads as an upward shot.
      const left = 'M24 74C26 150 50 200 100 210L110 199C68 190 44 146 38 74Z';
      const right = 'M176 74C174 150 150 200 100 210L90 199C132 190 156 146 162 74Z';
      glow(ctx, 'rgba(90,235,180,.85)', 22, () => {
        fillP(ctx, left, linear(ctx, 24, 74, 112, 210, [[0, '#ddfff0'], [.4, '#47b88d'], [.75, '#1e6b50'], [1, '#0d3a2c']]));
        fillP(ctx, right, linear(ctx, 176, 74, 88, 210, [[0, '#ddfff0'], [.4, '#47b88d'], [.75, '#1e6b50'], [1, '#0d3a2c']]));
      });
      strokeP(ctx, left, '#e8fff7', 2, .9); strokeP(ctx, right, '#e8fff7', 2, .9);
      // string: chord between the two limb tips
      glow(ctx, 'rgba(180,255,220,.9)', 10, () => {
        strokeP(ctx, 'M31 74 169 74', 'rgba(226,255,244,.95)', 1.6);
      });
      strokeP(ctx, 'M31 74 169 74', 'rgba(255,255,255,.6)', .8);
      // arrow: nocked at the string, flying up toward the boss
      glow(ctx, 'rgba(120,255,190,.95)', 14, () => {
        strokeP(ctx, 'M100 98 100 30', '#eafff5', 4.2);
        fillP(ctx, 'M100 14 88 40 112 40Z', linear(ctx, 88, 14, 112, 40, [[0, '#ffffff'], [.5, '#8df0c6'], [1, '#2d8a68']]));
      });
      // nock sitting on the string
      ctx.fillStyle = 'rgba(226,255,244,.95)';
      ctx.fillRect(97, 94, 6, 10);
      // grip on the belly
      ctx.fillStyle = linear(ctx, 87, 204, 113, 204, [[0, '#0d3a2c'], [.5, '#2f7f61'], [1, '#0a2b20']]);
      ctx.fillRect(87, 180, 26, 40);
      for (let y = 184; y < 218; y += 8) { ctx.fillStyle = 'rgba(220,255,240,.45)'; ctx.fillRect(87, y, 26, 1.6); }
      // glow orbs on the limbs
      for (const [x, y] of [[35, 122], [165, 122]]) {
        glow(ctx, 'rgba(120,255,200,.95)', 12, () => {
          ctx.fillStyle = radial(ctx, x, y, 0, 9, [[0, '#ffffff'], [.6, '#7ff0c4'], [1, 'rgba(60,180,140,0)']]);
          ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill();
        });
      }
      ctx.save(); ctx.translate(76, 148); ctx.scale(1.5, 1.5);
      glow(ctx, 'rgba(140,255,215,.9)', 8, () => root.MonbloGlyph.drawPath(ctx, 5, { fill: 'rgba(235,255,245,.95)', stroke: 'rgba(14,64,48,.9)', lineWidth: 1.2 }));
      ctx.restore();
    },

    6: function sword(ctx, c) {
      // blade
      glow(ctx, 'rgba(255,225,120,.75)', 22, () => {
        fillP(ctx, 'M100 12 112 44 110 196 100 212 90 196 88 44Z', linear(ctx, 88, 12, 112, 212, [[0, '#8fa3ba'], [.2, '#39485c'], [.6, '#141b25'], [1, '#05080c']]));
      });
      // edge light
      strokeP(ctx, 'M100 12 88 44 90 196 100 212', '#e6f2ff', 2, .85);
      strokeP(ctx, 'M100 12 112 44 110 196 100 212', '#bcd6ff', 1.6, .55);
      // lightning etch
      glow(ctx, 'rgba(255,224,90,1)', 14, () => {
        strokeP(ctx, 'M100 24 92 58 104 74 94 108 106 126 96 160 104 186', '#ffe066', 3);
      });
      strokeP(ctx, 'M100 24 92 58 104 74 94 108 106 126 96 160 104 186', '#fffbe0', 1.2);
      // guard
      glow(ctx, 'rgba(255,210,90,.8)', 14, () => {
        fillP(ctx, 'M52 206C70 198 84 202 100 206 116 202 130 198 148 206L148 222C130 214 116 218 100 222 84 218 70 214 52 222Z', linear(ctx, 0, 198, 0, 222, [[0, '#fff3bd'], [.4, '#dfb44e'], [.75, '#8a5d14'], [1, '#f6e3a4']]));
      });
      strokeP(ctx, 'M52 206C70 198 84 202 100 206 116 202 130 198 148 206L148 222C130 214 116 218 100 222 84 218 70 214 52 222Z', '#fff8d8', 1.4, .8);
      // grip
      ctx.fillStyle = linear(ctx, 92, 222, 108, 222, [[0, '#0b0f14'], [.5, '#3b4551'], [1, '#0a0e12']]);
      ctx.fillRect(93, 222, 14, 50);
      for (let y = 226; y < 272; y += 8) {
        ctx.fillStyle = linear(ctx, 93, y, 107, y + 3, [[0, '#8a6a28'], [.5, '#ffe08a'], [1, '#7a5a1c']]);
        ctx.fillRect(93, y, 14, 3);
      }
      // pommel
      glow(ctx, 'rgba(255,220,110,.9)', 14, () => {
        ctx.fillStyle = radial(ctx, 97, 279, 1, 15, [[0, '#fffdf0'], [.45, '#ffe38f'], [.85, '#b8862a'], [1, '#5c3d0e']]);
        ctx.beginPath(); ctx.arc(100, 282, 14, 0, 7); ctx.fill();
        ctx.fillStyle = radial(ctx, 100, 282, 1, 8, [[0, '#ffffff'], [.6, '#fff2b8'], [1, 'rgba(255,220,120,0)']]);
        ctx.beginPath(); ctx.arc(100, 282, 8, 0, 7); ctx.fill();
      });
      // rune
      ctx.save(); ctx.translate(86, 138); ctx.scale(1.35, 1.35);
      glow(ctx, 'rgba(255,230,120,.9)', 8, () => root.MonbloGlyph.drawPath(ctx, 6, { fill: 'rgba(255,245,190,.9)', stroke: 'rgba(70,50,10,.8)', lineWidth: 1.2 }));
      ctx.restore();
      speckle(ctx, 60, 23, [88, 20, 24, 180], '#dce9ff', 1);
    }
  };

  function weaponSprite(id) {
    const key = 'w' + id;
    if (cache.has(key)) return cache.get(key);
    const scale = 2;
    const c = document.createElement('canvas');
    c.width = W * scale; c.height = H * scale;
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);
    // aura under the art
    const w = D.WEAPONS[id];
    ctx.save();
    ctx.globalAlpha = .55;
    ctx.fillStyle = radial(ctx, 100, 150, 10, 130, [[0, w.color + 'aa'], [.55, w.color + '33'], [1, 'rgba(0,0,0,0)']]);
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    // dark outline for readability over any background
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
    ART[id](ctx, w);
    ctx.restore();
    cache.set(key, c);
    return c;
  }

  // Radial glow sprite (particles / impacts) drawn once per colour.
  const glows = new Map();
  function glowSprite(color, size = 64) {
    const key = color + size;
    if (glows.has(key)) return glows.get(key);
    const c = document.createElement('canvas'); c.width = c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(.25, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
    glows.set(key, c);
    return c;
  }

  root.MonbloArt = { weaponSprite, glowSprite, W, H };
})(globalThis);
