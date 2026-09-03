import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

import { AuthenticatedUser } from '../../modules/auth/types/jwt-payload.type';

/**
 * Reads the user attached by `JwtAuthGuard`. Only usable on routes that
 * declare `@UseGuards(JwtAuthGuard)` — otherwise `request.user` is undefined.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest<Request & { user: AuthenticatedUser }>();
    return request.user;
  },
);
