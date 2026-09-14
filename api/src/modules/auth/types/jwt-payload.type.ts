import { Role } from '@prisma/client';

export interface JwtPayload {
  sub: number;
  role: Role;
  authVersion?: number;
}

export interface AuthenticatedUser {
  id: number;
  email: string;
  role: Role;
}

/**
 * Short-lived, single-purpose token carrying the id of the user who started a
 * "link my Google account" redirect. Signed with the same JWT secret as access
 * tokens, but deliberately has no `role` — JwtStrategy rejects any token
 * missing `role`, so this can never be replayed as a normal session token.
 */
export interface GoogleLinkStatePayload {
  sub: number;
  purpose: 'google-link';
}

export interface PasswordResetTokenPayload {
  sub: number;
  purpose: 'password-reset';
  requestId: number;
}
