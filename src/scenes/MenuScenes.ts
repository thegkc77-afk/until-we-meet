import Phaser from 'phaser';
import { makeTextures, characterAnims } from '../art/textures';
import { Store } from '../systems/Store';
import { audio } from '../systems/Audio';
import { getChapter } from '../levels';
import { C, FONT, SERIF, Menu, drawBackdrop } from '../ui/theme';

const W = 1280;
const H = 720;

function frame(scene: Phaser.Scene, title: string, subtitle?: string) {
  makeTextures(scene);
  characterAnims(scene);
  drawBackdrop(scene, { sparks: false });
  scene.add.text(64, 54, title, { fontFamily: SERIF, fontSize: '40px', color: C.cream }).setDepth(3);
  if (subtitle) scene.add.text(66, 104, subtitle, { fontFamily: FONT, fontSize: '13px', color: C.dim }).setDepth(3);
  scene.add.rectangle(64, 132, 200, 2, 0xffcb9a, 0.5).setOrigin(0).setDepth(3);
}

export class HowToScene extends Phaser.Scene {
  constructor() {
    super('HowTo');
  }

  create() {
    frame(this, 'How to Play', 'Two worlds. One journey. Neither of you can finish alone.');

    const rows: [string, string][] = [
      ['MOVE', 'WASD or arrow keys. W / ↑ also jumps. On touch: the pads in the corners.'],
      ['TRADE PLACES', 'SPACE swaps which of the two you are steering. The other one stays exactly where you left her.'],
      ['TOUCH THE WORLD', 'E interacts: light lanterns, pull switches, pick up memories, read what is left behind.'],
      ['STEP BACK', 'R returns both of you to the last safe place. Nothing is lost.'],
      ['THE TRICK', 'What one of you does happens in the other\'s world. A plate under Asha\'s feet lifts Noor\'s gate. Park her there, then move the other.'],
      ['NEVER STUCK', 'Every chapter can be finished from any state. If a gate closes, the plate is still somewhere you can reach.'],
      ['PAUSE', 'ESC or the II button. Sound and motion options live in Settings.'],
    ];
    rows.forEach(([k, v], i) => {
      const y = 180 + i * 62;
      this.add.text(66, y, k, { fontFamily: FONT, fontSize: '14px', color: C.warm }).setDepth(3);
      this.add.text(66, y + 20, v, { fontFamily: SERIF, fontSize: '17px', color: C.cream, wordWrap: { width: 760 } }).setDepth(3);
    });

    const menu = new Menu(this, W / 2, 640, 46);
    menu.add({ label: 'Back', onSelect: () => this.scene.start('Title') });
  }
}

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }

  create() {
    frame(this, 'Settings', 'Saved on this device.');

    const s = Store.settings();
    const y = 220;

    // volume
    this.add.text(66, y, 'VOLUME', { fontFamily: FONT, fontSize: '14px', color: C.warm }).setDepth(3);
    const track = this.add.rectangle(66, y + 40, 320, 10, 0xffffff, 0.14).setOrigin(0, 0.5).setDepth(3);
    const fill = this.add.rectangle(66, y + 40, 320 * s.volume, 10, 0xffcb9a, 0.85).setOrigin(0, 0.5).setDepth(4);
    const pct = this.add.text(400, y + 30, `${Math.round(s.volume * 100)}%`, { fontFamily: FONT, fontSize: '13px', color: C.dim }).setDepth(4);
    track.setInteractive({ useHandCursor: true });
    track.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const v = Phaser.Math.Clamp((p.x - 66) / 320, 0, 1);
      const cur = Store.settings();
      cur.volume = v;
      cur.muted = false;
      Store.saveSettings(cur);
      audio.setVolume(v);
      audio.setMuted(false);
      audio.play('interact');
      fill.width = 320 * v;
      pct.setText(`${Math.round(v * 100)}%`);
    });

    const toggle = (label: string, get: () => boolean, set: (v: boolean) => void) => {
      const t = this.add.text(66, 0, '', { fontFamily: FONT, fontSize: '16px', color: C.cream }).setDepth(3);
      const refresh = () => t.setText(`${label}   ${get() ? '[ ON ]' : '[ OFF ]'}`);
      refresh();
      t.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        set(!get());
        audio.play('interact');
        refresh();
      });
      return t;
    };

    toggle('MUTE', () => Store.settings().muted, (v) => {
      const cur = Store.settings();
      cur.muted = v;
      Store.saveSettings(cur);
      audio.setMuted(v);
    }).setY(330);

    toggle('MUSIC (score under the sound effects)', () => Store.settings().music, (v) => {
      const cur = Store.settings();
      cur.music = v;
      Store.saveSettings(cur);
      audio.setMusicEnabled(v);
    }).setY(352);

    toggle('REDUCED MOTION (no shake, flashes, bobbing)', () => Store.settings().reducedMotion, (v) => {
      const cur = Store.settings();
      cur.reducedMotion = v;
      Store.saveSettings(cur);
    }).setY(398);

    toggle('TOUCH HINTS', () => Store.settings().touchHints, (v) => {
      const cur = Store.settings();
      cur.touchHints = v;
      Store.saveSettings(cur);
    }).setY(444);

    this.add
      .text(66, 508, 'Progress is saved automatically when a chapter ends.', { fontFamily: SERIF, fontSize: '15px', color: C.dim })
      .setDepth(3);

    const menu = new Menu(this, W / 2, 570, 46);
    menu.add({
      label: 'Clear saved progress',
      hint: 'Unlocks reset to Chapter 1',
      onSelect: () => {
        Store.resetAll();
        this.scene.restart();
      },
    });
    menu.add({ label: 'Back', onSelect: () => this.scene.start('Title') });
  }
}

