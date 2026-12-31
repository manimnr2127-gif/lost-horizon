// LOST HORIZON: THE ISLAND OF SECRETS
// Main bootstrapper, game loop, input controller, mission state machine, and save wiring.

import * as THREE from '../vendor/three.module.min.js';
import { LANDMARKS, QUALITY_PRESETS, ITEMS, DOCUMENTS } from './config.js';
import { SoundEngine } from './audio.js';
import { buildIsland, getTerrainHeight } from './island.js';
import { buildEnvironment } from './environment.js';
import { WeatherSystem } from './weather.js';
import { PlayerController } from './player.js';
import { CameraRig } from './camera.js';
import { createInteractables } from './interactables.js';
import { UIController } from './ui.js';
import { hasSaveData, saveGame, loadGame } from './save.js';

const isTouchDevice =
  window.matchMedia('(pointer: coarse)').matches ||
  (('ontouchstart' in window || navigator.maxTouchPoints > 0) && window.innerWidth <= 900);

const defaultQuality = isTouchDevice ? 'balanced' : 'high';

const state = {
  phase: 'loading', // 'loading' | 'menu' | 'playing' | 'finale'
  quality: defaultQuality,
  inventory: new Set(),
  readDocs: new Set(),
  powered: false,
  doorOpen: false,
  beaconActive: false,
  elapsedSec: 0,
  finaleTimer: 0,
  finaleShown: false,
  discoveredZones: new Set(),
};

const input = {
  keys: new Set(),
  moveX: 0,
  moveZ: 0,
  sprint: false,
  jump: false,
  touchJump: false,
  joyX: 0,
  joyZ: 0,
};

let renderer, scene, camera, sound, island, environment, weather, player, camRig, interactables, ui;
let activeInteractable = null;
let pointerLocked = false;
let mouseDragging = false;
let lastMouseX = 0;
let lastMouseY = 0;
let clockTime = 0;
let lastFrameTime = performance.now();
let uiThrottle = 0;
let doorTestOpen = false;

function sleepFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

function buildCompassTicks() {
  const track = document.getElementById('compass-track');
  if (!track) return;
  const pxPerDeg = 1.65;
  const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  let html = '';
  for (let d = -180; d <= 540; d += 15) {
    const norm = ((d % 360) + 360) % 360;
    const lbl = labels[norm];
    const isCard = norm % 90 === 0;
    html += `<span class="compass-tick ${isCard ? 'card' : ''}" style="left:${d * pxPerDeg}px">${lbl || '·'}</span>`;
  }
  track.innerHTML = html;
}

function computeMissionStage() {
  if (state.beaconActive) return 'done';
  if (state.doorOpen) return 'beacon';
  if (state.powered) return 'cipher';
  if (state.readDocs.has('journal') || state.inventory.size > 0) return 'power';
  return 'arrive';
}

function computeObjectiveTarget() {
  const stage = computeMissionStage();
  if (stage === 'arrive') return { x: LANDMARKS.camp.x + 2.5, z: LANDMARKS.camp.z + 0.3 };
  if (stage === 'power') {
    if (!state.inventory.has('cellAlpha')) return { x: LANDMARKS.watchtower.x + 2.4, z: LANDMARKS.watchtower.z + 1.9 };
    if (!state.inventory.has('cellBeta')) return { x: -24, z: -23.1 };
    return { x: LANDMARKS.facility.x + 4.6, z: LANDMARKS.facility.z + 9.45 };
  }
  if (stage === 'cipher') {
    if (!state.readDocs.has('watchtowerLog')) return { x: LANDMARKS.watchtower.x + 1.2, z: LANDMARKS.watchtower.z + 3.4 };
    if (!state.readDocs.has('caveNote')) return { x: -21.7, z: -20.3 };
    if (!state.readDocs.has('monolithNote')) return { x: LANDMARKS.monolith.x - 0.55, z: LANDMARKS.monolith.z + 0.2 };
    return { x: LANDMARKS.facility.x - 3.4, z: LANDMARKS.facility.z + 9.45 };
  }
  if (stage === 'beacon') {
    return { x: LANDMARKS.facility.x, z: LANDMARKS.facility.z - 2.5 };
  }
  // Free roam: point toward uncollected relics if any
  if (!state.inventory.has('prism')) return { x: LANDMARKS.monolith.x + 0.55, z: LANDMARKS.monolith.z - 0.2 };
  if (!state.inventory.has('compass')) return { x: LANDMARKS.swBeach.x, z: LANDMARKS.swBeach.z };
  return null;
}

