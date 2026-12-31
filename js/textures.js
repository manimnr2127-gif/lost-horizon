// Procedural AAA PBR Texture Pipeline + PMREM Image-Based Lighting (IBL) Generator.
// Generates paired Albedo (SRGB), Tangent-Space Normal (Sobel gradient from heightfield),
// and Linear Roughness maps for every major surface — 100% offline, zero missing files!

import * as THREE from '../vendor/three.module.min.js';

const managedTextures = [];

function trackTex(tex) {
  managedTextures.push(tex);
  return tex;
}

export function applyTextureAnisotropy(maxAniso) {
  const safe = Math.max(1, maxAniso || 4);
  for (const t of managedTextures) {
    t.anisotropy = safe;
    t.needsUpdate = true;
  }
}

function makeCanvas(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return { canvas, ctx: canvas.getContext('2d') };
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Tileable 2D value noise
function tileNoise(u, v, freq) {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % freq) + freq) % freq;
  const y0 = ((iy % freq) + freq) % freq;
  const x1 = (x0 + 1) % freq;
  const y1 = (y0 + 1) % freq;
  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function configureTex(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return trackTex(tex);
}

// Generates a real tangent-space normal map canvas via Sobel filter from a heightFloat array [0..1]
function buildNormalFromHeight(height, size, strength = 2.6, repeatX = 1, repeatY = 1) {
  const { canvas, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const sample = (x, y) => {
    const xx = ((x % size) + size) % size;
    const yy = ((y % size) + size) % size;
    return height[yy * size + xx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t  = sample(x,     y - 1);
      const tr = sample(x + 1, y - 1);
      const l  = sample(x - 1, y);
      const r  = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b  = sample(x,     y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;

      const idx = (y * size + x) * 4;
      d[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTex(canvas, repeatX, repeatY, false);
}

// Procedural PMREM Image-Based Lighting environment map (sky dome + sun + ocean bounce)
// Gives realistic specular reflections on water, glass, metal, rocks & wet surfaces!
export function createProceduralEnvironmentMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Rich atmospheric gradient (zenith sapphire -> warm horizon -> ocean teal -> dark earth)
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, '#1c5a8f');
  g.addColorStop(0.32, '#5ba0c9');
  g.addColorStop(0.49, '#dcecf2');
  g.addColorStop(0.52, '#f2ddc0');
  g.addColorStop(0.58, '#1e6e85');
  g.addColorStop(0.75, '#1b4738');
  g.addColorStop(1.0, '#0e1f1c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Soft sun disk reflection highlight
  const sg = ctx.createRadialGradient(w * 0.65, h * 0.34, 4, w * 0.65, h * 0.34, 72);
  sg.addColorStop(0, 'rgba(255,250,232,1)');
  sg.addColorStop(0.22, 'rgba(255,226,168,0.65)');
  sg.addColorStop(1, 'rgba(255,210,140,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, w, h);

  // Subtle cloud streaks for realistic metallic & glass breakup
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    ctx.ellipse(hash2(i, 1.4) * w, h * (0.28 + hash2(i, 3.2) * 0.18), 22 + hash2(i, 5.1) * 44, 3 + hash2(i, 7.2) * 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const eqTex = new THREE.CanvasTexture(canvas);
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;
  const envRT = pmrem.fromEquirectangular(eqTex);
  eqTex.dispose();
  pmrem.dispose();
  return envRT.texture;
}

// ---- 1. TERRAIN MICRO-DETAIL PBR SET (Albedo + Normal + Roughness) ----
export function createTerrainDetailPBR(repeatX = 32, repeatY = 32) {
  const size = 256;
  const { canvas: cMap, ctx: mCtx } = makeCanvas(size);
  const { canvas: cRough, ctx: rCtx } = makeCanvas(size);
  const mImg = mCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = tileNoise(u, v, 8);
      const n2 = tileNoise(u, v, 20);
      const n3 = tileNoise(u, v, 48);
      const grain = hash2(x, y);
      const h = n1 * 0.45 + n2 * 0.30 + n3 * 0.17 + grain * 0.08;
      height[y * size + x] = h;

      // Subtle neutral multiplier so vertex biome colors stay vibrant and crisp
      const shade = Math.round(188 + (h - 0.5) * 95);
      const i4 = (y * size + x) * 4;
      mImg.data[i4] = shade;
      mImg.data[i4 + 1] = shade;
      mImg.data[i4 + 2] = Math.max(0, shade - 4);
      mImg.data[i4 + 3] = 255;

      const rough = Math.round(190 + (1 - h) * 58);
      rImg.data[i4] = rough; rImg.data[i4 + 1] = rough; rImg.data[i4 + 2] = rough; rImg.data[i4 + 3] = 255;
    }
  }
  mCtx.putImageData(mImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: configureTex(cMap, repeatX, repeatY, true),
    normalMap: buildNormalFromHeight(height, size, 2.8, repeatX, repeatY),
    roughnessMap: configureTex(cRough, repeatX, repeatY, false),
  };
}

// Keep back-compat helper
export function createTerrainDetailTexture() {
  return createTerrainDetailPBR(32, 32).map;
}

// ---- 2. WEATHERED TIMBER PLANK PBR SET ----
export function createWoodPBR(baseHex = '#725339', darkHex = '#3f2b1c', repeatX = 2, repeatY = 2) {
  const size = 256;
  const { canvas: cMap, ctx: mCtx } = makeCanvas(size);
  const { canvas: cRough, ctx: rCtx } = makeCanvas(size);
  const height = new Float32Array(size * size);

  mCtx.fillStyle = baseHex;
  mCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);

  const planks = 6;
  const pw = size / planks;
  for (let p = 0; p < planks; p++) {
    const x0 = p * pw;
    const tone = (hash2(p, 7.1) - 0.5) * 28;
    mCtx.fillStyle = tone > 0 ? `rgba(255,235,205,${tone / 240})` : `rgba(20,12,6,${-tone / 170})`;
    mCtx.fillRect(x0, 0, pw, size);

    // Fibrous wood streaks
    for (let g = 0; g < 26; g++) {
      const gx = x0 + 2 + hash2(p * 31 + g, 2.2) * (pw - 4);
      const dark = hash2(g, p * 5) > 0.45;
      mCtx.strokeStyle = dark ? 'rgba(32,19,10,0.22)' : 'rgba(222,190,152,0.14)';
      mCtx.lineWidth = 1 + hash2(g, 9.1) * 1.4;
      mCtx.beginPath();
      mCtx.moveTo(gx, 0);
      mCtx.bezierCurveTo(gx + 3, size * 0.35, gx - 3, size * 0.7, gx, size);
      mCtx.stroke();
    }

    // Nail rivets at board ends
    [18, size - 18].forEach((ny) => {
      [x0 + 8, x0 + pw - 8].forEach((nx) => {
        mCtx.fillStyle = '#29221d';
        mCtx.beginPath(); mCtx.arc(nx, ny, 2.1, 0, Math.PI * 2); mCtx.fill();
      });
    });

    // Deep dark plank seam
    mCtx.fillStyle = darkHex;
    mCtx.fillRect(x0, 0, 2.5, size);
    rCtx.fillStyle = '#efefef';
    rCtx.fillRect(x0, 0, 3, size);
  }

  // Extract height for real normal map
  const md = mCtx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    const lum = (md[i * 4] * 0.3 + md[i * 4 + 1] * 0.59 + md[i * 4 + 2] * 0.11) / 255;
    height[i] = lum;
  }

  return {
    map: configureTex(cMap, repeatX, repeatY, true),
    normalMap: buildNormalFromHeight(height, size, 3.2, repeatX, repeatY),
    roughnessMap: configureTex(cRough, repeatX, repeatY, false),
  };
}

export function createWoodTexture(baseHex = '#6e4e35', darkHex = '#46301f', repeatX = 2, repeatY = 2) {
  return createWoodPBR(baseHex, darkHex, repeatX, repeatY).map;
}

// ---- 3. WEATHERED REINFORCED CONCRETE PBR SET ----
export function createConcretePBR(repeatX = 3, repeatY = 2) {
  const size = 256;
  const { canvas: cMap, ctx: mCtx } = makeCanvas(size);
  const { canvas: cRough, ctx: rCtx } = makeCanvas(size);
  const height = new Float32Array(size * size);

  mCtx.fillStyle = '#8b9396';
  mCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  // Surface mottling, lichen & aggregate
  for (let i = 0; i < 950; i++) {
    const x = hash2(i, 1.7) * size;
    const y = hash2(i, 8.9) * size;
    const r = 2 + hash2(i, 5.2) * 18;
    const dark = hash2(i, 3.4) > 0.48;
    mCtx.fillStyle = dark ? 'rgba(38,44,46,0.09)' : 'rgba(224,230,232,0.09)';
    mCtx.beginPath(); mCtx.arc(x, y, r, 0, Math.PI * 2); mCtx.fill();
    rCtx.fillStyle = dark ? 'rgba(180,180,180,0.22)' : 'rgba(235,235,235,0.2)';
    rCtx.beginPath(); rCtx.arc(x, y, r * 0.8, 0, Math.PI * 2); rCtx.fill();
  }

  // Architectural formwork seams & tie holes
  mCtx.strokeStyle = 'rgba(30,36,38,0.45)';
  mCtx.lineWidth = 2.2;
  mCtx.strokeRect(1, 1, size - 2, size - 2);
  mCtx.beginPath();
  mCtx.moveTo(0, size / 2); mCtx.lineTo(size, size / 2);
  mCtx.moveTo(size / 2, 0); mCtx.lineTo(size / 2, size);
  mCtx.stroke();

  [[32, 32], [96, 32], [160, 32], [224, 32], [32, 160], [96, 160], [160, 160], [224, 160]].forEach(([hx, hy]) => {
    mCtx.fillStyle = 'rgba(28,33,35,0.6)';
    mCtx.beginPath(); mCtx.arc(hx, hy, 2.5, 0, Math.PI * 2); mCtx.fill();
  });

  // Vertical rain & rust streaks + mossy base weathering
  for (let i = 0; i < 24; i++) {
    const rx = hash2(i, 4.7) * size;
    const len = 36 + hash2(i, 9.2) * 140;
    const rg = mCtx.createLinearGradient(0, 0, 0, len);
    const rusty = i % 5 === 0;
    rg.addColorStop(0, rusty ? 'rgba(116,66,38,0.24)' : 'rgba(38,48,42,0.22)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    mCtx.fillStyle = rg;
    mCtx.fillRect(rx, 0, 3 + hash2(i, 2.1) * 5, len);
  }

  const baseMoss = mCtx.createLinearGradient(0, size * 0.62, 0, size);
  baseMoss.addColorStop(0, 'rgba(46,72,44,0)');
  baseMoss.addColorStop(1, 'rgba(42,68,40,0.42)');
  mCtx.fillStyle = baseMoss;
  mCtx.fillRect(0, 0, size, size);

  const md = mCtx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    height[i] = (md[i * 4] * 0.3 + md[i * 4 + 1] * 0.59 + md[i * 4 + 2] * 0.11) / 255;
  }

  return {
    map: configureTex(cMap, repeatX, repeatY, true),
    normalMap: buildNormalFromHeight(height, size, 2.9, repeatX, repeatY),
    roughnessMap: configureTex(cRough, repeatX, repeatY, false),
  };
}

export function createConcreteTexture(repeatX = 3, repeatY = 2) {
  return createConcretePBR(repeatX, repeatY).map;
}

// ---- 4. ANCIENT MOSSY MASONRY STONE PBR SET ----
export function createStonePBR(repeatX = 2, repeatY = 2, mossy = true) {
  const size = 256;
  const { canvas: cMap, ctx: mCtx } = makeCanvas(size);
  const { canvas: cRough, ctx: rCtx } = makeCanvas(size);
  const height = new Float32Array(size * size);

  mCtx.fillStyle = '#33383a'; // Deep dark mortar
  mCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e8e8e8';
  rCtx.fillRect(0, 0, size, size);

  const rows = 6;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 32;
    const cols = 4;
    const cw = size / cols;
    for (let c = -1; c <= cols; c++) {
      const bx = c * cw + offset;
      const by = r * rh;
      const t = Math.floor(86 + hash2(r * 13 + c, 2.9) * 48);
      mCtx.fillStyle = `rgb(${t},${t + 3},${t + 4})`;
      mCtx.fillRect(bx + 3, by + 3, cw - 6, rh - 6);

      // Subtle beveled top edge highlight
      mCtx.fillStyle = 'rgba(220,228,230,0.16)';
      mCtx.fillRect(bx + 3, by + 3, cw - 6, 3);

      // Surface pits
      for (let p = 0; p < 12; p++) {
        mCtx.fillStyle = 'rgba(25,28,30,0.22)';
        mCtx.fillRect(bx + 5 + hash2(r + p, c) * (cw - 12), by + 5 + hash2(c + p, r) * (rh - 12), 3, 2);
      }

      if (mossy && hash2(r + c * 2, 7.3) > 0.52) {
        mCtx.fillStyle = 'rgba(54,90,46,0.48)';
        mCtx.fillRect(bx + 2, by + 2, cw - 4, 8 + hash2(c, r) * 11);
      }
      rCtx.fillStyle = `rgb(${180 + (r % 3) * 15},${180 + (r % 3) * 15},${180 + (r % 3) * 15})`;
      rCtx.fillRect(bx + 3, by + 3, cw - 6, rh - 6);
    }
  }

  const md = mCtx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    height[i] = (md[i * 4] * 0.3 + md[i * 4 + 1] * 0.59 + md[i * 4 + 2] * 0.11) / 255;
  }

  return {
    map: configureTex(cMap, repeatX, repeatY, true),
    normalMap: buildNormalFromHeight(height, size, 4.2, repeatX, repeatY),
    roughnessMap: configureTex(cRough, repeatX, repeatY, false),
  };
}

