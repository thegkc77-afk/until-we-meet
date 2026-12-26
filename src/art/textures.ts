import Phaser from 'phaser';

type Ctx = CanvasRenderingContext2D;

/** Deterministic little PRNG so texture noise is identical on every run. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface Palette {
  skin: string;
  hair: string;
  coat: string;
  coatDark: string;
  trim: string;
  boot: string;
  style: 'long-coat' | 'short-jacket';
  longHair: boolean;
}

export const ASHA_PAL: Palette = {
  skin: '#f6c9a0',
  hair: '#2b1a1f',
  coat: '#f0a05f',
  coatDark: '#c26a3c',
  trim: '#ffe0b0',
  boot: '#4a2c2a',
  style: 'long-coat',
  longHair: false,
};

export const NOOR_PAL: Palette = {
  skin: '#efd2c0',
  hair: '#cdbdf0',
  coat: '#7b8ce8',
  coatDark: '#4b55a8',
  trim: '#cfeaff',
  boot: '#2b2b47',
  style: 'short-jacket',
  longHair: true,
};

/** Draw one 22x34 character frame. `phase` 0..3 drives the walk cycle. */
function drawCharacter(c: Ctx, p: Palette, phase: number, facing: 1 | -1) {
  const W = 22;
  const bob = [0, 1, 0, 1][phase];
  const legA = [0, 2, 0, -2][phase];
  const legB = [0, -2, 0, 2][phase];
  const armSwing = [0, 2, 0, -2][phase];
  const long = p.style === 'long-coat';

  c.save();
  if (facing === -1) {
    c.translate(W, 0);
    c.scale(-1, 1);
  }

  // legs + boots
  c.fillStyle = p.boot;
  c.fillRect(7 + legA, 27, 3, 7);
  c.fillRect(12 + legB, 27, 3, 7);
  c.fillStyle = p.coatDark;
  c.fillRect(7 + legA, 24, 3, 5);
  c.fillRect(12 + legB, 24, 3, 5);

  // coat / jacket body: shoulders narrow, hem wider
  c.fillStyle = p.coat;
  c.fillRect(7, 12 - bob, 8, 10);
  c.fillRect(6, 16 - bob, 10, long ? 10 : 6);
  if (long) c.fillRect(5, 22 - bob, 12, 3); // flared hem
  // shading
  c.fillStyle = p.coatDark;
  c.fillRect(6, long ? 23 - bob : 20 - bob, 10, 2);
  c.fillRect(13, 13 - bob, 2, 9);
  c.fillRect(7, 12 - bob, 8, 1);

  // arms (swing opposite the legs)
  c.fillStyle = p.coatDark;
  c.fillRect(4, 13 - bob + armSwing, 2, 9);
  c.fillRect(16, 13 - bob - armSwing, 2, 9);
  c.fillStyle = p.skin;
  c.fillRect(4, 21 - bob + armSwing, 2, 3);
  c.fillRect(16, 21 - bob - armSwing, 2, 3);

  // scarf
  c.fillStyle = p.trim;
  c.fillRect(7, 10 - bob, 8, 2);
  c.fillRect(14, 10 - bob, 2, 5);
  if (phase % 2 === 0) c.fillRect(15, 14 - bob, 3, 2);

  // head + neck
  c.fillStyle = p.skin;
  c.fillRect(8, 1 - bob, 7, 8);
  c.fillRect(10, 8 - bob, 3, 3);

  // hair
  c.fillStyle = p.hair;
  c.fillRect(7, 0 - bob, 9, 4);
  c.fillRect(7, 1 - bob, 2, 6);
  c.fillRect(14, 1 - bob, 2, 3);
  if (p.longHair) {
    c.fillRect(15, 3 - bob, 2, 10);
    c.fillRect(6, 3 - bob, 2, 8);
  } else {
    c.fillRect(9, -2 - bob, 5, 2); // bun
  }

  // face: eye + cheek
  c.fillStyle = '#241318';
  c.fillRect(12, 4 - bob, 1, 2);
  c.fillStyle = 'rgba(255,150,150,0.32)';
  c.fillRect(9, 6 - bob, 2, 1);
  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.fillRect(8, 2 - bob, 6, 1);

  c.restore();
}

interface TilePal { body: string; dark: string; mortar: string; speck: string; top: string; topLight: string }

const TILE_PALS: Record<string, TilePal> = {
  station: { body: '#6b4d55', dark: '#4a343b', mortar: '#33242a', speck: '#8a6470', top: '#a88274', topLight: '#d6b49a' },
  garden: { body: '#3f5c49', dark: '#2a4034', mortar: '#1d2c24', speck: '#7fd6a4', top: '#6b9a72', topLight: '#a8d8a8' },
  city: { body: '#414d66', dark: '#2b3348', mortar: '#1d2331', speck: '#7f92b8', top: '#68789a', topLight: '#a8bcd8' },
  maze: { body: '#4b3f62', dark: '#322a44', mortar: '#241d33', speck: '#9a86c0', top: '#7a67a0', topLight: '#b8a4d8' },
  bridge: { body: '#7d6258', dark: '#57443c', mortar: '#3a2c28', speck: '#b08f76', top: '#b08a6e', topLight: '#e8c8a8' },
};

