import {
  ExecutionContext,
  INestApplication,
  NotFoundException,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PostStatus, PostVisibility } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import { CommunityController } from './community.controller';
import { CommunityService } from './community.service';

const post = {
  id: 10,
  userId: 1,
  tripId: 5,
  title: 'Da Lat Tour',
  content: 'Four days in Da Lat',
  coverImage: null,
  visibility: PostVisibility.PUBLIC,
  status: PostStatus.ACTIVE,
  likeCount: 0,
  commentCount: 0,
  createdAt: new Date('2026-09-19T08:00:00.000Z'),
  updatedAt: new Date('2026-09-19T08:00:00.000Z'),
};

describe('CommunityController HTTP contract', () => {
  let app: INestApplication<App>;
  let service: {
    listPosts: jest.Mock;
    getPost: jest.Mock;
    createPost: jest.Mock;
    updatePost: jest.Mock;
    deletePost: jest.Mock;
    setLike: jest.Mock;
    listComments: jest.Mock;
    createComment: jest.Mock;
    deleteComment: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      listPosts: jest.fn(),
      getPost: jest.fn(),
      createPost: jest.fn(),
      updatePost: jest.fn(),
      deletePost: jest.fn(),
      setLike: jest.fn(),
      listComments: jest.fn(),
      createComment: jest.fn(),
      deleteComment: jest.fn(),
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
      controllers: [CommunityController],
      providers: [{ provide: CommunityService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(authenticatedGuard)
      .overrideGuard(OptionalJwtAuthGuard)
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

  it('POST /api/v1/community/posts returns 201 with the service response', async () => {
    service.createPost.mockResolvedValue(post);

    await request(app.getHttpServer())
      .post('/api/v1/community/posts')
      .send({
        tripId: 5,
        title: 'Da Lat Tour',
        content: 'Four days in Da Lat',
        coverImage: null,
        visibility: 'PUBLIC',
      })
      .expect(201)
      .expect(({ body }) => expect(body).toMatchObject({ id: 10, tripId: 5, status: 'ACTIVE' }));
    expect(service.createPost).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ tripId: 5, visibility: PostVisibility.PUBLIC }),
    );
  });

  it('GET /api/v1/community/posts rejects invalid query params before the service', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/community/posts?sort=rating&limit=0')
      .expect(400);
    expect(service.listPosts).not.toHaveBeenCalled();
  });

  it('GET /api/v1/community/posts/:id propagates a documented 404', async () => {
    service.getPost.mockRejectedValue(new NotFoundException('Community post not found'));
    await request(app.getHttpServer()).get('/api/v1/community/posts/999').expect(404);
  });

  it('DELETE endpoints return 204 with no response body', async () => {
    service.deletePost.mockResolvedValue(undefined);
    service.deleteComment.mockResolvedValue(undefined);

    await request(app.getHttpServer()).delete('/api/v1/community/posts/10').expect(204).expect('');
    await request(app.getHttpServer())
      .delete('/api/v1/community/posts/10/comments/2')
      .expect(204)
      .expect('');
  });
});
