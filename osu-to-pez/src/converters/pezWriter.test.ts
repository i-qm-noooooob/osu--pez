import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { writePez } from "./pezWriter";

describe("Phira pack writer", () => {
  it("stores a valid-size PNG fallback, info.yml, chart and audio", async () => {
    const json = JSON.stringify({
      BPMList: [{ bpm: 120, startTime: [0, 0, 1] }],
      META: { offset: 0, song: "song.mp3" },
    });
    const output = await writePez(json, new Blob(["audio"]), {
      title: "Song",
      artist: "Artist",
      creator: "Mapper",
      difficulty: "Hard",
      rating: 5,
      musicFilename: "song.mp3",
      offsetMs: 0,
    });
    const zip = await JSZip.loadAsync(await output.pez.arrayBuffer());
    expect(zip.file("info.yml")).not.toBeNull();
    expect(zip.file("chart.json")).not.toBeNull();
    expect(zip.file("song.mp3")).not.toBeNull();

    const bytes = await zip.file("background.png")!.async("uint8array");
    expect(Array.from(bytes.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(16)).toBe(64);
    expect(await zip.file("info.yml")!.async("string")).toContain("illustration: 'background.png'");
  });

  it("embeds source background using the same filename as chart metadata", async () => {
    const json = JSON.stringify({
      BPMList: [],
      META: { offset: 0, song: "song.mp3" },
    });
    const image = new Blob([new Uint8Array([1, 2, 3])]);
    const output = await writePez(
      json,
      new Blob(["audio"]),
      {
        title: "Song",
        artist: "Artist",
        creator: "Mapper",
        difficulty: "Hard",
        rating: 5,
        musicFilename: "song.mp3",
        offsetMs: 0,
        backgroundFilename: "cover.jpg",
      },
      1,
      image,
    );

    const zip = await JSZip.loadAsync(await output.pez.arrayBuffer());
    expect(zip.file("cover.jpg")).not.toBeNull();
    expect(zip.file("background.png")).toBeNull();
    expect(JSON.parse(await zip.file("chart.json")!.async("string")).META.background).toBe("cover.jpg");
    expect(await zip.file("cover.jpg")!.async("uint8array")).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("does not duplicate RPE timing offset in info.yml", async () => {
    const json = JSON.stringify({
      BPMList: [],
      META: { offset: -750, song: "song.mp3" },
    });
    const output = await writePez(
      json,
      new Blob(["audio"]),
      {
        title: "Offset Test",
        artist: "Artist",
        creator: "Mapper",
        difficulty: "Hard",
        rating: 5,
        musicFilename: "song.mp3",
        offsetMs: -750,
      },
    );
    const zip = await JSZip.loadAsync(await output.pez.arrayBuffer());
    const info = await zip.file("info.yml")!.async("string");
    const chart = JSON.parse(await zip.file("chart.json")!.async("string"));

    expect(chart.META.offset).toBe(-750);
    expect(info).toContain("offset: 0.0");
    expect(info).toContain("illustrator: 'Unknown'");
  });
});
