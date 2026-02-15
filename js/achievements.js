import { loadAchievements, saveAchievements } from "./storage.js";
import { showToast } from "./ui-panels.js";

const ACHIEVEMENT_DEFS = [
  // Milestones
  { id: "first-blood", name: "First Blood", description: "Complete your first session", icon: "\u2B50", category: "milestone",
    check: (player, record, sessions) => sessions.length >= 1 },
  { id: "ten-timer", name: "Ten Timer", description: "Complete 10 sessions", icon: "\u{1F3AF}", category: "milestone",
    check: (player, record, sessions) => sessions.length >= 10 },
  { id: "century", name: "Century", description: "Complete 100 sessions", icon: "\u{1F4AF}", category: "milestone",
    check: (player, record, sessions) => sessions.length >= 100 },
  { id: "marathon", name: "Marathon", description: "Complete 500 sessions", icon: "\u{1F3C6}", category: "milestone",
    check: (player, record, sessions) => sessions.length >= 500 },

  // Accuracy
  { id: "sharp-shooter", name: "Sharpshooter", description: "Score 95+ on any session", icon: "\u{1F3AF}", category: "accuracy",
    check: (player, record) => record.score >= 95 },
  { id: "perfectionist", name: "Perfectionist", description: "Score a perfect 100", icon: "\u{1F48E}", category: "accuracy",
    check: (player, record) => record.score >= 100 },
  { id: "consistent", name: "Consistent", description: "Score 90+ on 5 consecutive sessions", icon: "\u{1F4C8}", category: "accuracy",
    check: (player, record, sessions) => {
      if (sessions.length < 5) return false;
      const last5 = sessions.slice(-5);
      return last5.every((s) => s.score >= 90);
    }},
  { id: "expert-precision", name: "Expert Precision", description: "Score 90+ on Expert difficulty", icon: "\u{1F947}", category: "accuracy",
    check: (player, record) => record.difficulty === "expert" && record.score >= 90 },

  // Streaks
  { id: "on-fire", name: "On Fire", description: "Best streak of 10+", icon: "\u{1F525}", category: "streak",
    check: (player, record) => record.bestStreak >= 10 },
  { id: "unstoppable", name: "Unstoppable", description: "Best streak of 25+", icon: "\u26A1", category: "streak",
    check: (player, record) => record.bestStreak >= 25 },
  { id: "machine", name: "Machine", description: "Best streak of 50+", icon: "\u{1F916}", category: "streak",
    check: (player, record) => record.bestStreak >= 50 },

  // Dedication
  { id: "early-bird", name: "Early Bird", description: "Play on 3 different days", icon: "\u{1F305}", category: "dedication",
    check: (player, record, sessions) => {
      const days = new Set(sessions.map((s) => new Date(s.timestamp).toDateString()));
      return days.size >= 3;
    }},
  { id: "weekly-warrior", name: "Weekly Warrior", description: "Play on 7 different days", icon: "\u{1F4AA}", category: "dedication",
    check: (player, record, sessions) => {
      const days = new Set(sessions.map((s) => new Date(s.timestamp).toDateString()));
      return days.size >= 7;
    }},
  { id: "practice-makes-perfect", name: "Practice Makes Perfect", description: "1 hour total practice time", icon: "\u{23F0}", category: "dedication",
    check: (player) => player.totalPracticeMs >= 3600000 },
  { id: "time-lord", name: "Time Lord", description: "10 hours total practice time", icon: "\u{231B}", category: "dedication",
    check: (player) => player.totalPracticeMs >= 36000000 },

  // Difficulty
  { id: "hard-mode", name: "Hard Mode", description: "Complete a session on Hard", icon: "\u{1F4A5}", category: "difficulty",
    check: (player, record) => record.difficulty === "hard" },
  { id: "expert-mode", name: "Expert Mode", description: "Complete a session on Expert", icon: "\u{1F480}", category: "difficulty",
    check: (player, record) => record.difficulty === "expert" },
  { id: "expert-ace", name: "Expert Ace", description: "Score 85+ on Expert", icon: "\u{1F451}", category: "difficulty",
    check: (player, record) => record.difficulty === "expert" && record.score >= 85 },

  // Exploration
  { id: "all-rounder", name: "All-Rounder", description: "Complete a session in each mode", icon: "\u{1F30D}", category: "exploration",
    check: (player, record, sessions) => {
      const modes = new Set(sessions.map((s) => s.mode));
      return modes.has("single") && modes.has("pattern") && modes.has("phrase");
    }},
  { id: "pattern-explorer", name: "Pattern Explorer", description: "Try 5 different patterns", icon: "\u{1F50D}", category: "exploration",
    check: (player, record, sessions) => {
      const patterns = new Set(sessions.map((s) => s.patternId));
      return patterns.size >= 5;
    }},
  { id: "odd-meter-hero", name: "Odd-Meter Hero", description: "Score 85+ in an odd time signature", icon: "\u{1F3B5}", category: "exploration",
    check: (player, record) => {
      const oddMeters = ["5/4", "7/4", "5/8", "7/8"];
      return oddMeters.includes(record.timeSignature) && record.score >= 85;
    }},

  // Speed
  { id: "speed-demon", name: "Speed Demon", description: "Score 80+ at 180+ BPM", icon: "\u{1F3CE}", category: "speed",
    check: (player, record) => record.bpm >= 180 && record.score >= 80 },
  { id: "allegro", name: "Allegro", description: "Complete a session at 200+ BPM", icon: "\u{1F4A8}", category: "speed",
    check: (player, record) => record.bpm >= 200 },
];

export function checkAchievements(playerId, newRecord, allSessions) {
  const earned = loadAchievements();
  const playerAchievements = earned[playerId] || [];
  const newlyEarned = [];

  // Load player for dedication checks
  const { loadPlayers } = require_storage();
  const players = loadPlayers();
  const player = players.find((p) => p.id === playerId) || {};

  for (const def of ACHIEVEMENT_DEFS) {
    if (playerAchievements.includes(def.id)) continue;
    try {
      if (def.check(player, newRecord, allSessions)) {
        playerAchievements.push(def.id);
        newlyEarned.push(def);
        showToast(`${def.icon} ${def.name}`, def.description);
      }
    } catch {
      // skip malformed checks
    }
  }

  if (newlyEarned.length > 0) {
    earned[playerId] = playerAchievements;
    saveAchievements(earned);
  }

  return newlyEarned;
}

// Avoid circular import — inline storage access for player lookup
function require_storage() {
  return { loadPlayers: () => {
    try {
      const raw = localStorage.getItem("lbt_players");
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  }};
}

export function getEarnedAchievements(playerId) {
  const earned = loadAchievements();
  const playerIds = earned[playerId] || [];
  return ACHIEVEMENT_DEFS.filter((d) => playerIds.includes(d.id));
}

export function getAllAchievements() {
  return ACHIEVEMENT_DEFS;
}

export function getAchievementProgress(playerId) {
  const earned = loadAchievements();
  const playerIds = earned[playerId] || [];
  return {
    earned: playerIds.length,
    total: ACHIEVEMENT_DEFS.length
  };
}
