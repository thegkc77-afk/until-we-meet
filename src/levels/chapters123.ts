import { MapBuilder } from './build';
import type { ChapterData } from './types';

/* ------------------------------------------------------------------ *
 * Chapter 1 - The First Meeting (quiet train station)
 * Teach: switching characters, and that a plate one character stands on
 * opens a gate in the *other* world.
 * ------------------------------------------------------------------ */
const c1 = new MapBuilder().border().ground(18).fill(12, 13, 3, 1, '=').fill(3, 14, 2, 1, '=').rows();

export const chapter1: ChapterData = {
  id: 1,
  title: 'The First Meeting',
  subtitle: 'A quiet train station',
  map: c1,
  spawnA: { x: 2, y: 17 },
  spawnB: { x: 2, y: 17 },
  ambient: 'station',
  intro: [
    'Asha: The last train left without me.',
    'Noor: ...I can hear you, but I cannot see you.',
    'Asha: Then stand where I can feel you. Press SPACE to trade places.',
  ],
  outro: [
    'Noor: You opened the gate. From another world.',
    'Asha: Maybe distance is only a door we have not learned to open.',
  ],
  memory: 'A platform, two coats, one shared umbrella.',
  objects: [
    { kind: 'checkpoint', world: 'A', x: 1, y: 17, id: 'cpA' },
    { kind: 'checkpoint', world: 'B', x: 1, y: 17, id: 'cpB' },

    // Asha's plate opens Noor's gate; Noor's plate opens Asha's gate.
    { kind: 'plate', world: 'A', x: 3, y: 17, w: 2, h: 1, signal: 'a1', id: 'plateA1' },
    { kind: 'gate', world: 'B', x: 6, y: 15, w: 1, h: 3, when: 'a1', id: 'gateB1' },
    { kind: 'plate', world: 'B', x: 10, y: 17, w: 2, h: 1, signal: 'b1', id: 'plateB1' },
    { kind: 'gate', world: 'A', x: 6, y: 15, w: 1, h: 3, when: 'b1', id: 'gateA1' },

    { kind: 'sign', world: 'A', x: 13, y: 16, text: 'PLATFORM 2 - departures delayed. Somewhere, a kettle is boiling.' },
    { kind: 'sign', world: 'B', x: 13, y: 16, text: 'PLATFORM 2 - arrivals suspended. Somewhere, a kettle is boiling.' },

    { kind: 'door', world: 'A', x: 17, y: 15, w: 2, h: 3, id: 'doorA' },
    { kind: 'door', world: 'B', x: 17, y: 15, w: 2, h: 3, id: 'doorB' },
  ],
};

/* ------------------------------------------------------------------ *
 * Chapter 2 - The Connection (glowing garden)
 * Teach: lights. A lantern lit in one world raises the hidden path in the
 * other. Three memory fragments.
 * ------------------------------------------------------------------ */
const c2 = new MapBuilder()
  .border()
  .ground(18)
  .fill(8, 18, 5, 4, '^') // the gap between the two halves of the garden
  .fill(4, 13, 3, 1, '=')
  .fill(14, 13, 3, 1, '=')
  .rows();

