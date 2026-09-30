import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosError } from 'axios';
import { createHash } from 'crypto';
import { AppConfig } from '../../config/configuration';

// =====================================================
// Types
// =====================================================

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GroqPromptTokensDetails {
  cached_tokens?: number;
}

export interface GroqUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  prompt_tokens_details?: GroqPromptTokensDetails;
}

export interface GroqResponse {
  content: string;
  model: string;
  usage: GroqUsage;
  /** Thời gian phản hồi tính bằng ms */
  responseTimeMs: number;
}

export interface GroqCompletionOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  /** Thời gian lưu in-memory cache (ms). Mặc định không lưu (0) */
  cacheTtlMs?: number;
}

interface CacheEntry {
  response: GroqResponse;
  expiresAt: number;
}

interface GroqApiResponse {
  choices: Array<{
    message: { content: string };
    finish_reason: string;
  }>;
  model: string;
  usage: GroqUsage;
}

// =====================================================
// Service
// =====================================================

@Injectable()
export class GroqService {
  private readonly logger = new Logger(GroqService.name);
  private readonly apiKey: string;
  public readonly defaultModel: string;
  private readonly baseUrl: string;

  private readonly MAX_RETRIES = 3;
  private readonly TIMEOUT_MS = 60_000; // Tăng timeout cho JSON lớn

  /** Bộ nhớ đệm Response Cache nội bộ (In-memory TTL Cache) */
  private readonly responseCache = new Map<string, CacheEntry>();
  private readonly MAX_CACHE_ENTRIES = 500;

  constructor(private readonly config: ConfigService<AppConfig>) {
    this.apiKey = this.config.get('groq', { infer: true })?.apiKey ?? '';
    this.defaultModel = this.config.get('groq', { infer: true })?.model ?? 'llama-3.3-70b-versatile';
    this.baseUrl = this.config.get('groq', { infer: true })?.baseUrl ?? 'https://api.groq.com/openai/v1';
  }

  /**
   * Tính toán hash key cho prompt cache
   */
  private computeCacheKey(
    messages: ChatMessage[],
    opts: { model: string; temperature: number; jsonMode: boolean },
  ): string {
    const raw = `${opts.model}:${opts.temperature}:${opts.jsonMode}:${JSON.stringify(messages)}`;
    return createHash('sha256').update(raw).digest('hex');
  }

  /**
   * Dọn dẹp cache hết hạn khi bộ nhớ đệm vượt ngưỡng
   */
  private pruneExpiredCache(): void {
    const now = Date.now();
    for (const [key, entry] of this.responseCache.entries()) {
      if (entry.expiresAt <= now) {
        this.responseCache.delete(key);
      }
    }
    // Nếu vẫn vượt quá ngưỡng, xóa bớt các mục cũ nhất
    if (this.responseCache.size > this.MAX_CACHE_ENTRIES) {
      const keysToDelete = Array.from(this.responseCache.keys()).slice(0, 100);
      for (const k of keysToDelete) {
        this.responseCache.delete(k);
      }
    }
  }

  /**
   * Gửi danh sách messages và nhận phản hồi từ Groq.
   * Hỗ trợ tự động cache in-memory nếu truyền `cacheTtlMs`.
   *
   * @example
   * const res = await groqService.chatCompletion([
   *   { role: 'system', content: 'Bạn là trợ lý du lịch.' },
   *   { role: 'user', content: 'Gợi ý 3 ngày ở Đà Lạt.' },
   * ], { cacheTtlMs: 300_000 });
   */
  async chatCompletion(
    messages: ChatMessage[],
    options?: GroqCompletionOptions,
  ): Promise<GroqResponse> {
    if (!this.apiKey) {
      throw new ServiceUnavailableException(
        'GROQ_API_KEY chưa được cấu hình. Thêm vào file api/.env.',
      );
    }

    const model = options?.model ?? this.defaultModel;
    const temperature = options?.temperature ?? 0.7;
    const maxTokens = options?.maxTokens ?? 4096;
    const jsonMode = options?.jsonMode ?? false;
    const cacheTtlMs = options?.cacheTtlMs ?? 0;

    // 1. Kiểm tra Response Cache nội bộ
    let cacheKey: string | null = null;
    if (cacheTtlMs > 0) {
      cacheKey = this.computeCacheKey(messages, { model, temperature, jsonMode });
      const cached = this.responseCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        this.logger.debug(`[Groq In-Memory Cache Hit] Phản hồi trong 0ms (key=${cacheKey.slice(0, 8)}...)`);
        return {
          ...cached.response,
          responseTimeMs: 0,
        };
      }
    }

