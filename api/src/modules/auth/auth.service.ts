import { createHash, randomBytes } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { NotificationType, Platform, Prisma, User, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import type { OAuth2Client } from 'google-auth-library';

import { PrismaService } from '../../prisma/prisma.service';
import { NotificationDispatcherService } from '../notifications/notification-dispatcher.service';
import { AuthResponseDto } from './dto/auth-response.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { GoogleCallbackQueryDto } from './dto/google-callback-query.dto';
import { GoogleLinkCallbackQueryDto } from './dto/google-link-callback-query.dto';
import { GoogleLinkResponseDto } from './dto/google-link-response.dto';
import { GoogleLinkStartResponseDto } from './dto/google-link-start-response.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { GOOGLE_OAUTH_CLIENT } from './google-oauth-client.provider';
import { LoginResponseDto } from './dto/login-response.dto';
import { LoginDto } from './dto/login.dto';
import { MessageResponseDto } from './dto/message-response.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { TokenPairResponseDto } from './dto/token-pair-response.dto';
import { UserResponseDto } from './dto/user-response.dto';
import type { GoogleLinkStatePayload } from './types/jwt-payload.type';

const SALT_ROUNDS = 10;
const GOOGLE_LINK_STATE_TTL = '10m';

interface GoogleProfile {
  googleId: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

// A hash of a random, throwaway value — compared against when the account
// doesn't exist so login takes the same time either way and can't be used
// to probe which emails are registered.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(randomBytes(32).toString('hex'), SALT_ROUNDS);

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Inject(GOOGLE_OAUTH_CLIENT) private readonly googleClient: OAuth2Client,
    @Optional() private readonly notificationDispatcher?: NotificationDispatcherService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponseDto> {
    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
          fullName: dto.fullName,
          passwordHash,
        },
      });

      if (this.notificationDispatcher) {
        try {
          await this.notificationDispatcher.dispatch({
            userId: user.id,
            senderId: null,
            type: NotificationType.SYSTEM,
            title: 'Chào mừng bạn đến với WEGO! 🎉',
            content: 'Khám phá các điểm đến hấp dẫn và lên kế hoạch cho chuyến đi đầu tiên của bạn ngay hôm nay.',
            eventKey: `WELCOME:${user.id}`,
          });
        } catch (err) {
          this.logger.warn(`Failed to dispatch welcome notification for user ${user.id}: ${err}`);
        }
      }

      const tokens = await this.issueTokens(user);
      return this.toAuthResponse(tokens, user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Email is already in use');
      }

      throw error;
    }
  }

  async login(dto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );

    if (!user || !isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    this.assertActive(user);

    const tokens = await this.issueTokens(user);
    return this.toAuthResponse(tokens, user);
  }

  async refresh(dto: RefreshTokenDto): Promise<TokenPairResponseDto> {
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

    const tokens = await this.issueTokens(user, existing.platform ?? undefined);
    return { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
  }

  async changePassword(userId: number, dto: ChangePasswordDto): Promise<MessageResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Invalid or expired session');
    }
    this.assertActive(user);

    if (!user.passwordHash) {
      throw new BadRequestException('This account does not have a password. Use password reset.');
    }
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    if (await bcrypt.compare(dto.newPassword, user.passwordHash)) {
      throw new BadRequestException('New password must be different from the current password');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, SALT_ROUNDS);

    await this.prisma.$transaction(async (tx) => {
      // Compare-and-swap prevents concurrent changes from overwriting a newer password.
      const updated = await tx.user.updateMany({
        where: {
          id: user.id,
          status: UserStatus.ACTIVE,
          passwordHash: user.passwordHash,
          authVersion: user.authVersion,
        },
        data: { passwordHash, authVersion: { increment: 1 } },
      });
      if (updated.count !== 1) {
        throw new UnauthorizedException('Account credentials changed. Please log in again.');
      }

      await tx.refreshToken.updateMany({
        where: { userId: user.id, revoked: false },
        data: { revoked: true },
      });
      // Previously issued OTPs/reset tokens must not overwrite the new password later.
      await tx.passwordResetOtp.updateMany({
        where: { userId: user.id, consumedAt: null },
        data: { consumedAt: new Date() },
      });
    });

    return { message: 'Mật khẩu đã được cập nhật.' };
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

  /** Native / mobile login: client already has an idToken from Google Sign-In. */
  async loginWithGoogle(dto: GoogleLoginDto): Promise<LoginResponseDto> {
    const profile = await this.verifyGoogleIdToken(dto.idToken);
    const user = await this.findOrCreateGoogleUser(profile);

    this.assertActive(user);

    return this.issueTokens(user, dto.platform);
  }

  /** Web login/register: browser was redirected back from Google with an authorization code. */
  async handleGoogleCallback(dto: GoogleCallbackQueryDto): Promise<LoginResponseDto> {
    const callbackUrl = this.configService.getOrThrow<string>('google.callbackUrl');
    const idToken = await this.exchangeCodeForIdToken(dto.code, callbackUrl);
    const profile = await this.verifyGoogleIdToken(idToken);
    const user = await this.findOrCreateGoogleUser(profile);

    this.assertActive(user);

    return this.issueTokens(user, Platform.WEB);
  }

  /**
   * Step 1 of linking: the caller is already authenticated with a normal
   * access token. Returns the Google consent URL to redirect the browser to,
   * with a short-lived signed `state` carrying the caller's user id — a full
   * page redirect can't carry an Authorization header, so `state` is how the
   * link-account callback later recovers "who asked for this".
   */
  async startGoogleLink(userId: number): Promise<GoogleLinkStartResponseDto> {
    const statePayload: GoogleLinkStatePayload = { sub: userId, purpose: 'google-link' };
    const state = await this.jwtService.signAsync(statePayload, {
      expiresIn: GOOGLE_LINK_STATE_TTL,
    });

    const params = new URLSearchParams({
      client_id: this.configService.getOrThrow<string>('google.webClientId'),
      redirect_uri: this.configService.getOrThrow<string>('google.linkCallbackUrl'),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'consent select_account',
    });

    return { url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` };
  }

  /**
   * Step 2 of linking: Google redirected back with a code + the `state` from
   * step 1. Attaches the verified Google identity to the user encoded in `state`.
   */
  async linkGoogleAccount(dto: GoogleLinkCallbackQueryDto): Promise<GoogleLinkResponseDto> {
    const userId = await this.verifyGoogleLinkState(dto.state);

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Invalid or expired link request');
    }
    this.assertActive(user);

    const linkCallbackUrl = this.configService.getOrThrow<string>('google.linkCallbackUrl');
    const idToken = await this.exchangeCodeForIdToken(dto.code, linkCallbackUrl);
    const profile = await this.verifyGoogleIdToken(idToken);

    if (!profile.emailVerified) {
      throw new UnauthorizedException('Google account email is not verified');
    }

    const alreadyLinked = await this.prisma.user.findUnique({
      where: { googleId: profile.googleId },
    });
    if (alreadyLinked && alreadyLinked.id !== user.id) {
      throw new ConflictException('This Google account is already linked to a different user');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { googleId: profile.googleId, isVerified: true },
    });

    return { linked: true, email: user.email };
  }

  private async verifyGoogleLinkState(state: string): Promise<number> {
    let payload: GoogleLinkStatePayload;

    try {
      payload = await this.jwtService.verifyAsync<GoogleLinkStatePayload>(state);
    } catch {
      throw new UnauthorizedException('Invalid or expired link request');
    }

    if (payload.purpose !== 'google-link') {
      throw new UnauthorizedException('Invalid or expired link request');
    }

    return payload.sub;
  }

  private async exchangeCodeForIdToken(code: string, redirectUri: string): Promise<string> {
    let idToken: string | null | undefined;

    try {
      const { tokens } = await this.googleClient.getToken({ code, redirect_uri: redirectUri });
      idToken = tokens.id_token;
    } catch {
      throw new UnauthorizedException('Invalid Google authorization code');
    }

    if (!idToken) {
      throw new UnauthorizedException('Invalid Google authorization code');
    }

    return idToken;
  }

  private async verifyGoogleIdToken(idToken: string): Promise<GoogleProfile> {
    const audience = [
      this.configService.get<string>('google.webClientId'),
      this.configService.get<string>('google.androidClientId'),
      this.configService.get<string>('google.iosClientId'),
    ].filter((id): id is string => Boolean(id));

    let payload: import('google-auth-library').TokenPayload | undefined;

    try {
      const ticket = await this.googleClient.verifyIdToken({ idToken, audience });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Invalid Google credential');
    }

    if (!payload?.sub || !payload.email) {
      throw new UnauthorizedException('Invalid Google credential');
    }

    return {
      googleId: payload.sub,
      email: payload.email,
      emailVerified: payload.email_verified ?? false,
      name: payload.name ?? payload.email,
    };
  }

  private async findOrCreateGoogleUser(profile: GoogleProfile): Promise<User> {
    if (!profile.emailVerified) {
      throw new UnauthorizedException('Google account email is not verified');
    }

    const byGoogleId = await this.prisma.user.findUnique({
      where: { googleId: profile.googleId },
    });
    if (byGoogleId) {
      return byGoogleId;
    }

    const byEmail = await this.prisma.user.findUnique({ where: { email: profile.email } });

    if (!byEmail) {
      const newUser = await this.prisma.user.create({
        data: {
          email: profile.email,
          fullName: profile.name,
          googleId: profile.googleId,
          isVerified: true,
          passwordHash: null,
        },
      });

      if (this.notificationDispatcher) {
        try {
          await this.notificationDispatcher.dispatch({
            userId: newUser.id,
            senderId: null,
            type: NotificationType.SYSTEM,
            title: 'Chào mừng bạn đến với WEGO! 🎉',
            content: 'Khám phá các điểm đến hấp dẫn và lên kế hoạch cho chuyến đi đầu tiên của bạn ngay hôm nay.',
            eventKey: `WELCOME:${newUser.id}`,
          });
        } catch (err) {
          this.logger.warn(`Failed to dispatch welcome notification for user ${newUser.id}: ${err}`);
        }
      }

      return newUser;
    }

    if (byEmail.isVerified) {
      // Google re-confirms an email this account already proved ownership of
      // through our own flow — safe to auto-link, no extra step needed.
      return this.prisma.user.update({
        where: { id: byEmail.id },
        data: { googleId: profile.googleId },
      });
    }

    // Existing account, same email, never verified through our own flow — do
    // NOT silently take it over here. This blocks a "pre-hijack": an attacker
    // registers the victim's email ahead of time, hoping a later Google login
    // on that email auto-merges into the attacker's account. The legitimate
    // owner must prove control by logging in with the password first, then
    // call /auth/google/link-account to explicitly claim it.
    throw new ConflictException(
      'An account with this email already exists. Log in with your password, then link your Google account from settings.',
    );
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
      authVersion: user.authVersion,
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

  private toAuthResponse(tokens: LoginResponseDto, user: User): AuthResponseDto {
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        avatarUrl: user.avatarUrl,
        isVerified: user.isVerified,
        status: user.status,
        remainingTrips: user.remainingTrips,
      },
    };
  }
}
