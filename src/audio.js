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
    ui() { this.osc('square', 720, 980, .06, .035); }
    rotate() { if(this.sample('rotate'))return; this.osc('triangle', 520, 700, .07, .05); this.noise(.05, .03, 'highpass', 2600); }
    lock() { if(this.sample('lock'))return; this.osc('sine', 150, 70, .1, .06); this.noise(.06, .04, 'lowpass', 900); }
    forge(id) {
      const w = { 0: 1180, 1: 780, 2: 260, 3: 200, 4: 1320, 5: 660, 6: 990 }[id] || 800;
      this.osc('triangle', w, w * .62, .35, .07);
      this.osc('sine', w * 2.01, w * 1.2, .28, .035);
      this.noise(.22, .05, 'bandpass', 2400, 0, 2.2);
      this.osc('sine', 90, 60, .3, .06, .02);
    }
    launch() { this.noise(.26, .09, 'bandpass', 900, 0, 1.2); this.osc('sawtooth', 420, 1200, .22, .04); }
    impact(id, special) { if(this.sample(special?'quad':'attack'+id,special?2:1))return;
      const heavy = id === 2 || id === 3;
      this.osc('sine', heavy ? 130 : 200, 40, heavy ? .5 : .34, .16);
      this.noise(heavy ? .32 : .2, .14, 'lowpass', heavy ? 1600 : 3200);
      if (id === 4) this.osc('triangle', 900, 500, .18, .06, .18);
      if (id === 6) this.noise(.18, .09, 'highpass', 4200, .06, .8);
      if (id === 0) this.noise(.2, .08, 'highpass', 5200, 0, .6);
      if (special) { this.osc('sawtooth', 300, 900, .5, .06, .05); this.osc('sine', 150, 75, .7, .09); }
    }
    guard() { if(this.sample('guard',2))return; this.osc('triangle', 640, 300, .16, .08); this.noise(.12, .06, 'bandpass', 3000, 0, 3); }
    /* No.001-D3: heart recovered (4-line charges reached the heal threshold). */
    heal() { if(this.sample('heal',2))return; [660, 880, 1320].forEach((f, i) => this.osc('sine', f, f * 1.01, .3, .06, i * .07)); this.noise(.18, .03, 'highpass', 4200, 0, .7); }
    /* No.001-D3: the shield has stored enough charges and will block. */
    shieldReady() { this.osc('triangle', 520, 1040, .22, .05); this.osc('sine', 1560, 1560, .16, .03, .06); }
    perfect() { this.osc('triangle', 1400, 1800, .18, .07); this.osc('sine', 2100, 2600, .12, .04, .03); this.noise(.1, .05, 'highpass', 5000); }
    hurt() { if(this.sample('enemy'+this.bgmIndex,2))return; this.osc('sawtooth', 160, 60, .35, .12); this.noise(.2, .08, 'lowpass', 700); }
    roar(i) { if(this.sample('nextBoss'+i,2))return;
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
    scheduleBgm() {
      if(!this.ctx||!this.bgmOn)return;if(this.ctx.state!=='running'){this.ensure();return;}
      const c=this.ctx,stage=Math.max(0,Math.min(2,this.bgmIndex|0)),unit=30/[124,142,160][stage];
      if(this.nextNoteTime<c.currentTime)this.nextNoteTime=c.currentTime+.05;
      while(this.nextNoteTime<c.currentTime+.36){
        const at=this.nextNoteTime,k=this.bgmStep%8,bar=Math.floor(this.bgmStep/8)%8,rootNote=[38,38,34,36,38,41,34,33][bar],hz=n=>440*2**((n-69)/12);
        const note=(n,d,v,type,cut,end=n)=>{const o=c.createOscillator(),f=c.createBiquadFilter(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(hz(n),at);o.frequency.exponentialRampToValueAtTime(hz(end),at+d);f.type='lowpass';f.frequency.value=cut;g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(v,at+Math.min(.025,d*.2));g.gain.exponentialRampToValueAtTime(.0001,at+d);o.connect(f).connect(g).connect(this.bgmGain);o.start(at);o.stop(at+d+.02);o.onended=()=>{o.disconnect();f.disconnect();g.disconnect();};};
        const drum=(d,v,cut,type='lowpass')=>{const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=this.noiseBuf;f.type=type;f.frequency.value=cut;g.gain.setValueAtTime(v,at);g.gain.exponentialRampToValueAtTime(.0001,at+d);s.connect(f).connect(g).connect(this.bgmGain);s.start(at);s.stop(at+d);s.onended=()=>{s.disconnect();f.disconnect();g.disconnect();};};
        if([0,3,4,6].includes(k)){note(41,.21,.18,'sine',400,25);drum(.18,.075,620);}
        if(k===2||k===6)drum(.13,.055,1700,'bandpass');
        note(rootNote+[0,0,7,0,12,7,0,7][k],unit*.85,.095,'sawtooth',720);
        if(k%2===0){note(rootNote-12,unit*1.6,.10,'triangle',400);note(rootNote+24+[[0,7,12,10],[7,5,3,0],[0,7,12,7],[5,7,10,12],[0,7,15,12],[12,10,7,3],[7,12,10,7],[7,4,1,0]][bar][k/2],unit*1.55,.059,'sawtooth',stage===2?2200:1500);}
        if(k===0||k===4)for(const i of [0,[3,3,4,4,3,4,4,4][bar],7])note(rootNote+24+i,unit*3.6,.032,'sawtooth',1150);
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
