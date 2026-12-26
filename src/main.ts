import Phaser from 'phaser';
import { TitleScene } from './scenes/TitleScene';
import { ChapterScene } from './scenes/ChapterScene';
import { UIScene } from './scenes/UIScene';
import { inputState } from './systems/inputState';
import { audio } from './systems/Audio';
import { HowToScene, SettingsScene, ChapterSelectScene, PauseScene, ChapterCompleteScene, EndingScene } from './scenes/MenuScenes';

const config: Phaser.Types.Core.GameConfig = {
  type: /[?&]canvas=1/.test(location.search) ? Phaser.CANVAS : Phaser.AUTO,
  parent: 'game',
  width: 1280,
  height: 720,
  backgroundColor: '#0d0a12',
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: { gravity: { x: 0, y: 1200 }, debug: false },
  },
  fps: /[?&]fixedloop=1/.test(location.search)
    ? { target: 60, forceSetTimeOut: true, min: 30 }
    : { target: 60, min: 30 },
  scene: [TitleScene, ChapterScene, UIScene, HowToScene, SettingsScene, ChapterSelectScene, PauseScene, ChapterCompleteScene, EndingScene],
};

const game = new Phaser.Game(config);

const boot = document.getElementById('boot');
if (boot) boot.remove();
game.events.once('ready', () => {
  const el = document.getElementById('boot');
  if (el) el.remove();
});

window.addEventListener('contextmenu', (e) => e.preventDefault());

// Test hook: lets the automated playtest read real game state (never used by gameplay).
(window as unknown as { __UWM: unknown }).__UWM = {
  game,
  state: () => {
    const scene = game.scene.getScene('Chapter') as unknown as { getState?: () => unknown } | null;
    return scene?.getState?.() ?? null;
  },
  scenes: () => game.scene.getScenes(true).map((s) => s.scene.key),
  input: inputState,
  audio,
  scene: (key: string) => game.scene.getScene(key),
};
