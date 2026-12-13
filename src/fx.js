/* MONBLO!! No.001-B — battle FX layer (full-screen Canvas 2D overlay).
   Line clear -> shards converge -> forge sparks -> finished weapon -> upward
   launch -> boss impact -> weapon-specific burst. Purely visual: the engine
   never waits for it. Particles come from a fixed pool (no per-frame allocation
   in the hot path). */
(function (root) {
  'use strict';
  const D = root.MonbloData;
  const WEAPONS = D.WEAPONS;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeIn = (t) => t * t;
  const rnd = (a, b) => a + Math.random() * (b - a);

  class FX {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.quality = opts.quality == null ? 1 : opts.quality;
      this.pool = [];
      this.particles = [];
      this.effects = [];
      this.peak = 0;
      this.maxParticles = this.quality ? 340 : 150;
      this.stats = { peak: 0, effects: 0 };
      this.resize();
    }

    setQuality(q) { this.quality = q ? 1 : 0; this.maxParticles = q ? 340 : 150; if (this.canvas) this.resize(); }
    /* Effects off = light mode: no particles/forge flight, damage numbers only. */
    setEffects(on) { this.effectsOn = on !== false; }

    /* Test/demo helper: pin the newest forge effect at `ms` so a screenshot can
       capture an exact stage (shard / forge / launch / impact). */
    freezeForge(ms) {
      for (let i = this.effects.length - 1; i >= 0; i--) {
        if (this.effects[i].kind === 'forge') { this.frozen = this.effects[i]; this.frozenT = ms; return true; }
      }
      return false;
    }
    releaseFreeze() { this.frozen = null; }

    resize() {
      const dpr = Math.min(this.quality ? 1.6 : 1.0, root.devicePixelRatio || 1);
      const w = Math.round(root.innerWidth * dpr), h = Math.round(root.innerHeight * dpr);
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w; this.canvas.height = h;
      }
      this.canvas.style.width = root.innerWidth + 'px';
      this.canvas.style.height = root.innerHeight + 'px';
      this.dpr = dpr;
    }

    p() {
      const o = this.pool.pop() || {};
      o.x = o.y = 0; o.vx = o.vy = 0; o.life = 0; o.ttl = 600; o.size = 3;
      o.color = '#fff'; o.type = 'spark'; o.rot = 0; o.vr = 0; o.grav = 0;
      o.alpha = 1; o.len = 0; o.text = ''; o.drag = 1;
      return o;
    }
    add(p) {
      if (this.particles.length >= this.maxParticles) {
        const dead = this.particles.findIndex(q => q.life >= q.ttl);
        if (dead >= 0) { this.pool.push(this.particles[dead]); this.particles[dead] = p; }
        return;
      }
      this.particles.push(p);
      if (this.particles.length > this.stats.peak) this.stats.peak = this.particles.length;
    }

    burst(x, y, { color = '#fff', count = 14, speed = 220, spread = Math.PI * 2, ang = -Math.PI / 2, type = 'spark', life = 600, size = 3, gravity = 380, drag = .98 } = {}) {
      if (this.effectsOn === false) return;
      const n = Math.max(2, Math.round(count * (this.quality ? 1 : .55)));
      for (let i = 0; i < n; i++) {
        const p = this.p();
        const a = ang + rnd(-spread / 2, spread / 2);
        const sp = speed * rnd(.35, 1);
        p.x = x; p.y = y; p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
        p.ttl = life * rnd(.6, 1.2); p.size = size * rnd(.6, 1.4);
        p.color = color; p.type = type; p.grav = gravity; p.drag = drag; p.rot = rnd(0, 7); p.vr = rnd(-8, 8);
        this.add(p);
      }
    }

    ring(x, y, { color = '#fff', from = 10, to = 140, dur = 480, width = 4, start = 0 } = {}) {
      if (this.effectsOn === false) return;
      this.effects.push({ kind: 'ring', x, y, color, from, to, dur, width, t0: performance.now() + start, born: false });
      this.stats.effects = this.effects.length;
    }

    damage(x, y, value, color = '#fff', delay = 0, big = false) {
      this.effects.push({ kind: 'text', x, y, value, color, t0: performance.now() + delay, dur: 900, big });
      this.stats.effects = this.effects.length;
    }

    slash(x, y, { color = '#fff', angle = -1.2, len = 160, dur = 280, width = 9, delay = 0 } = {}) {
      this.effects.push({ kind: 'slash', x, y, color, angle, len, dur, width, t0: performance.now() + delay });
    }

    beam(x0, y0, x1, y1, { color = '#fff', width = 10, dur = 300, delay = 0 } = {}) {
      this.effects.push({ kind: 'beam', x0, y0, x1, y1, color, width, dur, t0: performance.now() + delay });
    }

    /* Line-clear forge + attack sequence. Coordinates are CSS px. */
    forge({ cells = [], weapon = 0, hits = [0], special = false, target, onImpact, onStage } = {}) {
      if (this.effectsOn === false) {
        const w = WEAPONS[weapon];
        const pts = hits && hits.length ? hits : [0];
        (pts).forEach((h, i) => this.damage((target ? target.x : innerWidth / 2) + (i - (pts.length - 1) / 2) * 46, (target ? target.y : 200) + 34, h, w.edge || '#fff', i * 60, special || h >= 95));
        if (onImpact) onImpact();
        return null;
      }
      const w = WEAPONS[weapon];
      const now = performance.now();
      const rects = cells.map(c => ({ x: c.x, y: c.y }));
      // focus: above the board (or the centroid when no cells were passed)
      const cx = rects.length ? rects.reduce((s, r) => s + r.x, 0) / rects.length : (target ? target.x : innerWidth / 2);
      const cy = rects.length ? rects.reduce((s, r) => s + r.y, 0) / rects.length : (target ? target.y + 200 : innerHeight / 2);
      const focus = { x: cx, y: Math.min(cy, innerHeight * .45) };
      const e = {
        kind: 'forge', t0: now, weapon, hits, special, cells, focus, target: target || { x: innerWidth / 2, y: 160 },
        onImpact, onStage, fired: {}, dur: (special ? 1180 : 980)
      };
      this.effects.push(e);
      this.stats.effects = this.effects.length;
      return e;
    }

    // Ambient aura particles for the current boss (called each frame).
    ambient(kind, dt, bossPoint) {
      if (this.effectsOn === false) return;
      const rate = kind === 'ice' ? .05 : kind === 'lava' ? .11 : .09;
      this._amb = (this._amb || 0) + dt * rate * (this.quality ? 1 : .5);
      while (this._amb > 1) {
        this._amb -= 1;
        const p = this.p();
        if (kind === 'ice') {
          p.x = rnd(innerWidth * .1, innerWidth * .9); p.y = rnd(0, 40);
          p.vx = rnd(-10, 10); p.vy = rnd(14, 34); p.size = rnd(1.2, 2.6);
          p.color = '#bfefff'; p.type = 'snow'; p.ttl = 4200; p.grav = 0;
        } else if (kind === 'lava') {
          p.x = rnd(innerWidth * .1, innerWidth * .9); p.y = rnd(innerHeight * .55, innerHeight * .62);
          p.vx = rnd(-12, 12); p.vy = rnd(-46, -18); p.size = rnd(1.6, 3.2);
          p.color = '#ff9a4d'; p.type = 'ember'; p.ttl = 2200; p.grav = -12;
        } else {
          p.x = rnd(innerWidth * .15, innerWidth * .85); p.y = rnd(innerHeight * .5, innerHeight * .6);
          p.vx = rnd(-8, 8); p.vy = rnd(-34, -10); p.size = rnd(1.4, 3);
          p.color = '#ff7a5c'; p.type = 'ember'; p.ttl = 2600; p.grav = -8;
        }
        this.add(p);
      }
    }

    onStage(e, key, fn) { if (!e.fired[key]) { e.fired[key] = true; fn(); } }

    update(now, dt) {
      const ctx = this.ctx;
      // particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.ttl) { this.pool.push(p); this.particles.splice(i, 1); continue; }
        p.vy += p.grav * dt / 1000;
        p.vx *= Math.pow(p.drag, dt / 16.7); p.vy *= Math.pow(p.drag, dt / 16.7);
        p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000;
        p.rot += p.vr * dt / 1000;
      }

      for (let i = this.effects.length - 1; i >= 0; i--) {
        const e = this.effects[i];
        if (e.kind === 'ring') {
          const t = (now - e.t0) / e.dur;
          if (t < 0) continue;
          if (t > 1) { this.effects.splice(i, 1); continue; }
        } else if (e.kind === 'text' || e.kind === 'slash' || e.kind === 'beam') {
          const t = (now - e.t0) / e.dur;
          if (t > 1) { this.effects.splice(i, 1); continue; }
          continue;
        } else if (e.kind === 'forge') {
          const t = this.frozen === e ? this.frozenT : now - e.t0;
          this.stepForge(e, t, now, dt);
          if (this.frozen !== e && t > e.dur) this.effects.splice(i, 1);
        }
      }
      this.stats.effects = this.effects.length;
      return this;
    }

    stepForge(e, t, now, dt) {
      const w = WEAPONS[e.weapon];
      const target = e.target, focus = e.focus;
      const scale = e.special ? 1.45 : 1;
      const sp = e.special ? 1.15 : 1;
      const tw = (k) => k * sp;
      // stage 1 — shards converge (0 .. 240)
      if (t < 260) {
        if (Math.random() < dt * 0.06) {
          const c = e.cells[Math.floor(Math.random() * e.cells.length)];
          if (c) {
            const p = this.p();
            const tx = focus.x, ty = focus.y;
            const dur = Math.max(60, 240 - t);
            p.x = c.x + rnd(-6, 6); p.y = c.y + rnd(-6, 6);
            p.vx = (tx - p.x) / (dur / 1000); p.vy = (ty - p.y) / (dur / 1000);
            p.ttl = dur; p.size = rnd(2.5, 5.5) * (e.special ? 1.3 : 1); p.color = w.color; p.type = 'shard';
            p.grav = 0; p.drag = 1; this.add(p);
          }
        }
      }
      // stage 2 — forge flash + sparks (240 .. 460)
      if (t >= 240) this.onStage(e, 'forge', () => {
        this.burst(focus.x, focus.y, { color: w.color, count: 26 * scale, speed: 260, life: 620, size: 3.2, gravity: 120 });
        this.burst(focus.x, focus.y, { color: '#ffffff', count: 12 * scale, speed: 150, life: 420, size: 2.2, gravity: 60 });
        this.ring(focus.x, focus.y, { color: w.edge || w.color, from: 6, to: 90 * scale, dur: 420, width: 5 });
        this.ring(focus.x, focus.y, { color: w.color, from: 4, to: 54 * scale, dur: 300, width: 3 });
        if (e.onStage) e.onStage('forge');
      });
      // stage 3 — launch toward boss (460 .. 780)
      if (t >= 460) this.onStage(e, 'launch', () => { if (e.onStage) e.onStage('launch'); });
      // weapon sprite position
      let wx, wy, wrot = 0, wscale = 1, alpha = 1;
      if (t < 240) {
        wx = focus.x; wy = focus.y + 10; wscale = 0; alpha = 0;
      } else if (t < 460) {
        const k = easeOut(clamp((t - 240) / 220, 0, 1));
        wx = focus.x; wy = focus.y + (1 - k) * 14;
        wscale = (0.15 + 0.95 * k) * scale; alpha = k;
        wrot = (1 - k) * 0.8;
      } else if (t < 780) {
        const k = easeIn(clamp((t - 460) / 320, 0, 1));
        wx = focus.x + (target.x - focus.x) * k;
        wy = focus.y + (target.y - focus.y) * k;
        wscale = (1.1 - 0.25 * k) * scale;
        wrot = -0.15 + k * 0.2;
        if (Math.random() < dt * 0.35) {
          const p = this.p();
          p.x = wx + rnd(-10, 10); p.y = wy + rnd(-6, 30);
          p.vx = rnd(-30, 30); p.vy = rnd(30, 90); p.ttl = 320; p.size = rnd(2, 4);
          p.color = w.color; p.type = 'spark'; p.grav = 0; this.add(p);
        }
      } else {
        wx = target.x; wy = target.y; wscale = 1.05 * scale; alpha = 0;
      }
      e._draw = { wx, wy, wrot, wscale, alpha, flash: t > 240 && t < 460 ? 1 : 0 };
      // stage 4 — impact (780 .. )
      if (t >= 780) this.onStage(e, 'impact', () => {
        if (e.onStage) e.onStage('impact');
        const hits = e.hits && e.hits.length ? e.hits : [0];
        const accent = w.edge || w.color;
        this.burst(target.x, target.y, { color: accent, count: 30 * scale, speed: 300, life: 700, size: 4, gravity: 220 });
        this.burst(target.x, target.y, { color: '#ffffff', count: 10, speed: 200, life: 380, size: 2.6, gravity: 100 });
        this.ring(target.x, target.y, { color: accent, from: 8, to: 150 * scale, dur: 520, width: 6 });
        if (e.special) {
          this.ring(target.x, target.y, { color: w.color, from: 20, to: 260, dur: 700, width: 9, start: 70 });
          for (let i = 0; i < 8; i++) {
            this.beam(target.x, target.y, target.x + Math.cos(i / 8 * 7) * 300, target.y + Math.sin(i / 8 * 7) * 300, { color: w.color, width: 5, dur: 420 });
          }
        }
        // weapon specific impact signature
        const ids = e.weapon;
        if (ids === 0) { // spear pierce
          this.beam(target.x, target.y + 240, target.x, target.y - 60, { color: '#d6f9ff', width: 14, dur: 380 });
          this.burst(target.x, target.y, { color: '#9fe8ff', count: 22, speed: 260, type: 'shard', size: 3.4, gravity: 300 });
        } else if (ids === 1) { // shield light array
          this.ring(target.x, target.y, { color: '#ffe9a8', from: 30, to: 190, dur: 620, width: 8, start: 60 });
          this.slash(target.x, target.y, { color: '#fff3c9', angle: -.7, len: 190, width: 8, delay: 40 });
          this.slash(target.x, target.y, { color: '#fff3c9', angle: 2.3, len: 190, width: 8, delay: 90 });
        } else if (ids === 2) { // hammer shockwaves
          for (let i = 0; i < 3; i++) this.ring(target.x, target.y, { color: '#d8c3ff', from: 10 + i * 26, to: 200 + i * 60, dur: 520 + i * 120, width: 7, start: i * 60 });
          this.burst(target.x, target.y + 30, { color: '#b9a0e0', count: 18, speed: 210, type: 'shard', size: 4, gravity: 500, ang: Math.PI / 2, spread: 2.2 });
        } else if (ids === 3) { // axe fire
          this.slash(target.x, target.y, { color: '#ffd27a', angle: -.9, len: 240, width: 16 });
          this.burst(target.x, target.y, { color: '#ff8a3d', count: 34, speed: 320, type: 'ember', size: 3.8, gravity: -40 });
          this.ring(target.x, target.y, { color: '#ffb066', from: 10, to: 170, dur: 520, width: 9 });
        } else if (ids === 4) { // boomerang return arc
          const out = hits[0] !== undefined ? hits[0] : 0;
          this.ring(target.x, target.y, { color: '#d9fbff', from: 10, to: 120, dur: 380, width: 5 });
          this.slash(target.x, target.y, { color: '#eaffff', angle: 2.6, len: 150, width: 7, delay: 120 });
        } else if (ids === 5) { // bow arrows
          const n = hits.length;
          for (let i = 0; i < n; i++) {
            const off = (i - (n - 1) / 2) * 34;
            this.beam(target.x + off, target.y + 260, target.x + off * .4, target.y, { color: '#c9ffe8', width: 7, dur: 300, delay: i * 80 });
            this.burst(target.x + off * .4, target.y, { color: '#8df0c6', count: 8, speed: 180, life: 420, size: 2.6, delay: i * 80 });
          }
        } else if (ids === 6) { // sword lightning
          this.slash(target.x - 40, target.y + 10, { color: '#fff6bd', angle: -.35, len: 230, width: 10 });
          this.slash(target.x + 40, target.y - 6, { color: '#ffe066', angle: 2.7, len: 230, width: 10, delay: 80 });
          this.beam(target.x, target.y - 200, target.x, target.y + 40, { color: '#fff3a8', width: 6, dur: 260 });
        }
        // damage numbers, staggered per visual hit
        hits.forEach((h, i) => {
          this.damage(target.x + (i - (hits.length - 1) / 2) * 46, target.y + 34, h, w.edge || '#fff', 40 + i * 90, e.special || h >= 95);
        });
        if (e.onImpact) e.onImpact(e);
      });
    }

    draw(now) {
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // particles
      for (const p of this.particles) {
        const k = 1 - p.life / p.ttl;
        ctx.globalAlpha = clamp(k * 1.2, 0, 1) * p.alpha;
        if (p.type === 'spark' || p.type === 'ember') {
          ctx.strokeStyle = p.color; ctx.fillStyle = p.color;
          const len = p.type === 'spark' ? 6 + Math.hypot(p.vx, p.vy) * .02 : 1;
          ctx.lineWidth = Math.max(1, p.size * k);
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * .012, p.y - p.vy * .012 - len * .3); ctx.stroke();
          if (p.type === 'ember') { ctx.beginPath(); ctx.arc(p.x, p.y, p.size * k, 0, 7); ctx.fill(); }
        } else if (p.type === 'shard') {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = p.color; ctx.globalAlpha *= .9;
          ctx.beginPath(); ctx.moveTo(0, -p.size); ctx.lineTo(p.size * .5, 0); ctx.lineTo(0, p.size); ctx.lineTo(-p.size * .5, 0); ctx.closePath(); ctx.fill();
          ctx.restore();
        } else if (p.type === 'snow') {
          ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
        }
      }
      // effects
      for (const e of this.effects) {
        if (e.kind === 'ring') {
          const t = (now - e.t0) / e.dur;
          if (t < 0 || t > 1) continue;
          const r = e.from + (e.to - e.from) * easeOut(t);
          ctx.globalAlpha = (1 - t) * .9;
          ctx.strokeStyle = e.color; ctx.lineWidth = Math.max(1, e.width * (1 - t));
          ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, 7); ctx.stroke();
        } else if (e.kind === 'text') {
          const t = (now - e.t0) / e.dur;
          if (t < 0 || t > 1) continue;
          const y = e.y - 60 * easeOut(t);
          ctx.globalAlpha = t < .15 ? t / .15 : 1 - Math.pow(t, 2);
          ctx.font = `900 ${e.big ? 38 : 29}px ui-rounded, "Hiragino Sans", system-ui, sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(4,10,20,.9)';
          ctx.strokeText('-' + e.value, e.x, y);
          ctx.fillStyle = '#fffbe8'; ctx.fillText('-' + e.value, e.x, y);
        } else if (e.kind === 'slash') {
          const t = (now - e.t0) / e.dur;
          if (t < 0 || t > 1) continue;
          const k = easeOut(t);
          ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.angle);
          ctx.globalAlpha = 1 - t;
          const grad = ctx.createLinearGradient(-e.len / 2, 0, e.len / 2, 0);
          grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(.5, e.color); grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.strokeStyle = grad; ctx.lineWidth = e.width * (1 - t * .6); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(0, e.len * .3, e.len * .62, -2.5 - k * .5, -2.5 + k * 1.2); ctx.stroke();
          ctx.restore();
        } else if (e.kind === 'beam') {
          const t = (now - e.t0) / e.dur;
          if (t < 0 || t > 1) continue;
          ctx.globalAlpha = (1 - t) * .9;
          const grad = ctx.createLinearGradient(e.x0, e.y0, e.x1, e.y1);
          grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(.4, e.color); grad.addColorStop(1, 'rgba(255,255,255,.9)');
          ctx.strokeStyle = grad; ctx.lineWidth = e.width * (1 - t * .5); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(e.x0, e.y0); ctx.lineTo(e.x1, e.y1); ctx.stroke();
        } else if (e.kind === 'forge' && e._draw) {
          const d = e._draw;
          if (d.wscale > 0.01) {
            const sprite = root.MonbloArt.weaponSprite(e.weapon);
            const hgt = 168 * d.wscale, wid = hgt * (root.MonbloArt.W / root.MonbloArt.H);
            ctx.save();
            ctx.globalAlpha = d.alpha;
            ctx.translate(d.wx, d.wy); ctx.rotate(d.wrot);
            // aura
            ctx.globalCompositeOperation = 'lighter';
            const g = ctx.createRadialGradient(0, 0, 4, 0, 0, hgt * .75);
            g.addColorStop(0, WEAPONS[e.weapon].color + 'cc'); g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, hgt * .75, 0, 7); ctx.fill();
            ctx.globalCompositeOperation = 'source-over';
            ctx.drawImage(sprite, -wid / 2, -hgt / 2, wid, hgt);
            if (d.flash) { ctx.globalAlpha = .55; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, wid * .5, 0, 7); ctx.fill(); }
            ctx.restore();
          }
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  root.FX = FX;
})(globalThis);
