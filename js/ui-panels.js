import { AVATAR_OPTIONS, DIFFICULTIES } from "./constants.js";
import { formatDate, formatTime, formatDuration } from "./utils.js";
import { getRank, getXPForNextLevel } from "./scoring.js";
import { createPlayer, deletePlayer, renamePlayer, getPlayers, getActivePlayer, setActivePlayer, getAvatarEmoji } from "./player.js";
import { queryLeaderboard } from "./leaderboard.js";
import { getSessionHistory, getPersonalBests, getAccuracyBreakdown, getTimingAnalysis, getPlayerSummary, drawStackedBar } from "./stats-dashboard.js";
import { getAllAchievements, getEarnedAchievements, getAchievementProgress } from "./achievements.js";
import { getDailyChallenge, getWeeklyChallenge, isChallengeCompleted } from "./challenges.js";
import { loadActivePlayerId } from "./storage.js";

let toastQueue = [];
let toastTimer = null;

// ─── Toast Notifications ───

export function showToast(title, message) {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.innerHTML = `<strong>${escapeHtml(title)}</strong><br><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add("show"));

  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, 4000);

  // Limit to 3 visible
  while (container.children.length > 3) {
    container.removeChild(container.firstChild);
  }
}

// ─── Panel Management ───

function openPanel(panelId) {
  const panel = document.getElementById(panelId);
  const backdrop = document.getElementById("panelBackdrop");
  if (!panel || !backdrop) return;
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  backdrop.hidden = false;
}

function closeAllPanels() {
  const backdrop = document.getElementById("panelBackdrop");
  if (backdrop) backdrop.hidden = true;
  document.querySelectorAll(".settings-panel.open, .game-panel.open").forEach((el) => {
    el.classList.remove("open");
    el.setAttribute("aria-hidden", "true");
  });
}

export function setupPanelEvents() {
  const backdrop = document.getElementById("panelBackdrop");
  if (backdrop) {
    backdrop.addEventListener("click", closeAllPanels);
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape") closeAllPanels();
  });
}

// ─── Player Bar ───

export function refreshPlayerBar() {
  const select = document.getElementById("playerSelect");
  const badge = document.getElementById("playerBadge");
  const levelEl = document.getElementById("playerLevel");
  if (!select) return;

  const players = getPlayers();
  const active = getActivePlayer();

  select.innerHTML = "";
  if (players.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "No players — create one";
    select.appendChild(opt);
  } else {
    for (const p of players) {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = `${getAvatarEmoji(p.avatar)} ${p.name}`;
      if (active && p.id === active.id) opt.selected = true;
      select.appendChild(opt);
    }
  }

  if (active && badge) {
    const rank = getRank(active.level);
    badge.textContent = rank.label;
    badge.style.background = rank.color;
    badge.style.color = rank.id === "silver" || rank.id === "platinum" || rank.id === "diamond" ? "#1a1a2e" : "#fff";
  } else if (badge) {
    badge.textContent = "";
    badge.style.background = "transparent";
  }

  if (active && levelEl) {
    levelEl.textContent = `Lv.${active.level}`;
  } else if (levelEl) {
    levelEl.textContent = "";
  }
}

export function bindPlayerBarEvents() {
  const select = document.getElementById("playerSelect");
  if (select) {
    select.addEventListener("change", () => {
      if (select.value) {
        setActivePlayer(select.value);
        refreshPlayerBar();
      }
    });
  }

  const manageBtn = document.getElementById("managePlayersBtn");
  if (manageBtn) {
    manageBtn.addEventListener("click", () => {
      renderPlayerManagementPanel();
      openPanel("playerPanel");
    });
  }

  const leaderboardBtn = document.getElementById("leaderboardBtn");
  if (leaderboardBtn) {
    leaderboardBtn.addEventListener("click", () => {
      renderLeaderboardPanel();
      openPanel("leaderboardPanel");
    });
  }

  const statsBtn = document.getElementById("statsBtn");
  if (statsBtn) {
    statsBtn.addEventListener("click", () => {
      renderStatsPanel();
      openPanel("statsPanel");
    });
  }

  const achievementsBtn = document.getElementById("achievementsBtn");
  if (achievementsBtn) {
    achievementsBtn.addEventListener("click", () => {
      renderAchievementsPanel();
      openPanel("achievementsPanel");
    });
  }

  const challengeBtn = document.getElementById("challengeBtn");
  if (challengeBtn) {
    challengeBtn.addEventListener("click", () => {
      renderChallengePanel();
      openPanel("challengePanel");
    });
  }
}

// ─── Player Management Panel ───

function renderPlayerManagementPanel() {
  const content = document.getElementById("playerPanelContent");
  if (!content) return;

  const players = getPlayers();
  const active = getActivePlayer();

  let html = `<div class="panel-form">
    <h3>Create New Player</h3>
    <div class="form-row">
      <input type="text" id="newPlayerName" placeholder="Player name" maxlength="20" class="panel-input">
      <select id="newPlayerAvatar" class="panel-select">
        ${AVATAR_OPTIONS.map((a) => `<option value="${a.id}">${a.emoji} ${a.id}</option>`).join("")}
      </select>
      <button id="createPlayerBtn" class="primary small">Create</button>
    </div>
  </div>
  <h3>Players</h3>
  <div class="player-list">`;

  for (const p of players) {
    const rank = getRank(p.level);
    const isActive = active && p.id === active.id;
    html += `<div class="player-item ${isActive ? "active" : ""}">
      <span class="player-avatar">${getAvatarEmoji(p.avatar)}</span>
      <span class="player-name">${escapeHtml(p.name)}</span>
      <span class="rank-badge small" style="background:${rank.color}">${rank.label}</span>
      <span class="player-level">Lv.${p.level}</span>
      <span class="player-xp">${p.totalXP} XP</span>
      <span class="player-games">${p.gamesPlayed} games</span>
      <button class="ghost small delete-player-btn" data-id="${p.id}">Delete</button>
    </div>`;
  }

  html += `</div>`;
  content.innerHTML = html;

  // Bind create
  const createBtn = document.getElementById("createPlayerBtn");
  if (createBtn) {
    createBtn.addEventListener("click", () => {
      const name = document.getElementById("newPlayerName").value;
      const avatar = document.getElementById("newPlayerAvatar").value;
      const player = createPlayer(name, avatar);
      if (player) {
        setActivePlayer(player.id);
        refreshPlayerBar();
        renderPlayerManagementPanel();
      }
    });
  }

  // Bind delete
  content.querySelectorAll(".delete-player-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      if (confirm("Delete this player and all their data?")) {
        deletePlayer(id);
        refreshPlayerBar();
        renderPlayerManagementPanel();
      }
    });
  });
}

// ─── Session Complete Modal ───

export function showSessionCompleteModal(record, player, leveledUp, isPersonalBest, newAchievements, dom) {
  const modal = document.getElementById("sessionCompleteModal");
  if (!modal) return;

  const rank = getRank(player.level);
  const nextLevelXP = getXPForNextLevel(player.level);
  const progressPct = nextLevelXP ? Math.min(100, Math.round((player.totalXP / nextLevelXP) * 100)) : 100;

  let html = `<div class="session-complete-content">
    <h2>${record.score >= 90 ? "Excellent!" : record.score >= 70 ? "Good job!" : "Keep practicing!"}</h2>
    <div class="score-display big">${Math.round(record.score)}</div>
    <div class="session-details">
      <span>Streak: ${record.bestStreak}</span>
      <span>Accuracy: ${record.totalTargets > 0 ? Math.round((record.inTimeHits / record.totalTargets) * 100) : 0}%</span>
      <span>Offset: ${record.avgOffsetMs > 0 ? "+" : ""}${record.avgOffsetMs} ms</span>
    </div>
    <div class="xp-earned">+${record.xpEarned} XP</div>`;

  if (leveledUp) {
    html += `<div class="level-up">Level Up! Lv.${player.level} <span class="rank-badge" style="background:${rank.color}">${rank.label}</span></div>`;
  }

  html += `<div class="xp-bar-wrap">
      <div class="xp-bar" style="width:${progressPct}%"></div>
      <span class="xp-bar-label">Lv.${player.level} ${nextLevelXP ? `(${player.totalXP}/${nextLevelXP} XP)` : "MAX"}</span>
    </div>`;

  if (isPersonalBest) {
    html += `<div class="personal-best-badge">New Personal Best!</div>`;
  }

  if (newAchievements.length > 0) {
    html += `<div class="new-achievements"><h3>Achievements Unlocked</h3>`;
    for (const a of newAchievements) {
      html += `<div class="achievement-item">${a.icon} <strong>${escapeHtml(a.name)}</strong> — ${escapeHtml(a.description)}</div>`;
    }
    html += `</div>`;
  }

  html += `<button id="sessionCompleteClose" class="primary">Continue</button></div>`;

  modal.innerHTML = html;
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.getElementById("panelBackdrop").hidden = false;

  document.getElementById("sessionCompleteClose").addEventListener("click", () => {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    document.getElementById("panelBackdrop").hidden = true;
    refreshPlayerBar();
  });
}

// ─── Leaderboard Panel ───

function renderLeaderboardPanel() {
  const content = document.getElementById("leaderboardPanelContent");
  if (!content) return;

  const activeId = loadActivePlayerId();

  let html = `<div class="leaderboard-filters">
    <select id="lbModeFilter" class="panel-select"><option value="">All Modes</option><option value="single">Single</option><option value="pattern">Pattern</option><option value="phrase">Phrase</option></select>
    <select id="lbDifficultyFilter" class="panel-select"><option value="">All Difficulties</option>${Object.keys(DIFFICULTIES).map((d) => `<option value="${d}">${d}</option>`).join("")}</select>
    <select id="lbSortBy" class="panel-select"><option value="score">Score</option><option value="bestStreak">Streak</option><option value="accuracy">Accuracy</option></select>
  </div>
  <div id="leaderboardTable"></div>`;

  content.innerHTML = html;

  function refresh() {
    const mode = document.getElementById("lbModeFilter").value || undefined;
    const difficulty = document.getElementById("lbDifficultyFilter").value || undefined;
    const sortBy = document.getElementById("lbSortBy").value;
    const entries = queryLeaderboard({ mode, difficulty, sortBy });

    const table = document.getElementById("leaderboardTable");
    if (entries.length === 0) {
      table.innerHTML = `<p class="empty-state">No entries yet. Play some sessions!</p>`;
      return;
    }

    let rows = `<div class="lb-header"><span class="lb-rank">#</span><span class="lb-player">Player</span><span class="lb-score">Score</span><span class="lb-streak">Streak</span><span class="lb-acc">Acc%</span><span class="lb-diff">Diff</span></div>`;
    for (const e of entries) {
      const isMe = e.playerId === activeId;
      rows += `<div class="lb-row ${isMe ? "lb-me" : ""}">
        <span class="lb-rank">${e.rank}</span>
        <span class="lb-player">${getAvatarEmoji(e.playerAvatar)} ${escapeHtml(e.playerName)} <span class="rank-badge tiny" style="background:${getRank(e.playerLevel).color}">${e.playerLevel}</span></span>
        <span class="lb-score">${Math.round(e.score)}</span>
        <span class="lb-streak">${e.bestStreak}</span>
        <span class="lb-acc">${e.accuracy}%</span>
        <span class="lb-diff">${e.difficulty}</span>
      </div>`;
    }
    table.innerHTML = rows;
  }

  refresh();
  document.getElementById("lbModeFilter").addEventListener("change", refresh);
  document.getElementById("lbDifficultyFilter").addEventListener("change", refresh);
  document.getElementById("lbSortBy").addEventListener("change", refresh);
}

