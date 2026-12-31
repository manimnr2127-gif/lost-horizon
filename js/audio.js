// LOST HORIZON: THE ISLAND OF SECRETS
// Complete 3D Spatial Web Audio System:
//  - Separate buses: master, music, environment (with indoor/cave occlusion), sfx
//  - Safety DynamicsCompressor limiter to avoid clipping on desktop & mobile
//  - Real 3D PannerNode emitters (waterfall, campfire, crystal cave, station core)
//  - Stereo-steered ocean surf, forest breeze, open wind, rain & rolling thunder
//  - Dynamic wildlife & ambience schedulers (birds, crickets, cave drips, fire crackles)
//  - Adaptive cinematic mystery score (menu / exploration / discovery / finale)
//  - Surface-aware footsteps (grass, sand, stone, wood, indoor, water), jump & landing
//  - Door open/close, machine activation, clue/pickup chimes, puzzle pass/fail, UI clicks
//  - Cooldown gating to prevent duplicate simultaneous sounds & full pause/tab handling

import { LANDMARKS } from './config.js';

const AUDIO_PREFS_KEY = 'lost_horizon_audio_v1';

const DEFAULT_PREFS = {
  master: 0.75,
  music: 0.45,
  env: 0.75,
  sfx: 0.85,
  muted: false,
};

