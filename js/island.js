// Realistic Island Terrain (PBR Albedo + Normal + Roughness + Rain Wetness),
// Custom GLSL Reflective Ocean (Gerstner swells, Fresnel sky reflection, sun glitter,
// shallow-to-deep underwater absorption, shoreline foam), distant horizon mountain ring,
// multi-layer Waterfall (Silver Cascade), driftwood & lagoon!

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, LANDMARKS } from './config.js';
import {
  createTerrainDetailPBR,
  createWaterfallTexture,
  createSoftGlowTexture,
  createWoodPBR,
} from './textures.js';

function hash2(ix, iz) {
  let n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function noise2(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}

function fbm(x, z, octaves = 4) {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += noise2(x * freq, z * freq) * amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

function blendPlateau(h, x, z, cx, cz, targetH, innerR, outerR) {
  const d = Math.hypot(x - cx, z - cz);
  if (d >= outerR) return h;
  const t = d <= innerR ? 1 : 1 - smoothstep((d - innerR) / (outerR - innerR));
  return lerp(h, targetH, t);
}

function distToSegment(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz || 1;
  const t = clamp(((x - ax) * dx + (z - az) * dz) / lenSq, 0, 1);
  return Math.hypot(x - (ax + t * dx), z - (az + t * dz));
}

export const TRAILS = [
  { ax: 0, az: 52, bx: 0, bz: 16, width: 3.1, heightA: 2.0, heightB: 4.5 },
  { ax: 0, az: 16, bx: 0, bz: -18, width: 3.2, heightA: 4.5, heightB: 7.2 },
  { ax: 0, az: 16, bx: 44, bz: 8, width: 2.8, heightA: 4.5, heightB: 8.0 },
  { ax: 0, az: 16, bx: -24, bz: -4, width: 2.8, heightA: 4.5, heightB: 2.5 },
  { ax: -24, az: -4, bx: -24, bz: -12, width: 3.0, heightA: 2.5, heightB: 2.2 },
  { ax: 8, az: -12, bx: 28, bz: -24, width: 2.6, heightA: 6.4, heightB: 9.2 },
  { ax: 44, az: 8, bx: 28, bz: -24, width: 2.3, heightA: 8.0, heightB: 9.2 },
  { ax: -6, az: 44, bx: -42, bz: 36, width: 2.6, heightA: 2.2, heightB: 1.6 },
];

export function getTrailFactor(x, z) {
  let best = 0;
  for (const seg of TRAILS) {
    const d = distToSegment(x, z, seg.ax, seg.az, seg.bx, seg.bz);
    if (d < seg.width * 1.65) {
      const f = 1 - smoothstep(clamp((d - seg.width * 0.45) / (seg.width * 1.2), 0, 1));
      if (f > best) best = f;
    }
  }
  return best;
}

export function getTerrainHeight(x, z) {
  const nx = x / 78;
  const nz = (z + 6) / 76;
  const angle = Math.atan2(nz, nx);
  const coastWarp =
    0.16 * Math.sin(angle * 3 + 0.5) +
    0.11 * Math.cos(angle * 5 - 1.1) +
    0.07 * Math.sin(angle * 7 + 2.0);
  const radial = Math.hypot(nx, nz) + coastWarp * 0.45;

  const bayDist = Math.hypot(x / 19, (z - 64) / 14);
  const bayScoop = bayDist < 1.3 ? (1 - smoothstep(clamp(bayDist / 1.3, 0, 1))) * 5.2 : 0;

  let h = (1.0 - smoothstep(clamp((radial - 0.12) / 0.92, 0, 1))) * 15.5;
  h -= Math.max(0, radial - 0.85) * 26;

  const ridge = fbm(x * 0.022 + 5.2, z * 0.022 - 3.1, 4);
  h += (ridge - 0.45) * 9.5 * clamp(1.15 - radial, 0, 1);

  const mainPeakD = Math.hypot((x - 4) / 36, (z + 62) / 26);
  if (mainPeakD < 1.35) {
    const p = Math.pow(1 - smoothstep(clamp(mainPeakD / 1.35, 0, 1)), 1.45);
    h += p * (34 + fbm(x * 0.08, z * 0.08, 3) * 11);
  }
  const westCliffD = Math.hypot((x + 42) / 22, (z + 32) / 18);
  if (westCliffD < 1.25) {
    const p = Math.pow(1 - smoothstep(clamp(westCliffD / 1.25, 0, 1)), 1.2);
    h += p * 23;
  }
  const eastPeakD = Math.hypot((x - 48) / 24, (z + 52) / 20);
  if (eastPeakD < 1.25) {
    const p = Math.pow(1 - smoothstep(clamp(eastPeakD / 1.25, 0, 1)), 1.35);
    h += p * 21;
  }

  h -= bayScoop;

  h = blendPlateau(h, x, z, LANDMARKS.camp.x, LANDMARKS.camp.z, LANDMARKS.camp.y, 7.5, 16);
  h = blendPlateau(h, x, z, 0, 50, 1.9, 6, 13);
  h = blendPlateau(h, x, z, LANDMARKS.crossroads.x, LANDMARKS.crossroads.z, LANDMARKS.crossroads.y, 6, 15);
  h = blendPlateau(h, x, z, LANDMARKS.watchtower.x, LANDMARKS.watchtower.z, LANDMARKS.watchtower.y, 7.5, 16);
  h = blendPlateau(h, x, z, LANDMARKS.monolith.x, LANDMARKS.monolith.z, LANDMARKS.monolith.y, 8.5, 17);
  h = blendPlateau(h, x, z, LANDMARKS.facility.x, LANDMARKS.facility.z, LANDMARKS.facility.y, 12.5, 22);
  h = blendPlateau(h, x, z, LANDMARKS.swBeach.x, LANDMARKS.swBeach.z, LANDMARKS.swBeach.y, 6.5, 15);
  h = blendPlateau(h, x, z, LANDMARKS.seCove.x, LANDMARKS.seCove.z, LANDMARKS.seCove.y, 5.5, 13);

  h = blendPlateau(h, x, z, LANDMARKS.lagoon.x, LANDMARKS.lagoon.z, -0.35, 5.8, 12.5);
  h = blendPlateau(h, x, z, -24, -22, 2.2, 8.0, 14.0);
  h = blendPlateau(h, x, z, -24, -12, 2.2, 5.2, 10.5);
  h = blendPlateau(h, x, z, -38, -24, 19.2, 5.5, 11.5);

  for (const seg of TRAILS) {
    const dx = seg.bx - seg.ax;
    const dz = seg.bz - seg.az;
    const lenSq = dx * dx + dz * dz || 1;
    const t = clamp(((x - seg.ax) * dx + (z - seg.az) * dz) / lenSq, 0, 1);
    const px = seg.ax + t * dx;
    const pz = seg.az + t * dz;
    const d = Math.hypot(x - px, z - pz);
    if (d < seg.width * 1.8) {
      const target = lerp(seg.heightA, seg.heightB, t);
      const blend = (1 - smoothstep(clamp((d - seg.width * 0.6) / (seg.width * 1.2), 0, 1))) * 0.62;
      h = lerp(h, target, blend);
    }
  }

  return clamp(h, -9.5, 48);
}

export function getWalkableHeight(x, z) {
  let h = getTerrainHeight(x, z);
  if (Math.abs(x) <= 2.65 && z >= 49.5 && z <= 71.2) {
    h = Math.max(h, 2.05);
  }
  if (Math.abs(x) <= 10.5 && z >= -37.2 && z <= -15.5) {
    h = Math.max(h, LANDMARKS.facility.y + 0.14);
  }
  if (Math.hypot(x - LANDMARKS.watchtower.x, z - LANDMARKS.watchtower.z) <= 5.6) {
    h = Math.max(h, LANDMARKS.watchtower.y + 0.18);
  }
  if (Math.hypot(x - LANDMARKS.monolith.x, z - LANDMARKS.monolith.z) <= 4.2) {
    h = Math.max(h, LANDMARKS.monolith.y + 0.22);
  }
  return h;
}

export function getSurfaceType(x, z) {
  if (Math.abs(x) <= 2.65 && z >= 49.5 && z <= 71.2) return 'wood';
  if (Math.abs(x - LANDMARKS.facility.x) <= 9.0 && z >= LANDMARKS.facility.z - 8.0 && z <= LANDMARKS.facility.z + 8.0) return 'indoor';
  if (Math.abs(x) <= 10.5 && z >= -37.2 && z <= -15.5) return 'stone';
  if (Math.hypot(x - LANDMARKS.watchtower.x, z - LANDMARKS.watchtower.z) <= 6.2) return 'stone';
  if (Math.hypot(x - LANDMARKS.monolith.x, z - LANDMARKS.monolith.z) <= 9.0) return 'stone';
  if (Math.abs(x + 24) <= 7.5 && z <= -12 && z >= -30) return 'stone';
  const h = getTerrainHeight(x, z);
  if (h < 0.35 && Math.hypot(x - LANDMARKS.lagoon.x, z - LANDMARKS.lagoon.z) < 10.5) return 'water';
  if (h < 0.15) return 'water';
  if (h < 2.2) return 'sand';
  return 'grass';
}

function getSlope(x, z) {
  const e = 1.1;
  const hx = getTerrainHeight(x + e, z) - getTerrainHeight(x - e, z);
  const hz = getTerrainHeight(x, z + e) - getTerrainHeight(x, z - e);
  return Math.hypot(hx, hz) / (2 * e);
}

export function buildIsland(scene, qualityPreset) {
  const group = new THREE.Group();
  group.name = 'island_root';

  // ---- 1. HIGH-DETAIL PBR TERRAIN MESH ----
  const segs = WORLD.TERRAIN_SEGMENTS;
  const geo = new THREE.PlaneGeometry(WORLD.SIZE, WORLD.SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  const colDeepSand = new THREE.Color('#6b5f49');
  const colWetSand  = new THREE.Color('#b09369');
  const colSand     = new THREE.Color('#dfd0a5');
  const colTrail    = new THREE.Color('#9e825e');
  const colGrassA   = new THREE.Color('#366935');
  const colGrassB   = new THREE.Color('#4d7c38');
  const colForest   = new THREE.Color('#254d2b');
  const colMoss     = new THREE.Color('#2d5932');
  const colRock     = new THREE.Color('#5a6063');
  const colDarkRock = new THREE.Color('#383f42');
  const colSnow     = new THREE.Color('#cfd8de');

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const slope = getSlope(x, z);
    const n = fbm(x * 0.055, z * 0.055, 3);
    const trail = getTrailFactor(x, z);

    if (y < -0.5) {
      c.copy(colDeepSand);
    } else if (y < 0.72) {
      c.copy(colWetSand).lerp(colSand, smoothstep(clamp((y + 0.5) / 1.22, 0, 1)));
    } else if (y < 2.3) {
      c.copy(colSand).lerp(colGrassA, smoothstep(clamp((y - 1.35) / 0.95, 0, 1)));
    } else if (y < 14.5) {
      c.copy(colGrassA).lerp(n > 0.54 ? colGrassB : colForest, clamp(n, 0, 1));
      if (n < 0.35) c.lerp(colMoss, 0.35);
    } else if (y < 27) {
      c.copy(colForest).lerp(colRock, smoothstep(clamp((y - 13) / 10, 0, 1)));
    } else {
      c.copy(colRock).lerp(colSnow, smoothstep(clamp((y - 30) / 10, 0, 1)));
    }

    if (slope > 0.52 && y > 1.1) {
      c.lerp(y > 16 ? colDarkRock : colRock, smoothstep(clamp((slope - 0.52) / 0.52, 0, 1)));
    }
    if (trail > 0.04 && y > 0.8) {
      c.lerp(colTrail, trail * 0.75);
    }
    // Natural subtle ambient occlusion darkening in valleys & around waterfall base
    const ld = Math.hypot(x - LANDMARKS.lagoon.x, z - LANDMARKS.lagoon.z);
    if (ld < 10.0) {
      c.lerp(new THREE.Color('#1f6670'), (1 - ld / 10.0) * 0.58);
    }
    const wfShadow = Math.hypot(x + 37, z + 19);
    if (wfShadow < 11) {
      c.multiplyScalar(0.86 + (wfShadow / 11) * 0.14);
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const tPBR = createTerrainDetailPBR(34, 34);
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: tPBR.map,
    normalMap: tPBR.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: tPBR.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.65,
  });

  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  terrainMesh.name = 'terrain';
  group.add(terrainMesh);

  // ---- 2. CUSTOM GLSL REALISTIC REFLECTIVE OCEAN ----
  // Generates crisp heightfield lookup texture on GPU? Fast analytical island radial distance
  // in shader gives accurate turquoise shallows AND animated shoreline foam!
  const oceanSegs = (qualityPreset && qualityPreset.oceanSegs) || 72;
  const oceanGeo = new THREE.PlaneGeometry(WORLD.OCEAN_RADIUS * 2, WORLD.OCEAN_RADIUS * 2, oceanSegs, oceanSegs);
  oceanGeo.rotateX(-Math.PI / 2);

  const oceanUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.4).normalize() },
    uSunColor: { value: new THREE.Color('#fff2d2') },
    uSkyTop: { value: new THREE.Color('#1f6fa8') },
    uSkyHorizon: { value: new THREE.Color('#c3e6f0') },
    uDeepColor: { value: new THREE.Color('#07364f') },
    uShallowColor: { value: new THREE.Color('#189eae') },
    uFogColor: { value: new THREE.Color('#c3e6f0') },
    uFogDensity: { value: 0.0058 },
  };

  const oceanMat = new THREE.ShaderMaterial({
    uniforms: oceanUniforms,
    transparent: true,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWaveH;
      void main() {
        vec3 p = position;
        float w1 = sin(p.x * 0.085 + uTime * 1.15) * cos(p.z * 0.065 + uTime * 0.85) * 0.28;
        float w2 = sin((p.x * 0.14 - p.z * 0.11) + uTime * 1.65) * 0.14;
        float w3 = cos((p.x * 0.27 + p.z * 0.22) - uTime * 2.1) * 0.06;
        p.y += w1 + w2 + w3;
        vWaveH = w1 + w2 + w3;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;
      varying float vWaveH;

      // Cheap procedural rippled wave normal
      vec3 getWaveNormal(vec2 xz, float t) {
        float nx = cos(xz.x * 0.34 + t * 1.55) * 0.08 + sin(xz.y * 0.58 - t * 2.1) * 0.05 + cos((xz.x + xz.y) * 1.15 + t * 2.6) * 0.03;
        float nz = sin(xz.y * 0.36 + t * 1.35) * 0.08 + cos(xz.x * 0.52 + t * 1.85) * 0.05 + sin((xz.x - xz.y) * 1.05 - t * 2.3) * 0.03;
        return normalize(vec3(-nx, 1.0, -nz));
      }

      void main() {
        vec3 N = getWaveNormal(vWorldPos.xz, uTime);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        // Approximate coastline depth gradient from island silhouette
        vec2 q = vec2(vWorldPos.x / 78.0, (vWorldPos.z + 6.0) / 76.0);
        float a = atan(q.y, q.x);
        float warp = 0.15 * sin(a * 3.0 + 0.5) + 0.10 * cos(a * 5.0 - 1.1) + 0.06 * sin(a * 7.0 + 2.0);
        float radial = length(q) + warp * 0.42;
        float shallowFactor = 1.0 - smoothstep(0.66, 1.18, radial);

        // Fresnel sky reflection
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        fresnel = clamp(fresnel, 0.08, 0.92);

        vec3 baseWater = mix(uDeepColor, uShallowColor, shallowFactor * 0.85);
        vec3 skyRefl = mix(uSkyHorizon, uSkyTop, clamp(reflect(-V, N).y * 0.9 + 0.1, 0.0, 1.0));
        vec3 col = mix(baseWater, skyRefl, fresnel * 0.72);

        // Specular sun / moon glitter path
        float specSharp = pow(max(dot(N, H), 0.0), 190.0) * 1.65;
        float specBroad = pow(max(dot(N, H), 0.0), 22.0) * 0.24;
        col += uSunColor * (specSharp + specBroad);

        // Animated shoreline foam ring around island beach contour
        float foamBand = smoothstep(0.86, 0.72, radial) * smoothstep(0.50, 0.76, radial);
        float foamWave = sin(radial * 46.0 - uTime * 2.4 + sin(vWorldPos.x * 0.22) * 2.0) * 0.5 + 0.5;
        float crestFoam = smoothstep(0.32, 0.48, vWaveH) * 0.22;
        float foam = clamp(foamBand * smoothstep(0.45, 0.9, foamWave) * 0.52 + crestFoam, 0.0, 0.78);
        col = mix(col, mix(vec3(0.88, 0.96, 1.0), uSkyHorizon, 0.28), foam);

        // Exponential distance fog blend matching Three.js FogExp2
        float dist = length(cameraPosition - vWorldPos);
        float fogAmt = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogAmt, 0.0, 1.0));

        float alpha = mix(0.86, 0.97, clamp(dist / 120.0, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = WORLD.SEA_LEVEL;
  ocean.name = 'ocean';
  group.add(ocean);

  // ---- 3. DISTANT HORIZON VOLCANIC ISLAND SILHOUETTES ----
  const distRockMat = new THREE.MeshStandardMaterial({
    color: '#344c59',
    roughness: 0.96,
    metalness: 0.0,
  });
  const distIslands = [
    [220, -240, 82, 58, 70],
    [-250, -210, 96, 46, 65],
    [280, 140, 68, 34, 58],
    [-290, 165, 74, 38, 60],
    [10, -310, 120, 68, 78],
  ];
  distIslands.forEach(([ix, iz, r, h, s], idx) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), distRockMat);
    m.scale.set(1.3, 1.0, s / r);
    m.position.set(ix, h * 0.34, iz);
    m.rotation.y = idx * 1.1;
    group.add(m);
  });

  // ---- 4. TURQUOISE LAGOON POOL ----
  const lagoonGeo = new THREE.CircleGeometry(10.4, 48);
  lagoonGeo.rotateX(-Math.PI / 2);
  const lagoonMat = new THREE.MeshPhysicalMaterial({
    color: '#1daab8',
    emissive: '#094b54',
    emissiveIntensity: 0.36,
    roughness: 0.08,
    metalness: 0.12,
    reflectivity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    transparent: true,
    opacity: 0.82,
  });
  const lagoon = new THREE.Mesh(lagoonGeo, lagoonMat);
  lagoon.position.set(LANDMARKS.lagoon.x, 0.27, LANDMARKS.lagoon.z);
  group.add(lagoon);

  const foamMat = new THREE.MeshBasicMaterial({ color: '#e4f9ff', transparent: true, opacity: 0.36, depthWrite: false });
  const splashRing = new THREE.Mesh(new THREE.RingGeometry(1.7, 4.2, 36).rotateX(-Math.PI / 2), foamMat);
  splashRing.position.set(-37.8, 0.31, -12.6);
  group.add(splashRing);

  // ---- 5. MULTI-LAYER CLIFFSIDE WATERFALL ("SILVER CASCADE") ----
  const wfTex = createWaterfallTexture();
  const wfGeo = new THREE.PlaneGeometry(7.6, 20.6, 10, 20);
  const wfPos = wfGeo.attributes.position;
  for (let i = 0; i < wfPos.count; i++) {
    const vy = wfPos.getY(i);
    const t = (10.3 - vy) / 20.6;
    wfPos.setZ(i, Math.sin(t * Math.PI * 0.52) * 3.9);
  }
  wfGeo.computeVertexNormals();

  const wfMat = new THREE.MeshBasicMaterial({ map: wfTex, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
  const waterfall = new THREE.Mesh(wfGeo, wfMat);
  waterfall.position.set(-37.5, 9.6, -16.8);
  waterfall.rotation.y = 0.2;
  group.add(waterfall);

  const wfMat2 = new THREE.MeshBasicMaterial({ map: wfTex, color: '#e6fbff', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
  const waterfall2 = new THREE.Mesh(wfGeo.clone(), wfMat2);
  waterfall2.position.set(-37.4, 9.5, -16.25);
  waterfall2.rotation.y = 0.2;
  waterfall2.scale.set(1.12, 1.0, 1.0);
  group.add(waterfall2);

  // Wet glistening basalt cliff framing boulders around waterfall
  const wetRockMat = new THREE.MeshStandardMaterial({
    color: '#3f474a',
    normalMap: tPBR.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.34,
    metalness: 0.08,
  });
  const rockGeo = new THREE.DodecahedronGeometry(3.6, 2);
  [
    [-42.2, 6.2, -16.5, 1.3, 2.2, 1.1],
    [-32.4, 5.2, -17.2, 1.2, 1.8, 1.0],
    [-38.0, 18.6, -19.8, 2.1, 0.7, 1.4],
    [-41.5, 1.4, -12.4, 0.9, 0.6, 0.9],
    [-33.5, 1.2, -12.0, 0.8, 0.55, 0.8],
  ].forEach(([rx, ry, rz, sx, sy, sz], i) => {
    const m = new THREE.Mesh(rockGeo, wetRockMat);
    m.position.set(rx, ry, rz);
    m.scale.set(sx, sy, sz);
    m.rotation.set(i * 0.4, i * 1.1, i * 0.2);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  });

  // Rising waterfall mist sprites
  const mistTex = createSoftGlowTexture('rgba(232,250,255,1)', 'rgba(200,240,255,0)');
  const mistGroup = [];
  for (let i = 0; i < 24; i++) {
    const mat = new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: 0.26, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    const seed = i * 1.37;
    sp.userData = {
      seed,
      baseX: -37.2 + Math.sin(seed * 3.1) * 4.8,
      baseZ: -12.2 + Math.cos(seed * 2.4) * 2.8,
      speed: 0.7 + (i % 5) * 0.2,
      scaleBase: 4.8 + (i % 4) * 1.5,
    };
    sp.position.set(sp.userData.baseX, 1.5, sp.userData.baseZ);
    sp.scale.setScalar(sp.userData.scaleBase);
    group.add(sp);
    mistGroup.push(sp);
  }

  // Stepping stones leading from lagoon to Hidden Crystal Cave
  const stepMat = new THREE.MeshStandardMaterial({ color: '#5c6365', normalMap: tPBR.normalMap, roughness: 0.46 });
  [
    [-31.2, 0.35, -7.8],
    [-29.0, 0.65, -8.9],
    [-26.8, 1.25, -10.2],
  ].forEach(([sx, sy, sz], i) => {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.42, 0.68, 9), stepMat);
    stone.position.set(sx, sy, sz);
    stone.rotation.y = i * 0.9;
    stone.receiveShadow = true;
    stone.castShadow = true;
    group.add(stone);
  });

  // ---- 6. BEACH DRIFTWOOD & COASTAL STORYTELLING ----
  const driftPBR = createWoodPBR('#8f826f', '#574e42', 1, 2);
  const driftMat = new THREE.MeshStandardMaterial({ map: driftPBR.map, normalMap: driftPBR.normalMap, roughness: 0.92 });
  [
    [-16.5, 49.5, 0.45, 4.4],
    [14.2, 48.0, -0.82, 3.8],
    [-38.0, 39.2, 0.22, 4.9],
    [36.5, 38.0, 1.15, 3.6],
  ].forEach(([dx, dz, rot, len]) => {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, len, 8), driftMat);
    log.position.set(dx, getTerrainHeight(dx, dz) + 0.14, dz);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = rot;
    log.castShadow = true;
    log.receiveShadow = true;
    group.add(log);
  });

  scene.add(group);

  return {
    group,
    ocean,
    oceanMat,
    oceanUniforms,
    terrainMat,
    lagoonMat,
    setWetness(wet) {
      // Rain makes outdoor soil, sand & cliffs noticeably glossy and slightly deeper in tone
      terrainMat.roughness = 0.92 - wet * 0.54;
      terrainMat.envMapIntensity = 0.65 + wet * 0.9;
    },
    update(time, dt, isNight, skyState) {
      oceanUniforms.uTime.value = time;
      if (skyState) {
        oceanUniforms.uSunDir.value.copy(skyState.sunDir);
        oceanUniforms.uSunColor.value.copy(skyState.sunColor);
        oceanUniforms.uSkyTop.value.copy(skyState.topColor);
        oceanUniforms.uSkyHorizon.value.copy(skyState.horizonColor);
        oceanUniforms.uFogColor.value.copy(skyState.fogColor);
        oceanUniforms.uFogDensity.value = skyState.fogDensity;
      }

      wfTex.offset.y += dt * 1.48;
      splashRing.scale.setScalar(1 + Math.sin(time * 2.5) * 0.16);
      foamMat.opacity = 0.28 + Math.sin(time * 2.5) * 0.08;

      for (const sp of mistGroup) {
        const u = sp.userData;
        const p = ((time * u.speed * 0.24 + u.seed) % 1);
        sp.position.y = 0.6 + p * 6.8;
        sp.position.x = u.baseX + Math.sin(time * 0.7 + u.seed) * 1.4;
        sp.position.z = u.baseZ + p * 2.6;
        const s = u.scaleBase * (0.7 + p * 0.92);
        sp.scale.set(s, s * 0.72, 1);
        sp.material.opacity = Math.sin(p * Math.PI) * (isNight ? 0.18 : 0.30);
      }
    },
  };
}
