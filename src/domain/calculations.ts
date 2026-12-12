/** Pure grade math. No DOM, storage or React in this file. */
import type { Assignment, GradeCategory, GradeClass, LetterScale } from './types';
import { MAX_TARGET, parseNumber } from './validation';

const EPS = 1e-9;
const label = (name: string, fallback: string) => name.trim() || fallback;

interface Totals {
  earned: number;
  possible: number;
}

export interface CategoryStanding {
  id: string;
  /** Null when the category has no usable completed points. */
  percent: number | null;
  totals: Totals | null;
  problem: string | null;
}

export function categoryStanding(c: GradeCategory): CategoryStanding {
  const name = label(c.name, 'Unnamed category');
  const e = parseNumber(c.earnedPoints);
  const q = parseNumber(c.possiblePoints);
  const none = (problem: string | null): CategoryStanding => ({ id: c.id, percent: null, totals: null, problem });

  if (e.kind === 'invalid') return none(`Fix the points earned in ${name}.`);
  if (q.kind === 'invalid') return none(`Fix the points possible in ${name}.`);
  const earned = e.kind === 'ok' ? e.value : null;
  const possible = q.kind === 'ok' ? q.value : null;

  if (!possible) {
    if (earned) return none(`${name} has points earned but no points possible.`);
    return none(null);
  }
  if (earned === null) return none(`Enter the points earned in ${name} (0 is allowed).`);
  return { id: c.id, percent: (earned / possible) * 100, totals: { earned, possible }, problem: null };
}

export interface CurrentGrade {
  /** Null when there is nothing to grade yet. */
  percent: number | null;
  /** Things the student should fix; affected items are left out of `percent`. */
  problems: string[];
  countedCategories: number;
  totalCategories: number;
  earned: number;
  possible: number;
}

interface Bucket {
  category: GradeCategory;
  earned: number;
  possible: number;
}

/** Weighted average over buckets with points, with their weights rescaled to 100%. */
function weightedGrade(buckets: Bucket[]): { percent: number | null; used: number; problems: string[] } {
  const problems: string[] = [];
  let weightSum = 0;
  let sum = 0;
  let used = 0;
  for (const b of buckets) {
    if (b.possible <= 0) continue;
    const name = label(b.category.name, 'Unnamed category');
    const w = parseNumber(b.category.weight);
    if (w.kind !== 'ok') {
      problems.push(
        w.kind === 'empty' ? `Enter a weight for ${name} (0 is allowed).` : `Fix the weight for ${name}.`,
      );
      continue;
    }
    weightSum += w.value;
    sum += w.value * (b.earned / b.possible);
    used += 1;
  }
  if (used > 0 && weightSum <= 0) problems.push('The categories with points all have 0% weight.');
  return { percent: weightSum > 0 ? (sum / weightSum) * 100 : null, used, problems };
}

export function currentGrade(cls: GradeClass): CurrentGrade {
  const standings = cls.categories.map((c) => ({ c, s: categoryStanding(c) }));
  const problems = standings.flatMap(({ s }) => (s.problem ? [s.problem] : []));
  const buckets: Bucket[] = standings.flatMap(({ c, s }) => (s.totals ? [{ category: c, ...s.totals }] : []));
  const earned = buckets.reduce((t, b) => t + b.earned, 0);
  const possible = buckets.reduce((t, b) => t + b.possible, 0);
  const base = { earned, possible, totalCategories: cls.categories.length };

  if (cls.gradingMode === 'points') {
    return {
      ...base,
      percent: possible > 0 ? (earned / possible) * 100 : null,
      countedCategories: buckets.length,
      problems,
    };
  }
  const w = weightedGrade(buckets);
  return { ...base, percent: w.percent, countedCategories: w.used, problems: [...problems, ...w.problems] };
}

interface Item {
  assignment: Assignment;
  possible: number;
  /** Null when unresolved. */
  locked: number | null;
}

/** Validate upcoming work. `override` swaps one point value for a what-if. */
function readAssignments(cls: GradeClass, override?: Override) {
  const problems: string[] = [];
  const items: Item[] = [];
  const categoryIds = new Set(cls.categories.map((c) => c.id));

  cls.assignments.forEach((a, i) => {
    const name = label(a.name, `Assignment ${i + 1}`);
    let possible: number;
    if (override && override.assignmentId === a.id) {
      possible = override.possiblePoints;
    } else {
      const p = parseNumber(a.possiblePoints);
      if (p.kind !== 'ok') {
        problems.push(p.kind === 'empty' ? `Enter a point value for ${name}.` : `Fix the point value for ${name}.`);
        return;
      }
      possible = p.value;
    }
    let locked: number | null = null;
    if (a.status === 'locked') {
      const s = parseNumber(a.earnedPoints);
      if (s.kind !== 'ok') {
        problems.push(
          s.kind === 'empty' ? `Enter your score for ${name}, or set it back to unknown.` : `Fix the score for ${name}.`,
        );
        return;
      }
      locked = s.value;
    }
    if (cls.gradingMode === 'weighted' && (a.categoryId === null || !categoryIds.has(a.categoryId))) {
      problems.push(`Choose a category for ${name}.`);
      return;
    }
    items.push({ assignment: a, possible, locked });
  });
  return { items, problems };
}

