// Upgraded Atmospheric Day/Night Weather System:
//  - Rayleigh/Mie-inspired sky dome shader with sun & moon disc
//  - Twinkling starfield at night
//  - Soft layered drifting volumetric-style cloud banks
//  - Wind-slanted elongated rain streaks (LineSegments for true cinematic rain!)
//  - Dynamic surface wetness tracking (drives glossy wet terrain/concrete/wood during rain!)
//  - Thunder & lightning flashes + golden fireflies at dusk/night

import * as THREE from '../vendor/three.module.min.js';
import { getTerrainHeight } from './island.js';
import { createSoftGlowTexture } from './textures.js';

export const WEATHER_MODES = ['clear', 'mist', 'rain'];

export class WeatherSystem {
  constructor(scene, qualityPreset, sound) {
    this.scene = scene;
    this.sound = sound;
    this.timeOfDay = 0.34;
    this.cycleSpeed = 0.0042;
    this.autoCycle = true;
    this.weather = 'clear';
    this.rainIntensity = 0;
    this.wetness = 0; // Slowly rises during rain, dries smoothly after rain stops!
    this.lightningTimer = 9;
    this.flashStrength = 0;

    // Directional Sun / Moon light with crisp soft shadows
    this.sunLight = new THREE.DirectionalLight('#fff2d6', 2.55);
    this.sunLight.castShadow = qualityPreset.shadows;
    this.sunLight.shadow.mapSize.set(qualityPreset.shadowMapSize, qualityPreset.shadowMapSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 240;
    const d = 82;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);

    // Subtle cool bounce fill from opposite horizon
    this.hemiLight = new THREE.HemisphereLight('#92d2f0', '#2b4936', 0.9);
    scene.add(this.hemiLight);

    // Exponential atmospheric fog
    this.fog = new THREE.FogExp2('#9ec6d4', 0.006);
    scene.add(this.fog);

    // Atmospheric Rayleigh/Mie-inspired Sky Dome with glowing sun & moon disc
    const skyGeo = new THREE.SphereGeometry(520, 32, 20);
    this.skyUniforms = {
      topColor: { value: new THREE.Color('#1f6fa8') },
      horizonColor: { value: new THREE.Color('#c3e6f0') },
      sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.4).normalize() },
      sunColor: { value: new THREE.Color('#fff2c4') },
      moonDir: { value: new THREE.Vector3(-0.4, 0.4, -0.4).normalize() },
      nightAmt: { value: 0.0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform vec3 moonDir;
        uniform float nightAmt;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 0.92 + 0.08, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.58));

          // Mie warm solar halo + crisp disc
          float sunAmt = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * pow(sunAmt, 14.0) * 0.28 * (1.0 - nightAmt * 0.85);
          col += sunColor * pow(sunAmt, 120.0) * 0.75 * (1.0 - nightAmt * 0.9);
          col += sunColor * smoothstep(0.9985, 0.9994, sunAmt) * 1.45 * (1.0 - nightAmt);

          // Cool lunar disc at night
          float moonAmt = max(dot(dir, normalize(moonDir)), 0.0);
          col += vec3(0.75, 0.86, 1.0) * pow(moonAmt, 90.0) * 0.28 * nightAmt;
          col += vec3(0.92, 0.96, 1.0) * smoothstep(0.9986, 0.9993, moonAmt) * 1.1 * nightAmt;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(this.skyDome);

    // Starfield
    const starCount = 900;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.1 + Math.random() * 0.9);
      const r = 460;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({ color: '#eef6ff', size: 1.75, transparent: true, opacity: 0.0, depthWrite: false });
    this.stars = new THREE.Points(starGeo, this.starMat);
    scene.add(this.stars);

    // Layered Soft Volumetric-Style Clouds
    this.clouds = [];
    this.cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.72 });
    for (let i = 0; i < 18; i++) {
      const cg = new THREE.Group();
      const blobs = 4 + (i % 3);
      for (let b = 0; b < blobs; b++) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(7 + (b % 2) * 3.8, 10, 7), this.cloudMat);
        m.position.set((b - 1.5) * 8.2, (b % 2) * 1.8, Math.sin(b * 2.1) * 3.2);
        m.scale.set(1.6, 0.42, 1.05);
        cg.add(m);
      }
      cg.position.set((Math.random() - 0.5) * 320, 68 + Math.random() * 24, (Math.random() - 0.5) * 300);
      cg.userData = { speed: 1.15 + Math.random() * 1.6 };
      scene.add(cg);
      this.clouds.push(cg);
    }

    // Elongated Wind-Slanted Rain Streaks (LineSegments = far more realistic than dots!)
    this.rainCount = qualityPreset.rainCount;
    this._buildRainLines(this.rainCount);

    // Nighttime Fireflies
    this.ffCount = qualityPreset.fireflyCount;
    const ffPos = new Float32Array(this.ffCount * 3);
    this.ffSeeds = [];
    for (let i = 0; i < this.ffCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 6 + Math.random() * 44;
      const fx = Math.cos(a) * r;
      const fz = Math.sin(a) * r + 8;
      const fy = Math.max(2.0, getTerrainHeight(fx, fz)) + 1.0 + Math.random() * 2.4;
      ffPos[i * 3] = fx; ffPos[i * 3 + 1] = fy; ffPos[i * 3 + 2] = fz;
      this.ffSeeds.push({ bx: fx, by: fy, bz: fz, phase: Math.random() * Math.PI * 2 });
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    const ffTex = createSoftGlowTexture('rgba(255,235,140,1)', 'rgba(255,200,80,0)');
    this.ffMat = new THREE.PointsMaterial({
      map: ffTex,
      size: 0.65,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireflies = new THREE.Points(ffGeo, this.ffMat);
    scene.add(this.fireflies);

    // Pre-allocated color targets
    this._topDay = new THREE.Color('#1d6ca8');
    this._topSunset = new THREE.Color('#2d3566');
    this._topNight = new THREE.Color('#060d1c');
    this._topStorm = new THREE.Color('#1e2933');

    this._horDay = new THREE.Color('#c3e6f0');
    this._horSunset = new THREE.Color('#ea8b52');
    this._horNight = new THREE.Color('#13223b');
    this._horStorm = new THREE.Color('#475866');

    this._sunDay = new THREE.Color('#fff4d8');
    this._sunSunset = new THREE.Color('#ff9852');
    this._sunMoon = new THREE.Color('#92bcf0');

    this._cTop = new THREE.Color();
    this._cHor = new THREE.Color();
    this._sunDir = new THREE.Vector3();
    this._moonDir = new THREE.Vector3();
  }

  _buildRainLines(count) {
    if (this.rain) {
      this.scene.remove(this.rain);
      this.rain.geometry.dispose();
    }
    this.rainCount = count;
    const positions = new Float32Array(count * 6); // 2 vertices per streak
    this.rainSeeds = [];
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 52;
      const ry = Math.random() * 28;
      const rz = (Math.random() - 0.5) * 52;
      const len = 0.72 + Math.random() * 0.45;
      this.rainSeeds.push({ x: rx, y: ry, z: rz, len });
      positions[i * 6]     = rx;
      positions[i * 6 + 1] = ry;
      positions[i * 6 + 2] = rz;
      positions[i * 6 + 3] = rx + 0.14;
      positions[i * 6 + 4] = ry - len;
      positions[i * 6 + 5] = rz + 0.08;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: '#cbeaf7',
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.rain = new THREE.LineSegments(geo, this.rainMat);
    this.scene.add(this.rain);
  }

  setWeather(mode) {
    if (WEATHER_MODES.includes(mode)) this.weather = mode;
  }

  cycleWeather() {
    const idx = (WEATHER_MODES.indexOf(this.weather) + 1) % WEATHER_MODES.length;
    this.weather = WEATHER_MODES[idx];
    return this.weather;
  }

  setTimeOfDay(val) {
    this.timeOfDay = ((val % 1) + 1) % 1;
  }

  getFormattedClock() {
    const totalHours = this.timeOfDay * 24;
    const h = Math.floor(totalHours) % 24;
    const m = Math.floor((totalHours - Math.floor(totalHours)) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  isNight() {
    const sunElev = Math.sin((this.timeOfDay - 0.25) * Math.PI * 2);
    return sunElev < 0.08;
  }

  applyQuality(preset, shadowCfg = null) {
    const shadowsEnabled = shadowCfg ? shadowCfg.enabled : preset.shadows;
    const mapSize = shadowCfg ? shadowCfg.size : preset.shadowMapSize;
    this.sunLight.castShadow = shadowsEnabled;
    if (this.sunLight.shadow.mapSize.x !== mapSize) {
      this.sunLight.shadow.mapSize.set(mapSize, mapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    if (preset.rainCount && Math.abs(preset.rainCount - this.rainCount) > 100) {
      this._buildRainLines(preset.rainCount);
    }
  }

  getSkyState() {
    return {
      sunDir: this._sunDir,
      sunColor: this.skyUniforms.sunColor.value,
      topColor: this._cTop,
      horizonColor: this._cHor,
      fogColor: this.fog.color,
      fogDensity: this.fog.density,
    };
  }

  update(time, dt, focusPos, fogMultiplier = 1.0, beaconActive = false) {
    if (this.autoCycle) {
      this.timeOfDay = (this.timeOfDay + dt * this.cycleSpeed) % 1;
    }

    const targetRain = this.weather === 'rain' ? 1 : 0;
    this.rainIntensity += (targetRain - this.rainIntensity) * Math.min(1, dt * 1.1);

    // Physical wet ground response (wets fast in rain, dries gently after!)
    if (this.rainIntensity > 0.1) {
      this.wetness = Math.min(1, this.wetness + dt * 0.28);
    } else {
      this.wetness = Math.max(0, this.wetness - dt * 0.07);
    }

    const sunAngle = (this.timeOfDay - 0.25) * Math.PI * 2;
    const sunY = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle) * 0.85;
    const sunZ = 0.42;

    const dayFactor = Math.max(0, Math.min(1, (sunY + 0.08) / 0.5));
    const sunsetFactor = Math.exp(-Math.pow(sunY / 0.24, 2)) * (1 - this.rainIntensity * 0.72);
    const nightFactor = 1 - dayFactor;

    this._sunDir.set(sunX, sunY, sunZ).normalize();
    this._moonDir.set(-sunX, -sunY, -sunZ).normalize();

    if (sunY >= -0.05) {
      this.sunLight.position.set(sunX * 98, Math.max(8, sunY * 114), sunZ * 98);
      this.sunLight.color.copy(this._sunDay).lerp(this._sunSunset, sunsetFactor * 0.8);
      this.sunLight.intensity = (0.4 + dayFactor * 2.15) * (1 - this.rainIntensity * 0.5);
    } else {
      this.sunLight.position.set(-sunX * 75, Math.max(24, -sunY * 95), -sunZ * 75);
      this.sunLight.color.copy(this._sunMoon);
      this.sunLight.intensity = 0.58 + (beaconActive ? 0.25 : 0);
    }

    if (this.rainIntensity > 0.65) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.flashStrength = 1.0;
        this.lightningTimer = 10 + Math.random() * 14;
        if (this.sound) this.sound.playThunder(false);
      }
    }
    this.flashStrength = Math.max(0, this.flashStrength - dt * 3.8);
    if (this.flashStrength > 0.01) {
      this.sunLight.intensity += this.flashStrength * 3.6;
    }

    this._cTop.copy(this._topNight).lerp(this._topDay, dayFactor).lerp(this._topSunset, sunsetFactor * 0.55);
    this._cHor.copy(this._horNight).lerp(this._horDay, dayFactor).lerp(this._horSunset, sunsetFactor * 0.78);

    if (this.rainIntensity > 0.01) {
      this._cTop.lerp(this._topStorm, this.rainIntensity * 0.78);
      this._cHor.lerp(this._horStorm, this.rainIntensity * 0.76);
    }
    if (this.flashStrength > 0.02) {
      this._cHor.lerp(new THREE.Color('#eef7ff'), this.flashStrength * 0.45);
    }

    this.skyUniforms.topColor.value.copy(this._cTop);
    this.skyUniforms.horizonColor.value.copy(this._cHor);
    this.skyUniforms.sunDir.value.copy(this._sunDir);
    this.skyUniforms.moonDir.value.copy(this._moonDir);
    this.skyUniforms.nightAmt.value = nightFactor * (1 - this.rainIntensity * 0.8);
    this.skyUniforms.sunColor.value.copy(this._sunDay).lerp(this._sunSunset, sunsetFactor);

    this.hemiLight.color.copy(this._cHor);
    this.hemiLight.intensity = 0.34 + dayFactor * 0.65 + this.flashStrength * 0.45;
    this.fog.color.copy(this._cHor);

    const baseFog = this.weather === 'mist' ? 0.0145 : this.weather === 'rain' ? 0.012 : 0.0052 + nightFactor * 0.002;
    this.fog.density += (baseFog * fogMultiplier - this.fog.density) * Math.min(1, dt * 1.4);

    this.starMat.opacity = Math.max(0, (nightFactor - 0.15) * (1 - this.rainIntensity * 0.85));

    this.cloudMat.color.copy(this._cHor).lerp(new THREE.Color('#ffffff'), dayFactor * 0.6);
    this.cloudMat.opacity = 0.42 + dayFactor * 0.28 + this.rainIntensity * 0.26;
    for (const c of this.clouds) {
      c.position.x += c.userData.speed * dt * (1 + this.rainIntensity * 1.8);
      if (c.position.x > 180) c.position.x = -180;
    }

    // Wind-slanted rain streak animation
    this.rainMat.opacity = this.rainIntensity * 0.56;
    if (this.rainIntensity > 0.03) {
      this.rain.position.set(focusPos.x, 0, focusPos.z);
      const rp = this.rain.geometry.attributes.position;
      for (let i = 0; i < this.rainCount; i++) {
        const s = this.rainSeeds[i];
        s.y -= dt * 28;
        if (s.y < 0) s.y = 26 + Math.random() * 5;
        rp.setXYZ(i * 2, s.x, s.y, s.z);
        rp.setXYZ(i * 2 + 1, s.x + 0.18, s.y - s.len, s.z + 0.1);
      }
      rp.needsUpdate = true;
    }

    // Nighttime fireflies
    const ffTarget = Math.max(0, (nightFactor - 0.05) * (1 - this.rainIntensity * 0.6));
    this.ffMat.opacity = ffTarget * (0.74 + Math.sin(time * 2.5) * 0.2);
    if (ffTarget > 0.05) {
      const fp = this.fireflies.geometry.attributes.position;
      for (let i = 0; i < this.ffCount; i++) {
        const s = this.ffSeeds[i];
        fp.setXYZ(
          i,
          s.bx + Math.sin(time * 0.6 + s.phase) * 1.4,
          s.by + Math.sin(time * 1.1 + s.phase * 1.7) * 0.55,
          s.bz + Math.cos(time * 0.55 + s.phase) * 1.4
        );
      }
      fp.needsUpdate = true;
    }
  }
}
