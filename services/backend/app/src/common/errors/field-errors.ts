import type { FieldError, FieldErrors } from '@tracker/types/errors';
import type { z } from 'zod';

type Issue = z.core.$ZodIssue;

/** Groups what Zod found by field, in the shape the API answers with. */
export function toFieldErrors(error: z.ZodError): FieldErrors {
  const fields: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path.join('.') || '_root';
    (fields[field] ??= []).push({ ...codeAndParams(issue), message: issue.message });
  }
  return fields;
}

function codeAndParams(issue: Issue): Pick<FieldError, 'code' | 'params'> {
  switch (issue.code) {
    case 'invalid_type':
      return { code: 'INVALID_TYPE', params: { expected: issue.expected } };
    case 'invalid_format':
      return { code: 'INVALID_FORMAT', params: { format: issue.format } };
    case 'too_small':
      return {
        code: hasLength(issue.origin) ? 'MIN_LENGTH' : 'MIN_VALUE',
        params: { min: Number(issue.minimum) },
      };
    case 'too_big':
      return {
        code: hasLength(issue.origin) ? 'MAX_LENGTH' : 'MAX_VALUE',
        params: { max: Number(issue.maximum) },
      };
    default:
      return { code: 'INVALID_INPUT', params: {} };
  }
}

const hasLength = (origin: string) => ['string', 'array', 'set', 'map', 'file'].includes(origin);