export const chapter2: ChapterData = {
  id: 2,
  title: 'The Connection',
  subtitle: 'A glowing garden',
  map: c2,
  hidden: [
    { world: 'B', signal: 'lanternA', cells: [[8, 18], [9, 18], [10, 18], [11, 18], [12, 18]] },
    { world: 'A', signal: 'lanternB', cells: [[8, 18], [9, 18], [10, 18], [11, 18], [12, 18]] },
  ],
  spawnA: { x: 2, y: 17 },
  spawnB: { x: 2, y: 17 },
  ambient: 'garden',
  intro: [
    'Asha: The garden is the same. Only the light is different.',
    'Noor: There is a path here, but it is asleep. Wake it from your side.',
    'Press E beside a lantern.',
  ],
  outro: [
    'Noor: Three memories. All of them have your handwriting.',
    'Asha: Keep them. I have a feeling we will need to put them in order.',
  ],
  memory: 'A garden at dusk, hands almost touching across a fence.',
  objects: [
    { kind: 'checkpoint', world: 'A', x: 1, y: 17, id: 'cpA' },
    { kind: 'checkpoint', world: 'B', x: 1, y: 17, id: 'cpB' },

    { kind: 'lever', world: 'A', x: 3, y: 16, signal: 'lanternA', id: 'lanA', text: 'Light the amber lantern' },
    { kind: 'lever', world: 'B', x: 3, y: 16, signal: 'lanternB', id: 'lanB', text: 'Light the violet lantern' },

    { kind: 'frag', world: 'A', x: 6, y: 16, id: 'f1', order: 1, text: 'Memory I - the smell of rain on warm stone.' },
    { kind: 'frag', world: 'B', x: 6, y: 16, id: 'f2', order: 2, text: 'Memory II - a song hummed badly, twice.' },
    { kind: 'frag', world: 'A', x: 15, y: 16, id: 'f3', order: 3, text: 'Memory III - a promise made under a broken lamp.' },

    { kind: 'sign', world: 'B', x: 15, y: 16, text: 'The gate remembers everyone who waited.' },
    { kind: 'door', world: 'A', x: 17, y: 15, w: 2, h: 3, id: 'doorA' },
    { kind: 'door', world: 'B', x: 17, y: 15, w: 2, h: 3, id: 'doorB' },
  ],
};

/* ------------------------------------------------------------------ *
 * Chapter 3 - The Distance (rainy city)
 * Combine: a synchronised pair of switches that latches open, then two
 * held plates that each reveal the other world's route across the water.
 * ------------------------------------------------------------------ */
const c3 = new MapBuilder()
  .border()
  .ground(18)
  .fill(11, 18, 4, 4, '^')
  .fill(2, 12, 4, 1, '=')
  .fill(15, 12, 3, 1, '=')
  .rows();

export const chapter3: ChapterData = {
  id: 3,
  title: 'The Distance',
  subtitle: 'A rainy city',
  map: c3,
  hidden: [
    { world: 'B', signal: 'holdA', cells: [[11, 18], [12, 18], [13, 18], [14, 18]] },
    { world: 'A', signal: 'bridgeA', cells: [[11, 18], [12, 18], [13, 18], [14, 18]] },
  ],
  spawnA: { x: 2, y: 17 },
  spawnB: { x: 2, y: 17 },
  ambient: 'city',
  intro: [
    'Asha: It is raining on my side. Is it raining on yours?',
    'Noor: Always. Hold the switch and I will hold mine.',
    'Two plates pressed at the same moment stay open for good.',
    'Hold the light for each other. One of you has to wait.',
  ],
  outro: [
    'Asha: We crossed the same water on two different bridges.',
    'Noor: That is what distance is. Not absence. Delay.',
  ],
  memory: 'A wet street, two phone screens, the same message unsent.',
  objects: [
    { kind: 'checkpoint', world: 'A', x: 1, y: 17, id: 'cpA' },
    { kind: 'checkpoint', world: 'B', x: 1, y: 17, id: 'cpB' },

    // synchronised switches: both held at once -> latched signal 'sync'
    { kind: 'plate', world: 'A', x: 4, y: 17, w: 2, h: 1, signal: 's1', id: 'syncA' },
    { kind: 'plate', world: 'B', x: 4, y: 17, w: 2, h: 1, signal: 's2', id: 'syncB' },
    { kind: 'gate', world: 'A', x: 9, y: 15, w: 1, h: 3, latchOf: ['s1', 's2'], signal: 'sync', id: 'gateSyncA' },
    { kind: 'gate', world: 'B', x: 9, y: 15, w: 1, h: 3, latchOf: ['s1', 's2'], signal: 'sync', id: 'gateSyncB' },

    // Asha holds the light for Noor; Noor's lever then makes Asha's route stay
    { kind: 'plate', world: 'A', x: 6, y: 17, w: 1, h: 1, signal: 'holdA', id: 'holdPlateA' },
    { kind: 'lever', world: 'B', x: 16, y: 16, signal: 'bridgeA', id: 'latB', text: 'Set the bridge to stay' },

    { kind: 'sign', world: 'A', x: 16, y: 16, text: 'Under the awning: two umbrellas, one dry.' },
    { kind: 'door', world: 'A', x: 17, y: 15, w: 2, h: 3, id: 'doorA' },
    { kind: 'door', world: 'B', x: 17, y: 15, w: 2, h: 3, id: 'doorB' },
  ],
};
