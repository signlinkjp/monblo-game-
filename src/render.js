/* MONBLO!! No.001-B — board renderer.
   WebGL2 (falls back to WebGL1) draws every cell with a fragment shader:
   metallic gradient, bevel, specular streak, crest from a glyph atlas and a
   colour-blind pattern (solid rim / inner line / dashed rim). Context loss
   switches to a matching Canvas 2D renderer and back when restored. */
(function (root) {
  'use strict';
  const D = root.MonbloData;
  const WEAPONS = D.WEAPONS;
  // Constant per frame: quad corners and one colour per weapon (No.001-D2).
  const CORNERS = [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]];
  const toRgb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const COLORS = WEAPONS.map(w => toRgb(w.color));

  const VERT = `
attribute vec2 a_pos; attribute vec2 a_uv; attribute vec3 a_col;
attribute vec4 a_meta; attribute vec2 a_glyphUv;
varying vec2 vUv; varying vec3 vCol; varying vec4 vMeta; varying vec2 vGUv;
void main(){ vUv=a_uv; vCol=a_col; vMeta=a_meta; vGUv=a_glyphUv;
  gl_Position=vec4(a_pos,0.0,1.0); }`;

  const FRAG = `
precision mediump float;
varying vec2 vUv; varying vec3 vCol; varying vec4 vMeta; varying vec2 vGUv;
uniform sampler2D uAtlas;
uniform float uTime;
uniform float uGlyphCount;
uniform float uQuality;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec2 uv=vUv;
  float alpha=vMeta.x;
  float type=vMeta.y;
  float pattern=vMeta.z;
  float glyph=vMeta.w;
  float r=0.15;
  vec2 d=abs(uv-0.5)-(0.5-r);
  float sdf=length(max(d,0.0))+min(max(d.x,d.y),0.0)-r;
  float aa=0.02+0.03*uQuality;
  float inside=1.0-smoothstep(-aa,aa,sdf);

  if(type<0.5){
    // empty board cell: rounded outline + centre dot (No.001-D2: brighter grid)
    float edge=1.0-smoothstep(0.0,0.034,abs(sdf));
    float dotm=exp(-260.0*dot(uv-0.5,uv-0.5));
    float a=(edge*0.34+dotm*0.20)*alpha;
    gl_FragColor=vec4(vec3(0.42,0.78,1.0),a);
    return;
  }

  vec3 base=vCol*(0.50+0.62*(1.0-uv.y));
  // diagonal specular streak (metal sheen)
  float streak=smoothstep(0.55,0.0,abs((uv.x*0.85+uv.y*0.55)-0.45));
  base+=vec3(0.32,0.36,0.40)*streak*0.45;
  // bevel: light from the top-left
  float edge=1.0-smoothstep(0.0,0.075,-sdf);
  base+=vec3(0.55)*edge*(1.0-uv.y)*0.55;
  base*=1.0-0.32*smoothstep(0.55,1.0,uv.y);
  // inner shadow line
  float inner=1.0-smoothstep(0.0,0.018,abs(sdf+0.085));
  base=mix(base,base*0.55,inner*0.5);
  // brushed metal noise
  float n=hash(floor(uv*vec2(40.0,110.0)));
  base+=vec3(n-0.5)*0.10*uQuality;

  // colour-blind patterns: 0 solid rim / 1 inner line / 2 dashed rim
  float bord=1.0-smoothstep(0.0,0.055,-sdf);
  // bright rim on every block so neighbouring weapons stay separate on a phone
  float rim=1.0-smoothstep(0.0,0.022,abs(sdf));
  base=mix(base,vec3(0.94,0.99,1.0),rim*0.30);
  if(pattern<0.5){
    base+=vec3(0.45,0.55,0.62)*bord*(1.0-uv.y)*0.55;
  }else if(pattern<1.5){
    float line=1.0-smoothstep(0.0,0.014,abs(sdf+0.105));
    base+=vec3(0.62,0.72,0.80)*line*0.55;
  }else{
    float dash=step(0.42,fract((uv.x+uv.y)*8.0));
    base+=vec3(0.60,0.72,0.82)*bord*dash*0.65;
  }

  if(type>1.5&&type<2.5){        // ghost piece (No.001-D2: readable landing preview)
    float dash=step(0.35,fract((uv.x+uv.y)*7.0));
    float a=(inside*0.40+bord*(0.55+0.35*dash)+rim*0.55)*alpha;
    gl_FragColor=vec4(vec3(0.45)+vCol,a);
    return;
  }

  // crest (atlas alpha) with a soft drop shadow
  if(glyph>=0.0){
    vec2 gv=vec2((glyph+vGUv.x)/uGlyphCount, vGUv.y);
    float gm=texture2D(uAtlas,gv).a;
    float gs=texture2D(uAtlas,gv+vec2(0.006,0.010)).a;
    vec3 ink=mix(base*0.35,vec3(0.98,0.99,0.94),0.92);
    base=mix(base,ink,gm*0.92);
    base=mix(base,base*0.45,gs*(1.0-gm)*0.55);
  }
  // gem glint
  vec2 gp=uv-vec2(0.27,0.23);
  float glint=exp(-60.0*dot(gp,gp));
  base+=vec3(1.0,0.98,0.9)*glint*0.55;

  if(type>2.5){                  // active piece: hot pulse + strong rim
    float pulse=0.5+0.5*sin(uTime*0.006);
    base+=vCol*0.35*pulse;
    base+=vec3(0.9)*bord*0.35;
  }else if(type>0.5){
    base+=vec3(0.0);
  }
  gl_FragColor=vec4(base,inside*alpha);
}`;

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }

  class BoardRenderer {
    constructor(canvas, wrap, opts = {}) {
      this.canvas = canvas;
      this.wrap = wrap || canvas.parentElement;
      this.quality = opts.quality == null ? 1 : opts.quality;   // 1 high / 0 low
      this.mode = 'Canvas 2D';
      this.lost = false;
      this.glFailed = false;
      this.verts = new Float32Array(0);
      this.atlasCanvas = root.MonbloGlyph.makeAtlas(64);
      // Canvas 2D fallback surface (hidden unless needed)
      this.fallback = document.createElement('canvas');
      this.fallback.className = canvas.className;
      this.fallback.setAttribute('aria-hidden', 'false');
      // No.001-D2: the fallback used to be a second flex item, so a lost WebGL
      // context drew the board shifted to the right and half off-screen. It now
      // sits exactly on the WebGL canvas.
      Object.assign(this.fallback.style, {
        display: 'none', position: 'absolute', borderRadius: '12px',
        border: '2px solid rgba(125,220,255,.62)', background: '#050d18',
        boxShadow: '0 0 0 3px rgba(6,20,36,.9), 0 0 26px rgba(60,180,255,.42)'
      });
      canvas.insertAdjacentElement('afterend', this.fallback);
      this.ctx2d = this.fallback.getContext('2d');
      try { this.initGL(); } catch (err) { this.glFailed=true; this.mode='Canvas 2D'; this.showFallback(); }
      const lose = (e) => { e.preventDefault(); this.lost = true; this.mode = 'Canvas 2D (WebGL復帰待ち)'; this.showFallback(); };
      const restore = () => {
        this.lost = false;
        try { this.initGL(); this.glFailed=false; this.showGL(); } catch (err) { console.warn(err); this.glFailed = true; }
      };
      canvas.addEventListener('webglcontextlost', lose, false);
      canvas.addEventListener('webglcontextrestored', restore, false);
    }

    showFallback() { this.canvas.style.visibility = 'hidden'; this.fallback.style.display = 'block'; }
    showGL() { this.canvas.style.visibility = 'visible'; this.fallback.style.display = 'none'; }

    initGL() {
      const opts = { alpha: false, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' };
      const gl = this.canvas.getContext('webgl2', opts) || this.canvas.getContext('webgl', opts) || this.canvas.getContext('experimental-webgl', opts);
      if (!gl) throw new Error('no webgl');
      this.gl = gl;
      this.isGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
      gl.useProgram(prog);
      this.prog = prog;

      this.buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      const stride = 13 * 4;
      const attrs = [['a_pos', 2, 0], ['a_uv', 2, 8], ['a_col', 3, 16], ['a_meta', 4, 28], ['a_glyphUv', 2, 44]];
      for (const [name, size, off] of attrs) {
        const loc = gl.getAttribLocation(prog, name);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.atlasCanvas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.uAtlas = gl.getUniformLocation(prog, 'uAtlas');
      this.uTime = gl.getUniformLocation(prog, 'uTime');
      this.uGlyphCount = gl.getUniformLocation(prog, 'uGlyphCount');
      this.uQuality = gl.getUniformLocation(prog, 'uQuality');
      gl.uniform1i(this.uAtlas, 0);
      gl.uniform1f(this.uGlyphCount, root.MonbloGlyph.count);
      this.glReady = true;
      this.mode = this.isGL2 ? 'WebGL2 GPU' : 'WebGL GPU';
      this.showGL();
    }

    setQuality(q) { this.quality = q ? 1 : 0; }
    get dprCap() { return this.quality ? 2 : 1.25; }

    resize() {
      const dpr = Math.min(this.dprCap, root.devicePixelRatio || 1);
      const c = this.canvas, f = this.fallback;
      const w = Math.max(1, Math.round((c.clientWidth || 1) * dpr));
      const h = Math.max(1, Math.round((c.clientHeight || 1) * dpr));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      if (f.width !== w || f.height !== h) { f.width = w; f.height = h; }
      // keep CSS size in sync even when only one is visible; the fallback is
      // pinned to the canvas rect (absolute inside .boardwrap)
      f.style.left = c.offsetLeft + 'px';
      f.style.top = c.offsetTop + 'px';
      f.style.width = c.clientWidth + 'px';
      f.style.height = c.clientHeight + 'px';
      return { w, h, dpr };
    }

    build(game, time) {
      const cols = game.width, rows = game.height;
      const out = [];
      const push = (x, y, color, alpha, type, pattern, glyph) => {
        const [r, g, b] = color;
        const corners = CORNERS;
        for (let c = 0; c < 6; c++) {
          const u = corners[c][0], v = corners[c][1];
          const px = ((x + u) / cols) * 2 - 1;
          const py = 1 - ((y + v) / rows) * 2;
          out.push(px, py, u, v, r, g, b, alpha, type, pattern, glyph, u, v);
        }
      };
      const rgb = (hex) => toRgb(hex);
      const empty = rgb('#12c8ff');
      /* No.001-D2: locked blocks are board cells too. The first WebGL pass only
         pushed empty cells, so every stacked weapon turned invisible after it
         locked (the board looked like holes). Filled cells now carry their own
         weapon colour, colour-blind pattern and crest. */
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const id = game.board[y][x];
          if (id < 0) { push(x, y, empty, 1, 0, 0, -1); continue; }
          if (id === WEAPONS.length) { push(x, y, rgb('#667380'), 1, 1, 1, WEAPONS.length); continue; }
          const w = WEAPONS[id];
          if (!w) { push(x, y, empty, 1, 0, 0, -1); continue; }
          push(x, y, COLORS[id], 1, 1, id % 3, id);
        }
      }
      if (game.piece && game.status === 'playing') {
        const ghost = game.ghost();
        for (const [x, y] of ghost.shape) {
          push(ghost.x + x, ghost.y + y, COLORS[ghost.id] || empty, .8, 2, ghost.id % 3, ghost.id);
        }
        for (const [x, y] of game.piece.shape) push(game.piece.x + x, game.piece.y + y, COLORS[game.piece.id], 1, 3, game.piece.id % 3, game.piece.id);
      }
      return out;
    }

    draw(game, time = 0) {
      const { w, h } = this.resize();
      if (!this.gl || this.lost || this.glFailed) return this.draw2d(game, w, h, time);
      const gl = this.gl;
      const data = this.build(game, time);
      const need = data.length;
      if (this.verts.length !== need) this.verts = new Float32Array(need);
      this.verts.set(data);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0.016, 0.033, 0.063, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.bufferData(gl.ARRAY_BUFFER, this.verts, gl.DYNAMIC_DRAW);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.uniform1f(this.uTime, time);
      gl.uniform1f(this.uQuality, this.quality ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, need / 13);
      this.lastDraw = 'gl';
    }

    // Canvas 2D fallback mirrors the shader look closely enough to stay readable.
    draw2d(game, w, h, time) {
      const ctx = this.ctx2d;
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#040a12'; ctx.fillRect(0, 0, w, h);
      const cols = game.width, rows = game.height;
      const cw = w / cols, ch = h / rows;
      const rr = (x, y, ww, hh, r) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y); ctx.arcTo(x + ww, y, x + ww, y + hh, r);
        ctx.arcTo(x + ww, y + hh, x, y + hh, r); ctx.arcTo(x, y + hh, x, y, r);
        ctx.arcTo(x, y, x + ww, y, r); ctx.closePath();
      };
      const cell = (x, y, id, alpha, kind) => {
        const px = x * cw + cw * .05, py = y * ch + ch * .05, ww = cw * .9, hh = ch * .9;
        if (kind === 'empty') {
          ctx.globalAlpha = .30; ctx.strokeStyle = '#57c4f2'; ctx.lineWidth = Math.max(1, cw * .016);
          rr(px, py, ww, hh, cw * .16); ctx.stroke();
          ctx.globalAlpha = .20; ctx.fillStyle = '#8fdcff';
          ctx.beginPath(); ctx.arc(px + ww / 2, py + hh / 2, cw * .04, 0, 7); ctx.fill();
          return;
        }
        if (id === WEAPONS.length) {
          ctx.globalAlpha=1; ctx.fillStyle='#65717e'; rr(px,py,ww,hh,cw*.12); ctx.fill();
          ctx.strokeStyle='#d5e4ec';ctx.lineWidth=Math.max(1,cw*.035);ctx.stroke();
          ctx.beginPath();ctx.moveTo(px+ww*.25,py+hh*.25);ctx.lineTo(px+ww*.75,py+hh*.75);ctx.moveTo(px+ww*.75,py+hh*.25);ctx.lineTo(px+ww*.25,py+hh*.75);ctx.stroke();return;
        }
        const wp = WEAPONS[id];
        ctx.globalAlpha = alpha;
        if (kind === 'ghost') {
          ctx.setLineDash([cw * .1, cw * .08]); ctx.strokeStyle = wp.color; ctx.lineWidth = Math.max(1, cw * .045);
          rr(px, py, ww, hh, cw * .15); ctx.stroke(); ctx.setLineDash([]);
          ctx.globalAlpha = alpha * .28; ctx.fillStyle = wp.color; ctx.fill();
          ctx.globalAlpha = alpha * .7; ctx.strokeStyle = '#f2fbff'; ctx.lineWidth = Math.max(1, cw * .026);
          rr(px, py, ww, hh, cw * .15); ctx.stroke();
          return;
        }
        const g = ctx.createLinearGradient(px, py, px + ww * .2, py + hh);
        g.addColorStop(0, wp.color); g.addColorStop(.55, wp.color); g.addColorStop(1, '#1d2b3a');
        ctx.fillStyle = g;
        rr(px, py, ww, hh, cw * .15); ctx.fill();
        // bevel + top light
        ctx.save(); rr(px, py, ww, hh, cw * .15); ctx.clip();
        const lg = ctx.createLinearGradient(px, py, px, py + hh * .6);
        lg.addColorStop(0, 'rgba(255,255,255,.42)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = lg; ctx.fillRect(px, py, ww, hh * .6);
        ctx.fillStyle = 'rgba(0,0,0,.30)'; ctx.fillRect(px, py + hh * .72, ww, hh * .3);
        // specular streak
        ctx.globalAlpha = .28; ctx.fillStyle = '#eaf6ff';
        ctx.beginPath(); ctx.moveTo(px - ww * .2, py + hh * .55); ctx.lineTo(px + ww * .55, py - hh * .2);
        ctx.lineTo(px + ww * .8, py - hh * .2); ctx.lineTo(px + ww * .05, py + hh * .55); ctx.closePath(); ctx.fill();
        ctx.restore();
        // bright rim so adjacent blocks stay separate
        ctx.globalAlpha = .45; ctx.strokeStyle = 'rgba(236,250,255,.9)';
        ctx.lineWidth = Math.max(1, cw * .025); rr(px, py, ww, hh, cw * .15); ctx.stroke();
        // colour-blind pattern
        ctx.globalAlpha = .55; ctx.strokeStyle = '#e9f6ff'; ctx.lineWidth = Math.max(1, cw * .02);
        if (wp.id % 3 === 0) { ctx.strokeStyle = 'rgba(240,250,255,.55)'; rr(px, py, ww, hh, cw * .15); ctx.stroke(); }
        if (wp.id % 3 === 1) { ctx.strokeStyle = 'rgba(230,245,255,.5)'; rr(px + ww * .12, py + hh * .12, ww * .76, hh * .76, cw * .1); ctx.stroke(); }
        if (wp.id % 3 === 2) { ctx.setLineDash([cw * .12, cw * .07]); ctx.strokeStyle = 'rgba(235,250,255,.6)'; rr(px, py, ww, hh, cw * .15); ctx.stroke(); ctx.setLineDash([]); }
        // crest
        ctx.globalAlpha = alpha * .95;
        ctx.save();
        ctx.translate(px + ww * .22, py + hh * .21);
        ctx.scale(cw * .56 / 24, ch * .56 / 24);
        root.MonbloGlyph.drawPath(ctx, id, { fill: 'rgba(250,252,246,.94)', stroke: 'rgba(12,20,28,.85)', lineWidth: 1.1 });
        ctx.restore();
        if (kind === 'piece') {
          ctx.globalAlpha = .6 + .3 * Math.sin(time * .006);
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.2, cw * .035);
          rr(px, py, ww, hh, cw * .15); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      };
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const id = game.board[y][x];
        cell(x, y, Math.max(0, id), 1, id < 0 ? 'empty' : 'block');
      }
      if (game.piece && game.status === 'playing') {
        const ghost = game.ghost();
        for (const [x, y] of ghost.shape) cell(ghost.x + x, ghost.y + y, ghost.id, .5, 'ghost');
        for (const [x, y] of game.piece.shape) cell(game.piece.x + x, game.piece.y + y, game.piece.id, 1, 'piece');
      }
      this.lastDraw = '2d';
    }

    // Screen rect of a board cell (CSS px), used by the forge effect.
    cellRect(game, x, y) {
      const r = this.canvas.getBoundingClientRect();
      const cw = r.width / game.width, ch = r.height / game.height;
      return { x: r.left + x * cw, y: r.top + y * ch, w: cw, h: ch };
    }
    boardRect() { return this.canvas.getBoundingClientRect(); }
  }

  root.BoardRenderer = BoardRenderer;
})(globalThis);