function persistState(showFeedback = false) {
  const ok = saveGame({
    inventory: Array.from(state.inventory),
    readDocs: Array.from(state.readDocs),
    powered: state.powered,
    doorOpen: state.doorOpen,
    beaconActive: state.beaconActive,
    elapsedSec: state.elapsedSec,
    playerPos: { x: player.pos.x, z: player.pos.z, yaw: player.yaw },
    cameraMode: camRig.mode,
    timeOfDay: weather.timeOfDay,
    weather: weather.weather,
    quality: state.quality,
  });
  if (showFeedback) {
    ui.showToast(ok ? 'Progress saved.' : 'Could not save to browser storage.', ok ? 'info' : 'warn');
  }
}

function refreshHUDState() {
  const stage = computeMissionStage();
  ui.updateMission(stage, state);
  interactables.syncState(state);
  environment.setFacilityPowered(state.powered);
  if (ui.activeModal === 'inventory') {
    ui.renderInventory(state, stage);
  }
}

function startNewGame() {
  sound.unlock();
  sound.playUI();

  state.inventory = new Set();
  state.readDocs = new Set();
  state.powered = false;
  state.doorOpen = false;
  state.beaconActive = false;
  state.elapsedSec = 0;
  state.finaleTimer = 0;
  state.finaleShown = false;
  state.discoveredZones = new Set();

  player.resetToSpawn();
  camRig.pitch = -0.14;
  camRig.setMode('third');
  weather.setTimeOfDay(0.34); // Crisp golden morning
  weather.setWeather('clear');

  ui.setCameraLabel(camRig.mode);
  ui.setWeatherUI(weather.weather);
  ui.closeModals(false);
  ui.showHUD(isTouchDevice);
  state.phase = 'playing';
  sound.setPaused(false);
  sound.setMusicMood('exploration');
  refreshHUDState();
  persistState(false);

  ui.showToast('Welcome to Helios Island — check the glowing journal at camp.', 'gold');
}

function continueSavedGame() {
  sound.unlock();
  sound.playUI();
  const data = loadGame();
  if (!data) {
    startNewGame();
    return;
  }

  state.inventory = new Set(data.inventory || []);
  state.readDocs = new Set(data.readDocs || []);
  state.powered = Boolean(data.powered);
  state.doorOpen = Boolean(data.doorOpen);
  state.beaconActive = Boolean(data.beaconActive);
  state.elapsedSec = data.elapsedSec || 0;
  state.finaleShown = state.beaconActive;

  if (data.quality && QUALITY_PRESETS[data.quality]) {
    applyQualityPreset(data.quality);
  }
  if (data.playerPos) {
    player.setPosition(data.playerPos.x, data.playerPos.z, data.playerPos.yaw || 0);
  }
  camRig.setMode(data.cameraMode || 'third');
  weather.setTimeOfDay(typeof data.timeOfDay === 'number' ? data.timeOfDay : 0.34);
  weather.setWeather(data.weather || 'clear');

  ui.setCameraLabel(camRig.mode);
  ui.setWeatherUI(weather.weather);
  ui.closeModals(false);
  ui.showHUD(isTouchDevice);
  state.phase = 'playing';
  sound.setPaused(false);
  sound.setMusicMood(state.beaconActive ? 'finale' : 'exploration');
  refreshHUDState();
  ui.showToast('Expedition resumed.', 'info');
}

