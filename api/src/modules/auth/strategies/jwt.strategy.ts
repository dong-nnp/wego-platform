import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { UserStatus } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { PrismaService } from '../../../prisma/prisma.service';
import { AuthenticatedUser, JwtPayload } from '../types/jwt-payload.type';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('jwt.accessSecret'),
    });
  }

  // Re-checked against the DB (not just trusted from the token) so a user
  // banned/deleted mid-session loses access before their token naturally expires.
  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    // Single-purpose tokens (e.g. the Google-link state token) are signed with
    // the same secret but never carry `role` — reject them here so they can't
    // be replayed as a session access token against a guarded route.
    if (!payload.role) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });

    if (
      !user ||
      user.status !== UserStatus.ACTIVE ||
      (payload.authVersion ?? 0) !== user.authVersion
    ) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    return { id: user.id, email: user.email, role: user.role };
  }
}
