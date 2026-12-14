/* MONBLO!! No.001-D5 — real 3D boss renderer.
   The boss is a real 3D model: procedural meshes (ellipsoids / superellipsoids /
   lathed horns and teeth / swept tubes / boxes) assembled into a rig, drawn by a
   WebGL2 renderer with a perspective camera, depth buffer, three-light
   Blinn-Phong shading, specular gloss, Fresnel rim light, procedural rock / ice
   / scale surfaces, emissive eyes and a cast ground shadow. Bone-like groups
   animate in real time: breathing, roar (jaw + head), attack lunge, hit
   reaction, stagger and a defeat dissolve. A Canvas 2D image fallback is kept
   for devices without WebGL (and for the context-lost case).
   No texture is needed for the 3D path — every surface is procedural — so the
   old upside-down texture bug cannot come back; orientation is locked by
   tests/verify_orientation.py through projected head / eye / ground anchors. */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- mat4 ----
  const M4 = {
    ident() { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
    mul(a, b) {
      const o = new Float32Array(16);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
      }
      return o;
    },
    trans(x, y, z) { const m = M4.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
    scale(x, y, z) { const m = M4.ident(); m[0] = x; m[1] = 0; m[2] = 0; m[5] = y; m[10] = z; return m; },
    rx(a) {
      const c = Math.cos(a), s = Math.sin(a), m = M4.ident();
      m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m;
    },
    ry(a) {
      const c = Math.cos(a), s = Math.sin(a), m = M4.ident();
      m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m;
    },
    rz(a) {
      const c = Math.cos(a), s = Math.sin(a), m = M4.ident();
      m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m;
    },
    perspective(fovy, aspect, near, far) {
      const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far), m = new Float32Array(16);
      m[0] = f / aspect; m[5] = f; m[10] = (far + near) * nf; m[11] = -1;
      m[14] = 2 * far * near * nf; return m;
    },
    lookAt(eye, center, up) {
      let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
      let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
      let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
      l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
      const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      const m = new Float32Array(16);
      m[0] = xx; m[1] = yx; m[2] = zx; m[3] = 0;
      m[4] = xy; m[5] = yy; m[6] = zy; m[7] = 0;
      m[8] = xz; m[9] = yz; m[10] = zz; m[11] = 0;
      m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
      m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
      m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
      m[15] = 1;
      return m;
    },
    normalMat(m) {
      // inverse-transpose of the upper 3x3 (models use rotation only, but keep it exact)
      const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10];
      const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
      const s = det ? 1 / det : 1;
      const o = new Float32Array(9);
      o[0] = (e * i - f * h) * s; o[1] = (c * h - b * i) * s; o[2] = (b * f - c * e) * s;
      o[3] = (f * g - d * i) * s; o[4] = (a * i - c * g) * s; o[5] = (c * d - a * f) * s;
      o[6] = (d * h - e * g) * s; o[7] = (b * g - a * h) * s; o[8] = (a * e - b * d) * s;
      return o;
    },
    apply(m, p) {
      const [x, y, z] = p;
      return [
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14]
      ];
    }
  };

  // ------------------------------------------------------------ geometry ----
  function hash3(x, y, z) {
    const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return h - Math.floor(h);
  }
  function norm3(x, y, z) {
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  }
  function toMesh(pos, nrm, idx) {
    return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint16Array(idx) };
  }

  // Ellipsoid with a smooth analytic normal; luminance-like lumps via `noise`.
  function ellipsoid(rx, ry, rz, nu, nv, opts = {}) {
    const pos = [], nrm = [], idx = [];
    const seed = opts.seed || 0;
    for (let iv = 0; iv <= nv; iv++) {
      const th = (iv / nv) * Math.PI, st = Math.sin(th), ct = Math.cos(th);
      for (let iu = 0; iu <= nu; iu++) {
        const ph = (iu / nu) * Math.PI * 2, cp = Math.cos(ph), sp = Math.sin(ph);
        let r = 1;
        if (opts.noise) {
          const n = hash3(cp * st * 3.1 + seed, ct * 3.1, sp * st * 3.1 - seed);
          r += (n - 0.5) * 2 * opts.noise;
        }
        const x = rx * st * cp * r, y = ry * ct * r, z = rz * st * sp * r;
        pos.push(x, y, z);
        let nx = x / (rx * rx), ny = y / (ry * ry), nz = z / (rz * rz);
        if (opts.noise) { nx += (hash3(cp * 7.0, ct * 7.0, seed) - 0.5) * 0.6; ny += (hash3(ct * 5.0, cp * 5.0, seed + 2) - 0.5) * 0.6; }
        const n = norm3(nx, ny, nz); nrm.push(n[0], n[1], n[2]);
      }
    }
    for (let iv = 0; iv < nv; iv++) for (let iu = 0; iu < nu; iu++) {
      const a = iv * (nu + 1) + iu, b = a + 1, c = a + nu + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    return toMesh(pos, nrm, idx);
  }

  // Superellipsoid: boxy skull / rock volume. Smooth normals by default,
  // optional flat facets for crystal accents.
  function superGeo(rx, ry, rz, e1, e2, nu, nv, opts = {}) {
    const pos = [], idx = [];
    const sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
    const seed = opts.seed || 0;
    for (let iv = 0; iv <= nv; iv++) {
      const v = -Math.PI / 2 + (iv / nv) * Math.PI;
      for (let iu = 0; iu <= nu; iu++) {
        const u = -Math.PI + (iu / nu) * Math.PI * 2;
        let x = rx * sp(Math.cos(v), e1) * sp(Math.cos(u), e2);
        let y = ry * sp(Math.sin(v), e1);
        let z = rz * sp(Math.cos(v), e1) * sp(Math.sin(u), e2);
        if (opts.noise) {
          const n = hash3(Math.round(u * 9 + seed), Math.round(v * 9), seed);
          const k = 1 + (n - 0.5) * 2 * opts.noise;
          x *= k; y *= k; z *= k;
        }
        pos.push(x, y, z);
      }
    }
    for (let iv = 0; iv < nv; iv++) for (let iu = 0; iu < nu; iu++) {
      const a = iv * (nu + 1) + iu, b = a + 1, c = a + nu + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    // smooth vertex normals from the faces
    const nrm = new Float32Array(pos.length);
    for (let t = 0; t < idx.length; t += 3) {
      const A = idx[t] * 3, B = idx[t + 1] * 3, C = idx[t + 2] * 3;
      const ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2];
      const vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const k of [A, B, C]) { nrm[k] += nx; nrm[k + 1] += ny; nrm[k + 2] += nz; }
    }
    for (let i = 0; i < nrm.length; i += 3) {
      const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1;
      nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l;
    }
    if (!opts.flat) return toMesh(pos, Array.from(nrm), idx);
    // faceted copy: triangle soup with face normals oriented outward
    const p2 = [], n2 = [], i2 = [];
    for (let t = 0; t < idx.length; t += 3) {
      const A = idx[t] * 3, B = idx[t + 1] * 3, C = idx[t + 2] * 3;
      const ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2];
      const vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const mx = (pos[A] + pos[B] + pos[C]) / 3, my = (pos[A + 1] + pos[B + 1] + pos[C + 1]) / 3, mz = (pos[A + 2] + pos[B + 2] + pos[C + 2]) / 3;
      if (mx * nx + my * ny + mz * nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      for (const k of [A, B, C]) { p2.push(pos[k], pos[k + 1], pos[k + 2]); n2.push(nx, ny, nz); }
      i2.push(i2.length, i2.length + 1, i2.length + 2);
    }
    return toMesh(p2, n2, i2);
  }

  // Lathe around Y from a radius/height profile (teeth, spikes, limbs, crowns).
  function lathe(profile, seg = 14) {
    const pos = [], nrm = [], idx = [];
    const rows = profile.length;
    // profile normals: perpendicular to the (r,y) tangent, pointing outward
    const pn = [];
    for (let i = 0; i < rows; i++) {
      const a = profile[Math.max(0, i - 1)], b = profile[Math.min(rows - 1, i + 1)];
      let dr = b[0] - a[0], dy = b[1] - a[1];
      let nr = dy, ny = -dr;
      if (nr < 0) { nr = -nr; ny = -ny; }
      const l = Math.hypot(nr, ny) || 1; pn.push([nr / l, ny / l]);
    }
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        pos.push(profile[i][0] * c, profile[i][1], profile[i][0] * s);
        nrm.push(pn[i][0] * c, pn[i][1], pn[i][0] * s);
      }
    }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    return toMesh(pos, nrm, idx);
  }

  // Swept tube through 3D points with radii (curved horns, arms, tails).
  function tube(points, radii, seg = 10) {
    const pos = [], nrm = [], idx = [];
    const rings = [];
    let prevN = null;
    for (let i = 0; i < points.length; i++) {
      const pPrev = points[Math.max(0, i - 1)], pNext = points[Math.min(points.length - 1, i + 1)];
      let tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let nx, ny, nz;
      if (!prevN) {
        // pick any perpendicular
        if (Math.abs(ty) < 0.9) { nx = -tz; ny = 0; nz = tx; } else { nx = 0; ny = tz; nz = -ty; }
      } else {
        // parallel transport: project the previous normal onto the new plane
        const d = prevN[0] * tx + prevN[1] * ty + prevN[2] * tz;
        nx = prevN[0] - tx * d; ny = prevN[1] - ty * d; nz = prevN[2] - tz * d;
      }
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      prevN = [nx, ny, nz];
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      const ring = [];
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const r = radii[i];
        const rx = nx * c + bx * s, ry = ny * c + by * s, rz = nz * c + bz * s;
        ring.push([points[i][0] + rx * r, points[i][1] + ry * r, points[i][2] + rz * r, rx, ry, rz]);
      }
      rings.push(ring);
    }
    for (const ring of rings) for (const v of ring) { pos.push(v[0], v[1], v[2]); nrm.push(v[3], v[4], v[5]); }
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    return toMesh(pos, nrm, idx);
  }

  // Single triangle with a face normal (used for wing membranes; two-sided lighting).
  function tri(a, b, c) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    return toMesh([...a, ...b, ...c], [nx / l, ny / l, nz / l, nx / l, ny / l, nz / l, nx / l, ny / l, nz / l], [0, 1, 2]);
  }

  function box(w, h, d) {
    const x = w / 2, y = h / 2, z = d / 2;
    const faces = [
      [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], [0, 0, 1]],
      [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], [0, 0, -1]],
      [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], [1, 0, 0]],
      [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], [-1, 0, 0]],
      [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], [0, 1, 0]],
      [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [0, -1, 0]]
    ];
    const pos = [], nrm = [], idx = [];
    for (const [a, b, c, d, n] of faces) {
      const o = pos.length / 3;
      for (const p of [a, b, c, d]) { pos.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    return toMesh(pos, nrm, idx);
  }

  // Merge a geometry into a buffer after a rigid transform (rotation + translation).
  function appendPart(acc, geo, mat, mtx) {
    const key = acc.key;
    const base = acc.pos.length / 3;
    const rot = [mtx[0], mtx[1], mtx[2], mtx[4], mtx[5], mtx[6], mtx[8], mtx[9], mtx[10]];
    for (let i = 0; i < geo.pos.length; i += 3) {
      const x = geo.pos[i], y = geo.pos[i + 1], z = geo.pos[i + 2];
      acc.pos.push(mtx[0] * x + mtx[4] * y + mtx[8] * z + mtx[12],
        mtx[1] * x + mtx[5] * y + mtx[9] * z + mtx[13],
        mtx[2] * x + mtx[6] * y + mtx[10] * z + mtx[14]);
      const nx = geo.nrm[i], ny = geo.nrm[i + 1], nz = geo.nrm[i + 2];
      const tx = rot[0] * nx + rot[3] * ny + rot[6] * nz;
      const ty = rot[1] * nx + rot[4] * ny + rot[7] * nz;
      const tz = rot[2] * nx + rot[5] * ny + rot[8] * nz;
      const l = Math.hypot(tx, ty, tz) || 1;
      acc.nrm.push(tx / l, ty / l, tz / l);
    }
    for (let i = 0; i < geo.idx.length; i++) acc.idx.push(geo.idx[i] + base);
    if (!acc.mats) acc.mats = {};
    acc.mats[mat.key || mat.kind] = mat;
    return base;
  }

  function mat(kind, base, o = {}) {
    const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    return {
      kind, base: base.map ? base : hex(base),
      emissive: o.emissive ? (o.emissive.map ? o.emissive : hex(o.emissive)) : [0, 0, 0],
      spec: o.spec == null ? 0.4 : o.spec,
      gloss: o.gloss == null ? 24 : o.gloss,
      emis: o.emis == null ? 0 : o.emis,
      fres: o.fres == null ? 0.5 : o.fres,
      crack: o.crack == null ? 0 : o.crack,
      opacity: o.opacity == null ? 1 : o.opacity
    };
  }

  // ------------------------------------------------------------- materials ---
  const ICE_BODY = mat(1, '#69a8c2', { emissive: '#43c8ff', spec: 1.05, gloss: 36, emis: 0.03, fres: 0.42, crack: 0.12 });
  const ICE_CRYSTAL = mat(1, '#8fd6ea', { emissive: '#5fd0ff', spec: 1.25, gloss: 56, emis: 0.07, fres: 0.75, crack: 0.55 });
  const ICE_DARK = mat(1, '#0f2b3a', { emissive: '#1c6f9b', spec: 0.35, gloss: 22, emis: 0.02, fres: 0.30, crack: 0.05 });
  const FROST_TOOTH = mat(3, '#dff7ff', { spec: 1.3, gloss: 90, fres: 0.6 });
  const ICE_EYE = mat(4, '#e6feff', { emissive: '#66f0ff', spec: 1.0, gloss: 120, emis: 2.2, fres: 0.2 });
  const ICE_GLOW = mat(6, '#2aa9e8', { emissive: '#3fd4ff', emis: 1.4 });

  const ROCK = mat(0, '#3a2620', { emissive: '#ff6a1a', spec: 0.28, gloss: 18, emis: 0.02, fres: 0.75, crack: 0.9 });
  const ROCK_HOT = mat(0, '#4a2318', { emissive: '#ff6a1a', spec: 0.4, gloss: 22, emis: 0.10, fres: 0.6, crack: 1.3 });
  const OBSIDIAN = mat(3, '#2a1d24', { spec: 1.4, gloss: 110, fres: 0.9 });
  const MAGMA_EYE = mat(4, '#fff0b8', { emissive: '#ff9a2a', spec: 1.0, gloss: 140, emis: 1.8, fres: 0.15 });
  const MAGMA_CORE = mat(6, '#ff7a20', { emissive: '#ff9a30', emis: 1.7 });
  const MAGMA_TOOTH = mat(3, '#e8d3b8', { spec: 1.0, gloss: 60, fres: 0.4 });

  const SCALE = mat(2, '#8c2f2a', { emissive: '#ff4a2a', spec: 0.85, gloss: 40, emis: 0.05, fres: 0.85 });
  const SCALE_DARK = mat(2, '#5b1c1c', { emissive: '#c8301c', spec: 0.42, gloss: 26, emis: 0.04, fres: 0.5 });
  const BELLY = mat(2, '#8a5a33', { spec: 0.34, gloss: 20, fres: 0.45 });
  const HORN = mat(3, '#d9c2a0', { spec: 1.05, gloss: 52, fres: 0.55 });
  const DRAGON_TOOTH = mat(3, '#f6eedb', { spec: 1.2, gloss: 80, fres: 0.5 });
  const DRAGON_EYE = mat(4, '#fff7c0', { emissive: '#ffcb2a', spec: 1.0, gloss: 140, emis: 1.7, fres: 0.15 });
  const MEMBRANE = mat(5, '#7a1d22', { emissive: '#ff5a3a', spec: 0.2, gloss: 14, emis: 0.25, fres: 0.9 });
  const DRAGON_GLOW = mat(6, '#ff7a2a', { emissive: '#ffb03a', emis: 1.2 });

  // ---------------------------------------------------------------- builders -
  // Each builder fills `parts` (merged per group/material) plus anchors used by
  // the glow pass (eyes, core) and the model bounds.
  function newAcc() { return {}; }
  function accFor(parts, group, material) {
    const key = group + '|' + material.kind + '|' + material.base.join(',') + '|' + (material.emissive || []).join(',');
    if (!parts[key]) parts[key] = { key, group, mat: material, pos: [], nrm: [], idx: [] };
    return parts[key];
  }
  function add(parts, geo, material, group, t = [0, 0, 0], r = [0, 0, 0]) {
    const acc = accFor(parts, group, material);
    const m = M4.mul(M4.trans(t[0], t[1], t[2]), M4.mul(M4.rz(r[2] || 0), M4.mul(M4.ry(r[1] || 0), M4.rx(r[0] || 0))));
    appendPart(acc, geo, material, m);
    return acc;
  }
  const spike = (h, r, seg = 8) => lathe([[0, 0], [r * 0.9, h * 0.16], [r * 0.55, h * 0.55], [0.001, h]], seg);
  const fang = (h, r) => lathe([[0.001, 0], [r * 0.85, h * 0.18], [r * 0.4, h * 0.62], [0.001, h]], 7);

  function buildFrost(parts) {
    const shards = [];
    const G = (s) => (s < 0 ? 'armL' : 'armR');
    // torso: faceted ice block with a chest plate and broad shoulders
    add(parts, superGeo(0.60, 0.50, 0.40, 0.62, 0.72, 24, 18, { noise: 0.012, seed: 3 }), ICE_BODY, 'body', [0, -0.70, 0]);
    // jagged ice chest plate
    add(parts, superGeo(0.40, 0.22, 0.10, 0.35, 0.45, 12, 8, { flat: true }), ICE_CRYSTAL, 'body', [0, -0.60, 0.32]);
    add(parts, spike(0.22, 0.07), ICE_CRYSTAL, 'body', [0, -0.34, 0.32], [-1.0, 0, 0]);
    for (const s of [-1, 1]) add(parts, spike(0.16, 0.05), ICE_CRYSTAL, 'body', [s * 0.36, -0.56, 0.30], [0, 0, -s * 1.1]);
    for (const s of [-1, 1]) {
      add(parts, superGeo(0.29, 0.25, 0.25, 0.55, 0.65, 16, 12, { noise: 0.04, seed: 7 + s }), ICE_BODY, 'body', [s * 0.60, -0.52, 0.0]);
      add(parts, spike(0.48, 0.145), ICE_CRYSTAL, 'body', [s * 0.72, -0.34, 0.0], [0, 0, -s * 0.66]);
      add(parts, spike(0.30, 0.10), ICE_CRYSTAL, 'body', [s * 0.58, -0.28, -0.18], [0.32, 0, -s * 0.30]);
      add(parts, spike(0.24, 0.085), ICE_CRYSTAL, G(s), [s * 0.80, -0.70, 0.06], [0, 0, -s * 1.15]);
      // arm, fist and claws
      add(parts, tube([[s * 0.62, -0.56, 0.02], [s * 0.78, -0.72, 0.10], [s * 0.86, -0.88, 0.14]], [0.145, 0.135, 0.12], 9), ICE_BODY, G(s));
      add(parts, superGeo(0.21, 0.19, 0.20, 0.62, 0.72, 12, 9), ICE_BODY, G(s), [s * 0.88, -0.96, 0.16]);
      for (let c = 0; c < 3; c++) {
        add(parts, spike(0.19, 0.045, 6), ICE_CRYSTAL, G(s), [s * (0.90 + 0.06 * (c - 1)), -1.10, 0.25 - c * 0.10], [Math.PI * 0.92, 0, 0]);
      }
    }
    // neck + a collar of icicles around it
    add(parts, lathe([[0.22, -0.24], [0.21, -0.12], [0.19, 0.02], [0.18, 0.10]], 14), ICE_DARK, 'head', [0, 0, 0.03]);
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * 0.5 + (i / 6) * Math.PI;
      add(parts, spike(0.16 + (i % 2) * 0.05, 0.05), ICE_CRYSTAL, 'body', [Math.cos(a) * 0.26, -0.22, Math.sin(a) * 0.20 + 0.02], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]);
    }
    // skull: big crystal head, face on +z
    add(parts, superGeo(0.52, 0.46, 0.41, 0.70, 0.80, 28, 20, { noise: 0.008, seed: 11 }), ICE_BODY, 'head', [0, 0.32, 0.02]);
    // heavy cheekbones
    for (const s of [-1, 1]) add(parts, ellipsoid(0.15, 0.12, 0.14, 12, 9), ICE_BODY, 'head', [s * 0.30, 0.24, 0.22]);
    // muzzle (raised so the mouth line stays open below it)
    add(parts, superGeo(0.26, 0.14, 0.19, 0.70, 0.78, 18, 12, { noise: 0.02, seed: 17 }), ICE_BODY, 'head', [0, 0.28, 0.40]);
    add(parts, ellipsoid(0.18, 0.045, 0.12, 14, 8), ICE_CRYSTAL, 'head', [0, 0.385, 0.40]);
    for (const s of [-1, 1]) {
      // dark eye socket, small bright eye, heavy angry brow
      add(parts, ellipsoid(0.128, 0.082, 0.060, 16, 12), ICE_DARK, 'head', [s * 0.205, 0.405, 0.360], [0, 0, -s * 0.22]);
      add(parts, ellipsoid(0.062, 0.036, 0.032, 16, 12), ICE_EYE, 'head', [s * 0.205, 0.405, 0.402], [0, 0, -s * 0.22]);
      add(parts, box(0.33, 0.10, 0.15), ICE_CRYSTAL, 'head', [s * 0.215, 0.475, 0.30], [-0.24, 0, s * 0.44]);
      // cheek spikes
      add(parts, spike(0.20, 0.05), ICE_CRYSTAL, 'head', [s * 0.44, 0.22, 0.12], [0, 0, -s * 1.3]);
      // nostrils on the muzzle top
      add(parts, ellipsoid(0.030, 0.022, 0.018, 8, 6), ICE_DARK, 'head', [s * 0.075, 0.345, 0.575]);
      // upper fangs
      for (let i = 0; i < 4; i++) add(parts, fang(0.135 - i * 0.02, 0.032), FROST_TOOTH, 'head', [s * (0.05 + i * 0.068), 0.155, 0.505 - i * 0.035], [Math.PI, 0, 0]);
      // large crystal horns swept up and back
      add(parts, tube([[s * 0.26, 0.64, 0.00], [s * 0.35, 0.84, -0.06], [s * 0.45, 1.00, -0.24], [s * 0.47, 1.07, -0.44]], [0.105, 0.078, 0.044, 0.010], 9), ICE_CRYSTAL, 'head');
      add(parts, tube([[s * 0.39, 0.48, -0.10], [s * 0.53, 0.58, -0.24], [s * 0.61, 0.68, -0.42]], [0.065, 0.042, 0.008], 7), ICE_CRYSTAL, 'head');
    }
    // crown spikes
    add(parts, spike(0.30, 0.08), ICE_CRYSTAL, 'head', [0, 0.70, -0.06]);
    add(parts, spike(0.21, 0.065), ICE_CRYSTAL, 'head', [-0.15, 0.66, -0.03], [0, 0, 0.20]);
    add(parts, spike(0.21, 0.065), ICE_CRYSTAL, 'head', [0.15, 0.66, -0.03], [0, 0, -0.20]);
    // mouth: dark cavity between muzzle and jaw
    add(parts, ellipsoid(0.23, 0.085, 0.18, 14, 8), ICE_DARK, 'jaw', [0, 0.115, 0.34]);
    add(parts, superGeo(0.30, 0.105, 0.23, 0.66, 0.74, 18, 10), ICE_BODY, 'jaw', [0, -0.005, 0.38]);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      add(parts, fang(0.095 - i * 0.012, 0.026), FROST_TOOTH, 'jaw', [s * (0.075 + i * 0.068), 0.095, 0.50 - i * 0.035]);
    }
    // back icicles
    for (const [x, y, z, h, a] of [[-0.30, -0.44, -0.30, 0.30, -0.55], [0.30, -0.44, -0.30, 0.30, -0.55], [0, -0.36, -0.36, 0.36, -0.65], [-0.14, -0.62, -0.34, 0.22, -0.75], [0.14, -0.62, -0.34, 0.22, -0.75]]) {
      add(parts, spike(h, 0.07), ICE_CRYSTAL, 'body', [x, y, z], [a, 0, 0]);
    }
    // floating crystal shards
    // (no loose shards for Frost: the ice silhouette is already busy)
    return { shards, eyes: [[-0.205, 0.405, 0.402], [0.205, 0.405, 0.402]], eyeSize: 0.05, eyeColor: [0.30, 0.86, 1.0], ground: [0, -1.10, 0], core: null, kind: 'frost' };
  }

  function buildMagma(parts) {
    const shards = [];
    const G = (s) => (s < 0 ? 'armL' : 'armR');
    // heavy basalt torso with molten seams and broad shoulders
    add(parts, ellipsoid(0.68, 0.52, 0.44, 26, 18, { noise: 0.09, seed: 5 }), ROCK, 'body', [0, -0.68, 0]);
    add(parts, ellipsoid(0.34, 0.27, 0.22, 18, 12, { noise: 0.12, seed: 9 }), ROCK_HOT, 'body', [0, -0.56, 0.28]);
    for (const s of [-1, 1]) {
      add(parts, ellipsoid(0.32, 0.28, 0.30, 16, 12, { noise: 0.11, seed: 12 + s }), ROCK, 'body', [s * 0.66, -0.54, 0.0]);
      add(parts, spike(0.36, 0.11), OBSIDIAN, 'body', [s * 0.80, -0.36, -0.02], [0, 0, -s * 0.62]);
      add(parts, spike(0.24, 0.085), OBSIDIAN, 'body', [s * 0.64, -0.30, -0.20], [0.4, 0, -s * 0.3]);
      add(parts, tube([[s * 0.70, -0.58, 0.02], [s * 0.86, -0.74, 0.12], [s * 0.94, -0.90, 0.16]], [0.18, 0.165, 0.15], 10), ROCK, G(s));
      add(parts, ellipsoid(0.25, 0.23, 0.24, 14, 10, { noise: 0.12, seed: 21 + s }), ROCK_HOT, G(s), [s * 0.96, -1.00, 0.18]);
      for (let c = 0; c < 3; c++) add(parts, spike(0.19, 0.05, 6), OBSIDIAN, G(s), [s * (0.96 + 0.06 * (c - 1)), -1.16, 0.28 - c * 0.10], [Math.PI * 0.94, 0, 0]);
    }
    // neck and head
    add(parts, lathe([[0.26, -0.24], [0.25, -0.10], [0.23, 0.04], [0.22, 0.12]], 14), ROCK, 'head', [0, 0, 0.03]);
    add(parts, ellipsoid(0.52, 0.44, 0.40, 26, 18, { noise: 0.05, seed: 31 }), ROCK, 'head', [0, 0.32, 0.02]);
    for (const s of [-1, 1]) add(parts, ellipsoid(0.15, 0.12, 0.14, 12, 9, { noise: 0.06, seed: 33 + s }), ROCK, 'head', [s * 0.30, 0.23, 0.22]);
    add(parts, ellipsoid(0.26, 0.15, 0.20, 18, 12, { noise: 0.06, seed: 37 }), ROCK_HOT, 'head', [0, 0.27, 0.40]);
    for (const s of [-1, 1]) {
      add(parts, box(0.32, 0.11, 0.15), OBSIDIAN, 'head', [s * 0.215, 0.505, 0.27], [-0.20, 0, s * 0.34]);
      add(parts, ellipsoid(0.12, 0.095, 0.055, 14, 10), ROCK_HOT, 'head', [s * 0.205, 0.405, 0.352]);
      add(parts, ellipsoid(0.060, 0.045, 0.032, 14, 10), MAGMA_EYE, 'head', [s * 0.205, 0.405, 0.392]);
      add(parts, spike(0.19, 0.055), OBSIDIAN, 'head', [s * 0.42, 0.20, 0.14], [0, 0, -s * 1.3]);
      add(parts, ellipsoid(0.032, 0.024, 0.018, 8, 6), OBSIDIAN, 'head', [s * 0.075, 0.345, 0.585]);
      for (let i = 0; i < 3; i++) add(parts, fang(0.14 - i * 0.02, 0.038), MAGMA_TOOTH, 'head', [s * (0.06 + i * 0.075), 0.155, 0.50 - i * 0.035], [Math.PI, 0, 0]);
      // obsidian horns
      add(parts, tube([[s * 0.28, 0.60, -0.03], [s * 0.40, 0.74, -0.12], [s * 0.49, 0.88, -0.30], [s * 0.50, 0.97, -0.50]], [0.115, 0.085, 0.045, 0.010], 9), OBSIDIAN, 'head');
      add(parts, tube([[s * 0.42, 0.40, -0.14], [s * 0.56, 0.48, -0.30], [s * 0.64, 0.55, -0.46]], [0.075, 0.045, 0.008], 7), OBSIDIAN, 'head');
    }
    // glowing mouth interior + lower jaw
    add(parts, ellipsoid(0.23, 0.09, 0.19, 14, 8), MAGMA_CORE, 'jaw', [0, 0.115, 0.35]);
    add(parts, ellipsoid(0.285, 0.10, 0.22, 18, 12, { noise: 0.07, seed: 41 }), ROCK, 'jaw', [0, -0.005, 0.38]);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(parts, fang(0.10 - i * 0.012, 0.031), MAGMA_TOOTH, 'jaw', [s * (0.085 + i * 0.078), 0.09, 0.49 - i * 0.03]);
    // back boulders
    for (const [x, y, z, h] of [[-0.34, -0.44, -0.32, 0.30], [0.34, -0.44, -0.32, 0.30], [0, -0.36, -0.40, 0.34], [-0.18, -0.64, -0.36, 0.24], [0.18, -0.64, -0.36, 0.24]]) {
      add(parts, spike(h, 0.09), OBSIDIAN, 'body', [x, y, z], [-0.55, 0, 0]);
    }
    const shardGeo = ellipsoid(0.045, 0.045, 0.045, 6, 5);
    for (let i = 0; i < 5; i++) shards.push({ group: 'shard' + i, geo: shardGeo, mat: MAGMA_CORE,
      orbit: { r: 1.08 + (i % 3) * 0.18, y: -0.2 + (i * 0.24) % 0.95, phase: i * 1.17, speed: 0.07 + i * 0.006, spin: 0.5 + i * 0.1 } });
    return { shards, eyes: [[-0.205, 0.405, 0.402], [0.205, 0.405, 0.402]], eyeSize: 0.055, eyeColor: [1.0, 0.55, 0.16], ground: [0, -1.14, 0], core: [0, -0.56, 0.42], kind: 'magma' };
  }

  function buildDragon(parts) {
    const shards = [];
    // hunched scaled shoulders; the head is pushed forward on a thick short neck
    add(parts, ellipsoid(0.62, 0.42, 0.44, 24, 16), SCALE, 'body', [0, -0.82, -0.04]);
    for (const s of [-1, 1]) {
      add(parts, ellipsoid(0.30, 0.24, 0.28, 16, 12), SCALE, 'body', [s * 0.52, -0.62, 0.0]);
      add(parts, spike(0.34, 0.10), HORN, 'body', [s * 0.62, -0.44, -0.04], [0, 0, -s * 0.55]);
      // forelegs planted in front
      add(parts, tube([[s * 0.34, -0.86, 0.20], [s * 0.44, -1.02, 0.32]], [0.115, 0.09], 8), SCALE, 'body');
      add(parts, ellipsoid(0.13, 0.085, 0.15, 10, 8), SCALE_DARK, 'body', [s * 0.46, -1.09, 0.40]);
      for (let c = 0; c < 2; c++) add(parts, spike(0.10, 0.03, 5), DRAGON_TOOTH, 'body', [s * (0.40 + c * 0.09), -1.13, 0.50], [Math.PI * 0.9, 0, 0]);
      // angular bat wing behind the shoulders
      const root = [s * 0.26, -0.62, -0.30], elbow = [s * 0.86, -0.30, -0.42], tip = [s * 1.16, -0.70, -0.50], lower = [s * 0.52, -0.86, -0.28];
      add(parts, tri(root, elbow, tip), MEMBRANE, 'body');
      add(parts, tri(root, tip, lower), MEMBRANE, 'body');
      add(parts, tube([root, elbow, tip], [0.06, 0.045, 0.02], 6), SCALE_DARK, 'body');
      add(parts, tube([root, lower], [0.05, 0.025], 6), SCALE_DARK, 'body');
    }
    // chest scales (small patch, not a belly plate)
    add(parts, ellipsoid(0.30, 0.20, 0.18, 16, 12), BELLY, 'body', [0, -0.80, 0.34]);
    // mane spikes down the back of the neck
    for (let i = 0; i < 3; i++) add(parts, spike(0.16, 0.05), HORN, 'head', [0, -0.12 + i * 0.14, -0.02], [-0.9, 0, 0]);
    // thick neck leaning forward
    add(parts, tube([[0, -0.62, 0.02], [0, -0.42, 0.14], [0, -0.18, 0.22], [0, 0.04, 0.24]], [0.30, 0.27, 0.23, 0.21], 14), SCALE, 'head');
    // head: broad skull and long snout
    add(parts, ellipsoid(0.46, 0.38, 0.42, 24, 16), SCALE, 'head', [0, 0.26, 0.30]);
    add(parts, ellipsoid(0.26, 0.15, 0.34, 20, 14), SCALE, 'head', [0, 0.22, 0.72]);
    add(parts, ellipsoid(0.19, 0.045, 0.24, 14, 8), SCALE_DARK, 'head', [0, 0.33, 0.66]);
    for (const s of [-1, 1]) {
      add(parts, ellipsoid(0.032, 0.023, 0.018, 8, 6), SCALE_DARK, 'head', [s * 0.085, 0.28, 1.025]);
      // brow ridge + eye
      add(parts, spike(0.24, 0.065), HORN, 'head', [s * 0.24, 0.52, 0.36], [0.30, 0, -s * 0.40]);
      add(parts, ellipsoid(0.125, 0.085, 0.06, 12, 10), SCALE_DARK, 'head', [s * 0.21, 0.385, 0.615]);
      add(parts, ellipsoid(0.062, 0.046, 0.035, 14, 10), DRAGON_EYE, 'head', [s * 0.21, 0.385, 0.660]);
      // upper fangs along the snout edge
      for (let i = 0; i < 4; i++) add(parts, fang(0.12 - i * 0.015, 0.030), DRAGON_TOOTH, 'head', [s * (0.05 + i * 0.06), 0.14, 0.82 - i * 0.06], [Math.PI, 0, 0]);
      // cheek spikes
      add(parts, spike(0.18, 0.05), HORN, 'head', [s * 0.36, 0.24, 0.42], [0, 0, -s * 1.25]);
      // horns swept back
      add(parts, tube([[s * 0.22, 0.52, 0.20], [s * 0.34, 0.66, -0.02], [s * 0.46, 0.74, -0.28], [s * 0.52, 0.74, -0.52]], [0.095, 0.072, 0.040, 0.010], 9), HORN, 'head');
      add(parts, tube([[s * 0.32, 0.40, 0.12], [s * 0.46, 0.46, -0.08], [s * 0.56, 0.48, -0.26]], [0.062, 0.040, 0.008], 7), HORN, 'head');
      // ear frill
      add(parts, tri([s * 0.30, 0.38, 0.12], [s * 0.46, 0.48, 0.0], [s * 0.38, 0.26, 0.04]), MEMBRANE, 'head');
    }
    // crest ridge along the skull
    for (let i = 0; i < 4; i++) add(parts, spike(0.19 - i * 0.02, 0.055), HORN, 'head', [0, 0.56 - i * 0.05, 0.18 - i * 0.13], [-0.55, 0, 0]);
    // mouth: dark cavity, open lower jaw
    add(parts, ellipsoid(0.20, 0.09, 0.26, 14, 8), SCALE_DARK, 'jaw', [0, 0.115, 0.64]);
    add(parts, ellipsoid(0.24, 0.085, 0.28, 18, 10), SCALE, 'jaw', [0, 0.015, 0.66]);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add(parts, fang(0.095 - i * 0.010, 0.026), DRAGON_TOOTH, 'jaw', [s * (0.06 + i * 0.058), 0.08, 0.84 - i * 0.06]);
    // back spikes
    for (const [x, y, z, h] of [[-0.30, -0.62, -0.34, 0.26], [0.30, -0.62, -0.34, 0.26], [0, -0.55, -0.42, 0.30]]) {
      add(parts, spike(h, 0.075), HORN, 'body', [x, y, z], [-0.7, 0, 0]);
    }
    const shardGeo = ellipsoid(0.04, 0.04, 0.04, 6, 5);
    for (let i = 0; i < 6; i++) shards.push({ group: 'shard' + i, geo: shardGeo, mat: DRAGON_GLOW,
      orbit: { r: 0.95 + (i % 3) * 0.14, y: -0.35 + (i * 0.19) % 0.95, phase: i * 0.97, speed: 0.09 + i * 0.008, spin: 0.2 } });
    return { shards, eyes: [[-0.21, 0.385, 0.660], [0.21, 0.385, 0.660]], eyeSize: 0.05, eyeColor: [1.0, 0.72, 0.22], ground: [0, -1.20, 0], core: [0, -0.80, 0.44], kind: 'dragon' };
  }

  const BUILDERS = [buildFrost, buildMagma, buildDragon];

  // ---------------------------------------------------------------- shaders --
  const VERT = `
attribute vec3 aPos; attribute vec3 aNrm;
uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel; uniform mat3 uNrmMat;
varying vec3 vN; varying vec3 vW; varying vec3 vL;
void main(){
  vec4 wp = uModel * vec4(aPos, 1.0);
  vW = wp.xyz; vL = aPos; vN = normalize(uNrmMat * aNrm);
  gl_Position = uProj * uView * wp;
}`;

  const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vN; varying vec3 vW; varying vec3 vL;
