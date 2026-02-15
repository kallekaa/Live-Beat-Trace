import state from "./state.js";
import { DIFFICULTIES } from "./constants.js";
import { clampNumber, positiveMod, formatSigned } from "./utils.js";

function getToleranceMs() {
  return DIFFICULTIES[state.settings.difficulty] || DIFFICULTIES.standard;
}

function getPxPerMs(width) {
  const beatMs = Math.max(1, state.runtime.beatDurationMs || 600);
  const beatsToRight = 4.5;
  const px = (width * 0.46) / (beatMs * beatsToRight);
  return clampNumber(px, 0.035, 0.48, 0.12);
}

export function drawTimeline(nowMs, dom) {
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
