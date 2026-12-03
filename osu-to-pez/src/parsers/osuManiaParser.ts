import type { ManiaChart, ManiaNote, TimingPoint } from "../types";

function section(text: string, name: string): string[] {
  const lines = text.split(/\r?\n/);
  const output: string[] = [];
  let active = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith("[") && line.endsWith("]")) {
      active = line.slice(1, -1).toLowerCase() === name.toLowerCase();
      continue;
    }
    if (active && line && !line.startsWith("//")) output.push(line);
  }

  return output;
}

function keyValues(lines: string[]): Map<string, string> {
  const values = new Map<string, string>();
  for (const line of lines) {
    const index = line.indexOf(":");
    if (index > 0) values.set(line.slice(0, index).trim(), line.slice(index + 1).trim());
  }
  return values;
}

function number(value: string | undefined, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parseOsuMania(text: string, sourceFilename = "beatmap.osu"): ManiaChart {
  const source = text.replace(/^\uFEFF/, "");
  const header = source.match(/^osu file format v(\d+)/m);
  const formatVersion = header ? Number(header[1]) : 0;

  if (formatVersion < 14) {
    throw new Error("Unsupported .osu format. Please use osu! file format v14 or later.");
  }

  const general = keyValues(section(source, "General"));
  const metadata = keyValues(section(source, "Metadata"));
  const difficulty = keyValues(section(source, "Difficulty"));

  if (number(general.get("Mode"), 0) !== 3) {
    throw new Error("This beatmap is not osu!mania (Mode must be 3).");
  }

  const keyCount = Math.round(number(difficulty.get("CircleSize"), 0));
  if (keyCount < 1 || keyCount > 10) {
    throw new Error("CircleSize must be between 1K and 10K.");
  }

  const warnings: string[] = [];
  const timingPoints: TimingPoint[] = [];

  for (const line of section(source, "TimingPoints")) {
    const fields = line.split(",");
    if (fields.length < 2) continue;

    const timeMs = number(fields[0], NaN);
    const beatLengthMs = number(fields[1], NaN);
    if (!Number.isFinite(timeMs) || !Number.isFinite(beatLengthMs) || beatLengthMs === 0) continue;

    const inherited = fields.length > 6 ? fields[6].trim() !== "1" : beatLengthMs < 0;
    const bpm = !inherited && beatLengthMs > 0 ? 60000 / beatLengthMs : 0;
    const svMultiplier = inherited ? Math.max(0.1, Math.min(10, 100 / Math.abs(beatLengthMs))) : 1;
    timingPoints.push({ timeMs, beatLengthMs, bpm, inherited, svMultiplier });
  }

  timingPoints.sort((a, b) => a.timeMs - b.timeMs);

  if (!timingPoints.some((point) => !point.inherited && point.bpm > 0)) {
    timingPoints.unshift({
      timeMs: 0,
      beatLengthMs: 500,
      bpm: 120,
      inherited: false,
      svMultiplier: 1,
    });
    warnings.push("No uninherited timing point found; using a fallback tempo of 120 BPM.");
  }

  if (timingPoints.some((point) => point.inherited)) {
    warnings.push("Inherited timing points (mania scroll velocity / SV) were detected. SV is intentionally ignored; hit timestamps are preserved.");
  }

  const events = section(source, "Events");
  const hasNonBackgroundEvents = events.some(
    (line) => !/^\s*0\s*,\s*0\s*,\s*"[^"]+"/.test(line),
  );
  if (hasNonBackgroundEvents) {
    warnings.push("Storyboard, video, or break event data was detected in [Events] and has been ignored.");
  }

  const notes: ManiaNote[] = [];

  for (const line of section(source, "HitObjects")) {
    const fields = line.split(",");
    if (fields.length < 5) continue;

    const x = number(fields[0], NaN);
    const timeMs = number(fields[2], NaN);
    const hitType = number(fields[3], 0);
    if (!Number.isFinite(x) || !Number.isFinite(timeMs)) continue;

    const isHold = (hitType & 128) !== 0;
    const isTap = (hitType & 1) !== 0;

    if (!isHold && !isTap) {
      warnings.push("Skipped an unsupported hit object at " + Math.round(timeMs) + " ms.");
      continue;
    }

    let endTimeMs = timeMs;
    if (isHold) {
      const token = (fields[5] ?? "").split(":")[0];
      endTimeMs = number(token, NaN);
      if (!Number.isFinite(endTimeMs) || endTimeMs <= timeMs) {
        warnings.push("Skipped a malformed Hold Note at " + Math.round(timeMs) + " ms.");
        continue;
      }
    }

    const column = Math.max(0, Math.min(keyCount - 1, Math.floor((x * keyCount) / 512)));
    notes.push({ timeMs, endTimeMs, column, isHold, rawX: x });
  }

  notes.sort((a, b) => a.timeMs - b.timeMs || a.column - b.column);
  if (!notes.length) throw new Error("No supported osu!mania notes were found in [HitObjects].");

  const title = metadata.get("TitleUnicode") || metadata.get("Title") || "Unknown title";
  const artist = metadata.get("ArtistUnicode") || metadata.get("Artist") || "Unknown artist";
  const creator = metadata.get("Creator") || "Unknown charter";
  const difficultyName = metadata.get("Version") || keyCount + "K";
  const audioFilename = (general.get("AudioFilename") || "").replace(/\\/g, "/").split("/").pop() || "";
  const backgroundEvent = events
    .map((line) => line.match(/^\s*0\s*,\s*0\s*,\s*"([^"]+)"/))
    .find((match) => match?.[1]);
  const backgroundFilename = (backgroundEvent?.[1] || "")
    .replace(/\\/g, "/")
    .split("/")
    .pop() || "background.png";

  return {
    formatVersion,
    keyCount,
    metadata: {
      title,
      artist,
      creator,
      difficultyName,
      audioFilename,
      sourceFilename,
      backgroundFilename,
    },
    timingPoints,
    notes,
    durationMs: Math.max(...notes.map((note) => note.endTimeMs)),
    warnings,
  };
}
