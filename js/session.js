import state from "./state.js";
import { buildEmptyStats } from "./state.js";
import { NOTE_VALUES, DENOMINATOR_TO_NOTE } from "./constants.js";
import { clampInteger, formatSigned } from "./utils.js";
import { PATTERN_LIBRARY } from "./patterns.js";
import { initAudioContext, scheduleAudio } from "./audio.js";
import { drawTimeline } from "./timeline.js";
import { getToleranceMs, updateHud, pushFeedback, renderFeedbackLog, updateStatus, refreshTheoryHint } from "./hud.js";
import { saveCompletedSession } from "./scoring.js";

let dom = null;

export function setDom(domRefs) {
  dom = domRefs;
}

export function parseTimeSignature(value) {
  const [beatsText, denominatorText] = value.split("/");
  const beatsPerBar = clampInteger(beatsText, 1, 32, 4);
  const denominator = clampInteger(denominatorText, 1, 32, 4);
  const beatUnitNote = DENOMINATOR_TO_NOTE[denominator] || "quarter";
  const beatUnitWhole = NOTE_VALUES[beatUnitNote];
  return { beatsPerBar, denominator, beatUnitNote, beatUnitWhole };
}

function getWholeDurationMs() {
  const tempoNoteWhole = NOTE_VALUES[state.settings.tempoNote] || NOTE_VALUES.quarter;
  return (60000 / state.settings.bpm) / tempoNoteWhole;
}

function getPatternDefinition(mode, patternId) {
  const patterns = PATTERN_LIBRARY[mode] || PATTERN_LIBRARY.single;
  return patterns.find((pattern) => pattern.id === patternId) || patterns[0];
}

function normalizeOffsets(entries, cycleBeats) {
  const seen = new Set();
  const normalized = [];

  for (const entry of entries) {
    const rounded = Number(entry.beatOffset.toFixed(4));
    if (rounded < 0 || rounded >= cycleBeats - 0.0001) {
      continue;
    }
    const key = rounded.toFixed(4);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    normalized.push({
      beatOffset: rounded,
      accent: Boolean(entry.accent)
    });
  }

  normalized.sort((a, b) => a.beatOffset - b.beatOffset);
  return normalized;
}

export function buildSequence() {
  const signature = parseTimeSignature(state.settings.timeSignature);
  const wholeDurationMs = getWholeDurationMs();
  const beatDurationMs = wholeDurationMs * signature.beatUnitWhole;
  const patternDef = getPatternDefinition(state.settings.mode, state.settings.patternId);
  const context = {
    beatsPerBar: signature.beatsPerBar,
    beatUnitWhole: signature.beatUnitWhole,
    noteLength: state.settings.noteLength
  };

  const patternData = patternDef.build(context);
  const bars = Math.max(1, patternData.bars || 1);
  const cycleBeats = bars * signature.beatsPerBar;
  const cycleDurationMs = cycleBeats * beatDurationMs;
  const countInMs = state.settings.countInBars * signature.beatsPerBar * beatDurationMs;
  const events = normalizeOffsets(patternData.events, cycleBeats).map((entry) => ({
    beatOffset: entry.beatOffset,
    offsetMs: entry.beatOffset * beatDurationMs,
    accent: entry.accent
  }));

  return {
    patternName: patternDef.label,
    patternDescription: patternDef.description,
    beatsPerBar: signature.beatsPerBar,
    denominator: signature.denominator,
    beatUnitNote: signature.beatUnitNote,
    beatUnitWhole: signature.beatUnitWhole,
    beatDurationMs,
    cycleDurationMs,
    countInMs,
    cycleBeats,
    bars,
    events
  };
}

function enqueueCountInEvents(sequence) {
  if (state.settings.countInBars <= 0) {
    return;
  }

  for (let bar = 0; bar < state.settings.countInBars; bar += 1) {
    for (let beat = 0; beat < sequence.beatsPerBar; beat += 1) {
      const timeMs = (bar * sequence.beatsPerBar + beat) * sequence.beatDurationMs;
      state.runtime.targetEvents.push({
        id: ++state.runtime.eventSeq,
        timeMs,
        accent: beat === 0,
        countIn: true,
        judged: false,
        quality: null,
        hitOffsetMs: null,
        audioQueued: false
      });
    }
  }
}

