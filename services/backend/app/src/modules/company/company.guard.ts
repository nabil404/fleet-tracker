import {
  createParamDecorator,
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Request } from 'express';
import { CodedException } from '@/common/errors/coded.exception';
import { DB, type Database } from '@/db/database';
import { activeCompany, type ActiveCompany } from './memberships';

type CompanyRequest = Request & { session: UserSession; company?: ActiveCompany };

/** Use on every route that reads or changes a company's data. Runs after SessionGuard. */
@Injectable()
export class CompanyGuard implements CanActivate {
  constructor(@Inject(DB) private readonly db: Database) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<CompanyRequest>();
    const company = await activeCompany(this.db, request.session.session);
    if (!company) throw new CodedException(403, 'NO_ACTIVE_COMPANY', 'You are not in a company');
    request.company = company;
    return true;
  }
}

/** The company to use in withCompany() and in queries. Never take one from the request. */
export const CurrentCompany = createParamDecorator(
  (_: unknown, context: ExecutionContext): ActiveCompany => {
    const { company } = context.switchToHttp().getRequest<CompanyRequest>();
    if (!company) throw new Error('This route needs CompanyGuard');
    return company;
  },
);
