import {
  applyDecorators,
  createParamDecorator,
  Injectable,
  PayloadTooLargeException,
  UseInterceptors,
  type CallHandler,
  type ExecutionContext,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import type { Request } from 'express';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { CodedException } from '@/common/errors/coded.exception';
import { ValidationFailedException } from '@/common/errors/validation-failed.exception';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const FIELD = 'file';

const ReadOneFile = FileInterceptor(FIELD, {
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0 },
});

@Injectable()
class OneFileInterceptor extends ReadOneFile {
  override async intercept(context: ExecutionContext, next: CallHandler) {
    try {
      return await super.intercept(context, next);
    } catch (error) {
      if (!(error instanceof PayloadTooLargeException)) throw error;
      throw new CodedException(413, 'FILE_TOO_LARGE', 'The file is too large', {
        maxBytes: MAX_UPLOAD_BYTES,
      });
    }
  }
}

/** A route that takes one file, in the field `file` of a multipart form. Read it with FileBytes. */
export const TakesOneFile = (allowed: string) =>
  applyDecorators(
    UseInterceptors(OneFileInterceptor),
    ApiConsumes('multipart/form-data'),
    ApiBody({
      schema: {
        type: 'object',
        required: [FIELD],
        properties: { [FIELD]: { type: 'string', format: 'binary', description: allowed } },
      },
    }),
    ApiErrorResponse(400, 'There is no file. The code is VALIDATION_FAILED.'),
    ApiErrorResponse(413, 'The file is over 10 MB. The code is FILE_TOO_LARGE.'),
    ApiErrorResponse(415, `Only ${allowed} The code is FILE_TYPE_NOT_ALLOWED.`),
    ApiErrorResponse(503, 'The storage did not answer. The code is STORAGE_UNAVAILABLE.'),
  );

export const FileBytes = createParamDecorator((_: unknown, context: ExecutionContext): Buffer => {
  const { file } = context.switchToHttp().getRequest<Request>();
  if (file) return file.buffer;
  throw new ValidationFailedException({
    [FIELD]: [{ code: 'INVALID_INPUT', message: 'Send one file', params: {} }],
  });
});
