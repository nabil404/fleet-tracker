import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import { CONFIG, type AppConfig } from '@/config/config.js';
import { sameSecret } from '@/common/utils/same-secret.js';

@Injectable()
export class IngestSecretGuard implements CanActivate {
  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const secret = context.switchToHttp().getRequest<Request>().header('X-Ingest-Secret') ?? '';
    if (!sameSecret(secret, this.config.ingestSecret)) throw new UnauthorizedException();
    return true;
  }
}
