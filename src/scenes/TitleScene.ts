import Phaser from 'phaser';
import { makeTextures, characterAnims } from '../art/textures';
import { Store } from '../systems/Store';
import { audio } from '../systems/Audio';
import { C, FONT, SERIF, Menu, drawBackdrop } from '../ui/theme';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    makeTextures(this);
    characterAnims(this);
    const s = Store.settings();
    audio.init(s.volume, s.muted, s.music);
    drawBackdrop(this, { warm: 0x3a2130, cool: 0x1e2140 });

    const w = this.scale.width;
    const h = this.scale.height;

    // two characters on the horizon
    const asha = this.add.sprite(w * 0.34, h - 96, 'asha_0').setScale(2.6).setDepth(2);
    const noor = this.add.sprite(w * 0.66, h - 96, 'noor_0').setScale(2.6).setDepth(2).setFlipX(true);
    this.add.image(w * 0.34, h - 150, 'glow').setScale(2.2).setTint(0xff9d5c).setAlpha(0.18).setBlendMode(Phaser.BlendModes.ADD).setDepth(1);
    this.add.image(w * 0.66, h - 150, 'glow').setScale(2.2).setTint(0x6f8cff).setAlpha(0.18).setBlendMode(Phaser.BlendModes.ADD).setDepth(1);
    if (!s.reducedMotion) {
      this.tweens.add({ targets: asha, y: '-=6', duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.tweens.add({ targets: noor, y: '-=6', duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    this.add.text(w / 2, 130, 'Until We Meet', { fontFamily: SERIF, fontSize: '76px', color: C.cream }).setOrigin(0.5).setDepth(3);
    this.add.text(w / 2, 196, 'Two hearts. One journey.', { fontFamily: FONT, fontSize: '17px', color: C.dim }).setOrigin(0.5).setDepth(3);

    const save = Store.load();
    const hasProgress = save.unlocked > 1 || Object.values(save.chapters ?? {}).some((c) => c?.done);
    const startChapter = Math.min(save.current || 1, save.unlocked);

    const menu = new Menu(this, w / 2, 300, 56);
    menu.add({
      label: hasProgress ? (save.chapters?.['5']?.done ? 'Replay the final chapter' : `Continue — Chapter ${startChapter}`) : 'Begin',
      onSelect: () => this.start(startChapter),
    });
    menu.add({ label: 'Chapters', hint: 'Replay any chapter you have reached', onSelect: () => this.scene.start('Chapters') });
    menu.add({ label: 'How to Play', onSelect: () => this.scene.start('HowTo') });
    menu.add({ label: 'Settings', onSelect: () => this.scene.start('Settings') });
    if (save.chapters?.['5']?.done) {
      menu.add({ label: 'Ending', hint: 'Watch the reunion again', onSelect: () => this.scene.start('Ending') });
    }
    if (hasProgress) {
      menu.add({
        label: 'Start Over',
        hint: 'Clears saved progress',
        onSelect: () => {
          Store.resetAll();
          this.scene.restart();
        },
      });
    }

    this.add
      .text(w / 2, h - 28, 'WASD / arrows · SPACE switch · E interact · ESC pause        A small game about distance', {
        fontFamily: FONT,
        fontSize: '12px',
        color: '#6d5f72',
      })
      .setOrigin(0.5)
      .setDepth(3);

    this.input.once('pointerdown', () => audio.unlock());
    audio.startMusic('title');
  }

  private start(chapter: number) {
    audio.play('interact');
    this.cameras.main.fadeOut(400, 8, 6, 12);
    this.time.delayedCall(420, () => this.scene.start('Chapter', { chapter }));
  }
}
