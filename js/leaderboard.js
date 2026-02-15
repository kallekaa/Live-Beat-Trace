import { loadSessions, loadPlayers } from "./storage.js";

export function queryLeaderboard({ mode, patternId, difficulty, timeSignature, sortBy = "score", limit = 50 } = {}) {
  let sessions = loadSessions();
  const players = loadPlayers();
  const playerMap = new Map(players.map((p) => [p.id, p]));

  // Apply filters
  if (mode) sessions = sessions.filter((s) => s.mode === mode);
  if (patternId) sessions = sessions.filter((s) => s.patternId === patternId);
  if (difficulty) sessions = sessions.filter((s) => s.difficulty === difficulty);
  if (timeSignature) sessions = sessions.filter((s) => s.timeSignature === timeSignature);

  // Group by player — take best session per player
  const bestByPlayer = new Map();
  for (const session of sessions) {
    const existing = bestByPlayer.get(session.playerId);
    if (!existing || compareSessions(session, existing, sortBy) > 0) {
      bestByPlayer.set(session.playerId, session);
    }
  }

  // Build entries
  const entries = [];
  for (const [playerId, session] of bestByPlayer) {
    const player = playerMap.get(playerId);
    if (!player) continue;

    const accuracy = session.totalTargets > 0 ? session.inTimeHits / session.totalTargets : 0;
    entries.push({
      playerId,
      playerName: player.name,
      playerLevel: player.level,
      playerRank: player.rank,
      playerAvatar: player.avatar,
      score: session.score,
      bestStreak: session.bestStreak,
      accuracy: Math.round(accuracy * 100),
      avgOffsetMs: session.avgOffsetMs,
      difficulty: session.difficulty,
      patternId: session.patternId,
      patternLabel: session.patternLabel || session.patternId,
      bpm: session.bpm,
      timeSignature: session.timeSignature,
      timestamp: session.timestamp
    });
  }

  // Sort
  entries.sort((a, b) => {
    if (sortBy === "bestStreak") return b.bestStreak - a.bestStreak;
    if (sortBy === "accuracy") return b.accuracy - a.accuracy;
    if (sortBy === "avgOffset") return Math.abs(a.avgOffsetMs) - Math.abs(b.avgOffsetMs);
    return b.score - a.score;
  });

  // Assign ranks and limit
  return entries.slice(0, limit).map((entry, i) => ({ ...entry, rank: i + 1 }));
}

function compareSessions(a, b, sortBy) {
  if (sortBy === "bestStreak") return a.bestStreak - b.bestStreak;
  if (sortBy === "accuracy") {
    const accA = a.totalTargets > 0 ? a.inTimeHits / a.totalTargets : 0;
    const accB = b.totalTargets > 0 ? b.inTimeHits / b.totalTargets : 0;
    return accA - accB;
  }
  if (sortBy === "avgOffset") return Math.abs(b.avgOffsetMs) - Math.abs(a.avgOffsetMs);
  return a.score - b.score;
}
