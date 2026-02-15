import { NOTE_VALUES } from "./constants.js";
import { positiveMod } from "./utils.js";

function noteLengthToBeats(noteKey, beatUnitWhole) {
  const noteWhole = NOTE_VALUES[noteKey] || NOTE_VALUES.quarter;
  return noteWhole / beatUnitWhole;
}

function isDownbeat(beatOffset, beatsPerBar) {
  const mod = positiveMod(beatOffset, beatsPerBar);
  return mod < 0.001 || Math.abs(mod - beatsPerBar) < 0.001;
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

export const PATTERN_LIBRARY = Object.freeze({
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

export { isDownbeat, noteLengthToBeats };
