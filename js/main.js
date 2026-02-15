import state from "./state.js";
import { TIME_SIGNATURES } from "./constants.js";
import { clampInteger } from "./utils.js";
import { PATTERN_LIBRARY } from "./patterns.js";
import { startSession, stopSession, processHit, animationLoop, resizeCanvas, buildSequence, setDom } from "./session.js";
import { updateHud, renderFeedbackLog, refreshTheoryHint } from "./hud.js";
import { setCompetitiveHooks } from "./scoring.js";
import { showSessionCompleteModal, refreshPlayerBar, bindPlayerBarEvents, setupPanelEvents } from "./ui-panels.js";
import { checkAchievements } from "./achievements.js";

const dom = {};

window.addEventListener("DOMContentLoaded", init);

function init() {
  cacheDom();
  setDom(dom);

  // Wire up competitive hooks (breaks circular dep)
  setCompetitiveHooks(showSessionCompleteModal, checkAchievements);

  populateTimeSignatures();
  populatePatternOptions();
  syncControlsFromState();
  bindEvents();
  applyTheme();
  resizeCanvas();

  const seq = buildSequence();
  refreshTheoryHint(dom, seq);
  renderFeedbackLog(dom);
  updateHud(true, dom);

  // Init competitive UI
  refreshPlayerBar();
  bindPlayerBarEvents();
  setupPanelEvents();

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
  dom.timeSignatureSelect.innerHTML = "";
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
  dom.patternSelect.innerHTML = "";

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
    const seq = buildSequence();
    refreshTheoryHint(dom, seq);
  });

  dom.patternSelect.addEventListener("change", () => {
    state.settings.patternId = dom.patternSelect.value;
    const seq = buildSequence();
    refreshTheoryHint(dom, seq);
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

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", resizeCanvas);
}

function onSettingChange() {
  readControlsToState();
  applyTheme();
  const seq = buildSequence();
  refreshTheoryHint(dom, seq);
  state.runtime.hudDirty = true;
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
