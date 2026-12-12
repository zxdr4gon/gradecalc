import type { GradeCalcData } from '../domain/types';
import { FutureVersion, emptyData, parseData } from './schema';

export const LEGACY_KEY = 'gradeCalc.v1';
export const KEY = 'gradeCalc.v2';
export const RECOVERY_KEY = 'gradeCalc.recovery';

export type Store = Pick<Storage, 'getItem' | 'setItem'>;

export interface LoadResult {
  data: GradeCalcData;
  /** False when saving would destroy something we couldn't read. */
  canSave: boolean;
  notice: string | null;
  /** Original text that couldn't be read, offered as a download. */
  rawBackup: string | null;
}

export function browserStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const result = (over: Partial<LoadResult>): LoadResult => ({
  data: emptyData(),
  canSave: true,
  notice: null,
  rawBackup: null,
  ...over,
});

const NO_STORAGE = 'This browser is blocking storage, so changes will be lost when you close the tab. Export a backup to keep them.';

/**
 * Loads saved classes, migrating v1 if needed. The v1 key is never written or
 * removed, so the previous data always survives.
 */
export function load(store: Store | null): LoadResult {
  if (!store) return result({ canSave: false, notice: NO_STORAGE });
  let current: string | null;
  let legacy: string | null;
  try {
    current = store.getItem(KEY);
    legacy = store.getItem(LEGACY_KEY);
  } catch {
    return result({ canSave: false, notice: NO_STORAGE });
  }
  const source = current ?? legacy;
  if (source === null) return result({});

  try {
    const read = parseData(source);
    const notes: string[] = [];
    if (read.reassigned) notes.push(`${read.reassigned} assignment(s) pointed to a deleted category and were moved to the first one.`);
    let canSave = true;
    let rawBackup: string | null = null;
    if (read.skipped) {
      notes.push('Some saved entries were damaged and couldn’t be read. Download the original data to keep a copy.');
      rawBackup = source;
      canSave = keepCopy(store, source);
    }
    if (current === null && canSave) {
      const problem = save(store, read.data);
      if (problem) notes.push(problem);
    }
    return result({ data: read.data, canSave, rawBackup, notice: notes.join(' ') || null });
  } catch (error) {
    if (error instanceof FutureVersion) {
      return result({
        canSave: false,
        rawBackup: source,
        notice: 'Your data was saved by a newer version of GradeCalc. Reload the page to update. Nothing here will be saved over it.',
      });
    }
    const copied = keepCopy(store, source);
    return result({
      canSave: copied,
      rawBackup: source,
      notice: 'Your saved classes couldn’t be read. Download the original data before adding new classes.',
    });
  }
}

function keepCopy(store: Store, raw: string): boolean {
  try {
    store.setItem(RECOVERY_KEY, raw);
    return true;
  } catch {
    return false;
  }
}

/** Returns a message for the student if saving failed, otherwise null. */
export function save(store: Store | null, data: GradeCalcData): string | null {
  if (!store) return NO_STORAGE;
  try {
    store.setItem(KEY, JSON.stringify(data));
    return null;
  } catch {
    return 'Your latest changes couldn’t be saved (browser storage is full or blocked). Export a backup so you don’t lose them.';
  }
}
