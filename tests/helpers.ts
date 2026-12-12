import type { Assignment, GradeCategory, GradeClass } from '../src/domain/types';

export const cat = (id: string, weight: string, earnedPoints: string, possiblePoints: string): GradeCategory => ({
  id, name: id, weight, earnedPoints, possiblePoints,
});
export const work = (id: string, categoryId: string | null, possiblePoints: string, score?: string): Assignment => ({
  id, name: id, categoryId, possiblePoints,
  status: score === undefined ? 'unresolved' : 'locked',
  earnedPoints: score ?? '',
});
export const klass = (over: Partial<GradeClass> = {}): GradeClass => ({
  id: 'k', name: 'Chem', gradingMode: 'weighted', targetPercentage: '90',
  categories: [cat('sum', '70', '523', '580'), cat('form', '30', '134', '150')],
  assignments: [], scale: { A: 90, B: 80, C: 70, D: 60 }, ...over,
});
