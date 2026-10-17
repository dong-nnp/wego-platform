import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { Role, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { App } from 'supertest/types';

import { AuthController } from '../src/modules/auth/auth.controller';
import { AuthService } from '../src/modules/auth/auth.service';
import { GOOGLE_OAUTH_CLIENT } from '../src/modules/auth/google-oauth-client.provider';
import { PasswordResetService } from '../src/modules/auth/password-reset.service';
import { JwtStrategy } from '../src/modules/auth/strategies/jwt.strategy';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Change password (e2e)', () => {
  const secret = 'change-password-test-secret';
  const path = '/api/v1/auth/change-password';
  const dto = { currentPassword: 'P@ssw0rd123', newPassword: 'N3wP@ssword' };
  let app: INestApplication<App>;
  let token: string;
  const user = {
    id: 7,
    email: 'user@example.com',
    role: Role.USER,
    status: UserStatus.ACTIVE,
    passwordHash: '',
    authVersion: 0,
  };
  const tx = {
    user: { updateMany: jest.fn() },
    refreshToken: { updateMany: jest.fn() },
    passwordResetOtp: { updateMany: jest.fn() },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [PassportModule, JwtModule.register({ secret })],
      controllers: [AuthController],
      providers: [
        AuthService,
        JwtStrategy,
        { provide: ConfigService, useValue: { getOrThrow: () => secret } },
        { provide: GOOGLE_OAUTH_CLIENT, useValue: {} },
        { provide: PasswordResetService, useValue: {} },
        {
          provide: PrismaService,
          useValue: {
            user: {
              findUnique: ({ where }: { where: { id: number } }) =>
                Promise.resolve(where.id === user.id ? { ...user } : null),
            },
            $transaction: (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
          },
        },
      ],
    }).compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
    token = module.get(JwtService).sign({ sub: user.id, role: user.role, authVersion: 0 });
  });

  beforeEach(() => {
    jest.clearAllMocks();
    user.authVersion = 0;
    user.passwordHash = bcrypt.hashSync(dto.currentPassword, 4);
    tx.user.updateMany.mockImplementation(({ data }: { data: { passwordHash: string } }) => {
      user.passwordHash = data.passwordHash;
      user.authVersion += 1;
      return Promise.resolve({ count: 1 });
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires an authenticated session', async () => {
    await request(app.getHttpServer()).post(path).send(dto).expect(401);
    expect(tx.user.updateMany).not.toHaveBeenCalled();
  });

  it('rejects weak passwords through the production validation pipe', async () => {
    await request(app.getHttpServer())
      .post(path)
      .set('Authorization', `Bearer ${token}`)
      .send({ ...dto, newPassword: 'weak' })
      .expect(400);
    expect(tx.user.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a client-supplied user ID', async () => {
    await request(app.getHttpServer())
      .post(path)
      .set('Authorization', `Bearer ${token}`)
      .send({ ...dto, userId: 8 })
      .expect(400);
    expect(tx.user.updateMany).not.toHaveBeenCalled();
  });

  it('rejects an incorrect current password', async () => {
    await request(app.getHttpServer())
      .post(path)
      .set('Authorization', `Bearer ${token}`)
      .send({ ...dto, currentPassword: 'WrongP@ss123' })
      .expect(401);
    expect(tx.user.updateMany).not.toHaveBeenCalled();
  });

  it('changes the password and rejects the previous access token immediately', async () => {
    await request(app.getHttpServer())
      .post(path)
      .set('Authorization', `Bearer ${token}`)
      .send(dto)
      .expect(200, { message: 'Mật khẩu đã được cập nhật.' });

    await expect(bcrypt.compare(dto.newPassword, user.passwordHash)).resolves.toBe(true);
    expect(tx.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: user.id }) }),
    );
    expect(tx.refreshToken.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.passwordResetOtp.updateMany).toHaveBeenCalledTimes(1);

    await request(app.getHttpServer())
      .post(path)
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: dto.newPassword, newPassword: 'An0therP@ssword' })
      .expect(401);
    expect(tx.user.updateMany).toHaveBeenCalledTimes(1);
  });
});
