import { Injectable, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@thallesp/nestjs-better-auth';
import { CodedException } from '@/common/errors/coded.exception';

/**
 * Every route needs a session unless it is marked @AllowAnonymous(). This extends the
 * library's guard only to answer with a code that sends the browser to sign in.
 */
@Injectable()
export class SessionGuard extends AuthGuard {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      return await super.canActivate(context);
    } catch (error) {
      if (!(error instanceof UnauthorizedException)) throw error;
      throw new CodedException(401, 'AUTH_UNAUTHENTICATED', 'Sign in first');
    }
  }
}
