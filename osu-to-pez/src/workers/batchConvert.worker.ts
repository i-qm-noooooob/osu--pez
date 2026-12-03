import JSZip from "jszip";
import { parseOsuMania } from "../parsers/osuManiaParser";
import { convertManiaToRpe } from "../converters/maniaToPhira";
import type { WorkerResult } from "../types";

interface RequestMessage { id: string; files: File[] }

const scope = self as unknown as DedicatedWorkerGlobalScope;
const basename = (value: string) => value.replace(/\\/g, "/").split("/").pop()?.toLowerCase() ?? value.toLowerCase();
const isAudio = (name: string) => /\.(mp3|ogg|wav|m4a|flac)$/i.test(name);
const isImage = (name: string) => /\.(png|jpe?g)$/i.test(name);

function failure(name: string, error: unknown): WorkerResult {
  return {
    id: crypto.randomUUID(),
    name,
    chartJson: "",
    metadata: {
      title: name,
      artist: "",
      creator: "",
      difficultyName: "",
      audioFilename: "",
      sourceFilename: name,
      backgroundFilename: "background.png",
    },
    keyCount: 0,
    noteCount: 0,
    holdCount: 0,
    stats: { rating: 0, bpmMin: 0, bpmMax: 0, avgNps: 0, holdRatio: 0, durationSeconds: 0 },
    warnings: [],
    error: error instanceof Error ? error.message : String(error),
  };
}

async function build(
  text: string,
  name: string,
  audioBlob?: Blob,
  audioName = "",
  backgroundBlob?: Blob,
  backgroundName = "",
): Promise<WorkerResult> {
  const chart = parseOsuMania(text, name);
  if (!audioBlob || audioBlob.size === 0) {
    throw new Error(
      "Không tìm thấy file audio của chart. Hãy chọn file .osz có audio bên trong hoặc chọn thêm đúng file AudioFilename cạnh file .osu.",
    );
  }

  const converted = convertManiaToRpe(chart);
  const warnings = [...chart.warnings];
  if (!backgroundBlob || backgroundBlob.size === 0) {
    warnings.push("Không tìm thấy ảnh nền gốc; file .pez sẽ dùng ảnh PNG mặc định.");
  }

  const rpe = JSON.parse(converted.json) as {
    judgeLineList: Array<{ notes: Array<{ type: number }> }>;
  };
  const outputNotes = rpe.judgeLineList[0]?.notes ?? [];
  const convertedObjectCount = outputNotes.length;
  const differencePercent =
    (Math.abs(convertedObjectCount - chart.notes.length) / Math.max(1, chart.notes.length)) * 100;
  const expectedHolds = chart.notes.filter((note) => note.isHold).length;
  const convertedHolds = outputNotes.filter((note) => note.type === 2).length;

  if (differencePercent > 5) {
    warnings.push("Validation warning: converted object count differs from the source by more than 5%.");
  }
  if (convertedHolds !== expectedHolds) {
    warnings.push("Validation warning: Hold Note count changed during conversion.");
  }

  return {
    id: crypto.randomUUID(),
    name: chart.metadata.title + " - " + chart.metadata.difficultyName,
    chartJson: converted.json,
    metadata: {
      ...chart.metadata,
      audioFilename: audioName || chart.metadata.audioFilename || "song.mp3",
      backgroundFilename: backgroundName || "background.png",
    },
    keyCount: chart.keyCount,
    noteCount: chart.notes.filter((note) => !note.isHold).length,
    holdCount: expectedHolds,
    stats: converted.stats,
    warnings,
    audioBlob,
    backgroundBlob,
    previewNotes: chart.notes,
    convertedObjectCount,
    differencePercent,
  };
}

async function handle(files: File[]): Promise<WorkerResult[]> {
  const results: WorkerResult[] = [];
  const audioFiles = files.filter((file) => isAudio(file.name));
  const imageFiles = files.filter((file) => isImage(file.name));

  for (const file of files) {
    if (/\.osz$/i.test(file.name)) {
      const archive = await JSZip.loadAsync(file);
      const entries = Object.values(archive.files).filter((entry) => !entry.dir);
      const osuEntries = entries.filter((entry) => /\.osu$/i.test(entry.name));
      const imageEntries = entries.filter((entry) => isImage(entry.name));

      if (!osuEntries.length) {
        results.push(failure(file.name, "Không tìm thấy file .osu nào trong .osz."));
        continue;
      }

      for (const entry of osuEntries) {
        const text = await entry.async("string");
        try {
          const chart = parseOsuMania(text, entry.name);
          const wantedAudio = basename(chart.metadata.audioFilename);
          const audioEntry = entries.find(
            (item) => basename(item.name) === wantedAudio && isAudio(item.name),
          );
          const audio = audioEntry ? await audioEntry.async("blob") : undefined;
          const wantedImage = basename(chart.metadata.backgroundFilename);
          const imageEntry =
            imageEntries.find((item) => basename(item.name) === wantedImage) ??
            (imageEntries.length === 1 ? imageEntries[0] : undefined);
          const background = imageEntry ? await imageEntry.async("blob") : undefined;

          results.push(
            await build(
              text,
              entry.name,
              audio,
              audioEntry ? basename(audioEntry.name) : "",
              background,
              imageEntry ? basename(imageEntry.name) : "",
            ),
          );
        } catch (error) {
          results.push(failure(entry.name, error));
        }
      }
    } else if (/\.osu$/i.test(file.name)) {
      const text = await file.text();
      try {
        const chart = parseOsuMania(text, file.name);
        const wantedAudio = basename(chart.metadata.audioFilename);
        let audio = audioFiles.find((item) => basename(item.name) === wantedAudio);
        if (!audio && audioFiles.length === 1) audio = audioFiles[0];

        const wantedImage = basename(chart.metadata.backgroundFilename);
        const image =
          imageFiles.find((item) => basename(item.name) === wantedImage) ??
          (imageFiles.length === 1 ? imageFiles[0] : undefined);

        results.push(await build(text, file.name, audio, audio?.name ?? "", image, image?.name ?? ""));
      } catch (error) {
        results.push(failure(file.name, error));
      }
    }
  }

  if (!results.length) throw new Error("Select at least one .osu or .osz file.");
  return results;
}

scope.onmessage = async (event: MessageEvent<RequestMessage>) => {
  try {
    scope.postMessage({ type: "complete", id: event.data.id, results: await handle(event.data.files) });
  } catch (error) {
    scope.postMessage({
      type: "failed",
      id: event.data.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
