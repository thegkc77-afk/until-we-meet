import Phaser from 'phaser';
import { audio } from '../systems/Audio';
import { Store } from '../systems/Store';

export const FONT = '"Courier New", monospace';
export const SERIF = 'Georgia, "Times New Roman", serif';

export const C = {
  warm: '#ffcb9a',
  warmHex: 0xffcb9a,
  cool: '#a9c4ff',
  coolHex: 0xa9c4ff,
  cream: '#f7e6d2',
  dim: '#9b8b9e',
  bg: 0x0d0a12,
  panel: 0x14101c,
};

export interface MenuItem {
  label: string;
  hint?: string;
  enabled?: boolean;
  onSelect: () => void;
}

/** Cinematic backdrop shared by every menu scene. */
export function drawBackdrop(scene: Phaser.Scene, opts: { warm?: number; cool?: number; sparks?: boolean } = {}) {
  const w = scene.scale.width;
  const h = scene.scale.height;
  const g = scene.add.graphics().setDepth(-10);
  const warm = opts.warm ?? 0x3a2130;
  const cool = opts.cool ?? 0x1e2140;
  g.fillGradientStyle(warm, cool, 0x120e1b, 0x0a0814, 1);
  g.fillRect(0, 0, w, h);
  // horizon glow
  g.fillStyle(0xffb27a, 0.07).fillCircle(w * 0.3, h * 0.78, 300);
  g.fillStyle(0x6f8cff, 0.07).fillCircle(w * 0.72, h * 0.78, 300);
  // distant city / garden silhouettes
  for (let i = 0; i < 18; i++) {
    const bw = 40 + ((i * 29) % 50);
    const bh = 40 + ((i * 53) % 110);
    g.fillStyle(0x0a0812, 0.75);
    g.fillRect(i * 74 - 20, h - 120 - bh, bw, bh + 40);
  }
  g.fillStyle(0x0a0812, 1).fillRect(0, h - 120, w, 120);

  if (opts.sparks !== false && !Store.settings().reducedMotion) {
    scene.add
      .particles(w / 2, h / 2, 'spark', {
        x: { min: -w / 2, max: w / 2 },
        y: { min: -h / 2, max: h / 2 },
        lifespan: 7000,
        speedX: { min: -10, max: 10 },
        speedY: { min: -22, max: -6 },
        scale: { min: 0.15, max: 0.5 },
        alpha: { start: 0.5, end: 0 },
        quantity: 1,
        frequency: 260,
        tint: [0xffd9a0, 0xa8c8ff],
        blendMode: Phaser.BlendModes.ADD,
      })
      .setDepth(-5);
  }
}

/** Vertical menu with keyboard + pointer support. */
export class Menu {
  private items: { label: string; hint?: string; text: Phaser.GameObjects.Text; hintText?: Phaser.GameObjects.Text; zone: Phaser.GameObjects.Rectangle; enabled: boolean; cb: () => void }[] = [];
  private index = 0;
  private baseY: number;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, x: number, baseY: number, gap = 52) {
    this.scene = scene;
    this.baseY = baseY;
    scene.input.keyboard?.on('keydown-UP', () => this.move(-1));
    scene.input.keyboard?.on('keydown-W', () => this.move(-1));
    scene.input.keyboard?.on('keydown-DOWN', () => this.move(1));
    scene.input.keyboard?.on('keydown-S', () => this.move(1));
    scene.input.keyboard?.on('keydown-ENTER', () => this.activate());
    scene.input.keyboard?.on('keydown-SPACE', () => this.activate());
    this.x = x;
    this.gap = gap;
  }

  private x: number;
  private gap: number;

  add(item: MenuItem) {
    const y = this.baseY + this.items.length * this.gap;
    const text = this.scene.add
      .text(this.x, y, item.label, { fontFamily: SERIF, fontSize: '26px', color: C.cream })
      .setOrigin(0.5)
      .setDepth(3);
    const hintText = item.hint
      ? this.scene.add.text(this.x, y + 22, item.hint, { fontFamily: FONT, fontSize: '12px', color: C.dim }).setOrigin(0.5).setDepth(3)
      : undefined;
    const zone = this.scene.add
      .rectangle(this.x, y + 6, Math.max(320, text.width + 80), 46, 0xffffff, 0.001)
      .setDepth(4)
      .setInteractive({ useHandCursor: true });
    const entry = { label: item.label, hint: item.hint, text, hintText, zone, enabled: item.enabled !== false, cb: item.onSelect };
    zone.on('pointerover', () => {
      this.index = this.items.indexOf(entry);
      this.paint();
    });
    zone.on('pointerdown', () => {
      audio.unlock();
      audio.play('interact');
      if (entry.enabled) entry.cb();
      else audio.play('error');
    });
    this.items.push(entry);
    this.paint();
    return this;
  }

  private move(dir: number) {
    if (this.items.length === 0) return;
    this.index = (this.index + dir + this.items.length) % this.items.length;
    audio.play('interact');
    this.paint();
  }

  private paint() {
    this.items.forEach((it, i) => {
      const sel = i === this.index;
      it.text.setColor(!it.enabled ? '#5c5060' : sel ? C.warm : C.cream);
      it.text.setScale(sel ? 1.04 : 1);
      it.text.setText(sel && it.enabled ? `▸ ${it.label} ◂` : it.label);
    });
  }

  private activate() {
    const it = this.items[this.index];
    if (!it) return;
    audio.unlock();
    if (!it.enabled) {
      audio.play('error');
      return;
    }
    audio.play('interact');
    it.cb();
  }
}

export function titleStyle(size: number, color = C.cream) {
  return { fontFamily: SERIF, fontSize: `${size}px`, color };
}
