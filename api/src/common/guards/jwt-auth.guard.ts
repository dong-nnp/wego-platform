import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Verifies the `Authorization: Bearer <accessToken>` header against the `jwt`
 * Passport strategy. Apply with `@UseGuards(JwtAuthGuard)` on any route that
 * requires an authenticated user.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