function applyQualityPreset(key) {
  const preset = QUALITY_PRESETS[key] || QUALITY_PRESETS.balanced;
  state.quality = key;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
  renderer.shadowMap.enabled = preset.shadows;
  weather.applyQuality(preset);
  const sel = document.getElementById('quality-select');
  if (sel) sel.value = key;
}

function handleInteract() {
  if (state.phase !== 'playing' || ui.activeModal || !activeInteractable) return;
  sound.unlock();
  const o = activeInteractable;

  if (o.type === 'document') {
    const firstTime = !state.readDocs.has(o.refId);
    state.readDocs.add(o.refId);
    sound.playClue();
    if (pointerLocked) document.exitPointerLock?.();
    ui.openDocument(o.refId);
    refreshHUDState();
    persistState(false);
    if (firstTime && o.refId === 'journal') {
      ui.showToast('Objective updated: Recover 2 Power Cells!', 'gold');
    } else if (firstTime && DOCUMENTS[o.refId]?.cipherHint) {
      ui.showToast(`Cipher Clue Found: ${DOCUMENTS[o.refId].cipherHint}`, 'gold');
    }
  } else if (o.type === 'item') {
    state.inventory.add(o.refId);
    sound.playPickup();
    ui.showToast(`Collected: ${ITEMS[o.refId]?.name || o.refId}`, 'gold');
    refreshHUDState();
    persistState(false);
  } else if (o.id === 'fac_junction') {
    const hasAlpha = state.inventory.has('cellAlpha');
    const hasBeta = state.inventory.has('cellBeta');
    if (hasAlpha && hasBeta) {
      state.powered = true;
      sound.playPowerOn();
      ui.showToast('Station Helios-04 Power Restored! Access the Cipher Terminal.', 'gold');
      refreshHUDState();
      persistState(false);
    } else {
      const missing = [];
      if (!hasAlpha) missing.push('Alpha (Watchtower)');
      if (!hasBeta) missing.push('Beta (Crystal Cave)');
      sound.playError();
      ui.showToast(`Missing Fuel Cell: ${missing.join(' & ')}`, 'warn');
    }
  } else if (o.id === 'fac_terminal') {
    if (!state.powered) {
      sound.playError();
      ui.showToast('Terminal offline! Restore power at the Junction Box to the right.', 'warn');
      return;
    }
    if (pointerLocked) document.exitPointerLock?.();
    sound.playUI();
    ui.openCipherPuzzle(state);
  } else if (o.id === 'fac_beacon') {
    state.beaconActive = true;
    state.phase = 'finale';
    state.finaleTimer = 0;
    state.finaleShown = false;
    weather.setWeather('clear');
    ui.setWeatherUI('clear');
    sound.playBeaconFinale();
    if (pointerLocked) document.exitPointerLock?.();
    ui.setInteractPrompt(null);
    ui.showToast('RESONANCE BEACON IGNITED!', 'gold');
    refreshHUDState();
    persistState(false);
  }
}

function togglePause() {
  if (state.phase === 'menu' || state.phase === 'loading') return;
  if (ui.activeModal === 'pause') {
    ui.closeModals();
    sound.setPaused(false);
    sound.playUI();
  } else if (ui.activeModal) {
    ui.closeModals();
    sound.setPaused(false);
    sound.playUI();
  } else {
    if (pointerLocked) document.exitPointerLock?.();
    ui.openModal('pause');
    sound.setPaused(true);
    sound.playUI();
  }
}

