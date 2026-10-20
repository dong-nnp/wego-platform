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
        model: 'openai/gpt-oss-120b',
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
          model: 'openai/gpt-oss-120b',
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
            model: 'openai/gpt-oss-120b',
            usage: { prompt_tokens: 50, completion_tokens: 10, total_tokens: 60 },
          },
        })
        .mockResolvedValueOnce({
          data: {
            choices: [{ message: { content: 'Answer 2' }, finish_reason: 'stop' }],
            model: 'openai/gpt-oss-120b',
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
          model: 'openai/gpt-oss-120b',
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

  describe('3. Truncation Detection & finish_reason=length', () => {
    it('Retry với maxTokens tăng 1.5x khi finish_reason=length ở jsonMode', async () => {
      // Mock lần 1: finish_reason='length'
      mockedAxios.post
        .mockResolvedValueOnce({
          data: {
            choices: [{ message: { content: '{"days": [' }, finish_reason: 'length' }],
            model: 'openai/gpt-oss-120b',
            usage: { prompt_tokens: 100, completion_tokens: 8192, total_tokens: 8292 },
          },
        })
        // Mock lần 2: thành công
        .mockResolvedValueOnce({
          data: {
            choices: [{ message: { content: '{"days": []}' }, finish_reason: 'stop' }],
            model: 'openai/gpt-oss-120b',
            usage: { prompt_tokens: 100, completion_tokens: 9500, total_tokens: 9600 },
          },
        });

      // Mock sleep để test chạy nhanh
      jest.spyOn<any, any>(service, 'sleep').mockResolvedValue(undefined);

      const res = await service.jsonCompletion([{ role: 'user', content: 'Tạo lịch trình' }], 0.3, 8192);
      expect(res).toEqual({ days: [] });
      expect(mockedAxios.post).toHaveBeenCalledTimes(2);

      // Lần 2 phải gọi với max_tokens = 12288 (8192 * 1.5)
      const secondCallBody = mockedAxios.post.mock.calls[1][1] as any;
      expect(secondCallBody.max_tokens).toBe(12288);
    });

    it('Ném ServiceUnavailableException khi hết lượt retry do finish_reason=length (không trả JSON cụt)', async () => {
      mockedAxios.post.mockResolvedValue({
        data: {
          choices: [{ message: { content: '{"truncated": true' }, finish_reason: 'length' }],
          model: 'openai/gpt-oss-120b',
          usage: { prompt_tokens: 100, completion_tokens: 8192, total_tokens: 8292 },
        },
      });

      jest.spyOn<any, any>(service, 'sleep').mockResolvedValue(undefined);

      await expect(
        service.jsonCompletion([{ role: 'user', content: 'Tạo lịch trình dài' }], 0.3, 8192),
      ).rejects.toThrow('AI không thể hoàn thành toàn bộ nội dung do vượt giới hạn độ dài');
    });
  });

  describe('4. Rate Limit (429) & Retry-After', () => {
    it('Parse Retry-After dạng số giây và chờ retry', async () => {
      mockedAxios.isAxiosError.mockReturnValue(true);
      jest.spyOn<any, any>(service, 'sleep').mockResolvedValue(undefined);

      mockedAxios.post
        .mockRejectedValueOnce({
          isAxiosError: true,
          response: {
            status: 429,
            headers: { 'retry-after': '3' },
            data: { error: { message: 'Rate limit exceeded' } },
          },
        })
        .mockResolvedValueOnce({
          data: {
            choices: [{ message: { content: '{"success": true}' }, finish_reason: 'stop' }],
            model: 'openai/gpt-oss-120b',
            usage: { prompt_tokens: 50, completion_tokens: 10, total_tokens: 60 },
          },
        });

      const res = await service.jsonCompletion([{ role: 'user', content: 'test' }]);
      expect(res).toEqual({ success: true });
      expect(mockedAxios.post).toHaveBeenCalledTimes(2);
    });

    it('Hủy retry và ném lỗi ngay khi Retry-After vượt quá 20s để tránh treo client', async () => {
      mockedAxios.isAxiosError.mockReturnValue(true);

      mockedAxios.post.mockRejectedValueOnce({
        isAxiosError: true,
        response: {
          status: 429,
          headers: { 'retry-after': '60' },
          data: { error: { message: 'Rate limit exceeded' } },
        },
      });

      await expect(
        service.jsonCompletion([{ role: 'user', content: 'test' }]),
      ).rejects.toThrow('Hệ thống AI đang quá tải (Rate limit). Vui lòng thử lại sau 60 giây.');
      expect(mockedAxios.post).toHaveBeenCalledTimes(1);
    });
  });

  describe('5. json_validate_failed & failed_generation', () => {
    it('Phát hiện truncation khi error.failed_generation không kết thúc bằng }', async () => {
      mockedAxios.isAxiosError.mockReturnValue(true);
      jest.spyOn<any, any>(service, 'sleep').mockResolvedValue(undefined);

      mockedAxios.post
        .mockRejectedValueOnce({
          isAxiosError: true,
          response: {
            status: 400,
            data: {
              error: {
                code: 'json_validate_failed',
                message: 'Failed to validate JSON',
                failed_generation: '{"days": [{"title": "Day 1"',
              },
            },
          },
        })
        .mockResolvedValueOnce({
          data: {
            choices: [{ message: { content: '{"days": [{"title": "Day 1"}]}' }, finish_reason: 'stop' }],
            model: 'openai/gpt-oss-120b',
            usage: { prompt_tokens: 100, completion_tokens: 12000, total_tokens: 12100 },
          },
        });

      const res = await service.jsonCompletion([{ role: 'user', content: 'test' }], 0.3, 8192);
      expect(res).toEqual({ days: [{ title: 'Day 1' }] });

      // Lần 2 phải gọi với max_tokens = 12288 vì phát hiện truncation
      const secondCallBody = mockedAxios.post.mock.calls[1][1] as any;
      expect(secondCallBody.max_tokens).toBe(12288);
      expect(secondCallBody.response_format).toBeUndefined(); // Chuyển sang text mode
    });
  });

  describe('6. parseJsonResponse Heuristics', () => {
    it('Parse JSON trực tiếp', () => {
      expect(service.parseJsonResponse('{"key": "value"}')).toEqual({ key: 'value' });
    });

    it('Trích xuất JSON từ markdown block ```json ... ```', () => {
      const md = 'Sau đây là kết quả:\n```json\n{"days": [1, 2]}\n```\nChúc bạn chuyến đi vui vẻ!';
      expect(service.parseJsonResponse(md)).toEqual({ days: [1, 2] });
    });

    it('Trích xuất JSON giữa text tự do không có markdown', () => {
      const text = 'Dưới đây là dữ liệu: {"plan": "ok"} cảm ơn bạn.';
      expect(service.parseJsonResponse(text)).toEqual({ plan: 'ok' });
    });

    it('Ném ServiceUnavailableException khi không tìm thấy JSON object', () => {
      expect(() => service.parseJsonResponse('Không có JSON nào ở đây')).toThrow(
        'AI trả về dữ liệu không hợp lệ. Vui lòng thử lại.',
      );
    });
  });
});
