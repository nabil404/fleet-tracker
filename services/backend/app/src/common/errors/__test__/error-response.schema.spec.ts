import type { ErrorResponse } from '@tracker/types/errors';
import type { z } from 'zod';
import { errorResponseSchema } from '../error-response.schema.js';

// `pnpm --filter backend typecheck` fails here when the two differ.
it('documents the same type that the backend and frontend share', () => {
  expectTypeOf<z.infer<typeof errorResponseSchema>>().toEqualTypeOf<ErrorResponse>();
});
