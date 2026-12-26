# Until We Meet

Two hearts. One journey. A two-world pixel puzzle-adventure that runs in the browser.

**Play: https://thegkc77-afk.github.io/until-we-meet/**

Asha lives in a warm world, Noor in a cool one, and neither can finish alone: what one does changes the other's world. Five chapters, cross-world puzzles, memories to collect, and a reunion.

Built with Phaser 3, TypeScript and Vite. No backend, no login, no paid services: progress and settings live in `localStorage`.

## Run it

    npm install
    npm run dev        # http://localhost:5173
    npm run build      # type check + static build into dist/
    npm run preview    # serve the built game
    npm run check      # TypeScript only

`dist/` is a plain static build, so it also drops straight onto itch.io HTML5.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | A / D or left / right | left pad |
| Jump | W or up | jump button |
| Trade places | Space | switch button |
| Interact | E | E button |
| Retry from checkpoint | R | retry button |
| Pause | Esc / P | pause button |

Both worlds are on screen at once: Asha on the left (warm), Noor on the right (cool). Trading places does not move anyone, so you can park one character on a pressure plate and walk the other through the gate it holds open.

## How the puzzles work

Every chapter is data (`src/levels/*.ts`); the engine reads it and builds both worlds.

- **plate** writes a named signal while a character of that world stands on it.
- **lever** latches a signal on or off when interacted with.
- **gate** is solid while its signal is off.
- **latchOf** makes a synchronised switch: it opens for good once every listed signal was true at the same moment.
- **hidden** tiles are routes that only exist while the other world's signal is on.
- **frag** memories are picked up with E; **pedestal** accepts them only in the right story order.
- **door** needs both characters standing on their own door at once; **reunion** needs both in the same place in their two worlds.
- Falling into a pit returns you to the last checkpoint, so no state is unrecoverable.

Level maps are built with `MapBuilder` (20 x 22 tiles of 32px), so adding a chapter means adding data, not code.

## Project layout

    src/
      main.ts               game config and scene list
      art/textures.ts       procedural pixel art (characters, tiles, glow, particles)
      entities/Character.ts movement, animation, respawn
      levels/               level schema, map builder, chapter data (1-5)
      scenes/ChapterScene.ts  the game: worlds, physics, signals, interactions
      scenes/UIScene.ts       HUD, dialogue, touch controls
      scenes/MenuScenes.ts    how to play, settings, chapters, pause, complete, ending
      scenes/TitleScene.ts    title screen
      systems/              save, settings, audio and music, shared input state
      ui/theme.ts           palette, backdrop, menu widget

## Music and sound

No audio files, no samples, no third-party tracks. Every sound and every note is synthesised at runtime in `src/systems/Audio.ts`, so there is nothing to license or attribute and nothing that can be content-claimed.

Six loops, one per mood: title, station, garden, city, maze, bridge, ending. Each is a short chord progression with a pad, bass and arpeggio (plus a noise bed for rain), and loops by construction because the progression wraps back to bar one. The score sits about 8 dB under the sound effects, ducks while paused, and can be switched off in Settings.

## Deploy

`.github/workflows/deploy.yml` runs on every push to `main`: install, type check, build, then publish `dist/` to GitHub Pages.
