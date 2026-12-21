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
      this.bgmTimer = null; this.bgmStep = 0; this.nextNoteTime = 0; this.bgmIndex = 0; this.samples={}; this.sampleCursor={}; this.activeSamples=new Set(); this.lastSample={};
    }

    unlock() {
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
          this.seGain = this.ctx.createGain(); this.seGain.gain.value = this.seOn?this.seVol:0;
          this.bgmGain = this.ctx.createGain(); this.bgmGain.gain.value = 0;
          this.seGain.connect(this.master);
          this.bgmGain.connect(this.master);
          this.master.connect(this.comp).connect(this.ctx.destination);
          const len = Math.floor(this.ctx.sampleRate * 1);
          this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
          const d = this.noiseBuf.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        } catch (e) { this.mode = 'error'; return false; }
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      if(!this.sampleLoading)this.sampleLoading=this.loadSamples();
      this.unlocked = true;
      this.mode = this.ctx.state;
      return true;
    }

    /* iOS WKWebView may suspend or interrupt the context when the app goes to
       the background, after the silent switch changes, or after a long idle.
       Calling this from every user gesture and on foreground keeps BGM and SE
       coming back without a relaunch (No.001-D2). */
    ensure() {
      if (!this.ctx) return this.unlock();
      if (this.ctx.state !== 'running') {
        this.ctx.resume().then(() => { this.mode = this.ctx.state; }).catch(() => {});
      }
      return true;
    }

    setMuted(m) { this.settings.muted = !!m; if (this.master) this.master.gain.value = m ? 0 : this.settings.volume; }
    setVolume(v) { this.settings.volume = Math.max(0, Math.min(1, v)); if (this.master && !this.settings.muted) this.master.gain.value = this.settings.volume; }
    setSeEnabled(v) { this.seOn=!!v;if(!v)this.stopSamples();if(this.seGain)this.seGain.gain.value=this.seOn?this.seVol:0; }
    stopSamples(){for(const entry of this.activeSamples){try{entry.source.stop();}catch{}}this.activeSamples.clear();}
    setSeVolume(v) { this.seVol = Math.max(0, Math.min(1, v)); if (this.seGain) this.seGain.gain.value = this.seOn?this.seVol:0; }
    setBgmEnabled(v) { this.bgmOn = !!v; this.setBgmVolume(this.bgmVol); if (!v) this.stopBgm(); }
    setBgmVolume(v) { this.bgmVol = Math.max(0, Math.min(1, v)); if(this.bgmGain){this.bgmGain.gain.cancelScheduledValues(this.ctx.currentTime);this.bgmGain.gain.value=this.bgmOn?this.bgmVol*.30:0;} }
    get enabled() { return this.unlocked && this.ctx && !this.settings.muted; }
    get seEnabled() { return this.enabled && this.seOn; }

    voice() {
      if (!this.seEnabled || this.voices >= MAX_VOICES) return null;
      this.voices++;
      setTimeout(() => { this.voices = Math.max(0, this.voices - 1); }, 60);
      return this.ctx.currentTime;
    }

    osc(type, f0, f1, dur, gain = .12, when = 0, detune = 0, target) {
      const t = this.voice(); if (t === null) return;
      const c = this.ctx, at = t + when;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, at);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
      o.detune.value = detune;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002, gain), at + Math.min(.02, dur * .2));
      g.gain.exponentialRampToValueAtTime(.0001, at + dur);
      o.connect(g).connect(target || this.seGain);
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

    async loadSamples() {
      await Promise.all(Object.entries(root.MONBLO_SE||{}).map(async ([key,b64])=>{
        try{const raw=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));this.samples[key]=await this.ctx.decodeAudioData(raw.buffer);}catch(e){console.warn('SE fallback',key);}
      }));
    }
    sample(key,priority=1) {
      if(!this.seEnabled)return false;
      const list=(root.MONBLO_SE_MAP||{})[key];if(!list?.length)return false;
      const now=this.ctx.currentTime;if((key==='lock'||key==='rotate')&&now-(this.lastSample[key]??-10)<.065)return true;
      const i=this.sampleCursor[key]||0,buf=this.samples[list[i%list.length]];if(!buf)return false;this.sampleCursor[key]=i+1;this.lastSample[key]=now;
      if(this.activeSamples.size>=8){const victim=[...this.activeSamples].find(v=>v.priority<priority)||(priority===2?[...this.activeSamples][0]:null);if(!victim)return true;try{victim.source.stop();}catch{}this.activeSamples.delete(victim);}
      const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();source.buffer=buf;gain.gain.value=priority===2?.50:key==='lock'||key==='rotate'?.20:.36;
      source.connect(gain).connect(this.seGain);const entry={source,priority};this.activeSamples.add(entry);source.onended=()=>{this.activeSamples.delete(entry);source.disconnect();gain.disconnect();};source.start();
      if(priority===2&&this.bgmOn&&this.bgmTimer){const g=this.bgmGain.gain;g.cancelScheduledValues(now);g.setTargetAtTime(this.bgmVol*.15,now,.025);g.setTargetAtTime(this.bgmVol*.30,now+.28,.15);}
      return true;
    }
    // ---- SE ---------------------------------------------------------------
    /* No.001-D11: brighter SE set. High-passed clicks, chimes and air instead of
       sub-bass drops; the lowest voice of the clear chime is G4 (392 Hz). */
    ui() { this.osc('triangle', 880, 1040, .055, .04); this.osc('sine', 1320, 1560, .045, .02, .012); }
    rotate() { if(this.sample('rotate'))return; this.osc('triangle', 620, 820, .07, .05); this.noise(.05, .03, 'highpass', 3200); }
    lock() { if(this.sample('lock'))return; this.osc('triangle', 380, 300, .06, .045); this.osc('sine', 760, 620, .05, .022, .01); this.noise(.04, .035, 'highpass', 2800, 0, .8); }
    forge(id) {
      const w = { 0: 1180, 1: 880, 2: 560, 3: 480, 4: 1320, 5: 740, 6: 990 }[id] || 820;
      this.osc('triangle', w, w * .72, .32, .07);
      this.osc('sine', w * 2.01, w * 1.4, .26, .035);
      this.noise(.22, .05, 'bandpass', 2800, 0, 2.2);
      this.osc('sine', w * 3, w * 3.6, .16, .018, .05);
    }
    launch() { this.noise(.24, .085, 'bandpass', 1400, 0, 1.2); this.osc('sawtooth', 520, 1250, .2, .035); this.osc('sine', 1100, 1700, .16, .025, .03); }
    /* No.001-D11: block-erase / weapon hit chime — a crystal pop that climbs a
       major scale with the combo (C5 -> C6). No sub-bass "zushin" body. */
    impact(id, special, combo = 0) {
      if (this.sample(special ? 'quad' : 'attack' + id, special ? 2 : 1)) return;
      const scale = [0, 2, 4, 5, 7, 9, 11, 12];
      const step = scale[Math.max(0, Math.min(7, ((combo | 0) || 1) - 1))];
      const base = 523.25 * 2 ** (step / 12);
      this.osc('triangle', base, base * 1.02, .22, .115);          // marimba-pop body
      this.osc('sine', base * 2, base * 2.01, .2, .055, .008);     // octave shine
      this.osc('sine', base * 1.5, base * 3, .085, .04);           // quick upward flick
      this.noise(.15, .05, 'highpass', 5200, 0, .7);               // airy sparkle
      if (id === 0) this.noise(.14, .045, 'highpass', 7200, .02, .6);
      if (id === 4) this.osc('sine', base * 4, base * 3.2, .2, .028, .04);
      if (id === 6) this.osc('sine', base * 3, base * 4, .14, .025, .03);
      if (id === 2 || id === 3) { this.osc('triangle', base * .75, base * .75, .2, .05, .02); this.osc('sine', base * 1.25, base * 1.25, .16, .028, .025); }
      if (special) {
        [1, 1.25, 1.5, 2].forEach((m, i) => this.osc('sine', base * m, base * m * 1.004, .3, .048, .04 + i * .05));
        this.osc('triangle', base * 2, base * 2.01, .34, .035, .16);
      }
    }
    guard() { if(this.sample('guard',2))return; this.osc('triangle', 880, 660, .14, .06); this.osc('sine', 1320, 1760, .1, .03, .02); this.noise(.1, .05, 'highpass', 4200, 0, .8); }
    /* No.001-D3: heart recovered (4-line charges reached the heal threshold). */
    heal() { if(this.sample('heal',2))return; [660, 880, 1320].forEach((f, i) => this.osc('sine', f, f * 1.01, .3, .06, i * .07)); this.noise(.18, .03, 'highpass', 4200, 0, .7); }
    /* No.001-D3: the shield has stored enough charges and will block. */
    shieldReady() { this.osc('triangle', 520, 1040, .22, .05); this.osc('sine', 1560, 1560, .16, .03, .06); }
    perfect() { this.osc('triangle', 1400, 1800, .18, .07); this.osc('sine', 2100, 2600, .12, .04, .03); this.noise(.1, .05, 'highpass', 5000); }
    hurt() { if(this.sample('enemy'+this.bgmIndex,2))return; this.osc('sawtooth', 220, 110, .3, .1); this.osc('square', 247, 185, .18, .03, .02); this.noise(.18, .07, 'bandpass', 1100, 0, .8); }
    roar(i) { if(this.sample('nextBoss'+i,2))return;
      const base = [98, 78, 110][i] || 98;
      this.osc('sawtooth', base, base * .72, 1.05, .1);
      this.osc('sawtooth', base * 1.5, base, .95, .065, .05, 7);
      this.osc('sawtooth', base * 2.02, base * 1.35, .9, .035, .04, 11);
      this.noise(.9, .07, 'bandpass', 1200, 0, .9);
    }
    defeat() {
      this.noise(.45, .06, 'highpass', 4200);
      [880, 740, 622, 523].forEach((f, i) => this.osc('triangle', f, f * .99, .28, .055, i * .06));
      this.osc('sine', 330, 220, .5, .05, .04);
      this.osc('sine', 1320, 1760, .25, .03, .22);
    }
    win() { [523, 659, 784, 1046].forEach((f, i) => this.osc('triangle', f, f, .45, .07, i * .12)); [1568, 2093].forEach((f, i) => this.osc('sine', f, f, .3, .03, .48 + i * .09)); }
    lose() { [392, 330, 262].forEach((f, i) => { this.osc('triangle', f, f * .98, .5, .055, i * .16); this.osc('sine', f * 2, f * 2, .3, .02, i * .16); }); }
    buff() { this.osc('triangle', 880, 1320, .16, .05); this.osc('sine', 1320, 1760, .12, .03, .04); }

    // ---- BGM (scheduled loop, no gameplay dependency) ---------------------
    startBgm(index = 0) {
      this.bgmIndex = index;
      if (!this.ctx || !this.bgmOn) return;
      if (this.bgmTimer) return;
      this.ensure();
      this.bgmStep = 0;
      this.nextNoteTime = this.ctx.currentTime + .12;
      this.scheduleBgm();this.bgmTimer = setInterval(() => this.scheduleBgm(), 75);
      this.setBgmVolume(this.bgmVol);
    }
    stopBgm() {
      if (this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer = null; }
      if (this.bgmGain) { this.bgmGain.gain.cancelScheduledValues(this.ctx.currentTime);this.bgmGain.gain.value = 0; }
    }
    /* No.001-D11: bright, upbeat puzzle-battle loop in C major
       (I-V-vi-IV / I-V-IV-V). The bass stays in C3-A3 (131-220 Hz) and the
       melody/arpeggio sit in C5-C6, so nothing drops into the old sub-bass. */
    static get BGM_PROG() {
      return [
        { root: 48, chord: [60, 64, 67], arp: [72, 76, 79, 84], mel: [76, 79, 84, 0, 83, 79, 76, 0] },   // C
        { root: 55, chord: [59, 62, 67], arp: [71, 74, 79, 83], mel: [74, 79, 83, 0, 81, 79, 74, 0] },   // G
        { root: 57, chord: [57, 60, 64], arp: [69, 72, 76, 81], mel: [76, 81, 84, 0, 83, 81, 76, 0] },   // Am
        { root: 53, chord: [57, 60, 65], arp: [69, 72, 77, 81], mel: [77, 81, 84, 0, 81, 79, 77, 0] },   // F
        { root: 48, chord: [60, 64, 67], arp: [72, 76, 79, 84], mel: [76, 79, 84, 88, 86, 84, 79, 0] },  // C
        { root: 55, chord: [59, 62, 67], arp: [71, 74, 79, 83], mel: [74, 79, 83, 86, 83, 79, 86, 0] },  // G
        { root: 53, chord: [57, 60, 65], arp: [69, 72, 77, 81], mel: [77, 81, 84, 89, 88, 86, 84, 81] }, // F
        { root: 55, chord: [59, 62, 67], arp: [71, 74, 79, 83], mel: [79, 83, 86, 91, 86, 83, 79, 0] }    // G
      ];
    }
    scheduleBgm() {
      if(!this.ctx||!this.bgmOn)return;if(this.ctx.state!=='running'){this.ensure();return;}
      const c=this.ctx,stage=Math.max(0,Math.min(2,this.bgmIndex|0)),unit=30/[126,144,162][stage];
      if(this.nextNoteTime<c.currentTime)this.nextNoteTime=c.currentTime+.05;
      const PROG=Sound.BGM_PROG,ARP=[0,1,2,3,2,1,2,1],BASS=[0,0,7,0,12,7,0,7];
      while(this.nextNoteTime<c.currentTime+.36){
        const at=this.nextNoteTime,k=this.bgmStep%8,bar=Math.floor(this.bgmStep/8)%8,P=PROG[bar],hz=n=>440*2**((n-69)/12);
        const note=(n,d,v,type,cut,end=n)=>{const o=c.createOscillator(),f=c.createBiquadFilter(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(hz(n),at);o.frequency.exponentialRampToValueAtTime(hz(end),at+d);f.type='lowpass';f.frequency.value=cut;g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(v,at+Math.min(.022,d*.2));g.gain.exponentialRampToValueAtTime(.0001,at+d);o.connect(f).connect(g).connect(this.bgmGain);o.start(at);o.stop(at+d+.02);o.onended=()=>{o.disconnect();f.disconnect();g.disconnect();};};
        const drum=(d,v,cut,type='lowpass')=>{const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=this.noiseBuf;f.type=type;f.frequency.value=cut;g.gain.setValueAtTime(v,at);g.gain.exponentialRampToValueAtTime(.0001,at+d);s.connect(f).connect(g).connect(this.bgmGain);s.start(at);s.stop(at+d);s.onended=()=>{s.disconnect();f.disconnect();g.disconnect();};};
        // light bouncy kick (165 -> 110 Hz): groove without sub-bass
        if(k===0||k===4)note(52,.085,.075,'triangle',600,45);
        if(k===2||k===6)note(52,.05,.035,'triangle',600,45);
        // snare-ish clap and airy off-beat hi-hat
        if(k===2||k===6)drum(.09,.05,2300,'bandpass');
        if(k%2===1)drum(.035,.028,7200,'highpass');
        // bouncing bass in C3-A3
        note(P.root+BASS[k],unit*.86,.085,'triangle',650);
        // warm chord pad on beats 1 and 3
        if(k===0||k===4)for(const n of P.chord)note(n,unit*3.2,.03,'triangle',2200);
        // sparkling sine arpeggio + lead melody with an octave shimmer
        const an=P.arp[ARP[k]];
        note(an,unit*.6,.03,'sine',5000);
        if(stage===2)note(an+12,unit*.45,.012,'sine',7000);
        const m=P.mel[k];
        if(m){note(m,unit*.86,.058,'triangle',3400);note(m+12,unit*.8,.014,'sine',5600);}
        this.nextNoteTime+=unit;this.bgmStep++;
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
