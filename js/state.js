import { NOTE_VALUES } from "./constants.js";

export function buildEmptyStats() {
  return {
    totalTargets: 0,
    inTimeHits: 0,
    offHits: 0,
    misses: 0,
    strayHits: 0,
    currentStreak: 0,
    bestStreak: 0,
    offsetSamples: 0,
    offsetSumMs: 0
  };
}

const state = {
  settings: {
    mode: "single",
    patternId: "single-pulse",
    timeSignature: "4/4",
    bpm: 100,
    tempoNote: "quarter",
    noteLength: "quarter",
    difficulty: "standard",
    sound: "click",
    theme: "system",
    countInBars: 1,
    grid: true,
    showOffsets: true,
    loop: true,
    audible: true
  },
  runtime: {
    running: false,
    displayNowMs: 0,
    sessionStartPerfMs: 0,
    targetEvents: [],
    hitEvents: [],
    eventSeq: 0,
    nextCycleIndex: 0,
    nextCycleStartMs: 0,
    maxCycles: 1,
    countInMs: 0,
    cycleDurationMs: 0,
    cycleTemplate: [],
    beatsPerBar: 4,
    beatUnitWhole: NOTE_VALUES.quarter,
    beatDurationMs: 600,
    sequenceEndMs: 0,
    status: "Stopped",
    hudDirty: true,
    lastHudUpdateMs: 0,
    lastPruneMs: 0,
    completeOnce: false,
    dpr: 1,
    audioContext: null,
    noiseBuffer: null
  },
  stats: buildEmptyStats(),
  feedbackLog: []
};

export default state;
