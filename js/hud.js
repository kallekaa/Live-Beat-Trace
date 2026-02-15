import state from "./state.js";
import { NOTE_LABELS, NOTE_VALUES, DIFFICULTIES } from "./constants.js";
import { clampNumber, formatSigned } from "./utils.js";

export function getToleranceMs() {
  return DIFFICULTIES[state.settings.difficulty] || DIFFICULTIES.standard;
}

export function computeSessionScore(stats) {
  const judgedTargets = stats.inTimeHits + stats.offHits + stats.misses;
  const weighted = stats.inTimeHits * 100 + stats.offHits * 45;
  let score = judgedTargets > 0 ? (weighted / (judgedTargets * 100)) * 100 : 0;
  score -= stats.strayHits * 1.5;
  return clampNumber(score, 0, 100, 0);
}

export function updateHud(force, dom) {
  if (!force && !state.runtime.hudDirty) {
    return;
  }

  const score = computeSessionScore(state.stats);
  const avgOffset = state.stats.offsetSamples > 0 ? state.stats.offsetSumMs / state.stats.offsetSamples : 0;
  const tendency = getTendencyLabel(avgOffset, state.stats.offsetSamples);

  dom.scoreValue.textContent = String(Math.round(score));
  dom.inTimeValue.textContent = String(state.stats.inTimeHits);
  dom.offValue.textContent = String(state.stats.offHits);
  dom.missValue.textContent = String(state.stats.misses);
  dom.strayValue.textContent = String(state.stats.strayHits);
  dom.offsetValue.textContent = `${formatSigned(avgOffset)} ms`;
  dom.trendValue.textContent = tendency;
  dom.streakValue.textContent = String(state.stats.bestStreak);
}

export function getTendencyLabel(avgOffset, sampleCount) {
  if (sampleCount < 3) {
    return "Collecting...";
  }
  if (avgOffset <= -12) {
    return "Early";
  }
  if (avgOffset >= 12) {
    return "Late";
  }
  return "Balanced";
}

export function pushFeedback(text, level) {
  state.feedbackLog.unshift({ text, level });
  if (state.feedbackLog.length > 12) {
    state.feedbackLog.length = 12;
  }
}

export function renderFeedbackLog(dom) {
  dom.eventLog.innerHTML = "";
  if (!state.feedbackLog.length) {
    const item = document.createElement("li");
    item.textContent = "Start a session and press Space on each target beat.";
    dom.eventLog.appendChild(item);
    return;
  }

  for (const entry of state.feedbackLog) {
    const item = document.createElement("li");
    item.textContent = entry.text;
    item.className = entry.level === "good" ? "good" : "warn";
    dom.eventLog.appendChild(item);
  }
}

export function updateStatus(label, dom) {
  if (state.runtime.status === label) {
    return;
  }

  state.runtime.status = label;
  dom.statusBadge.textContent = label;
  dom.statusBadge.className = "badge";

  if (label === "Running") {
    dom.statusBadge.classList.add("running");
  } else if (label === "Count-in") {
    dom.statusBadge.classList.add("countin");
  } else if (label === "Completed") {
    dom.statusBadge.classList.add("completed");
  }
}

export function getWholeDurationMs() {
  const tempoNoteWhole = NOTE_VALUES[state.settings.tempoNote] || NOTE_VALUES.quarter;
  return (60000 / state.settings.bpm) / tempoNoteWhole;
}

export function refreshTheoryHint(dom, sequence) {
  const toleranceMs = getToleranceMs();
  const noteLengthName = NOTE_LABELS[state.settings.noteLength] || NOTE_LABELS.quarter;
  const beatMs = Math.round(sequence.beatDurationMs);
  const barMs = Math.round(sequence.beatDurationMs * sequence.beatsPerBar);
  const noteMs = Math.round(getWholeDurationMs() * NOTE_VALUES[state.settings.noteLength]);
  const modeLabel = state.settings.mode === "single" ? "Single Pulse" : state.settings.mode === "pattern" ? "Pattern" : "Phrase";

  dom.theoryHint.textContent =
    `${modeLabel} | ${state.settings.timeSignature} = ${sequence.beatsPerBar} ${NOTE_LABELS[sequence.beatUnitNote]} beats/bar | ` +
    `${state.settings.bpm} BPM (${NOTE_LABELS[state.settings.tempoNote]}) | beat ${beatMs} ms, bar ${barMs} ms, ` +
    `${noteLengthName} ${noteMs} ms | tolerance +/-${toleranceMs} ms`;
}
