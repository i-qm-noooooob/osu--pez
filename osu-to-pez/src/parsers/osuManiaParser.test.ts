import { describe, expect, it } from "vitest";
import { parseOsuMania } from "./osuManiaParser";

const sample = [
  "osu file format v14",
  "[General]",
  "AudioFilename: song.mp3",
  "Mode: 3",
  "[Metadata]",
  "Title: Test Song",
  "Artist: Test Artist",
  "Creator: Mapper",
  "Version: Hard",
  "[Difficulty]",
  "CircleSize: 4",
  "[TimingPoints]",
  "0,500,4,2,1,100,1,0",
  "1000,-50,4,2,1,100,0,0",
  "[HitObjects]",
  "64,192,500,1,0,0:0:0:0:",
  "192,192,750,128,0,1500:0:0:0:",
  "320,192,2000,1,0,0:0:0:0:",
].join("\n");

describe("osu!mania parser", () => {
  it("reads metadata and key count", () => {
    const chart = parseOsuMania(sample, "test.osu");
    expect(chart.formatVersion).toBe(14);
    expect(chart.keyCount).toBe(4);
    expect(chart.metadata.title).toBe("Test Song");
    expect(chart.metadata.audioFilename).toBe("song.mp3");
  });

  it("parses Tap and Hold with correct end time", () => {
    const chart = parseOsuMania(sample);
    expect(chart.notes).toHaveLength(3);
    expect(chart.notes[0].isHold).toBe(false);
    expect(chart.notes[1].isHold).toBe(true);
    expect(chart.notes[1].endTimeMs).toBe(1500);
  });

  it("maps x into lane columns", () => {
    expect(parseOsuMania(sample).notes.map((note) => note.column)).toEqual([0, 1, 2]);
  });

  it("rejects non-mania charts", () => {
    expect(() => parseOsuMania(sample.replace("Mode: 3", "Mode: 0"))).toThrow(/not osu!mania/i);
  });

  it("detects inherited timing points and warns about SV", () => {
    const chart = parseOsuMania(sample);
    expect(chart.timingPoints.some((point) => point.inherited)).toBe(true);
    expect(chart.warnings.some((warning) => warning.includes("SV"))).toBe(true);
  });

  it("supports 10K lane calculation", () => {
    const ten = sample.replace("CircleSize: 4", "CircleSize: 10").replace("64,192,500", "511,192,500");
    expect(parseOsuMania(ten).notes[0].column).toBe(9);
  });

  it("does not warn about an ordinary background event", () => {
    const withBackground = sample.replace(
      "[HitObjects]",
      '[Events]\n0,0,"background.png",0,0\n[HitObjects]',
    );
    const chart = parseOsuMania(withBackground);
    expect(chart.metadata.backgroundFilename).toBe("background.png");
    expect(chart.warnings.some((warning) => warning.includes("Storyboard"))).toBe(false);
  });

  it("warns about storyboard events and supports UTF-8 BOM", () => {
    const withStoryboard = "\uFEFF" + sample.replace(
      "[HitObjects]",
      '[Events]\nSprite,Foreground,Centre,"storyboard.png",0,0\n[HitObjects]',
    );
    const chart = parseOsuMania(withStoryboard);
    expect(chart.formatVersion).toBe(14);
    expect(chart.warnings.some((warning) => warning.includes("Storyboard"))).toBe(true);
  });
});