function setupInputs() {
  const canvas = renderer.domElement;

  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      if (state.phase === 'playing') e.preventDefault();
    }

    if (code === 'Escape') {
      togglePause();
      return;
    }
    if (state.phase !== 'playing') return;

    if (code === 'KeyV') {
      const m = camRig.toggleMode();
      ui.setCameraLabel(m);
      sound.playUI();
      ui.showToast(m === 'first' ? 'First-Person Camera' : 'Third-Person Camera');
      return;
    }
    if (code === 'KeyI' || code === 'Tab') {
      if (pointerLocked) document.exitPointerLock?.();
      ui.toggleInventory();
      sound.playUI();
      return;
    }
    if (code === 'KeyF') {
      const on = player.toggleLantern();
      ui.setLanternUI(on);
      sound.playLanternToggle(on);
      ui.showToast(on ? 'Lantern On' : 'Lantern Off');
      return;
    }
    if (code === 'KeyM') {
      sound.unlock();
      sound.setMuted(!sound.muted);
      ui.setMutedUI(sound.muted);
      ui.showToast(sound.muted ? 'Audio Muted' : 'Audio Unmuted');
      return;
    }
    if (code === 'KeyE') {
      handleInteract();
      return;
    }
    input.keys.add(code);
  });

  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
  });

  // Pointer lock tracking
  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === canvas;
  });

  // Click canvas: request pointer lock on desktop during gameplay, fallback drag-look always works
  canvas.addEventListener('mousedown', (e) => {
    if (state.phase !== 'playing' || ui.activeModal) return;
    sound.unlock();
    mouseDragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    if (!isTouchDevice && !pointerLocked && e.button === 0) {
      try { canvas.requestPointerLock?.(); } catch { /* fallback drag works */ }
    }
  });

  window.addEventListener('mouseup', () => { mouseDragging = false; });

  window.addEventListener('mousemove', (e) => {
    if (state.phase !== 'playing' || ui.activeModal) return;
    if (pointerLocked) {
      camRig.addLookDelta(e.movementX, e.movementY, 0.0024);
    } else if (mouseDragging) {
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      camRig.addLookDelta(dx, dy, 0.0042);
    }
  });

  // Mobile Virtual Joystick
  const joyBase = document.getElementById('joy-base');
  const joyStick = document.getElementById('joy-stick');
  let joyTouchId = null;

  function updateJoy(touch) {
    const rect = joyBase.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = touch.clientX - cx;
    let dy = touch.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    joyStick.style.transform = `translate(${dx}px, ${dy}px)`;
    input.joyX = dx / maxR;
    input.joyZ = -dy / maxR;
  }

  joyBase.addEventListener('touchstart', (e) => {
    e.preventDefault();
    sound.unlock();
    if (joyTouchId === null && e.changedTouches.length > 0) {
      joyTouchId = e.changedTouches[0].identifier;
      updateJoy(e.changedTouches[0]);
    }
  }, { passive: false });

  joyBase.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) updateJoy(t);
    }
  }, { passive: false });

  const endJoy = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) {
        joyTouchId = null;
        input.joyX = 0;
        input.joyZ = 0;
        joyStick.style.transform = 'translate(0px, 0px)';
      }
    }
  };
  joyBase.addEventListener('touchend', endJoy);
  joyBase.addEventListener('touchcancel', endJoy);

  // Mobile Touch Look Zone
  const lookZone = document.getElementById('touch-look');
  let lookId = null;
  let lastLX = 0;
  let lastLY = 0;

  lookZone.addEventListener('touchstart', (e) => {
    sound.unlock();
    if (lookId === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      lookId = t.identifier;
      lastLX = t.clientX;
      lastLY = t.clientY;
    }
  }, { passive: true });

  lookZone.addEventListener('touchmove', (e) => {
    if (state.phase !== 'playing' || ui.activeModal) return;
    for (const t of e.changedTouches) {
      if (t.identifier === lookId) {
        const dx = t.clientX - lastLX;
        const dy = t.clientY - lastLY;
        lastLX = t.clientX;
        lastLY = t.clientY;
        camRig.addLookDelta(dx, dy, 0.0052);
      }
    }
  }, { passive: true });

  const endLook = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === lookId) lookId = null;
    }
  };
  lookZone.addEventListener('touchend', endLook);
  lookZone.addEventListener('touchcancel', endLook);

  // Mobile Jump button hold
  const mJump = document.getElementById('m-btn-jump');
  mJump.addEventListener('touchstart', (e) => { e.preventDefault(); input.touchJump = true; }, { passive: false });
  mJump.addEventListener('touchend', () => { input.touchJump = false; });
  mJump.addEventListener('touchcancel', () => { input.touchJump = false; });

  // Resize listener
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