// ─── Stats Panel ───

function renderStatsPanel() {
  const content = document.getElementById("statsPanelContent");
  if (!content) return;

  const player = getActivePlayer();
  if (!player) {
    content.innerHTML = `<p class="empty-state">Select a player to view stats.</p>`;
    return;
  }

  const summary = getPlayerSummary(player.id);
  const bests = getPersonalBests(player.id);
  const accuracy = getAccuracyBreakdown(player.id);
  const timing = getTimingAnalysis(player.id);
  const history = getSessionHistory(player.id, { limit: 20 });

  let html = `<div class="stats-tabs">
    <button class="stats-tab active" data-tab="overview">Overview</button>
    <button class="stats-tab" data-tab="bests">Personal Bests</button>
    <button class="stats-tab" data-tab="history">History</button>
  </div>`;

  // Overview tab
  html += `<div class="stats-tab-content active" id="tab-overview">`;
  if (summary) {
    html += `<div class="stats-overview-grid">
      <div class="stat-card"><p class="stat-label">Total Sessions</p><p class="stat-value">${summary.totalSessions}</p></div>
      <div class="stat-card"><p class="stat-label">Avg Score</p><p class="stat-value">${summary.avgScore}</p></div>
      <div class="stat-card"><p class="stat-label">Best Score</p><p class="stat-value">${summary.bestScore}</p></div>
      <div class="stat-card"><p class="stat-label">Best Streak</p><p class="stat-value">${summary.bestStreak}</p></div>
      <div class="stat-card"><p class="stat-label">Practice Time</p><p class="stat-value">${formatDuration(summary.totalPracticeMs)}</p></div>
      <div class="stat-card"><p class="stat-label">Patterns Tried</p><p class="stat-value">${summary.uniquePatterns}</p></div>
    </div>`;

    if (accuracy) {
      html += `<h3>Accuracy Breakdown</h3><canvas id="accuracyChart" class="chart-canvas" height="80"></canvas>`;
    }

    if (timing) {
      html += `<h3>Timing Analysis</h3>
        <div class="timing-stats">
          <span>Avg Offset: ${timing.avgOffset > 0 ? "+" : ""}${timing.avgOffset} ms</span>
          <span>Early: ${timing.tendencyDistribution.early}%</span>
          <span>Balanced: ${timing.tendencyDistribution.balanced}%</span>
          <span>Late: ${timing.tendencyDistribution.late}%</span>
        </div>`;
    }
  } else {
    html += `<p class="empty-state">No sessions yet. Start playing!</p>`;
  }
  html += `</div>`;

  // Personal Bests tab
  html += `<div class="stats-tab-content" id="tab-bests">`;
  if (bests.length > 0) {
    html += `<div class="bests-list">
      <div class="bests-header"><span>Pattern</span><span>Difficulty</span><span>Score</span><span>Streak</span><span>Date</span></div>`;
    for (const b of bests) {
      html += `<div class="bests-row">
        <span>${escapeHtml(b.patternLabel || b.patternId)}</span>
        <span>${b.difficulty}</span>
        <span>${Math.round(b.score)}</span>
        <span>${b.bestStreak}</span>
        <span>${formatDate(b.timestamp)}</span>
      </div>`;
    }
    html += `</div>`;
  } else {
    html += `<p class="empty-state">No personal bests yet.</p>`;
  }
  html += `</div>`;

  // History tab
  html += `<div class="stats-tab-content" id="tab-history">`;
  if (history.length > 0) {
    html += `<div class="history-list">
      <div class="history-header"><span>Date</span><span>Pattern</span><span>Diff</span><span>Score</span><span>Streak</span><span>XP</span></div>`;
    for (const h of history) {
      html += `<div class="history-row">
        <span>${formatDate(h.timestamp)} ${formatTime(h.timestamp)}</span>
        <span>${escapeHtml(h.patternLabel || h.patternId)}</span>
        <span>${h.difficulty}</span>
        <span>${Math.round(h.score)}</span>
        <span>${h.bestStreak}</span>
        <span>+${h.xpEarned}</span>
      </div>`;
    }
    html += `</div>`;
  } else {
    html += `<p class="empty-state">No session history yet.</p>`;
  }
  html += `</div>`;

  content.innerHTML = html;

  // Tab switching
  content.querySelectorAll(".stats-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      content.querySelectorAll(".stats-tab").forEach((t) => t.classList.remove("active"));
      content.querySelectorAll(".stats-tab-content").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      const target = document.getElementById(`tab-${tab.dataset.tab}`);
      if (target) target.classList.add("active");
    });
  });

  // Draw charts after render
  requestAnimationFrame(() => {
    if (accuracy) {
      const canvas = document.getElementById("accuracyChart");
      if (canvas) {
        drawStackedBar(canvas, [
          { label: "In-Time", value: accuracy.inTime.count, pct: accuracy.inTime.pct, color: "rgba(52, 211, 124, 0.85)" },
          { label: "Early/Late", value: accuracy.offTime.count, pct: accuracy.offTime.pct, color: "rgba(255, 176, 84, 0.85)" },
          { label: "Misses", value: accuracy.misses.count, pct: accuracy.misses.pct, color: "rgba(255, 95, 95, 0.85)" },
          { label: "Stray", value: accuracy.stray.count, pct: accuracy.stray.pct, color: "rgba(142, 195, 224, 0.85)" }
        ]);
      }
    }
  });
}