function tileTexture(c: Ctx, p: TilePal, seed: number, style: 'brick' | 'hedge' | 'concrete' | 'stone') {
  const r = rng(seed);
  c.fillStyle = p.body;
  c.fillRect(0, 0, 32, 32);
  if (style === 'brick') {
    for (let row = 0; row < 4; row++) {
      const y = row * 8;
      c.fillStyle = p.mortar;
      c.fillRect(0, y + 7, 32, 1);
      const off = row % 2 === 0 ? 0 : 8;
      for (let i = 0; i < 4; i++) c.fillRect((i * 8 + off) % 32, y, 1, 7);
      c.fillStyle = p.dark;
      c.fillRect(0, y + 5, 32, 2);
    }
  } else if (style === 'hedge') {
    c.fillStyle = p.dark;
    for (let i = 0; i < 30; i++) {
      const x = Math.floor(r() * 30);
      const y = Math.floor(r() * 30);
      c.fillRect(x, y, 3, 2);
    }
    c.fillStyle = p.speck;
    for (let i = 0; i < 7; i++) c.fillRect(Math.floor(r() * 30), Math.floor(r() * 30), 2, 2);
  } else if (style === 'concrete') {
    c.fillStyle = p.dark;
    c.fillRect(0, 0, 32, 1);
    c.fillRect(0, 31, 32, 1);
    c.fillRect(0, 15, 32, 1);
    for (let i = 0; i < 20; i++) {
      c.fillStyle = i % 3 === 0 ? p.speck : p.dark;
      c.fillRect(Math.floor(r() * 31), Math.floor(r() * 31), 2, 1);
    }
  } else {
    c.fillStyle = p.dark;
    for (let i = 0; i < 9; i++) {
      const x = Math.floor(r() * 26);
      const y = Math.floor(r() * 26);
      c.fillRect(x, y, 5 + Math.floor(r() * 4), 3);
    }
    c.fillStyle = p.speck;
    for (let i = 0; i < 4; i++) c.fillRect(Math.floor(r() * 30), Math.floor(r() * 30), 2, 1);
  }
  // vertical falloff so a wall reads as a wall
  const grad = c.createLinearGradient(0, 0, 0, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.06)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.28)');
  c.fillStyle = grad;
  c.fillRect(0, 0, 32, 32);
}

/** Bright lip drawn on any tile that has air above it: this is what makes a floor read as a floor. */
function tileTopTexture(c: Ctx, p: TilePal) {
  const g = c.createLinearGradient(0, 0, 0, 18);
  g.addColorStop(0, p.topLight);
  g.addColorStop(0.25, p.top);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 32, 18);
  c.fillStyle = 'rgba(255,255,255,0.7)';
  c.fillRect(0, 0, 32, 2);
  c.fillStyle = 'rgba(0,0,0,0.4)';
  c.fillRect(0, 18, 32, 3);
}

export function makeTextures(scene: Phaser.Scene) {
  const t = scene.textures;
  const make = (key: string, w: number, h: number, fn: (c: Ctx) => void) => {
    if (t.exists(key)) return;
    const tex = t.createCanvas(key, w, h);
    if (!tex) return;
    const c = tex.getContext();
    c.clearRect(0, 0, w, h);
    fn(c);
    tex.refresh();
  };

  // characters: 4-frame walk cycle, both facings come from flipX
  for (const [key, pal] of [
    ['asha', ASHA_PAL],
    ['noor', NOOR_PAL],
  ] as [string, Palette][]) {
    for (let f = 0; f < 4; f++) {
      make(`${key}_${f}`, 22, 34, (c) => drawCharacter(c, pal, f, 1));
    }
  }

  // tiles
  const styles: [string, 'brick' | 'hedge' | 'concrete' | 'stone', number][] = [
    ['station', 'brick', 11],
    ['garden', 'hedge', 23],
    ['city', 'concrete', 37],
    ['maze', 'stone', 53],
    ['bridge', 'stone', 71],
  ];
  for (const [name, style, seed] of styles) {
    const pal = TILE_PALS[name];
    make(`tile_${name}`, 32, 32, (c) => tileTexture(c, pal, seed, style));
    make(`tiletop_${name}`, 32, 22, (c) => tileTopTexture(c, pal));
  }

  // radial glow for lights, lamps, particles
  make('glow', 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });

  // soft round particle
  make('spark', 8, 8, (c) => {
    const g = c.createRadialGradient(4, 4, 0, 4, 4, 4);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 8, 8);
  });

  // rain streak
  make('rain', 3, 14, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 14);
    g.addColorStop(0, 'rgba(190,215,255,0)');
    g.addColorStop(0.5, 'rgba(190,215,255,0.55)');
    g.addColorStop(1, 'rgba(190,215,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 3, 14);
  });

  // memory fragment: diamond
  make('frag', 16, 16, (c) => {
    c.fillStyle = '#fff6d8';
    c.beginPath();
    c.moveTo(8, 1);
    c.lineTo(15, 8);
    c.lineTo(8, 15);
    c.lineTo(1, 8);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(255,214,140,0.9)';
    c.beginPath();
    c.moveTo(8, 4);
    c.lineTo(12, 8);
    c.lineTo(8, 12);
    c.lineTo(4, 8);
    c.closePath();
    c.fill();
  });

  // 1x1 white pixel for bars and fades
  make('px', 1, 1, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 1, 1);
  });
}

export function characterAnims(scene: Phaser.Scene) {
  const defs = [
    { key: 'asha', frames: 4 },
    { key: 'noor', frames: 4 },
  ];
  for (const d of defs) {
    if (scene.anims.exists(`${d.key}_walk`)) continue;
    scene.anims.create({
      key: `${d.key}_walk`,
      frames: Array.from({ length: d.frames }, (_, i) => ({ key: `${d.key}_${i}` })),
      frameRate: 9,
      repeat: -1,
    });
  }
}
