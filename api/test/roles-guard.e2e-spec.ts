import { Controller, Get, INestApplication, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import { Role, UserStatus } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { Roles } from '../src/common/decorators/roles.decorator';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { PrismaService } from '../src/prisma/prisma.service';
import { JwtStrategy } from '../src/modules/auth/strategies/jwt.strategy';

const TEST_SECRET = 'e2e-test-secret';

// Keyed by the user id encoded in the JWT `sub` claim.
const USERS_BY_ID: Record<
  number,
  { id: number; email: string; role: Role; status: UserStatus; authVersion: number }
> = {
  1: {
    id: 1,
    email: 'admin@example.com',
    role: Role.ADMIN,
    status: UserStatus.ACTIVE,
    authVersion: 0,
  },
  2: {
    id: 2,
    email: 'user@example.com',
    role: Role.USER,
    status: UserStatus.ACTIVE,
    authVersion: 0,
  },
  3: {
    id: 3,
    email: 'banned@example.com',
    role: Role.ADMIN,
    status: UserStatus.BANNED,
    authVersion: 0,
  },
};

@Controller('test-roles')
class TestRolesController {
  // Only ADMIN may pass RolesGuard here.
  @Get('admin-only')
  @Roles(Role.ADMIN)
  @UseGuards(JwtAuthGuard, RolesGuard)
  adminOnly() {
    return { ok: true };
  }

  // No @Roles() — RolesGuard must let any authenticated role through.
  @Get('any-authenticated')
  @UseGuards(JwtAuthGuard, RolesGuard)
  anyAuthenticated() {
    return { ok: true };
  }
}

/**
 * Exercises JwtAuthGuard + RolesGuard together through real HTTP requests with
 * real signed JWTs, so it proves the two guards compose correctly (not just
 * each guard's logic in isolation, which is already covered by roles.guard.spec.ts).
 * PrismaService is stubbed so this doesn't need a live database.
 *
 * Run with: npm run test:e2e -w api
 */
describe('RolesGuard (e2e)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: TEST_SECRET, signOptions: { expiresIn: '15m' } }),
      ],
      controllers: [TestRolesController],
      providers: [
        JwtStrategy,
        RolesGuard,
        { provide: ConfigService, useValue: { getOrThrow: () => TEST_SECRET } },
        {
          provide: PrismaService,
          useValue: {
            user: {
              findUnique: ({ where }: { where: { id: number } }) =>
                Promise.resolve(USERS_BY_ID[where.id] ?? null),
            },
          },
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    jwtService = moduleFixture.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  const tokenFor = (userId: number) =>
    jwtService.sign({
      sub: userId,
      role: USERS_BY_ID[userId].role,
      authVersion: USERS_BY_ID[userId].authVersion,
    });

  it('rejects a request with no token', () => {
    return request(app.getHttpServer()).get('/test-roles/admin-only').expect(401);
  });

  it('rejects a non-admin user on an admin-only route', () => {
    return request(app.getHttpServer())
      .get('/test-roles/admin-only')
      .set('Authorization', `Bearer ${tokenFor(2)}`)
      .expect(403);
  });

  it('allows an admin user on an admin-only route', () => {
    return request(app.getHttpServer())
      .get('/test-roles/admin-only')
      .set('Authorization', `Bearer ${tokenFor(1)}`)
      .expect(200, { ok: true });
  });

  it('rejects a banned user even if their token role would satisfy @Roles()', () => {
    return request(app.getHttpServer())
      .get('/test-roles/admin-only')
      .set('Authorization', `Bearer ${tokenFor(3)}`)
      .expect(401);
  });

  it('rejects an access token issued before the user auth version changed', () => {
    const staleToken = jwtService.sign({ sub: 1, role: Role.ADMIN, authVersion: -1 });

    return request(app.getHttpServer())
      .get('/test-roles/admin-only')
      .set('Authorization', `Bearer ${staleToken}`)
      .expect(401);
  });

  it('allows any authenticated role on a route with no @Roles()', () => {
    return request(app.getHttpServer())
      .get('/test-roles/any-authenticated')
      .set('Authorization', `Bearer ${tokenFor(2)}`)
      .expect(200, { ok: true });
  });
});