export function createStoneTexture(repeatX = 2, repeatY = 2, mossy = true) {
  return createStonePBR(repeatX, repeatY, mossy).map;
}

// ---- 5. LAB INTERIOR TILED EPOXY FLOOR PBR SET ----
export function createLabTilePBR(repeatX = 6, repeatY = 5) {
  const size = 256;
  const { canvas: cMap, ctx: mCtx } = makeCanvas(size);
  const { canvas: cRough, ctx: rCtx } = makeCanvas(size);
  const height = new Float32Array(size * size);

  mCtx.fillStyle = '#404c52';
  mCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#6c6c6c'; // Slightly glossy lab floor
  rCtx.fillRect(0, 0, size, size);

  const tiles = 4;
  const tw = size / tiles;
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const shade = 74 + Math.floor((hash2(tx * 7, ty * 13) - 0.5) * 14);
      mCtx.fillStyle = `rgb(${shade},${shade + 9},${shade + 14})`;
      mCtx.fillRect(tx * tw + 2, ty * tw + 2, tw - 4, tw - 4);
      // Light scuff dust
      if (hash2(tx + 1, ty + 3) > 0.55) {
        mCtx.fillStyle = 'rgba(130,124,108,0.16)';
        mCtx.beginPath(); mCtx.arc(tx * tw + tw * 0.5, ty * tw + tw * 0.5, 14, 0, Math.PI * 2); mCtx.fill();
      }
      rCtx.fillStyle = '#525252';
      rCtx.fillRect(tx * tw + 2, ty * tw + 2, tw - 4, tw - 4);
    }
  }

  const md = mCtx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    height[i] = (md[i * 4] * 0.3 + md[i * 4 + 1] * 0.59 + md[i * 4 + 2] * 0.11) / 255;
  }

  return {
    map: configureTex(cMap, repeatX, repeatY, true),
    normalMap: buildNormalFromHeight(height, size, 2.2, repeatX, repeatY),
    roughnessMap: configureTex(cRough, repeatX, repeatY, false),
  };
}

