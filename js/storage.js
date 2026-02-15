const STORAGE_KEYS = {
  PLAYERS: "lbt_players",
  ACTIVE_PLAYER: "lbt_activePlayer",
  SESSIONS: "lbt_sessions",
  ACHIEVEMENTS: "lbt_achievements",
  SETTINGS: "lbt_settings"
};

export function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage full or unavailable
  }
}

export function loadPlayers() {
  return loadJSON(STORAGE_KEYS.PLAYERS, []);
}

export function savePlayers(players) {
  saveJSON(STORAGE_KEYS.PLAYERS, players);
}

export function loadActivePlayerId() {
  return loadJSON(STORAGE_KEYS.ACTIVE_PLAYER, null);
}

export function saveActivePlayerId(id) {
  saveJSON(STORAGE_KEYS.ACTIVE_PLAYER, id);
}

export function loadSessions() {
  return loadJSON(STORAGE_KEYS.SESSIONS, []);
}

export function saveSessions(sessions) {
  saveJSON(STORAGE_KEYS.SESSIONS, sessions);
}

export function appendSession(record) {
  const sessions = loadSessions();
  sessions.push(record);
  if (sessions.length > 5000) {
    sessions.splice(0, sessions.length - 5000);
  }
  saveSessions(sessions);
}

export function loadAchievements() {
  return loadJSON(STORAGE_KEYS.ACHIEVEMENTS, {});
}

export function saveAchievements(achievements) {
  saveJSON(STORAGE_KEYS.ACHIEVEMENTS, achievements);
}

export function loadPlayerSettings(playerId) {
  const allSettings = loadJSON(STORAGE_KEYS.SETTINGS, {});
  return allSettings[playerId] || null;
}

export function savePlayerSettings(playerId, settings) {
  const allSettings = loadJSON(STORAGE_KEYS.SETTINGS, {});
  allSettings[playerId] = settings;
  saveJSON(STORAGE_KEYS.SETTINGS, allSettings);
}
