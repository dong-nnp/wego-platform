import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { GroqService } from './groq.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('GroqService Prompt & Response Caching', () => {
  let service: GroqService;
  let configService: ConfigService;

  beforeEach(() => {
    jest.clearAllMocks();
    configService = {
      get: jest.fn().mockReturnValue({
        apiKey: 'test-groq-key',
        model: 'llama-3.3-70b-versatile',
        baseUrl: 'https://api.groq.com/openai/v1',
      }),
    } as any;

    service = new GroqService(configService as any);
  });

  describe('1. In-memory Response Cache', () => {
    it('Khi cacheTtlMs > 0, lần gọi thứ 2 với cùng prompt trả về từ cache và không gọi axios', async () => {
      mockedAxios.post.mockResolvedValueOnce({
        data: {
          choices: [{ message: { content: '{"answer": "ok"}' }, finish_reason: 'stop' }],
          model: 'llama-3.3-70b-versatile',
          usage: {
            prompt_tokens: 100,
            completion_tokens: 20,
            total_tokens: 120,
            prompt_tokens_details: { cached_tokens: 0 },
          },
        },
      });

      const messages = [{ role: 'system' as const, content: 'Test prompt' }];

      // Lần 1: Chưa có cache -> Gọi axios
      const res1 = await service.chatCompletion(messages, {
        jsonMode: true,
        cacheTtlMs: 60_000,
      });
      expect(res1.content).toBe('{"answer": "ok"}');
      expect(mockedAxios.post).toHaveBeenCalledTimes(1);

      // Lần 2: Cùng prompt và trong hạn TTL -> Lấy từ cache, không gọi axios
      const res2 = await service.chatCompletion(messages, {
        jsonMode: true,
        cacheTtlMs: 60_000,
      });
      expect(res2.content).toBe('{"answer": "ok"}');
      expect(res2.responseTimeMs).toBe(0);
      expect(mockedAxios.post).toHaveBeenCalledTimes(1); // Vẫn chỉ gọi 1 lần
    });

    it('Khi không bật cacheTtlMs (mặc định), mỗi lần gọi đều gửi request mới qua axios', async () => {
      mockedAxios.post
        .mockResolvedValueOnce({
          data: {
            choices: [{ message: { content: 'Answer 1' }, finish_reason: 'stop' }],
            model: 'llama-3.3-70b-versatile',
            usage: { prompt_tokens: 50, completion_tokens: 10, total_tokens: 60 },
          },
        })
        .mockResolvedValueOnce({
          data: {
            choices: [{ message: { content: 'Answer 2' }, finish_reason: 'stop' }],
            model: 'llama-3.3-70b-versatile',
            usage: { prompt_tokens: 50, completion_tokens: 10, total_tokens: 60 },
          },
        });

      const messages = [{ role: 'user' as const, content: 'Hello' }];

      const res1 = await service.chatCompletion(messages);
      const res2 = await service.chatCompletion(messages);

      expect(res1.content).toBe('Answer 1');
      expect(res2.content).toBe('Answer 2');
      expect(mockedAxios.post).toHaveBeenCalledTimes(2);
    });
  });

  describe('2. Groq Prefix Prompt Caching (Tracking cached_tokens)', () => {
    it('Đọc chính xác usage.prompt_tokens_details.cached_tokens từ Groq response', async () => {
      mockedAxios.post.mockResolvedValueOnce({
        data: {
          choices: [{ message: { content: 'Response from Groq' }, finish_reason: 'stop' }],
          model: 'llama-3.3-70b-versatile',
          usage: {
            prompt_tokens: 1500,
            completion_tokens: 300,
            total_tokens: 1800,
            prompt_tokens_details: { cached_tokens: 1200 },
          },
        },
      });

      const res = await service.chatCompletion([
        { role: 'system', content: 'Long static instructions' },
      ]);
      expect(res.usage.prompt_tokens_details?.cached_tokens).toBe(1200);
      expect(res.usage.total_tokens).toBe(1800);
    });
  });
});
