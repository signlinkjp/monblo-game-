/* MONBLO!! No.001-D3 — pointer / keyboard controls.
   Each control captures its own pointer so the left sword and the right shield
   work at the same time. The sword is vertical: the blade button on top (↑)
   speeds the rise up while held, the hilt button at the bottom (↓) places the
   piece at once. No.001-D3 changes:
     - the shield is rotate only (the shield lights up and blocks by itself once
       the 4-line charges are stored, so there is no hold-to-guard),
     - repeat taps on the hilt within 300 ms are ignored (連続誤入力抑制),
     - cancel / off-screen release and background resume still clear state. */
(function (root) {
  'use strict';
  const REPEAT_MS = 90;
  const DROP_DEBOUNCE_MS = (root.MonbloData && root.MonbloData.DROP_DEBOUNCE_MS) || 300;

  class Controls {
    constructor(game, opts = {}) {
      this.game = game;
      this.enabled = opts.enabled || (() => true);
      this.onTap = opts.onTap || (() => {});
      this.els = {};
      this.pointers = new Map();
      this.timers = new Set();
      this.repeat = null;
      this.softHeld = false;
      this.lastDrop = 0;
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

    /* One hard drop per 300 ms. A second tap right after the first is dropped
       (No.001-D3: the hilt sits close to the ◀ ▶ row, so a sliding thumb used
       to place pieces by accident). */
    drop(now = performance.now()) {
      if (!this.enabled()) return false;
      if (now - this.lastDrop < DROP_DEBOUNCE_MS) return false;
      this.lastDrop = now;
      this.game.setSoftDrop(false);
      this.game.launch();
      this.onTap('launch');
      return true;
    }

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
        if (!el) return;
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
      if (launch) {
        launch.addEventListener('pointerdown', (e) => {
          if (!this.enabled()) return;
          e.preventDefault();
          launch.classList.add('pressed');
          try { launch.setPointerCapture(e.pointerId); } catch {}
        });
        launch.addEventListener('pointerup', e => { const pressed=launch.classList.contains('pressed'); launch.classList.remove('pressed'); const b=launch.getBoundingClientRect(); if(pressed&&e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom)this.drop(); });
        for (const n of ['pointercancel','lostpointercapture']) launch.addEventListener(n, () => launch.classList.remove('pressed'));
        launch.addEventListener('click', (e) => { if (e.detail === 0) this.drop(); });
        stopMenu(launch);
      }

      // --- right shield: tap = rotate. The guard is automatic (No.001-D3). ---
      const shield = $('shield');
      this.els.shield = shield;
      if (shield) {
        shield.addEventListener('pointerdown', (e) => {
          if (!this.enabled()) return;
          e.preventDefault();
          try { shield.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
          shield.classList.add('pressed');
        });
        // Rotate on release (pointer events keep working with a second finger
        // on the sword); click is only for keyboard / screen-reader activation.
        shield.addEventListener('pointerup', (e) => {
          shield.classList.remove('pressed');
          if (!this.enabled()) return;
          const r = shield.getBoundingClientRect();
          const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
          if (!inside) return;
          this.game.turn();
          this.onTap('rotate');
        });
        shield.addEventListener('pointercancel', () => shield.classList.remove('pressed'));
        shield.addEventListener('lostpointercapture', () => shield.classList.remove('pressed'));
        shield.addEventListener('click', (e) => {
          if (e.detail !== 0 || !this.enabled()) return;
          this.game.turn();
          this.onTap('rotate');
        });
        stopMenu(shield);
      }

      // --- keyboard ---
      // ↑ hold = speed up, ↓ / Space = place at once, X / C = rotate.
      root.addEventListener('keydown', (e) => {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyX', 'KeyC'].includes(e.code)) e.preventDefault();
        if (!this.enabled()) return;
        if (e.code === 'ArrowUp') {
          if (!e.repeat) { this.game.setSoftDrop(true); this.softHeld = true; this.els.soft && this.els.soft.classList.add('pressed'); }
          return;
        }
        if (e.repeat) return;
        this.keys[e.code] = true;
        if (e.code === 'ArrowLeft') { this.game.move(-1); this.onTap('move'); }
        if (e.code === 'ArrowRight') { this.game.move(1); this.onTap('move'); }
        if (e.code === 'ArrowDown' || e.code === 'Space') this.drop();
        if (e.code === 'KeyX' || e.code === 'KeyC') { this.game.turn(); this.onTap('rotate'); }
      });
      root.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
        if (e.code === 'ArrowUp') { this.game.setSoftDrop(false); this.softHeld = false; this.els.soft && this.els.soft.classList.remove('pressed'); }
      });
      // leaving the page / app switch cancels everything
      root.addEventListener('blur', () => this.releaseAll());
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    }

    releaseAll() {
      this.softHeld = false;
      if (this.els.shield) this.els.shield.classList.remove('pressed');
      if (this.els.left) this.els.left.classList.remove('pressed');
      if (this.els.right) this.els.right.classList.remove('pressed');
      if (this.els.soft) this.els.soft.classList.remove('pressed');
      if (this.els.launch) this.els.launch.classList.remove('pressed');
      if (this.game.status === 'playing') this.game.setSoftDrop(false);
    }
  }

  root.MonbloControls = { Controls, REPEAT_MS, DROP_DEBOUNCE_MS };
})(globalThis);