uniform vec3 uBase; uniform vec3 uEmis; uniform vec3 uRimC; uniform vec3 uFillC;
uniform vec3 uSkyC; uniform vec3 uGroundC; uniform vec3 uCam;
uniform float uSpec; uniform float uGloss; uniform float uEmisAmt;
uniform float uFres; uniform float uCrack; uniform float uFlash; uniform float uDissolve;
uniform float uTime; uniform float uKind; uniform float uOpacity;
float hash(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  float n000 = hash(i), n100 = hash(i + vec3(1,0,0)), n010 = hash(i + vec3(0,1,0)), n110 = hash(i + vec3(1,1,0));
  float n001 = hash(i + vec3(0,0,1)), n101 = hash(i + vec3(1,0,1)), n011 = hash(i + vec3(0,1,1)), n111 = hash(i + vec3(1,1,1));
  return mix(mix(mix(n000,n100,f.x), mix(n010,n110,f.x), f.y), mix(mix(n001,n101,f.x), mix(n011,n111,f.x), f.y), f.z);
}
float fbm(vec3 p){ return 0.68 * noise3(p) + 0.32 * noise3(p * 2.07); }
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vW);
  if (dot(N, V) < 0.0) N = -N;                  // two-sided shading (no culling)
  vec3 L1 = normalize(vec3(-0.55, 0.78, 0.80));  // key, top front left
  vec3 L2 = normalize(vec3(0.82, 0.28, 0.42));   // fill, right
  vec3 L3 = normalize(vec3(0.10, -0.45, -0.95)); // rim from behind
  float d1 = max(dot(N, L1), 0.0);
  float d2 = max(dot(N, L2), 0.0);
  float d3 = max(dot(N, L3), 0.0);
  vec3 amb = mix(uGroundC, uSkyC, 0.5 + 0.5 * N.y);
  vec3 col = uBase * (amb * 0.30 + vec3(1.0, 0.97, 0.92) * d1 * 1.30 + uFillC * d2 * 0.34);
  col *= mix(0.55, 1.05, 0.5 + 0.5 * N.y);   // contact darkening under the form
  // secondary bounce from below keeps the belly readable on a phone
  col += uBase * uRimC * max(dot(N, vec3(0.0, -1.0, 0.25)), 0.0) * 0.14;
  // gloss: two specular lobes
  vec3 H1 = normalize(L1 + V);
  float s1 = pow(max(dot(N, H1), 0.0), uGloss) * uSpec;
  float s2 = max(dot(N, normalize(L2 + V)), 0.0);
  s2 = s2 * s2 * s2 * s2 * uSpec * 0.35;
  col += vec3(1.0, 0.98, 0.94) * s1 * 1.05 + uFillC * s2;
  // fresnel rim (cubic, no pow)
  float nv = 1.0 - max(dot(N, V), 0.0);
  float fres = nv * nv * nv;
  col += uRimC * fres * uFres * 0.9;

