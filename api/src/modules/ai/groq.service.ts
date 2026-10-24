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
  /** Mức độ suy luận cho reasoning models (ví dụ openai/gpt-oss-120b): 'low' | 'medium' | 'high' */
  reasoningEffort?: 'low' | 'medium' | 'high';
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

  /** Cấu hình Google Gemini Failover (Dự phòng chống 429) */
  private readonly geminiApiKeys: string[] = [];
  private readonly geminiModel: string;
  private geminiKeyIndex = 0;

  /** Mốc thời gian (timestamp ms) Groq bị ngắt mạch tạm thời (Circuit Breaker Cooldown) */
  private groqCooldownUntil = 0;

  constructor(private readonly config: ConfigService<AppConfig>) {
    this.apiKey = this.config.get('groq', { infer: true })?.apiKey ?? '';
    this.defaultModel =
      this.config.get('groq', { infer: true })?.model ?? 'openai/gpt-oss-120b';
    this.baseUrl =
      this.config.get('groq', { infer: true })?.baseUrl ?? 'https://api.groq.com/openai/v1';

    const geminiCfg = this.config.get('gemini', { infer: true });
    this.geminiApiKeys = geminiCfg?.apiKeys ?? [];
    this.geminiModel = geminiCfg?.model ?? 'gemini-3.5-flash-lite';
    if (this.geminiApiKeys.length > 0) {
      this.logger.log(
        `[GroqService] Đã kích hoạt dự phòng Google Gemini với ${this.geminiApiKeys.length} API key (Model: ${this.geminiModel})`,
      );
    }
  }

  /**
   * Kiểm tra Groq có đang trong trạng thái Cooldown do Rate Limit (429) hay không
   */
  public isGroqInCooldown(): boolean {
    return Date.now() < this.groqCooldownUntil;
  }

  /**
   * Đặt thời gian ngắt mạch (Circuit Breaker) cho Groq khi gặp 429 hoặc quá tải
   */
  public triggerGroqCooldown(durationMs = 30_000): void {
    const until = Date.now() + durationMs;
    if (until > this.groqCooldownUntil) {
      this.groqCooldownUntil = until;
      this.logger.warn(
        `[Groq Circuit Breaker] Kích hoạt Cooldown ${Math.round(durationMs / 1000)}s cho Groq. Mọi request tiếp theo sẽ chuyển thẳng sang Gemini trong 0ms.`,
      );
    }
  }

  /**
   * Dự đoán trước xem request có nguy cơ cao làm quá tải Groq (400 / 429 / finish_reason=length) hay không:
   * 1. Groq đang bị cooldown vì lỗi 429 trước đó.
   * 2. Request yêu cầu maxTokens quá lớn (>= 6000), vượt ngưỡng an toàn của Groq TPM (8,000).
   * 3. Tổng input + maxTokens ước tính vượt trần TPM 7,000 tokens.
   */
  public shouldPreemptivelyRouteToGemini(
    messages: ChatMessage[],
    options?: GroqCompletionOptions,
  ): { shouldRoute: boolean; reason?: string } {
    if (this.geminiApiKeys.length === 0) {
      return { shouldRoute: false };
    }

    // 1. Groq đang trong thời gian Cooldown ngắt mạch
    if (this.isGroqInCooldown()) {
      const remainingSec = Math.ceil((this.groqCooldownUntil - Date.now()) / 1000);
      return {
        shouldRoute: true,
        reason: `Groq đang trong thời gian ngắt mạch Cooldown (còn ${remainingSec}s)`,
      };
    }

    const maxTokens = options?.maxTokens ?? 4096;

    // 2. maxTokens yêu cầu lớn (ví dụ tạo lịch trình nhiều ngày >= 4 ngày, maxTokens >= 6000)
    if (maxTokens >= 6000) {
      return {
        shouldRoute: true,
        reason: `maxTokens (${maxTokens}) vượt quá ngưỡng chịu tải an toàn của Groq Free Tier (8.000 TPM)`,
      };
    }

    // 3. Dự đoán tổng token input + output
    const totalChars = messages.reduce((sum, m) => sum + (m.content?.length ?? 0), 0);
    const estInputTokens = Math.ceil(totalChars / 3.5);
    const estTotalTokens = estInputTokens + maxTokens;

    if (estTotalTokens >= 7000) {
      return {
        shouldRoute: true,
        reason: `Tổng token ước tính (~${estTotalTokens} tokens) vượt quá ngưỡng an toàn TPM của Groq`,
      };
    }

    return { shouldRoute: false };
  }

  /**
   * Lấy key Gemini tiếp theo theo cơ chế Round-Robin để cân bằng tải
   */
  private getNextGeminiKey(): string | null {
    if (this.geminiApiKeys.length === 0) return null;
    const key = this.geminiApiKeys[this.geminiKeyIndex % this.geminiApiKeys.length];
    this.geminiKeyIndex = (this.geminiKeyIndex + 1) % this.geminiApiKeys.length;
    return key;
  }

  /**
   * Gọi Google Gemini REST API trực tiếp làm giải pháp dự phòng (Failover)
   * khi Groq bị 429 (Rate Limit) hoặc quá tải.
   */
  public async callGemini(
    messages: ChatMessage[],
    options?: GroqCompletionOptions,
  ): Promise<GroqResponse> {
    const geminiKey = this.getNextGeminiKey();
    if (!geminiKey) {
      throw new ServiceUnavailableException(
        'Hệ thống AI đang quá tải và chưa cấu hình GEMINI_API_KEY dự phòng.',
      );
    }

    const startTime = Date.now();
    const systemParts: string[] = [];
    const contents: Array<{ role: 'user' | 'model'; parts: [{ text: string }] }> = [];

    for (const msg of messages) {
      if (msg.role === 'system') {
        systemParts.push(msg.content);
      } else {
        contents.push({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }],
        });
      }
    }

    if (contents.length === 0) {
      contents.push({ role: 'user', parts: [{ text: systemParts.join('\n\n') || 'Xin chào' }] });
    }

    const candidateModels = Array.from(
      new Set([
        this.geminiModel,
        'gemini-3.5-flash-lite',
        'gemini-3.8-flash',
        'gemini-2.5-flash',
        'gemini-flash-latest',
      ]),
    );

    const timeoutMs =
      (options?.maxTokens && options.maxTokens > 4096) || options?.jsonMode ? 45_000 : 15_000;

    let lastError: any = null;
    for (const modelName of candidateModels) {
      try {
        const body: Record<string, unknown> = {
          contents,
          generationConfig: {
            temperature: options?.temperature ?? 0.7,
            maxOutputTokens: options?.maxTokens ?? 4096,
          },
        };

        if (systemParts.length > 0) {
          body['systemInstruction'] = {
            parts: [{ text: systemParts.join('\n\n') }],
          };
        }

        if (options?.jsonMode) {
          (body['generationConfig'] as any).responseMimeType = 'application/json';
        }

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${geminiKey}`;
        const res = await axios.post(url, body, {
          headers: { 'Content-Type': 'application/json' },
          timeout: timeoutMs,
        });

        const text = res.data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) {
          throw new Error('Gemini không trả về văn bản');
        }

        const responseTimeMs = Date.now() - startTime;
        const promptTokens = res.data.usageMetadata?.promptTokenCount ?? 0;
        const completionTokens = res.data.usageMetadata?.candidatesTokenCount ?? 0;
        const totalTokens =
          res.data.usageMetadata?.totalTokenCount ?? promptTokens + completionTokens;

        this.logger.log(
          `[Gemini Failover Thành Công] Model [${modelName}] (Key=${geminiKey.slice(0, 10)}...) | ${totalTokens} tokens | ${responseTimeMs}ms`,
        );

        return {
          content: text,
          model: `gemini/${modelName}`,
          usage: {
            prompt_tokens: promptTokens,
            completion_tokens: completionTokens,
            total_tokens: totalTokens,
          },
          responseTimeMs,
        };
      } catch (err: any) {
        lastError = err;
        const status = err.response?.status;
        this.logger.warn(
          `Gemini [${modelName}] thử thất bại (${status}: ${err.response?.data?.error?.message || err.message}). Đổi sang model tiếp theo...`,
        );
      }
    }

    this.logger.error('Toàn bộ các model Gemini dự phòng đều thất bại', lastError?.message);
    throw new ServiceUnavailableException(
      'Hệ thống AI đang quá tải. Vui lòng thử lại sau giây lát.',
    );
  }

  /**
   * Stream tokens từ Google Gemini khi Groq stream bị 429 hoặc lỗi.
   */
  public async *callGeminiStream(
    messages: ChatMessage[],
    options?: GroqCompletionOptions,
    abortSignal?: AbortSignal,
  ): AsyncGenerator<string, void, unknown> {
    const geminiKey = this.getNextGeminiKey();
    if (!geminiKey) {
      throw new ServiceUnavailableException(
        'Hệ thống AI đang quá tải và chưa cấu hình GEMINI_API_KEY dự phòng.',
      );
    }

    const systemParts: string[] = [];
    const contents: Array<{ role: 'user' | 'model'; parts: [{ text: string }] }> = [];

    for (const msg of messages) {
      if (msg.role === 'system') {
        systemParts.push(msg.content);
      } else {
        contents.push({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }],
        });
      }
    }

    if (contents.length === 0) {
      contents.push({ role: 'user', parts: [{ text: systemParts.join('\n\n') || 'Xin chào' }] });
    }

    const candidateModels = Array.from(
      new Set([
        this.geminiModel,
        'gemini-3.5-flash-lite',
        'gemini-3.8-flash',
        'gemini-2.5-flash',
        'gemini-flash-latest',
      ]),
    );

    for (const modelName of candidateModels) {
      try {
        const body: Record<string, unknown> = {
          contents,
          generationConfig: {
            temperature: options?.temperature ?? 0.7,
            maxOutputTokens: options?.maxTokens ?? 4096,
          },
        };

        if (systemParts.length > 0) {
          body['systemInstruction'] = {
            parts: [{ text: systemParts.join('\n\n') }],
          };
        }

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:streamGenerateContent?alt=sse&key=${geminiKey}`;
        const res = await axios.post(url, body, {
          headers: { 'Content-Type': 'application/json' },
          responseType: 'stream',
          signal: abortSignal,
          timeout: 15_000,
        });

        this.logger.log(
          `[Gemini Stream Failover Đã Bật] Model [${modelName}] (Key=${geminiKey.slice(0, 10)}...)`,
        );

        let buffer = '';
        for await (const chunk of res.data) {
          if (abortSignal?.aborted) return;
          buffer += chunk.toString();
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || !trimmed.startsWith('data: ')) continue;
            try {
              const data = JSON.parse(trimmed.slice(6));
              const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
              if (text) {
                yield text;
              }
            } catch {
              // ignore invalid JSON SSE lines
            }
          }
        }
        return;
      } catch (err: any) {
        if (abortSignal?.aborted) return;
        this.logger.warn(`Gemini stream [${modelName}] lỗi: ${err.message}. Đổi model tiếp theo...`);
      }
    }

    throw new ServiceUnavailableException('Không thể kết nối với dịch vụ AI dự phòng.');
  }

  /**
   * Tính toán hash key cho prompt cache
   */
  private computeCacheKey(
    messages: ChatMessage[],
    opts: { model: string; temperature: number; jsonMode: boolean; reasoningEffort?: string },
  ): string {
    const raw = `${opts.model}:${opts.temperature}:${opts.jsonMode}:${opts.reasoningEffort ?? ''}:${JSON.stringify(messages)}`;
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
      if (this.geminiApiKeys.length > 0) {
        return this.callGemini(messages, options);
      }
      throw new ServiceUnavailableException(
        'GROQ_API_KEY chưa được cấu hình. Thêm vào file api/.env.',
      );
    }

    // 0. Dự đoán đón đầu (Predictive Routing):
    // Nếu Groq đang trong Cooldown hoặc tác vụ có lượng token lớn (nguy cơ cao gây lỗi 400/429),
    // chuyển thẳng sang Gemini trong 0ms mà không cần đợi Groq trả về lỗi!
    const preemptive = this.shouldPreemptivelyRouteToGemini(messages, options);
    if (preemptive.shouldRoute) {
      this.logger.log(
        `[Predictive Route] ${preemptive.reason} -> Chuyển thẳng sang Google Gemini để tối ưu trải nghiệm (0ms lag).`,
      );
      return this.callGemini(messages, options);
    }

    const model = options?.model ?? this.defaultModel;
    const temperature = options?.temperature ?? 0.7;
    const maxTokens = options?.maxTokens ?? 4096;
    const jsonMode = options?.jsonMode ?? false;
    const reasoningEffort = options?.reasoningEffort;
    const cacheTtlMs = options?.cacheTtlMs ?? 0;

    // 1. Kiểm tra Response Cache nội bộ
    let cacheKey: string | null = null;
    if (cacheTtlMs > 0) {
      cacheKey = this.computeCacheKey(messages, { model, temperature, jsonMode, reasoningEffort });
      const cached = this.responseCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        this.logger.debug(
          `[Groq In-Memory Cache Hit] Phản hồi trong 0ms (key=${cacheKey.slice(0, 8)}...)`,
        );
        return {
          ...cached.response,
          responseTimeMs: 0,
        };
      }
    }

    const result = await this.callWithRetry(messages, {
      model,
      temperature,
      maxTokens,
      jsonMode,
      reasoningEffort,
    });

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
   * Tự động failover sang Gemini Stream nếu Groq bị 429 hoặc lỗi kết nối.
   */
  async *chatCompletionStream(
    messages: ChatMessage[],
    options?: GroqCompletionOptions,
    abortSignal?: AbortSignal,
  ): AsyncGenerator<string, void, unknown> {
    if (!this.apiKey) {
      if (this.geminiApiKeys.length > 0) {
        yield* this.callGeminiStream(messages, options, abortSignal);
        return;
      }
      throw new ServiceUnavailableException(
        'GROQ_API_KEY chưa được cấu hình. Thêm vào file api/.env.',
      );
    }

    // Nếu Groq đang trong Cooldown ngắt mạch, stream trực tiếp từ Gemini
    if (this.isGroqInCooldown() && this.geminiApiKeys.length > 0) {
      const remainingSec = Math.ceil((this.groqCooldownUntil - Date.now()) / 1000);
      this.logger.log(
        `[Predictive Stream] Groq đang ngắt mạch Cooldown (${remainingSec}s) -> Stream trực tiếp từ Google Gemini.`,
      );
      yield* this.callGeminiStream(messages, options, abortSignal);
      return;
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

    let res;
    try {
      res = await axios.post(`${this.baseUrl}/chat/completions`, body, {
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        responseType: 'stream',
        signal: abortSignal,
        timeout: this.TIMEOUT_MS,
      });
    } catch (err: any) {
      if (err.response?.status === 429) {
        this.triggerGroqCooldown(30_000);
      }
      if (this.geminiApiKeys.length > 0 && !abortSignal?.aborted) {
        this.logger.warn(
          `[Groq Stream Failed] status=${err.response?.status || err.message}. Tự động chuyển sang Gemini Stream dự phòng...`,
        );
        yield* this.callGeminiStream(messages, options, abortSignal);
        return;
      }
      throw err;
    }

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
    options?: {
      cacheTtlMs?: number;
      model?: string;
      reasoningEffort?: 'low' | 'medium' | 'high';
    },
  ): Promise<Record<string, unknown>> {
    const response = await this.chatCompletion(messages, {
      temperature,
      jsonMode: true,
      maxTokens,
      model: options?.model,
      cacheTtlMs: options?.cacheTtlMs,
      reasoningEffort: options?.reasoningEffort,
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
      reasoningEffort?: 'low' | 'medium' | 'high';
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

      if (opts.reasoningEffort) {
        body['reasoning_effort'] = opts.reasoningEffort;
      }

      if (opts.jsonMode) {
        body['response_format'] = { type: 'json_object' };
      }

      const res = await axios.post<GroqApiResponse>(`${this.baseUrl}/chat/completions`, body, {
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: this.TIMEOUT_MS,
      });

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
        throw new Error(
          `Groq trả về response rỗng sau ${this.MAX_RETRIES} lần thử (finish_reason=${choice?.finish_reason})`,
        );
      }

      // Phát hiện output bị cắt: finish_reason='length' nghĩa là model
      // dừng vì hết maxTokens, không phải vì viết xong
      if (choice.finish_reason === 'length' && opts.jsonMode) {
        if (attempt <= this.MAX_RETRIES && opts.maxTokens < 16384) {
          const increasedTokens = Math.min(Math.round(opts.maxTokens * 1.5), 16384);
          this.logger.warn(
            `Groq output bị cắt (finish_reason=length, completion_tokens=${res.data.usage?.completion_tokens}, maxTokens=${opts.maxTokens}). Retry lần ${attempt}/${this.MAX_RETRIES} với maxTokens=${increasedTokens}...`,
          );
          await this.sleep(500);
          return this.callWithRetry(
            messages,
            { ...opts, maxTokens: increasedTokens },
            attempt + 1,
          );
        }
        // Hết lượt retry hoặc đã chạm trần tokens của Groq -> Chuyển sang Gemini với hạn mức token lớn hơn
        if (this.geminiApiKeys.length > 0) {
          this.logger.warn(
            `[Groq Truncation] Output bị cắt do chạm trần token của Groq (${opts.maxTokens}). Chuyển ngay sang Gemini với context lớn hơn để hoàn tất...`,
          );
          return await this.callGemini(messages, opts);
        }

        this.logger.error(
          `Groq output bị cắt (finish_reason=length) và không thể tăng thêm token (maxTokens=${opts.maxTokens}, attempt=${attempt}).`,
        );
        throw new ServiceUnavailableException(
          `AI không thể hoàn thành toàn bộ nội dung do vượt giới hạn độ dài (${opts.maxTokens} tokens). Vui lòng thử lại hoặc giảm bớt yêu cầu.`,
        );
      }

      const cachedTokens = res.data.usage?.prompt_tokens_details?.cached_tokens ?? 0;
      const cachedInfo = cachedTokens > 0 ? ` (cached: ${cachedTokens} tokens)` : '';
      this.logger.debug(
        `Groq [${opts.model}] ${res.data.usage.total_tokens} tokens (completion=${res.data.usage.completion_tokens})${cachedInfo} | ${responseTimeMs}ms | temp=${opts.temperature} | finish=${choice.finish_reason}`,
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

  private parseRetryAfter(
    headerValue?: string | number,
    errorMessage?: string,
  ): number | null {
    if (headerValue !== undefined && headerValue !== null) {
      const str = String(headerValue).trim();
      if (str) {
        // 1. Thử parse delay-seconds (ví dụ: "30" hoặc "30.5")
        const seconds = Number.parseFloat(str);
        if (!Number.isNaN(seconds) && Number.isFinite(seconds) && seconds >= 0) {
          return seconds;
        }

        // 2. Thử parse HTTP-date (ví dụ: "Wed, 21 Oct 2026 07:28:00 GMT")
        const dateMs = Date.parse(str);
        if (!Number.isNaN(dateMs)) {
          const diffSec = (dateMs - Date.now()) / 1000;
          return diffSec > 0 ? diffSec : 0;
        }
      }
    }

    // 3. Thử parse từ chuỗi lỗi của Groq (ví dụ: "Please try again in 8.35s")
    if (errorMessage && typeof errorMessage === 'string') {
      const match = errorMessage.match(/(?:try again in|retry after)\s*([0-9.]+)\s*s/i);
      if (match && match[1]) {
        const sec = Number.parseFloat(match[1]);
        if (!Number.isNaN(sec) && sec >= 0) {
          return sec;
        }
      }
    }

    return null;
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

    const axiosErr = error as AxiosError<{
      error?: { message?: string; code?: string; failed_generation?: string };
      failed_generation?: string;
    }>;
    const status = axiosErr.response?.status;
    const errMsg = axiosErr.response?.data?.error?.message ?? axiosErr.message;

    // Failover sang Google Gemini nếu Groq bị 429 (Rate limit), 401/403 (Invalid key), 5xx, hoặc 400 do vượt token/context
    const isRateLimited = status === 429;
    const isKeyError = status === 401 || status === 403;
    const isServerError = status && status >= 500;
    const isContextOrTokenError =
      status === 400 &&
      typeof errMsg === 'string' &&
      (errMsg.includes('context_length') ||
        errMsg.includes('max_tokens') ||
        errMsg.includes('too many') ||
        errMsg.includes('token') ||
        errMsg.includes('exceeded'));

    // Nếu Groq bị 429, kích hoạt Circuit Breaker Cooldown ngay lập tức để bảo vệ các request tiếp theo
    if (isRateLimited) {
      const retryAfterHeader = axiosErr.response?.headers?.['retry-after'];
      const parsedRetryAfter = this.parseRetryAfter(retryAfterHeader, errMsg);
      const cooldownMs =
        parsedRetryAfter && parsedRetryAfter > 0 ? parsedRetryAfter * 1000 : 30_000;
      this.triggerGroqCooldown(cooldownMs);
    }

    if (
      (isRateLimited || isKeyError || isServerError || isContextOrTokenError) &&
      this.geminiApiKeys.length > 0
    ) {
      this.logger.warn(
        `[Failover] Groq gặp lỗi (${status}: ${errMsg}). Chuyển hướng ngay sang Google Gemini dự phòng...`,
      );
      try {
        return await this.callGemini(messages, opts);
      } catch (geminiErr: any) {
        this.logger.error(`Gemini failover cũng gặp sự cố: ${geminiErr.message}`);
      }
    }

    if (status === 429 && attempt <= this.MAX_RETRIES) {
      const retryAfterHeader = axiosErr.response?.headers?.['retry-after'];
      const parsedRetryAfter = this.parseRetryAfter(retryAfterHeader, errMsg);

      const MAX_WAIT_BEFORE_GIVING_UP_SEC = 20;
      if (parsedRetryAfter !== null && parsedRetryAfter > MAX_WAIT_BEFORE_GIVING_UP_SEC) {
        this.logger.error(
          `Groq rate limit (429): Server yêu cầu chờ ${parsedRetryAfter}s, vượt mức tối đa ${MAX_WAIT_BEFORE_GIVING_UP_SEC}s. Hủy retry để tránh treo client.`,
        );
        throw new ServiceUnavailableException(
          `Hệ thống AI đang quá tải (Rate limit). Vui lòng thử lại sau ${Math.ceil(parsedRetryAfter)} giây.`,
        );
      }

      const baseWait =
        parsedRetryAfter !== null && parsedRetryAfter > 0
          ? parsedRetryAfter
          : Math.pow(2, attempt + 1);
      const jitter = Math.random() * 2;
      const waitSec = Math.min(baseWait + jitter, MAX_WAIT_BEFORE_GIVING_UP_SEC);

      this.logger.warn(
        `Groq rate limit (429). Retry ${attempt}/${this.MAX_RETRIES} sau ${waitSec.toFixed(1)}s (retryAfter=${retryAfterHeader ?? 'none'})...`,
      );

      await this.sleep(waitSec * 1000);
      return this.callWithRetry(messages, opts, attempt + 1);
    }

    // Xử lý riêng lỗi json_validate_failed của Groq:
    // Phân biệt output bị cắt (truncation) vs JSON sai cấu trúc (malformed)
    const errorData = axiosErr.response?.data?.error;
    const errCode = errorData?.code ?? (axiosErr.response?.data as any)?.code;
    const failedGeneration =
      errorData?.failed_generation ??
      axiosErr.response?.data?.failed_generation;

    if (
      (errCode === 'json_validate_failed' ||
        errMsg.includes('json_validate_failed') ||
        errMsg.includes('Failed to validate JSON')) &&
      opts.jsonMode &&
      attempt <= this.MAX_RETRIES
    ) {
      // Phát hiện truncation: failed_generation không kết thúc bằng '}' hoặc errMsg chứa từ khóa cắt cụt
      const isFailedGenStr = typeof failedGeneration === 'string' && failedGeneration.trim().length > 0;
      const looksLikeTruncation =
        (isFailedGenStr && !failedGeneration.trimEnd().endsWith('}')) ||
        (typeof errMsg === 'string' &&
          (errMsg.includes('incomplete') ||
            errMsg.includes('unterminated') ||
            errMsg.includes('unexpected end of JSON')));

      const retryMaxTokens = looksLikeTruncation
        ? Math.min(Math.round(opts.maxTokens * 1.5), 16384)
        : opts.maxTokens;

      this.logger.warn(
        `Groq json_validate_failed (400). truncation=${looksLikeTruncation}, maxTokens=${opts.maxTokens}→${retryMaxTokens}. Text Fallback (attempt ${attempt}/${this.MAX_RETRIES})...`,
      );
      await this.sleep(800 * attempt);
      return this.callWithRetry(
        messages,
        {
          ...opts,
          jsonMode: false,
          temperature: Math.max(0.1, opts.temperature - 0.2),
          maxTokens: retryMaxTokens,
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
    if (!content || typeof content !== 'string') {
      throw new ServiceUnavailableException('AI không trả về nội dung.');
    }

    // 1. Thử parse trực tiếp JSON string
    try {
      const parsed = JSON.parse(content);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Tiếp tục các bước trích xuất fallback bên dưới
    }

    // 2. Thử trích xuất từ Markdown code block
    const codeBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch?.[1]) {
      try {
        const parsed = JSON.parse(codeBlockMatch[1].trim());
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // Tiếp tục thử heuristic bên dưới
      }
    }

    // 3. Fallback: Tìm cặp ngoặc nhọn ngoài cùng { ... }
    const firstBrace = content.indexOf('{');
    const lastBrace = content.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const potentialJson = content.slice(firstBrace, lastBrace + 1);
        const parsed = JSON.parse(potentialJson);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // Không parse được
      }
    }

    this.logger.error('Groq trả về dữ liệu không thể parse thành JSON object', {
      contentLength: content.length,
      sample: content.slice(0, 300),
    });
    throw new ServiceUnavailableException('AI trả về dữ liệu không hợp lệ. Vui lòng thử lại.');
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
