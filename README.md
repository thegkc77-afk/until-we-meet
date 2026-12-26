# Until We Meet

Two hearts. One journey. A two-world pixel puzzle-adventure that runs in the browser.

**Play: https://thegkc77-afk.github.io/until-we-meet/**

Built with Phaser 3, TypeScript and Vite. Five chapters, two characters in parallel worlds, cross-world puzzles, localStorage save, keyboard and touch controls, and a score synthesised at runtime.

## Source

The full project lives in `project.tar.gz.b64` (base64 of a gzipped tarball), because this repository was published from a machine without git credentials.

    base64 -d project.tar.gz.b64 > project.tar.gz
    tar xzf project.tar.gz
    npm install
    npm run dev

`README.md` inside the tarball has the full guide: structure, controls, puzzle systems, test harness.

## Deploy

`.github/workflows/deploy.yml` unpacks the source, runs `npm ci && npm run build`, and publishes `dist/` to GitHub Pages on every push to `main`.

## Audio

No audio files, no samples, no third-party tracks. Music and effects are generated in code (`src/systems/Audio.ts`), so there is nothing to license or attribute.
