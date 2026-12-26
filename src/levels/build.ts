import { COLS, ROWS } from './types';

/** Tiny ASCII map builder so level files never depend on hand-counted strings. */
export class MapBuilder {
  private g: string[][];

  constructor() {
    this.g = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'));
  }

  border(): this {
    for (let x = 0; x < COLS; x++) {
      this.g[0][x] = '#';
      this.g[ROWS - 1][x] = '#';
    }
    for (let y = 0; y < ROWS; y++) {
      this.g[y][0] = '#';
      this.g[y][COLS - 1] = '#';
    }
    return this;
  }

  fill(x: number, y: number, w: number, h: number, c: string): this {
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) {
        if (j >= 0 && j < ROWS && i >= 0 && i < COLS) this.g[j][i] = c;
      }
    }
    return this;
  }

  /** solid ground from row `row` down to the bottom border */
  ground(row: number, from = 1, to = COLS - 1): this {
    return this.fill(from, row, to - from, ROWS - 1 - row, '#');
  }

  rows(): string[] {
    return this.g.map((r) => r.join(''));
  }
}
