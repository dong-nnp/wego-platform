import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

import { PrismaService } from '../../prisma/prisma.service';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { MessageResponseDto } from './dto/message-response.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyOtpResponseDto } from './dto/verify-otp-response.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { PasswordResetMailer } from './password-reset-mailer';
import type { PasswordResetTokenPayload } from './types/jwt-payload.type';

const SALT_ROUNDS = 10;
const OTP_SENT_MESSAGE = 'OTP đã được gửi về email.';
const PASSWORD_UPDATED_MESSAGE = 'Mật khẩu đã được cập nhật.';
const INVALID_OTP_MESSAGE = 'OTP không hợp lệ hoặc đã hết hạn';
const INVALID_RESET_TOKEN_MESSAGE = 'Reset token không hợp lệ hoặc đã hết hạn';

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly mailer: PasswordResetMailer,
  ) {}

  async forgotPassword(dto: ForgotPasswordDto): Promise<MessageResponseDto> {
    const response = { message: OTP_SENT_MESSAGE };
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });

    // Keep the same response for unknown/inactive accounts to prevent account enumeration.
    if (!user || user.status !== UserStatus.ACTIVE) {
      return response;
    }

    const now = new Date();
    const cooldownSeconds = this.config.get<number>('passwordReset.resendCooldownSeconds') ?? 60;
    const latest = await this.prisma.passwordResetOtp.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });

    if (latest && now.getTime() - latest.createdAt.getTime() < cooldownSeconds * 1000) {
      return response;
    }

    await this.prisma.passwordResetOtp.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: now },
    });

    const otp = randomInt(100000, 1000000).toString();
    const ttlSeconds = this.config.get<number>('passwordReset.otpTtlSeconds') ?? 600;
    const request = await this.prisma.passwordResetOtp.create({
      data: {
        userId: user.id,
        otpHash: this.hashOtp(user.id, otp),
        expiresAt: new Date(now.getTime() + ttlSeconds * 1000),
      },
    });

    try {
      await this.mailer.sendPasswordResetOtp(dto.email, otp, Math.ceil(ttlSeconds / 60));
    } catch (error) {
      await this.prisma.passwordResetOtp.update({
        where: { id: request.id },
        data: { consumedAt: new Date() },
      });
      this.logger.error(
        'Could not send password reset OTP',
        error instanceof Error ? error.stack : String(error),
      );
    }

    return response;
  }

  async verifyOtp(dto: VerifyOtpDto): Promise<VerifyOtpResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException(INVALID_OTP_MESSAGE);
    }

    const request = await this.prisma.passwordResetOtp.findFirst({
      where: { userId: user.id, verifiedAt: null, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    const now = new Date();
    const maxAttempts = this.config.get<number>('passwordReset.maxAttempts') ?? 5;

    if (!request || request.expiresAt.getTime() <= now.getTime()) {
      if (request) {
        await this.prisma.passwordResetOtp.update({
          where: { id: request.id },
          data: { consumedAt: now },
        });
      }
      throw new UnauthorizedException(INVALID_OTP_MESSAGE);
    }

    if (
      request.attemptCount >= maxAttempts ||
      !this.isOtpValid(user.id, dto.otp, request.otpHash)
    ) {
      const nextAttemptCount = request.attemptCount + 1;
      await this.prisma.passwordResetOtp.updateMany({
        where: {
          id: request.id,
          attemptCount: request.attemptCount,
          verifiedAt: null,
          consumedAt: null,
        },
        data: {
          attemptCount: { increment: 1 },
          ...(nextAttemptCount >= maxAttempts ? { consumedAt: now } : {}),
        },
      });
      throw new UnauthorizedException(INVALID_OTP_MESSAGE);
    }

    const claimed = await this.prisma.passwordResetOtp.updateMany({
      where: {
        id: request.id,
        attemptCount: request.attemptCount,
        verifiedAt: null,
        consumedAt: null,
      },
      data: { verifiedAt: now },
    });
    if (claimed.count !== 1) {
      throw new UnauthorizedException(INVALID_OTP_MESSAGE);
    }

    const payload: PasswordResetTokenPayload = {
      sub: user.id,
      purpose: 'password-reset',
      requestId: request.id,
    };
    const resetToken = await this.jwtService.signAsync(payload, {
      secret: this.config.getOrThrow<string>('passwordReset.secret'),
      expiresIn: this.config.get<number>('passwordReset.tokenTtlSeconds') ?? 600,
    });

    return { resetToken };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<MessageResponseDto> {
    const payload = await this.verifyResetToken(dto.resetToken);
    const passwordHash = await bcrypt.hash(dto.newPassword, SALT_ROUNDS);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordResetOtp.updateMany({
        where: {
          id: payload.requestId,
          userId: payload.sub,
          verifiedAt: { not: null },
          consumedAt: null,
        },
        data: { consumedAt: now },
      });
      if (claimed.count !== 1) {
        throw new UnauthorizedException(INVALID_RESET_TOKEN_MESSAGE);
      }

      const updatedUser = await tx.user.updateMany({
        where: { id: payload.sub, status: UserStatus.ACTIVE },
        data: {
          passwordHash,
          isVerified: true,
          authVersion: { increment: 1 },
        },
      });
      if (updatedUser.count !== 1) {
        throw new UnauthorizedException(INVALID_RESET_TOKEN_MESSAGE);
      }
      await tx.refreshToken.updateMany({
        where: { userId: payload.sub, revoked: false },
        data: { revoked: true },
      });
    });

    return { message: PASSWORD_UPDATED_MESSAGE };
  }

  private async verifyResetToken(token: string): Promise<PasswordResetTokenPayload> {
    let payload: PasswordResetTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<PasswordResetTokenPayload>(token, {
        secret: this.config.getOrThrow<string>('passwordReset.secret'),
      });
    } catch {
      throw new UnauthorizedException(INVALID_RESET_TOKEN_MESSAGE);
    }

    if (payload.purpose !== 'password-reset' || !payload.sub || !payload.requestId) {
      throw new UnauthorizedException(INVALID_RESET_TOKEN_MESSAGE);
    }
    return payload;
  }

  private hashOtp(userId: number, otp: string): string {
    return createHmac('sha256', this.config.getOrThrow<string>('passwordReset.secret'))
      .update(`${userId}:${otp}`)
      .digest('hex');
  }

  private isOtpValid(userId: number, otp: string, expectedHash: string): boolean {
    const actual = Buffer.from(this.hashOtp(userId, otp), 'hex');
    const expected = Buffer.from(expectedHash, 'hex');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }
}
