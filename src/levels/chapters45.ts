import { MapBuilder } from './build';
import type { ChapterData } from './types';

/* ------------------------------------------------------------------ *
 * Chapter 4 - The Misunderstanding (fractured memory maze)
 * Three memory shards, three pedestals. The shards must be set down in
 * order; each correct placement repairs one span of the far world's path.
 * Noor opens the maze's inner gates from her side with pressure plates.
 * ------------------------------------------------------------------ */
const c4a = new MapBuilder()
  .border()
  .ground(18)
  .fill(2, 12, 3, 1, '=')
  .fill(14, 12, 3, 1, '=')
  .rows();

// the same maze in Noor's world, with the water the repaired memories bridge
const c4b = new MapBuilder()
  .border()
  .ground(18)
  .fill(2, 12, 3, 1, '=')
  .fill(14, 12, 3, 1, '=')
  .fill(13, 18, 3, 4, '^')
  .rows();

export const chapter4: ChapterData = {
  id: 4,
  title: 'The Misunderstanding',
  subtitle: 'A fractured memory maze',
  map: c4a,
  mapB: c4b,
  hidden: [
    { world: 'B', signal: 'repair1', cells: [[13, 18]] },
    { world: 'B', signal: 'repair2', cells: [[14, 18]] },
    { world: 'B', signal: 'repair3', cells: [[15, 18]] },
  ],
  spawnA: { x: 2, y: 17 },
  spawnB: { x: 2, y: 17 },
  ambient: 'maze',
  intro: [
    'Asha: I said the wrong thing. I know I did.',
    'Noor: Then put the memories back in the order they happened.',
    'Three shards, three pedestals, marked I, II and III.',
  ],
  outro: [
    'Noor: It was never one mistake. It was a hundred small silences.',
    'Asha: Then let us start with one honest sentence.',
  ],
  memory: 'A kitchen at 2am, two cups, one conversation that never happened.',
  objects: [
    { kind: 'checkpoint', world: 'A', x: 1, y: 17, id: 'cpA' },
    { kind: 'checkpoint', world: 'B', x: 1, y: 17, id: 'cpB' },

    // Noor opens Asha's maze gates from her side, one at a time
    { kind: 'plate', world: 'B', x: 3, y: 17, w: 2, h: 1, signal: 'g1', id: 'plateB1' },
    { kind: 'gate', world: 'A', x: 6, y: 15, w: 1, h: 3, when: 'g1', id: 'gateA1' },
    { kind: 'plate', world: 'B', x: 8, y: 17, w: 2, h: 1, signal: 'g2', id: 'plateB2' },
    { kind: 'gate', world: 'A', x: 10, y: 15, w: 1, h: 3, when: 'g2', id: 'gateA2' },

    // shards in Asha's maze
    { kind: 'frag', world: 'A', x: 3, y: 16, id: 's1', order: 1, text: 'Shard I - the morning we met, badly timed and perfect.' },
    { kind: 'frag', world: 'A', x: 8, y: 16, id: 's2', order: 2, text: 'Shard II - the winter I stopped asking how you were.' },
    { kind: 'frag', world: 'A', x: 12, y: 16, id: 's3', order: 3, text: 'Shard III - the sentence I never finished.' },

    // pedestals, each wanting its own shard
    { kind: 'pedestal', world: 'A', x: 5, y: 16, order: 1, signal: 'repair1', id: 'ped1' },
    { kind: 'pedestal', world: 'A', x: 7, y: 16, order: 2, signal: 'repair2', id: 'ped2' },
    { kind: 'pedestal', world: 'A', x: 9, y: 16, order: 3, signal: 'repair3', id: 'ped3' },

    { kind: 'sign', world: 'B', x: 6, y: 16, text: 'A door that only opens from the other side.' },
    { kind: 'sign', world: 'A', x: 15, y: 16, text: 'Nothing here is thrown away. Only put down.' },
    { kind: 'door', world: 'A', x: 17, y: 15, w: 2, h: 3, id: 'doorA' },
    { kind: 'door', world: 'B', x: 17, y: 15, w: 2, h: 3, id: 'doorB' },
  ],
};

/* ------------------------------------------------------------------ *
 * Chapter 5 - The Reunion (sunrise bridge)
 * Everything at once: a synchronised pair of plates, a held plate that
 * builds the other's bridge, and a lever that makes the last bridge stay.
 * Both characters must reach the middle of the bridge together.
 * ------------------------------------------------------------------ */
const c5 = new MapBuilder()
  .border()
  .ground(18)
  .fill(8, 18, 2, 4, '^') // first gap: crossed on a bridge made of the other's light
  .fill(12, 18, 2, 4, '^') // second gap
  .fill(12, 18, 2, 1, '=') // the far span is already built; the middle island is where they meet
  .fill(2, 11, 3, 1, '=')
  .fill(16, 11, 2, 1, '=')
  .rows();

export const chapter5: ChapterData = {
  id: 5,
  title: 'The Reunion',
  subtitle: 'A sunrise bridge',
  map: c5,
  hidden: [
    { world: 'B', signal: 'holdA', cells: [[8, 18], [9, 18]] },
    { world: 'A', signal: 'finalA', cells: [[8, 18], [9, 18]] },
  ],
  spawnA: { x: 2, y: 17 },
  spawnB: { x: 2, y: 17 },
  ambient: 'bridge',
  intro: [
    'Asha: The sun is coming up on my side of the world.',
    'Noor: Then we do it the way we learned. Together, or not at all.',
    'Press both plates at once. Hold the light for each other.',
  ],
  outro: [
    'Noor: You are warm.',
    'Asha: You are here.',
  ],
  memory: 'A bridge at sunrise, two hands, no more distance.',
  objects: [
    { kind: 'checkpoint', world: 'A', x: 1, y: 17, id: 'cpA' },
    { kind: 'checkpoint', world: 'B', x: 1, y: 17, id: 'cpB' },

    { kind: 'plate', world: 'A', x: 3, y: 17, w: 2, h: 1, signal: 'f1', id: 'finA' },
    { kind: 'plate', world: 'B', x: 3, y: 17, w: 2, h: 1, signal: 'f2', id: 'finB' },
    { kind: 'gate', world: 'A', x: 5, y: 15, w: 1, h: 3, latchOf: ['f1', 'f2'], signal: 'fsync', id: 'finGateA' },
    { kind: 'gate', world: 'B', x: 5, y: 15, w: 1, h: 3, latchOf: ['f1', 'f2'], signal: 'fsync', id: 'finGateB' },

    { kind: 'plate', world: 'A', x: 6, y: 17, w: 2, h: 1, signal: 'holdA', id: 'finHold' },
    { kind: 'lever', world: 'B', x: 15, y: 16, signal: 'finalA', id: 'finLever', text: 'Raise the last light' },

    { kind: 'sign', world: 'A', x: 10, y: 16, text: 'The middle of the bridge. Stand here.' },
    { kind: 'reunion', world: 'both', x: 10, y: 15, w: 2, h: 3, id: 'reunion' },
  ],
};
