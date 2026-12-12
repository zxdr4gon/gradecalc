import type { Assignment, GradeCategory, GradeClass, LetterScale } from './types';

export const DEFAULT_SCALE: LetterScale = { A: 90, B: 80, C: 70, D: 60 };

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function newCategory(name = 'New category', weight = ''): GradeCategory {
  return { id: newId(), name, weight, earnedPoints: '', possiblePoints: '' };
}

export function newAssignment(name: string, categoryId: string | null): Assignment {
  return { id: newId(), name, categoryId, possiblePoints: '100', status: 'unresolved', earnedPoints: '' };
}

export function blankClass(name: string): GradeClass {
  return {
    id: newId(),
    name,
    gradingMode: 'weighted',
    targetPercentage: '90',
    categories: [newCategory('Summative', '70'), newCategory('Formative', '30')],
    assignments: [],
    scale: { ...DEFAULT_SCALE },
  };
}

export function sampleClass(): GradeClass {
  const summative = { ...newCategory('Summative', '70'), earnedPoints: '523', possiblePoints: '580' };
  const formative = { ...newCategory('Formative', '30'), earnedPoints: '134', possiblePoints: '150' };
  return {
    id: newId(),
    name: 'AP Chemistry (sample)',
    gradingMode: 'weighted',
    targetPercentage: '90',
    categories: [summative, formative],
    assignments: [
      newAssignment('Unit 4 Test', summative.id),
      { ...newAssignment('Lab Quiz', formative.id), possiblePoints: '20', status: 'locked', earnedPoints: '17' },
    ],
    scale: { ...DEFAULT_SCALE },
    isSample: true,
  };
}

export function duplicateClass(source: GradeClass): GradeClass {
  const ids = new Map(source.categories.map((c) => [c.id, newId()]));
  return {
    ...source,
    id: newId(),
    name: `${source.name.trim() || 'Untitled class'} (copy)`,
    scale: { ...source.scale },
    categories: source.categories.map((c) => ({ ...c, id: ids.get(c.id)! })),
    assignments: source.assignments.map((a) => ({
      ...a,
      id: newId(),
      categoryId: a.categoryId ? (ids.get(a.categoryId) ?? null) : null,
    })),
  };
}
