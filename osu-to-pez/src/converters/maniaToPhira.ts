import type { ManiaChart, ManiaNote, RatingStats, TimingPoint } from "../types";

type Beat = [number, number, number];

function gcd(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

export function toBeat(value: number): Beat {
  const whole = Math.floor(value);
  const denominator = 1_000_000;
  const numerator = Math.round((value - whole) * denominator);

  if (numerator >= denominator) return [whole + 1, 0, 1];
  if (numerator === 0) return [whole, 0, 1];

  const divisor = gcd(numerator, denominator);
  return [whole, numerator / divisor, denominator / divisor];
}

function redlinesOf(points: TimingPoint[]): TimingPoint[] {
  return points
    .filter((point) => !point.inherited && point.bpm > 0)
    .sort((a, b) => a.timeMs - b.timeMs);
}

export function timeToBeat(timeMs: number, points: TimingPoint[]): number {
  const redlines = redlinesOf(points);
  if (!redlines.length) return timeMs / 500;

  const first = redlines[0];
  if (timeMs < first.timeMs) {
    return ((timeMs - first.timeMs) * first.bpm) / 60000;
  }

  let beat = 0;
  let previous = first;

  for (let i = 1; i < redlines.length; i += 1) {
    const next = redlines[i];
    if (timeMs < next.timeMs) break;
    beat += ((next.timeMs - previous.timeMs) * previous.bpm) / 60000;
    previous = next;
  }

  return beat + ((timeMs - previous.timeMs) * previous.bpm) / 60000;
}

export function estimateRating(chart: ManiaChart): RatingStats {
  const noteCount = chart.notes.length;
  const holdCount = chart.notes.filter((note) => note.isHold).length;
  const durationSeconds = Math.max(1, chart.durationMs / 1000);
  const avgNps = noteCount / durationSeconds;
  const holdRatio = holdCount / Math.max(1, noteCount);
  const bpms = redlinesOf(chart.timingPoints).map((point) => point.bpm);
  const bpmMin = bpms.length ? Math.min(...bpms) : 120;
  const bpmMax = bpms.length ? Math.max(...bpms) : 120;
  const densityScore = Math.min(4, (avgNps / (5 + chart.keyCount * 0.8)) * 4);
  const bpmScore = Math.min(1.5, Math.max(0, (bpmMax - 90) / 70));
  const keyScore = Math.max(0, (chart.keyCount - 4) / 6);
  const holdScore = holdRatio * 0.8;
  const lengthScore = Math.min(0.5, durationSeconds / 240);
  const rating = Math.max(
    1,
    Math.min(10, Math.round(1 + densityScore + bpmScore + keyScore + holdScore + lengthScore)),
  );

  return { rating, bpmMin, bpmMax, avgNps, holdRatio, durationSeconds };
}

// Keep the lane spacing consistent with the Android OsuMalody converter.
function laneX(note: ManiaNote, keyCount: number): number {
  const spacing = 1080 / keyCount;
  return Number(((note.column - (keyCount - 1) / 2) * spacing).toFixed(4));
}

function constantEvent(start: number, end: number, endTime: Beat) {
  return [
    {
      bezier: 0,
      bezierPoints: [0, 0, 0, 0],
      easingLeft: 0,
      easingRight: 1,
      easingType: 1,
      end,
      endTime: [...endTime],
      linkgroup: 0,
      start,
      startTime: [0, 0, 1],
    },
  ];
}

export function convertManiaToRpe(
  chart: ManiaChart,
): { json: string; stats: RatingStats; offsetMs: number } {
  const redlines = redlinesOf(chart.timingPoints);
  const first: TimingPoint = redlines[0] ?? {
    timeMs: 0,
    bpm: 120,
    inherited: false,
    beatLengthMs: 500,
    svMultiplier: 1,
  };
  const tempos = redlines.length ? redlines : [first];

  const BPMList = tempos.map((point) => ({
    bpm: Number(point.bpm.toFixed(6)),
    startTime: toBeat(timeToBeat(point.timeMs, chart.timingPoints)),
  }));

  const notes = chart.notes.map((note) => ({
    type: note.isHold ? 2 : 1,
    startTime: toBeat(timeToBeat(note.timeMs, chart.timingPoints)),
    endTime: toBeat(timeToBeat(note.endTimeMs, chart.timingPoints)),
    positionX: laneX(note, chart.keyCount),
    above: 1,
    alpha: 255,
    isFake: 0,
    speed: 1,
    size: 1,
    visibleTime: 999999,
    yOffset: 0,
  }));

  const latestNoteBeat = Math.max(
    ...chart.notes.map((note) =>
      timeToBeat(note.isHold ? note.endTimeMs : note.timeMs, chart.timingPoints),
    ),
  );
  const latestBpmBeat = Math.max(
    ...tempos.map((point) => timeToBeat(point.timeMs, chart.timingPoints)),
  );
  const eventEndBeat = Math.max(16, Math.ceil(Math.max(latestNoteBeat, latestBpmBeat) + 16));
  const eventEnd: Beat = [eventEndBeat, 0, 1];

  // Match the constant scroll/line setup used by OsuMalody's Malody -> Phira path.
  const layer = {
    alphaEvents: constantEvent(255, 255, eventEnd),
    moveXEvents: constantEvent(0, 0, eventEnd),
    moveYEvents: constantEvent(-278.15, -278.15, eventEnd),
    rotateEvents: constantEvent(0, 0, eventEnd),
    speedEvents: constantEvent(13.7, 13.7, eventEnd),
  };

  const line = {
    Group: 0,
    Name: "OsuMalody",
    Texture: "line.png",
    alphaControl: [
      { alpha: 1, easing: 1, x: 0 },
      { alpha: 1, easing: 1, x: 9999999 },
    ],
    bpmfactor: 1,
    eventLayers: [layer],
    extended: { inclineEvents: constantEvent(0, 0, eventEnd) },
    father: -1,
    isCover: 0,
    notes,
    // RPE's numOfNotes excludes Hold notes.
    numOfNotes: chart.notes.filter((note) => !note.isHold).length,
    posControl: [
      { easing: 1, pos: 1, x: 0 },
      { easing: 1, pos: 1, x: 9999999 },
    ],
    skewControl: [
      { easing: 1, skew: 0, x: 0 },
      { easing: 1, skew: 0, x: 9999999 },
    ],
    yControl: [
      { easing: 1, x: 0, y: 1 },
      { easing: 1, x: 9999999, y: 1 },
    ],
    zOrder: 0,
  };

  const stats = estimateRating(chart);
  const offsetMs = -Math.round(first.timeMs);
  const rpe = {
    BPMList,
    META: {
      RPEVersion: 140,
      background: chart.metadata.backgroundFilename || "background.png",
      charter: chart.metadata.creator,
      composer: chart.metadata.artist,
      id: "0",
      level: chart.metadata.difficultyName + " Lv." + stats.rating,
      name: chart.metadata.title,
      offset: offsetMs,
      song: chart.metadata.audioFilename || "song.mp3",
    },
    judgeLineGroup: ["Default"],
    judgeLineList: [line],
    multiLineString: "",
    multiScale: 1,
  };

  return { json: JSON.stringify(rpe, null, 2), stats, offsetMs };
}
