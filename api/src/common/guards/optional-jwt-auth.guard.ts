import { ExecutionContext, Injectable } from '@nestjs/common';
import type { Observable } from 'rxjs';

import { JwtAuthGuard } from './jwt-auth.guard';

/**
 * Allows anonymous requests, but validates a bearer token when the caller
 * supplies one. Invalid or expired tokens must not silently become anonymous.
 */
@Injectable()
export class OptionalJwtAuthGuard extends JwtAuthGuard {
  canActivate(context: ExecutionContext): boolean | Promise<boolean> | Observable<boolean> {
    const request = context.switchToHttp().getRequest<{ headers: { authorization?: string } }>();
    if (!request.headers.authorization) {
      return true;
    }

    return super.canActivate(context) as boolean | Promise<boolean> | Observable<boolean>;
  }
}