// ---- 6. RUSTED INDUSTRIAL STEEL PBR SET ----
export function createMetalPBR(repeatX = 2, repeatY = 2) {
  const size = 256;
  const { canvas: cMap, ctx: mCtx } = makeCanvas(size);
  const { canvas: cRough, ctx: rCtx } = makeCanvas(size);
  const height = new Float32Array(size * size);

  mCtx.fillStyle = '#3b484f';
  mCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#7c7c7c';
  rCtx.fillRect(0, 0, size, size);

  // Brushed horizontal grain
  for (let i = 0; i < 320; i++) {
    const y = hash2(i, 4.1) * size;
    mCtx.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    mCtx.fillRect(0, y, size, 1);
  }
  // Rust blotches around edges
  for (let i = 0; i < 95; i++) {
    const x = hash2(i, 2.2) * size;
    const y = hash2(i, 6.7) * size;
    const r = 4 + hash2(i, 8.1) * 14;
    if (x < 40 || x > size - 40 || y < 40 || y > size - 40 || i % 7 === 0) {
      mCtx.fillStyle = `rgba(118,58,32,${0.25 + hash2(i, 3.3) * 0.35})`;
      mCtx.beginPath(); mCtx.arc(x, y, r, 0, Math.PI * 2); mCtx.fill();
      rCtx.fillStyle = 'rgba(215,215,215,0.55)';
      rCtx.beginPath(); rCtx.arc(x, y, r, 0, Math.PI * 2); rCtx.fill();
    }
  }
  // Seam + rivets
  mCtx.strokeStyle = 'rgba(18,22,26,0.7)';
  mCtx.lineWidth = 3;
  mCtx.strokeRect(2, 2, size - 4, size - 4);
  for (let i = 18; i < size; i += 32) {
    [[i, 10], [i, size - 10], [10, i], [size - 10, i]].forEach(([rx, ry]) => {
      mCtx.fillStyle = '#5c6a72';
      mCtx.beginPath(); mCtx.arc(rx, ry, 2.5, 0, Math.PI * 2); mCtx.fill();
    });
  }

  const md = mCtx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) height[i] = md[i * 4] / 255;

  return {
    map: configureTex(cMap, repeatX, repeatY, true),
    normalMap: buildNormalFromHeight(height, size, 2.4, repeatX, repeatY),
    roughnessMap: configureTex(cRough, repeatX, repeatY, false),
  };
}