// ─── Achievements Panel ───

function renderAchievementsPanel() {
  const content = document.getElementById("achievementsPanelContent");
  if (!content) return;

  const player = getActivePlayer();
  if (!player) {
    content.innerHTML = `<p class="empty-state">Select a player to view achievements.</p>`;
    return;
  }

  const all = getAllAchievements();
  const earned = getEarnedAchievements(player.id);
  const earnedIds = new Set(earned.map((a) => a.id));
  const progress = getAchievementProgress(player.id);

  let html = `<div class="achievements-progress">${progress.earned} / ${progress.total} unlocked</div>
    <div class="achievements-grid">`;

  for (const a of all) {
    const isEarned = earnedIds.has(a.id);
    html += `<div class="achievement-card ${isEarned ? "earned" : "locked"}">
      <span class="achievement-icon">${isEarned ? a.icon : "?"}</span>
      <strong>${isEarned ? escapeHtml(a.name) : "???"}</strong>
      <span>${isEarned ? escapeHtml(a.description) : "Keep playing to unlock"}</span>
    </div>`;
  }

  html += `</div>`;
  content.innerHTML = html;
}

// ─── Challenge Panel ───

function renderChallengePanel() {
  const content = document.getElementById("challengePanelContent");
  if (!content) return;

  const player = getActivePlayer();
  if (!player) {
    content.innerHTML = `<p class="empty-state">Select a player to view challenges.</p>`;
    return;
  }

  const daily = getDailyChallenge();
  const weekly = getWeeklyChallenge();
  const dailyDone = isChallengeCompleted(player.id, daily.id);
  const weeklyDone = isChallengeCompleted(player.id, weekly.id);

  let html = `<div class="challenge-card ${dailyDone ? "completed" : ""}">
      <h3>Daily Challenge</h3>
      <div class="challenge-title">${escapeHtml(daily.title)}</div>
      <div class="challenge-desc">${escapeHtml(daily.description)}</div>
      <div class="challenge-reward">+${daily.xpReward} XP</div>
      <div class="challenge-status">${dailyDone ? "Completed!" : "In Progress"}</div>
    </div>
    <div class="challenge-card ${weeklyDone ? "completed" : ""}">
      <h3>Weekly Challenge</h3>
      <div class="challenge-title">${escapeHtml(weekly.title)}</div>
      <div class="challenge-desc">${escapeHtml(weekly.description)}</div>
      <div class="challenge-reward">+${weekly.xpReward} XP</div>
      <div class="challenge-status">${weeklyDone ? "Completed!" : "In Progress"}</div>
    </div>`;

  content.innerHTML = html;
}

// ─── Utility ───

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