function updateInputVector() {
  if (ui.activeModal) {
    input.moveX = 0;
    input.moveZ = 0;
    input.sprint = false;
    return;
  }
  let mx = 0;
  let mz = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) mz += 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) mz -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;

  if (Math.hypot(input.joyX, input.joyZ) > 0.05) {
    mx += input.joyX;
    mz += input.joyZ;
  }

  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  input.moveX = mx;
  input.moveZ = mz;
  input.sprint = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
  input.jump = input.keys.has('Space') || input.touchJump;
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  clockTime += dt;

  const isNight = weather.isNight();
  const inCave = Math.abs(player.pos.x + 24) < 7.8 && player.pos.z < -13 && player.pos.z > -29;
  const inFacility = Math.abs(player.pos.x - LANDMARKS.facility.x) < 9.1 && player.pos.z < LANDMARKS.facility.z + 8.1 && player.pos.z > LANDMARKS.facility.z - 8.1;
  const terrainY = getTerrainHeight(player.pos.x, player.pos.z);
  const preset = QUALITY_PRESETS[state.quality] || QUALITY_PRESETS.balanced;

  if (state.phase === 'menu') {
    camRig.updateMenuOrbit(clockTime);
    island.update(clockTime, dt, isNight);
    environment.update(clockTime, dt, { powered: false, doorOpen: false, beaconActive: false, isNight });
    weather.update(clockTime, dt, { x: 0, z: 0 }, preset.fogMultiplier, false);
    interactables.update(clockTime);
    camera.updateMatrixWorld();
    sound.updateListener(camera);
    sound.updateAmbience({
      dt,
      playerPos: camera.position,
      playerYaw: 0,
      terrainY: 12,
      rainIntensity: weather.rainIntensity,
      isNight,
      inCave: false,
      inFacility: false,
      powered: false,
      beaconActive: false,
      menuMode: true,
    });
  } else if (state.phase === 'finale') {
    state.finaleTimer += dt;
    camRig.updateFinaleView(state.finaleTimer);
    island.update(clockTime, dt, isNight);
    environment.update(clockTime, dt, { powered: state.powered, doorOpen: state.doorOpen, beaconActive: state.beaconActive, isNight });
    weather.update(clockTime, dt, player.pos, preset.fogMultiplier, true);
    interactables.update(clockTime);
    camera.updateMatrixWorld();
    sound.updateListener(camera);
    sound.updateAmbience({
      dt,
      playerPos: player.pos,
      playerYaw: player.yaw,
      terrainY,
      rainIntensity: weather.rainIntensity,
      isNight,
      inCave: false,
      inFacility: false,
      powered: true,
      beaconActive: true,
    });

    if (state.finaleTimer > 4.2 && !state.finaleShown) {
      state.finaleShown = true;
      const relics = ['prism', 'compass'].filter((k) => state.inventory.has(k)).length;
      ui.showFinale({ docs: state.readDocs.size, relics, elapsedSec: state.elapsedSec });
    }
  } else if (state.phase === 'playing') {
    if (!ui.activeModal) state.elapsedSec += dt;
    updateInputVector();
    player.update(dt, input, isNight, inCave);
    camRig.update(dt);
    island.update(clockTime, dt, isNight);
    environment.update(clockTime, dt, { powered: state.powered, doorOpen: state.doorOpen, beaconActive: state.beaconActive, isNight });
    weather.update(clockTime, dt, player.pos, preset.fogMultiplier, state.beaconActive);
    interactables.update(clockTime);

    // Discovery music swells the first time you reach major island landmarks!
    if (inCave && !state.discoveredZones.has('cave')) {
      state.discoveredZones.add('cave');
      sound.triggerDiscoveryCue(12);
      ui.showToast('Discovered: Hidden Crystal Cave', 'gold');
    } else if (Math.hypot(player.pos.x - LANDMARKS.monolith.x, player.pos.z - LANDMARKS.monolith.z) < 9.5 && !state.discoveredZones.has('monolith')) {
      state.discoveredZones.add('monolith');
      sound.triggerDiscoveryCue(12);
      ui.showToast('Discovered: Ancient Monolith Circle', 'gold');
    } else if (Math.hypot(player.pos.x - LANDMARKS.watchtower.x, player.pos.z - LANDMARKS.watchtower.z) < 9.5 && !state.discoveredZones.has('watchtower')) {
      state.discoveredZones.add('watchtower');
      sound.triggerDiscoveryCue(10);
      ui.showToast('Discovered: Ruined Watchtower', 'gold');
    } else if (inFacility && !state.discoveredZones.has('facility')) {
      state.discoveredZones.add('facility');
      sound.triggerDiscoveryCue(13);
      ui.showToast('Entered: Station Helios-04 Research Chamber', 'gold');
    }

    // Real 3D Spatial AudioListener + Biome-aware ambience & adaptive music
    camera.updateMatrixWorld();
    sound.updateListener(camera);
    sound.updateAmbience({
      dt,
      playerPos: player.pos,
      playerYaw: player.yaw,
      terrainY,
      rainIntensity: weather.rainIntensity,
      isNight,
      inCave,
      inFacility,
      powered: state.powered,
      beaconActive: state.beaconActive,
    });

    // Proximity interactable check
    activeInteractable = ui.activeModal ? null : interactables.findNearest(player.pos);
    ui.setInteractPrompt(activeInteractable ? activeInteractable.label : null);

    // Throttled HUD updates (compass, minimap, clock)
    uiThrottle += dt;
    if (uiThrottle > 0.05) {
      uiThrottle = 0;
      const target = computeObjectiveTarget();
      ui.updateCompass(player.pos, player.yaw, target);
      ui.updateMinimap(player.pos, player.yaw, target);
      ui.setTimeUI(weather.timeOfDay, weather.getFormattedClock());
    }
  }

  renderer.render(scene, camera);
}

