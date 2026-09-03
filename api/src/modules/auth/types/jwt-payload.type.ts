import { Role } from '@prisma/client';

export interface JwtPayload {
  sub: number;
  role: Role;
}

export interface AuthenticatedUser {
  id: number;
  email: string;
  role: Role;
}