/** Final grade if every unresolved assignment scores the fraction `x`. */
function gradeAt(cls: GradeClass, items: Item[], x: number): { percent: number | null; problems: string[] } {
  const buckets = new Map<string, Bucket>();
  for (const c of cls.categories) {
    const t = categoryStanding(c).totals;
    buckets.set(c.id, { category: c, earned: t?.earned ?? 0, possible: t?.possible ?? 0 });
  }
  let looseEarned = 0;
  let loosePossible = 0;
  for (const it of items) {
    const earned = it.locked ?? x * it.possible;
    const b = it.assignment.categoryId ? buckets.get(it.assignment.categoryId) : undefined;
    if (b) {
      b.earned += earned;
      b.possible += it.possible;
    } else {
      looseEarned += earned;
      loosePossible += it.possible;
    }
  }
  const all = [...buckets.values()];
  if (cls.gradingMode === 'points') {
    const earned = all.reduce((t, b) => t + b.earned, looseEarned);
    const possible = all.reduce((t, b) => t + b.possible, loosePossible);
    return { percent: possible > 0 ? (earned / possible) * 100 : null, problems: [] };
  }
  const problems = all
    .filter((b) => b.possible <= 0 && b.earned > 0)
    .map((b) => `${label(b.category.name, 'A category')} has points earned but no points possible.`);
  const w = weightedGrade(all);
  return { percent: w.percent, problems: [...problems, ...w.problems] };
}

export interface Override {
  assignmentId: string;
  possiblePoints: number;
}

export type ResultStatus =
  | 'no-unresolved'
  | 'incomplete'
  | 'no-impact'
  | 'secured'
  | 'achievable'
  | 'unreachable';

export interface RequiredScore {
  status: ResultStatus;
  targetPercent: number | null;
  /** Common score needed on unresolved work; 0.875 means 87.5%. */
  requiredFraction: number | null;
  requiredPoints: number | null;
  availablePoints: number;
  projectedAtZero: number | null;
  projectedAtFull: number | null;
  unresolvedCount: number;
  lockedCount: number;
  problems: string[];
}

export function requiredScore(cls: GradeClass, override?: Override): RequiredScore {
  const { items, problems } = readAssignments(cls, override);
  const unresolved = cls.assignments.filter((a) => a.status === 'unresolved');
  const t = parseNumber(cls.targetPercentage, MAX_TARGET);
  const target = t.kind === 'ok' ? t.value : null;

  for (const c of cls.categories) {
    const p = categoryStanding(c).problem;
    if (p) problems.push(p);
  }
  if (target === null) problems.push(`Enter a target grade from 0 to ${MAX_TARGET}%.`);

  const atZero = gradeAt(cls, items, 0);
  const atFull = gradeAt(cls, items, 1);
  problems.push(...atZero.problems);
  const availablePoints = items.filter((i) => i.locked === null).reduce((s, i) => s + i.possible, 0);

  const result: RequiredScore = {
    status: 'incomplete',
    targetPercent: target,
    requiredFraction: null,
    requiredPoints: null,
    availablePoints,
    projectedAtZero: atZero.percent,
    projectedAtFull: atFull.percent,
    unresolvedCount: unresolved.length,
    lockedCount: cls.assignments.length - unresolved.length,
    problems: [...new Set(problems)],
  };

  if (result.problems.length === 0 && atZero.percent === null) {
    result.problems.push(
      cls.gradingMode === 'weighted'
        ? 'Add points possible to a category that has a weight above 0%.'
        : 'Add points possible to a category or an assignment.',
    );
  }
  if (result.problems.length > 0) {
    // Never show a number built on missing or invalid data.
    result.projectedAtZero = null;
    result.projectedAtFull = null;
    return result;
  }
  const g0 = atZero.percent!;
  const g1 = atFull.percent!;
  const goal = target!;

  if (unresolved.length === 0) return { ...result, status: 'no-unresolved' };
  if (g1 - g0 <= EPS) return { ...result, status: 'no-impact' };
  if (goal <= g0 + EPS) return { ...result, status: 'secured', requiredFraction: 0, requiredPoints: 0 };

  // The grade is linear in x, so interpolate between the two end points.
  let x = (goal - g0) / (g1 - g0);
  const reachable = goal <= g1 + EPS;
  if (reachable) x = Math.min(1, x);
  return {
    ...result,
    status: reachable ? 'achievable' : 'unreachable',
    requiredFraction: x,
    requiredPoints: x * availablePoints,
  };
}

/** Final grade if every unresolved assignment scores `fraction`. Null if the data is incomplete. */
export function projectedGrade(cls: GradeClass, fraction: number): number | null {
  const r = requiredScore(cls);
  if (r.projectedAtZero === null || r.projectedAtFull === null) return null;
  return r.projectedAtZero + fraction * (r.projectedAtFull - r.projectedAtZero);
}

export function sensitivity(cls: GradeClass, assignmentId: string, values: number[]) {
  return values.map((possiblePoints) => ({
    possiblePoints,
    result: requiredScore(cls, { assignmentId, possiblePoints }),
  }));
}

export type Letter = 'A' | 'B' | 'C' | 'D' | 'F';

export function letterFor(percent: number, scale: LetterScale): Letter {
  // Grade the value as displayed (2 decimals) so "90.00%" is never shown as a B.
  const v = Math.round(percent * 100) / 100;
  if (v >= scale.A) return 'A';
  if (v >= scale.B) return 'B';
  if (v >= scale.C) return 'C';
  if (v >= scale.D) return 'D';
  return 'F';
}
