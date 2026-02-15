import { loadSessions } from "./storage.js";
import { formatDate, formatDuration } from "./utils.js";

export function getSessionHistory(playerId, { limit = 50, mode, patternId, difficulty } = {}) {
  let sessions = loadSessions().filter((s) => s.playerId === playerId);
  if (mode) sessions = sessions.filter((s) => s.mode === mode);
  if (patternId) sessions = sessions.filter((s) => s.patternId === patternId);
  if (difficulty) sessions = sessions.filter((s) => s.difficulty === difficulty);
  sessions.sort((a, b) => b.timestamp - a.timestamp);
  return sessions.slice(0, limit);
}

export function getPersonalBests(playerId) {
  const sessions = loadSessions().filter((s) => s.playerId === playerId);
  const bests = new Map();

  for (const session of sessions) {
    const key = `${session.patternId}__${session.difficulty}`;
    const existing = bests.get(key);
    if (!existing || session.score > existing.score) {
      bests.set(key, session);
    }
  }

  return Array.from(bests.values()).sort((a, b) => b.score - a.score);
}

export function getProgressData(playerId, patternId, difficulty) {
  const sessions = loadSessions()
    .filter((s) => s.playerId === playerId && s.patternId === patternId && s.difficulty === difficulty)
    .sort((a, b) => a.timestamp - b.timestamp);

  return sessions.map((s) => ({
    timestamp: s.timestamp,
    score: s.score,
    bestStreak: s.bestStreak,
    avgOffsetMs: s.avgOffsetMs
  }));
}

export function getAccuracyBreakdown(playerId, { mode, patternId, difficulty } = {}) {
  let sessions = loadSessions().filter((s) => s.playerId === playerId);
  if (mode) sessions = sessions.filter((s) => s.mode === mode);
  if (patternId) sessions = sessions.filter((s) => s.patternId === patternId);
  if (difficulty) sessions = sessions.filter((s) => s.difficulty === difficulty);

  const totals = { inTimeHits: 0, offHits: 0, misses: 0, strayHits: 0, totalTargets: 0 };
  for (const s of sessions) {
    totals.inTimeHits += s.inTimeHits;
    totals.offHits += s.offHits;
    totals.misses += s.misses;
    totals.strayHits += s.strayHits;
    totals.totalTargets += s.totalTargets;
  }

  const total = totals.inTimeHits + totals.offHits + totals.misses + totals.strayHits;
  if (total === 0) return null;

  return {
    inTime: { count: totals.inTimeHits, pct: Math.round((totals.inTimeHits / total) * 100) },
    offTime: { count: totals.offHits, pct: Math.round((totals.offHits / total) * 100) },
    misses: { count: totals.misses, pct: Math.round((totals.misses / total) * 100) },
    stray: { count: totals.strayHits, pct: Math.round((totals.strayHits / total) * 100) },
    totalActions: total
  };
}

export function getTimingAnalysis(playerId) {
  const sessions = loadSessions().filter((s) => s.playerId === playerId);
  if (sessions.length === 0) return null;

  let earlyCount = 0, balancedCount = 0, lateCount = 0;
  const offsets = [];

  for (const s of sessions) {
    offsets.push(s.avgOffsetMs);
    if (s.timingTendency === "Early") earlyCount++;
    else if (s.timingTendency === "Late") lateCount++;
    else balancedCount++;
  }

  const avgOffset = offsets.reduce((a, b) => a + b, 0) / offsets.length;

  return {
    avgOffset: Math.round(avgOffset * 10) / 10,
    tendencyDistribution: {
      early: Math.round((earlyCount / sessions.length) * 100),
      balanced: Math.round((balancedCount / sessions.length) * 100),
      late: Math.round((lateCount / sessions.length) * 100)
    },
    sessionCount: sessions.length
  };
}

export function getPlayerSummary(playerId) {
  const sessions = loadSessions().filter((s) => s.playerId === playerId);
  if (sessions.length === 0) return null;

  const scores = sessions.map((s) => s.score);
  const streaks = sessions.map((s) => s.bestStreak);

  return {
    totalSessions: sessions.length,
    avgScore: Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10,
    bestScore: Math.max(...scores),
    bestStreak: Math.max(...streaks),
    totalPracticeMs: sessions.reduce((a, s) => a + s.durationMs, 0),
    uniquePatterns: new Set(sessions.map((s) => s.patternId)).size,
    uniqueDifficulties: new Set(sessions.map((s) => s.difficulty)).size
  };
}

