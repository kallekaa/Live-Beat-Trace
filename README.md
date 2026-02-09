# Live Beat Trace

Live Beat Trace is a browser rhythm trainer that scrolls target beats toward a center hit line. You press `Space` in time, and your hits are judged in real time with early/late feedback.

## What it includes

- Real-time scrolling timeline (canvas-based) with a fixed center hit line.
- Spacebar hit tracking with immediate color feedback:
  - Green: in-time hit
  - Red: early/late hit or miss
- Miss detection when no hit occurs in the allowed timing window.
- Difficulty windows:
  - Easy: `+/-120 ms`
  - Standard: `+/-80 ms`
  - Hard: `+/-50 ms`
  - Expert: `+/-25 ms`
- Modes:
  - `Single Pulse`
  - `Pattern`
  - `Phrase`
- Rhythm types:
  - basic subdivisions
  - mixed durations
  - syncopated patterns
- Time signatures:
  - `3/4`, `4/4`, `5/4`, `7/4`, `5/8`, `7/8`
- Note-length integration:
  - whole, half, quarter, eighth, sixteenth
  - selectable for tempo reference and practice note value
- Audible playback options:
  - click
  - woodblock
  - snare
  - mute
- Count-in bars, loop on/off, subdivision grid toggle, theme toggle, offset-label toggle.

## Music theory linkage

The app continuously shows meter and timing context:

- Current time signature as beats per bar and beat-unit note value.
- BPM tied to a selected tempo note value (not only quarter-note BPM).
- Derived durations:
  - beat duration (ms)
  - bar duration (ms)
  - selected practice note duration (ms)
- Timing tolerance (`+/-ms`) based on selected difficulty.

## Run locally

Because this app depends on animation timing and keyboard input, run from localhost (or HTTPS).

### Option 1: VS Code Live Server

1. Open the folder in VS Code.
2. Start Live Server on `index.html`.
3. Open the local URL.

### Option 2: Node static server

```bash
npx serve .
```

Then open the local URL (for example, `http://localhost:3000`).

## Usage

1. Choose mode (`Single Pulse`, `Pattern`, or `Phrase`).
2. Select a pattern.
3. Choose time signature and note-length options.
4. Set BPM and difficulty.
5. Enable/disable loop and audible playback.
6. Press `Start`.
7. Hit `Space` as target lines pass the center hit line.
8. Watch stats and recent feedback for early/late trends.
9. Press `Stop` to end the session.

## Files

- `index.html` - app layout and controls
- `styles.css` - theme + responsive UI
- `app.js` - timing engine, renderer, scoring, and audio