function clamp01(v) {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

function loadAudioPrefs() {
  try {
    const raw = localStorage.getItem(AUDIO_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      master: clamp01(parsed.master ?? DEFAULT_PREFS.master),
      music: clamp01(parsed.music ?? DEFAULT_PREFS.music),
      env: clamp01(parsed.env ?? DEFAULT_PREFS.env),
      sfx: clamp01(parsed.sfx ?? DEFAULT_PREFS.sfx),
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function saveAudioPrefs(prefs) {
  try {
    localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage failures
  }
}

function setAudioParamSafe(param, value, ctx, tc = 0.08) {
  if (!param || !ctx) return;
  try {
    param.setTargetAtTime(value, ctx.currentTime, tc);
  } catch {
    param.value = value;
  }
}

export class SoundEngine {
  constructor() {
    this.prefs = loadAudioPrefs();
    // Back-compat getter/setter aliases
    this.ctx = null;
    this.ready = false;
    this.paused = false;
    this.tabHidden = false;
    this.activeOneShots = 0;
    this.maxOneShots = 14; // Keeps mobile browsers crisp and glitch-free
    this.cooldowns = new Map();

    // Buses
    this.compressor = null;
    this.masterGain = null;
    this.musicGain = null;
    this.envGain = null;
    this.sfxGain = null;
    this.envOcclusion = null;

    // Continuous ambient nodes
    this.oceanPanner = null;
    this.oceanGain = null;
    this.forestGain = null;
    this.windGain = null;
    this.rainGain = null;
    this.rainPatterGain = null;
    this.waterfallGain = null;
    this.campGain = null;
    this.caveHumGain = null;
    this.stationHumGain = null;
    this.stationHumOsc = null;

    // Adaptive music engine
    this.musicMood = 'menu';
    this.discoveryTimer = 0;
    this.musicPadGain = null;
    this.musicPadFilter = null;
    this.musicPadOscs = [];
    this.chordIndex = 0;
    this.musicTickAccum = 0;
    this.melodyTickAccum = 0;

    // Ambient event schedulers (frame-driven so pausing freezes them cleanly)
    this.birdTimer = 2.5;
    this.cricketTimer = 0.8;
    this.dripTimer = 2.0;
    this.crackleTimer = 0.4;

    // Cached buffers
    this.brownNoiseBuf = null;
    this.whiteNoiseBuf = null;

    // Keep track of last state passed to updateAmbience
    this._lastState = {
      isNight: false,
      inCave: false,
      inFacility: false,
      rainIntensity: 0,
      nearCamp: false,
      inForest: false,
    };

    // Pause cleanly if browser tab goes into the background
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        this.tabHidden = document.hidden;
        if (!this.ctx) return;
        if (this.tabHidden) {
          this.ctx.suspend().catch(() => {});
        } else if (!this.muted) {
          this.ctx.resume().catch(() => {});
        }
      });
    }
  }

  get muted() { return this.prefs.muted; }
  get volume() { return this.prefs.master; }

  unlock() {
    if (this.ready) {
      if (this.ctx && this.ctx.state === 'suspended' && !this.tabHidden) {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();

      // Master safety compressor -> destination
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.16;
      this.compressor.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.compressor);

      // Sub-buses
      this.musicGain = this.ctx.createGain();
      this.musicGain.connect(this.masterGain);

      this.envOcclusion = this.ctx.createBiquadFilter();
      this.envOcclusion.type = 'lowpass';
      this.envOcclusion.frequency.value = 16000;
      this.envOcclusion.Q.value = 0.5;
      this.envGain = this.ctx.createGain();
      this.envOcclusion.connect(this.envGain);
      this.envGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.connect(this.masterGain);

      // Pre-generate shared noise buffers once (saves RAM & CPU on mobile)
      this.brownNoiseBuf = this._makeNoiseBuffer(4, 'brown');
      this.whiteNoiseBuf = this._makeNoiseBuffer(3, 'white');

      this._startAmbienceBeds();
      this._startMusicEngine();
      this._applyBusGains(0.05);

      this.ready = true;
    } catch {
      // Ignore audio failures on restricted environments
    }
  }

  _canPlay(key, cooldownMs = 80) {
    if (!this.ready || !this.ctx || this.prefs.muted) return false;
    if (this.activeOneShots >= this.maxOneShots) return false;
    const now = performance.now();
    const last = this.cooldowns.get(key) || 0;
    if (now - last < cooldownMs) return false;
    this.cooldowns.set(key, now);
    return true;
  }

  _trackOneShot(durationSec) {
    this.activeOneShots++;
    setTimeout(() => {
      this.activeOneShots = Math.max(0, this.activeOneShots - 1);
    }, Math.ceil(durationSec * 1000) + 40);
  }

  _makeNoiseBuffer(seconds = 3, kind = 'brown') {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    if (kind === 'white') {
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.65;
    } else {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.04 * w) / 1.04;
        data[i] = last * 2.9;
      }
    }
    return buf;
  }

  _make3DPanner(x, y, z, refDist = 6, maxDist = 60, rolloff = 1.4) {
    const p = this.ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = refDist;
    p.maxDistance = maxDist;
    p.rolloffFactor = rolloff;
    if (p.positionX) {
      p.positionX.value = x;
      p.positionY.value = y;
      p.positionZ.value = z;
    } else if (p.setPosition) {
      p.setPosition(x, y, z);
    }
    return p;
  }

  _startAmbienceBeds() {
    // 1. Ocean surf (stereo-panned toward nearest shoreline)
    const oceanSrc = this.ctx.createBufferSource();
    oceanSrc.buffer = this.brownNoiseBuf;
    oceanSrc.loop = true;
    const oceanFilter = this.ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 380;
    this.oceanGain = this.ctx.createGain();
    this.oceanGain.gain.value = 0.08;
    const surfLfo = this.ctx.createOscillator();
    surfLfo.frequency.value = 0.11;
    const surfLfoGain = this.ctx.createGain();
    surfLfoGain.gain.value = 0.055;
    surfLfo.connect(surfLfoGain);
    surfLfoGain.connect(this.oceanGain.gain);
    surfLfo.start();
    if (this.ctx.createStereoPanner) {
      this.oceanPanner = this.ctx.createStereoPanner();
      oceanSrc.connect(oceanFilter).connect(this.oceanGain).connect(this.oceanPanner).connect(this.envOcclusion);
    } else {
      oceanSrc.connect(oceanFilter).connect(this.oceanGain).connect(this.envOcclusion);
    }
    oceanSrc.start();

    // 2. Forest foliage rustle bed
    const forestSrc = this.ctx.createBufferSource();
    forestSrc.buffer = this.whiteNoiseBuf;
    forestSrc.loop = true;
    const forestFilter = this.ctx.createBiquadFilter();
    forestFilter.type = 'bandpass';
    forestFilter.frequency.value = 1150;
    forestFilter.Q.value = 0.65;
    this.forestGain = this.ctx.createGain();
    this.forestGain.gain.value = 0.0;
    forestSrc.connect(forestFilter).connect(this.forestGain).connect(this.envOcclusion);
    forestSrc.start();

    // 3. Open-area island wind
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.brownNoiseBuf;
    windSrc.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 480;
    windFilter.Q.value = 0.9;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.035;
    const windLfo = this.ctx.createOscillator();
    windLfo.frequency.value = 0.09;
    const windLfoGain = this.ctx.createGain();
    windLfoGain.gain.value = 150;
    windLfo.connect(windLfoGain).connect(windFilter.frequency);
    windLfo.start();
    windSrc.connect(windFilter).connect(this.windGain).connect(this.envOcclusion);
    windSrc.start();

    // 4. Rain dual-layer (body + patter)
    const rainBody = this.ctx.createBufferSource();
    rainBody.buffer = this.brownNoiseBuf;
    rainBody.loop = true;
    const rainBodyF = this.ctx.createBiquadFilter();
    rainBodyF.type = 'bandpass';
    rainBodyF.frequency.value = 950;
    rainBodyF.Q.value = 0.35;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0;
    rainBody.connect(rainBodyF).connect(this.rainGain).connect(this.envOcclusion);
    rainBody.start();

    const rainPat = this.ctx.createBufferSource();
    rainPat.buffer = this.whiteNoiseBuf;
    rainPat.loop = true;
    const rainPatF = this.ctx.createBiquadFilter();
    rainPatF.type = 'highpass';
    rainPatF.frequency.value = 2600;
    this.rainPatterGain = this.ctx.createGain();
    this.rainPatterGain.gain.value = 0.0;
    rainPat.connect(rainPatF).connect(this.rainPatterGain).connect(this.envOcclusion);
    rainPat.start();

    // 5. 3D Spatial Waterfall Roar (anchored at Silver Cascade)
    const wfSrc = this.ctx.createBufferSource();
    wfSrc.buffer = this.brownNoiseBuf;
    wfSrc.loop = true;
    const wfF = this.ctx.createBiquadFilter();
    wfF.type = 'bandpass';
    wfF.frequency.value = 420;
    wfF.Q.value = 0.48;
    this.waterfallGain = this.ctx.createGain();
    this.waterfallGain.gain.value = 0.34;
    const wfPanner = this._make3DPanner(LANDMARKS.waterfall.x, 6.0, LANDMARKS.waterfall.z, 6.5, 58, 1.35);
    wfSrc.connect(wfF).connect(this.waterfallGain).connect(wfPanner).connect(this.envGain);
    wfSrc.start();

    // 6. 3D Spatial Campfire gentle hiss bed
    const campSrc = this.ctx.createBufferSource();
    campSrc.buffer = this.whiteNoiseBuf;
    campSrc.loop = true;
    const campF = this.ctx.createBiquadFilter();
    campF.type = 'bandpass';
    campF.frequency.value = 1600;
    campF.Q.value = 1.2;
    this.campGain = this.ctx.createGain();
    this.campGain.gain.value = 0.045;
    const campPanner = this._make3DPanner(LANDMARKS.camp.x, LANDMARKS.camp.y + 0.8, LANDMARKS.camp.z, 2.5, 18, 1.8);
    campSrc.connect(campF).connect(this.campGain).connect(campPanner).connect(this.envGain);
    campSrc.start();

    // 7. 3D Spatial Crystal Cave harmonic shimmer
    const caveOsc1 = this.ctx.createOscillator();
    const caveOsc2 = this.ctx.createOscillator();
    caveOsc1.type = 'sine';
    caveOsc2.type = 'sine';
    caveOsc1.frequency.value = 220;
    caveOsc2.frequency.value = 329.63; // E4 fifth shimmer
    const caveF = this.ctx.createBiquadFilter();
    caveF.type = 'lowpass';
    caveF.frequency.value = 600;
    this.caveHumGain = this.ctx.createGain();
    this.caveHumGain.gain.value = 0.0;
    const cavePanner = this._make3DPanner(-24, 3.2, -21.5, 4.5, 28, 1.5);
    caveOsc1.connect(caveF);
    caveOsc2.connect(caveF);
    caveF.connect(this.caveHumGain).connect(cavePanner).connect(this.envGain);
    caveOsc1.start();
    caveOsc2.start();

    // 8. 3D Spatial Station Helios-04 / Resonance Core hum
    this.stationHumOsc = this.ctx.createOscillator();
    this.stationHumOsc.type = 'sawtooth';
    this.stationHumOsc.frequency.value = 55;
    const stF = this.ctx.createBiquadFilter();
    stF.type = 'lowpass';
    stF.frequency.value = 135;
    this.stationHumGain = this.ctx.createGain();
    this.stationHumGain.gain.value = 0.0;
    const stPanner = this._make3DPanner(LANDMARKS.facility.x, LANDMARKS.facility.y + 2.5, LANDMARKS.facility.z - 2.5, 4.5, 34, 1.45);
    this.stationHumOsc.connect(stF).connect(this.stationHumGain).connect(stPanner).connect(this.envGain);
    this.stationHumOsc.start();
  }

  _startMusicEngine() {
    // Subtle lush ambient mystery pad (3 detuned warm oscillators)
    this.musicPadFilter = this.ctx.createBiquadFilter();
    this.musicPadFilter.type = 'lowpass';
    this.musicPadFilter.frequency.value = 380;
    this.musicPadFilter.Q.value = 0.8;

    this.musicPadGain = this.ctx.createGain();
    this.musicPadGain.gain.value = 0.055;
    this.musicPadFilter.connect(this.musicPadGain).connect(this.musicGain);

    const baseFreqs = [146.83, 174.61, 220.0]; // Dm triad
    const types = ['sine', 'triangle', 'sine'];
    this.musicPadOscs = baseFreqs.map((f, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = types[i];
      osc.frequency.value = f;
      osc.detune.value = (i - 1) * 5;
      const g = this.ctx.createGain();
      g.gain.value = i === 1 ? 0.25 : 0.38;
      osc.connect(g).connect(this.musicPadFilter);
      osc.start();
      return osc;
    });
  }

  // ---- Audio Preference API ----
  getPrefs() {
    return { ...this.prefs };
  }

  _applyBusGains(tc = 0.08) {
    if (!this.ready || !this.ctx) return;
    const mutedMult = this.prefs.muted ? 0 : 1;
    const pauseEnvMult = this.paused ? 0.28 : 1.0;
    const pauseMusicMult = this.paused ? 0.42 : 1.0;
    setAudioParamSafe(this.masterGain.gain, this.prefs.master * mutedMult, this.ctx, tc);
    setAudioParamSafe(this.musicGain.gain, this.prefs.music * pauseMusicMult, this.ctx, tc);
    setAudioParamSafe(this.envGain.gain, this.prefs.env * pauseEnvMult, this.ctx, tc);
    setAudioParamSafe(this.sfxGain.gain, this.prefs.sfx, this.ctx, tc);
  }

  setBusVolume(bus, val) {
    const v = clamp01(val);
    if (bus === 'master' || bus === 'music' || bus === 'env' || bus === 'sfx') {
      this.prefs[bus] = v;
      saveAudioPrefs(this.prefs);
      this._applyBusGains(0.06);
    }
  }

  setVolume(val) {
    this.setBusVolume('master', val);
  }

  setMuted(m) {
    this.prefs.muted = Boolean(m);
    saveAudioPrefs(this.prefs);
    this._applyBusGains(0.05);
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (!this.ready || !this.ctx) return;
    this._applyBusGains(0.18);
    if (this.envOcclusion) {
      setAudioParamSafe(this.envOcclusion.frequency, this.paused ? 950 : 16000, this.ctx, 0.2);
    }
  }

  // ---- Adaptive Music Mood Control ----
  setMusicMood(mood) {
    if (['menu', 'exploration', 'discovery', 'finale'].includes(mood)) {
      this.musicMood = mood;
    }
  }

  triggerDiscoveryCue(durationSec = 11) {
    this.discoveryTimer = Math.max(this.discoveryTimer, durationSec);
    if (this.musicMood === 'exploration') {
      this.musicMood = 'discovery';
    }
  }

  // ---- Real 3D AudioListener Synchronization ----
  updateListener(camera) {
    if (!this.ready || !this.ctx || !camera) return;
    const listener = this.ctx.listener;
    if (!listener) return;

    const p = camera.position;
    if (listener.positionX) {
      listener.positionX.value = p.x;
      listener.positionY.value = p.y;
      listener.positionZ.value = p.z;
    } else if (listener.setPosition) {
      listener.setPosition(p.x, p.y, p.z);
    }

    // Extract camera forward & up vectors
    const m = camera.matrixWorld.elements;
    const fx = -m[8];
    const fy = -m[9];
    const fz = -m[10];
    const ux = m[4];
    const uy = m[5];
    const uz = m[6];

    if (listener.forwardX) {
      listener.forwardX.value = fx;
      listener.forwardY.value = fy;
      listener.forwardZ.value = fz;
      listener.upX.value = ux;
      listener.upY.value = uy;
      listener.upZ.value = uz;
    } else if (listener.setOrientation) {
      listener.setOrientation(fx, fy, fz, ux, uy, uz);
    }
  }

  // ---- Per-Frame Spatial Environment & Music Update ----
  updateAmbience({
    dt = 0.016,
    playerPos = { x: 0, y: 2, z: 60 },
    playerYaw = 0,
    terrainY = 2,
    rainIntensity = 0,
    isNight = false,
    inCave = false,
    inFacility = false,
    powered = false,
    beaconActive = false,
    menuMode = false,
  }) {
    if (!this.ready || !this.ctx) return;

    const distCenter = Math.hypot(playerPos.x, playerPos.z);
    const nearCoast = Math.max(0, Math.min(1, (distCenter - 26) / 38));
    const nearCamp = Math.hypot(playerPos.x - LANDMARKS.camp.x, playerPos.z - LANDMARKS.camp.z) < 16;
    const inForest = !inCave && !inFacility && terrainY >= 2.6 && terrainY < 15.5 && distCenter < 56;
    const openRidge = !inCave && !inFacility && (terrainY >= 8.0 || Math.hypot(playerPos.x - LANDMARKS.watchtower.x, playerPos.z - LANDMARKS.watchtower.z) < 16);

    this._lastState = { isNight, inCave, inFacility, rainIntensity, nearCamp, inForest };

    // Smooth occlusion filter when entering Cave / Research Facility / Pause menu
    const targetCutoff = this.paused
      ? 950
      : inFacility
        ? 1100
        : inCave
          ? 2000
          : 16000;
    setAudioParamSafe(this.envOcclusion.frequency, targetCutoff, this.ctx, 0.25);

    // Ocean surf (stronger near beaches/menu, panned subtly toward nearest ocean direction)
    const surfLevel = menuMode
      ? 0.14
      : (0.045 + nearCoast * 0.165) * (inCave ? 0.35 : inFacility ? 0.25 : 1.0);
    setAudioParamSafe(this.oceanGain.gain, surfLevel, this.ctx, 0.28);

    if (this.oceanPanner && !menuMode) {
      // Direction vector pointing outward toward nearest sea (radial away from island center)
      const angleToSea = Math.atan2(playerPos.x, -playerPos.z);
      const rel = Math.sin(angleToSea + playerYaw);
      setAudioParamSafe(this.oceanPanner.pan, rel * 0.72 * (0.4 + nearCoast * 0.6), this.ctx, 0.2);
    }

    // Forest foliage rustle
    const forestLevel = inForest ? (0.032 + rainIntensity * 0.025) : 0.004;
    setAudioParamSafe(this.forestGain.gain, forestLevel, this.ctx, 0.4);

    // Open-area wind (stronger on watchtower/monolith ridges & storms)
    const windLevel = (openRidge ? 0.068 : 0.028) + rainIntensity * 0.09 + (isNight ? 0.015 : 0);
    setAudioParamSafe(this.windGain.gain, windLevel * (inFacility ? 0.3 : 1.0), this.ctx, 0.35);

    // Rain layers (muffled automatically by envOcclusion when sheltered)
    const shelterMult = inFacility ? 0.28 : inCave ? 0.38 : 1.0;
    setAudioParamSafe(this.rainGain.gain, rainIntensity * 0.26 * shelterMult, this.ctx, 0.35);
    setAudioParamSafe(this.rainPatterGain.gain, rainIntensity * 0.14 * shelterMult, this.ctx, 0.35);

    // Crystal cave shimmer (brighter inside/near cave)
    const caveDist = Math.hypot(playerPos.x + 24, playerPos.z + 21.5);
    const caveMix = caveDist < 20 ? (1 - caveDist / 20) : 0;
    setAudioParamSafe(this.caveHumGain.gain, caveMix * 0.085, this.ctx, 0.35);

    // Station Helios-04 hum
    if (this.stationHumOsc) {
      setAudioParamSafe(this.stationHumOsc.frequency, beaconActive ? 110 : powered ? 65.4 : 46, this.ctx, 0.5);
    }
    const facHumTarget = beaconActive ? 0.22 : powered ? 0.11 : (inFacility ? 0.04 : 0.0);
    setAudioParamSafe(this.stationHumGain.gain, facHumTarget, this.ctx, 0.4);

    // Skip randomized wildlife & melody ticks while paused or muted
    if (this.paused || this.prefs.muted) return;

    // Periodic ambient detail sounds
    this._tickWildlifeAndDetails(dt, { isNight, inCave, inFacility, rainIntensity, nearCamp, inForest, menuMode });
    this._tickMusic(dt, { isNight, inCave, rainIntensity });
  }

  _tickWildlifeAndDetails(dt, s) {
    // Daytime forest birds (silent in cave/facility/night/heavy rain)
    if (!s.isNight && !s.inCave && !s.inFacility && s.rainIntensity < 0.35 && (s.inForest || s.menuMode)) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 3.2 + Math.random() * 5.8;
        this._playBirdChirp();
      }
    }

    // Nighttime crickets & insects
    if (s.isNight && !s.inFacility && s.rainIntensity < 0.5) {
      this.cricketTimer -= dt;
      if (this.cricketTimer <= 0) {
        this.cricketTimer = 1.4 + Math.random() * 2.6;
        this._playCricketChirp(s.inCave ? 0.35 : 1.0);
      }
    }

    // Crystal cave water drips
    if (s.inCave) {
      this.dripTimer -= dt;
      if (this.dripTimer <= 0) {
        this.dripTimer = 1.8 + Math.random() * 3.4;
        this._playCaveDrip();
      }
    }

    // Campfire crackles near Survivor Camp
    if (s.nearCamp) {
      this.crackleTimer -= dt;
      if (this.crackleTimer <= 0) {
        this.crackleTimer = 0.25 + Math.random() * 0.75;
        this._playFireCrackle();
      }
    }
  }

  _tickMusic(dt) {
    // Auto-revert temporary discovery swell back to exploration
    if (this.discoveryTimer > 0) {
      this.discoveryTimer -= dt;
      if (this.discoveryTimer <= 0 && this.musicMood === 'discovery') {
        this.musicMood = 'exploration';
      }
    }

    const chordSets = {
      menu: [
        [146.83, 174.61, 220.0], // Dm
        [116.54, 174.61, 233.08], // Bb
        [130.81, 164.81, 196.0], // C
        [110.0,  164.81, 220.0], // Am
      ],
      exploration: [
        [146.83, 174.61, 220.0], // Dm
        [110.0,  164.81, 220.0], // Am
        [116.54, 174.61, 233.08], // Bb
        [130.81, 196.0,  261.63], // C
      ],
      discovery: [
        [174.61, 220.0,  261.63], // F maj
        [196.0,  246.94, 293.66], // G maj
        [146.83, 220.0,  293.66], // D5 shimmer
        [220.0,  261.63, 329.63], // Am7
      ],
      finale: [
        [196.0,  246.94, 293.66], // G
        [220.0,  277.18, 329.63], // A
        [293.66, 369.99, 440.0],  // D
        [261.63, 329.63, 392.0],  // C
      ],
    };

    const moodCfg = {
      menu:        { padGain: 0.085, cutoff: 480, chordSec: 7.5, melodyChance: 0.65, melodyEvery: 2.2 },
      exploration: { padGain: 0.045, cutoff: 340, chordSec: 9.5, melodyChance: 0.48, melodyEvery: 3.6 },
      discovery:   { padGain: 0.11,  cutoff: 760, chordSec: 5.5, melodyChance: 0.85, melodyEvery: 1.5 },
      finale:      { padGain: 0.145, cutoff: 1050, chordSec: 4.5, melodyChance: 0.95, melodyEvery: 1.1 },
    }[this.musicMood] || { padGain: 0.045, cutoff: 340, chordSec: 9.5, melodyChance: 0.48, melodyEvery: 3.6 };

    setAudioParamSafe(this.musicPadGain.gain, moodCfg.padGain, this.ctx, 1.1);
    setAudioParamSafe(this.musicPadFilter.frequency, moodCfg.cutoff, this.ctx, 1.1);

    this.musicTickAccum += dt;
    if (this.musicTickAccum >= moodCfg.chordSec) {
      this.musicTickAccum = 0;
      const chords = chordSets[this.musicMood] || chordSets.exploration;
      this.chordIndex = (this.chordIndex + 1) % chords.length;
      const freqs = chords[this.chordIndex];
      this.musicPadOscs.forEach((osc, i) => {
        setAudioParamSafe(osc.frequency, freqs[i] || freqs[0], this.ctx, 1.6);
      });
    }

    this.melodyTickAccum += dt;
    if (this.melodyTickAccum >= moodCfg.melodyEvery) {
      this.melodyTickAccum = 0;
      if (Math.random() < moodCfg.melodyChance) {
        const scales = {
          menu: [293.66, 349.23, 392.0, 440.0, 523.25],
          exploration: [293.66, 329.63, 349.23, 440.0, 523.25],
          discovery: [440.0, 523.25, 587.33, 659.25, 783.99],
          finale: [587.33, 659.25, 739.99, 880.0, 1046.5],
        };
        const pool = scales[this.musicMood] || scales.exploration;
        const f = pool[Math.floor(Math.random() * pool.length)];
        this._playMusicNote(f, this.musicMood === 'exploration' ? 0.04 : 0.068, this.musicMood === 'finale' ? 2.6 : 2.1);
      }
    }
  }

  _playMusicNote(freq, peak = 0.045, duration = 2.0) {
    if (!this.ready || !this.ctx || this.prefs.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(this.musicGain);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  // ---- Environmental One-Shots ----
  _playBirdChirp() {
    if (!this._canPlay('bird', 1200)) return;
    const t = this.ctx.currentTime;
    const base = 1850 + Math.random() * 1400;
    const notes = 2 + Math.floor(Math.random() * 2);
    const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = (Math.random() * 2 - 1) * 0.85;
      pan.connect(this.envOcclusion);
    }
    const dest = pan || this.envOcclusion;

    for (let i = 0; i < notes; i++) {
      const start = t + i * (0.11 + Math.random() * 0.06);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base, start);
      osc.frequency.exponentialRampToValueAtTime(base * (1.28 + Math.random() * 0.25), start + 0.075);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.026, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.1);
      osc.connect(g).connect(dest);
      osc.start(start);
      osc.stop(start + 0.12);
    }
    this._trackOneShot(0.5);
  }

  _playCricketChirp(scale = 1.0) {
    if (!this._canPlay('cricket', 700)) return;
    const t = this.ctx.currentTime;
    const freq = 3800 + Math.random() * 520;
    const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = (Math.random() * 2 - 1) * 0.9;
      pan.connect(this.envOcclusion);
    }
    const dest = pan || this.envOcclusion;

    for (let i = 0; i < 3; i++) {
      const s = t + i * 0.065;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.linearRampToValueAtTime(0.012 * scale, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.05);
      osc.connect(g).connect(dest);
      osc.start(s);
      osc.stop(s + 0.06);
    }
    this._trackOneShot(0.3);
  }

  _playCaveDrip() {
    if (!this._canPlay('drip', 800)) return;
    const t = this.ctx.currentTime;
    const f = 920 + Math.random() * 520;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(f * 1.48, t + 0.09);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.055, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    osc.connect(g).connect(this.envGain);
    osc.start(t);
    osc.stop(t + 0.26);
    this._trackOneShot(0.28);
  }

  _playFireCrackle() {
    if (!this._canPlay('crackle', 180)) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800 + Math.random() * 2400;
    f.Q.value = 3.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.055, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
    src.connect(f).connect(g).connect(this.envGain);
    src.start(t);
    src.stop(t + 0.04);
    this._trackOneShot(0.06);
  }

  playThunder(preview = false) {
    if (!this._canPlay('thunder', preview ? 600 : 2500)) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.brownNoiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(240, t);
    f.frequency.exponentialRampToValueAtTime(52, t + 2.8);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.38, t + 0.09);
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.0);
    const targetBus = preview ? this.sfxGain : this.envGain;
    const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = (Math.random() * 2 - 1) * 0.7;
      src.connect(f).connect(g).connect(pan).connect(targetBus);
    } else {
      src.connect(f).connect(g).connect(targetBus);
    }
    src.start(t);
    src.stop(t + 3.1);
    this._trackOneShot(3.1);
  }

  // ---- Character SFX ----
  playFootstep(surface = 'grass', isSprinting = false) {
    if (this.paused || !this._canPlay('step', isSprinting ? 140 : 200)) return;
    const t = this.ctx.currentTime;
    const volMult = isSprinting ? 1.28 : 0.92;
    const jitter = (Math.random() - 0.5) * 0.16;

    // Low body thump
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';

    let baseF = 115;
    let bodyVol = 0.075;
    let noiseFreq = 900;
    let noiseVol = 0.04;
    let dur = 0.08;

    if (surface === 'sand') {
      baseF = 85; bodyVol = 0.04; noiseFreq = 2100; noiseVol = 0.07; dur = 0.11;
    } else if (surface === 'wood') {
      baseF = 132; bodyVol = 0.115; noiseFreq = 750; noiseVol = 0.03; dur = 0.095;
    } else if (surface === 'stone') {
      baseF = 195; bodyVol = 0.085; noiseFreq = 2500; noiseVol = 0.055; dur = 0.075;
    } else if (surface === 'indoor') {
      baseF = 162; bodyVol = 0.105; noiseFreq = 3200; noiseVol = 0.05; dur = 0.09;
    } else if (surface === 'water') {
      baseF = 140; bodyVol = 0.05; noiseFreq = 1600; noiseVol = 0.11; dur = 0.16;
    }

    osc.frequency.setValueAtTime(baseF * (1 + jitter), t);
    osc.frequency.exponentialRampToValueAtTime(42, t + dur);
    g.gain.setValueAtTime(bodyVol * volMult, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.01);

    // Surface texture noise layer
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = noiseFreq * (1 + jitter * 0.6);
    f.Q.value = surface === 'water' ? 0.7 : 1.5;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(noiseVol * volMult, t);
    ng.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f).connect(ng).connect(this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.02);

    this._trackOneShot(dur + 0.02);
  }

  playJump() {
    if (this.paused || !this._canPlay('jump', 200)) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(260, t + 0.12);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.08, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.15);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.17);
    this._trackOneShot(0.18);
  }

  playLand(surface = 'grass', impactSpeed = 8) {
    if (this.paused || !this._canPlay('land', 180)) return;
    const power = Math.max(0.35, Math.min(1.4, impactSpeed / 11));
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const startF = surface === 'wood' ? 120 : surface === 'indoor' ? 150 : surface === 'stone' ? 165 : 95;
    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.14);
    g.gain.setValueAtTime(0.15 * power, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.15);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.17);

    // Light follow-up scuff matching surface
    this.playFootstep(surface, power > 1.0);
    this._trackOneShot(0.18);
  }

  // ---- Interaction & UI SFX ----
  playTone(freq = 520, duration = 0.2, type = 'sine', peak = 0.12, slideTo = null) {
    if (!this.ready || this.prefs.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    g.gain.setValueAtTime(0.0008, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + duration);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  playUI() {
    this.unlock();
    if (!this._canPlay('ui', 65)) return;
    this.playTone(640, 0.075, 'sine', 0.075, 800);
    this._trackOneShot(0.09);
  }

  playLanternToggle(on = true) {
    this.unlock();
    if (!this._canPlay('lantern', 120)) return;
    this.playTone(on ? 540 : 420, 0.07, 'triangle', 0.08, on ? 880 : 280);
    this._trackOneShot(0.09);
  }

  playClue() {
    this.unlock();
    if (!this._canPlay('clue', 250)) return;
    // Soft parchment flutter + harp chord
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.045, t);
    ng.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
    src.connect(f).connect(ng).connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.16);

    [440.0, 523.25, 659.25].forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.55, 'sine', 0.095), i * 105);
    });
    this.triggerDiscoveryCue(10);
    this._trackOneShot(0.75);
  }

  playPickup() {
    this.unlock();
    if (!this._canPlay('pickup', 220)) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.42, 'triangle', 0.105), i * 80);
    });
    this.triggerDiscoveryCue(9);
    this._trackOneShot(0.65);
  }

  playPowerOn() {
    this.unlock();
    if (!this._canPlay('power', 500)) return;
    this.playTone(95, 1.05, 'sawtooth', 0.09, 440);
    setTimeout(() => this.playTone(220, 0.18, 'square', 0.06, 180), 180);
    setTimeout(() => this.playTone(440, 0.55, 'triangle', 0.11, 660), 310);
    setTimeout(() => this.playTone(880, 0.72, 'sine', 0.1), 580);
    this.triggerDiscoveryCue(12);
    this._trackOneShot(1.3);
  }

  playDialClick() {
    this.unlock();
    if (!this._canPlay('dial', 60)) return;
    this.playTone(270, 0.065, 'square', 0.055, 175);
    this._trackOneShot(0.08);
  }

  playPuzzleSuccess() {
    this.unlock();
    if (!this._canPlay('puzzleOk', 400)) return;
    [392.0, 493.88, 587.33, 783.99, 987.77].forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.5, 'triangle', 0.1), i * 90);
    });
    this.triggerDiscoveryCue(14);
    this._trackOneShot(0.95);
  }

  playError() {
    this.unlock();
    if (!this._canPlay('err', 220)) return;
    this.playTone(185, 0.2, 'sawtooth', 0.07, 130);
    setTimeout(() => this.playTone(138, 0.26, 'sawtooth', 0.06, 98), 150);
    this._trackOneShot(0.45);
  }

  playDoorOpen() {
    this.unlock();
    if (!this._canPlay('door', 600)) return;
    const t = this.ctx.currentTime;
    // Hydraulic slide rumble
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, t);
    osc.frequency.linearRampToValueAtTime(84, t + 1.5);
    filter.type = 'lowpass';
    filter.frequency.value = 190;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.9);
    osc.connect(filter).connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 1.95);

    // Metallic latch clunk at start
    this.playTone(140, 0.12, 'square', 0.09, 65);
    // Unlock harmonic chime
    setTimeout(() => this.playPuzzleSuccess(), 240);
    this._trackOneShot(2.0);
  }

  playDoorClose() {
    this.unlock();
    if (!this._canPlay('door', 600)) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(84, t);
    osc.frequency.linearRampToValueAtTime(48, t + 1.3);
    filter.type = 'lowpass';
    filter.frequency.value = 165;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
    osc.connect(filter).connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 1.45);
    setTimeout(() => this.playTone(110, 0.14, 'square', 0.11, 52), 1180);
    this._trackOneShot(1.5);
  }

  playBeaconFinale() {
    this.unlock();
    this.setMusicMood('finale');
    const chord = [196.0, 293.66, 392.0, 493.88, 587.33, 783.99, 1046.5];
    chord.forEach((f, i) => {
      setTimeout(() => this.playTone(f, 3.0, i < 2 ? 'triangle' : 'sine', 0.095), i * 165);
    });
    this._trackOneShot(3.5);
  }
}
