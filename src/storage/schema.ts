/** Reading untrusted stored or imported JSON, including the old gradeCalc.v1 shape. */
import { DEFAULT_SCALE, newId } from '../domain/factory';
import type { Assignment, GradeCalcData, GradeCategory, GradeClass, LetterScale, ThemePreference } from '../domain/types';

export interface ReadResult {
  data: GradeCalcData;
  /** Entries or values that couldn't be read. */
  skipped: number;
  /** Assignments moved to another category because theirs no longer exists. */
  reassigned: number;
}

export class UnreadableData extends Error {}
export class FutureVersion extends Error {}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export function emptyData(): GradeCalcData {
  return { schemaVersion: 2, activeClassId: null, theme: 'system', classes: [] };
}

function reader(legacy: boolean) {
  const stats = { skipped: 0, reassigned: 0 };
  const seen = new Set<string>();

  const id = (v: unknown) => {
    let s = typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : newId();
    while (seen.has(s)) s = newId();
    seen.add(s);
    return s;
  };
  const text = (v: unknown): string => {
    if (typeof v === 'string') return v;
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
    if (v !== undefined && v !== null) stats.skipped += 1;
    return '';
  };
  const list = (v: unknown): Obj[] => {
    if (!Array.isArray(v)) {
      stats.skipped += 1;
      return [];
    }
    const ok = v.filter(isObj);
    stats.skipped += v.length - ok.length;
    return ok;
  };
  const scale = (v: unknown): LetterScale => {
    if (v === undefined) return { ...DEFAULT_SCALE };
    if (isObj(v) && [v.A, v.B, v.C, v.D].every((n) => typeof n === 'number' && Number.isFinite(n))) {
      return { A: v.A as number, B: v.B as number, C: v.C as number, D: v.D as number };
    }
    stats.skipped += 1;
    return { ...DEFAULT_SCALE };
  };

  const category = (c: Obj): GradeCategory => ({
    id: id(c.id),
    name: text(c.name),
    weight: text(c.weight),
    earnedPoints: text(legacy ? c.earned : c.earnedPoints),
    possiblePoints: text(legacy ? c.possible : c.possiblePoints),
  });

  const gradeClass = (p: Obj): GradeClass => {
    const rawCats = list(legacy ? p.cats : p.categories);
    const categories = rawCats.map(category);
    // Map the stored id to the (possibly repaired) one. First occurrence wins.
    const idMap = new Map<unknown, string>();
    rawCats.forEach((c, i) => {
      if (!idMap.has(c.id)) idMap.set(c.id, categories[i].id);
    });

    const assignments = list(legacy ? p.assigns : p.assignments).map((a): Assignment => {
      const ref = legacy ? a.cat : a.categoryId;
      let categoryId = idMap.get(ref) ?? null;
      const missing = categoryId === null && categories.length > 0;
      // The old app moved these to the first category, so do the same and report it.
      if (missing && (legacy || (ref !== null && ref !== undefined))) {
        categoryId = categories[0].id;
        if (ref !== null && ref !== undefined) stats.reassigned += 1;
      }
      const locked = legacy ? a.lock === true : a.status === 'locked';
      return {
        id: id(a.id),
        name: text(a.name),
        categoryId,
        possiblePoints: text(legacy ? a.pts : a.possiblePoints),
        status: locked ? 'locked' : 'unresolved',
        earnedPoints: text(legacy ? a.score : a.earnedPoints),
      };
    });

    return {
      id: id(p.id),
      name: text(p.name),
      gradingMode: (legacy ? p.mode : p.gradingMode) === 'points' ? 'points' : 'weighted',
      targetPercentage: text(legacy ? p.target : p.targetPercentage),
      categories,
      assignments,
      scale: scale(p.scale),
      ...(p.isSample === true ? { isSample: true } : {}),
    };
  };

  return { stats, list, gradeClass };
}

/** Accepts a parsed v2 object or a v1 `{profiles, active, theme}` object. */
export function readData(raw: unknown): ReadResult {
  if (!isObj(raw)) throw new UnreadableData('Not GradeCalc data.');
  const version = raw.schemaVersion;
  if (typeof version === 'number' && version > 2) throw new FutureVersion('Made by a newer version of GradeCalc.');
  const legacy = version === undefined && Array.isArray(raw.profiles);
  if (!legacy && !(version === 2 && Array.isArray(raw.classes))) throw new UnreadableData('Not GradeCalc data.');

  const r = reader(legacy);
  const entries = r.list(legacy ? raw.profiles : raw.classes);
  const classes = entries.map(r.gradeClass);
  const wanted = legacy ? raw.active : raw.activeClassId;
  const index = entries.findIndex((e) => e.id === wanted);
  const activeClassId = classes[index]?.id ?? classes[0]?.id ?? null;
  const theme: ThemePreference =
    raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : legacy ? 'dark' : 'system';

  return { data: { schemaVersion: 2, activeClassId, theme, classes }, ...r.stats };
}

export function parseData(json: string): ReadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new UnreadableData('This isn’t valid JSON.');
  }
  return readData(raw);
}
