import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';

import { PrismaService } from '../../prisma/prisma.service';
import { HealthService } from './health.service';

describe('HealthService', () => {
  let service: HealthService;
  const prismaMock = { isHealthy: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: ConfigService, useValue: { get: () => 'test' } },
      ],
    }).compile();

    service = module.get<HealthService>(HealthService);
  });

  afterEach(() => jest.resetAllMocks());

  it('liveness luôn ok và không đụng tới database', () => {
    const result = service.getLiveness();

    expect(result.status).toBe('ok');
    expect(result.environment).toBe('test');
    expect(prismaMock.isHealthy).not.toHaveBeenCalled();
  });

  it('readiness ok khi database sống', async () => {
    prismaMock.isHealthy.mockResolvedValue(true);

    await expect(service.getReadiness()).resolves.toMatchObject({
      status: 'ok',
      checks: { database: 'up' },
    });
  });

  it('readiness error khi database chết', async () => {
    prismaMock.isHealthy.mockResolvedValue(false);

    await expect(service.getReadiness()).resolves.toMatchObject({
      status: 'error',
      checks: { database: 'down' },
    });
  });
});
