import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppError } from '@sanvad/server';
import type { FastifyRequest } from 'fastify';
import { PUBLIC_ROUTE, REQUIRED_ROLE, type Principal } from '../http/principal.js';
import { toAuthHeaders } from './auth-route.js';
import { AUTH, type Auth } from './auth.js';

/** Applied to every Nest route, so a new route is private unless it is marked public. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(PUBLIC_ROUTE, targets)) return true;

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const found = await this.auth.api.getSession({ headers: toAuthHeaders(request) });
    const orgId = found?.session.activeOrganizationId;
    if (!found || !orgId) throw new AppError('UNAUTHENTICATED', 'Please sign in.');

    const { user } = found;
    const principal: Principal = {
      userId: user.id,
      orgId,
      name: user.name,
      email: user.email,
      role: user.role === 'admin' ? 'admin' : 'user',
      createdAt: user.createdAt,
    };
    const requiredRole = this.reflector.getAllAndOverride<Principal['role'] | undefined>(
      REQUIRED_ROLE,
      targets,
    );
    if (requiredRole && principal.role !== requiredRole) {
      throw new AppError('FORBIDDEN', 'You do not have access to this.');
    }
    request.principal = principal;
    return true;
  }
}
