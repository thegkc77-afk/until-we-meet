import Phaser from 'phaser';
import {
  COLS,
  ROWS,
  TILE,
  WORLD_H,
  WORLD_OFFSET_B,
  WORLD_W,
  worldOffset,
  type ChapterData,
  type ObjDef,
  type WorldId,
} from '../levels/types';
import { getChapter } from '../levels';
import { Character } from '../entities/Character';
import { makeTextures, characterAnims } from '../art/textures';
import { Store } from '../systems/Store';
import { audio, type TrackId } from '../systems/Audio';
import { inputState } from '../systems/inputState';

type ObjInst = {
  def: ObjDef;
  world: WorldId;
  x: number;
  y: number;
  w: number;
  h: number;
  g: Phaser.GameObjects.Graphics;
  img?: Phaser.GameObjects.Image;
  glow?: Phaser.GameObjects.Image;
  body?: Phaser.GameObjects.Rectangle;
  solid: boolean;
  on: boolean;
  pressed: boolean;
  done: boolean;
  text?: Phaser.GameObjects.Text;
};

function seedRng(seed: number) {
  let st = seed >>> 0;
  return () => {
    st = (st * 1664525 + 1013904223) >>> 0;
    return st / 4294967296;
  };
}

const TRACK_BY_AMBIENT: Record<string, TrackId> = {
  station: 'station',
  garden: 'garden',
  city: 'city',
  maze: 'maze',
  bridge: 'bridge',
};

function roman(n: number): string {
  return ['', 'I', 'II', 'III', 'IV', 'V'][n] ?? String(n);
}

const TILE_TEX: Record<string, string> = {
  station: 'tile_station',
  garden: 'tile_garden',
  city: 'tile_city',
  maze: 'tile_maze',
  bridge: 'tile_bridge',
};

export class ChapterScene extends Phaser.Scene {
  chapter!: ChapterData;
  asha!: Character;
  noor!: Character;
  active: 'asha' | 'noor' = 'asha';
  camA!: Phaser.Cameras.Scene2D.Camera;
  camB!: Phaser.Cameras.Scene2D.Camera;

  private solids!: Phaser.Physics.Arcade.StaticGroup;
  private objs: ObjInst[] = [];
  private hiddenTiles: { world: WorldId; signal: string; img: Phaser.GameObjects.Image; body: Phaser.Physics.Arcade.StaticBody }[] = [];
  private voids: { x: number; y: number; w: number; h: number; world: WorldId }[] = [];
  private signals = new Map<string, boolean>();
  private levers = new Map<string, boolean>();
  private latched = new Set<string>();
  private fragments = new Set<string>();
  private carried: string | null = null;
  private checkpointA = { x: 0, y: 0 };
  private checkpointB = { x: 0, y: 0 };
  private doorDwell = 0;
  private switching = false;
  private finished = false;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private promptText?: Phaser.GameObjects.Text;
  private nearObj: ObjInst | null = null;
  private reduceMotion = false;
  private lastSwitchAt = 0;
  private rain?: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor() {
    super('Chapter');
  }

  init(data: { chapter?: number }) {
    this.chapter = getChapter(data?.chapter ?? Store.load().current);
    this.active = 'asha';
    this.objs = [];
    this.hiddenTiles = [];
    this.voids = [];
    this.signals.clear();
    this.levers.clear();
    this.latched.clear();
    this.fragments.clear();
    this.carried = null;
    this.doorDwell = 0;
    this.switching = false;
    this.finished = false;
    this.nearObj = null;
    inputState.clear();
  }

  create() {
    makeTextures(this);
    characterAnims(this);
    const settings = Store.settings();
    audio.init(settings.volume, settings.muted, settings.music);
    this.reduceMotion = settings.reducedMotion;

    Store.setCurrent(this.chapter.id);

    this.physics.world.gravity.y = 1200;
    // test-only fast-forward (see README); normal play always runs at 1x
    const sp = parseFloat(new URLSearchParams(location.search).get('speed') ?? '1');
    if (sp > 1) this.physics.world.timeScale = 1 / Math.min(sp, 3);
    this.physics.world.setBounds(-200, -400, WORLD_OFFSET_B + WORLD_W + 400, WORLD_H + 800);

    this.buildAmbient();
    this.solids = this.physics.add.staticGroup();
    this.buildWorld('A');
    this.buildWorld('B');
    this.drawScenery('A');
    this.drawScenery('B');
    this.buildObjects();

    this.asha = new Character(this, worldOffset('A') + this.chapter.spawnA.x * TILE + 16, this.chapter.spawnA.y * TILE + 32, 'asha', 'A');
    this.noor = new Character(this, worldOffset('B') + this.chapter.spawnB.x * TILE + 16, this.chapter.spawnB.y * TILE + 32, 'noor', 'B');
    this.physics.add.collider(this.asha, this.solids);
    this.physics.add.collider(this.noor, this.solids);
    this.checkpointA = { x: this.asha.x, y: this.asha.y };
    this.checkpointB = { x: this.noor.x, y: this.noor.y };

    // cameras: two panes, one per world
    this.camA = this.cameras.main;
    this.camA.setViewport(0, 0, WORLD_W, WORLD_H);
    this.camA.setBounds(0, 0, WORLD_W, WORLD_H);
    this.camA.setZoom(1.1);
    this.camA.centerOn(WORLD_W / 2, WORLD_H - 704 / 2 / 1.1);
    this.camA.setBackgroundColor(this.chapter.ambient === 'garden' ? 0x101c18 : 0x0d0a12);
    this.camB = this.cameras.add(WORLD_W, 0, WORLD_W, WORLD_H);
    this.camB.setBounds(WORLD_OFFSET_B, 0, WORLD_W, WORLD_H);
    this.camB.setZoom(1.1);
    this.camB.centerOn(WORLD_OFFSET_B + WORLD_W / 2, WORLD_H - 704 / 2 / 1.1);
    this.camB.setBackgroundColor(this.chapter.ambient === 'garden' ? 0x0e1420 : 0x0b0d16);

    this.promptText = this.add
      .text(0, 0, '', {
        fontFamily: '"Courier New", monospace',
        fontSize: '13px',
        color: '#fff6e6',
        backgroundColor: 'rgba(12,9,16,0.82)',
        padding: { x: 6, y: 3 },
      })
      .setDepth(60)
      .setVisible(false);

    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE,R,ESC,P,M') as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;
    this.input.keyboard!.on('keydown', () => audio.unlock());

    this.events.on('char-step', () => audio.play('step'));
    this.scene.launch('UI', { chapter: this.chapter.id });
    this.events.emit('chapter-start', this.chapter);

    // opening lines, spaced out so nothing blocks play
    this.chapter.intro.forEach((line, i) => {
      this.time.delayedCall(700 + i * 2300, () => {
        if (!this.finished) this.events.emit('dialogue', line);
      });
    });

    audio.startMusic(TRACK_BY_AMBIENT[this.chapter.ambient] ?? 'station');

    this.cameras.main.fadeIn(600, 8, 6, 12);
  }