export function comparePlayersHead2Head(playerIdA, playerIdB) {
  const summaryA = getPlayerSummary(playerIdA);
  const summaryB = getPlayerSummary(playerIdB);
  if (!summaryA || !summaryB) return null;

  return {
    playerA: summaryA,
    playerB: summaryB,
    comparison: {
      scoreWinner: summaryA.avgScore >= summaryB.avgScore ? "A" : "B",
      streakWinner: summaryA.bestStreak >= summaryB.bestStreak ? "A" : "B",
      bestScoreWinner: summaryA.bestScore >= summaryB.bestScore ? "A" : "B",
      dedicationWinner: summaryA.totalSessions >= summaryB.totalSessions ? "A" : "B"
    }
  };
}

// Canvas chart drawing utilities
export function drawLineChart(canvas, dataPoints, options = {}) {
  const ctx = canvas.getContext("2d");
  if (!ctx || dataPoints.length === 0) return;

  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const w = rect.width;
  const h = rect.height;
  const pad = { top: 20, right: 15, bottom: 30, left: 40 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const values = dataPoints.map((d) => d.value);
  const minVal = options.minY !== undefined ? options.minY : Math.min(...values);
  const maxVal = options.maxY !== undefined ? options.maxY : Math.max(...values);
  const range = maxVal - minVal || 1;

  // Background
  ctx.fillStyle = "rgba(20, 30, 40, 0.6)";
  ctx.fillRect(0, 0, w, h);

  // Grid lines
  ctx.strokeStyle = "rgba(150, 180, 200, 0.15)";
  ctx.lineWidth = 0.5;
  for (let i = 0; i <= 4; i++) {
    const y = pad.top + (plotH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();

    ctx.fillStyle = "rgba(200, 220, 230, 0.6)";
    ctx.font = "10px 'IBM Plex Mono', monospace";
    ctx.textAlign = "right";
    const label = Math.round(maxVal - (range * i) / 4);
    ctx.fillText(String(label), pad.left - 5, y + 4);
  }

  // Data line
  ctx.strokeStyle = options.lineColor || "rgba(52, 211, 124, 0.9)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  dataPoints.forEach((point, i) => {
    const x = pad.left + (plotW * i) / Math.max(1, dataPoints.length - 1);
    const y = pad.top + plotH - ((point.value - minVal) / range) * plotH;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Data points
  ctx.fillStyle = options.lineColor || "rgba(52, 211, 124, 0.9)";
  dataPoints.forEach((point, i) => {
    const x = pad.left + (plotW * i) / Math.max(1, dataPoints.length - 1);
    const y = pad.top + plotH - ((point.value - minVal) / range) * plotH;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  });
}

export function drawStackedBar(canvas, segments) {
  const ctx = canvas.getContext("2d");
  if (!ctx || segments.length === 0) return;

  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const w = rect.width;
  const h = rect.height;
  const barH = 30;
  const barY = (h - barH) / 2;
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  if (total === 0) return;

  let x = 10;
  const barW = w - 20;

  for (const seg of segments) {
    const segW = (seg.value / total) * barW;
    ctx.fillStyle = seg.color;
    ctx.fillRect(x, barY, segW, barH);

    if (segW > 30) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      ctx.font = "11px 'IBM Plex Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${seg.pct}%`, x + segW / 2, barY + barH / 2 + 4);
    }

    x += segW;
  }

  // Labels below
  x = 10;
  ctx.font = "10px 'IBM Plex Mono', monospace";
  for (const seg of segments) {
    ctx.fillStyle = seg.color;
    ctx.fillRect(x, barY + barH + 10, 10, 10);
    ctx.fillStyle = "rgba(200, 220, 230, 0.8)";
    ctx.textAlign = "left";
    ctx.fillText(seg.label, x + 14, barY + barH + 19);
    x += 90;
  }
}