#ifndef ECO
  vec3 lp = vL;
  float n = fbm(lp * 6.5);
  if (uKind < 0.5) {                              // basalt / rock
    col *= 0.76 + 0.46 * n;
    float crackN = fbm(lp * 4.2 + vec3(3.1, 1.7, 5.3));
    float crack = 1.0 - smoothstep(0.0, 0.022, abs(crackN - 0.5));
    float hot = smoothstep(0.0, 0.35, crack) * uCrack;
    float pulse = 0.75 + 0.25 * sin(uTime * 1.7 + lp.y * 5.0);
    col += uEmis * hot * (0.55 * pulse + 0.35 * pow(crack, 0.5));
    col += uEmis * uEmisAmt * pow(crack, 0.6) * 0.35;
  } else if (uKind < 1.5) {                       // ice / crystal
    col *= 0.92 + 0.16 * n;
    float vein = 1.0 - smoothstep(0.0, 0.018, abs(fbm(lp * 5.6 + 2.7) - 0.5));
    col += uEmis * vein * vein * uCrack * (0.45 + 0.15 * sin(uTime * 1.3 + lp.y * 4.0));
    col += uEmis * uEmisAmt * 0.18;
    col += uBase * pow(max(dot(-N, L3), 0.0), 2.0) * 0.18;   // light through the ice
  } else if (uKind < 2.5) {                       // dragon scales
    vec3 q = lp * 8.5;
    float ridge = sin(q.x * 2.0 + sin(q.y * 1.6)) * sin(q.z * 2.3 + cos(q.y * 1.2));
    float cell = smoothstep(0.35, 0.95, abs(ridge));
    col *= 0.70 + 0.50 * cell;
    col += uRimC * pow(cell, 3.0) * 0.10;
    float crack = 1.0 - smoothstep(0.0, 0.06, abs(fbm(lp * 2.0 + 7.0) - 0.5));
    col += uEmis * crack * uEmisAmt * 0.9;
  } else if (uKind < 3.5) {                       // horn / polished metal
    float band = 0.5 + 0.5 * sin(lp.y * 26.0 + n * 2.0);
    col *= 0.86 + 0.22 * band;
    col += vec3(1.0) * pow(max(dot(N, H1), 0.0), uGloss * 1.6) * uSpec * 0.8;
    col += uRimC * fres * 0.35;
  } else if (uKind < 4.5) {                       // emissive eye
    col = uBase * (0.30 + 0.20 * dot(N, V)) + uEmis * (0.85 + 0.10 * sin(uTime * 4.0 + vL.x * 30.0));
    col += vec3(1.0) * pow(max(dot(N, V), 0.0), 22.0) * 0.20;
  } else if (uKind < 5.5) {                       // wing membrane
    col = uBase * (0.60 + 0.40 * abs(dot(N, V))) + uEmis * uEmisAmt * (0.30 + 0.20 * fres);
    col += uRimC * fres * 0.35;
  } else {                                        // glowing core / mouth
    col = uEmis * (0.85 + 0.12 * sin(uTime * 2.6)) + uBase * 0.20;
  }
