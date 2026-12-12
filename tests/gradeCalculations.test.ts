import { describe, expect, it } from 'vitest';
import { categoryStanding, currentGrade, letterFor, projectedGrade, requiredScore, sensitivity } from '../src/domain/calculations';
import { DEFAULT_SCALE } from '../src/domain/factory';
import { needPercentText, floorGradeText } from '../src/domain/format';
import { cat, klass, work } from './helpers';

describe('current grade', () => {
  it('weights category percentages', () => {
    expect(currentGrade(klass()).percent).toBeCloseTo(70 * (523 / 580) + 30 * (134 / 150), 10);
  });
  it('uses total points and ignores weights in points mode', () => {
    expect(currentGrade(klass({ gradingMode: 'points' })).percent).toBeCloseTo((657 / 730) * 100, 10);
  });
  it('rescales weights and skips categories with no points', () => {
    const k = klass({ categories: [cat('a', '50', '45', '50'), cat('b', '20', '8', '10'), cat('c', '30', '', '')] });
    const g = currentGrade(k);
    expect(g.percent).toBeCloseTo((50 * 90 + 20 * 80) / 70, 10);
    expect(g.countedCategories).toBe(2);
    expect(g.problems).toEqual([]);
  });
  it('ignores upcoming assignments, including locked ones', () => {
    const before = currentGrade(klass()).percent;
    expect(currentGrade(klass({ assignments: [work('t', 'sum', '100', '0')] })).percent).toBe(before);
  });
  it('is exactly 0 and 100 at the ends', () => {
    expect(currentGrade(klass({ categories: [cat('a', '1', '0', '10')] })).percent).toBe(0);
    expect(currentGrade(klass({ categories: [cat('a', '1', '10', '10')] })).percent).toBe(100);
  });
  it('is undefined with no categories, no points, or all-zero weights', () => {
    expect(currentGrade(klass({ categories: [] })).percent).toBeNull();
    expect(currentGrade(klass({ categories: [cat('a', '50', '', '')] })).percent).toBeNull();
    const zero = currentGrade(klass({ categories: [cat('a', '0', '5', '10')] }));
    expect(zero.percent).toBeNull();
    expect(zero.problems[0]).toMatch(/0% weight/);
  });
  it('handles extreme weights', () => {
    const k = klass({ categories: [cat('a', '0.000001', '1', '1'), cat('b', '1000000', '0', '1')] });
    expect(currentGrade(k).percent).toBeCloseTo(0, 6);
  });
  it('never treats blank or malformed input as zero', () => {
    for (const c of [cat('a', '1', '', '10'), cat('a', '1', 'abc', '10'), cat('a', '1', '5', ''), cat('a', '1', '5', '0')]) {
      expect(categoryStanding(c).percent).toBeNull();
      expect(categoryStanding(c).problem).not.toBeNull();
    }
    expect(categoryStanding(cat('a', '1', '0', '10')).percent).toBe(0);
  });
});

