# osu→pez

A browser-based osu!mania to Phira chart converter. The complete application source is under the osu-to-pez directory.

- Client-side conversion with no backend or file uploads
- osu!mania v14+ .osu / .osz, 1K–10K lanes, Tap and Hold
- RPE-based Phira .pez output
- Web Worker batch conversion, Canvas preview and Web Audio effects
- Vietnamese / English UI and IndexedDB history

See osu-to-pez/README.md for setup, testing, build and deployment instructions.

Live site: https://i-qm-noooooob.github.io/osu--pez/

Automated archive tests do not prove in-game compatibility; import and play generated files in Phira before relying on them.


The v2 implementation includes parallel Web Worker batches, conversion validation, configurable preview judgement lines, and expanded History filters.