#else
  // economy path (software renderer / very slow device): same lights and
  // materials, no procedural surface noise
  if (uKind > 3.5 && uKind < 4.5) {
    col = uBase * (0.30 + 0.20 * dot(N, V)) + uEmis * 0.85;
  } else if (uKind > 5.5) {
    col = uEmis * 0.85 + uBase * 0.20;
  } else {
    col += uEmis * uEmisAmt * 0.5;
  }
#endif

  col = mix(col, vec3(1.35, 1.30, 1.22), uFlash * 0.85);
  // soft-knee tone map: keeps highlight detail instead of clipping to white
  col = col / (vec3(1.0) + col);
  col = pow(col, vec3(0.88));
  if (uDissolve > 0.001) {
    float nz = noise3(vL * 11.0);
    if (nz < uDissolve * 1.15) discard;
    float edge = smoothstep(uDissolve * 1.15, uDissolve * 0.85, nz);
    col = mix(col, uEmis * 1.8 + vec3(0.35, 0.12, 0.02), edge * 0.85);
  }
  gl_FragColor = vec4(col, uOpacity);
}`;

  const GLOW_VERT = `
attribute vec2 aQuad; uniform vec2 uCenter; uniform vec2 uSize; varying vec2 vQ;
void main(){ vQ = aQuad; gl_Position = vec4(uCenter + aQuad * uSize, 0.0, 1.0); }`;
  const GLOW_FRAG = `