// ---- 7. FURROWED TREE BARK PBR SET ----
export function createBarkPBR(repeatX = 1, repeatY = 3) {
  const size = 256;
  const { canvas: cMap, ctx: mCtx } = makeCanvas(size);
  const height = new Float32Array(size * size);

  mCtx.fillStyle = '#4a3525';
  mCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 190; i++) {
    const x = hash2(i, 1.1) * size;
    const w = 2 + hash2(i, 5.5) * 8;
    const dark = hash2(i, 8.2) > 0.45;
    mCtx.fillStyle = dark ? 'rgba(26,17,11,0.52)' : 'rgba(116,89,64,0.38)';
    mCtx.fillRect(x, 0, w, size);
  }
  const md = mCtx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) height[i] = md[i * 4] / 255;

  return {
    map: configureTex(cMap, repeatX, repeatY, true),
    normalMap: buildNormalFromHeight(height, size, 4.5, repeatX, repeatY),
  };
}

// ---- 8. REALISTIC ALPHA-CUTOUT FOLIAGE TEXTURES (pine needle sprig, palm frond, broadleaf cluster) ----
export function createLeafClusterTexture(variant = 'broad') {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);

  if (variant === 'pine') {
    // Rich radiating pine needle bough
    for (let i = 0; i < 95; i++) {
      const a = (i / 95) * Math.PI * 2 + (hash2(i, 2.3) - 0.5) * 0.25;
      const len = 54 + hash2(i, 4.1) * 66;
      const g = Math.floor(68 + hash2(i, 7.2) * 52);
      ctx.strokeStyle = `rgb(${24 + (i % 14)},${g},${32 + (i % 10)})`;
      ctx.lineWidth = 4.2 + hash2(i, 1.9) * 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(size / 2 + Math.cos(a) * 10, size / 2 + Math.sin(a) * 10);
      ctx.lineTo(size / 2 + Math.cos(a) * len, size / 2 + Math.sin(a) * len);
      ctx.stroke();
    }
  } else if (variant === 'fern') {
    // Organic pinnate fern frond
    ctx.strokeStyle = '#336b2c';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(size / 2, size - 14); ctx.lineTo(size / 2, 18); ctx.stroke();
    for (let i = 0; i < 14; i++) {
      const y = size - 32 - i * 16;
      const span = Math.sin((i / 14) * Math.PI) * 92 + 12;
      ctx.fillStyle = `rgb(${44 + i * 2},${106 + i * 3},${40})`;
      [-1, 1].forEach((dir) => {
        ctx.beginPath();
        ctx.ellipse(size / 2 + dir * span * 0.52, y, span * 0.52, 7.5, dir * -0.22, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  } else if (variant === 'palm') {
    // Long arched tropical palm frond
    ctx.strokeStyle = '#477a32';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(size / 2, size - 6); ctx.lineTo(size / 2, 10); ctx.stroke();
    for (let i = 0; i < 20; i++) {
      const y = size - 20 - i * 11.5;
      const span = Math.sin(((i + 1) / 21) * Math.PI) * 108 + 10;
      ctx.fillStyle = `rgb(${42 + (i % 6) * 4},${112 + (i % 5) * 6},${38})`;
      [-1, 1].forEach((dir) => {
        ctx.beginPath();
        ctx.ellipse(size / 2 + dir * span * 0.5, y, span * 0.5, 5.2, dir * -0.35, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  } else {
    // Dense broadleaf canopy cluster
    for (let i = 0; i < 38; i++) {
      const a = hash2(i, 3.1) * Math.PI * 2;
      const dist = hash2(i, 6.4) * 68;
      const lx = size / 2 + Math.cos(a) * dist;
      const ly = size / 2 + Math.sin(a) * dist;
      const g = Math.floor(88 + hash2(i, 9.2) * 58);
      ctx.fillStyle = `rgb(${36 + (i % 18)},${g},${36 + (i % 12)})`;
      ctx.beginPath();
      ctx.ellipse(lx, ly, 24 + hash2(i, 1.8) * 18, 15 + hash2(i, 5.2) * 10, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return trackTex(tex);
}

// ---- 9. STORYTELLING SCREENS, SIGNAGE & DECALS ----
export function createFacilitySignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#152026';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#d4a353';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 228);

  // Subtle metallic wear lines
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 40; i++) ctx.fillRect(0, i * 6.5, 1024, 2);

  // Hazard bars
  ctx.fillStyle = '#d4a353';
  ctx.fillRect(38, 38, 28, 180);
  ctx.fillRect(958, 38, 28, 180);

  ctx.fillStyle = '#eef7f8';
  ctx.font = 'bold 92px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HELIOS-04', 512, 106);

  ctx.fillStyle = '#7ad7d6';
  ctx.font = '600 32px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('DEEP HORIZON RESEARCH & RESONANCE COMPLEX', 512, 184);

  return trackTex(configureTex(canvas, 1, 1, true));
}

export function createMonitorScreenTexture(variant = 'waveform') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#07171f';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = 'rgba(92,232,242,0.18)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 256; x += 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 160); ctx.stroke(); }
  for (let y = 0; y < 160; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }

  if (variant === 'radar') {
    ctx.strokeStyle = '#5ce8f2';
    ctx.lineWidth = 2;
    [22, 42, 62].forEach((r) => { ctx.beginPath(); ctx.arc(128, 86, r, 0, Math.PI * 2); ctx.stroke(); });
    ctx.fillStyle = 'rgba(92,232,242,0.22)';
    ctx.beginPath(); ctx.moveTo(128, 86); ctx.arc(128, 86, 62, -0.7, -0.1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ecc06c';
    ctx.beginPath(); ctx.arc(154, 62, 4, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.strokeStyle = '#52ffc8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 4) {
      const y = 84 + Math.sin(x * 0.085) * 32 * Math.sin(x * 0.015);
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  ctx.fillStyle = '#8ef4ff';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(variant === 'radar' ? 'SECTOR HELIOS // ACTIVE' : 'CORE RESONANCE: 432.0 Hz', 14, 22);
  ctx.fillStyle = '#ecc06c';
  ctx.font = '11px monospace';
  ctx.fillText('STATUS: STANDBY', 14, 146);

  return trackTex(configureTex(canvas, 1, 1, true));
}

export function createHazardStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1f262a';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#d4a348';
  for (let x = -64; x < 320; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 16, 64);
    ctx.lineTo(x + 40, 0);
    ctx.lineTo(x + 24, 0);
    ctx.closePath();
    ctx.fill();
  }
  return trackTex(configureTex(canvas, 2, 1, true));
}

export function createWaterfallTexture() {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#c8f3ff');
  grad.addColorStop(0.25, '#59b9dc');
  grad.addColorStop(0.5, '#eefcff');
  grad.addColorStop(0.75, '#46a8cf');
  grad.addColorStop(1, '#c8f3ff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 210; i++) {
    const x = hash2(i, 2.1) * size;
    const y = hash2(i, 6.7) * size;
    const h = 24 + hash2(i, 9.3) * 90;
    const w = 2 + hash2(i, 4.1) * 7;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + hash2(i, 1.5) * 0.45})`;
    ctx.fillRect(x, y, w, h);
    if (y + h > size) ctx.fillRect(x, y - size, w, h);
  }
  return configureTex(canvas, 1, 1.8, true);
}

export function createWaterNormalLikeTexture() {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  ctx.fillStyle = '#0e4c63';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    const x = hash2(i, 3.1) * size;
    const y = hash2(i, 5.9) * size;
    const rx = 8 + hash2(i, 7.2) * 28;
    const ry = 2 + hash2(i, 1.8) * 6;
    ctx.strokeStyle = `rgba(175,235,250,${0.1 + hash2(i, 8.3) * 0.16})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  }
  return configureTex(canvas, 22, 22, true);
}

export function createSoftGlowTexture(colorInner = 'rgba(255,255,255,1)', colorOuter = 'rgba(255,255,255,0)') {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, colorInner);
  g.addColorStop(0.45, colorInner.replace(',1)', ',0.45)'));
  g.addColorStop(1, colorOuter);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return trackTex(tex);
}

export function createFootprintTexture() {
  const size = 64;
  const { canvas, ctx } = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(84,68,44,0.48)';
  // Heel + sole imprint
  ctx.beginPath(); ctx.ellipse(32, 46, 9, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(32, 22, 11, 16, 0, 0, Math.PI * 2); ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return trackTex(tex);
}
