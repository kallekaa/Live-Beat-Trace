import { AVATAR_OPTIONS } from "./constants.js";
import { generateId } from "./utils.js";
import { loadPlayers, savePlayers, loadActivePlayerId, saveActivePlayerId, loadSessions, saveSessions, loadAchievements, saveAchievements } from "./storage.js";
import { getLevel, getRank } from "./scoring.js";

export function createPlayer(name, avatarId) {
  const trimmed = name.trim().slice(0, 20);
  if (!trimmed) return null;

  const players = loadPlayers();
  if (players.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
    return null;
  }

  const avatar = AVATAR_OPTIONS.find((a) => a.id === avatarId) ? avatarId : "drum";

  const player = {
    id: generateId("p"),
    name: trimmed,
    avatar,
    createdAt: Date.now(),
    totalXP: 0,
    level: 1,
    rank: "bronze",
    gamesPlayed: 0,
    totalPracticeMs: 0
  };

  players.push(player);
  savePlayers(players);
  return player;
}

export function deletePlayer(playerId) {
  const players = loadPlayers().filter((p) => p.id !== playerId);
  savePlayers(players);

  const sessions = loadSessions().filter((s) => s.playerId !== playerId);
  saveSessions(sessions);

  const achievements = loadAchievements();
  delete achievements[playerId];
  saveAchievements(achievements);

  if (loadActivePlayerId() === playerId) {
    saveActivePlayerId(players.length > 0 ? players[0].id : null);
  }
}

export function renamePlayer(playerId, newName) {
  const trimmed = newName.trim().slice(0, 20);
  if (!trimmed) return false;

  const players = loadPlayers();
  if (players.some((p) => p.id !== playerId && p.name.toLowerCase() === trimmed.toLowerCase())) {
    return false;
  }

  const player = players.find((p) => p.id === playerId);
  if (!player) return false;

  player.name = trimmed;
  savePlayers(players);
  return true;
}

export function getPlayers() {
  return loadPlayers();
}

export function getActivePlayer() {
  const id = loadActivePlayerId();
  if (!id) return null;
  const players = loadPlayers();
  return players.find((p) => p.id === id) || null;
}

export function setActivePlayer(playerId) {
  saveActivePlayerId(playerId);
}

export function getAvatarEmoji(avatarId) {
  const found = AVATAR_OPTIONS.find((a) => a.id === avatarId);
  return found ? found.emoji : "\u{1F941}";
}