  /* ---------------------------------------------------------------- */
  /* world building                                                    */
  /* ---------------------------------------------------------------- */

  private buildWorld(world: WorldId) {
    const ox = worldOffset(world);
    const map = world === 'B' && this.chapter.mapB ? this.chapter.mapB : this.chapter.map;
    const tex = TILE_TEX[this.chapter.ambient] ?? 'tile_station';

    // one baked texture per world keeps the frame cheap on phones
    const rt = this.add.renderTexture(ox, 0, WORLD_W, WORLD_H).setOrigin(0).setDepth(1);
    const solidAt = (c: number, r: number) => {
      const ch = map[r]?.[c] ?? '.';
      return ch === '#' || ch === '=';
    };

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = map[r]?.[c] ?? '.';
        const x = c * TILE;
        const y = r * TILE;
        if (ch === '#' || ch === '=') {
          rt.draw(ch === '=' ? 'tile_bridge' : tex, x, y);
          const above = map[r - 1]?.[c] ?? '.';
          if (above !== '#' && above !== '=') rt.draw(`tiletop_${this.chapter.ambient}`, x, y);
          else {
            rt.fill(0x05040a, 0.82, x, y, TILE, TILE);
            rt.fill(0x05040a, 0.10, x, y + 24, TILE, 8);
          }
        }
        else if (ch === '^') this.voids.push({ x: ox + x, y, w: TILE, h: TILE, world });
      }
    }

    // pits: a dark drop with a lit rim, so a gap never reads as flat ground
    const vg = this.add.graphics().setDepth(0);
    for (const v of this.voids) {
      if (v.world !== world) continue;
      vg.fillStyle(0x030208, 0.92).fillRect(v.x, v.y, v.w, v.h);
      vg.fillStyle(this.colorFor(world, 0xffb27a, 0x8fa8ff), 0.22).fillRect(v.x, v.y, v.w, 3);
    }

    // collision: merge horizontal runs of solid tiles into single static bodies
    for (let r = 0; r < ROWS; r++) {
      let c = 0;
      while (c < COLS) {
        if (!solidAt(c, r)) {
          c++;
          continue;
        }
        let end = c;
        while (end + 1 < COLS && solidAt(end + 1, r)) end++;
        const w = (end - c + 1) * TILE;
        const rect = this.add.rectangle(ox + c * TILE + w / 2, r * TILE + TILE / 2, w, TILE);
        rect.setVisible(false);
        this.physics.add.existing(rect, true);
        this.solids.add(rect);
        c = end + 1;
      }
    }

    for (const h of this.chapter.hidden ?? []) {
      if (h.world !== world) continue;
      for (const [c, r] of h.cells) {
        const img = this.solids.create(ox + c * TILE + TILE / 2, r * TILE + TILE / 2, 'tile_bridge') as Phaser.Physics.Arcade.Image;
        img.setDepth(2).setAlpha(0).setTint(0xffe3b0);
        const body = img.body as Phaser.Physics.Arcade.StaticBody;
        body.setSize(TILE, TILE);
        body.updateFromGameObject();
        body.enable = false;
        this.hiddenTiles.push({ world, signal: h.signal, img, body });
      }
    }
  }

  private drawScenery(world: WorldId) {
    const ox = worldOffset(world);
    const g = this.add.graphics().setDepth(-6);
    const rnd = seedRng(this.chapter.id * 97 + (world === 'A' ? 13 : 71));
    const warm = world === 'A';
    const accent = warm ? 0xffb27a : 0x8fa8ff;
    const amb = this.chapter.ambient;

    // moon/sun and low fog give the sky depth
    const mx = ox + (warm ? 452 : 188);
    g.fillStyle(warm ? 0xffe6c0 : 0xd8e4ff, 0.08).fillCircle(mx, 190, 52);
    this.add.image(mx, 190, 'glow').setScale(3.6).setTint(warm ? 0xffd9a0 : 0xcfe0ff).setAlpha(0.18).setBlendMode(Phaser.BlendModes.ADD).setDepth(-7);
    g.fillStyle(warm ? 0xffe6c0 : 0xd8e4ff, 0.42).fillCircle(mx, 190, 24);
    g.fillStyle(accent, 0.05).fillRect(ox, 462, WORLD_W, 30);
    g.fillStyle(accent, 0.035).fillRect(ox, 432, WORLD_W, 22);

    // horizon haze + the light the world throws on the floor
    g.fillStyle(accent, 0.07).fillRect(ox, 380, WORLD_W, 200);
    g.fillStyle(warm ? 0xffb27a : 0x8fa8ff, 0.05).fillRect(ox, 120, WORLD_W, 460);

    const skyline = (layers: number, baseY: number, color: number, alpha: number, minH: number, maxH: number) => {
      for (let l = 0; l < layers; l++) {
        g.fillStyle(color, alpha - l * 0.06);
        let x = ox - 20;
        while (x < ox + WORLD_W + 40) {
          const w = 26 + rnd() * 54;
          const h = minH + rnd() * (maxH - minH);
          g.fillRect(x, baseY - h, w, h + 40);
          if (amb === 'city' && l === 0) {
            g.fillStyle(0xffd9a0, 0.28);
            for (let i = 0; i < 4; i++) {
              g.fillRect(x + 4 + (i % 2) * 10, baseY - h + 6 + Math.floor(i / 2) * 12, 3, 4);
            }
          }
          x += w + 6 + rnd() * 10;
        }
      }
    };

    if (amb === 'station') {
      skyline(2, 500, 0x1a1219, 0.9, 40, 110);
      // platform canopy
      g.fillStyle(0x1c1218, 1).fillRect(ox, 60, WORLD_W, 34);
      g.fillStyle(0x2a1c22, 1);
      for (let i = 0; i < 9; i++) g.fillRect(ox + 20 + i * 72, 92, 6, 40);
      g.fillStyle(0x120b10, 0.9).fillRect(ox, 94, WORLD_W, 6);
      // hanging lamps with bloom
      for (let i = 0; i < 4; i++) {
        const lx = ox + 96 + i * 150;
        g.fillStyle(0x0f0a10, 1).fillRect(lx - 1, 34, 2, 34);
        g.fillStyle(0xffd9a0, 0.95).fillCircle(lx, 72, 5);
        this.add.image(lx, 72, 'glow').setScale(1.1).setTint(0xffcf94).setAlpha(0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(-5);
      }
      // clock
      g.fillStyle(0x0f0a10, 1).fillCircle(ox + 320, 150, 20);
      g.fillStyle(0xf3d9be, 0.85).fillCircle(ox + 320, 150, 15);
      g.fillStyle(0x2a1c22, 1).fillRect(ox + 319, 142, 2, 9);
      g.fillRect(ox + 320, 149, 7, 2);
      // platform edge + rails
      g.fillStyle(0xffe0b0, 0.35).fillRect(ox + 32, 570, WORLD_W - 64, 2);
      g.fillStyle(0x0d080c, 0.9).fillRect(ox, 512, WORLD_W, 3);
      for (let i = 0; i < 8; i++) g.fillStyle(0x0d080c, 0.55).fillRect(ox + 40 + i * 74, 515, 3, 8);
      // benches and a suitcase left behind
      for (const bx of [ox + 120, ox + 430]) {
        g.fillStyle(0x2a1c22, 1).fillRect(bx, 548, 34, 4);
        g.fillStyle(0x1a1016, 1).fillRect(bx + 3, 552, 3, 10);
        g.fillRect(bx + 28, 552, 3, 10);
      }
      g.fillStyle(0x6b4a3a, 1).fillRect(ox + 300, 556, 14, 10);
    } else if (amb === 'garden') {
      skyline(3, 520, 0x14261d, 0.95, 60, 150);
      // hedges in front of the skyline
      for (let i = 0; i < 12; i++) {
        const hx = ox + 20 + i * 54;
        g.fillStyle(0x1c3327, 1).fillCircle(hx, 512, 26 + rnd() * 10);
      }
      // vines from the canopy
      for (let i = 0; i < 10; i++) {
        const vx = ox + 30 + i * 64 + rnd() * 20;
        const len = 60 + rnd() * 120;
        g.fillStyle(0x27402f, 0.9).fillRect(vx, 0, 2, len);
        g.fillStyle(0x7fd6a4, 0.55).fillCircle(vx + 1, len, 3);
      }
      // blossoms with bloom
      for (let i = 0; i < 5; i++) {
        const bx = ox + 70 + i * 120;
        const by = 300 + rnd() * 140;
        g.fillStyle(warm ? 0xffc48a : 0xa8c8ff, 0.9).fillCircle(bx, by, 6);
        this.add.image(bx, by, 'glow').setScale(0.9).setTint(warm ? 0xffd9a0 : 0xa8c8ff).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD).setDepth(-5);
      }
      g.fillStyle(0xffe0b0, 0.25).fillRect(ox + 32, 570, WORLD_W - 64, 2);
    } else if (amb === 'city') {
      skyline(4, 540, 0x0f1420, 0.95, 70, 190);
      // neon signs
      for (let i = 0; i < 4; i++) {
        const nx = ox + 60 + i * 140;
        const ny = 240 + rnd() * 120;
        const col = [0xff7a9a, 0x8fa8ff, 0xffd166, 0x7ae0c0][i % 4];
        g.fillStyle(col, 0.75).fillRect(nx, ny, 26, 10);
        this.add.image(nx + 13, ny + 5, 'glow').setScale(1.3).setTint(col).setAlpha(0.4).setBlendMode(Phaser.BlendModes.ADD).setDepth(-5);
      }
      // street lamps
      for (let i = 0; i < 3; i++) {
        const lx = ox + 140 + i * 180;
        g.fillStyle(0x11141d, 1).fillRect(lx, 470, 4, 106);
        g.fillStyle(0xffe0b0, 0.9).fillCircle(lx + 2, 468, 5);
        this.add.image(lx + 2, 470, 'glow').setScale(1.6).setTint(0xffd9a0).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD).setDepth(-5);
      }
      // wet street reflections
      g.fillStyle(accent, 0.10).fillRect(ox + 32, 574, WORLD_W - 64, 26);
      g.fillStyle(0xffffff, 0.22).fillRect(ox + 32, 572, WORLD_W - 64, 2);
    } else if (amb === 'maze') {
      skyline(2, 520, 0x171225, 0.95, 50, 140);
      // broken arches
      for (let i = 0; i < 3; i++) {
        const ax = ox + 90 + i * 190;
        g.lineStyle(6, 0x4a3c66, 0.8);
        g.beginPath();
        g.arc(ax, 430, 54, Math.PI, 0, false);
        g.strokePath();
        g.fillStyle(0x2b2340, 1).fillRect(ax - 56, 430, 8, 70);
        g.fillRect(ax + 48, 430, 8, 70);
      }
      // floating shards
      for (let i = 0; i < 8; i++) {
        const sx = ox + 40 + rnd() * 560;
        const sy = 180 + rnd() * 220;
        g.fillStyle(warm ? 0xffd9a0 : 0xb9d0ff, 0.55).fillTriangle(sx, sy - 7, sx + 6, sy, sx, sy + 7);
      }
      g.fillStyle(accent, 0.2).fillRect(ox + 32, 570, WORLD_W - 64, 2);
    } else {
      // sunrise bridge
      g.fillStyle(0xffb27a, 0.10).fillRect(ox, 300, WORLD_W, 276);
      g.fillStyle(0xffe0b0, 0.18).fillCircle(ox + WORLD_W / 2, 470, 90);
      this.add.image(ox + WORLD_W / 2, 470, 'glow').setScale(3.4).setTint(0xffc48a).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD).setDepth(-5);
      skyline(2, 500, 0x2a1b2a, 0.9, 40, 100);
      for (let i = 0; i < 5; i++) {
        const hx = ox + 40 + i * 140;
        g.fillStyle(0x3a2733, 0.9).fillCircle(hx, 500, 40 + rnd() * 20);
      }
      g.fillStyle(0xffe0b0, 0.3).fillRect(ox + 32, 570, WORLD_W - 64, 2);
    }

    // vignette on the outer edges of the pane
    const v = this.add.graphics().setDepth(18);
    v.fillGradientStyle(0x05030a, 0x05030a, 0x05030a, 0x05030a, 0.34, 0, 0.34, 0);
    v.fillRect(ox, 0, 44, WORLD_H);
    v.fillGradientStyle(0x05030a, 0x05030a, 0x05030a, 0x05030a, 0, 0.34, 0, 0.34);
    v.fillRect(ox + WORLD_W - 44, 0, 44, WORLD_H);
  }

  private buildObjects() {
    for (const def of this.chapter.objects) {
      const worlds: WorldId[] = def.world === 'both' || !def.world ? ['A', 'B'] : [def.world];
      for (const w of worlds) {
        const w2 = def.w ?? 1;
        const h2 = def.h ?? 1;
        const x = worldOffset(w) + def.x * TILE;
        const y = def.y * TILE;
        const inst: ObjInst = {
          def,
          world: w,
          x,
          y,
          w: w2 * TILE,
          h: h2 * TILE,
          g: this.add.graphics().setDepth(6),
          solid: def.kind === 'gate',
          on: false,
          pressed: false,
          done: false,
        };
        this.drawObj(inst);
        if (def.kind === 'frag') {
          inst.img = this.add.image(x + inst.w / 2, y + inst.h / 2, 'frag').setDepth(7);
          inst.glow = this.add.image(x + inst.w / 2, y + inst.h / 2, 'glow').setDepth(6).setScale(0.5).setTint(0xffd9a0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
          if (!this.reduceMotion) {
            this.tweens.add({ targets: [inst.img, inst.glow], y: '-=6', duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
          }
        }
        if (def.kind === 'pedestal') {
          this.add
            .text(x + inst.w / 2, y - 2, roman(def.order ?? 0), {
              fontFamily: 'Georgia, serif',
              fontSize: '15px',
              color: w === 'A' ? '#ffd9a0' : '#b9d0ff',
            })
            .setOrigin(0.5, 1)
            .setDepth(8);
        }
        if (def.kind === 'reunion') {
          inst.glow = this.add.image(x + inst.w / 2, y + inst.h / 2, 'glow').setDepth(5).setScale(2.4).setTint(0xffe3b0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.18);
        }
        this.objs.push(inst);
      }
    }
  }

  private colorFor(world: WorldId, warm = 0xffb27a, cool = 0x8fa8ff) {
    return world === 'A' ? warm : cool;
  }

  private drawObj(o: ObjInst) {
    const g = o.g;
    g.clear();
    const { x, y, w, h, def, world } = o;
    switch (def.kind) {
      case 'plate': {
        const col = this.colorFor(world);
        g.fillStyle(0x120e18, 0.9).fillRoundedRect(x + 2, y + h - 12, w - 4, 10, 4);
        g.fillStyle(col, o.pressed ? 0.95 : 0.5).fillRoundedRect(x + 4, y + h - (o.pressed ? 9 : 11), w - 8, 7, 3);
        g.lineStyle(1, col, 0.9).strokeRoundedRect(x + 4, y + h - 11, w - 8, 9, 3);
        break;
      }
      case 'lever': {
        const col = this.colorFor(world);
        g.fillStyle(0x1b1524, 1).fillRect(x + 6, y + 10, 4, h - 10);
        g.fillStyle(0x2b2233, 1).fillRect(x + 2, y + h - 6, 12, 6);
        g.fillStyle(col, o.on ? 1 : 0.45);
        g.fillCircle(x + 8, y + (o.on ? 12 : 20), 5);
        if (o.on) g.fillStyle(col, 0.25).fillCircle(x + 8, y + 12, 10);
        break;
      }
      case 'gate': {
        const col = this.colorFor(world);
        const open = o.on;
        g.fillStyle(col, open ? 0.06 : 0.16).fillRect(x, y, w, h);
        for (let i = 0; i < 4; i++) {
          const bx = x + 4 + i * (w / 4);
          g.fillStyle(col, open ? 0.18 : 0.85).fillRect(bx, y + (open ? 4 : 0), 3, h - (open ? 8 : 0));
        }
        g.lineStyle(2, col, open ? 0.25 : 0.8).strokeRect(x + 1, y + 1, w - 2, h - 2);
        break;
      }
      case 'door': {
        const col = this.colorFor(world, 0xffd0a0, 0xa8c8ff);
        g.fillStyle(0x14101c, 0.95).fillRect(x, y, w, h);
        g.fillStyle(col, o.on ? 0.85 : 0.28).fillRect(x + 4, y + 4, w - 8, h - 4);
        g.fillStyle(0x0f0b14, 1).fillRect(x + 10, y + 12, w - 20, h - 12);
        g.lineStyle(2, col, 0.9).strokeRect(x + 2, y + 2, w - 4, h - 4);
        break;
      }
      case 'checkpoint': {
        const col = this.colorFor(world, 0xffcf8a, 0x9fd0ff);
        g.fillStyle(0x1b1524, 1).fillRect(x + 12, y + 4, 3, h - 4);
        g.fillStyle(col, 0.9).fillTriangle(x + 15, y + 6, x + 28, y + 12, x + 15, y + 18);
        break;
      }
      case 'pedestal': {
        const col = this.colorFor(world, 0xffd7a8, 0xb9c8ff);
        g.fillStyle(0x1a1424, 1).fillRect(x + 6, y + 12, 20, h - 12);
        g.fillStyle(0x2a2036, 1).fillRect(x + 2, y + h - 8, 28, 8);
        g.lineStyle(1, col, o.on ? 1 : 0.4).strokeRect(x + 6, y + 12, 20, h - 12);
        if (o.on) g.fillStyle(col, 0.5).fillRect(x + 10, y + 4, 12, 8);
        break;
      }
      case 'sign': {
        g.fillStyle(0x1b1524, 1).fillRect(x + 12, y + 12, 3, h - 12);
        g.fillStyle(0x2e2536, 1).fillRect(x + 2, y + 4, 26, 12);
        g.lineStyle(1, this.colorFor(world), 0.7).strokeRect(x + 2, y + 4, 26, 12);
        break;
      }
      case 'reunion': {
        g.fillStyle(0xffe3b0, 0.06).fillRect(x, y, w, h);
        g.lineStyle(2, 0xffe3b0, 0.35).strokeRect(x + 1, y + 1, w - 2, h - 2);
        break;
      }
      case 'frag':
      case 'bridge':
      case 'mover':
      default:
        break;
    }
  }

  private buildAmbient() {
    const bg = this.add.graphics().setDepth(-10);
    const palettes: Record<string, [number, number, number, number]> = {
      station: [0x53373d, 0x241820, 0x252045, 0x141020],
      garden: [0x2a5544, 0x142a20, 0x2b2450, 0x120e20],
      city: [0x33415e, 0x151c2c, 0x222b47, 0x101420],
      maze: [0x3d3252, 0x1d172e, 0x2c2952, 0x120f20],
      bridge: [0x6b3a52, 0x2f1a28, 0x35386a, 0x1a1630],
    };
    const [aTop, aBot, bTop, bBot] = palettes[this.chapter.ambient] ?? palettes.station;
    for (const [world, top, bot] of [
      ['A', aTop, aBot],
      ['B', bTop, bBot],
    ] as [WorldId, number, number][]) {
      const ox = worldOffset(world);
      bg.fillGradientStyle(top, top, bot, bot, 1);
      bg.fillRect(ox, 0, WORLD_W, WORLD_H);
      // distant silhouettes
      for (let i = 0; i < 12; i++) {
        const bx = ox + i * 56 + (world === 'B' ? 18 : 0);
        const bh = 60 + ((i * 37) % 90);
        bg.fillStyle(bot, 0.55);
        bg.fillRect(bx, WORLD_H - 200 - bh, 44, bh);
      }
      // soft light pool from the sky
      const tint = world === 'A' ? 0xff9d5c : 0x6f8cff;
      bg.fillStyle(tint, 0.11);
      bg.fillRect(ox, 0, WORLD_W, WORLD_H);
    }

    // ambient particles
    if (this.chapter.ambient === 'city') {
      const mk = (world: WorldId) => {
        const ox = worldOffset(world);
        const e = this.add.particles(ox + WORLD_W / 2, 0, 'rain', {
          x: { min: -WORLD_W / 2, max: WORLD_W / 2 },
          y: -20,
          lifespan: 1100,
          speedY: { min: 520, max: 700 },
          speedX: { min: -60, max: -20 },
          scale: { min: 0.5, max: 1 },
          alpha: { start: 0.55, end: 0.1 },
          quantity: 1,
          frequency: 70,
        });
        e.setDepth(30);
        return e;
      };
      this.rain = mk('A');
      mk('B');
    } else if (this.chapter.ambient === 'garden') {
      for (const world of ['A', 'B'] as WorldId[]) {
        const ox = worldOffset(world);
        this.add
          .particles(ox + WORLD_W / 2, WORLD_H / 2, 'spark', {
            x: { min: -WORLD_W / 2, max: WORLD_W / 2 },
            y: { min: -WORLD_H / 2, max: WORLD_H / 2 },
            lifespan: 4200,
            speedX: { min: -12, max: 12 },
            speedY: { min: -18, max: -4 },
            scale: { min: 0.2, max: 0.55 },
            alpha: { start: 0, end: 0 },
            tint: world === 'A' ? 0xffcf8a : 0x9fd0ff,
            quantity: 1,
            frequency: 520,
            blendMode: Phaser.BlendModes.ADD,
            emitCallback: (p: Phaser.GameObjects.Particles.Particle) => {
              p.alpha = 0.7;
            },
          })
          .setDepth(29);
      }
    } else {
      for (const world of ['A', 'B'] as WorldId[]) {
        const ox = worldOffset(world);
        this.add
          .particles(ox + WORLD_W / 2, WORLD_H / 2, 'spark', {
            x: { min: -WORLD_W / 2, max: WORLD_W / 2 },
            y: { min: -WORLD_H / 2, max: WORLD_H / 2 },
            lifespan: 6000,
            speedX: { min: -8, max: 8 },
            speedY: { min: -10, max: 2 },
            scale: { min: 0.15, max: 0.35 },
            alpha: { start: 0.35, end: 0 },
            tint: world === 'A' ? 0xffc48a : 0xa8b8ff,
            quantity: 1,
            frequency: 900,
            blendMode: Phaser.BlendModes.ADD,
          })
          .setDepth(29);
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* update loop                                                       */
  /* ---------------------------------------------------------------- */

  private moveDir = 0;
  private wantJump = false;

  update(_time: number, deltaMs: number) {
    if (this.finished) return;
    const dt = Math.min(deltaMs, 50) / 1000;

    const k = this.keys;
    const left = k.A.isDown || k.LEFT.isDown || inputState.left;
    const right = k.D.isDown || k.RIGHT.isDown || inputState.right;
    this.moveDir = (left ? -1 : 0) + (right ? 1 : 0);

    if (Phaser.Input.Keyboard.JustDown(k.SPACE)) inputState.press('switch');
    if (Phaser.Input.Keyboard.JustDown(k.E)) inputState.press('interact');
    if (Phaser.Input.Keyboard.JustDown(k.W) || Phaser.Input.Keyboard.JustDown(k.UP)) inputState.press('jump');
    if (Phaser.Input.Keyboard.JustDown(k.R)) this.retry();
    if (Phaser.Input.Keyboard.JustDown(k.ESC) || Phaser.Input.Keyboard.JustDown(k.P)) this.openPause();

    if (inputState.consume('switch')) this.switchCharacter();
    if (inputState.consume('jump')) this.wantJump = true;
    if (inputState.consume('interact')) this.interact();

    const active = this.activeChar();
    const other = this.otherChar();
    active.drive(this.moveDir, this.wantJump);
    other.idle();
    this.wantJump = false;

    this.updateSignals(dt);
    this.checkHazards();
    this.checkCheckpoints();
    this.updatePrompt();
    this.checkDoors(dt);
  }

  activeChar(): Character {
    return this.active === 'asha' ? this.asha : this.noor;
  }

  otherChar(): Character {
    return this.active === 'asha' ? this.noor : this.asha;
  }

  switchCharacter() {
    if (this.switching || this.finished) return;
    const now = this.time.now;
    if (now - this.lastSwitchAt < 160) return;
    this.lastSwitchAt = now;
    this.switching = true;
    this.active = this.active === 'asha' ? 'noor' : 'asha';
    audio.play('switch');
    const cam = this.active === 'asha' ? this.camA : this.camB;
    if (!this.reduceMotion) cam.flash(180, 255, 236, 210, false);
    const active = this.activeChar();
    if (!this.reduceMotion) {
      this.tweens.add({ targets: active, scaleX: 2.95, scaleY: 2.95, duration: 110, yoyo: true, ease: 'Quad.easeOut' });
    }
    this.events.emit('active-change', this.active);
    this.time.delayedCall(170, () => {
      this.switching = false;
    });
  }

  /* ---------------------------------------------------------------- */
  /* puzzle signals                                                    */
  /* ---------------------------------------------------------------- */

  private setSignal(name: string, value: boolean) {
    this.signals.set(name, value);
  }

  private ensureBody(o: ObjInst) {
    if (o.body) return;
    const r = this.add.rectangle(o.x + o.w / 2, o.y + o.h / 2, o.w, o.h);
    r.setVisible(false);
    this.physics.add.existing(r, true);
    o.body = r;
    this.physics.add.collider(this.asha, r);
    this.physics.add.collider(this.noor, r);
  }

  private updateSignals(dt: number) {
    // 1. plates write their signals while a character of that world stands on them
    const plateSignals = new Map<string, boolean>();
    for (const o of this.objs) {
      if (o.def.kind !== 'plate' || !o.def.signal) continue;
      const ch = o.world === 'A' ? this.asha : this.noor;
      const feet = ch.bodyRef.bottom;
      const inside = ch.x > o.x - 8 && ch.x < o.x + o.w + 8 && feet > o.y + o.h - 20 && feet < o.y + o.h + 18;
      if (inside !== o.pressed) {
        o.pressed = inside;
        this.drawObj(o);
        if (inside) audio.play('plate');
      }
      plateSignals.set(o.def.signal, (plateSignals.get(o.def.signal) ?? false) || inside);
    }
    for (const [sig, on] of plateSignals) this.setSignal(sig, on);

    // 2. levers keep whatever they were toggled to
    for (const [sig, on] of this.levers) this.setSignal(sig, on);

    // 3. latches: once every listed signal was true at the same moment, it stays true
    for (const o of this.objs) {
      if (!o.def.latchOf || !o.def.signal) continue;
      if (this.latched.has(o.def.signal)) {
        this.setSignal(o.def.signal, true);
        continue;
      }
      const all = o.def.latchOf.every((s) => this.signals.get(s) === true);
      if (all) {
        this.latched.add(o.def.signal);
        this.setSignal(o.def.signal, true);
        audio.play('gate');
        this.events.emit('dialogue', 'The two switches catch, and stay caught.');
      }
    }

    // 4. gates and bridges follow their signal
    for (const o of this.objs) {
      if (o.def.kind !== 'gate' && o.def.kind !== 'bridge') continue;
      const want = o.def.latchOf
        ? this.signals.get(o.def.signal ?? '') === true
        : o.def.when
          ? this.signals.get(o.def.when) === true
          : false;
      const blocked = o.def.whenNot ? this.signals.get(o.def.whenNot) === true : false;
      const open = want && !blocked;
      if (o.def.kind === 'gate') {
        this.ensureBody(o);
        const solid = !open;
        if (o.solid !== solid) {
          o.solid = solid;
          if (o.body) (o.body.body as Phaser.Physics.Arcade.StaticBody).enable = solid;
          if (solid) audio.play('gate');
        }
        if (o.on !== open) {
          o.on = open;
          this.drawObj(o);
        }
      } else {
        // bridge: solid while open
        this.ensureBody(o);
        if (o.solid !== open) {
          o.solid = open;
          if (o.body) (o.body.body as Phaser.Physics.Arcade.StaticBody).enable = open;
          if (open) audio.play('gate');
        }
        if (o.on !== open) {
          o.on = open;
          this.drawObj(o);
        }
      }
    }

    // 5. hidden tiles (routes that appear when the other world lights them)
    for (const h of this.hiddenTiles) {
      const on = this.signals.get(h.signal) === true;
      if (on && !h.body.enable) {
        h.body.enable = true;
        h.body.updateFromGameObject();
        h.img.setTint(h.world === 'A' ? 0xffd9a0 : 0xb9d0ff);
        this.tweens.add({ targets: h.img, alpha: 1, duration: this.reduceMotion ? 0 : 420 });
        audio.play('gate');
      } else if (!on && h.body.enable) {
        h.body.enable = false;
        this.tweens.add({ targets: h.img, alpha: 0, duration: this.reduceMotion ? 0 : 260 });
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* hazards, checkpoints, prompts                                     */
  /* ---------------------------------------------------------------- */

  private checkHazards() {
    for (const ch of [this.asha, this.noor]) {
      const b = ch.bodyRef;
      for (const v of this.voids) {
        if (v.world !== ch.world) continue;
        if (b.right > v.x + 6 && b.left < v.x + v.w - 6 && b.bottom > v.y + 10) {
          const cp = ch.world === 'A' ? this.checkpointA : this.checkpointB;
          ch.respawn(cp.x, cp.y);
          audio.play('error');
          if (!this.reduceMotion) this.cameras.main.shake(120, 0.004);
          this.events.emit('dialogue', 'The gap swallows the step. Back to the last safe place.');
          return;
        }
      }
    }
  }

  private checkCheckpoints() {
    for (const o of this.objs) {
      if (o.def.kind !== 'checkpoint') continue;
      const ch = o.world === 'A' ? this.asha : this.noor;
      if (ch.x > o.x - 8 && ch.x < o.x + o.w + 8 && Math.abs(ch.bodyRef.bottom - (o.y + o.h)) < 24) {
        if (o.world === 'A') this.checkpointA = { x: ch.x, y: o.y + o.h };
        else this.checkpointB = { x: ch.x, y: o.y + o.h };
      }
    }
  }

  private interactables(): { o: ObjInst; label: string }[] {
    const ch = this.activeChar();
    const out: { o: ObjInst; label: string }[] = [];
    for (const o of this.objs) {
      if (o.world !== ch.world) continue;
      const cx = o.x + o.w / 2;
      const cy = o.y + o.h / 2;
      const near = Math.abs(ch.x - cx) < Math.max(46, o.w / 2 + 26) && Math.abs(ch.bodyRef.center.y - cy) < 58;
      if (!near) continue;
      if (o.def.kind === 'lever') out.push({ o, label: o.def.text ?? 'E - pull the switch' });
      else if (o.def.kind === 'frag' && !o.done) out.push({ o, label: 'E - remember' });
      else if (o.def.kind === 'sign') out.push({ o, label: 'E - look closer' });
      else if (o.def.kind === 'pedestal' && !o.done) {
        const carriedDef = this.chapter.objects.find((d) => d.id === this.carried);
        out.push({ o, label: this.carried ? `E - set memory ${roman(carriedDef?.order ?? 0)} here` : 'E - your hands are empty' });
      }
    }
    return out;
  }

  private updatePrompt() {
    if (!this.promptText) return;
    const list = this.interactables();
    if (list.length === 0) {
      this.nearObj = null;
      this.promptText.setVisible(false);
      return;
    }
    const pick = list[0];
    this.nearObj = pick.o;
    this.promptText.setText(pick.label).setVisible(true);
    this.promptText.setPosition(pick.o.x + pick.o.w / 2 - this.promptText.width / 2, pick.o.y - 22);
  }

  private interact() {
    const o = this.nearObj;
    if (!o || this.finished) return;
    const ch = this.activeChar();
    switch (o.def.kind) {
      case 'lever': {
        const sig = o.def.signal ?? o.def.id ?? 'lever';
        const next = !(this.levers.get(sig) ?? false);
        this.levers.set(sig, next);
        o.on = next;
        this.drawObj(o);
        audio.play('interact');
        if (!this.reduceMotion) {
          this.tweens.add({ targets: o.g, alpha: { from: 0.4, to: 1 }, duration: 160 });
        }
        break;
      }
      case 'frag': {
        if (this.carried) {
          audio.play('error');
          this.events.emit('dialogue', 'Your hands are full. Set the memory you carry down first.');
          return;
        }
        o.done = true;
        this.fragments.add(o.def.id ?? `${o.def.x},${o.def.y}`);
        this.carried = o.def.id ?? null;
        audio.play('frag');
        if (o.img) {
          this.tweens.add({ targets: o.img, alpha: 0, scale: 2, duration: 260, onComplete: () => o.img?.destroy() });
        }
        if (o.glow) this.tweens.add({ targets: o.glow, alpha: 0, duration: 260, onComplete: () => o.glow?.destroy() });
        this.events.emit('dialogue', o.def.text ?? 'A memory, warm in the hand.');
        this.burst(ch.x, ch.bodyRef.center.y, o.world === 'A' ? 0xffd9a0 : 0xa8c8ff);
        break;
      }
      case 'sign': {
        audio.play('interact');
        this.events.emit('dialogue', o.def.text ?? '...');
        break;
      }
      case 'pedestal': {
        if (!this.carried) {
          this.events.emit('dialogue', 'The pedestal waits for a memory.');
          audio.play('error');
          return;
        }
        const fragDef = this.chapter.objects.find((d) => d.id === this.carried);
        if (!fragDef || fragDef.order !== o.def.order) {
          audio.play('error');
          this.events.emit('dialogue', 'The shard resists. That is not its place in the story.');
          return;
        }
        o.done = true;
        o.on = true;
        this.drawObj(o);
        if (o.def.signal) {
          this.latched.add(o.def.signal);
          this.setSignal(o.def.signal, true);
        }
        this.carried = null;
        audio.play('frag');
        this.burst(o.x + o.w / 2, o.y, 0xffe3b0);
        this.events.emit('dialogue', 'The memory settles into place. A path repairs itself across the divide.');
        break;
      }
      default:
        break;
    }
  }

  private burst(x: number, y: number, tint: number) {
    const e = this.add.particles(x, y, 'spark', {
      lifespan: 700,
      speed: { min: 40, max: 150 },
      scale: { start: 0.8, end: 0 },
      tint,
      quantity: 14,
      blendMode: Phaser.BlendModes.ADD,
      emitting: false,
    });
    e.setDepth(31);
    e.explode(14);
    this.time.delayedCall(900, () => e.destroy());
  }

  /* ---------------------------------------------------------------- */
  /* doors, reunion, completion                                        */
  /* ---------------------------------------------------------------- */

  private onRect(ch: Character, o: ObjInst) {
    const b = ch.bodyRef;
    return b.right > o.x + 4 && b.left < o.x + o.w - 4 && b.bottom > o.y + o.h - 10 && b.top < o.y + o.h;
  }

  private checkDoors(dt: number) {
    const doors = this.objs.filter((o) => o.def.kind === 'door');
    const reunions = this.objs.filter((o) => o.def.kind === 'reunion');
    let ready = false;

    if (reunions.length > 0) {
      const onA = reunions.some((o) => o.world === 'A' && this.onRect(this.asha, o));
      const onB = reunions.some((o) => o.world === 'B' && this.onRect(this.noor, o));
      ready = onA && onB;
      for (const o of reunions) {
        const lit = o.world === 'A' ? onA : onB;
        if (o.on !== lit) {
          o.on = lit;
          this.drawObj(o);
        }
      }
    } else if (doors.length >= 2) {
      const doorA = doors.find((o) => o.world === 'A');
      const doorB = doors.find((o) => o.world === 'B');
      const onA = doorA ? this.onRect(this.asha, doorA) : false;
      const onB = doorB ? this.onRect(this.noor, doorB) : false;
      for (const [o, lit] of [
        [doorA, onA],
        [doorB, onB],
      ] as [ObjInst | undefined, boolean][]) {
        if (o && o.on !== lit) {
          o.on = lit;
          this.drawObj(o);
        }
      }
      ready = onA && onB;
    }

    if (ready) {
      this.doorDwell += dt;
      this.events.emit('door-charge', Math.min(1, this.doorDwell / 0.9));
      if (this.doorDwell >= 0.9) this.finishChapter();
    } else if (this.doorDwell > 0) {
      this.doorDwell = 0;
      this.events.emit('door-charge', 0);
    }
  }

  finishChapter() {
    if (this.finished) return;
    this.finished = true;
    const frags = Array.from(this.fragments);
    Store.completeChapter(this.chapter.id, frags);
    this.events.emit('door-charge', 0);
    audio.play('complete');
    if (this.chapter.id === 5) {
      this.reunionSequence();
      return;
    }
    this.cameras.main.fadeOut(900, 8, 6, 12);
    this.camB.fadeOut(900, 8, 6, 12);
    this.time.delayedCall(1000, () => {
      this.scene.stop('UI');
      this.scene.start('ChapterComplete', { chapter: this.chapter.id, fragments: frags });
    });
  }

  /** Chapter 5 payoff: both worlds warm up, the two walk to the middle, then the ending. */
  private reunionSequence() {
    this.asha.idle();
    this.noor.idle();
    this.asha.bodyRef.setVelocity(0, 0);
    this.noor.bodyRef.setVelocity(0, 0);
    this.asha.setFlipX(false);
    this.noor.setFlipX(true);

    const midA = worldOffset('A') + WORLD_W / 2;
    const midB = worldOffset('B') + WORLD_W / 2;

    const glowA = this.add.image(midA, 540, 'glow').setScale(0.5).setTint(0xffd9a0).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(15);
    const glowB = this.add.image(midB, 540, 'glow').setScale(0.5).setTint(0xffe0c0).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(15);

    if (!this.reduceMotion) {
      this.tweens.add({ targets: [glowA, glowB], scale: 4, alpha: 0.42, duration: 3000, ease: 'Sine.easeOut' });
      this.camA.pan(midA, 600, 3200, 'Sine.easeInOut');
      this.camB.pan(midB, 600, 3200, 'Sine.easeInOut');
      this.camA.zoomTo(1.18, 3200);
      this.camB.zoomTo(1.18, 3200);
      this.tweens.add({ targets: this.asha, x: midA - 26, duration: 2600, ease: 'Sine.easeInOut', onStart: () => this.asha.play('asha_walk', true) });
      this.tweens.add({ targets: this.noor, x: midB + 26, duration: 2600, ease: 'Sine.easeInOut', onStart: () => this.noor.play('noor_walk', true) });
      this.time.delayedCall(2700, () => {
        this.asha.stop().setTexture('asha_0');
        this.noor.stop().setTexture('noor_0');
        this.tweens.add({ targets: [this.asha, this.noor], scaleX: 2.95, scaleY: 2.95, duration: 300, yoyo: true });
      });
    }

    const lines = this.chapter.outro;
    lines.forEach((line, i) => {
      this.time.delayedCall(1400 + i * 1700, () => this.events.emit('dialogue', line));
    });

    this.time.delayedCall(1600 + lines.length * 1700 + 800, () => {
      audio.stopMusic();
      this.camA.fadeOut(1200, 250, 210, 180);
      this.camB.fadeOut(1200, 250, 210, 180);
      this.time.delayedCall(1300, () => {
        this.scene.stop('UI');
        this.scene.start('Ending');
      });
    });
  }

  retry() {
    if (this.finished) return;
    this.asha.respawn(this.checkpointA.x, this.checkpointA.y);
    this.noor.respawn(this.checkpointB.x, this.checkpointB.y);
    this.doorDwell = 0;
    audio.play('interact');
    this.events.emit('dialogue', 'Back to the last safe moment.');
  }

  openPause() {
    if (this.finished || this.scene.isPaused()) return;
    audio.play('interact');
    this.scene.launch('Pause', { chapter: this.chapter.id });
    this.scene.pause();
  }

  getState() {
    if (!this.chapter) return null;
    return {
      chapter: this.chapter.id,
      active: this.active,
      fragments: Array.from(this.fragments),
      signals: Object.fromEntries(this.signals),
      asha: { x: Math.round(this.asha.x), y: Math.round(this.asha.y) },
      noor: { x: Math.round(this.noor.x), y: Math.round(this.noor.y) },
      finished: this.finished,
      doorDwell: this.doorDwell,
    };
  }
}
