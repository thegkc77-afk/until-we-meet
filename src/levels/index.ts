import { chapter1, chapter2, chapter3 } from './chapters123';
import { chapter4, chapter5 } from './chapters45';
import type { ChapterData } from './types';

export const chapters: ChapterData[] = [chapter1, chapter2, chapter3, chapter4, chapter5];

export function getChapter(id: number): ChapterData {
  return chapters[Math.max(0, Math.min(chapters.length - 1, id - 1))];
}
