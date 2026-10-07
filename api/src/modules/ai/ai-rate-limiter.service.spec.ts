import { ConflictException, HttpException, HttpStatus } from '@nestjs/common';
import { AiRateLimiterService } from './ai-rate-limiter.service';

describe('AiRateLimiterService', () => {
  let service: AiRateLimiterService;

  beforeEach(() => {
    service = new AiRateLimiterService();
  });

  afterEach(() => {
    service.onModuleDestroy();
  });

  describe('In-Flight Lock', () => {
    it('should acquire and release lock successfully', () => {
      expect(() => service.acquireInFlightLock(1, 100)).not.toThrow();
      service.releaseInFlightLock(1, 100);
      expect(() => service.acquireInFlightLock(1, 100)).not.toThrow();
    });

    it('should throw ConflictException (409) if concurrent request is made for the same user and conversation', () => {
      service.acquireInFlightLock(1, 100);

      expect(() => service.acquireInFlightLock(1, 100)).toThrow(ConflictException);
      try {
        service.acquireInFlightLock(1, 100);
      } catch (err: any) {
        expect(err.getStatus()).toBe(HttpStatus.CONFLICT);
        expect(err.getResponse()).toEqual({
          statusCode: HttpStatus.CONFLICT,
          code: 'AI_REQUEST_IN_FLIGHT',
          message: 'Tin nhắn trước đang được xử lý, vui lòng chờ hoàn tất.',
        });
      }
    });

    it('should allow concurrent requests for different conversations or users', () => {
      service.acquireInFlightLock(1, 100);
      expect(() => service.acquireInFlightLock(1, 101)).not.toThrow();
      expect(() => service.acquireInFlightLock(2, 100)).not.toThrow();
    });
  });

  describe('Burst Rate Limit', () => {
    it('should allow up to 3 requests in 10s window and throw 429 on 4th request', () => {
      const userId = 10;
      service.recordRequestUsage(userId);
      service.recordRequestUsage(userId);
      service.recordRequestUsage(userId);

      expect(() => service.checkRateLimits(userId)).toThrow(HttpException);
      try {
        service.checkRateLimits(userId);
      } catch (err: any) {
        expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
        expect(err.getResponse()).toEqual({
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          code: 'AI_RATE_LIMIT_BURST',
          message: 'Bạn đang gửi tin nhắn quá nhanh, vui lòng chờ vài giây.',
        });
      }
    });
  });

  describe('executeWithRateLimitAndLock', () => {
    it('should release lock even if operation throws an error', async () => {
      const userId = 5;
      const conversationId = 200;

      await expect(
        service.executeWithRateLimitAndLock(userId, conversationId, async () => {
          throw new Error('Something failed inside AI service');
        }),
      ).rejects.toThrow('Something failed inside AI service');

      // Lock should have been released, so another request succeeds
      await expect(
        service.executeWithRateLimitAndLock(userId, conversationId, async () => 'success'),
      ).resolves.toBe('success');
    });
  });
});
