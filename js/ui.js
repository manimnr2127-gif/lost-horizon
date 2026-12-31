// Manages all game UI overlays: Loading screen, Main Menu, HUD, Compass, Minimap,
// Inventory & Lore Drawer, Document Reader, Cipher Puzzle Modal, Pause Menu, Finale,
// Toast notifications, and responsive Mobile Touch Controls.

import { DOCUMENTS, ITEMS, MISSIONS, CIPHER_SYMBOLS, CIPHER_SOLUTION, LANDMARKS } from './config.js';
import { getTerrainHeight } from './island.js';

export class UIController {
  constructor(callbacks) {
    this.cb = callbacks; // { onStartNew, onContinue, onResume, onToggleCamera, onInteract, onSave, onReturnMenu, onPuzzleSolved, onQualityChange, onTimeChange, onWeatherChange, onVolumeChange, onMuteToggle, onToggleLantern, onPlaySound }
    this.el = {};
    this.activeModal = null; // null | 'pause' | 'inventory' | 'doc' | 'puzzle' | 'finale'
    this.invTab = 'items';
    this.dialIndices = [0, 0, 0];
    this.minimapTerrainCanvas = null;
    this.toastTimer = null;

    this._cacheElements();
    this._bindEvents();
    this._bakeMinimapTerrain();
  }

  _cacheElements() {
    const ids = [
      'loading-screen', 'loading-bar', 'loading-status',
      'main-menu', 'btn-start', 'btn-continue', 'menu-save-note',
      'hud', 'mission-num', 'mission-title', 'mission-desc', 'mission-progress',
      'compass-track', 'compass-marker', 'compass-dist',
      'clock-label', 'weather-label', 'btn-time-cycle', 'btn-weather-cycle', 'btn-mute-hud', 'btn-cam-hud', 'btn-inv-hud', 'btn-pause-hud', 'btn-lantern-hud',
      'cam-mode-label', 'crosshair', 'interact-prompt', 'interact-text',
      'minimap', 'toast',
      'mobile-controls', 'joy-base', 'joy-stick', 'touch-look', 'm-btn-interact', 'm-btn-cam', 'm-btn-jump', 'm-btn-inv',
      'modal-backdrop',
      'inventory-modal', 'inv-content', 'btn-inv-close',
      'doc-modal', 'doc-tag', 'doc-title', 'doc-meta', 'doc-body', 'doc-hint', 'btn-doc-close',
      'puzzle-modal', 'puzzle-dials', 'puzzle-status', 'puzzle-hint-box', 'btn-puzzle-hint', 'btn-puzzle-submit', 'btn-puzzle-close',
      'pause-modal', 'btn-resume', 'btn-pause-cam', 'pause-cam-text', 'time-slider', 'pause-clock', 'quality-select',
      'volume-slider', 'music-slider', 'env-slider', 'sfx-slider',
      'vol-master-pct', 'vol-music-pct', 'vol-env-pct', 'vol-sfx-pct',
      'btn-mute', 'btn-test-sfx', 'btn-test-door', 'btn-test-thunder',
      'btn-save-game', 'btn-pause-menu', 'btn-pause-restart',
      'finale-modal', 'finale-stats', 'btn-explore', 'btn-finale-menu',
    ];
    for (const id of ids) {
      this.el[id] = document.getElementById(id);
    }
  }

