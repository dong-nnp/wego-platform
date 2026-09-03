import { createHash, randomBytes } from 'node:crypto';

import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Platform, Prisma, User, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

import { PrismaService } from '../../prisma/prisma.service';
import { LoginResponseDto } from './dto/login-response.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { UserResponseDto } from './dto/user-response.dto';

const SALT_ROUNDS = 10;

// A hash of a random, throwaway value — compared against when the account
// doesn't exist so login takes the same time either way and can't be used
// to probe which emails are registered.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(randomBytes(32).toString('hex'), SALT_ROUNDS);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<UserResponseDto> {
    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
          fullName: dto.fullName,
          passwordHash,
        },
      });

      return this.toUserResponse(user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Email is already in use');
      }

      throw error;
    }
  }

  async login(dto: LoginDto): Promise<LoginResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );

    if (!user || !isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    this.assertActive(user);

    return this.issueTokens(user, dto.platform);
  }

  async refresh(dto: RefreshTokenDto): Promise<LoginResponseDto> {
    const tokenHash = this.hashRefreshToken(dto.refreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { refreshToken: tokenHash },
    });

    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (existing.revoked) {
      // The token was already rotated away or logged out, yet someone just
      // tried to use it again — a signal the raw value may have leaked.
      // Kill every other active session for this user as a precaution.
      await this.prisma.refreshToken.updateMany({
        where: { userId: existing.userId, revoked: false },
        data: { revoked: true },
      });
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (existing.expiresAt && existing.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.prisma.user.findUnique({ where: { id: existing.userId } });

    if (!user) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    this.assertActive(user);

    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revoked: true },
    });

    return this.issueTokens(user, existing.platform ?? undefined);
  }

  async logout(userId: number, dto: RefreshTokenDto): Promise<void> {
    const tokenHash = this.hashRefreshToken(dto.refreshToken);

    // Scoped to the authenticated user so a caller can only ever revoke their
    // own session, never one guessed/observed from someone else.
    await this.prisma.refreshToken.updateMany({
      where: { userId, refreshToken: tokenHash, revoked: false },
      data: { revoked: true },
    });
  }

  private assertActive(user: Pick<User, 'status'>): void {
    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('This account is no longer active');
    }
  }

  private async issueTokens(user: User, platform?: Platform): Promise<LoginResponseDto> {
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      role: user.role,
    });

    const refreshToken = randomBytes(64).toString('hex');
    const ttlDays = this.configService.get<number>('refreshToken.ttlDays') ?? 30;
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        refreshToken: this.hashRefreshToken(refreshToken),
        platform,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.configService.get<number>('jwt.accessTokenTtlSeconds') ?? 900,
      user: this.toUserResponse(user),
    };
  }

  /**
   * Refresh tokens are stored as a SHA-256 digest, not the raw value, so a
   * database leak alone can't be replayed as a valid session — same reasoning
   * as hashing passwords, just with a fast digest since the input is already
   * high-entropy random data rather than something guessable.
   */
  private hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private toUserResponse(user: {
    id: number;
    email: string;
    fullName: string;
    createdAt: Date;
  }): UserResponseDto {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      createdAt: user.createdAt,
    };
  }
}
