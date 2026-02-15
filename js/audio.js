import state from "./state.js";

export function initAudioContext() {
  if (!state.runtime.audioContext) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return;
    }
    state.runtime.audioContext = new AudioCtx();
  }

  if (state.runtime.audioContext.state === "suspended") {
    state.runtime.audioContext.resume().catch(() => {});
  }
}

export function scheduleAudio(nowMs) {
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
    context.resume().catch(() => {});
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
