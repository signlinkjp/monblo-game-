/* MONBLO!! No.001-B — boss stage renderer.
   The selected 2D boss art is drawn on a subdivided GPU mesh whose vertex shader
   deforms it (breathing, roar jaw, attack lunge, hit ripple, stagger, defeat
   dissolve) and whose fragment shader adds relief from a luminance pseudo-normal,
   rim light, emissive hot spots and the hit flash. This is 2D art + shader mesh
   deformation — NOT a skeletal 3D/GLB model (see reports/no001b-verification.md). */
(function (root) {
  'use strict';

  const VERT = `
attribute vec2 a_pos; attribute vec2 a_uv;
uniform float uTime; uniform float uMode; uniform float uModeT;
uniform float uHit; uniform float uIntensity; uniform vec2 uMouth;
uniform vec2 uFit; uniform vec2 uShift; uniform float uAspect;
varying vec2 vUv;
void main(){
  vec2 uv=a_uv; vUv=uv;
  vec2 p=a_pos;
  float t=uTime*0.001;
  // idle breathing
  float breath=sin(t*1.7)*0.012;
  p.y*=1.0+breath; p.x*=1.0-breath*0.45;
  // jaw weight around the mouth point
  float jaw=exp(-9.0*dot((uv-uMouth)*vec2(1.5,2.2),(uv-uMouth)*vec2(1.5,2.2)));
  if(uMode>0.5&&uMode<1.5){            // roar
    float s=sin(t*15.0);
    p.y-=jaw*0.11*uIntensity*s;
    p.x+=jaw*0.03*uIntensity*s;
    p*=1.0+0.02*uIntensity;
  }else if(uMode>1.5&&uMode<2.5){      // attack lunge
    float k=sin(uModeT*3.14159);
    p*=1.0+0.075*uIntensity*k;
    p.y-=0.09*uIntensity*k;
    p.x+=sin(t*40.0)*0.006*uIntensity;
  }
  // stagger tilt
  if(uMode>3.5&&uMode<4.5){
    p.x+=uv.y*0.10*uModeT; p.y-=0.02*uModeT;
  }
  // defeat: sink and sag
  if(uMode>4.5){
    p.y-=0.22*uModeT; p.x*=1.0+0.06*uModeT;
  }
  // hit ripple from the impact point
  float d=length((uv-vec2(0.5,0.45))*vec2(uAspect,1.0));
  p+=normalize(uv-vec2(0.5,0.45)+0.0001)*sin(d*24.0-t*34.0)*0.022*uHit;
  gl_Position=vec4(p*uFit+uShift,0.0,1.0);
}`;

  const FRAG = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uFlash;
uniform float uDissolve;
uniform float uTime;
uniform vec3 uRim;
uniform vec3 uEmissive;
uniform vec3 uHitCol;
uniform float uQuality;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float lum(vec3 c){ return dot(c,vec3(0.299,0.587,0.114)); }
void main(){
  vec2 uv=vUv;
  vec4 tex=texture2D(uTex,uv);
  vec3 c=tex.rgb;
  // relief from the luminance gradient (cheap pseudo-normal)
  float lC=lum(c);
  float lX=lum(texture2D(uTex,uv+vec2(uTexel.x,0.0)).rgb);
  float lY=lum(texture2D(uTex,uv+vec2(0.0,uTexel.y)).rgb);
  vec3 n=normalize(vec3((lC-lX)*5.0,(lC-lY)*5.0,0.55));
  vec3 L=normalize(vec3(-0.45,0.65,0.62));
  float diff=clamp(dot(n,L),0.0,1.0);
  c*=0.92+0.32*diff;
  // rim light on high-curvature edges
  float rim=pow(1.0-clamp(n.z,0.0,1.0),2.2);
  c+=uRim*rim*0.64;
  // emissive hot spots (eyes, molten cracks, jewels)
  float hot=smoothstep(0.62,0.96,lC);
  c+=uEmissive*hot*0.38;
  c=pow(max(c,vec3(0.0)),vec3(0.88));
  // hit flash
  c=mix(c,uHitCol,uFlash*0.65);
  // defeat dissolve with embers
  if(uDissolve>0.001){
    float nz=hash(floor(uv*120.0));
    float cut=step(uDissolve*1.12,nz+0.12);
    c=mix(c,uEmissive*1.2, uDissolve*0.5);
    if(cut<0.5) discard;
    c+=uEmissive*0.6*uDissolve;
  }
  float e2=length((uv-0.5)*vec2(1.02,1.0));
  float edge=1.0-smoothstep(0.40,0.55,e2);
  gl_FragColor=vec4(c,edge);
}`;

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }
  const hexToRgb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

  class BossRenderer {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.quality = opts.quality == null ? 1 : opts.quality;
      this.mode = 'Canvas 2D';
      this.state = 'idle';
      this.stateAt = 0;
      this.intensity = 1;
      this.hitAmp = 0;
      this.flash = 0;
      this.dissolve = 0;
      this.boss = null;
      this.img = null;
      this.fallback = document.createElement('canvas');
      this.fallback.className = canvas.className + ' bossFallback';
      this.fallback.style.display = 'none';
      canvas.insertAdjacentElement('afterend', this.fallback);
      this.ctx2d = this.fallback.getContext('2d');
      try { this.initGL(); } catch (e) { console.warn('boss gl fallback', e); this.glFailed = true; this.canvas.style.visibility = 'hidden'; this.fallback.style.display = 'block'; }
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault(); this.lost = true; this.canvas.style.visibility = 'hidden'; this.fallback.style.display = 'block';
      });
      canvas.addEventListener('webglcontextrestored', () => {
        try { this.initGL(); if (this.img) this.upload(this.img); this.lost = false; this.canvas.style.visibility = 'visible'; this.fallback.style.display = 'none'; } catch (e) { this.glFailed = true; }
      });
    }

    initGL() {
      const opts = { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' };
      const gl = this.canvas.getContext('webgl2', opts) || this.canvas.getContext('webgl', opts) || this.canvas.getContext('experimental-webgl', opts);
      if (!gl) throw new Error('no webgl');
      this.gl = gl;
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      this.prog = prog;
      // subdivided grid mesh (32 x 24 quads) for the deformation
      const COLS = 32, ROWS = 24, v = [];
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const x0 = (x / COLS) * 2 - 1, x1 = ((x + 1) / COLS) * 2 - 1;
        const y0 = 1 - (y / ROWS) * 2, y1 = 1 - ((y + 1) / ROWS) * 2;
        const u0 = x / COLS, u1 = (x + 1) / COLS, v0 = y / ROWS, v1 = (y + 1) / ROWS;
        v.push(x0, y0, u0, v0, x1, y0, u1, v0, x0, y1, u0, v1,
          x0, y1, u0, v1, x1, y0, u1, v0, x1, y1, u1, v1);
      }
      this.mesh = new Float32Array(v);
      this.verts = this.mesh.length / 4;
      this.buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.bufferData(gl.ARRAY_BUFFER, this.mesh, gl.STATIC_DRAW);
      const aPos = gl.getAttribLocation(prog, 'a_pos'), aUv = gl.getAttribLocation(prog, 'a_uv');
      gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(aUv); gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.u = {};
      for (const n of ['uTime', 'uMode', 'uModeT', 'uHit', 'uIntensity', 'uMouth', 'uFit', 'uShift', 'uAspect', 'uFlash', 'uDissolve', 'uRim', 'uEmissive', 'uHitCol', 'uTexel', 'uQuality', 'uTex']) this.u[n] = gl.getUniformLocation(prog, n);
      this.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.mode = 'WebGL GPU (2D shader mesh)';
      this.glFailed = false;
    }

    upload(img) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      // Image row 0 is the top of the boss art and the mesh maps v=0 to the top
      // row of the quad, so the texture must NOT be flipped on upload
      // (flipping here drew every boss upside down: head at the bottom).
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.texW = img.width; this.texH = img.height;
    }

    setBoss(def, src, onReady) {
      this.boss = def;
      const img = new Image(); this.pendingImage = img;
      img.decoding = 'async';
      img.onload = () => {
        if (this.pendingImage !== img) return;
        this.img = img;
        if (this.gl && !this.lost) { try { this.upload(img); } catch (e) { console.warn(e); } }
        if (onReady) onReady(img);
      };
      img.src = src;
      this.state = 'idle'; this.stateAt = performance.now();
      this.hitAmp = 0; this.flash = 0; this.dissolve = 0;
    }

    setState(name, { intensity = 1, at = performance.now() } = {}) {
      this.state = name; this.stateAt = at; this.intensity = intensity;
      this.stateDur = { idle: 1e9, roar: 1200, attack: 650, hit: 380, stagger: 950, defeat: 1400 }[name] || 600;
    }
    hit(strength = 1) { this.hitAmp = Math.min(1.6, this.hitAmp + strength); this.flash = Math.min(1, this.flash + 0.65 * strength); }

    draw(time, dt = 16) {
      const c = this.canvas;
      const dpr = Math.min(this.quality ? 2 : 1.25, root.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const f = this.fallback; f.width = w; f.height = h;
      f.style.width = c.clientWidth + 'px'; f.style.height = c.clientHeight + 'px';
      const t = time;
      // decay hit/flash
      this.hitAmp = Math.max(0, this.hitAmp - dt * 0.0035);
      this.flash = Math.max(0, this.flash - dt * 0.004);
      const st = this.state;
      let mode = 0;
      if (st === 'roar') mode = 1; else if (st === 'attack') mode = 2; else if (st === 'hit') mode = 3;
      else if (st === 'stagger') mode = 4; else if (st === 'defeat') mode = 5;
      const elapsed = time - this.stateAt;
      const modeT = Math.min(1, Math.max(0, elapsed / (this.stateDur || 600)));
      let dissolve = 0;
      if (st === 'defeat') dissolve = modeT;
      this.dissolve = dissolve;
      // aspect fit inside the canvas
      const aspect = (this.texW && this.texH) ? this.texW / this.texH : 1.1;
      const canvasAspect = w / h;
      let fitX = 1, fitY = 1;
      if (canvasAspect > aspect) fitX = aspect / canvasAspect; else fitY = canvasAspect / aspect;
      fitY *= 0.84; fitX *= 0.84;
      this._fit = { fitX, fitY, aspect, canvasAspect, w, h };

      if (this.gl && !this.lost && !this.glFailed) {
        const gl = this.gl;
        gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(this.prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.tex);
        gl.uniform1i(this.u.uTex, 0);
        gl.uniform1f(this.u.uTime, t);
        gl.uniform1f(this.u.uMode, mode);
        gl.uniform1f(this.u.uModeT, modeT);
        gl.uniform1f(this.u.uHit, this.hitAmp);
        gl.uniform1f(this.u.uIntensity, this.intensity);
        const m = (this.boss && this.boss.mouth) || [0.5, 0.45];
        // mouth is given in image UV (y down) and the texture is no longer
        // flipped, so v matches the image y directly
        gl.uniform2f(this.u.uMouth, m[0], m[1]);
        gl.uniform2f(this.u.uFit, fitX, fitY);
        gl.uniform2f(this.u.uShift, 0, -0.05);
        gl.uniform1f(this.u.uAspect, aspect);
        gl.uniform1f(this.u.uFlash, this.flash);
        gl.uniform1f(this.u.uDissolve, dissolve);
        gl.uniform3fv(this.u.uRim, this.boss ? hexToRgb(this.boss.palette.rim) : [0.6, 0.85, 1]);
        gl.uniform3fv(this.u.uEmissive, this.boss ? hexToRgb(this.boss.palette.emissive) : [0.2, 0.7, 1]);
        gl.uniform3fv(this.u.uHitCol, this.boss ? hexToRgb(this.boss.palette.hit) : [1, 1, 1]);
        gl.uniform2f(this.u.uTexel, 1 / (this.texW || 512), 1 / (this.texH || 512));
        gl.uniform1f(this.u.uQuality, this.quality ? 1 : 0);
        gl.drawArrays(gl.TRIANGLES, 0, this.verts);
        this.mode = 'WebGL GPU (2D shader mesh)';
        this.lastDraw = 'gl';
        return;
      }
      // Canvas 2D fallback: same transforms without per-pixel relief/dissolve
      const ctx = this.ctx2d;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (!this.img) return;
      ctx.save();
      ctx.globalAlpha = 1 - dissolve * 0.85;
      const iw = w * fitX, ih = h * fitY;
      const cx = w / 2, cy = h / 2;
      const breath = 1 + Math.sin(t * 0.0017) * 0.01;
      const lunge = mode === 2 ? 1 + 0.05 * Math.sin(modeT * Math.PI) : 1;
      const tilt = mode === 4 ? modeT * 0.06 : 0;
      ctx.translate(cx, cy + h * 0.025 + (mode === 2 ? -h * 0.02 * Math.sin(modeT * Math.PI) : 0));
      ctx.rotate(tilt);
      ctx.scale(breath * lunge, breath * lunge);
      ctx.filter = `brightness(${1.13 + this.flash * 0.65}) saturate(${1.04 - this.flash * 0.35})`;
      ctx.drawImage(this.img, -iw / 2, -ih / 2, iw, ih);
      ctx.restore();
      this.mode = 'Canvas 2D';
      this.lastDraw = '2d';
    }
  }

  root.BossRenderer = BossRenderer;
})(globalThis);
