import { z } from 'zod';
import { toFieldErrors } from '../field-errors.js';

const schema = z.object({
  name: z.string().min(2).max(4),
  items: z.array(z.object({ quantity: z.number().gt(0).max(9) })),
  at: z.iso.datetime(),
  kind: z.enum(['a', 'b']),
});
const valid = { name: 'abc', items: [{ quantity: 1 }], at: '2026-12-28T10:00:00Z', kind: 'a' };

function errorsFor(input: unknown) {
  const result = schema.safeParse(input);
  if (result.success) throw new Error('Expected the input to be invalid');
  return toFieldErrors(result.error);
}

describe('toFieldErrors', () => {
  it.each([
    ['items.0.quantity', { items: [{ quantity: 0 }] }, 'MIN_VALUE', { min: 0 }],
    ['items.0.quantity', { items: [{ quantity: 10 }] }, 'MAX_VALUE', { max: 9 }],
    ['name', { name: 'a' }, 'MIN_LENGTH', { min: 2 }],
    ['name', { name: 'abcde' }, 'MAX_LENGTH', { max: 4 }],
    ['at', { at: 'yesterday' }, 'INVALID_FORMAT', { format: 'datetime' }],
    ['name', { name: undefined }, 'INVALID_TYPE', { expected: 'string' }],
    ['kind', { kind: 'c' }, 'INVALID_INPUT', {}],
  ])('reports %s given %o as %s', (field, bad, code, params) => {
    expect(errorsFor({ ...valid, ...bad })).toEqual({
      [field]: [{ code, message: expect.any(String), params }],
    });
  });

  it('uses _root for a problem with the whole body', () => {
    expect(Object.keys(errorsFor([]))).toEqual(['_root']);
  });

  it('keeps every failure of one field', () => {
    const twoRules = z.object({ code: z.string().min(3).regex(/^\d+$/) });
    const result = twoRules.safeParse({ code: 'a' });
    expect(toFieldErrors(result.error!).code.map((error) => error.code)).toEqual([
      'MIN_LENGTH',
      'INVALID_FORMAT',
    ]);
  });
});
