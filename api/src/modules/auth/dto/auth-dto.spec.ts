import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { ChangePasswordDto } from './change-password.dto';
import { ForgotPasswordDto } from './forgot-password.dto';
import { LoginDto } from './login.dto';
import { ResetPasswordDto } from './reset-password.dto';
import { VerifyOtpDto } from './verify-otp.dto';

describe('Authentication DTO validation', () => {
  it('accepts a current password and a strong new password without trimming either', async () => {
    const dto = plainToInstance(ChangePasswordDto, {
      currentPassword: ' old password ',
      newPassword: ' N3wP@ssword ',
    });
    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.currentPassword).toBe(' old password ');
    expect(dto.newPassword).toBe(' N3wP@ssword ');
  });

  it.each([
    {},
    { currentPassword: '', newPassword: 'N3wP@ssword' },
    { currentPassword: 'a'.repeat(256), newPassword: 'N3wP@ssword' },
    { currentPassword: 'current', newPassword: 'weak' },
    { currentPassword: 'current', newPassword: 'NewPassword1' },
    { currentPassword: 'current', newPassword: 'N3wP@ssword'.repeat(26) },
    { currentPassword: 123, newPassword: null },
  ])('rejects invalid change-password input %#', async (input) => {
    const dto = plainToInstance(ChangePasswordDto, input);
    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('rejects a user id supplied to change another account password', async () => {
    const dto = plainToInstance(ChangePasswordDto, {
      currentPassword: 'P@ssw0rd123',
      newPassword: 'N3wP@ssword',
      userId: 2,
    });
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors.some((error) => error.property === 'userId')).toBe(true);
  });

  it('normalizes a forgot-password email', async () => {
    const dto = plainToInstance(ForgotPasswordDto, { email: '  USER@Example.COM ' });

    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.email).toBe('user@example.com');
  });

  it('requires an OTP containing exactly six digits', async () => {
    const dto = plainToInstance(VerifyOtpDto, {
      email: 'user@example.com',
      otp: '12345a',
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('requires reset passwords to meet the registration password policy', async () => {
    const dto = plainToInstance(ResetPasswordDto, {
      resetToken: 'token',
      newPassword: 'weak',
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('rejects the undocumented platform field on email login', async () => {
    const dto = plainToInstance(LoginDto, {
      email: 'user@example.com',
      password: 'P@ssw0rd123',
      platform: 'WEB',
    });

    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors.some((error) => error.property === 'platform')).toBe(true);
  });
});
