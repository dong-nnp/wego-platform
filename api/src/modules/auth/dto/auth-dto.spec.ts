import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { ForgotPasswordDto } from './forgot-password.dto';
import { LoginDto } from './login.dto';
import { ResetPasswordDto } from './reset-password.dto';
import { VerifyOtpDto } from './verify-otp.dto';

describe('Authentication DTO validation', () => {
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
