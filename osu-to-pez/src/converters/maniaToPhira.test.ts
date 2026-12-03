import { describe, expect, it } from "vitest";
import { convertManiaToRpe, timeToBeat, toBeat } from "./maniaToPhira";
import { parseOsuMania } from "../parsers/osuManiaParser";

const sample = [
  "osu file format v14",
  "[General]",
  "AudioFilename: song.mp3",
  "Mode: 3",
  "[Metadata]",
  "Title: Tempo Test",
  "Artist: Artist",
  "Creator: Charter",
  "Version: 7K",
  "[Difficulty]",
  "CircleSize: 7",
  "[TimingPoints]",
  "0,500,4,2,1,100,1,0",
  "2000,400,4,2,1,100,1,0",
  "[HitObjects]",
  "36,192,1000,1,0,0:0:0:",
  "100,192,2500,128,0,3500:0:0:",
].join("\n");

describe("mania to Phira conversion", () => {
  it("writes BPM changes and Tap/Hold notes", () => {
    const output = JSON.parse(convertManiaToRpe(parseOsuMania(sample)).json);
    expect(output.BPMList).toHaveLength(2);
    expect(output.judgeLineList[0].notes).toHaveLength(2);
    expect(output.judgeLineList[0].notes[1].type).toBe(2);
    expect(output.judgeLineList[0].notes[1].endTime).not.toEqual(
      output.judgeLineList[0].notes[1].startTime,
    );
  });

  it("integrates elapsed time across tempo changes", () => {
    expect(timeToBeat(3000, parseOsuMania(sample).timingPoints)).toBeCloseTo(6.5);
  });

  it("uses the first timing-point timestamp as a positive RPE offset", () => {
    const chart = parseOsuMania(sample.replace("0,500,4,2,1,100,1,0", "1000,500,4,2,1,100,1,0"));
    const converted = convertManiaToRpe(chart);
    const output = JSON.parse(converted.json);
    expect(converted.offsetMs).toBe(1000);
    expect(output.META.offset).toBe(1000);
  });

  it("preserves a negative first timing-point timestamp", () => {
    const chart = parseOsuMania(sample.replace("0,500,4,2,1,100,1,0", "-500,500,4,2,1,100,1,0"));
    expect(convertManiaToRpe(chart).offsetMs).toBe(-500);
  });

  it("uses the same lane spacing as the Android OsuMalody converter", () => {
    const fourKey = parseOsuMania(sample.replace("CircleSize: 7", "CircleSize: 4").replace("100,192,2500", "192,192,2500"));
    const output = JSON.parse(convertManiaToRpe(fourKey).json);
    expect(output.judgeLineList[0].notes[0].positionX).toBe(-405);
    expect(output.judgeLineList[0].notes[1].positionX).toBe(-135);
    expect(output.judgeLineList[0].numOfNotes).toBe(1);
  });

  it("writes the constant event layer used by the Android converter", () => {
    const output = JSON.parse(convertManiaToRpe(parseOsuMania(sample)).json);
    const line = output.judgeLineList[0];
    const layer = line.eventLayers[0];
    expect(output.META.RPEVersion).toBe(140);
    expect(output.judgeLineGroup).toEqual(["Default"]);
    expect(layer.speedEvents[0].start).toBe(13.7);
    expect(layer.speedEvents[0].end).toBe(13.7);
    expect(layer.moveYEvents[0].start).toBe(-278.15);
    expect(layer.alphaEvents[0].start).toBe(255);
    expect(line.extended.inclineEvents[0].start).toBe(0);
    expect(line.eventLayers[0].speedEvents[0].endTime[0]).toBeGreaterThan(7);
  });

  it("keeps negative beat values as valid three-part beat times", () => {
    const beat = toBeat(-1.25);
    expect(beat[0] + beat[1] / beat[2]).toBeCloseTo(-1.25);
  });

  it("places notes inside the RPE coordinate range", () => {
    const output = JSON.parse(convertManiaToRpe(parseOsuMania(sample)).json);
    const xs = output.judgeLineList[0].notes.map((note: { positionX: number }) => note.positionX);
    expect(xs.every((x: number) => x >= -675 && x <= 675)).toBe(true);
  });
});
