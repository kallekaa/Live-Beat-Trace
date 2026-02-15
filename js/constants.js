export const NOTE_VALUES = Object.freeze({
  whole: 1,
  half: 0.5,
  quarter: 0.25,
  eighth: 0.125,
  sixteenth: 0.0625
});

export const NOTE_LABELS = Object.freeze({
  whole: "whole note",
  half: "half note",
  quarter: "quarter note",
  eighth: "eighth note",
  sixteenth: "sixteenth note"
});

export const DIFFICULTIES = Object.freeze({
  easy: 120,
  standard: 80,
  hard: 50,
  expert: 25
});

export const TIME_SIGNATURES = Object.freeze([
  "3/4",
  "4/4",
  "5/4",
  "7/4",
  "5/8",
  "7/8"
]);

export const DENOMINATOR_TO_NOTE = Object.freeze({
  1: "whole",
  2: "half",
  4: "quarter",
  8: "eighth",
  16: "sixteenth"
});

export const LEVEL_THRESHOLDS = Object.freeze([
  0, 100, 250, 500, 850, 1300, 1900, 2700, 3800, 5200,
  7000, 9200, 12000, 15500, 20000, 25500, 32000, 40000, 50000, 62000
]);

export const RANK_TIERS = Object.freeze([
  { id: "bronze",   label: "Bronze",   minLevel: 1,  color: "#cd7f32" },
  { id: "silver",   label: "Silver",   minLevel: 5,  color: "#c0c0c0" },
  { id: "gold",     label: "Gold",     minLevel: 10, color: "#ffd700" },
  { id: "platinum", label: "Platinum", minLevel: 15, color: "#b0e0e6" },
  { id: "diamond",  label: "Diamond",  minLevel: 20, color: "#b9f2ff" }
]);

export const DIFFICULTY_XP_MULTIPLIER = Object.freeze({
  easy: 1.0,
  standard: 1.5,
  hard: 2.5,
  expert: 4.0
});

export const AVATAR_OPTIONS = Object.freeze([
  { id: "drum",      emoji: "\u{1F941}" },
  { id: "metronome", emoji: "\u{1F3B5}" },
  { id: "note",      emoji: "\u{1F3B6}" },
  { id: "clef",      emoji: "\u{1F3BC}" },
  { id: "wave",      emoji: "\u{1F30A}" },
  { id: "star",      emoji: "\u2B50" },
  { id: "bolt",      emoji: "\u26A1" },
  { id: "fire",      emoji: "\u{1F525}" }
]);
