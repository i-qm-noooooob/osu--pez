# osu→pez

A browser-only osu!mania (.osu / .osz) to Phira (.pez) converter. Files are processed locally; no conversion backend is used.

## Features
- osu!mania v14+ parser for 1K–10K, Tap and Hold notes
- Tempo-map integration to convert hit timestamps into RPE beat triples
- Phira pack output with root-level info.yml, chart.json, audio and generated background placeholder
- Batch processing across up to four Web Workers, with per-chart validation comparing source and output note counts
- Canvas preview with editable judgement-line color/position/opacity/thickness, playback speed, Nightcore / Daycore and separate note-scroll speed
- IndexedDB history with key-count/BPM/length/star filters and sorting, localStorage preferences, Vietnamese and English interface

## Local development
Run npm install, then npm run dev.

## Validation
- npm test
- npm run lint
- npm run build
- npm run preview

## GitHub Pages
The repository is named osu--pez, so vite.config.ts uses base /osu--pez/ to match the real Pages path.
Set repository Settings → Pages → Build and deployment → Source to GitHub Actions. Push to main or manually run the Build and deploy osu-to-pez workflow. Published URL: https://i-qm-noooooob.github.io/osu--pez/

## Input and limitations
- .osz files are scanned for every .osu difficulty and the matching AudioFilename entry.
- For standalone .osu files, select the matching audio in the same file selection.
- Inherited timing points / mania SV are detected and logged but are not yet mapped to RPE scroll-speed events. Hit timestamps remain unchanged.
- Storyboard and visual-only events are ignored.
- The star estimate is a local approximation, not an official Phira rating.
- Playback-rate and pitch effects are rendered into WAV on export; BPM and chart offset are adjusted by the same effective speed factor.
- The .pez writer targets the documented Phira RPE pack structure. Automated tests validate archive contents, but only importing and playing the exported file in Phira can confirm device compatibility.

## Source layout
- src/parsers: osu!mania text parser
- src/converters: Mania → RPE and .pez writer
- src/audio: Web Audio preview and offline export processing
- src/workers: batch conversion worker
- src/storage: IndexedDB history
- src/ui: React interface and Canvas preview

## License
MIT. See LICENSE.
