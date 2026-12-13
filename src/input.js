/* MONBLO!! No.001-D2 — pointer / keyboard controls.
   Each control captures its own pointer so the left sword and the right shield
   work at the same time. The sword is vertical (No.001-D2): the blade button on
   top (↑) speeds the rise up while held, the hilt button at the bottom (↓)
   places the piece at once (hard drop). Hold-to-repeat movement, 180ms shield
   hold for guard, short tap = rotate, cancel / off-screen release and background
   resume all clear state through releaseAll(). */
(function (root) {
  'use strict';
  const HOLD = 180;      // ms shield hold before guard (A baseline)
  const REPEAT_DELAY = 150;
  const REPEAT_MS = 90;

  class Controls {
    constructor(game, opts = {}) {
      this.game = game;
      this.enabled = opts.enabled || (() => true);
      this.onGuard = opts.onGuard || (() => {});
      this.onTap = opts.onTap || (() => {});
      this.els = {};
      this.pointers = new Map();
      this.timers = new Set();
      this.guardHeld = false;
      this.repeat = null;
      this.shieldTimer = null;
      this.shieldSince = 0;
      this.shieldDown = false;
      this.softHeld = false;
      this.keys = {};
      this.bind();
    }

    track(fn, ms, repeat) {
      const id = repeat ? setInterval(fn, ms) : setTimeout(fn, ms);
      this.timers.add(id);
      if (!repeat) setTimeout(() => this.timers.delete(id), ms + 10);
      return id;
    }
    clear(id) { clearInterval(id); clearTimeout(id); this.timers.delete(id); }

    holdMove(id, dx) {
      const el = this.els[id];
      let repeatId = null;
      const step = () => { if (this.enabled()) this.game.move(dx); };
      const start = (e) => {
        if (!this.enabled()) return;
        e.preventDefault();
        el.__pid = e.pointerId;
        this.pointers.set(e.pointerId, id);
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        el.classList.add('pressed');
        step();
        this.onTap('move');
        repeatId = this.track(() => { if (this.enabled()) step(); }, REPEAT_MS, true);
      };
      const end = () => {
        this.pointers.delete(el.__pid);
        el.classList.remove('pressed');
        if (repeatId) { this.clear(repeatId); repeatId = null; }
      };
      el.addEventListener('pointerdown', start);
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, end);
      // keyboard activation (accessibility) and click fallback for screen readers
      el.addEventListener('click', (e) => { if (e.detail === 0 && this.enabled()) { this.game.move(dx); this.onTap('move'); } });
      this.els[id] = el;
    }

    bind() {
      const $ = (id) => document.getElementById(id);
      this.els = {};
      const stopMenu = (el) => {
        el.addEventListener('contextmenu', (e) => e.preventDefault());
        el.addEventListener('dragstart', (e) => e.preventDefault());
      };

      // --- left sword: left / right / blade (speed up) / hilt (place now) ---
      this.els.left = $('left'); this.els.right = $('right'); this.els.launch = $('launch');
      this.holdMove('left', -1);
      this.holdMove('right', 1);

      // Blade button (top, ↑): hold to raise the rise speed (soft drop).
      const soft = $('soft');
      this.els.soft = soft;
      if (soft) {
        const down = (e) => {
          if (!this.enabled() || this.softHeld) return;
          e.preventDefault();
          this.softHeld = true;
          try { soft.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
          soft.classList.add('pressed');
          this.game.setSoftDrop(true);
          this.onTap('soft');
        };
        const up = () => {
          if (!this.softHeld) return;
          this.softHeld = false;
          soft.classList.remove('pressed');
          this.game.setSoftDrop(false);
        };
        soft.addEventListener('pointerdown', down);
        soft.addEventListener('pointerup', up);
        soft.addEventListener('pointercancel', up);
        soft.addEventListener('lostpointercapture', up);
        soft.addEventListener('click', (e) => {
          if (e.detail === 0 && this.enabled()) { this.game.softStep(); this.onTap('soft'); }
        });
        stopMenu(soft);
      }

      // Hilt button (bottom, ↓): one tap places the piece at once (hard drop).
      const launch = $('launch');
      const dropDown = (e) => {
        if (!this.enabled()) return;
        e.preventDefault();
        launch.classList.add('pressed');
        this.game.setSoftDrop(false);
        this.game.launch(); this.onTap('launch');
      };
      launch.addEventListener('pointerdown', dropDown);
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) launch.addEventListener(n, () => launch.classList.remove('pressed'));
      launch.addEventListener('click', (e) => { if (e.detail === 0 && this.enabled()) { this.game.launch(); this.onTap('launch'); } });
      stopMenu(launch);

      // --- right shield: tap rotate / hold guard ---
      const shield = $('shield');
      this.els.shield = shield;
      const down = (e) => {
        if (!this.enabled() || this.shieldDown) return;
        e.preventDefault();
        this.shieldDown = true;
        this.shieldSince = performance.now();
        try { shield.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        shield.classList.add('pressed');
        this.clear(this.shieldTimer);
        this.shieldTimer = setTimeout(() => {
          if (!this.shieldDown || !this.enabled()) return;
          this.guardHeld = true;
          this.game.setGuard(true);
          shield.classList.add('guarding');
          this.onGuard(true, performance.now() - this.shieldSince);
          this.onTap('guard');
        }, HOLD);
      };
      const up = (cancelled) => {
        if (!this.shieldDown) return;
        this.shieldDown = false;
        this.clear(this.shieldTimer); this.shieldTimer = null;
        shield.classList.remove('pressed');
        if (this.guardHeld) {
          this.guardHeld = false;
          this.game.setGuard(false);
          shield.classList.remove('guarding');
          this.onGuard(false);
        } else if (!cancelled && this.enabled()) {
          this.game.turn();
          this.onTap('rotate');
        }
      };
      shield.addEventListener('pointerdown', down);
      shield.addEventListener('pointerup', () => up(false));
      shield.addEventListener('pointercancel', () => up(true));
      shield.addEventListener('lostpointercapture', () => up(true));
      shield.addEventListener('click', (e) => { if (e.detail === 0 && this.enabled()) { this.game.turn(); this.onTap('rotate'); } });
      stopMenu(shield);

      // --- keyboard ---
      // ↑ = speed up (hold), ↓ / Space = place at once, X = rotate, Z = guard.
      root.addEventListener('keydown', (e) => {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyX', 'KeyZ', 'KeyC'].includes(e.code)) e.preventDefault();
        if (!this.enabled()) return;
        if (e.code === 'ArrowUp') {
          if (!e.repeat) { this.game.setSoftDrop(true); this.softHeld = true; this.els.soft && this.els.soft.classList.add('pressed'); }
          return;
        }
        if (e.repeat) return;
        this.keys[e.code] = true;
        if (e.code === 'ArrowLeft') { this.game.move(-1); this.onTap('move'); }
        if (e.code === 'ArrowRight') { this.game.move(1); this.onTap('move'); }
        if (e.code === 'ArrowDown' || e.code === 'Space') { this.game.launch(); this.onTap('launch'); }
        if (e.code === 'KeyX' || e.code === 'KeyC') { this.game.turn(); this.onTap('rotate'); }
        if (e.code === 'KeyZ') { this.game.setGuard(true); this.guardHeld = true; shield.classList.add('guarding'); this.onGuard(true, 0); }
      });
      root.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
        if (e.code === 'ArrowUp') { this.game.setSoftDrop(false); this.softHeld = false; this.els.soft && this.els.soft.classList.remove('pressed'); }
        if (e.code === 'KeyZ') { this.game.setGuard(false); this.guardHeld = false; shield.classList.remove('guarding'); this.onGuard(false); }
      });
      // leaving the page / app switch cancels everything
      root.addEventListener('blur', () => this.releaseAll());
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    }

    releaseAll() {
      this.guardHeld = false;
      this.shieldDown = false;
      this.softHeld = false;
      this.clear(this.shieldTimer); this.shieldTimer = null;
      this.els.shield && this.els.shield.classList.remove('guarding', 'pressed');
      this.els.left && this.els.left.classList.remove('pressed');
      this.els.right && this.els.right.classList.remove('pressed');
      this.els.soft && this.els.soft.classList.remove('pressed');
      this.els.launch && this.els.launch.classList.remove('pressed');
      if (this.game.status === 'playing') { this.game.setGuard(false); this.game.setSoftDrop(false); }
      this.onGuard(false);
    }
  }

  root.MonbloControls = { Controls, HOLD, REPEAT_MS };
})(globalThis);
