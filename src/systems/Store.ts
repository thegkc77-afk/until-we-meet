/** localStorage-backed progress + settings. No backend, no login. */

export interface ChapterProgress {
  done: boolean;
  fragments: string[];
}

export interface SaveData {
  version: 1;
  unlocked: number; // highest chapter number available
  chapters: Record<string, ChapterProgress>;
  current: number;
  lastPlayedAt: number;
}

export interface SettingsData {
  volume: number; // 0..1
  muted: boolean;
  music: boolean;
  reducedMotion: boolean;
  touchHints: boolean;
}

const SAVE_KEY = 'uwm.save.v1';
const SETTINGS_KEY = 'uwm.settings.v1';

const defaultSave = (): SaveData => ({ version: 1, unlocked: 1, chapters: {}, current: 1, lastPlayedAt: 0 });

const defaultSettings = (): SettingsData => ({
  volume: 0.6,
  muted: false,
  music: true,
  reducedMotion: false,
  touchHints: true,
});

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<T>;
    return { ...fallback, ...parsed } as T;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage may be unavailable (private mode); the game still plays */
  }
}

export class Store {
  static load(): SaveData {
    const s = read<SaveData>(SAVE_KEY, defaultSave());
    if (!s.chapters) s.chapters = {};
    if (typeof s.unlocked !== 'number' || s.unlocked < 1) s.unlocked = 1;
    return s;
  }

  static save(data: SaveData) {
    data.lastPlayedAt = Date.now();
    write(SAVE_KEY, data);
  }

  static settings(): SettingsData {
    return read<SettingsData>(SETTINGS_KEY, defaultSettings());
  }

  static saveSettings(s: SettingsData) {
    write(SETTINGS_KEY, s);
  }

  static progress(chapter: number): ChapterProgress {
    const s = Store.load();
    return s.chapters[String(chapter)] ?? { done: false, fragments: [] };
  }

  static setProgress(chapter: number, p: ChapterProgress) {
    const s = Store.load();
    s.chapters[String(chapter)] = p;
    Store.save(s);
  }

  static completeChapter(chapter: number, fragments: string[]) {
    const s = Store.load();
    const key = String(chapter);
    const prev = s.chapters[key] ?? { done: false, fragments: [] };
    s.chapters[key] = { done: true, fragments: Array.from(new Set([...prev.fragments, ...fragments])) };
    s.unlocked = Math.max(s.unlocked, Math.min(chapter + 1, 5));
    s.current = Math.min(chapter + 1, 5);
    Store.save(s);
  }

  static setCurrent(chapter: number) {
    const s = Store.load();
    s.current = chapter;
    Store.save(s);
  }

  static resetAll() {
    write(SAVE_KEY, defaultSave());
  }
}
