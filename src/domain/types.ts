export type GradingMode = 'weighted' | 'points';
export type AssignmentStatus = 'unresolved' | 'locked';
export type ThemePreference = 'light' | 'dark' | 'system';

/**
 * Numeric fields hold exactly what the student typed. An empty field, an
 * unfinished "12." and a real "0" stay distinct, and nothing is lost on
 * refresh. `parseNumber` is the only way they become numbers.
 */
export type NumericText = string;

export interface GradeCategory {
  id: string;
  name: string;
  weight: NumericText;
  earnedPoints: NumericText;
  possiblePoints: NumericText;
}

export interface Assignment {
  id: string;
  name: string;
  categoryId: string | null;
  possiblePoints: NumericText;
  status: AssignmentStatus;
  /** Only used while locked. Kept while unresolved so unlocking is reversible. */
  earnedPoints: NumericText;
}

export interface LetterScale {
  A: number;
  B: number;
  C: number;
  D: number;
}

export interface GradeClass {
  id: string;
  name: string;
  gradingMode: GradingMode;
  targetPercentage: NumericText;
  categories: GradeCategory[];
  assignments: Assignment[];
  scale: LetterScale;
  isSample?: boolean;
}

export interface GradeCalcData {
  schemaVersion: 2;
  activeClassId: string | null;
  theme: ThemePreference;
  classes: GradeClass[];
}
