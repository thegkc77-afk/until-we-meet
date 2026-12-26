import Phaser from 'phaser';
import { WORLD_W } from '../levels/types';
import { inputState } from '../systems/inputState';
import { Store } from '../systems/Store';
import { audio } from '../systems/Audio';

const FONT = '"Courier New", monospace';
const SERIF = 'Georgia, "Times New Roman", serif';

export class UIScene extends Phaser.Scene {
  private chapterId = 1;
  private dialogue!: Phaser.GameObjects.Text;
  private dialogueBg!: Phaser.GameObjects.Rectangle;
  private queue: string[] = [];
  private showingUntil = 0;
  private activeLabel!: Phaser.GameObjects.Text;
  private chargeBar!: Phaser.GameObjects.Rectangle;
  private chargeBg!: Phaser.GameObjects.Rectangle;
  private chapterScene?: Phaser.Scene;
  private touchLayer!: Phaser.GameObjects.Container;

  constructor() {
    super('UI');
  }

  init(data: { chapter?: number }) {
    this.chapterId = data?.chapter ?? 1;
  }

  create() {
    this.chapterScene = this.scene.get('Chapter');
    const touch = navigator.maxTouchPoints > 0 || window.innerWidth < 900 || /[?&]touch=1/.test(location.search);

    // divider between the two worlds
    this.add.rectangle(WORLD_W, 360, 2, 720, 0xffffff, 0.08).setDepth(1);
    this.add.rectangle(WORLD_W, 0, 2, 720, 0x000000, 0.6).setDepth(2);

    // top bar
    this.add.rectangle(0, 0, 1280, 46, 0x0b0810, 0.72).setOrigin(0).setDepth(3);
    const ch = this.chapterId;
    this.add
      .text(20, 12, `CHAPTER ${ch}  ·  ${this.chapterTitle(ch)}`, {
        fontFamily: SERIF,
        fontSize: '17px',
        color: '#f3d9be',
      })
      .setDepth(4);
    this.add
      .text(20, 12, `CHAPTER ${ch}  ·  ${this.chapterTitle(ch)}`, {
        fontFamily: SERIF,
        fontSize: '17px',
        color: '#f3d9be',
      })
      .setDepth(4)
      .setVisible(false);

    this.activeLabel = this.add
      .text(640, 14, '', { fontFamily: FONT, fontSize: '16px', color: '#ffffff' })
      .setOrigin(0.5, 0)
      .setDepth(4);

    // right side buttons
    this.iconButton(1150, 23, 'II', () => this.chapterScene?.events.emit('ui-pause'));
    const s = Store.settings();
    this.iconButton(1200, 23, s.muted ? 'OFF' : 'SND', () => {
      const cur = Store.settings();
      cur.muted = !cur.muted;
      Store.saveSettings(cur);
      audio.setMuted(cur.muted);
      this.scene.restart({ chapter: this.chapterId });
    });
    this.iconButton(1250, 23, '?', () => this.chapterScene?.events.emit('ui-help'));

    // door charge
    this.chargeBg = this.add.rectangle(640, 52, 220, 6, 0xffffff, 0.15).setDepth(4).setVisible(false);
    this.chargeBar = this.add.rectangle(640 - 110, 52, 0, 6, 0xffd9a0, 0.95).setOrigin(0, 0.5).setDepth(5).setVisible(false);

    // dialogue
    const dialogueY = touch ? 432 : 620;
    this.dialogueBg = this.add.rectangle(640, dialogueY, 900, 54, 0x0b0810, 0.78).setDepth(4).setVisible(false);
    this.dialogue = this.add
      .text(640, dialogueY, '', {
        fontFamily: SERIF,
        fontSize: '21px',
        color: '#fbeedd',
        align: 'center',
        wordWrap: { width: 840 },
      })
      .setOrigin(0.5)
      .setDepth(5)
      .setVisible(false);

    if (touch) this.buildTouchControls();
    this.updateActive();

    const scene = this.chapterScene;
    scene.events.on('dialogue', (t: string) => this.say(t));
    scene.events.on('active-change', () => this.updateActive());
    scene.events.on('door-charge', (v: number) => {
      this.chargeBg.setVisible(v > 0);
      this.chargeBar.setVisible(v > 0);
      this.chargeBar.width = 220 * v;
    });
    scene.events.on('ui-pause', () => (scene as unknown as { openPause: () => void }).openPause());
    scene.events.on('ui-help', () => this.say('WASD / arrows to move · SPACE to trade places · E to touch the world · R to step back · ESC to pause'));

    this.events.once('shutdown', () => {
      scene.events.off('dialogue');
      scene.events.off('active-change');
      scene.events.off('door-charge');
    });
  }

