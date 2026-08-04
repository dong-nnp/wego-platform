import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';

import { AppModule } from './../src/app.module';

// Test e2e cần biến môi trường thật (DATABASE_URL) vì AppModule validate env lúc boot.
// Chạy bằng: npm run test:e2e -w api
describe('Health (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /health trả 200 kể cả khi database chưa sẵn sàng', () => {
    return request(app.getHttpServer()).get('/health').expect(200);
  });
});