export class ChapterSelectScene extends Phaser.Scene {
  constructor() {
    super('Chapters');
  }

  create() {
    frame(this, 'Chapters', 'Replay anything you have reached.');
    const save = Store.load();
    const menu = new Menu(this, W / 2, 220, 74);
    for (let i = 1; i <= 5; i++) {
      const ch = getChapter(i);
      const unlocked = i <= save.unlocked;
      const prog = save.chapters?.[String(i)];
      menu.add({
        label: `${i}. ${ch.title}`,
        hint: unlocked ? `${ch.subtitle}${prog?.done ? '  ·  completed' : ''}  ·  memories ${prog?.fragments?.length ?? 0}` : 'locked',
        enabled: unlocked,
        onSelect: () => this.scene.start('Chapter', { chapter: i }),
      });
    }
    menu.add({ label: 'Back', onSelect: () => this.scene.start('Title') });
  }
}

export class PauseScene extends Phaser.Scene {
  constructor() {
    super('Pause');
  }

  create(data: { chapter: number }) {
    this.add.rectangle(0, 0, W, H, 0x08060c, 0.72).setOrigin(0);
    this.add.text(W / 2, 160, 'Paused', { fontFamily: SERIF, fontSize: '48px', color: C.cream }).setOrigin(0.5);
    this.add.text(W / 2, 208, `Chapter ${data.chapter} · ${getChapter(data.chapter).title}`, { fontFamily: FONT, fontSize: '13px', color: C.dim }).setOrigin(0.5);

    const menu = new Menu(this, W / 2, 280, 54);
    menu.add({ label: 'Resume', onSelect: () => this.resumeGame() });
    menu.add({
      label: 'Restart chapter',
      onSelect: () => {
        this.scene.stop('UI');
        this.scene.stop();
        this.scene.stop('Chapter');
        this.scene.start('Chapter', { chapter: data.chapter });
      },
    });
    menu.add({ label: 'How to Play', onSelect: () => this.scene.start('HowTo') });
    menu.add({ label: 'Settings', onSelect: () => this.scene.start('Settings') });
    menu.add({
      label: 'Quit to title',
      onSelect: () => {
        this.scene.stop('UI');
        this.scene.stop('Chapter');
        this.scene.stop();
        this.scene.start('Title');
      },
    });

    audio.duck(true);
    this.input.keyboard?.on('keydown-ESC', () => this.resumeGame());
    this.input.keyboard?.on('keydown-P', () => this.resumeGame());
    this.events.once('shutdown', () => audio.duck(false));
  }

  private resumeGame() {
    audio.duck(false);
    this.scene.resume('Chapter');
    this.scene.stop();
  }
}

export class ChapterCompleteScene extends Phaser.Scene {
  constructor() {
    super('ChapterComplete');
  }

  create(data: { chapter: number; fragments: string[] }) {
    makeTextures(this);
    const ch = getChapter(data.chapter);
    drawBackdrop(this, { warm: 0x3a2130, cool: 0x2a2350 });
    audio.startMusic('title');

    this.add.text(W / 2, 150, `Chapter ${ch.id} complete`, { fontFamily: FONT, fontSize: '16px', color: C.warm }).setOrigin(0.5);
    this.add.text(W / 2, 210, ch.title, { fontFamily: SERIF, fontSize: '52px', color: C.cream }).setOrigin(0.5);
    this.add.text(W / 2, 286, ch.memory ?? '', { fontFamily: SERIF, fontSize: '20px', color: C.dim, align: 'center', wordWrap: { width: 760 } }).setOrigin(0.5);

    ch.outro.forEach((line, i) => {
      this.add
        .text(W / 2, 340 + i * 30, line, { fontFamily: SERIF, fontSize: '18px', color: '#d9c7bb', align: 'center', wordWrap: { width: 800 } })
        .setOrigin(0.5);
    });

    this.add
      .text(W / 2, 460, `memories carried: ${data.fragments.length}`, { fontFamily: FONT, fontSize: '13px', color: C.dim })
      .setOrigin(0.5);

    const menu = new Menu(this, W / 2, 520, 52);
    if (data.chapter < 5) {
      menu.add({
        label: `Continue to Chapter ${data.chapter + 1}`,
        onSelect: () => {
          this.scene.start('Chapter', { chapter: data.chapter + 1 });
        },
      });
    } else {
      menu.add({ label: 'See the ending', onSelect: () => this.scene.start('Ending') });
    }
    menu.add({ label: 'Replay chapter', onSelect: () => this.scene.start('Chapter', { chapter: data.chapter }) });
    menu.add({ label: 'Title', onSelect: () => this.scene.start('Title') });
  }
}