  private chapterTitle(id: number) {
    return ['The First Meeting', 'The Connection', 'The Distance', 'The Misunderstanding', 'The Reunion'][id - 1] ?? '';
  }

  private iconButton(x: number, y: number, label: string, cb: () => void) {
    const r = this.add.rectangle(x, y, 38, 30, 0xffffff, 0.08).setDepth(4).setStrokeStyle(1, 0xffffff, 0.18);
    this.add.text(x, y, label, { fontFamily: FONT, fontSize: label.length > 2 ? '11px' : '15px', color: '#e9d7c2' }).setOrigin(0.5).setDepth(5);
    r.setInteractive({ useHandCursor: true }).on('pointerdown', cb);
    return r;
  }

  private updateActive() {
    const st = (this.chapterScene as unknown as { getState?: () => { active: string } })?.getState?.();
    const a = st?.active ?? 'asha';
    this.activeLabel.setText(a === 'asha' ? '◀ ASHA   ·   warm world   ·   SPACE to trade' : 'NOOR   ·   cool world   ·   SPACE to trade ▶');
    this.activeLabel.setColor(a === 'asha' ? '#ffcb9a' : '#a9c4ff');
  }

  private say(text: string) {
    if (!text) return;
    this.queue.push(text);
    if (this.time.now > this.showingUntil) this.next();
  }

  private next() {
    const text = this.queue.shift();
    if (!text) {
      this.dialogue.setVisible(false);
      this.dialogueBg.setVisible(false);
      this.showingUntil = 0;
      return;
    }
    this.dialogue.setText(text).setVisible(true);
    this.dialogueBg.setVisible(true).setSize(Math.max(360, this.dialogue.width + 48), this.dialogue.height + 26);
    const hold = Phaser.Math.Clamp(1600 + text.length * 34, 2200, 5200);
    this.showingUntil = this.time.now + hold;
    this.time.delayedCall(hold, () => this.next());
  }

  private buildTouchControls() {
    this.touchLayer = this.add.container(0, 0).setDepth(20);
    const mk = (x: number, y: number, label: string, size: number, onDown: () => void, onUp?: () => void) => {
      const c = this.add.circle(x, y, size, 0xffffff, 0.09).setStrokeStyle(2, 0xffffff, 0.22);
      const t = this.add.text(x, y, label, { fontFamily: FONT, fontSize: `${Math.round(size * 0.7)}px`, color: '#f0e2d0' }).setOrigin(0.5);
      c.setInteractive({ useHandCursor: true });
      c.on('pointerdown', () => {
        c.setFillStyle(0xffffff, 0.2);
        onDown();
      });
      const up = () => {
        c.setFillStyle(0xffffff, 0.09);
        onUp?.();
      };
      c.on('pointerup', up);
      c.on('pointerout', up);
      c.on('pointerupoutside', up);
      this.touchLayer.add([c, t]);
    };

    mk(66, 668, '◀', 32, () => (inputState.left = true), () => (inputState.left = false));
    mk(150, 668, '▶', 32, () => (inputState.right = true), () => (inputState.right = false));
    mk(66, 584, '▲', 24, () => inputState.press('jump'));

    mk(1214, 668, 'E', 32, () => inputState.press('interact'));
    mk(1130, 668, '⇄', 28, () => inputState.press('switch'));
    mk(1046, 668, '↺', 22, () => (this.chapterScene as unknown as { retry: () => void }).retry());
  }
}
