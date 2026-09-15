import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';

@Injectable()
export class PasswordResetMailer {
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: ConfigService) {
    this.from = config.getOrThrow<string>('smtp.from');
    this.transporter = nodemailer.createTransport({
      host: config.getOrThrow<string>('smtp.host'),
      port: config.getOrThrow<number>('smtp.port'),
      secure: config.getOrThrow<boolean>('smtp.secure'),
      auth: {
        user: config.getOrThrow<string>('smtp.user'),
        pass: config.getOrThrow<string>('smtp.password'),
      },
    });
  }

  async sendPasswordResetOtp(email: string, otp: string, ttlMinutes: number): Promise<void> {
    await this.transporter.sendMail({
      from: this.from,
      to: email,
      subject: '[WEGO Account] - Mã xác thực OTP',
      text: `Mã OTP đặt lại mật khẩu WEGO Account của bạn là ${otp}. Mã có hiệu lực trong ${ttlMinutes} phút.`,
      html: `<p>Mã OTP đặt lại mật khẩu WEGO Account của bạn là <strong>${otp}</strong>.</p><p>Mã có hiệu lực trong ${ttlMinutes} phút.</p>`,
    });
  }
}
