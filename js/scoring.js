import { DIFFICULTY_XP_MULTIPLIER, LEVEL_THRESHOLDS, RANK_TIERS } from "./constants.js";
import { generateId } from "./utils.js";
import { computeSessionScore, getTendencyLabel } from "./hud.js";
import { appendSession, loadSessions, loadPlayers, savePlayers, loadActivePlayerId } from "./storage.js";
import { PATTERN_LIBRARY } from "./patterns.js";

// Forward references set by main.js to break circular deps
let _showSessionCompleteModal = null;
let _checkAchievements = null;

export function setCompetitiveHooks(showModal, checkAch) {
  _showSessionCompleteModal = showModal;
  _checkAchievements = checkAch;
}

export function computeXP(sessionRecord) {
  const multiplier = DIFFICULTY_XP_MULTIPLIER[sessionRecord.difficulty] || 1.0;
  const baseXP = Math.round(sessionRecord.score * 2);
  const streakBonus = Math.min(50, sessionRecord.bestStreak * 2);
  return Math.round((baseXP + streakBonus) * multiplier);
}

export function getLevel(totalXP) {
  let level = 1;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (totalXP >= LEVEL_THRESHOLDS[i]) level = i + 1;
    else break;
  }
  return level;
}

export function getRank(level) {
  let rank = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (level >= tier.minLevel) rank = tier;
  }
  return rank;
}

export function getXPForNextLevel(level) {
  if (level >= LEVEL_THRESHOLDS.length) return null;
  return LEVEL_THRESHOLDS[level];
}

export function getPatternLabel(mode, patternId) {
  const patterns = PATTERN_LIBRARY[mode] || PATTERN_LIBRARY.single;
  const found = patterns.find((p) => p.id === patternId);
  return found ? found.label : patternId;
}

export function saveCompletedSession(stats, settings, durationMs, dom) {
  const playerId = loadActivePlayerId();
  if (!playerId) return;

  const score = computeSessionScore(stats);
  const avgOffsetMs = stats.offsetSamples > 0 ? stats.offsetSumMs / stats.offsetSamples : 0;
  const timingTendency = getTendencyLabel(avgOffsetMs, stats.offsetSamples);

  const record = {
    id: generateId("s"),
    playerId,
    timestamp: Date.now(),
    mode: settings.mode,
    patternId: settings.patternId,
    patternLabel: getPatternLabel(settings.mode, settings.patternId),
    timeSignature: settings.timeSignature,
    bpm: settings.bpm,
    difficulty: settings.difficulty,
    score: Math.round(score * 10) / 10,
    totalTargets: stats.totalTargets,
    inTimeHits: stats.inTimeHits,
    offHits: stats.offHits,
    misses: stats.misses,
    strayHits: stats.strayHits,
    bestStreak: stats.bestStreak,
    avgOffsetMs: Math.round(avgOffsetMs * 10) / 10,
    timingTendency,
    durationMs: Math.round(durationMs),
    xpEarned: 0
  };

  record.xpEarned = computeXP(record);
  appendSession(record);

  // Update player stats
  const players = loadPlayers();
  const player = players.find((p) => p.id === playerId);
  if (player) {
    const oldLevel = player.level;
    player.totalXP += record.xpEarned;
    player.gamesPlayed += 1;
    player.totalPracticeMs += record.durationMs;
    player.level = getLevel(player.totalXP);
    player.rank = getRank(player.level).id;
    savePlayers(players);

    const leveledUp = player.level > oldLevel;

    // Check for personal best
    const allSessions = loadSessions().filter((s) => s.playerId === playerId);
    const sameCombos = allSessions.filter(
      (s) => s.patternId === record.patternId && s.difficulty === record.difficulty && s.id !== record.id
    );
    const isPersonalBest = sameCombos.length === 0 || record.score > Math.max(...sameCombos.map((s) => s.score));

    // Check achievements
    const newAchievements = _checkAchievements ? _checkAchievements(playerId, record, allSessions) : [];

    if (_showSessionCompleteModal) {
      _showSessionCompleteModal(record, player, leveledUp, isPersonalBest, newAchievements, dom);
    }
  }
}