    const result = await this.callWithRetry(messages, { model, temperature, maxTokens, jsonMode });

    // 2. Lưu vào Response Cache nếu được kích hoạt
    if (cacheTtlMs > 0 && cacheKey) {
      if (this.responseCache.size >= this.MAX_CACHE_ENTRIES) {
        this.pruneExpiredCache();
      }
      this.responseCache.set(cacheKey, {
        response: result,
        expiresAt: Date.now() + cacheTtlMs,
      });
    }

    return result;
  }

  /**
   * Stream tokens từ Groq thông qua SSE stream.
   * Hỗ trợ AbortSignal để hủy request khi client ngắt kết nối.
   */
  async *chatCompletionStream(
    messages: ChatMessage[],
    options?: GroqCompletionOptions,
    abortSignal?: AbortSignal,
  ): AsyncGenerator<string, void, unknown> {
    if (!this.apiKey) {
      throw new ServiceUnavailableException('GROQ_API_KEY chưa được cấu hình. Thêm vào file api/.env.');
    }

    const model = options?.model ?? this.defaultModel;
    const temperature = options?.temperature ?? 0.7;
    const maxTokens = options?.maxTokens ?? 4096;

    const body: Record<string, unknown> = {
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream: true,
    };

    const res = await axios.post(
      `${this.baseUrl}/chat/completions`,
      body,
      {
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        responseType: 'stream',
        signal: abortSignal,
        timeout: this.TIMEOUT_MS,
      },
    );

    let buffer = '';
    for await (const chunk of res.data) {
      if (abortSignal?.aborted) {
        break;
      }
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue;
        if (trimmed === 'data: [DONE]') {
          return;
        }
        if (trimmed.startsWith('data: ')) {
          try {
            const data = JSON.parse(trimmed.slice(6));
            const delta = data.choices?.[0]?.delta?.content;
            if (delta) {
              yield delta;
            }
          } catch {
            // ignore non-json SSE lines
          }
        }
      }
    }
  }

  /**
   * Shortcut cho JSON mode — model bắt buộc trả về JSON hợp lệ.
   * Parse tự động và trả về object.
   *
   * @param temperature Dùng thấp (0.2-0.4) khi cần output ổn định,
   *                    cao hơn (0.7-0.9) khi muốn kết quả đa dạng sáng tạo.
   * @param options Các tùy chọn bổ sung như cacheTtlMs, model.
   */
  async jsonCompletion(
    messages: ChatMessage[],
    temperature = 0.4,
    maxTokens = 8192,
    options?: { cacheTtlMs?: number; model?: string },
  ): Promise<Record<string, unknown>> {
    const response = await this.chatCompletion(messages, {
      temperature,
      jsonMode: true,
      maxTokens,
      model: options?.model,
      cacheTtlMs: options?.cacheTtlMs,
    });

    return this.parseJsonResponse(response.content);
  }

  private async callWithRetry(
    messages: ChatMessage[],
    opts: {
      model: string;
      temperature: number;
      maxTokens: number;
      jsonMode: boolean;
    },
    attempt = 1,
  ): Promise<GroqResponse> {
    const startTime = Date.now();

    try {
      const body: Record<string, unknown> = {
        model: opts.model,
        messages,
        temperature: opts.temperature,
        max_tokens: opts.maxTokens,
      };

      if (opts.jsonMode) {
        body['response_format'] = { type: 'json_object' };
      }

      const res = await axios.post<GroqApiResponse>(
        `${this.baseUrl}/chat/completions`,
        body,
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: this.TIMEOUT_MS,
        },
      );

      const responseTimeMs = Date.now() - startTime;
      const choice = res.data.choices[0];

      if (!choice?.message?.content) {
        // Empty response — retry nếu còn lượt
        if (attempt <= this.MAX_RETRIES) {
          this.logger.warn(
            `Groq trả về response rỗng (finish_reason=${choice?.finish_reason}). Retry ${attempt}/${this.MAX_RETRIES}...`,
          );
          await this.sleep(1000 * attempt);
          return this.callWithRetry(messages, opts, attempt + 1);
        }
        throw new Error(`Groq trả về response rỗng sau ${this.MAX_RETRIES} lần thử (finish_reason=${choice?.finish_reason})`);
      }

      const cachedTokens = res.data.usage?.prompt_tokens_details?.cached_tokens ?? 0;
      const cachedInfo = cachedTokens > 0 ? ` (cached: ${cachedTokens} tokens)` : '';
      this.logger.debug(
        `Groq [${opts.model}] ${res.data.usage.total_tokens} tokens${cachedInfo} | ${responseTimeMs}ms | temp=${opts.temperature}`,
      );

      return {
        content: choice.message.content,
        model: res.data.model,
        usage: res.data.usage,
        responseTimeMs,
      };
    } catch (error) {
      return this.handleError(error, messages, opts, attempt);
    }
  }

  private async handleError(
    error: unknown,
    messages: ChatMessage[],
    opts: Parameters<typeof this.callWithRetry>[1],
    attempt: number,
  ): Promise<GroqResponse> {
    if (!axios.isAxiosError(error)) {
      throw error;
    }

    const axiosErr = error as AxiosError<{ error?: { message?: string } }>;
    const status = axiosErr.response?.status;
    const errMsg = axiosErr.response?.data?.error?.message ?? axiosErr.message;

    if (status === 429 && attempt <= this.MAX_RETRIES) {
      const retryAfterHeader = axiosErr.response?.headers?.['retry-after'];
      const waitSec = retryAfterHeader ? parseInt(retryAfterHeader, 10) : Math.pow(2, attempt);

      this.logger.warn(
        `Groq rate limit (429). Retry ${attempt}/${this.MAX_RETRIES} sau ${waitSec}s...`,
      );

      await this.sleep(waitSec * 1000);
      return this.callWithRetry(messages, opts, attempt + 1);
    }

    // Xử lý riêng lỗi json_validate_failed của Groq:
    // Thử lại ở chế độ Text (jsonMode: false) để vượt qua validator nội bộ của Groq và parse bằng Regex
    const errCode = (axiosErr.response?.data?.error as any)?.code;
    if (
      (errCode === 'json_validate_failed' ||
        errMsg.includes('json_validate_failed') ||
        errMsg.includes('Failed to validate JSON')) &&
      opts.jsonMode &&
      attempt <= this.MAX_RETRIES
    ) {
      this.logger.warn(
        `Groq json_validate_failed (400). Thử lại ở chế độ Text Fallback (attempt ${attempt}/${this.MAX_RETRIES})...`,
      );
      await this.sleep(800 * attempt);
      return this.callWithRetry(
        messages,
        {
          ...opts,
          jsonMode: false,
          temperature: Math.max(0.1, opts.temperature - 0.2),
          maxTokens: Math.max(opts.maxTokens, 8192),
        },
        attempt + 1,
      );
    }

    if (axiosErr.code === 'ECONNABORTED' || axiosErr.code === 'ETIMEDOUT') {
      throw new ServiceUnavailableException(
        `Groq timeout sau ${this.TIMEOUT_MS / 1000}s. Vui lòng thử lại.`,
      );
    }

    if (status && status >= 500) {
      throw new ServiceUnavailableException(`Groq server lỗi (${status}): ${errMsg}`);
    }

    this.logger.error(`Groq API lỗi [${status}]: ${errMsg}`);
    throw new ServiceUnavailableException(`Groq lỗi: ${errMsg}`);
  }

  public parseJsonResponse(content: string): Record<string, unknown> {
    try {
      return JSON.parse(content) as Record<string, unknown>;
    } catch {
      const match = content.match(/ + '`' + (?:json)?\s*([\s\S]*?) + '`' + /);
      if (match?.[1]) {
        try {
          return JSON.parse(match[1].trim()) as Record<string, unknown>;
        } catch {
          // fall through
        }
      }

      this.logger.error('Groq trả về JSON không hợp lệ', { content });
      throw new ServiceUnavailableException('AI trả về dữ liệu không hợp lệ. Vui lòng thử lại.');
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
