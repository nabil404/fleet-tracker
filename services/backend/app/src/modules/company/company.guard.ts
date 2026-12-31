import {
  createParamDecorator,
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { CompanyRole } from '@tracker/types/company';
import type { Request } from 'express';
import { CodedException } from '@/common/errors/coded.exception';
import { DB, type Database } from '@/db/database';
import { activeCompany, type ActiveCompany } from './memberships';

type CompanyRequest = Request & { session: UserSession; company?: ActiveCompany };

/** Limits a route, or a controller, to some roles. CompanyGuard checks it. */
export const AllowRoles = Reflector.createDecorator<CompanyRole[]>();

/** Who may change the fleet, and see phone numbers and papers. */
export const MANAGERS: CompanyRole[] = ['owner', 'dispatcher'];
export const EVERY_ROLE: CompanyRole[] = [...MANAGERS, 'viewer'];

/** Use on every route that reads or changes a company's data. Runs after SessionGuard. */
@Injectable()
export class CompanyGuard implements CanActivate {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<CompanyRequest>();
    const company = await activeCompany(this.db, request.session.session);
    if (!company) throw new CodedException(403, 'NO_ACTIVE_COMPANY', 'You are not in a company');
    const allowed = this.reflector.getAllAndOverride(AllowRoles, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (allowed && !allowed.includes(company.role)) {
      throw new CodedException(403, 'ROLE_NOT_ALLOWED', 'Your role does not allow this');
    }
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
