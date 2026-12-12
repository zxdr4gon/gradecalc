import { describe, expect, it } from 'vitest';
import { currentGrade, requiredScore } from '../src/domain/calculations';
import { KEY, LEGACY_KEY, RECOVERY_KEY, load, save, type Store } from '../src/storage/persistence';
import { parseData } from '../src/storage/schema';

const memory = (init: Record<string, string> = {}, failWrites = false) => {
  const map = new Map(Object.entries(init));
  const store: Store = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      if (failWrites) throw new DOMException('full', 'QuotaExceededError');
      map.set(k, v);
    },
  };
  return { map, store };
};

// The exact shapes the old app wrote: numbers from the sample, strings from typing.
export const V1 = {
  profiles: [
    {
      id: 'p1', name: 'AP Chemistry', mode: 'weighted', target: 92,
      cats: [
        { id: 'c1', name: 'Summative', weight: 70, earned: 523, possible: 580 },
        { id: 'c2', name: 'Formative', weight: '30', earned: '134', possible: '150' },
      ],
      assigns: [
        { id: 'a1', name: 'Unit 4 Test', cat: 'c1', pts: 100, lock: false, score: '' },
        { id: 'a2', name: 'Lab Quiz', cat: 'c2', pts: '20', lock: true, score: '17' },
      ],
    },
    { id: 'p2', name: 'History', mode: 'points', target: 0, cats: [], assigns: [] },
  ],
  active: 'p2',
  theme: 'light',
};

describe('v1 migration', () => {
  it('keeps every value, id, the active class and the theme', () => {
    const old = JSON.stringify(V1);
    const { map, store } = memory({ [LEGACY_KEY]: old });
    const r = load(store);
    expect(r.notice).toBeNull();
    expect(r.data).toMatchObject({ activeClassId: 'p2', theme: 'light' });
    expect(r.data.classes[0]).toMatchObject({
      id: 'p1', gradingMode: 'weighted', targetPercentage: '92',
      categories: [
        { id: 'c1', weight: '70', earnedPoints: '523', possiblePoints: '580' },
        { id: 'c2', weight: '30', earnedPoints: '134', possiblePoints: '150' },
      ],
      assignments: [
        { id: 'a1', categoryId: 'c1', possiblePoints: '100', status: 'unresolved', earnedPoints: '' },
        { id: 'a2', categoryId: 'c2', possiblePoints: '20', status: 'locked', earnedPoints: '17' },
      ],
    });
    expect(currentGrade(r.data.classes[0]).percent).toBeCloseTo(89.92069, 5);
    expect(requiredScore(r.data.classes[0]).status).toBe('unreachable');
    expect(map.get(LEGACY_KEY)).toBe(old);
    expect(JSON.parse(map.get(KEY)!).schemaVersion).toBe(2);
  });
  it('prefers v2 once it exists', () => {
    const { store } = memory({ [LEGACY_KEY]: JSON.stringify(V1) });
    const first = load(store);
    save(store, { ...first.data, classes: [] });
    expect(load(store).data.classes).toEqual([]);
  });
  it('repairs assignments whose category was deleted, and says so', () => {
    const broken = structuredClone(V1);
    broken.profiles[0].assigns[0].cat = 'deleted';
    const r = load(memory({ [LEGACY_KEY]: JSON.stringify(broken) }).store);
    expect(r.data.classes[0].assignments[0].categoryId).toBe('c1');
    expect(r.notice).toMatch(/deleted category/);
  });
  it('keeps readable classes from partly damaged data and backs up the original', () => {
    const raw = JSON.stringify({ ...V1, profiles: [null, 7, V1.profiles[0]] });
    const { map, store } = memory({ [LEGACY_KEY]: raw });
    const r = load(store);
    expect(r.data.classes.map((c) => c.id)).toEqual(['p1']);
    expect(r.rawBackup).toBe(raw);
    expect(map.get(RECOVERY_KEY)).toBe(raw);
  });
});

describe('storage failures', () => {
  it('starts empty with nothing saved', () => {
    expect(load(memory().store)).toMatchObject({ canSave: true, notice: null, data: { classes: [], theme: 'system' } });
  });
  it.each(['{nope', '"text"', '{"foo":1}'])('keeps a copy of unreadable data %s', (raw) => {
    const { map, store } = memory({ [KEY]: raw });
    const r = load(store);
    expect(r.notice).toMatch(/couldn’t be read/);
    expect(map.get(RECOVERY_KEY)).toBe(raw);
  });
  it('will not overwrite unreadable data it can’t copy', () => {
    expect(load(memory({ [KEY]: '{nope' }, true).store).canSave).toBe(false);
  });
  it('will not overwrite a newer schema', () => {
    const { store } = memory({ [KEY]: '{"schemaVersion":3,"classes":[]}' });
    expect(load(store)).toMatchObject({ canSave: false });
  });
  it('reports blocked and full storage', () => {
    expect(load(null).notice).toMatch(/blocking storage/);
    const blocked: Store = { getItem: () => { throw new Error('denied'); }, setItem: () => {} };
    expect(load(blocked).canSave).toBe(false);
    const { store } = memory({ [LEGACY_KEY]: JSON.stringify(V1) }, true);
    const r = load(store);
    expect(r.data.classes).toHaveLength(2);
    expect(r.notice).toMatch(/couldn’t be saved/);
  });
  it('falls back to the first class if the active one is gone', () => {
    expect(parseData(JSON.stringify({ ...V1, active: 'zzz' })).data.activeClassId).toBe('p1');
  });
  it('rejects invalid imports', () => {
    expect(() => parseData('not json')).toThrow(/JSON/);
    expect(() => parseData('[]')).toThrow();
  });
});
