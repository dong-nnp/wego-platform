import { Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role, UserStatus } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { PasswordResetMailer } from './password-reset-mailer';
import { PasswordResetService } from './password-reset.service';

describe('PasswordResetService', () => {
  const user = {
    id: 1,
    email: 'user@example.com',
    fullName: 'Test User',
    passwordHash: 'hash',
    googleId: null,
    avatarUrl: null,
    phoneNumber: null,
    dateOfBirth: null,
    gender: null,
    role: Role.USER,
    remainingTrips: 0,
    isVerified: false,
    status: UserStatus.ACTIVE,
    authVersion: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  let service: PasswordResetService;
  let prisma: {
    user: { findUnique: jest.Mock; updateMany: jest.Mock };
    passwordResetOtp: {
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    refreshToken: { updateMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let jwt: { signAsync: jest.Mock; verifyAsync: jest.Mock };
  let mailer: { sendPasswordResetOtp: jest.Mock };

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    prisma = {
      user: { findUnique: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      passwordResetOtp: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      refreshToken: { updateMany: jest.fn() },
      $transaction: jest.fn(async (callback: (tx: typeof prisma) => unknown) => callback(prisma)),
    };
    jwt = { signAsync: jest.fn().mockResolvedValue('reset.jwt'), verifyAsync: jest.fn() };
    mailer = { sendPasswordResetOtp: jest.fn().mockResolvedValue(undefined) };
    const values: Record<string, unknown> = {
      'passwordReset.secret': 'password-reset-test-secret',
      'passwordReset.otpTtlSeconds': 600,
      'passwordReset.tokenTtlSeconds': 600,
      'passwordReset.maxAttempts': 5,
      'passwordReset.resendCooldownSeconds': 60,
    };
    const config = {
      get: jest.fn((key: string) => values[key]),
      getOrThrow: jest.fn((key: string) => values[key]),
    };

    service = new PasswordResetService(
      prisma as unknown as PrismaService,
      jwt as unknown as JwtService,
      config as unknown as ConfigService,
      mailer as unknown as PasswordResetMailer,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  it('returns the generic forgot-password response for an unknown email', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.forgotPassword({ email: 'missing@example.com' })).resolves.toEqual({
      message: 'OTP đã được gửi về email.',
    });
    expect(mailer.sendPasswordResetOtp).not.toHaveBeenCalled();
  });

  it('stores a hashed OTP and sends the six-digit code', async () => {
    prisma.user.findUnique.mockResolvedValue(user);
    prisma.passwordResetOtp.findFirst.mockResolvedValue(null);
    prisma.passwordResetOtp.updateMany.mockResolvedValue({ count: 0 });
    prisma.passwordResetOtp.create.mockImplementation(({ data }) => ({ id: 7, ...data }));

    await service.forgotPassword({ email: user.email });

    const otp = mailer.sendPasswordResetOtp.mock.calls[0][1] as string;
    const storedHash = prisma.passwordResetOtp.create.mock.calls[0][0].data.otpHash as string;
    expect(otp).toMatch(/^\d{6}$/);
    expect(storedHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedHash).not.toBe(otp);
  });

  it('does not send another OTP during the resend cooldown', async () => {
    prisma.user.findUnique.mockResolvedValue(user);
    prisma.passwordResetOtp.findFirst.mockResolvedValue({ createdAt: new Date() });

    await service.forgotPassword({ email: user.email });

    expect(prisma.passwordResetOtp.create).not.toHaveBeenCalled();
    expect(mailer.sendPasswordResetOtp).not.toHaveBeenCalled();
  });

  it('invalidates the OTP but keeps the generic response when SMTP fails', async () => {
    prisma.user.findUnique.mockResolvedValue(user);
    prisma.passwordResetOtp.findFirst.mockResolvedValue(null);
    prisma.passwordResetOtp.create.mockResolvedValue({ id: 7 });
    mailer.sendPasswordResetOtp.mockRejectedValue(new Error('SMTP down'));

    await expect(service.forgotPassword({ email: user.email })).resolves.toEqual({
      message: 'OTP đã được gửi về email.',
    });
    expect(prisma.passwordResetOtp.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: { consumedAt: expect.any(Date) },
    });
  });

  it('rejects an expired OTP and consumes it', async () => {
    prisma.user.findUnique.mockResolvedValue(user);
    prisma.passwordResetOtp.findFirst.mockResolvedValue({
      id: 7,
      expiresAt: new Date(Date.now() - 1),
      attemptCount: 0,
    });

    await expect(service.verifyOtp({ email: user.email, otp: '123456' })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.passwordResetOtp.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: { consumedAt: expect.any(Date) },
    });
  });

  it('consumes an OTP after the fifth invalid attempt', async () => {
    prisma.user.findUnique.mockResolvedValue(user);
    prisma.passwordResetOtp.findFirst.mockResolvedValue({
      id: 7,
      otpHash: '0'.repeat(64),
      expiresAt: new Date(Date.now() + 60_000),
      attemptCount: 4,
    });

    await expect(service.verifyOtp({ email: user.email, otp: '123456' })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.passwordResetOtp.updateMany).toHaveBeenCalledWith({
      where: {
        id: 7,
        attemptCount: 4,
        verifiedAt: null,
        consumedAt: null,
      },
      data: { attemptCount: { increment: 1 }, consumedAt: expect.any(Date) },
    });
  });

  it('verifies the correct OTP and returns a purpose-bound reset token', async () => {
    prisma.user.findUnique.mockResolvedValue(user);
    prisma.passwordResetOtp.findFirst.mockResolvedValue(null);
    prisma.passwordResetOtp.create.mockImplementation(({ data }) => ({ id: 7, ...data }));
    await service.forgotPassword({ email: user.email });
    const otp = mailer.sendPasswordResetOtp.mock.calls[0][1] as string;
    const createdData = prisma.passwordResetOtp.create.mock.calls[0][0].data;
    prisma.passwordResetOtp.findFirst.mockResolvedValue({
      id: 7,
      otpHash: createdData.otpHash,
      expiresAt: createdData.expiresAt,
      attemptCount: 0,
    });
    prisma.passwordResetOtp.updateMany.mockResolvedValue({ count: 1 });

    await expect(service.verifyOtp({ email: user.email, otp })).resolves.toEqual({
      resetToken: 'reset.jwt',
    });
    expect(jwt.signAsync).toHaveBeenCalledWith(
      { sub: user.id, purpose: 'password-reset', requestId: 7 },
      { secret: 'password-reset-test-secret', expiresIn: 600 },
    );
  });

  it('rejects an invalid reset token', async () => {
    jwt.verifyAsync.mockRejectedValue(new Error('expired'));

    await expect(
      service.resetPassword({ resetToken: 'invalid', newPassword: 'N3wP@ssword' }),
    ).rejects.toThrow(UnauthorizedException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('resets the password once, verifies the user and revokes every session', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: user.id, purpose: 'password-reset', requestId: 7 });
    prisma.passwordResetOtp.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      service.resetPassword({ resetToken: 'valid', newPassword: 'N3wP@ssword' }),
    ).resolves.toEqual({ message: 'Mật khẩu đã được cập nhật.' });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: user.id, status: UserStatus.ACTIVE },
      data: {
        passwordHash: expect.any(String),
        isVerified: true,
        authVersion: { increment: 1 },
      },
    });
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: user.id, revoked: false },
      data: { revoked: true },
    });
  });

  it('rejects reuse after the reset request has already been consumed', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: user.id, purpose: 'password-reset', requestId: 7 });
    prisma.passwordResetOtp.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.resetPassword({ resetToken: 'used', newPassword: 'N3wP@ssword' }),
    ).rejects.toThrow(UnauthorizedException);
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });
});