  _bindEvents() {
    this.el['btn-start'].addEventListener('click', () => this.cb.onStartNew());
    this.el['btn-continue'].addEventListener('click', () => this.cb.onContinue());

    // HUD quick buttons
    this.el['btn-cam-hud'].addEventListener('click', (e) => { e.stopPropagation(); this.cb.onToggleCamera(); });
    this.el['btn-inv-hud'].addEventListener('click', (e) => { e.stopPropagation(); this.toggleInventory(); });
    this.el['btn-pause-hud'].addEventListener('click', (e) => { e.stopPropagation(); this.cb.onTogglePause(); });
    this.el['btn-lantern-hud'].addEventListener('click', (e) => { e.stopPropagation(); this.cb.onToggleLantern(); });
    this.el['btn-mute-hud'].addEventListener('click', (e) => { e.stopPropagation(); this.cb.onMuteToggle(); });
    this.el['btn-time-cycle'].addEventListener('click', (e) => { e.stopPropagation(); this.cb.onQuickTimeCycle(); });
    this.el['btn-weather-cycle'].addEventListener('click', (e) => { e.stopPropagation(); this.cb.onQuickWeatherCycle(); });

    // Interact prompt clickable (great for mouse or touch)
    this.el['interact-prompt'].addEventListener('click', (e) => { e.stopPropagation(); this.cb.onInteract(); });

    // Inventory tabs & close
    this.el['btn-inv-close'].addEventListener('click', () => { this.cb.onPlaySound?.('ui'); this.closeModals(); });
    document.querySelectorAll('.inv-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.invTab = btn.dataset.tab;
        document.querySelectorAll('.inv-tab').forEach((b) => b.classList.toggle('active', b === btn));
        this.cb.onPlaySound?.('ui');
        this.cb.onRefreshInventory?.();
      });
    });

    // Document modal
    this.el['btn-doc-close'].addEventListener('click', () => { this.cb.onPlaySound?.('ui'); this.closeModals(); });

    // Puzzle modal
    this.el['btn-puzzle-close'].addEventListener('click', () => { this.cb.onPlaySound?.('ui'); this.closeModals(); });
    this.el['btn-puzzle-hint'].addEventListener('click', () => {
      this.el['puzzle-hint-box'].classList.toggle('hidden');
      this.cb.onPlaySound?.('ui');
    });
    this.el['btn-puzzle-submit'].addEventListener('click', () => this._submitPuzzle());

    // Pause menu
    this.el['btn-resume'].addEventListener('click', () => this.cb.onResume());
    this.el['btn-pause-cam'].addEventListener('click', () => this.cb.onToggleCamera());
    this.el['time-slider'].addEventListener('input', (e) => this.cb.onTimeChange(parseFloat(e.target.value)));
    document.querySelectorAll('[data-time-preset]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onTimeChange(parseFloat(btn.dataset.timePreset)));
    });
    document.querySelectorAll('[data-weather-btn]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onWeatherChange(btn.dataset.weatherBtn));
    });
    this.el['quality-select'].addEventListener('change', (e) => this.cb.onQualityChange(e.target.value));
    this.el['volume-slider'].addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el['vol-master-pct'].textContent = `${Math.round(v * 100)}%`;
      this.cb.onBusVolumeChange?.('master', v);
    });
    this.el['music-slider'].addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el['vol-music-pct'].textContent = `${Math.round(v * 100)}%`;
      this.cb.onBusVolumeChange?.('music', v);
    });
    this.el['env-slider'].addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el['vol-env-pct'].textContent = `${Math.round(v * 100)}%`;
      this.cb.onBusVolumeChange?.('env', v);
    });
    this.el['sfx-slider'].addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el['vol-sfx-pct'].textContent = `${Math.round(v * 100)}%`;
      this.cb.onBusVolumeChange?.('sfx', v);
    });
    this.el['btn-test-sfx'].addEventListener('click', () => this.cb.onPlaySound?.('pickup'));
    this.el['btn-test-door'].addEventListener('click', () => this.cb.onPlaySound?.('doorToggle'));
    this.el['btn-test-thunder'].addEventListener('click', () => this.cb.onPlaySound?.('thunder'));
    this.el['btn-mute'].addEventListener('click', () => this.cb.onMuteToggle());
    this.el['btn-save-game'].addEventListener('click', () => this.cb.onSave());
    this.el['btn-pause-menu'].addEventListener('click', () => this.cb.onReturnMenu());
    this.el['btn-pause-restart'].addEventListener('click', () => this.cb.onStartNew());

    // Finale buttons
    this.el['btn-explore'].addEventListener('click', () => {
      this.closeModals();
      this.cb.onExploreAfterFinale?.();
    });
    this.el['btn-finale-menu'].addEventListener('click', () => this.cb.onReturnMenu());

    // Mobile action buttons
    this.el['m-btn-interact'].addEventListener('touchstart', (e) => { e.preventDefault(); this.cb.onInteract(); }, { passive: false });
    this.el['m-btn-cam'].addEventListener('touchstart', (e) => { e.preventDefault(); this.cb.onToggleCamera(); }, { passive: false });
    this.el['m-btn-inv'].addEventListener('touchstart', (e) => { e.preventDefault(); this.toggleInventory(); }, { passive: false });
  }

  setLoading(progress, message) {
    this.el['loading-bar'].style.width = `${Math.round(progress * 100)}%`;
    this.el['loading-status'].textContent = message;
  }

  hideLoading() {
    this.el['loading-screen'].classList.add('fade-out');
    setTimeout(() => {
      this.el['loading-screen'].classList.add('hidden');
    }, 650);
  }

  showMainMenu(hasSave) {
    this.closeModals(false);
    this.el['hud'].classList.add('hidden');
    this.el['mobile-controls'].classList.add('hidden');
    this.el['main-menu'].classList.remove('hidden');
    this.el['btn-continue'].disabled = !hasSave;
    this.el['menu-save-note'].textContent = hasSave ? 'Saved expedition detected — ready to resume.' : 'New voyage ready. Explore the island to uncover its secret.';
  }

  showHUD(isTouch) {
    this.el['main-menu'].classList.add('hidden');
    this.el['hud'].classList.remove('hidden');
    if (isTouch) this.el['mobile-controls'].classList.remove('hidden');
  }

  setCameraLabel(mode) {
    const label = mode === 'first' ? '1P' : '3P';
    this.el['cam-mode-label'].textContent = label;
    this.el['pause-cam-text'].textContent = mode === 'first' ? 'First-Person (1P)' : 'Third-Person (3P)';
    this.el['crosshair'].classList.toggle('hidden', mode !== 'first');
  }

  setWeatherUI(weather) {
    const icons = { clear: '☀ Clear', mist: '≋ Mist', rain: '☂ Rain' };
    this.el['weather-label'].textContent = icons[weather] || weather;
    document.querySelectorAll('[data-weather-btn]').forEach((b) => {
      b.classList.toggle('active', b.dataset.weatherBtn === weather);
    });
  }

  setTimeUI(timeOfDay, formattedClock) {
    this.el['clock-label'].textContent = formattedClock;
    this.el['pause-clock'].textContent = formattedClock;
    if (document.activeElement !== this.el['time-slider']) {
      this.el['time-slider'].value = timeOfDay.toFixed(3);
    }
  }

  setAudioPrefsUI(prefs) {
    if (!prefs) return;
    this.el['volume-slider'].value = prefs.master;
    this.el['music-slider'].value = prefs.music;
    this.el['env-slider'].value = prefs.env;
    this.el['sfx-slider'].value = prefs.sfx;
    this.el['vol-master-pct'].textContent = `${Math.round(prefs.master * 100)}%`;
    this.el['vol-music-pct'].textContent = `${Math.round(prefs.music * 100)}%`;
    this.el['vol-env-pct'].textContent = `${Math.round(prefs.env * 100)}%`;
    this.el['vol-sfx-pct'].textContent = `${Math.round(prefs.sfx * 100)}%`;
    this.setMutedUI(prefs.muted);
  }

  setMutedUI(muted) {
    this.el['btn-mute'].textContent = muted ? '🔇 Unmute' : '🔊 Mute';
    if (this.el['btn-mute-hud']) {
      this.el['btn-mute-hud'].textContent = muted ? '🔇' : '🔊';
      this.el['btn-mute-hud'].classList.toggle('active', !muted);
    }
  }

  setLanternUI(on) {
    this.el['btn-lantern-hud'].classList.toggle('active', on);
  }

  setInteractPrompt(text) {
    if (text) {
      this.el['interact-text'].textContent = text;
      this.el['interact-prompt'].classList.remove('hidden');
      this.el['m-btn-interact'].classList.add('glow');
    } else {
      this.el['interact-prompt'].classList.add('hidden');
      this.el['m-btn-interact'].classList.remove('glow');
    }
  }

  showToast(message, kind = 'info') {
    const t = this.el['toast'];
    t.textContent = message;
    t.className = `toast show ${kind}`;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      t.classList.remove('show');
    }, 3400);
  }

  updateMission(stageId, gameState) {
    const m = MISSIONS.find((x) => x.id === stageId) || MISSIONS[0];
    this.el['mission-num'].textContent = m.number;
    this.el['mission-title'].textContent = m.title;
    this.el['mission-desc'].textContent = m.desc;

    let progress = '';
    if (stageId === 'power') {
      const cells = (gameState.inventory.has('cellAlpha') ? 1 : 0) + (gameState.inventory.has('cellBeta') ? 1 : 0);
      progress = `Fuel Cells: ${cells}/2 • ${cells === 2 ? 'Go to Helios-04 Junction Box' : 'Explore Watchtower & Cave'}`;
    } else if (stageId === 'cipher') {
      const clues = ['watchtowerLog', 'caveNote', 'monolithNote'].filter((k) => gameState.readDocs.has(k)).length;
      progress = `Cipher Clues: ${clues}/3 • Terminal unlocked at Helios-04`;
    } else if (stageId === 'beacon') {
      progress = 'Enter Station Helios-04 • Activate the Resonance Core';
    } else if (stageId === 'done') {
      const relics = ['prism', 'compass'].filter((k) => gameState.inventory.has(k)).length;
      progress = `Documents: ${gameState.readDocs.size}/5 • Relics: ${relics}/2`;
    } else {
      progress = 'Look for the glowing journal near the campfire';
    }
    this.el['mission-progress'].textContent = progress;
  }

  // Dynamic top compass + pulsing objective direction pip
  updateCompass(playerPos, playerYaw, targetPos) {
    const pxPerDeg = 1.65;
    const degHeading = (((-playerYaw * 180) / Math.PI) % 360 + 360) % 360;
    // Offset track so current heading sits dead-center
    this.el['compass-track'].style.transform = `translateX(${-(degHeading * pxPerDeg)}px)`;

    if (targetPos) {
      const dx = targetPos.x - playerPos.x;
      const dz = targetPos.z - playerPos.z;
      const dist = Math.round(Math.hypot(dx, dz));
      // Angle from North (-Z) clockwise toward East (+X)
      const bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      let rel = bearing - degHeading;
      if (rel > 180) rel -= 360;
      if (rel < -180) rel += 360;
      const clamped = Math.max(-72, Math.min(72, rel));
      this.el['compass-marker'].style.transform = `translateX(${clamped * 1.9}px)`;
      this.el['compass-marker'].classList.remove('hidden');
      this.el['compass-dist'].textContent = `${dist}m`;
    } else {
      this.el['compass-marker'].classList.add('hidden');
      this.el['compass-dist'].textContent = '';
    }
  }

  _bakeMinimapTerrain() {
    const size = 148;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const wx = ((px / size) - 0.5) * 156;
        const wz = ((py / size) - 0.5) * 156 - 2;
        const h = getTerrainHeight(wx, wz);
        let r = 16, g = 62, b = 88;
        if (h < 0) { r = 15; g = 68; b = 94; }
        else if (h < 2.2) { r = 198; g = 180; b = 136; }
        else if (h < 13) { r = 54; g = 104; b = 62; }
        else if (h < 25) { r = 92; g = 98; b = 102; }
        else { r = 182; g = 192; b = 198; }
        const idx = (py * size + px) * 4;
        img.data[idx] = r; img.data[idx + 1] = g; img.data[idx + 2] = b; img.data[idx + 3] = 235;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Subtle landmark pins
    const toMap = (x, z) => [((x / 156) + 0.5) * size, (((z + 2) / 156) + 0.5) * size];
    const pins = [
      [LANDMARKS.facility.x, LANDMARKS.facility.z, '#5ceeff'],
      [LANDMARKS.watchtower.x, LANDMARKS.watchtower.z, '#ffd166'],
      [-24, -21.5, '#52ffc8'],
      [LANDMARKS.monolith.x, LANDMARKS.monolith.z, '#ffaa66'],
    ];
    for (const [lx, lz, col] of pins) {
      const [mx, my] = toMap(lx, lz);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    this.minimapTerrainCanvas = c;
  }

  updateMinimap(playerPos, playerYaw, targetPos) {
    const canvas = this.el['minimap'];
    if (!canvas || !this.minimapTerrainCanvas) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(this.minimapTerrainCanvas, 0, 0);

    const toMap = (x, z) => [((x / 156) + 0.5) * size, (((z + 2) / 156) + 0.5) * size];

    // Active objective pulse ring
    if (targetPos) {
      const [tx, ty] = toMap(targetPos.x, targetPos.z);
      const pulse = 5 + Math.sin(performance.now() * 0.006) * 2.5;
      ctx.strokeStyle = '#ffe07d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, ty, pulse, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Player direction arrow
    const [px, py] = toMap(playerPos.x, playerPos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-playerYaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0e1f26';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.5, 5.2);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  openModal(name) {
    this.closeModals(false);
    this.activeModal = name;
    this.el['modal-backdrop'].classList.remove('hidden');
    if (name === 'pause') this.el['pause-modal'].classList.remove('hidden');
    if (name === 'inventory') this.el['inventory-modal'].classList.remove('hidden');
    if (name === 'doc') this.el['doc-modal'].classList.remove('hidden');
    if (name === 'puzzle') this.el['puzzle-modal'].classList.remove('hidden');
    if (name === 'finale') this.el['finale-modal'].classList.remove('hidden');
    this.cb.onModalStateChange?.(true);
  }

  closeModals(notify = true) {
    this.activeModal = null;
    this.el['modal-backdrop'].classList.add('hidden');
    ['inventory-modal', 'doc-modal', 'puzzle-modal', 'pause-modal', 'finale-modal'].forEach((id) => {
      this.el[id].classList.add('hidden');
    });
    if (notify) this.cb.onModalStateChange?.(false);
  }

  toggleInventory() {
    if (this.activeModal === 'inventory') this.closeModals();
    else {
      this.cb.onRefreshInventory?.();
      this.openModal('inventory');
    }
  }

  renderInventory(gameState, stageId) {
    const box = this.el['inv-content'];
    if (this.invTab === 'items') {
      const list = Array.from(gameState.inventory);
      if (list.length === 0) {
        box.innerHTML = `<div class="inv-empty">Your expedition pack is empty.<br/>Explore the island to recover power cells and hidden relics.</div>`;
        return;
      }
      box.innerHTML = list.map((id) => {
        const it = ITEMS[id];
        if (!it) return '';
        return `
          <div class="inv-card">
            <div class="inv-icon">${it.icon}</div>
            <div>
              <div class="inv-title">${it.name} <span class="badge">${it.rarity}</span></div>
              <div class="inv-desc">${it.desc}</div>
            </div>
          </div>`;
      }).join('');
    } else if (this.invTab === 'docs') {
      const list = Array.from(gameState.readDocs);
      if (list.length === 0) {
        box.innerHTML = `<div class="inv-empty">No field documents collected yet.<br/>Look for glowing journals near landmarks.</div>`;
        return;
      }
      box.innerHTML = list.map((id) => {
        const doc = DOCUMENTS[id];
        if (!doc) return '';
        return `
          <button class="inv-card inv-doc-btn" data-open-doc="${doc.id}">
            <div class="inv-icon">📜</div>
            <div style="text-align:left">
              <div class="inv-title">${doc.title} <span class="badge">${doc.tag}</span></div>
              <div class="inv-desc">${doc.location}${doc.cipherHint ? ` • <strong>${doc.cipherHint}</strong>` : ''}</div>
            </div>
          </button>`;
      }).join('');
      box.querySelectorAll('[data-open-doc]').forEach((btn) => {
        btn.addEventListener('click', () => this.openDocument(btn.dataset.openDoc));
      });
    } else {
      const order = ['arrive', 'power', 'cipher', 'beacon'];
      const curIdx = stageId === 'done' ? 4 : order.indexOf(stageId);
      box.innerHTML = MISSIONS.slice(0, 4).map((m, i) => {
        const status = i < curIdx ? 'done' : i === curIdx ? 'current' : 'locked';
        return `
          <div class="inv-card mission-row ${status}">
            <div class="mission-step">${status === 'done' ? '✓' : m.number}</div>
            <div>
              <div class="inv-title">${m.title}</div>
              <div class="inv-desc">${m.desc}</div>
            </div>
          </div>`;
      }).join('');
    }
  }

  openDocument(docId) {
    const doc = DOCUMENTS[docId];
    if (!doc) return;
    this.el['doc-tag'].textContent = doc.tag;
    this.el['doc-title'].textContent = doc.title;
    this.el['doc-meta'].textContent = `${doc.location}  •  ${doc.date}`;
    this.el['doc-body'].innerHTML = doc.body.map((p) => `<p>${p}</p>`).join('');
    if (doc.cipherHint) {
      this.el['doc-hint'].textContent = `Clue Logged — ${doc.cipherHint}`;
      this.el['doc-hint'].classList.remove('hidden');
    } else {
      this.el['doc-hint'].classList.add('hidden');
    }
    this.openModal('doc');
  }

  openCipherPuzzle(gameState) {
    this.el['puzzle-status'].textContent = 'Rotate the three glyphs to unseal the Helios-04 vault door.';
    this.el['puzzle-status'].className = 'puzzle-status';
    this.el['puzzle-hint-box'].classList.add('hidden');

    const clues = [];
    if (gameState.readDocs.has('watchtowerLog')) clues.push('1st: ☉ SUN (Watchtower)');
    if (gameState.readDocs.has('caveNote')) clues.push('2nd: ≈ WAVE (Crystal Cave)');
    if (gameState.readDocs.has('monolithNote')) clues.push('3rd: ✦ STAR (Monolith Circle)');
    this.el['puzzle-hint-box'].innerHTML = clues.length > 0
      ? `<strong>Discovered Clues:</strong><br/>${clues.join('<br/>')}${clues.length < 3 ? '<br/><em>Explore remaining landmarks for missing runes.</em>' : ''}`
      : '<em>No cipher clues read yet. Check the Watchtower, Crystal Cave, and Monolith Circle—or follow the order Dawn, Tide, Zenith!</em>';

    this._renderDials();
    this.openModal('puzzle');
  }

  _renderDials() {
    const box = this.el['puzzle-dials'];
    box.innerHTML = this.dialIndices.map((symIdx, slot) => {
      const sym = CIPHER_SYMBOLS[symIdx];
      return `
        <div class="dial-slot">
          <button class="dial-arrow" data-slot="${slot}" data-dir="1" aria-label="Next symbol">▲</button>
          <div class="dial-face">
            <div class="dial-glyph">${sym.glyph}</div>
            <div class="dial-label">${sym.label}</div>
          </div>
          <button class="dial-arrow" data-slot="${slot}" data-dir="-1" aria-label="Previous symbol">▼</button>
        </div>`;
    }).join('');
    box.querySelectorAll('.dial-arrow').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.slot);
        const dir = Number(btn.dataset.dir);
        this.dialIndices[slot] = (this.dialIndices[slot] + dir + CIPHER_SYMBOLS.length) % CIPHER_SYMBOLS.length;
        this.cb.onPlaySound?.('dial');
        this._renderDials();
      });
    });
  }

  _submitPuzzle() {
    const attempt = this.dialIndices.map((i) => CIPHER_SYMBOLS[i].id);
    const correct = attempt.every((id, idx) => id === CIPHER_SOLUTION[idx]);
    if (correct) {
      this.el['puzzle-status'].textContent = 'ALIGNMENT CONFIRMED — UNSEALING VAULT DOOR...';
      this.el['puzzle-status'].className = 'puzzle-status ok';
      setTimeout(() => {
        this.closeModals();
        this.cb.onPuzzleSolved();
      }, 650);
    } else {
      this.el['puzzle-status'].textContent = 'Alignment rejected. Recheck the field logs for the true sequence.';
      this.el['puzzle-status'].className = 'puzzle-status err';
      this.el['puzzle-modal'].classList.remove('shake');
      void this.el['puzzle-modal'].offsetWidth;
      this.el['puzzle-modal'].classList.add('shake');
      this.cb.onPlaySound?.('error');
    }
  }

  showFinale(stats) {
    const mins = Math.floor(stats.elapsedSec / 60);
    const secs = Math.floor(stats.elapsedSec % 60);
    this.el['finale-stats'].innerHTML = `
      <div><span>Documents Found</span><strong>${stats.docs} / 5</strong></div>
      <div><span>Relics Recovered</span><strong>${stats.relics} / 2</strong></div>
      <div><span>Expedition Time</span><strong>${mins}m ${String(secs).padStart(2, '0')}s</strong></div>
    `;
    this.openModal('finale');
  }
}
