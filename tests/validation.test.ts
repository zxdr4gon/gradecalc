import { expect, it } from 'vitest';
import { parseNumber } from '../src/domain/validation';

it.each([['0', 0], ['12.5', 12.5], ['12,5', 12.5], ['12.', 12], ['.5', 0.5], [' 7 ', 7]])('reads %j', (s, value) => {
  expect(parseNumber(s)).toEqual({ kind: 'ok', value });
});
it.each(['-1', 'abc', '1e3', 'Infinity', 'NaN', '1,000', '1.2.3', '.', '99999999'])('rejects %j', (s) => {
  expect(parseNumber(s).kind).toBe('invalid');
});
it('keeps empty distinct from zero', () => {
  expect(parseNumber('  ')).toEqual({ kind: 'empty' });
});
