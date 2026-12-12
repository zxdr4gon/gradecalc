export type Parsed =
  | { kind: 'empty' }
  | { kind: 'invalid'; reason: string }
  | { kind: 'ok'; value: number };

export const MAX_VALUE = 1_000_000;
export const MAX_TARGET = 150;

/** Accepts "12", "12.", ".5" and "12,5". Rejects signs, thousands separators and junk. */
export function parseNumber(text: string, max: number = MAX_VALUE): Parsed {
  const s = text.trim();
  if (s === '') return { kind: 'empty' };
  if (s.startsWith('-')) return { kind: 'invalid', reason: 'Can’t be negative' };
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(s)) {
    return { kind: 'invalid', reason: 'Leave out thousands separators' };
  }
  if (!/^(\d+([.,]\d*)?|[.,]\d+)$/.test(s)) return { kind: 'invalid', reason: 'Enter a number' };
  const value = Number(s.replace(',', '.'));
  if (!Number.isFinite(value) || value > max) return { kind: 'invalid', reason: `Must be ${max} or less` };
  return { kind: 'ok', value };
}

export function numberOr<T>(text: string, fallback: T, max?: number): number | T {
  const p = parseNumber(text, max);
  return p.kind === 'ok' ? p.value : fallback;
}

export function fieldError(text: string, max?: number): string | null {
  const p = parseNumber(text, max);
  return p.kind === 'invalid' ? p.reason : null;
}
