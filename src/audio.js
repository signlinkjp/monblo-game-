/* MONBLO!! No.001-B — Web Audio engine (SE + BGM), no third-party audio.
   Chain: voices -> SE gain -> compressor -> master -> destination
          BGM notes -> BGM gain ---^
   Voice cap, SE/BGM switches, volumes and clipping protection live here.
   Audio is unlocked by the first user gesture (iOS/Android autoplay policy). */
(function (root) {
  'use strict';
  const MAX_VOICES = 12;

  class Sound {
    constructor(settings) {
      const s = settings || {};
      this.settings = { muted: !!s.muted, volume: s.volume == null ? .7 : s.volume };
      this.ctx = null;
      this.voices = 0;
      this.unlocked = false;
      this.mode = 'idle';
      this.seOn = true; this.seVol = .7;
      this.bgmOn = true; this.bgmVol = .55;
      this.bgmTimer = null; this.bgmStep = 0; this.nextNoteTime = 0; this.bgmIndex = 0; this.bgmNodes = new Set(); this.resumePending = null; this.onState = () => {};
    }

    unlock() {
      if (this.ctx && this.ctx.state === 'closed') { this.stopBgm(); this.ctx = null; }
      if (!this.ctx) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) { this.mode = 'unsupported'; return false; }
        try {
          this.ctx = new AC({ latencyHint: 'interactive' });
          this.master = this.ctx.createGain();
          this.master.gain.value = this.settings.muted ? 0 : this.settings.volume;
          this.comp = this.ctx.createDynamicsCompressor();
          this.comp.threshold.value = -20; this.comp.knee.value = 12; this.comp.ratio.value = 12;
          this.comp.attack.value = .003; this.comp.release.value = .18;
          this.seGain = this.ctx.createGain(); this.seGain.gain.value = this.seVol;
          this.bgmGain = this.ctx.createGain(); this.bgmGain.gain.value = 0;
          this.ctx.onstatechange = () => { this.mode = this.ctx.state; if (this.mode === 'running' && this.bgmTimer != null) this.scheduleBgm(); this.onState(this.mode); };
          this.seGain.connect(this.master);
          this.bgmGain.connect(this.master);
          this.master.connect(this.comp).connect(this.ctx.destination);
          const len = Math.floor(this.ctx.sampleRate * 1);
          this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
          const d = this.noiseBuf.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        } catch (e) { this.mode = 'error'; this.ctx = null; this.unlocked = false; this.onState(this.mode); return false; }
      }
      const c = this.ctx;
      if (c.state !== 'running' && c.state !== 'closed' && !this.resumePending) {
        try { this.resumePending = Promise.resolve(c.resume()).then(() => { if (this.ctx === c) { this.mode = c.state; if (this.bgmTimer != null) this.scheduleBgm(); this.onState(this.mode); } }).catch(() => { this.onState(c.state); }).finally(() => { this.resumePending = null; }); } catch (_) { this.resumePending = null; }
      }
      this.unlocked = true;
      this.mode = this.ctx.state; this.onState(this.mode);
      return true;
    }

    setMuted(m) { this.settings.muted = !!m; if (this.master) this.master.gain.value = m ? 0 : this.settings.volume; }
    setVolume(v) { this.settings.volume = Math.max(0, Math.min(1, v)); if (this.master && !this.settings.muted) this.master.gain.value = this.settings.volume; }
    setSeEnabled(v) { this.seOn = !!v; }
    setSeVolume(v) { this.seVol = Math.max(0, Math.min(1, v)); if (this.seGain) this.seGain.gain.value = this.seVol; }
    setBgmEnabled(v) { this.bgmOn = !!v; this.setBgmVolume(this.bgmVol); if (!v) this.stopBgm(); }
    setBgmVolume(v) { this.bgmVol = Math.max(0, Math.min(1, v)); if (this.bgmGain) this.bgmGain.gain.value = this.bgmOn && this.bgmTimer != null ? this.bgmVol * .42 : 0; }
    get enabled() { return this.unlocked && this.ctx && this.ctx.state === 'running' && !this.settings.muted; }
    get seEnabled() { return this.enabled && this.seOn; }

    voice() {
      if (!this.seEnabled || this.voices >= MAX_VOICES) return null;
      this.voices++;
      setTimeout(() => { this.voices = Math.max(0, this.voices - 1); }, 60);
      return this.ctx.currentTime;
    }

    osc(type, f0, f1, dur, gain = .12, when = 0, detune = 0, target) {
      const bgm = target === this.bgmGain && !!target;
      const t = bgm ? (this.enabled && this.bgmOn && this.ctx.state === 'running' ? this.ctx.currentTime : null) : this.voice();
      if (t === null) return;
      const c = this.ctx, at = Math.max(t, t + when);
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, at);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
      o.detune.value = detune;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002, gain), at + Math.min(.02, dur * .2));
      g.gain.exponentialRampToValueAtTime(.0001, at + dur);
      o.connect(g).connect(target || this.seGain);
      if (bgm) { this.bgmNodes.add(o); o.onended = () => { this.bgmNodes.delete(o); try { o.disconnect(); g.disconnect(); } catch (_) {} }; }
      o.start(at); o.stop(at + dur + .02);
    }

    noise(dur, gain = .1, filter = 'bandpass', freq = 1200, when = 0, q = 1) {
      const t = this.voice(); if (t === null) return;
      const c = this.ctx, at = t + when;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = filter; f.frequency.setValueAtTime(freq, at); f.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(gain, at);
      g.gain.exponentialRampToValueAtTime(.0001, at + dur);
      s.connect(f).connect(g).connect(this.seGain);
      s.start(at); s.stop(at + dur + .02);
    }

    // ---- SE ---------------------------------------------------------------
    ui() { this.osc('square', 720, 980, .06, .035); }
    rotate() { this.osc('triangle', 520, 700, .07, .05); this.noise(.05, .03, 'highpass', 2600); }
    lock() { this.osc('sine', 150, 70, .1, .06); this.noise(.06, .04, 'lowpass', 900); }
    forge(id) {
      const w = { 0: 1180, 1: 780, 2: 260, 3: 200, 4: 1320, 5: 660, 6: 990 }[id] || 800;
      this.osc('triangle', w, w * .62, .35, .07);
      this.osc('sine', w * 2.01, w * 1.2, .28, .035);
      this.noise(.22, .05, 'bandpass', 2400, 0, 2.2);
      this.osc('sine', 90, 60, .3, .06, .02);
    }
    launch() { this.noise(.26, .09, 'bandpass', 900, 0, 1.2); this.osc('sawtooth', 420, 1200, .22, .04); }
    impact(id, special) {
      const heavy = id === 2 || id === 3;
      this.osc('sine', heavy ? 130 : 200, 40, heavy ? .5 : .34, .16);
      this.noise(heavy ? .32 : .2, .14, 'lowpass', heavy ? 1600 : 3200);
      if (id === 4) this.osc('triangle', 900, 500, .18, .06, .18);
      if (id === 6) this.noise(.18, .09, 'highpass', 4200, .06, .8);
      if (id === 0) this.noise(.2, .08, 'highpass', 5200, 0, .6);
      if (special) { this.osc('sawtooth', 300, 900, .5, .06, .05); this.osc('sine', 150, 75, .7, .09); }
    }
    guard() { this.osc('triangle', 640, 300, .16, .08); this.noise(.12, .06, 'bandpass', 3000, 0, 3); }
    perfect() { this.osc('triangle', 1400, 1800, .18, .07); this.osc('sine', 2100, 2600, .12, .04, .03); this.noise(.1, .05, 'highpass', 5000); }
    hurt() { this.osc('sawtooth', 160, 60, .35, .12); this.noise(.2, .08, 'lowpass', 700); }
    roar(i) {
      const base = [78, 62, 92][i] || 80;
      this.osc('sawtooth', base, base * .7, 1.1, .11);
      this.osc('sawtooth', base * 1.5, base, 1.0, .06, .05, 7);
      this.noise(1.0, .09, 'lowpass', 900, 0, .9);
      this.osc('sine', 40, 30, 1.0, .08);
    }
    defeat() {
      this.osc('sawtooth', 220, 60, .8, .1);
      this.noise(.7, .09, 'lowpass', 1200);
      [0, .08, .16].forEach((d, i) => this.osc('triangle', 600 - i * 120, 200, .3, .05, d));
    }
    win() { [523, 659, 784, 1046].forEach((f, i) => this.osc('triangle', f, f, .45, .07, i * .12)); }
    lose() { [392, 330, 262].forEach((f, i) => this.osc('sawtooth', f, f * .98, .5, .06, i * .16)); }
    buff() { this.osc('triangle', 880, 1320, .16, .05); this.osc('sine', 1320, 1760, .12, .03, .04); }

    // ---- BGM (scheduled loop, no gameplay dependency) ---------------------
    startBgm(index = 0) {
      index = Number.isInteger(index) && index >= 0 && index <= 2 ? index : 0;
      if (this.bgmTimer != null && this.bgmIndex !== index) this.stopBgm();
      this.bgmIndex = index;
      if (!this.ctx || !this.bgmOn) return;
      if (this.bgmTimer != null) { this.setBgmVolume(this.bgmVol); return; }
      this.bgmStep = 0;
      this.nextNoteTime = this.ctx.currentTime + .12;
      this.bgmTimer = setInterval(() => this.scheduleBgm(), 100);
      this.setBgmVolume(this.bgmVol);
      this.scheduleBgm();
    }
    stopBgm() {
      if (this.bgmTimer != null) { clearInterval(this.bgmTimer); this.bgmTimer = null; }
      if (this.bgmGain) this.bgmGain.gain.value = 0;
      for (const node of this.bgmNodes) { try { node.stop(); } catch (_) {} try { node.disconnect(); } catch (_) {} }
      this.bgmNodes.clear();
    }
    scheduleBgm() {
      if (!this.ctx || !this.bgmOn || this.ctx.state !== 'running') return;
      if (this.nextNoteTime < this.ctx.currentTime - .08) this.nextNoteTime = this.ctx.currentTime + .02;
      const preset = [
        { beat: .34, bass: [110, 110, 130.8, 98], arp: [440, 523.3, 659.3, 784, 659.3, 523.3, 587.3, 440] },
        { beat: .42, bass: [82.4, 82.4, 98, 73.4], arp: [329.6, 392, 493.9, 587.3, 493.9, 392, 349.2, 329.6] },
        { beat: .28, bass: [110, 116.5, 138.6, 103.8], arp: [440, 554.4, 659.3, 830.6, 659.3, 554.4, 622.3, 440] }
      ][this.bgmIndex] || null;
      if (!preset) return;
      while (this.nextNoteTime < this.ctx.currentTime + .5) {
        const at = this.nextNoteTime - this.ctx.currentTime;
        const step = this.bgmStep;
        const bass = preset.bass[step % preset.bass.length];
        const arp = preset.arp[step % preset.arp.length];
        this.osc('sine', bass, bass, preset.beat * 1.6, .10, at, 0, this.bgmGain);
        if (step % 2 === 0) this.osc('triangle', arp, arp, preset.beat * .9, .045, at, 0, this.bgmGain);
        if (step % 8 === 4) this.osc('sine', arp * 2, arp * 2, .5, .02, at, 0, this.bgmGain);
        this.nextNoteTime += preset.beat;
        this.bgmStep++;
      }
    }
  }

  const Haptics = {
    supported: (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') ||
      !!(root.MonbloBridge && typeof root.MonbloBridge.available === 'function' && root.MonbloBridge.available()),
    enabled: true,
    pulse(pattern) {
      if (!Haptics.enabled || !pattern) return;
      try { if (Haptics.supported) navigator.vibrate(pattern); } catch (e) { /* ignore */ }
      // iOS has no navigator.vibrate: the wrapper's Taptic engine answers here.
      try {
        const b = root.MonbloBridge;
        if (b && typeof b.haptic === 'function') b.haptic(pattern);
      } catch (e) { /* ignore */ }
    }
  };

  root.MonbloSound = { Sound, Haptics, MAX_VOICES };
})(globalThis);
