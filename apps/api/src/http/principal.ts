import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import { AppError, type Owner } from '@sanvad/server';
import type { FastifyRequest } from 'fastify';

/** The signed-in person a request acts for. */
export type Principal = Owner & {
  name: string;
  email: string;
  role: 'user' | 'admin';
  createdAt: Date;
};

declare module 'fastify' {
  interface FastifyRequest {
    principal?: Principal;
  }
}

export const PUBLIC_ROUTE = 'sanvad:public';
export const REQUIRED_ROLE = 'sanvad:role';

/** Opts a route out of sign-in. Every other route requires it. */
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
export const RequireRole = (role: Principal['role']) => SetMetadata(REQUIRED_ROLE, role);

export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Principal => {
    const { principal } = context.switchToHttp().getRequest<FastifyRequest>();
    if (!principal) throw new AppError('UNAUTHENTICATED', 'Please sign in.');
    return principal;
  },
);
