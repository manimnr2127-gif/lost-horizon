// Safe localStorage persistence for game progress and settings.

const SAVE_KEY = 'lost_horizon_save_v1';

export function hasSaveData() {
  try {
    return Boolean(localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

export function saveGame(payload) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...payload,
      savedAt: Date.now(),
    }));
    return true;
  } catch {
    return false;
  }
}

export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors
  }
}
