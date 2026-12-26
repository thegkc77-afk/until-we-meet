// Level data schema. Levels are pure data so new chapters can be added without
// touching engine code (see src/levels/index.ts for registration).

export type WorldId = 'A' | 'B';

export type ObjKind =
  | 'plate' // held while a character stands on it -> signal on
  | 'lever' // toggled by E -> signal latched on/off
  | 'gate' // solid while its signal is off
  | 'bridge' // walkable while its signal is on
  | 'frag' // memory fragment, collected with E (or on touch)
  | 'door' // chapter exit; both characters must stand on their doors
  | 'checkpoint'
  | 'pedestal' // memory-ordering puzzle (chapter 4)
  | 'sign' // environmental story text
  | 'reunion' // final scene trigger, needs both characters
  | 'mover'; // moving platform, driven by a signal

export interface ObjDef {
  kind: ObjKind;
  /** tile coords, top-left */
  x: number;
  y: number;
  /** size in tiles (default 1x1) */
  w?: number;
  h?: number;
  world?: WorldId | 'both';
  /** signal this object writes */
  signal?: string;
  /** signal this object reads */
  when?: string;
  /** signal must be OFF for this object to be active (inverse gate) */
  whenNot?: string;
  /** signal that stays latched once every listed signal was on at once */
  latchOf?: string[];
  id?: string;
  text?: string;
  /** fragment ordering index for chapter 4 pedestals */
  order?: number;
  /** mover travel in tiles and speed (px/s) */
  dx?: number;
  dy?: number;
  speed?: number;
}

export type Ambient = 'station' | 'garden' | 'city' | 'maze' | 'bridge';

export interface ChapterData {
  id: number;
  title: string;
  subtitle: string;
  /** shared geometry, 20 cols x 22 rows. '#' solid, '=' platform, '.' air, '^' void */
  map: string[];
  /** optional per-world geometry override */
  mapB?: string[];
  /** 'h' tiles become solid+visible while any "reveal" signal is on */
  hidden?: { world: WorldId; signal: string; cells: [number, number][] }[];
  spawnA: { x: number; y: number };
  spawnB: { x: number; y: number };
  objects: ObjDef[];
  ambient: Ambient;
  intro: string[];
  outro: string[];
  /** memories shown when the chapter ends */
  memory?: string;
}

export const TILE = 32;
export const COLS = 20;
export const ROWS = 22;
export const WORLD_W = COLS * TILE; // 640
export const WORLD_H = ROWS * TILE; // 704
export const WORLD_OFFSET_B = 2000; // world B lives far to the right; camera B views it

export function worldOffset(w: WorldId): number {
  return w === 'A' ? 0 : WORLD_OFFSET_B;
}
