import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';

export const ROLES_KEY = 'roles';

/**
 * Restricts a route to the given roles. Combine with `RolesGuard` (which
 * reads this metadata) and put `JwtAuthGuard` first so `request.user` exists:
 *
 *   @Roles(Role.ADMIN)
 *   @UseGuards(JwtAuthGuard, RolesGuard)
 *   @Delete('users/:id')
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