describe('required score', () => {
  const two = (over = {}) => klass({ assignments: [work('test', 'sum', '100'), work('quiz', 'form', '20', '17')], ...over });

  it('solves for the common score in weighted mode', () => {
    const r = requiredScore(two({ targetPercentage: '90' }));
    const x = r.requiredFraction!;
    const final = 70 * ((523 + 100 * x) / 680) + 30 * (151 / 170);
    expect(r.status).toBe('achievable');
    expect(final).toBeCloseTo(90, 9);
    expect(r.requiredPoints).toBeCloseTo(100 * x, 9);
    expect(r).toMatchObject({ unresolvedCount: 1, lockedCount: 1, availablePoints: 100 });
  });
  it('solves in points mode across several assignments', () => {
    const r = requiredScore(klass({ gradingMode: 'points', assignments: [work('a', 'sum', '50'), work('b', null, '70')] }));
    expect((657 + r.requiredFraction! * 120) / 850).toBeCloseTo(0.9, 10);
  });
  it('lets upcoming work activate an empty category', () => {
    const k = klass({
      categories: [cat('a', '50', '80', '100'), cat('lab', '50', '', '')],
      assignments: [work('l', 'lab', '40')],
      targetPercentage: '90',
    });
    expect(currentGrade(k).percent).toBeCloseTo(80, 10);
    expect(requiredScore(k)).toMatchObject({ status: 'achievable', requiredFraction: 1 });
  });
  it('reports secured, including at the exact zero boundary', () => {
    const k = klass({ gradingMode: 'points', categories: [cat('a', '1', '90', '90')], assignments: [work('t', 'a', '10')] });
    expect(requiredScore({ ...k, targetPercentage: '90' }).status).toBe('secured');
    expect(requiredScore({ ...k, targetPercentage: '0' })).toMatchObject({ status: 'secured', requiredPoints: 0 });
  });
  it('treats the exact 100% boundary as achievable', () => {
    const k = klass({ gradingMode: 'points', categories: [cat('a', '1', '2', '3')], assignments: [work('t', 'a', '3')] });
    const g1 = (5 / 6) * 100;
    const r = requiredScore({ ...k, targetPercentage: String(g1) });
    expect(r.status).toBe('achievable');
    expect(r.requiredFraction).toBeCloseTo(1, 9);
  });
  it('absorbs floating point noise at a boundary', () => {
    const k = klass({
      // (0.1 × 0.7 + 0.2 × 0.7) / 0.6 is 35.00000000000001 in floating point.
      categories: [cat('a', '0.1', '7', '10'), cat('b', '0.2', '7', '10'), cat('c', '0.3', '', '')],
      targetPercentage: '35',
      assignments: [work('t', 'c', '10')],
    });
    expect(requiredScore(k).status).toBe('secured');
  });
  it('reports unreachable with the needed percentage above 100', () => {
    const r = requiredScore(two({ targetPercentage: '99' }));
    expect(r.status).toBe('unreachable');
    expect(r.requiredFraction!).toBeGreaterThan(1);
    expect(r.projectedAtFull!).toBeLessThan(99);
  });
  it('reports no impact for zero-weight or zero-point work', () => {
    const zeroWeight = klass({ categories: [cat('a', '100', '8', '10'), cat('b', '0', '', '')], assignments: [work('t', 'b', '10')] });
    expect(requiredScore(zeroWeight).status).toBe('no-impact');
    expect(requiredScore(klass({ assignments: [work('t', 'sum', '0')] })).status).toBe('no-impact');
  });
  it('reports no unresolved work and still projects locked scores', () => {
    const r = requiredScore(klass({ assignments: [work('t', 'sum', '100', '0')] }));
    expect(r.status).toBe('no-unresolved');
    expect(r.requiredFraction).toBeNull();
    expect(r.projectedAtZero).toBeCloseTo(70 * (523 / 680) + 30 * (134 / 150), 10);
  });
  it('allows extra credit on a locked score', () => {
    const k = klass({ gradingMode: 'points', categories: [cat('a', '1', '5', '10')], assignments: [work('t', 'a', '10', '12')] });
    expect(requiredScore(k).projectedAtZero).toBeCloseTo(85, 10);
  });
  it.each([
    ['empty target', { targetPercentage: '' }, /target/],
    ['bad target', { targetPercentage: '9o' }, /target/],
    ['negative points', { assignments: [work('t', 'sum', '-5')] }, /point value/],
    ['blank points', { assignments: [work('t', 'sum', '')] }, /point value/],
    ['locked without score', { assignments: [work('t', 'sum', '10', '')] }, /score/],
    ['orphaned category', { assignments: [work('t', 'gone', '10')] }, /category/],
    ['no data at all', { categories: [], gradingMode: 'points' as const, assignments: [work('t', null, '0')] }, /points possible/],
  ])('is incomplete for %s and shows no number', (_n, over, message) => {
    const r = requiredScore(klass({ assignments: [work('t', 'sum', '100')], ...over }));
    expect(r.status).toBe('incomplete');
    expect(r.requiredFraction).toBeNull();
    expect(r.projectedAtFull).toBeNull();
    expect(r.problems.join(' ')).toMatch(message);
  });
  it('gives the same answer after switching modes back and forth', () => {
    const k = two();
    const back = { ...{ ...k, gradingMode: 'points' as const }, gradingMode: 'weighted' as const };
    expect(requiredScore(back)).toEqual(requiredScore(k));
  });
  it('projects a chosen score', () => {
    const k = two();
    const x = requiredScore(k).requiredFraction!;
    expect(projectedGrade(k, x)).toBeCloseTo(90, 9);
  });
});

describe('sensitivity', () => {
  it('recalculates per point value without mutating the class', () => {
    const k = klass({ assignments: [work('a', 'sum', '100'), work('b', 'sum', '50')], targetPercentage: '92' });
    const snapshot = JSON.stringify(k);
    const rows = sensitivity(k, 'b', [25, 50, 100]);
    expect(JSON.stringify(k)).toBe(snapshot);
    expect(rows[1].result).toEqual(requiredScore(k));
    expect(rows[0].result.availablePoints).toBe(125);
    expect(rows[0].result.requiredFraction).not.toBeCloseTo(rows[2].result.requiredFraction!, 4);
  });
});

describe('presentation', () => {
  it('rounds needed scores up and promised grades down', () => {
    expect(needPercentText(0.87401)).toBe('87.5%');
    expect(needPercentText(0.875)).toBe('87.5%');
    expect(needPercentText(1.00001)).toBe('100.1%');
    expect(floorGradeText(89.9999)).toBe('89.99%');
  });
  it('matches the letter to the shown percentage', () => {
    expect(letterFor(89.996, DEFAULT_SCALE)).toBe('A');
    expect(letterFor(89.994, DEFAULT_SCALE)).toBe('B');
    expect(letterFor(59.9, DEFAULT_SCALE)).toBe('F');
  });
});
