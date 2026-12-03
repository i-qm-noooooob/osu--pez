# osu--pez

A browser-based osu!standard to Phira .pez converter.

## Source bundle
The application source is provided in `osu-to-pez-v1.1.0.zip`. Extract it into the repository root so that `package.json`, `src/`, and `vite.config.ts` are at the root.

## Deployment
The GitHub Actions workflow builds the Vite app and deploys it to GitHub Pages. The repository must be public on GitHub Free for Pages hosting.

After extracting the source bundle, open Settings → Pages and select **GitHub Actions** as the build and deployment source.

The expected site URL is:
https://i-qm-noooooob.github.io/osu--pez/

## Validation
The source bundle includes tests. A successful remote Actions run is required before treating the build as verified. Phira import/playback compatibility still needs a real-device test.
