
(function () {
  "use strict";

  const NOTE_VALUES = Object.freeze({
    whole: 1,
    half: 0.5,
    quarter: 0.25,
    eighth: 0.125,
    sixteenth: 0.0625
  });

  const NOTE_LABELS = Object.freeze({
    whole: "whole note",
    half: "half note",
    quarter: "quarter note",
    eighth: "eighth note",
    sixteenth: "sixteenth note"
  });

  const DIFFICULTIES = Object.freeze({
    easy: 120,
    standard: 80,
    hard: 50,
    expert: 25
  });

  const TIME_SIGNATURES = Object.freeze([
    "3/4",
    "4/4",
    "5/4",
    "7/4",
    "5/8",
    "7/8"
  ]);

  const DENOMINATOR_TO_NOTE = Object.freeze({
    1: "whole",
    2: "half",
    4: "quarter",
    8: "eighth",
    16: "sixteenth"
  });

  const PATTERN_LIBRARY = Object.freeze({
    single: [
      {
        id: "single-pulse",
        label: "Pulse from selected note length",
        description: "Steady pulse using the selected practice note length.",
        build: buildSinglePulse
      }
    ],
    pattern: [
      {
        id: "basic-selected",
        label: "Basic: Selected note value",
        description: "Repeats the selected practice note value.",
        build: buildBasicSelected
      },
      {
        id: "basic-eighth-drive",
        label: "Basic: Eighth-note drive",
        description: "Constant eighth-note stream.",
        build: buildBasicEighthDrive
      },
      {
        id: "basic-sixteenth-grid",
        label: "Basic: Sixteenth-note grid",
        description: "Dense sixteenth-note subdivision training.",
        build: buildBasicSixteenthGrid
      },
      {
        id: "mixed-durations",
        label: "Mixed Durations",
        description: "Alternates quarter/eighth/dotted values inside a bar.",
        build: buildMixedDurations
      },
      {
        id: "syncopated-push",
        label: "Syncopated Push",
        description: "Off-beat accents that push against the downbeat.",
        build: buildSyncopatedPush
      },
      {
        id: "syncopated-tresillo",
        label: "Syncopated Tresillo",
        description: "Tresillo-like spacing mapped to the current meter.",
        build: buildTresilloMapped
      }
    ],
    phrase: [
      {
        id: "phrase-call-response",
        label: "Phrase: Call & Response (2 bars)",
        description: "Two-bar phrase with clear rests between gestures.",
        build: buildPhraseCallResponse
      },
      {
        id: "phrase-odd-meter-walk",
        label: "Phrase: Odd-Meter Walk (3 bars)",
        description: "Three-bar phrase designed for asymmetrical meters.",
        build: buildPhraseOddMeterWalk
      },
      {
        id: "phrase-syncopated-arc",
        label: "Phrase: Syncopated Arc (2 bars)",
        description: "Two-bar phrase with anticipations and delayed hits.",
        build: buildPhraseSyncopatedArc
      }
    ]
  });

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

  const dom = {};

  window.addEventListener("DOMContentLoaded", init);

  const SETTINGS_STORAGE_KEY = "lbt-settings";

  const VALID_SETTINGS = Object.freeze({
    mode: Object.keys(PATTERN_LIBRARY),
    timeSignature: TIME_SIGNATURES,
    tempoNote: Object.keys(NOTE_VALUES),
    noteLength: Object.keys(NOTE_VALUES),
    difficulty: Object.keys(DIFFICULTIES),
    sound: ["click", "woodblock", "snare", "mute"],
    theme: ["system", "light", "dark"]
  });

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(state.settings));
    } catch (_) {
      /* localStorage may be unavailable (private browsing, quota exceeded) */
    }
  }

  function loadSettings() {
    let saved;
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return;
      saved = JSON.parse(raw);
    } catch (_) {
      return;
    }
    if (!saved || typeof saved !== "object") return;

    for (const key of Object.keys(state.settings)) {
      if (!(key in saved)) continue;
      const value = saved[key];

      if (key in VALID_SETTINGS) {
        if (VALID_SETTINGS[key].includes(value)) {
          state.settings[key] = value;
        }
      } else if (key === "bpm") {
        state.settings.bpm = clampInteger(value, 40, 240, state.settings.bpm);
      } else if (key === "countInBars") {
        state.settings.countInBars = clampInteger(value, 0, 8, state.settings.countInBars);
      } else if (typeof state.settings[key] === "boolean" && typeof value === "boolean") {
        state.settings[key] = value;
      }
    }

    // Validate patternId against the loaded mode
    const patterns = PATTERN_LIBRARY[state.settings.mode] || PATTERN_LIBRARY.single;
    if (!patterns.some((p) => p.id === state.settings.patternId)) {
      state.settings.patternId = patterns[0].id;
    }
  }

  function init() {
    cacheDom();
    loadSettings();
    populateTimeSignatures();
    populatePatternOptions();
    syncControlsFromState();
    bindEvents();
    applyTheme();
    resizeCanvas();
    refreshTheoryHint();
    renderFeedbackLog();
    updateHud(true);
    requestAnimationFrame(animationLoop);
  }

  function cacheDom() {
    dom.modeSelect = document.getElementById("modeSelect");
    dom.patternSelect = document.getElementById("patternSelect");
    dom.timeSignatureSelect = document.getElementById("timeSignatureSelect");
    dom.tempoSlider = document.getElementById("tempoSlider");
    dom.tempoInput = document.getElementById("tempoInput");
    dom.tempoNoteSelect = document.getElementById("tempoNoteSelect");
    dom.noteLengthSelect = document.getElementById("noteLengthSelect");
    dom.loopToggle = document.getElementById("loopToggle");
    dom.audibleToggle = document.getElementById("audibleToggle");
    dom.startButton = document.getElementById("startButton");
    dom.stopButton = document.getElementById("stopButton");
    dom.settingsToggle = document.getElementById("settingsToggle");
    dom.settingsPanel = document.getElementById("settingsPanel");
    dom.panelBackdrop = document.getElementById("panelBackdrop");
    dom.settingsClose = document.getElementById("settingsClose");
    dom.themeSelect = document.getElementById("themeSelect");
    dom.difficultySelect = document.getElementById("difficultySelect");
    dom.soundSelect = document.getElementById("soundSelect");
    dom.countInSelect = document.getElementById("countInSelect");
    dom.gridToggle = document.getElementById("gridToggle");
    dom.offsetToggle = document.getElementById("offsetToggle");
    dom.timelineCanvas = document.getElementById("timelineCanvas");
    dom.statusBadge = document.getElementById("statusBadge");
    dom.theoryHint = document.getElementById("theoryHint");
    dom.eventLog = document.getElementById("eventLog");
    dom.scoreValue = document.getElementById("scoreValue");
    dom.inTimeValue = document.getElementById("inTimeValue");
    dom.offValue = document.getElementById("offValue");
    dom.missValue = document.getElementById("missValue");
    dom.strayValue = document.getElementById("strayValue");
    dom.offsetValue = document.getElementById("offsetValue");
    dom.trendValue = document.getElementById("trendValue");
    dom.streakValue = document.getElementById("streakValue");
  }

  function populateTimeSignatures() {
    dom.timeSignatureSelect.replaceChildren();
    for (const signature of TIME_SIGNATURES) {
      const option = document.createElement("option");
      option.value = signature;
      option.textContent = signature;
      dom.timeSignatureSelect.appendChild(option);
    }
  }

  function populatePatternOptions() {
    const mode = state.settings.mode;
    const patterns = PATTERN_LIBRARY[mode] || PATTERN_LIBRARY.single;
    const previous = state.settings.patternId;
    dom.patternSelect.replaceChildren();

    for (const pattern of patterns) {
      const option = document.createElement("option");
      option.value = pattern.id;
      option.textContent = pattern.label;
      option.title = pattern.description;
      dom.patternSelect.appendChild(option);
    }

    const selected = patterns.some((pattern) => pattern.id === previous)
      ? previous
      : patterns[0].id;
    state.settings.patternId = selected;
    dom.patternSelect.value = selected;
  }

  function syncControlsFromState() {
    dom.modeSelect.value = state.settings.mode;
    dom.patternSelect.value = state.settings.patternId;
    dom.timeSignatureSelect.value = state.settings.timeSignature;
    dom.tempoSlider.value = String(state.settings.bpm);
    dom.tempoInput.value = String(state.settings.bpm);
    dom.tempoNoteSelect.value = state.settings.tempoNote;
    dom.noteLengthSelect.value = state.settings.noteLength;
    dom.loopToggle.checked = state.settings.loop;
    dom.audibleToggle.checked = state.settings.audible;
    dom.themeSelect.value = state.settings.theme;
    dom.difficultySelect.value = state.settings.difficulty;
    dom.soundSelect.value = state.settings.sound;
    dom.countInSelect.value = String(state.settings.countInBars);
    dom.gridToggle.checked = state.settings.grid;
    dom.offsetToggle.checked = state.settings.showOffsets;
  }

  function bindEvents() {
    dom.modeSelect.addEventListener("change", () => {
      state.settings.mode = dom.modeSelect.value;
      populatePatternOptions();
      refreshTheoryHint();
      saveSettings();
    });

    dom.patternSelect.addEventListener("change", () => {
      state.settings.patternId = dom.patternSelect.value;
      refreshTheoryHint();
      saveSettings();
    });

    dom.timeSignatureSelect.addEventListener("change", onSettingChange);
    dom.tempoNoteSelect.addEventListener("change", onSettingChange);
    dom.noteLengthSelect.addEventListener("change", onSettingChange);
    dom.loopToggle.addEventListener("change", onSettingChange);
    dom.audibleToggle.addEventListener("change", onSettingChange);
    dom.themeSelect.addEventListener("change", onSettingChange);
    dom.difficultySelect.addEventListener("change", onSettingChange);
    dom.soundSelect.addEventListener("change", onSettingChange);
    dom.countInSelect.addEventListener("change", onSettingChange);
    dom.gridToggle.addEventListener("change", onSettingChange);
    dom.offsetToggle.addEventListener("change", onSettingChange);

    dom.tempoSlider.addEventListener("input", () => {
      dom.tempoInput.value = dom.tempoSlider.value;
      onSettingChange();
    });

    dom.tempoInput.addEventListener("input", () => {
      const clamped = clampInteger(dom.tempoInput.value, 40, 240, state.settings.bpm);
      dom.tempoInput.value = String(clamped);
      dom.tempoSlider.value = String(clamped);
      onSettingChange();
    });

    dom.startButton.addEventListener("click", () => {
      readControlsToState();
      startSession();
    });

    dom.stopButton.addEventListener("click", () => stopSession("Stopped"));

    dom.settingsToggle.addEventListener("click", openSettings);
    dom.settingsClose.addEventListener("click", closeSettings);
    dom.panelBackdrop.addEventListener("click", closeSettings);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", resizeCanvas);
  }

  function onSettingChange() {
    readControlsToState();
    applyTheme();
    refreshTheoryHint();
    state.runtime.hudDirty = true;
    saveSettings();
  }

  function readControlsToState() {
    state.settings.mode = dom.modeSelect.value;
    state.settings.patternId = dom.patternSelect.value;
    state.settings.timeSignature = dom.timeSignatureSelect.value;
    state.settings.bpm = clampInteger(dom.tempoInput.value, 40, 240, state.settings.bpm);
    state.settings.tempoNote = dom.tempoNoteSelect.value;
    state.settings.noteLength = dom.noteLengthSelect.value;
    state.settings.loop = dom.loopToggle.checked;
    state.settings.audible = dom.audibleToggle.checked;
    state.settings.theme = dom.themeSelect.value;
    state.settings.difficulty = dom.difficultySelect.value;
    state.settings.sound = dom.soundSelect.value;
    state.settings.countInBars = clampInteger(dom.countInSelect.value, 0, 8, 1);
    state.settings.grid = dom.gridToggle.checked;
    state.settings.showOffsets = dom.offsetToggle.checked;
    dom.tempoInput.value = String(state.settings.bpm);
    dom.tempoSlider.value = String(state.settings.bpm);
  }

  function applyTheme() {
    document.body.dataset.theme = state.settings.theme;
  }

  function openSettings() {
    dom.settingsPanel.classList.add("open");
    dom.settingsPanel.setAttribute("aria-hidden", "false");
    dom.panelBackdrop.hidden = false;
  }

  function closeSettings() {
    dom.settingsPanel.classList.remove("open");
    dom.settingsPanel.setAttribute("aria-hidden", "true");
    dom.panelBackdrop.hidden = true;
  }

  function parseTimeSignature(value) {
    if (typeof value !== "string" || !/^\d+\/\d+$/.test(value)) {
      return { beatsPerBar: 4, denominator: 4, beatUnitNote: "quarter", beatUnitWhole: NOTE_VALUES.quarter };
    }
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

  function noteLengthToBeats(noteKey, beatUnitWhole) {
    const noteWhole = NOTE_VALUES[noteKey] || NOTE_VALUES.quarter;
    return noteWhole / beatUnitWhole;
  }

  function getToleranceMs() {
    return DIFFICULTIES[state.settings.difficulty] || DIFFICULTIES.standard;
  }

  function getPatternDefinition(mode, patternId) {
    const patterns = PATTERN_LIBRARY[mode] || PATTERN_LIBRARY.single;
    return patterns.find((pattern) => pattern.id === patternId) || patterns[0];
  }

  function buildSequence() {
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

  function buildSinglePulse(context) {
    const bars = 4;
    const totalBeats = context.beatsPerBar * bars;
    const step = Math.max(0.125, noteLengthToBeats(context.noteLength, context.beatUnitWhole));
    const events = [];

    for (let beat = 0; beat < totalBeats - 0.0001; beat += step) {
      events.push({
        beatOffset: beat,
        accent: isDownbeat(beat, context.beatsPerBar)
      });
    }

    return { bars, events };
  }

  function buildBasicSelected(context) {
    const step = Math.max(0.125, noteLengthToBeats(context.noteLength, context.beatUnitWhole));
    const bars = Math.max(1, Math.ceil(step / context.beatsPerBar));
    const totalBeats = context.beatsPerBar * bars;
    const events = [];

    for (let beat = 0; beat < totalBeats - 0.0001; beat += step) {
      events.push({
        beatOffset: beat,
        accent: isDownbeat(beat, context.beatsPerBar)
      });
    }

    return { bars, events };
  }

  function buildBasicEighthDrive(context) {
    const events = [];
    for (let beat = 0; beat < context.beatsPerBar - 0.0001; beat += 0.5) {
      events.push({
        beatOffset: beat,
        accent: isDownbeat(beat, context.beatsPerBar)
      });
    }
    return { bars: 1, events };
  }

  function buildBasicSixteenthGrid(context) {
    const events = [];
    for (let beat = 0; beat < context.beatsPerBar - 0.0001; beat += 0.25) {
      events.push({
        beatOffset: beat,
        accent: isDownbeat(beat, context.beatsPerBar)
      });
    }
    return { bars: 1, events };
  }

  function buildMixedDurations(context) {
    const durations = [1, 0.5, 1.5, 0.5, 0.75, 0.75];
    const events = [];
    let beat = 0;
    let cursor = 0;

    while (beat < context.beatsPerBar - 0.0001) {
      events.push({
        beatOffset: beat,
        accent: isDownbeat(beat, context.beatsPerBar)
      });
      beat += durations[cursor % durations.length];
      cursor += 1;
    }

    return { bars: 1, events };
  }

  function buildSyncopatedPush(context) {
    const offsets = [0];
    for (let beat = 0; beat < context.beatsPerBar; beat += 1) {
      const offbeat = beat + 0.5;
      const anticipation = beat + 0.75;
      if (offbeat < context.beatsPerBar - 0.0001) {
        offsets.push(offbeat);
      }
      if (beat % 2 === 0 && anticipation < context.beatsPerBar - 0.0001) {
        offsets.push(anticipation);
      }
    }

    return {
      bars: 1,
      events: offsets.map((offset) => ({
        beatOffset: offset,
        accent: isDownbeat(offset, context.beatsPerBar)
      }))
    };
  }

  function buildTresilloMapped(context) {
    const offsets = [
      0,
      context.beatsPerBar * 0.375,
      context.beatsPerBar * 0.75
    ];

    if (context.beatsPerBar >= 5) {
      offsets.push(context.beatsPerBar * 0.9);
    }

    return {
      bars: 1,
      events: offsets.map((offset) => ({
        beatOffset: offset,
        accent: isDownbeat(offset, context.beatsPerBar)
      }))
    };
  }
  function buildPhraseCallResponse(context) {
    const offsets = [
      0,
      context.beatsPerBar * 0.25,
      context.beatsPerBar * 0.5,
      context.beatsPerBar * 0.875,
      context.beatsPerBar * 1.25,
      context.beatsPerBar * 1.5,
      context.beatsPerBar * 1.875
    ];

    return {
      bars: 2,
      events: offsets.map((offset) => ({
        beatOffset: offset,
        accent: isDownbeat(offset, context.beatsPerBar)
      }))
    };
  }

  function buildPhraseOddMeterWalk(context) {
    const offsets = [];
    for (let bar = 0; bar < 3; bar += 1) {
      const base = bar * context.beatsPerBar;
      offsets.push(base);
      offsets.push(base + context.beatsPerBar * 0.4);
      if (bar !== 1) {
        offsets.push(base + context.beatsPerBar * 0.72);
      }
      if (bar === 2) {
        offsets.push(base + context.beatsPerBar * 0.9);
      }
    }

    return {
      bars: 3,
      events: offsets.map((offset) => ({
        beatOffset: offset,
        accent: isDownbeat(offset, context.beatsPerBar)
      }))
    };
  }

  function buildPhraseSyncopatedArc(context) {
    const offsets = [
      0,
      context.beatsPerBar * 0.33,
      context.beatsPerBar * 0.5,
      context.beatsPerBar * 0.83,
      context.beatsPerBar * 1.12,
      context.beatsPerBar * 1.5,
      context.beatsPerBar * 1.66,
      context.beatsPerBar * 1.92
    ];

    return {
      bars: 2,
      events: offsets.map((offset) => ({
        beatOffset: offset,
        accent: isDownbeat(offset, context.beatsPerBar)
      }))
    };
  }

  function isDownbeat(beatOffset, beatsPerBar) {
    const mod = positiveMod(beatOffset, beatsPerBar);
    return mod < 0.001 || Math.abs(mod - beatsPerBar) < 0.001;
  }

  function startSession() {
    if (state.runtime.running) {
      stopSession("Restarted");
    }

    const sequence = buildSequence();
    state.stats = buildEmptyStats();
    state.feedbackLog = [];
    renderFeedbackLog();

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
    updateStatus(state.runtime.countInMs > 0 ? "Count-in" : "Running");
    refreshTheoryHint(sequence);

    if (state.settings.audible && state.settings.sound !== "mute") {
      initAudioContext();
    }
  }

  function stopSession(reason) {
    if (!state.runtime.running && reason !== "Stopped") {
      updateStatus(reason);
      return;
    }
    state.runtime.running = false;
    state.runtime.hudDirty = true;
    updateStatus(reason || "Stopped");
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

  function animationLoop(frameTs) {
    const nowMs = state.runtime.running ? performance.now() - state.runtime.sessionStartPerfMs : state.runtime.displayNowMs;

    if (state.runtime.running) {
      state.runtime.displayNowMs = nowMs;
      scheduleTargets(nowMs);
      scheduleAudio(nowMs);
      judgeMisses(nowMs);
      pruneHistory(nowMs);
      maybeCompleteSession(nowMs);
      updateStatus(nowMs < state.runtime.countInMs ? "Count-in" : "Running");
    }

    drawTimeline(state.runtime.displayNowMs);

    if (state.runtime.hudDirty || frameTs - state.runtime.lastHudUpdateMs > 100) {
      updateHud(false);
      state.runtime.lastHudUpdateMs = frameTs;
      state.runtime.hudDirty = false;
    }

    requestAnimationFrame(animationLoop);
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

  function scheduleAudio(nowMs) {
    if (!state.settings.audible || state.settings.sound === "mute") {
      return;
    }

    if (!state.runtime.audioContext) {
      initAudioContext();
    }

    const context = state.runtime.audioContext;
    if (!context || context.state === "closed") {
      return;
    }

    if (context.state === "suspended") {
      context.resume().catch(() => {
        pushFeedback("Audio could not resume — tap the page to retry", "warn");
      });
    }

    const lookAheadMs = 140;
    for (const event of state.runtime.targetEvents) {
      if (event.audioQueued) {
        continue;
      }
      const deltaMs = event.timeMs - nowMs;
      if (deltaMs < -220) {
        event.audioQueued = true;
        continue;
      }
      if (deltaMs <= lookAheadMs) {
        playRhythmSound(context, context.currentTime + Math.max(0, deltaMs / 1000), event.accent || event.countIn);
        event.audioQueued = true;
      }
    }
  }

  function initAudioContext() {
    if (!state.runtime.audioContext) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        pushFeedback("Web Audio not supported in this browser", "warn");
        return;
      }
      state.runtime.audioContext = new AudioCtx();
    }

    if (state.runtime.audioContext.state === "suspended") {
      state.runtime.audioContext.resume().catch(() => {
        pushFeedback("Audio could not resume — tap the page to retry", "warn");
      });
    }
  }

  function playRhythmSound(context, when, accent) {
    switch (state.settings.sound) {
      case "woodblock":
        playWoodblock(context, when, accent);
        break;
      case "snare":
        playSnare(context, when, accent);
        break;
      case "click":
      default:
        playClick(context, when, accent);
        break;
    }
  }

  function playClick(context, when, accent) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(accent ? 1400 : 1050, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.22 : 0.15, when + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.055);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(when);
    oscillator.stop(when + 0.07);
  }

  function playWoodblock(context, when, accent) {
    const oscillator = context.createOscillator();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    oscillator.type = "square";
    oscillator.frequency.setValueAtTime(accent ? 730 : 620, when);
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(accent ? 1800 : 1450, when);
    filter.Q.setValueAtTime(10, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.25 : 0.18, when + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    oscillator.start(when);
    oscillator.stop(when + 0.065);
  }

  function playSnare(context, when, accent) {
    const noiseSource = context.createBufferSource();
    noiseSource.buffer = getNoiseBuffer(context);
    const noiseFilter = context.createBiquadFilter();
    noiseFilter.type = "highpass";
    noiseFilter.frequency.setValueAtTime(1300, when);

    const noiseGain = context.createGain();
    noiseGain.gain.setValueAtTime(0.0001, when);
    noiseGain.gain.exponentialRampToValueAtTime(accent ? 0.45 : 0.3, when + 0.002);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.085);

    const toneOsc = context.createOscillator();
    toneOsc.type = "triangle";
    toneOsc.frequency.setValueAtTime(accent ? 250 : 180, when);
    const toneGain = context.createGain();
    toneGain.gain.setValueAtTime(0.0001, when);
    toneGain.gain.exponentialRampToValueAtTime(accent ? 0.12 : 0.08, when + 0.003);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(context.destination);

    toneOsc.connect(toneGain);
    toneGain.connect(context.destination);

    noiseSource.start(when);
    noiseSource.stop(when + 0.09);
    toneOsc.start(when);
    toneOsc.stop(when + 0.07);
  }

  function getNoiseBuffer(context) {
    if (state.runtime.noiseBuffer && state.runtime.noiseBuffer.sampleRate === context.sampleRate) {
      return state.runtime.noiseBuffer;
    }

    const length = context.sampleRate * 0.18;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) {
      data[index] = Math.random() * 2 - 1;
    }
    state.runtime.noiseBuffer = buffer;
    return buffer;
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
      }
    }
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

    const maxEvents = 500;
    if (state.runtime.targetEvents.length > maxEvents) {
      state.runtime.targetEvents = state.runtime.targetEvents.slice(-maxEvents);
    }
    if (state.runtime.hitEvents.length > maxEvents) {
      state.runtime.hitEvents = state.runtime.hitEvents.slice(-maxEvents);
    }
  }

  function onKeyDown(event) {
    if (event.code === "Escape") {
      closeSettings();
      return;
    }

    if (event.code !== "Space" || event.repeat) {
      return;
    }

    const targetTag = event.target && event.target.tagName ? event.target.tagName : "";
    if (targetTag === "INPUT" || targetTag === "SELECT" || targetTag === "TEXTAREA") {
      return;
    }

    event.preventDefault();

    if (!state.runtime.running) {
      return;
    }

    const nowMs = performance.now() - state.runtime.sessionStartPerfMs;
    processHit(nowMs);
  }

  function processHit(hitTimeMs) {
    if (hitTimeMs < state.runtime.countInMs) {
      state.runtime.hitEvents.push({
        timeMs: hitTimeMs,
        offsetMs: null,
        status: "countin"
      });
      pushFeedback("Count-in tap", "warn");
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
  }
  function drawTimeline(nowMs) {
    const ctx = dom.timelineCanvas.getContext("2d");
    if (!ctx) {
      return;
    }

    const width = dom.timelineCanvas.width / state.runtime.dpr;
    const height = dom.timelineCanvas.height / state.runtime.dpr;
    const centerX = width * 0.5;
    const pxPerMs = getPxPerMs(width);
    const spanMs = width / (2 * pxPerMs);
    const tolerancePx = getToleranceMs() * pxPerMs;
    const trackTop = 18;
    const trackBottom = height - 86;
    const hitTop = height - 80;
    const hitBottom = height - 22;

    ctx.setTransform(state.runtime.dpr, 0, 0, state.runtime.dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const surfaceGradient = ctx.createLinearGradient(0, 0, 0, height);
    surfaceGradient.addColorStop(0, "rgba(36, 75, 88, 0.22)");
    surfaceGradient.addColorStop(0.6, "rgba(27, 37, 45, 0.06)");
    surfaceGradient.addColorStop(1, "rgba(8, 12, 16, 0.12)");
    ctx.fillStyle = surfaceGradient;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "rgba(33, 183, 111, 0.10)";
    ctx.fillRect(centerX - tolerancePx, 0, tolerancePx * 2, height);

    if (state.settings.grid && state.runtime.beatDurationMs > 0) {
      drawGrid(ctx, nowMs, centerX, spanMs, pxPerMs, trackTop, trackBottom);
    }

    ctx.strokeStyle = "rgba(244, 248, 250, 0.9)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(centerX, 0);
    ctx.lineTo(centerX, height);
    ctx.stroke();

    ctx.fillStyle = "rgba(244, 248, 250, 0.92)";
    ctx.font = "11px 'IBM Plex Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText("HIT LINE", centerX + 6, 14);

    for (const event of state.runtime.targetEvents) {
      const x = centerX + (event.timeMs - nowMs) * pxPerMs;
      if (x < -18 || x > width + 18) {
        continue;
      }

      let color = "rgba(142, 195, 224, 0.9)";
      if (event.countIn) {
        color = "rgba(92, 153, 250, 0.9)";
      } else if (event.quality === "hit") {
        color = "rgba(52, 211, 124, 0.95)";
      } else if (event.quality === "off" || event.quality === "miss") {
        color = "rgba(255, 95, 95, 0.95)";
      } else if (event.accent) {
        color = "rgba(255, 154, 66, 0.95)";
      }

      ctx.strokeStyle = color;
      ctx.lineWidth = event.accent ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(x, trackTop);
      ctx.lineTo(x, trackBottom);
      ctx.stroke();

      if (event.quality === "miss") {
        ctx.fillStyle = "rgba(255, 95, 95, 0.95)";
        ctx.beginPath();
        ctx.arc(x, trackBottom + 10, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.font = "10.5px 'IBM Plex Mono', monospace";
    ctx.textAlign = "center";
    for (const hit of state.runtime.hitEvents) {
      const x = centerX + (hit.timeMs - nowMs) * pxPerMs;
      if (x < -18 || x > width + 18) {
        continue;
      }

      let color = "rgba(255, 139, 44, 0.95)";
      if (hit.status === "hit") {
        color = "rgba(52, 211, 124, 0.96)";
      } else if (hit.status === "off") {
        color = "rgba(255, 95, 95, 0.96)";
      } else if (hit.status === "countin") {
        color = "rgba(92, 153, 250, 0.96)";
      }

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(x, hitTop);
      ctx.lineTo(x, hitBottom);
      ctx.stroke();

      if (state.settings.showOffsets && typeof hit.offsetMs === "number" && Math.abs(x - centerX) < 180) {
        ctx.fillStyle = color;
        ctx.fillText(`${formatSigned(hit.offsetMs)} ms`, x, hitTop - 4);
      }
    }

    ctx.strokeStyle = "rgba(214, 230, 238, 0.2)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, trackBottom + 16);
    ctx.lineTo(width, trackBottom + 16);
    ctx.stroke();
  }

  function drawGrid(ctx, nowMs, centerX, spanMs, pxPerMs, top, bottom) {
    const beatMs = state.runtime.beatDurationMs;
    const subdivisions = beatMs / 2;
    const start = nowMs - spanMs;
    const end = nowMs + spanMs;
    const first = Math.floor(start / subdivisions) * subdivisions;

    for (let t = first; t <= end; t += subdivisions) {
      const x = centerX + (t - nowMs) * pxPerMs;
      const beatNumber = Math.round(t / beatMs);
      const beatAligned = Math.abs(t / beatMs - beatNumber) < 0.0006;
      const downbeat = beatAligned && positiveMod(beatNumber, state.runtime.beatsPerBar) === 0;

      if (downbeat) {
        ctx.strokeStyle = "rgba(255, 176, 84, 0.32)";
        ctx.lineWidth = 1.45;
      } else if (beatAligned) {
        ctx.strokeStyle = "rgba(182, 215, 231, 0.24)";
        ctx.lineWidth = 1.1;
      } else {
        ctx.strokeStyle = "rgba(182, 215, 231, 0.13)";
        ctx.lineWidth = 0.75;
      }

      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      ctx.stroke();
    }
  }

  function getPxPerMs(width) {
    const beatMs = Math.max(1, state.runtime.beatDurationMs || 600);
    const beatsToRight = 4.5;
    const px = (width * 0.46) / (beatMs * beatsToRight);
    return clampNumber(px, 0.035, 0.48, 0.12);
  }

  function refreshTheoryHint(sequenceOverride) {
    const sequence = sequenceOverride || buildSequence();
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

  function updateStatus(label) {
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

  function updateHud(force) {
    if (!force && !state.runtime.hudDirty) {
      return;
    }

    const judgedTargets = state.stats.inTimeHits + state.stats.offHits + state.stats.misses;
    const weighted = state.stats.inTimeHits * 100 + state.stats.offHits * 45;
    let score = judgedTargets > 0 ? (weighted / (judgedTargets * 100)) * 100 : 0;
    score -= state.stats.strayHits * 1.5;
    score = clampNumber(score, 0, 100, 0);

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

  function getTendencyLabel(avgOffset, sampleCount) {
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

  function pushFeedback(text, level) {
    state.feedbackLog.unshift({ text, level });
    if (state.feedbackLog.length > 12) {
      state.feedbackLog.length = 12;
    }
    renderFeedbackLog();
  }

  function renderFeedbackLog() {
    dom.eventLog.replaceChildren();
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

  function buildEmptyStats() {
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

  function resizeCanvas() {
    const rect = dom.timelineCanvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    state.runtime.dpr = dpr;
    dom.timelineCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
    dom.timelineCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
  }

  function clampInteger(value, min, max, fallback) {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }
    return Math.max(min, Math.min(max, parsed));
  }

  function clampNumber(value, min, max, fallback) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }
    return Math.max(min, Math.min(max, parsed));
  }

  function positiveMod(value, modulus) {
    return ((value % modulus) + modulus) % modulus;
  }

  function formatSigned(value) {
    const rounded = Math.round(value);
    return rounded > 0 ? `+${rounded}` : String(rounded);
  }
})();