function scheduleTargets(nowMs) {
  if (!state.runtime.cycleTemplate.length || !state.runtime.cycleDurationMs) {
    return;
  }

  const horizonMs = nowMs + 12000;
  while (
    state.runtime.nextCycleIndex < state.runtime.maxCycles &&
    state.runtime.countInMs + state.runtime.nextCycleStartMs <= horizonMs
  ) {
    for (const templateEvent of state.runtime.cycleTemplate) {
      const timeMs = state.runtime.countInMs + state.runtime.nextCycleStartMs + templateEvent.offsetMs;
      state.runtime.targetEvents.push({
        id: ++state.runtime.eventSeq,
        timeMs,
        accent: templateEvent.accent,
        countIn: false,
        judged: false,
        quality: null,
        hitOffsetMs: null,
        audioQueued: false
      });
      state.stats.totalTargets += 1;
    }

    state.runtime.nextCycleIndex += 1;
    state.runtime.nextCycleStartMs += state.runtime.cycleDurationMs;
  }
}

function judgeMisses(nowMs) {
  const toleranceMs = getToleranceMs();
  for (const event of state.runtime.targetEvents) {
    if (event.countIn || event.judged) {
      continue;
    }
    if (nowMs > event.timeMs + toleranceMs) {
      event.judged = true;
      event.quality = "miss";
      state.stats.misses += 1;
      state.stats.currentStreak = 0;
      state.runtime.hudDirty = true;
      pushFeedback("Missed beat", "warn");
      renderFeedbackLog(dom);
    }
  }
}

function pruneHistory(nowMs) {
  if (nowMs - state.runtime.lastPruneMs < 500) {
    return;
  }
  state.runtime.lastPruneMs = nowMs;

  const keepAfterMs = nowMs - 14000;
  state.runtime.targetEvents = state.runtime.targetEvents.filter(
    (event) => event.timeMs >= keepAfterMs || (!event.countIn && !event.judged)
  );
  state.runtime.hitEvents = state.runtime.hitEvents.filter((event) => event.timeMs >= keepAfterMs);
}

function maybeCompleteSession(nowMs) {
  if (state.settings.loop || state.runtime.completeOnce) {
    return;
  }

  if (state.runtime.nextCycleIndex < state.runtime.maxCycles) {
    return;
  }

  const done = state.runtime.targetEvents.every((event) => event.countIn || event.judged);
  if (done && nowMs > state.runtime.sequenceEndMs + getToleranceMs() + 80) {
    state.runtime.completeOnce = true;
    stopSession("Completed");
  }
}

export function startSession() {
  if (state.runtime.running) {
    stopSession("Restarted");
  }

  const sequence = buildSequence();
  state.stats = buildEmptyStats();
  state.feedbackLog = [];
  renderFeedbackLog(dom);

  state.runtime.running = true;
  state.runtime.displayNowMs = 0;
  state.runtime.sessionStartPerfMs = performance.now();
  state.runtime.targetEvents = [];
  state.runtime.hitEvents = [];
  state.runtime.eventSeq = 0;
  state.runtime.nextCycleIndex = 0;
  state.runtime.nextCycleStartMs = 0;
  state.runtime.maxCycles = state.settings.loop ? Number.POSITIVE_INFINITY : 1;
  state.runtime.countInMs = sequence.countInMs;
  state.runtime.cycleDurationMs = sequence.cycleDurationMs;
  state.runtime.cycleTemplate = sequence.events;
  state.runtime.beatsPerBar = sequence.beatsPerBar;
  state.runtime.beatUnitWhole = sequence.beatUnitWhole;
  state.runtime.beatDurationMs = sequence.beatDurationMs;
  state.runtime.sequenceEndMs = sequence.countInMs + sequence.cycleDurationMs * state.runtime.maxCycles;
  state.runtime.completeOnce = false;
  state.runtime.hudDirty = true;

  enqueueCountInEvents(sequence);
  scheduleTargets(0);
  updateStatus(state.runtime.countInMs > 0 ? "Count-in" : "Running", dom);
  refreshTheoryHint(dom, sequence);

  if (state.settings.audible && state.settings.sound !== "mute") {
    initAudioContext();
  }
}

