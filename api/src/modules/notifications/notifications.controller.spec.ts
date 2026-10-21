import { ExecutionContext, INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

describe('NotificationsController HTTP contract', () => {
  let app: INestApplication<App>;
  let service: {
    list: jest.Mock;
    markRead: jest.Mock;
    markAllRead: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      list: jest.fn(),
      markRead: jest.fn(),
      markAllRead: jest.fn(),
    };
    const authenticatedGuard = {
      canActivate(context: ExecutionContext): boolean {
        context.switchToHttp().getRequest<{ user?: unknown }>().user = {
          id: 1,
          email: 'user@example.com',
          role: 'USER',
        };
        return true;
      },
    };
    const moduleRef = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [{ provide: NotificationsService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(authenticatedGuard)
      .compile();

    app = moduleRef.createNestApplication();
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
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /api/v1/notifications passes the authenticated user and parsed query', async () => {
    service.list.mockResolvedValue({ data: [], unreadCount: 0, total: 0 });

    await request(app.getHttpServer())
      .get('/api/v1/notifications?isRead=false&limit=10&offset=2')
      .expect(200)
      .expect({ data: [], unreadCount: 0, total: 0 });
    expect(service.list).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ isRead: false, limit: 10, offset: 2 }),
    );
  });

  it('GET /api/v1/notifications rejects invalid query values', async () => {
    await request(app.getHttpServer()).get('/api/v1/notifications?isRead=yes').expect(400);
    expect(service.list).not.toHaveBeenCalled();
  });

  it('PATCH /api/v1/notifications/:id/read returns the documented response', async () => {
    service.markRead.mockResolvedValue({
      id: 10,
      isRead: true,
      readAt: new Date('2026-09-20T09:00:00.000Z'),
    });

    await request(app.getHttpServer())
      .patch('/api/v1/notifications/10/read')
      .expect(200)
      .expect({ id: 10, isRead: true, readAt: '2026-09-20T09:00:00.000Z' });
    expect(service.markRead).toHaveBeenCalledWith(1, 10);
  });

  it('PATCH /api/v1/notifications/read-all is routed separately from :id/read', async () => {
    service.markAllRead.mockResolvedValue({ updatedCount: 5 });

    await request(app.getHttpServer())
      .patch('/api/v1/notifications/read-all')
      .expect(200)
      .expect({ updatedCount: 5 });
    expect(service.markAllRead).toHaveBeenCalledWith(1);
    expect(service.markRead).not.toHaveBeenCalled();
  });

  it('GET /api/v1/notifications/unread-count returns only the unread count', async () => {
    service.getUnreadCount = jest.fn().mockResolvedValue({ unreadCount: 7 });

    await request(app.getHttpServer())
      .get('/api/v1/notifications/unread-count')
      .expect(200)
      .expect({ unreadCount: 7 });
    expect(service.getUnreadCount).toHaveBeenCalledWith(1);
  });
});

