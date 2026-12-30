import { BadRequestException } from '@nestjs/common';
import type { FieldErrors } from '@tracker/types/errors';

/** ErrorEnvelopeFilter turns this into a 400 that lists the fields. */
export class ValidationFailedException extends BadRequestException {
  constructor(readonly fields: FieldErrors) {
    super('Validation failed');
  }
}
