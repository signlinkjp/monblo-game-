/* No.001-D5 tests: the boss is a real 3D rig (procedural meshes + WebGL2 depth
   shading), the sword / shield pads are the redrawn high-detail versions and the
   single-file build still ships everything. Geometry is checked headlessly by
   requiring src/monsters.js (it exposes Monblo3DGeo for tests). */
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src', 'style.css'), 'utf8');
const src = fs.readFileSync(path.join(root, 'src', 'monsters.js'), 'utf8');

// Loading monsters.js in node is safe: it only defines the class and the geo helpers.
require('../src/monsters.js');
const G = globalThis.Monblo3DGeo;

function buildParts(i) {
  const parts = {};
  const meta = G.build(i, parts);
  return { parts, meta };
}
function bbox(acc) {
  const b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (let i = 0; i < acc.pos.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      b.min[k] = Math.min(b.min[k], acc.pos[i + k]);
      b.max[k] = Math.max(b.max[k], acc.pos[i + k]);
    }
  }
  return b;
}

test('D5: the boss renders a real 3D mesh with a depth buffer (no 2D card)', () => {
  a.ok(/gl\.enable\(gl\.DEPTH_TEST\)/.test(src), 'depth test enabled');
  a.ok(/uProj/.test(src) && /uView/.test(src) && /uModel/.test(src), 'perspective camera matrices');
  a.ok(/drawElements/.test(src), 'indexed triangle drawing');
  a.ok(!/UNPACK_FLIP_Y_WEBGL/.test(src), 'no boss texture to flip (3D path is procedural)');
  a.ok(!/2D shader mesh/.test(src), 'the old 2D shader-mesh label is gone');
  for (const k of ['uNrmMat', 'uRimC', 'uSpec', 'uGloss', 'uDissolve', 'uFlash']) a.ok(src.includes(k), k);
});

test('D5: three bosses are built from procedural meshes with enough geometry', () => {
  for (let i = 0; i < 3; i++) {
    const { parts, meta } = buildParts(i);
    let tris = 0, meshes = 0;
    for (const key of Object.keys(parts)) {
      const p = parts[key];
      meshes++;
      tris += p.idx.length / 3;
      a.ok(p.pos.length > 0, key + ' has vertices');
      a.equal(p.pos.length / 3, p.nrm.length / 3, key + ' has one normal per vertex');
      let maxIdx = 0;
      for (const v of p.idx) maxIdx = Math.max(maxIdx, v);
      a.ok(maxIdx < p.pos.length / 3, key + ' indices stay in range');
      for (let n = 0; n < p.nrm.length; n += 3) {
        const l = Math.hypot(p.nrm[n], p.nrm[n + 1], p.nrm[n + 2]);
        a.ok(Math.abs(l - 1) < 0.05, key + ' normals are unit length');
      }
    }
    a.ok(tris > 2500, 'boss ' + i + ' has ' + tris + ' triangles');
    a.ok(meshes >= 8, 'boss ' + i + ' is a rig of ' + meshes + ' parts');
    a.equal(meta.eyes.length, 2, 'two eye anchors for the glow pass');
    a.ok(meta.ground[1] < -0.9, 'ground anchor sits under the model');
    a.ok(meta.core || i === 0, 'magma / dragon glow from a core');
  }
});

test('D5: the head sits above the body and the horns above the head (upright rig)', () => {
  for (let i = 0; i < 3; i++) {
    const { parts } = buildParts(i);
    let headTop = -Infinity, bodyBottom = Infinity, bodyTop = -Infinity;
    for (const key of Object.keys(parts)) {
      const p = parts[key];
      const b = bbox(p);
      if (p.group === 'head') headTop = Math.max(headTop, b.max[1]);
      if (p.group === 'body') { bodyBottom = Math.min(bodyBottom, b.min[1]); bodyTop = Math.max(bodyTop, b.max[1]); }
    }
    a.ok(headTop > 0.7, 'boss ' + i + ': head group reaches the crown (' + headTop.toFixed(2) + ')');
    a.ok(bodyBottom < -1.0, 'boss ' + i + ': body reaches the ground (' + bodyBottom.toFixed(2) + ')');
    a.ok(headTop > bodyTop, 'boss ' + i + ': head is above the torso');
  }
});

test('D5: the sword pad is a bladed hilt with a grip, guard and gem', () => {
  for (const k of ['bladeTip', 'bladeEdge', 'bladeFuller', 'bladeGlow']) a.ok(html.includes(k), k + ' present');
  for (const k of ['grip', 'gripGem', 'guard']) a.ok(html.includes('class="' + k + '"'), k + ' present');
  a.ok(/\.pad\.soft \.bladeFuller/.test(css), 'fuller styled');
  a.ok(/\.pad\.launch \.gripGem/.test(css), 'grip gem styled');
  a.ok(/repeating-linear-gradient\(45deg,#1c1206/.test(css), 'wrapped grip texture');
  a.ok(/\.pad\.soft\.pressed \.bladeGlow\{opacity:1\}/.test(css), 'blade glows while held');
});

test('D5: the shield is redrawn in layers with a gold rim, rune ring and gem', () => {
  a.ok(/class="shieldAura"/.test(html), 'aura layer');
  for (const id of ['sg', 'sglow', 'eg', 'gem', 'sheen']) a.ok(html.includes('id="' + id + '"'), id + ' gradient');
  a.ok(/rune ring/.test(html) && /stroke-dasharray/.test(html), 'rune ring');
  a.ok(/\.shieldAura/.test(css) && /#shield\.ready \.shieldAura/.test(css), 'aura + ready glow');
  a.ok(/auraPulse/.test(css), 'ready pulse animation');
});

test('D5: the build still inlines the 3D renderer into one file', () => {
  const dist = path.join(root, 'dist', 'MONBLO.html');
  if (!fs.existsSync(dist)) {       // CI runs `npm test` before the build step
    require('child_process').execFileSync(process.execPath, [path.join(root, 'build.js')], { cwd: root });
  }
  a.ok(fs.existsSync(dist), 'dist/MONBLO.html exists');
  const built = fs.readFileSync(dist, 'utf8');
  a.ok(built.includes('WebGL2 3D'), 'the built file carries the 3D renderer');
  a.ok(built.includes('Monblo3DGeo'), 'geometry helpers inlined');
  a.ok(!/https?:\/\//.test(built), 'no external URL in the build');
});
