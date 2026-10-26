import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { NotificationType, Platform, Role, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import type { OAuth2Client } from 'google-auth-library';

import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from './auth.service';

type MockUser = {
  id: number;
  email: string;
  fullName: string;
  passwordHash: string | null;
  googleId: string | null;
  role: Role;
  status: UserStatus;
  isVerified: boolean;
  authVersion: number;
  avatarUrl: string | null;
  remainingTrips: number;
  createdAt: Date;
};

const baseUser = (overrides: Partial<MockUser> = {}): MockUser => ({
  id: 1,
  email: 'user@example.com',
  fullName: 'Test User',
  passwordHash: 'hashed',
  googleId: null,
  role: Role.USER,
  status: UserStatus.ACTIVE,
  isVerified: false,
  authVersion: 0,
  avatarUrl: null,
  remainingTrips: 0,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  ...overrides,
});

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    refreshToken: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    passwordResetOtp: { updateMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let jwtService: { signAsync: jest.Mock; verifyAsync: jest.Mock };
  let configService: { get: jest.Mock; getOrThrow: jest.Mock };
  let googleClient: { verifyIdToken: jest.Mock; getToken: jest.Mock };

  const CONFIG: Record<string, unknown> = {
    'refreshToken.ttlDays': 30,
    'jwt.accessTokenTtlSeconds': 900,
    'google.webClientId': 'web-client-id',
    'google.androidClientId': 'android-client-id',
    'google.iosClientId': undefined,
    'google.callbackUrl': 'http://localhost:3000/api/v1/auth/google/callback',
    'google.linkCallbackUrl': 'http://localhost:3000/api/v1/auth/google/link-account/callback',
  };

  const validGooglePayload = {
    sub: 'google-sub-123',
    email: 'user@example.com',
    email_verified: true,
    name: 'Test User',
  };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      refreshToken: {
        create: jest.fn().mockResolvedValue({}),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      passwordResetOtp: { updateMany: jest.fn() },
      $transaction: jest.fn(async (callback: (tx: typeof prisma) => unknown) => callback(prisma)),
    };
    jwtService = {
      signAsync: jest.fn().mockResolvedValue('signed.jwt.token'),
      verifyAsync: jest.fn(),
    };
    configService = {
      get: jest.fn((key: string) => CONFIG[key]),
      getOrThrow: jest.fn((key: string) => {
        const value = CONFIG[key];
        if (value === undefined) throw new Error(`Missing config: ${key}`);
        return value;
      }),
    };
    googleClient = {
      verifyIdToken: jest.fn(),
      getToken: jest.fn(),
    };

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
      googleClient as unknown as OAuth2Client,
    );
  });

  describe('documented email authentication contract', () => {
    it('registers and returns the same exact response shape as login', async () => {
      const created = baseUser();
      prisma.user.create.mockResolvedValue(created);

      const result = await service.register({
        email: created.email,
        password: 'P@ssw0rd123',
        fullName: created.fullName,
      });

      expect(result).toEqual({
        accessToken: 'signed.jwt.token',
        refreshToken: expect.any(String),
        user: {
          id: created.id,
          fullName: created.fullName,
          email: created.email,
          avatarUrl: null,
          isVerified: false,
          status: UserStatus.ACTIVE,
          remainingTrips: 0,
        },
      });
      expect(Object.keys(result).sort()).toEqual(['accessToken', 'refreshToken', 'user']);
    });

    it('dispatches welcome notification with WELCOME:id key on registration', async () => {
      const mockDispatcher = { dispatch: jest.fn().mockResolvedValue({}) };
      const serviceWithDispatcher = new AuthService(
        prisma as unknown as PrismaService,
        jwtService as unknown as JwtService,
        configService as unknown as ConfigService,
        googleClient as unknown as OAuth2Client,
        mockDispatcher as any,
      );

      const created = baseUser({ id: 99 });
      prisma.user.create.mockResolvedValue(created);

      await serviceWithDispatcher.register({
        email: created.email,
        password: 'P@ssw0rd123',
        fullName: created.fullName,
      });

      expect(mockDispatcher.dispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 99,
          eventKey: 'WELCOME:99',
          type: NotificationType.SYSTEM,
        }),
      );
    });

    it('logs in and returns only the documented user fields', async () => {
      const password = 'P@ssw0rd123';
      const user = baseUser({ passwordHash: await bcrypt.hash(password, 4) });
      prisma.user.findUnique.mockResolvedValue(user);

      const result = await service.login({ email: user.email, password });

      expect(Object.keys(result).sort()).toEqual(['accessToken', 'refreshToken', 'user']);
      expect(Object.keys(result.user).sort()).toEqual(
        ['avatarUrl', 'email', 'fullName', 'id', 'isVerified', 'remainingTrips', 'status'].sort(),
      );
    });

    it('refreshes with an exact token-pair response', async () => {
      const user = baseUser();
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: 10,
        userId: user.id,
        revoked: false,
        expiresAt: new Date(Date.now() + 60_000),
        platform: Platform.WEB,
      });
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.refreshToken.update.mockResolvedValue({});

      const result = await service.refresh({ refreshToken: 'raw-refresh-token' });

      expect(Object.keys(result).sort()).toEqual(['accessToken', 'refreshToken']);
    });
  });

  describe('changePassword', () => {
    const dto = { currentPassword: 'P@ssw0rd123', newPassword: 'N3wP@ssword' };

    beforeEach(async () => {
      prisma.user.findUnique.mockResolvedValue(
        baseUser({ passwordHash: await bcrypt.hash(dto.currentPassword, 4) }),
      );
    });

    it('hashes the new password and invalidates sessions and reset requests atomically', async () => {
      await expect(service.changePassword(1, dto)).resolves.toEqual({
        message: 'Mật khẩu đã được cập nhật.',
      });

      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: 1 } });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      const update = prisma.user.updateMany.mock.calls[0][0] as {
        data: { passwordHash: string };
      };
      expect(update.data.passwordHash).not.toBe(dto.newPassword);
      await expect(bcrypt.compare(dto.newPassword, update.data.passwordHash)).resolves.toBe(true);
      await expect(bcrypt.compare(dto.currentPassword, update.data.passwordHash)).resolves.toBe(
        false,
      );
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: {
          id: 1,
          status: UserStatus.ACTIVE,
          passwordHash: expect.any(String),
          authVersion: 0,
        },
        data: { passwordHash: expect.any(String), authVersion: { increment: 1 } },
      });
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 1, revoked: false },
        data: { revoked: true },
      });
      expect(prisma.passwordResetOtp.updateMany).toHaveBeenCalledWith({
        where: { userId: 1, consumedAt: null },
        data: { consumedAt: expect.any(Date) },
      });
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('rejects an incorrect current password without writing anything', async () => {
      await expect(
        service.changePassword(1, { ...dto, currentPassword: 'WrongP@ss123' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects reuse of the current password', async () => {
      await expect(
        service.changePassword(1, { ...dto, newPassword: dto.currentPassword }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects a missing account', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.changePassword(1, dto)).rejects.toThrow(UnauthorizedException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects a Google-only account without a local password', async () => {
      prisma.user.findUnique.mockResolvedValue(
        baseUser({ passwordHash: null, googleId: 'google' }),
      );
      await expect(service.changePassword(1, dto)).rejects.toThrow(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it.each([UserStatus.BANNED, UserStatus.DELETED])('rejects a %s account', async (status) => {
      prisma.user.findUnique.mockResolvedValue(baseUser({ status }));
      await expect(service.changePassword(1, dto)).rejects.toThrow(ForbiddenException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects when credentials or account status changed before the write', async () => {
      prisma.user.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.changePassword(1, dto)).rejects.toThrow(UnauthorizedException);
      expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
      expect(prisma.passwordResetOtp.updateMany).not.toHaveBeenCalled();
    });

    it('propagates a revocation failure to abort the transaction', async () => {
      prisma.refreshToken.updateMany.mockRejectedValue(new Error('Database unavailable'));
      await expect(service.changePassword(1, dto)).rejects.toThrow('Database unavailable');
      expect(prisma.passwordResetOtp.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('loginWithGoogle', () => {
    it('creates a new user when neither googleId nor email match', async () => {
      googleClient.verifyIdToken.mockResolvedValue({ getPayload: () => validGooglePayload });
      prisma.user.findUnique.mockResolvedValue(null); // by googleId, then by email
      const created = baseUser({
        googleId: 'google-sub-123',
        isVerified: true,
        passwordHash: null,
      });
      prisma.user.create.mockResolvedValue(created);

      const result = await service.loginWithGoogle({ idToken: 'valid-token' });

      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'user@example.com',
            googleId: 'google-sub-123',
            isVerified: true,
            passwordHash: null,
          }),
        }),
      );
      expect(result.accessToken).toBe('signed.jwt.token');
      expect(result.user.email).toBe('user@example.com');
    });

    it('logs in directly when a user already has this googleId', async () => {
      googleClient.verifyIdToken.mockResolvedValue({ getPayload: () => validGooglePayload });
      const existing = baseUser({ googleId: 'google-sub-123', isVerified: true });
      prisma.user.findUnique.mockResolvedValueOnce(existing); // found by googleId

      const result = await service.loginWithGoogle({
        idToken: 'valid-token',
        platform: Platform.ANDROID,
      });

      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(prisma.refreshToken.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ platform: Platform.ANDROID }) }),
      );
      expect(result.user.email).toBe(existing.email);
    });

    it('rejects when Google reports the email as unverified', async () => {
      googleClient.verifyIdToken.mockResolvedValue({
        getPayload: () => ({ ...validGooglePayload, email_verified: false }),
      });

      await expect(service.loginWithGoogle({ idToken: 'valid-token' })).rejects.toThrow(
        UnauthorizedException,
      );
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('rejects an idToken Google fails to verify', async () => {
      googleClient.verifyIdToken.mockRejectedValue(new Error('bad token'));

      await expect(service.loginWithGoogle({ idToken: 'garbage' })).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('auto-links when an existing account with the same email is already verified', async () => {
      googleClient.verifyIdToken.mockResolvedValue({ getPayload: () => validGooglePayload });
      const existing = baseUser({ isVerified: true, googleId: null });
      prisma.user.findUnique
        .mockResolvedValueOnce(null) // by googleId — not found
        .mockResolvedValueOnce(existing); // by email — found, already verified
      prisma.user.update.mockResolvedValue({ ...existing, googleId: 'google-sub-123' });

      await service.loginWithGoogle({ idToken: 'valid-token' });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: existing.id },
        data: { googleId: 'google-sub-123' },
      });
    });

    it('refuses to auto-link an existing UNVERIFIED account with the same email', async () => {
      googleClient.verifyIdToken.mockResolvedValue({ getPayload: () => validGooglePayload });
      const existing = baseUser({ isVerified: false, googleId: null });
      prisma.user.findUnique
        .mockResolvedValueOnce(null) // by googleId
        .mockResolvedValueOnce(existing); // by email — unverified

      await expect(service.loginWithGoogle({ idToken: 'valid-token' })).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('rejects a banned user resolved via Google', async () => {
      googleClient.verifyIdToken.mockResolvedValue({ getPayload: () => validGooglePayload });
      const banned = baseUser({ googleId: 'google-sub-123', status: UserStatus.BANNED });
      prisma.user.findUnique.mockResolvedValueOnce(banned);

      await expect(service.loginWithGoogle({ idToken: 'valid-token' })).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('handleGoogleCallback', () => {
    it('exchanges the code, verifies the idToken, and issues tokens for platform WEB', async () => {
      googleClient.getToken.mockResolvedValue({ tokens: { id_token: 'exchanged-id-token' } });
      googleClient.verifyIdToken.mockResolvedValue({ getPayload: () => validGooglePayload });
      const existing = baseUser({ googleId: 'google-sub-123', isVerified: true });
      prisma.user.findUnique.mockResolvedValueOnce(existing);

      const result = await service.handleGoogleCallback({ code: 'auth-code' });

      expect(googleClient.getToken).toHaveBeenCalledWith({
        code: 'auth-code',
        redirect_uri: CONFIG['google.callbackUrl'],
      });
      expect(prisma.refreshToken.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ platform: Platform.WEB }) }),
      );
      expect(result.user.email).toBe(existing.email);
    });

    it('rejects when the code exchange fails', async () => {
      googleClient.getToken.mockRejectedValue(new Error('invalid_grant'));

      await expect(service.handleGoogleCallback({ code: 'bad-code' })).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects when Google returns no id_token', async () => {
      googleClient.getToken.mockResolvedValue({ tokens: {} });

      await expect(service.handleGoogleCallback({ code: 'auth-code' })).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('startGoogleLink', () => {
    it('signs a state token with no role and returns a Google consent URL', async () => {
      const result = await service.startGoogleLink(42);

      expect(jwtService.signAsync).toHaveBeenCalledWith(
        { sub: 42, purpose: 'google-link' },
        { expiresIn: '10m' },
      );
      expect(result.url).toContain('https://accounts.google.com/o/oauth2/v2/auth?');
      expect(result.url).toContain(encodeURIComponent(CONFIG['google.linkCallbackUrl'] as string));
      expect(result.url).toContain('state=signed.jwt.token');
    });
  });

  describe('linkGoogleAccount', () => {
    it('links the Google identity to the user encoded in state', async () => {
      jwtService.verifyAsync.mockResolvedValue({ sub: 7, purpose: 'google-link' });
      const currentUser = baseUser({ id: 7, googleId: null });
      prisma.user.findUnique
        .mockResolvedValueOnce(currentUser) // load user from state.sub
        .mockResolvedValueOnce(null); // no user already holds this googleId
      googleClient.getToken.mockResolvedValue({ tokens: { id_token: 'exchanged-id-token' } });
      googleClient.verifyIdToken.mockResolvedValue({ getPayload: () => validGooglePayload });
      prisma.user.update.mockResolvedValue({ ...currentUser, googleId: 'google-sub-123' });

      const result = await service.linkGoogleAccount({ code: 'auth-code', state: 'state-token' });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 7 },
        data: { googleId: 'google-sub-123', isVerified: true },
      });
      expect(result).toEqual({ linked: true, email: currentUser.email });
    });

    it('rejects an invalid or expired state token', async () => {
      jwtService.verifyAsync.mockRejectedValue(new Error('jwt expired'));

      await expect(
        service.linkGoogleAccount({ code: 'auth-code', state: 'bad-state' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects a state token whose purpose is not google-link', async () => {
      jwtService.verifyAsync.mockResolvedValue({ sub: 7, purpose: 'something-else' });

      await expect(
        service.linkGoogleAccount({ code: 'auth-code', state: 'wrong-purpose' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects when the Google account is already linked to a different user', async () => {
      jwtService.verifyAsync.mockResolvedValue({ sub: 7, purpose: 'google-link' });
      const currentUser = baseUser({ id: 7, googleId: null });
      const otherUser = baseUser({ id: 99, googleId: 'google-sub-123' });
      prisma.user.findUnique.mockResolvedValueOnce(currentUser).mockResolvedValueOnce(otherUser);
      googleClient.getToken.mockResolvedValue({ tokens: { id_token: 'exchanged-id-token' } });
      googleClient.verifyIdToken.mockResolvedValue({ getPayload: () => validGooglePayload });

      await expect(
        service.linkGoogleAccount({ code: 'auth-code', state: 'state-token' }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('is a no-op conflict guard when the Google account is already linked to the SAME user', async () => {
      jwtService.verifyAsync.mockResolvedValue({ sub: 7, purpose: 'google-link' });
      const currentUser = baseUser({ id: 7, googleId: 'google-sub-123' });
      prisma.user.findUnique.mockResolvedValueOnce(currentUser).mockResolvedValueOnce(currentUser);
      googleClient.getToken.mockResolvedValue({ tokens: { id_token: 'exchanged-id-token' } });
      googleClient.verifyIdToken.mockResolvedValue({ getPayload: () => validGooglePayload });
      prisma.user.update.mockResolvedValue(currentUser);

      const result = await service.linkGoogleAccount({ code: 'auth-code', state: 'state-token' });

      expect(result.linked).toBe(true);
    });
  });
});