precision mediump float;
varying vec2 vQ; uniform vec3 uColor; uniform float uAlpha;
void main(){
  float d = length(vQ);
  float a = exp(-3.0 * d * d) * (1.0 - smoothstep(0.75, 1.0, d));
  gl_FragColor = vec4(uColor, a * uAlpha);
}`;

  const SHADOW_FRAG = `
precision mediump float;
varying vec2 vQ; uniform float uAlpha;
void main(){
  float d = length(vQ);
  float a = pow(max(0.0, 1.0 - d), 1.7) * uAlpha;
  gl_FragColor = vec4(0.0, 0.01, 0.03, a);
}`;

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }
  function link(gl, vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    return p;
  }

  // ------------------------------------------------------------------ class --
  class BossRenderer {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.quality = opts.quality == null ? 1 : opts.quality;
      this.mode = 'Canvas 2D';
      this.state = 'idle';
      this.stateAt = 0;
      this.stateDur = 1e9;
      this.intensity = 1;
      this.flash = 0;
      this.hitAmp = 0;
      this.dissolve = 0;
      this.boss = null;
      this.img = null;
      this.glFailed = false;
      this.lost = false;
      this.frame = 0;
      this.fallback = document.createElement('canvas');
      this.fallback.className = canvas.className;
      this.fallback.style.display = 'none';
      canvas.insertAdjacentElement('afterend', this.fallback);
      this.ctx2d = this.fallback.getContext('2d');
      this.force2d = !!opts.force2d;
      if (this.force2d) { this.glFailed=true; this.mode='Canvas 2D'; this.canvas.style.opacity='0'; this.fallback.style.display='block'; return; }
      try { this.initGL(); } catch (e) { console.warn('boss 3D fallback', e); this.glFailed = true; this.mode = 'Canvas 2D (3D unavailable)'; }
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault(); this.lost = true;
        this.canvas.style.visibility = 'hidden'; this.fallback.style.display = 'block';
      });
      canvas.addEventListener('webglcontextrestored', () => {
        try { this.initGL(); if (this.boss) this.build(this.boss); this.lost = false; this.canvas.style.visibility = 'visible'; this.fallback.style.display = 'none'; }
        catch (e) { this.glFailed = true; }
      });
    }

    initGL() {
      const opts = { alpha: true, premultipliedAlpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' };
      const gl = this.canvas.getContext('webgl2', opts) || this.canvas.getContext('webgl', opts) || this.canvas.getContext('experimental-webgl', opts);
      if (!gl) throw new Error('no webgl');
      this.gl = gl;
      this.prog = link(gl, VERT, FRAG);
      this.progEco = link(gl, VERT, '#define ECO 1\n' + FRAG);
      this.glowProg = link(gl, GLOW_VERT, GLOW_FRAG);
      this.shadowProg = link(gl, GLOW_VERT, SHADOW_FRAG);
      const UNIFORMS = ['uProj', 'uView', 'uModel', 'uNrmMat', 'uBase', 'uEmis', 'uRimC', 'uFillC',
        'uSkyC', 'uGroundC', 'uCam', 'uSpec', 'uGloss', 'uEmisAmt', 'uFres', 'uCrack', 'uFlash',
        'uDissolve', 'uTime', 'uKind', 'uOpacity'];
      this.u = {};
      for (const n of UNIFORMS) this.u[n] = gl.getUniformLocation(this.prog, n);
      this.uEco = {};
      for (const n of UNIFORMS) this.uEco[n] = gl.getUniformLocation(this.progEco, n);
      this.gu = {};
      for (const n of ['uCenter', 'uSize', 'uColor', 'uAlpha']) this.gu[n] = gl.getUniformLocation(this.glowProg, n);
      this.su = {};
      for (const n of ['uCenter', 'uSize', 'uAlpha']) this.su[n] = gl.getUniformLocation(this.shadowProg, n);
      // screen-space quad for shadow / glow billboards
      this.quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      this.glowA = gl.getAttribLocation(this.glowProg, 'aQuad');
      this.shadowA = gl.getAttribLocation(this.shadowProg, 'aQuad');
      this.glReady = true;
      this.isGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
      this.mode = this.isGL2 ? 'WebGL2 3D' : 'WebGL 3D';
    }

    setQuality(q) { this.quality = q ? 1 : 0; }

    // Image is only used by the Canvas 2D fallback; the 3D path is procedural.
    upload(img) { this.img = img; }

    setBoss(def, src, onReady) {
      this.boss = def;
      this.state = 'idle'; this.stateAt = performance.now(); this.stateDur = 1e9;
      this.flash = 0; this.hitAmp = 0; this.dissolve = 0;
      if (src) {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => { this.img = img; if (onReady) onReady(img); };
        img.onerror = () => { if (onReady) onReady(null); };
        img.src = src;
        this.imgSrc = src;
      }
      if (!this.force2d) try { this.build(def); } catch (e) { console.warn('boss build', e); }
      if (onReady && !src) onReady(null);
    }

    // Assemble the rig: merged meshes per (group, material) and orbit shards.
    build(def) {
      const idx = def && def.id >= 0 && def.id < BUILDERS.length ? def.id : 0;
      const parts = {};
      const meta = BUILDERS[idx](parts);
      this.meta = meta;
      this.kind = meta.kind;
      this.parts = [];
      this.eyeAnchors = meta.eyes;
      this.ground = meta.ground;
      this.core = meta.core;
      this.eyeColor = meta.eyeColor;
      this.eyeSize = meta.eyeSize;
      const gl = this.gl;
      if (!gl) return;
      const make = (acc, group) => {
        const vbo = gl.createBuffer(), ibo = gl.createBuffer();
        // interleave position + normal (stride 24 bytes; 0 = position, 12 = normal)
        const n = acc.pos.length / 3;
        const inter = new Float32Array(n * 6);
        for (let i = 0; i < n; i++) {
          inter[i * 6] = acc.pos[i * 3]; inter[i * 6 + 1] = acc.pos[i * 3 + 1]; inter[i * 6 + 2] = acc.pos[i * 3 + 2];
          inter[i * 6 + 3] = acc.nrm[i * 3]; inter[i * 6 + 4] = acc.nrm[i * 3 + 1]; inter[i * 6 + 5] = acc.nrm[i * 3 + 2];
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, inter, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(acc.idx), gl.STATIC_DRAW);
        return { group, mat: acc.mat, vbo, ibo, count: acc.idx.length, tri: acc.idx.length / 3 };
      };
      let tris = 0;
      for (const key of Object.keys(parts)) {
        const p = make(parts[key], parts[key].group);
        tris += p.tri;
        this.parts.push(p);
      }
      this.shards = [];
      for (const s of meta.shards) {
        const acc = { key: s.group, group: s.group, mat: s.mat, pos: [], nrm: [], idx: [] };
        appendPart(acc, s.geo, s.mat, M4.ident());
        const p = make(acc, s.group);
        p.orbit = s.orbit;
        tris += p.tri;
        this.shards.push(p);
      }
      this.triCount = tris;
      this.meshCount = this.parts.length + this.shards.length;
      this.vertexCount = this.parts.reduce((n, p) => n + p.count, 0) + this.shards.reduce((n, p) => n + p.count, 0);
      // camera per boss: a three-quarter view so the depth reads on a small card
      const cam = [
        { az: -0.34, el: 0.10, dist: 4.30, ty: -0.02, fov: 0.54 },
        { az: 0.26, el: 0.11, dist: 4.40, ty: -0.02, fov: 0.54 },
        { az: -0.24, el: 0.07, dist: 4.70, ty: -0.04, fov: 0.54 }
      ][idx];
      this.cam = cam;
      this.mode = this.isGL2 ? 'WebGL2 3D' : 'WebGL 3D';
    }

    setState(name, { intensity = 1, at = performance.now() } = {}) {
      this.state = name; this.stateAt = at; this.intensity = intensity;
      this.stateDur = { idle: 1e9, roar: 1200, attack: 650, hit: 380, stagger: 950, defeat: 1400 }[name] || 600;
    }
    hit(strength = 1) {
      this.hitAmp = Math.min(1.6, this.hitAmp + strength);
      this.flash = Math.min(1, this.flash + 0.55 * strength);
    }

    // ----- animation rig -----------------------------------------------------
    anim(time) {
      const st = this.state;
      const el = time - this.stateAt;
      const k = Math.max(0, Math.min(1, el / (this.stateDur || 600)));
      const tt = time * 0.001;
      const I = this.intensity;
      const root = { t: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1] };
      const body = { t: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1] };
      const head = { t: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1] };
      let jaw = 0.11 + 0.03 * Math.sin(tt * 1.35);
      let arms = 0;
      let eyeBoost = 1;
      let dissolve = 0;

      // idle breathing and a slow weight shift
      const breath = Math.sin(tt * 1.75);
      body.s = [1 - breath * 0.010, 1 + breath * 0.020, 1 - breath * 0.008];
      body.t = [0, breath * 0.012, 0];
      body.r[1] = Math.sin(tt * 0.37) * 0.045;
      head.r[0] = Math.sin(tt * 1.05 + 0.6) * 0.035 - 0.015;
      head.r[1] = Math.sin(tt * 0.29) * 0.10;
      head.r[2] = Math.sin(tt * 0.83) * 0.02;
      arms = Math.sin(tt * 1.1) * 0.02;

      if (st === 'roar') {
        const o = Math.sin(Math.min(1, k * 1.25) * Math.PI);
        jaw += o * 0.62 * I;
        head.r[0] -= o * 0.30 * I;
        head.r[2] += Math.sin(tt * 24) * 0.02 * o;
        body.s[1] += o * 0.035;
        body.r[0] -= o * 0.05;
        arms += o * 0.12;
        eyeBoost = 1 + o * 0.7;
      } else if (st === 'attack') {
        const l = Math.sin(k * Math.PI);
        root.t[2] += l * 0.55 * I;
        root.t[1] += l * 0.05;
        body.r[0] -= l * 0.16;
        head.r[0] += l * 0.20;
        jaw += l * 0.42 * I;
        arms += l * 0.30;
        eyeBoost = 1 + l * 0.6;
        root.r[1] += Math.sin(tt * 40) * 0.01 * l;
      } else if (st === 'hit') {
        const e = Math.exp(-k * 4.0) * (1 - k);
        const sh = Math.sin(tt * 120) * e;
        root.t[0] += sh * 0.055 * I;
        root.t[1] += Math.cos(tt * 90) * e * 0.035 * I;
        head.r[2] += sh * 0.12 * I;
        head.r[0] -= e * 0.10 * I;
        body.s[1] -= e * 0.035;
        body.s[0] += e * 0.02;
        jaw += e * 0.12 * I;
        arms -= e * 0.10;
        eyeBoost = 1 - e * 0.5;
      } else if (st === 'stagger') {
        const s = Math.sin(Math.min(1, k * 1.35) * Math.PI);
        root.r[0] -= s * 0.24 * I;
        root.t[1] -= s * 0.05;
        head.r[0] -= s * 0.25;
        head.r[2] += s * 0.10;
        body.r[1] += s * 0.10;
        arms += s * 0.35;
        jaw += s * 0.20;
        eyeBoost = 1 - s * 0.35;
      } else if (st === 'defeat') {
        const d = Math.max(0, (k - 0.22) / 0.78);
        dissolve = d;
        root.t[1] -= d * 0.55;
        root.t[2] -= d * 0.10;
        root.r[0] += d * 0.55;
        root.r[2] += d * 0.12;
        body.s[1] -= d * 0.10;
        head.r[0] += d * 0.25;
        jaw += d * 0.30;
        arms += d * 0.30;
        eyeBoost = Math.max(0, 1 - d * 1.6);
      }
      this.dissolve = dissolve;
      return { root, body, head, jaw, arms, eyeBoost, dissolve };
    }

    groupMatrix(a) {
      const pivot = (p, m) => M4.mul(M4.trans(p[0], p[1], p[2]), M4.mul(m, M4.trans(-p[0], -p[1], -p[2])));
      const trs = (o, pivotP) => {
        const m = M4.mul(M4.trans(o.t[0], o.t[1], o.t[2]),
          M4.mul(M4.rz(o.r[2]), M4.mul(M4.ry(o.r[1]), M4.rx(o.r[0]))));
        return pivot(pivotP, M4.mul(m, M4.scale(o.s[0], o.s[1], o.s[2])));
      };
      const rootM = M4.mul(M4.trans(a.root.t[0], a.root.t[1], a.root.t[2]),
        M4.mul(M4.rz(a.root.r[2]), M4.mul(M4.ry(a.root.r[1]), M4.rx(a.root.r[0]))));
      const bodyM = M4.mul(rootM, trs(a.body, [0, -0.60, 0]));
      const headM = M4.mul(bodyM, trs(a.head, [0, 0.10, 0.03]));
      const jawM = M4.mul(headM, pivot([0, 0.13, 0.20], M4.rx(a.jaw)));
      const armBase = M4.mul(bodyM, M4.mul(M4.rz(-a.arms), M4.rx(a.arms * 0.4)));
      const armL = M4.mul(armBase, pivot([-0.70, -0.46, 0.02], M4.rz(-a.arms * 0.5)));
      const armR = M4.mul(armBase, pivot([0.70, -0.46, 0.02], M4.rz(a.arms * 0.5)));
      return { root: rootM, body: bodyM, head: headM, jaw: jawM, armL, armR };
    }

    orbitMatrix(orbit, time) {
      const t = time * 0.001;
      const a = orbit.phase + t * orbit.speed;
      const x = Math.cos(a) * orbit.r;
      const z = Math.sin(a) * orbit.r * 0.55 - 0.15;
      const y = orbit.y + Math.sin(t * 1.3 + orbit.phase) * 0.06;
      return M4.mul(M4.trans(x, y, z), M4.mul(M4.ry(t * orbit.spin + orbit.phase), M4.rx(t * 0.7)));
    }

    projectPoint(vp, m, p) {
      const w = M4.apply(m, p);
      const x = w[0], y = w[1], z = w[2];
      const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
      const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
      const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
      const iw = cw ? 1 / cw : 0;
      return [cx * iw, cy * iw, z];
    }

    // Used by tests: projected anchors prove the model is upright and framed.
    debugProjection() {
      if (!this._last) return null;
      const { vp, groups, w, h } = this._last;
      const proj = (p, m) => this.projectPoint(vp, m, p);
      const head = proj([0, 0.30, 0.06], groups.head);
      const crown = proj([0, 1.12, -0.34], groups.head);
      const chin = proj([0, -0.02, 0.30], groups.jaw);
      const ground = proj(this.ground, M4.ident());
      const eyeL = proj(this.eyeAnchors[0], groups.head);
      const eyeR = proj(this.eyeAnchors[1], groups.head);
      const sx = (p) => (p[0] * 0.5 + 0.5) * w;
      const sy = (p) => (1 - (p[1] * 0.5 + 0.5)) * h;
      return {
        w, h,
        head: [sx(head), sy(head)], crown: [sx(crown), sy(crown)], chin: [sx(chin), sy(chin)],
        ground: [sx(ground), sy(ground)], eyeL: [sx(eyeL), sy(eyeL)], eyeR: [sx(eyeR), sy(eyeR)],
        tris: this.triCount || 0, meshes: this.meshCount || 0, mode: this.mode
      };
    }

    draw(time = performance.now(), dt = 16) {
      const c = this.canvas;
      const lastFt = this.ftAvg == null ? 16 : this.ftAvg;
      const dpr = Math.min(lastFt > 45 ? 1 : (this.quality ? 1.5 : 1.1), root.devicePixelRatio || 1);
      const cssW = c.clientWidth || 0, cssH = c.clientHeight || 0;
      const w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const f = this.fallback;
      if (f.width !== w || f.height !== h || f.style.width !== cssW + 'px') {
        f.width = w; f.height = h; f.style.width = cssW + 'px'; f.style.height = cssH + 'px';
      }
      this.hitAmp = Math.max(0, this.hitAmp - dt * 0.0035);
      this.flash = Math.max(0, this.flash - dt * 0.004);
      this.frame++;
      const ft = Math.max(1, dt || 16);
      this.ftAvg = this.ftAvg == null ? ft : this.ftAvg * 0.9 + ft * 0.1;
      const eco = this.ftAvg > 45;      // software renderer / very slow device
      this.eco = eco;
      if (!this.gl || this.glFailed || this.lost) { this.draw2d(time, cssW, cssH); return; }
      if (!this.parts || !cssW || !cssH) return;
      const gl = this.gl;
      const a = this.anim(time);
      const groups = this.groupMatrix(a);
      const aspect = w / h;
      const prog = eco ? this.progEco : this.prog;
      const u = eco ? this.uEco : this.u;
      const cam = this.cam;
      const eye = [Math.sin(cam.az) * Math.cos(cam.el) * cam.dist, cam.ty + Math.sin(cam.el) * cam.dist, Math.cos(cam.az) * Math.cos(cam.el) * cam.dist];
      const proj = M4.perspective(cam.fov, aspect, 0.1, 30);
      const view = M4.lookAt(eye, [0, cam.ty, 0], [0, 1, 0]);
      const vp = M4.mul(proj, view);
      this._last = { vp, groups, w, h, eye };
      const fit = { fitX: 1, fitY: 1, aspect, canvasAspect: aspect, w, h };
      this._fit = fit;

      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      // ---- soft dark backdrop behind the boss (separates it from the stage art) ----
      gl.useProgram(this.shadowProg);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.enableVertexAttribArray(this.shadowA);
      gl.vertexAttribPointer(this.shadowA, 2, gl.FLOAT, false, 8, 0);
      const bp = this.projectPoint(vp, M4.ident(), [0, 0.0, 0]);
      gl.uniform2f(this.su.uCenter, bp[0], bp[1]);
      gl.uniform2f(this.su.uSize, 0.58, 1.05);
      gl.uniform1f(this.su.uAlpha, 0.40);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      // coloured halo (palette) so the boss separates from the stage art
      if (!eco) {
      gl.useProgram(this.glowProg);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.enableVertexAttribArray(this.glowA);
      gl.vertexAttribPointer(this.glowA, 2, gl.FLOAT, false, 8, 0);
      const pal0 = (this.boss && this.boss.palette) || { emissive: '#2fb8ff' };
      const hx = (t) => [1, 3, 5].map((i) => parseInt(t.slice(i, i + 2), 16) / 255);
      const em0 = hx(pal0.emissive);
      gl.uniform2f(this.gu.uCenter, bp[0], bp[1] - 0.02);
      gl.uniform2f(this.gu.uSize, 0.50, 0.72);
      gl.uniform3f(this.gu.uColor, em0[0], em0[1], em0[2]);
      gl.uniform1f(this.gu.uAlpha, 0.30);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }
      // ---- ground shadow (drawn first, no depth write) ----
      const gp = this.projectPoint(vp, M4.ident(), this.ground);
      const gy = this.projectPoint(vp, M4.ident(), [this.ground[0] + 0.75, this.ground[1], this.ground[2] + 0.10]);
      const gz = this.projectPoint(vp, M4.ident(), [this.ground[0], this.ground[1], this.ground[2] + 0.25]);
      const shW = Math.min(1.4, Math.abs(gy[0] - gp[0]) * 0.9), shH = Math.min(0.7, Math.abs(gz[1] - gp[1]) * 1.4);
      gl.useProgram(this.shadowProg);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.enableVertexAttribArray(this.shadowA);
      gl.vertexAttribPointer(this.shadowA, 2, gl.FLOAT, false, 8, 0);
      gl.uniform2f(this.su.uCenter, gp[0], gp[1] - shH * 0.18);
      gl.uniform2f(this.su.uSize, Math.max(0.12, shW), Math.max(0.06, shH * 0.55));
      gl.uniform1f(this.su.uAlpha, 0.55 - this.dissolve * 0.4);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);

      // ---- the model ----
      gl.useProgram(prog);
      gl.uniformMatrix4fv(u.uProj, false, proj);
      gl.uniformMatrix4fv(u.uView, false, view);
      gl.uniform3f(u.uCam, eye[0], eye[1], eye[2]);
      const pal = (this.boss && this.boss.palette) || { rim: '#9fe9ff', emissive: '#2fb8ff' };
      const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
      const rim = hex(pal.rim), emis = hex(pal.emissive);
      const fill = [Math.min(1, emis[0] * 0.8 + 0.18), Math.min(1, emis[1] * 0.8 + 0.20), Math.min(1, emis[2] * 0.8 + 0.26)];
      gl.uniform3f(u.uRimC, rim[0], rim[1], rim[2]);
      gl.uniform3f(u.uEmis, emis[0], emis[1], emis[2]);
      gl.uniform3f(u.uFillC, fill[0], fill[1], fill[2]);
      gl.uniform3f(u.uSkyC, 0.30 + rim[0] * 0.22, 0.34 + rim[1] * 0.22, 0.44 + rim[2] * 0.18);
      gl.uniform3f(u.uGroundC, 0.10, 0.09, 0.12);
      gl.uniform1f(u.uFlash, this.flash);
      gl.uniform1f(u.uDissolve, a.dissolve);
      gl.uniform1f(u.uTime, time * 0.001);
      const drawPart = (part, model, eyeBoost) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, part.vbo);
        const aPos = gl.getAttribLocation(this.prog, 'aPos'), aNrm = gl.getAttribLocation(this.prog, 'aNrm');
        gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(aNrm); gl.vertexAttribPointer(aNrm, 3, gl.FLOAT, false, 24, 12);
        gl.uniformMatrix4fv(u.uModel, false, model);
        gl.uniformMatrix3fv(u.uNrmMat, false, M4.normalMat(model));
        const m = part.mat;
        gl.uniform3f(u.uBase, m.base[0], m.base[1], m.base[2]);
        gl.uniform3f(u.uEmis, m.emissive[0] * (m.kind === 4 ? eyeBoost : 1), m.emissive[1] * (m.kind === 4 ? eyeBoost : 1), m.emissive[2] * (m.kind === 4 ? eyeBoost : 1));
        gl.uniform1f(u.uSpec, m.spec);
        gl.uniform1f(u.uGloss, m.gloss);
        gl.uniform1f(u.uEmisAmt, m.emis);
        gl.uniform1f(u.uFres, m.fres);
        gl.uniform1f(u.uCrack, m.crack);
        gl.uniform1f(u.uKind, m.kind);
        gl.uniform1f(u.uOpacity, m.opacity);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.ibo);
        gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_SHORT, 0);
      };
      // opaque pass: disable blending so the depth buffer resolves cleanly
      gl.disable(gl.BLEND);
      for (const part of this.parts) drawPart(part, M4.mul(groups[part.group] || groups.body, M4.ident()), a.eyeBoost);
      for (const part of this.shards) drawPart(part, M4.mul(groups.root, this.orbitMatrix(part.orbit, time)), a.eyeBoost);

      // ---- additive eye / core glow and ground bounce ----
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.useProgram(this.glowProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.enableVertexAttribArray(this.glowA);
      gl.vertexAttribPointer(this.glowA, 2, gl.FLOAT, false, 8, 0);
      const glow = (p, m, size, color, alpha) => {
        const s = this.projectPoint(vp, m, p);
        gl.uniform2f(this.gu.uCenter, s[0], s[1]);
        gl.uniform2f(this.gu.uSize, size, size);
        gl.uniform3f(this.gu.uColor, color[0], color[1], color[2]);
        gl.uniform1f(this.gu.uAlpha, alpha);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      };
      const ec = this.eyeColor;
      const eb = a.eyeBoost;
      for (const e of this.eyeAnchors) glow(e, groups.head, this.eyeSize * eb, ec, 0.58 * eb);
      if (this.core) glow(this.core, groups.body, 0.16, ec, 0.26 * (1 - this.dissolve));
      glow(this.ground, M4.ident(), 0.30, emis, 0.14 * (1 - this.dissolve));
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      // readPixels-based tests can call gl.finish via the context; keep the last frame
      this.lastDraw = '3d';
      this.mode = this.isGL2 ? 'WebGL2 3D' : 'WebGL 3D';
    }

    // Canvas 2D fallback: draw the shipped art with the old transform set.
    draw2d(time, w, h) {
      const ctx = this.ctx2d;
      if (!ctx || !w || !h) return;
      const dpr = Math.min(this.quality ? 2 : 1.25, root.devicePixelRatio || 1);
      const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
      if (this.fallback.width !== W || this.fallback.height !== H) { this.fallback.width = W; this.fallback.height = H; }
      this.fallback.style.width = w + 'px'; this.fallback.style.height = h + 'px';
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (!this.img) return;
      if (this.force2d && this.state !== 'idle' && this.state !== 'defeat' && time-this.stateAt>=this.stateDur) this.state='idle';
      const t = time * 0.001;
      const scale = Math.min(W*.98/this.img.width,H*.98/this.img.height);
      const iw=this.img.width*scale, ih=this.img.height*scale;
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.translate(W / 2, H / 2 + H * 0.03);
      const breath = 1 + Math.sin(t * 1.75) * 0.012;
      ctx.scale(breath, breath);
      if (this.force2d && this.state === 'attack') ctx.translate(Math.sin(Math.max(0,Math.min(1,(time-this.stateAt)/650))*Math.PI)*W*.035,0);
      if (this.force2d && this.state === 'defeat') ctx.globalAlpha = Math.max(0,1-(time-this.stateAt)/1400);
      if (this.flash > 0.02) ctx.filter = 'brightness(' + (1 + this.flash * 0.7) + ')';
      ctx.drawImage(this.img, -iw / 2, -ih / 2, iw, ih);
      ctx.restore();
      this.lastDraw = '2d';
      this.mode = this.force2d ? 'Canvas 2D' : 'Canvas 2D (fallback)';
      this.canvas.style.visibility = 'hidden';
      this.fallback.style.display = 'block';
    }
  }

  root.BossRenderer = BossRenderer;
  // geometry builders exposed for the No.001-D5 unit tests
  root.Monblo3DGeo = { ellipsoid, superGeo, lathe, tube, box, M4, build: (i, acc) => BUILDERS[i](acc) };
})(globalThis);