export function stopSession(reason) {
  if (!state.runtime.running && reason !== "Stopped") {
    updateStatus(reason, dom);
    return;
  }

  const wasRunning = state.runtime.running;
  state.runtime.running = false;
  state.runtime.hudDirty = true;
  updateStatus(reason || "Stopped", dom);

  if (wasRunning && (reason === "Completed" || reason === "Stopped")) {
    const judged = state.stats.inTimeHits + state.stats.offHits + state.stats.misses;
    if (judged > 0) {
      const durationMs = performance.now() - state.runtime.sessionStartPerfMs;
      saveCompletedSession(state.stats, state.settings, durationMs, dom);
    }
  }
}

export function processHit(hitTimeMs) {
  if (hitTimeMs < state.runtime.countInMs) {
    state.runtime.hitEvents.push({
      timeMs: hitTimeMs,
      offsetMs: null,
      status: "countin"
    });
    pushFeedback("Count-in tap", "warn");
    renderFeedbackLog(dom);
    return;
  }

  const toleranceMs = getToleranceMs();
  const maxWindowMs = Math.max(220, toleranceMs * 3);
  let candidate = null;

  for (const event of state.runtime.targetEvents) {
    if (event.countIn || event.judged) {
      continue;
    }
    const offsetMs = hitTimeMs - event.timeMs;
    const absOffset = Math.abs(offsetMs);
    if (absOffset > maxWindowMs) {
      continue;
    }
    if (!candidate || absOffset < candidate.absOffset) {
      candidate = { event, offsetMs, absOffset };
    }
  }

  if (!candidate) {
    state.stats.strayHits += 1;
    state.stats.currentStreak = 0;
    state.runtime.hitEvents.push({
      timeMs: hitTimeMs,
      offsetMs: null,
      status: "stray"
    });
    state.runtime.hudDirty = true;
    pushFeedback("Stray hit", "warn");
    renderFeedbackLog(dom);
    return;
  }

  const inTime = candidate.absOffset <= toleranceMs;
  candidate.event.judged = true;
  candidate.event.quality = inTime ? "hit" : "off";
  candidate.event.hitOffsetMs = candidate.offsetMs;
  state.runtime.hitEvents.push({
    timeMs: hitTimeMs,
    offsetMs: candidate.offsetMs,
    status: inTime ? "hit" : "off"
  });

  if (inTime) {
    state.stats.inTimeHits += 1;
    state.stats.currentStreak += 1;
    state.stats.bestStreak = Math.max(state.stats.bestStreak, state.stats.currentStreak);
    pushFeedback(`In-time ${formatSigned(candidate.offsetMs)} ms`, "good");
  } else {
    state.stats.offHits += 1;
    state.stats.currentStreak = 0;
    pushFeedback(`Early/Late ${formatSigned(candidate.offsetMs)} ms`, "warn");
  }

  state.stats.offsetSamples += 1;
  state.stats.offsetSumMs += candidate.offsetMs;
  state.runtime.hudDirty = true;
  renderFeedbackLog(dom);
}

export function animationLoop(frameTs) {
  const nowMs = state.runtime.running ? performance.now() - state.runtime.sessionStartPerfMs : state.runtime.displayNowMs;

  if (state.runtime.running) {
    state.runtime.displayNowMs = nowMs;
    scheduleTargets(nowMs);
    scheduleAudio(nowMs);
    judgeMisses(nowMs);
    pruneHistory(nowMs);
    maybeCompleteSession(nowMs);
    updateStatus(nowMs < state.runtime.countInMs ? "Count-in" : "Running", dom);
  }

  drawTimeline(state.runtime.displayNowMs, dom);

  if (state.runtime.hudDirty || frameTs - state.runtime.lastHudUpdateMs > 100) {
    updateHud(false, dom);
    state.runtime.lastHudUpdateMs = frameTs;
    state.runtime.hudDirty = false;
  }

  requestAnimationFrame(animationLoop);
}

export function resizeCanvas() {
  if (!dom || !dom.timelineCanvas) return;
  const rect = dom.timelineCanvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  state.runtime.dpr = dpr;
  dom.timelineCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
  dom.timelineCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
}