async function init() {
  buildCompassTicks();

  sound = new SoundEngine();

  ui = new UIController({
    onStartNew: startNewGame,
    onContinue: continueSavedGame,
    onResume: () => {
      ui.closeModals();
      sound.setPaused(false);
      sound.playUI();
    },
    onTogglePause: togglePause,
    onToggleCamera: () => {
      const m = camRig.toggleMode();
      ui.setCameraLabel(m);
      sound.playUI();
    },
    onToggleLantern: () => {
      const on = player.toggleLantern();
      ui.setLanternUI(on);
      sound.playLanternToggle(on);
    },
    onInteract: handleInteract,
    onSave: () => {
      sound.playUI();
      persistState(true);
    },
    onReturnMenu: () => {
      if (pointerLocked) document.exitPointerLock?.();
      persistState(false);
      state.phase = 'menu';
      sound.setPaused(false);
      sound.setMusicMood('menu');
      ui.showMainMenu(hasSaveData());
      sound.playUI();
    },
    onModalStateChange: (isOpen) => {
      // Keep audio crisp when pausing, gently restore on close
      if (!isOpen && state.phase === 'playing') sound.setPaused(false);
    },
    onExploreAfterFinale: () => {
      state.phase = 'playing';
      ui.showHUD(isTouchDevice);
      ui.showToast('Free roam unlocked — explore every hidden corner of Helios!', 'info');
    },
    onPuzzleSolved: () => {
      state.doorOpen = true;
      sound.playDoorOpen();
      ui.showToast('Vault door unsealed! Enter Station Helios-04.', 'gold');
      refreshHUDState();
      persistState(false);
    },
    onQuickTimeCycle: () => {
      sound.playUI();
      const presets = [0.28, 0.5, 0.74, 0.02];
      const next = presets.find((p) => p > weather.timeOfDay + 0.05) ?? presets[0];
      weather.setTimeOfDay(next);
      ui.setTimeUI(weather.timeOfDay, weather.getFormattedClock());
      const names = { 0.28: 'Dawn', 0.5: 'High Noon', 0.74: 'Sunset', 0.02: 'Midnight' };
      ui.showToast(`Time set to ${names[next]}`);
    },
    onQuickWeatherCycle: () => {
      sound.playUI();
      const w = weather.cycleWeather();
      ui.setWeatherUI(w);
      ui.showToast(`Weather: ${w.charAt(0).toUpperCase() + w.slice(1)}`);
    },
    onTimeChange: (val) => {
      weather.setTimeOfDay(val);
      ui.setTimeUI(weather.timeOfDay, weather.getFormattedClock());
    },
    onWeatherChange: (w) => {
      weather.setWeather(w);
      ui.setWeatherUI(w);
      sound.playUI();
    },
    onQualityChange: (q) => {
      applyQualityPreset(q);
      ui.showToast(`Graphics: ${QUALITY_PRESETS[q]?.label || q}`);
    },
    onBusVolumeChange: (bus, v) => {
      sound.unlock();
      sound.setBusVolume(bus, v);
    },
    onVolumeChange: (v) => sound.setBusVolume('master', v),
    onMuteToggle: () => {
      sound.unlock();
      sound.setMuted(!sound.muted);
      ui.setMutedUI(sound.muted);
      if (!sound.muted) sound.playUI();
    },
    onRefreshInventory: () => ui.renderInventory(state, computeMissionStage()),
    onPlaySound: (type) => {
      sound.unlock();
      if (type === 'dial') sound.playDialClick();
      else if (type === 'error') sound.playError();
      else if (type === 'pickup') sound.playPickup();
      else if (type === 'thunder') sound.playThunder(true);
      else if (type === 'doorToggle') {
        doorTestOpen = !doorTestOpen;
        if (doorTestOpen) sound.playDoorOpen();
        else sound.playDoorClose();
      } else sound.playUI();
    },
  });

  ui.setLoading(0.15, 'Initializing 3D renderer...');
  await sleepFrame();

  const canvas = document.getElementById('game-canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouchDevice, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const preset = QUALITY_PRESETS[defaultQuality];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
  renderer.shadowMap.enabled = preset.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.15, 700);

  ui.setLoading(0.35, 'Sculpting mountains, beaches & waterfall...');
  await sleepFrame();
  island = buildIsland(scene);

  ui.setLoading(0.6, 'Growing forest & building Station Helios-04...');
  await sleepFrame();
  environment = buildEnvironment(scene, preset);

  ui.setLoading(0.78, 'Awakening sky, weather & ambience...');
  await sleepFrame();
  weather = new WeatherSystem(scene, preset, sound);

  ui.setLoading(0.9, 'Placing relics, documents & explorer...');
  await sleepFrame();
  player = new PlayerController(scene, environment.colliders, sound);
  camRig = new CameraRig(camera, player);
  interactables = createInteractables(scene);
  interactables.syncState(state);

  const sel = document.getElementById('quality-select');
  if (sel) sel.value = defaultQuality;
  ui.setCameraLabel(camRig.mode);
  ui.setWeatherUI(weather.weather);
  ui.setTimeUI(weather.timeOfDay, weather.getFormattedClock());
  ui.setAudioPrefsUI(sound.getPrefs());
  sound.setMusicMood('menu');

  setupInputs();

  ui.setLoading(1.0, 'Ready to explore.');
  await sleepFrame();
  state.phase = 'menu';
  ui.hideLoading();
  ui.showMainMenu(hasSaveData());

  lastFrameTime = performance.now();
  requestAnimationFrame(animate);
}

init().catch((err) => {
  console.error('Failed to start LOST HORIZON:', err);
  const el = document.getElementById('loading-status');
  if (el) el.textContent = `Startup error: ${err.message}`;
});