export class EndingScene extends Phaser.Scene {
  constructor() {
    super('Ending');
  }

  create() {
    makeTextures(this);
    characterAnims(this);
    const reduce = Store.settings().reducedMotion;

    // sunrise: the sky warms from the horizon up
    const sky = this.add.graphics().setDepth(-10);
    sky.fillGradientStyle(0x241a2e, 0x2a2140, 0xd0704a, 0x53293c, 1);
    sky.fillRect(0, 0, W, H);
    const band = this.add.graphics().setDepth(-9);
    band.fillGradientStyle(0xff9d5c, 0xff9d5c, 0xff9d5c, 0xff9d5c, 0, 0, 0.5, 0.5);
    band.fillRect(0, H - 340, W, 250);
    this.add.circle(W / 2, H - 300, 34, 0xffe6c0, 0.85).setDepth(-9);
    const sun = this.add.image(W / 2, H - 300, 'glow').setScale(2.2).setTint(0xffb070).setAlpha(0.55).setBlendMode(Phaser.BlendModes.ADD).setDepth(-9);
    const ground = this.add.rectangle(W / 2, H - 96, W, 10, 0x2a1b22, 1).setDepth(-8);
    this.add.rectangle(W / 2, H - 91, W, 2, 0xffd9a0, 0.55).setDepth(-7);

    if (!reduce) {
      this.tweens.add({ targets: sun, scale: 2.6, alpha: 0.75, duration: 6000, ease: 'Sine.easeOut' });
      this.add
        .particles(W / 2, H - 60, 'spark', {
          x: { min: -W / 2, max: W / 2 },
          y: { min: -40, max: 40 },
          lifespan: 5200,
          speedY: { min: -40, max: -14 },
          speedX: { min: -8, max: 8 },
          scale: { min: 0.15, max: 0.5 },
          alpha: { start: 0.6, end: 0 },
          quantity: 1,
          frequency: 160,
          tint: [0xffd9a0, 0xffb27a],
          blendMode: Phaser.BlendModes.ADD,
        })
        .setDepth(-6);
    }

    // the two of them walk to the middle
    const meet = W / 2;
    const asha = this.add.sprite(meet - 300, H - 96, 'asha_0').setScale(2.8).setOrigin(0.5, 1).setDepth(2);
    const noor = this.add.sprite(meet + 300, H - 96, 'noor_0').setScale(2.8).setOrigin(0.5, 1).setDepth(2).setFlipX(true);

    const arrive = () => {
      asha.stop().setTexture('asha_0');
      noor.stop().setTexture('noor_0');
      const burst = this.add.image(meet, H - 140, 'glow').setScale(0.6).setTint(0xfff1d0).setAlpha(0.9).setBlendMode(Phaser.BlendModes.ADD).setDepth(3);
      this.tweens.add({ targets: burst, scale: 4, alpha: 0, duration: 1400, ease: 'Sine.easeOut' });
      audio.play('frag');
    };

    const showLines = () => {
      lines.forEach(([text, color], i) => {
        const t = this.add
          .text(W / 2, 150 + i * 46, text, { fontFamily: SERIF, fontSize: i === 2 ? '34px' : '22px', color, align: 'center' })
          .setOrigin(0.5)
          .setDepth(5)
          .setAlpha(0);
        this.tweens.add({ targets: t, alpha: 1, duration: 900, delay: 500 + i * 1100 });
      });
      this.tweens.add({ targets: foot, alpha: 1, duration: 900, delay: 3600 });
      this.time.delayedCall(4200, () => {
        const menu = new Menu(this, W / 2, 392, 46);
        menu.add({ label: 'Replay Chapter 5', onSelect: () => this.scene.start('Chapter', { chapter: 5 }) });
        menu.add({ label: 'Chapters', onSelect: () => this.scene.start('Chapters') });
        menu.add({ label: 'Title', onSelect: () => this.scene.start('Title') });
      });
    };

    if (reduce) {
      asha.setPosition(meet - 34, H - 96);
      noor.setPosition(meet + 34, H - 96);
      showLines();
    } else {
      asha.play('asha_walk', true);
      noor.play('noor_walk', true);
      this.tweens.add({
        targets: asha,
        x: meet - 34,
        duration: 3600,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          arrive();
          showLines();
        },
      });
      this.tweens.add({ targets: noor, x: meet + 34, duration: 3600, ease: 'Sine.easeInOut' });
    }

    const lines: [string, string][] = [
      ['Noor: You are warm.', '#a9c4ff'],
      ['Asha: You are here.', '#ffcb9a'],
      ['Two hearts. One journey.', '#f7e6d2'],
    ];
    const foot = this.add
      .text(W / 2, H - 40, 'Until We Meet  ·  a small game about distance', { fontFamily: FONT, fontSize: '13px', color: '#b49a86' })
      .setOrigin(0.5)
      .setDepth(5)
      .setAlpha(0);

    audio.startMusic('ending');
    this.input.once('pointerdown', () => audio.unlock());
  }
}
