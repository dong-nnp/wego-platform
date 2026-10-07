import { Logger } from '@nestjs/common';

/**
 * Chạy danh sách tác vụ async với giới hạn số lượng tác vụ đồng thời (concurrency limit).
 * - Đảm bảo kết quả trả về đúng thứ tự ban đầu của mảng items.
 * - Sử dụng mô hình Promise.allSettled để một tác vụ thất bại không làm hỏng các tác vụ khác.
 *
 * @param items Danh sách phần tử đầu vào
 * @param limit Số lượng tác vụ đồng thời tối đa (mặc định 3)
 * @param fn Hàm async xử lý cho từng phần tử
 */
export async function mapConcurrent<T, R>(
  items: T[],
  limit: number = 3,
  fn: (item: T, index: number) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  if (!items || items.length === 0) {
    return [];
  }

  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let currentIndex = 0;
  const actualLimit = Math.max(1, Math.min(limit, items.length));

  const workers = Array.from({ length: actualLimit }, async () => {
    while (currentIndex < items.length) {
      const idx = currentIndex++;
      try {
        const value = await fn(items[idx], idx);
        results[idx] = { status: 'fulfilled', value };
      } catch (reason) {
        results[idx] = { status: 'rejected', reason };
      }
    }
  });

  await Promise.all(workers);
  return results;
}

/**
 * Bộ đo thời gian chi tiết từng chặng (Step Timer) trong pipeline AI.
 * Dùng để đo lường và ghi log latency mà không ảnh hưởng luồng thực thi chính.
 */
export class PipelineTimer {
  private readonly startTimes = new Map<string, number>();
  private readonly durations = new Map<string, number>();
  private readonly totalStart: number;

  constructor(
    private readonly pipelineName: string,
    private readonly logger?: Logger,
  ) {
    this.totalStart = Date.now();
  }

  start(step: string) {
    this.startTimes.set(step, Date.now());
  }

  end(step: string): number {
    const started = this.startTimes.get(step);
    if (!started) return 0;
    const duration = Date.now() - started;
    this.durations.set(step, duration);
    return duration;
  }

  getTotalDuration(): number {
    return Date.now() - this.totalStart;
  }

  getMetrics(): Record<string, number> {
    const metrics: Record<string, number> = {};
    for (const [k, v] of this.durations.entries()) {
      metrics[k] = v;
    }
    metrics.t_total = this.getTotalDuration();
    return metrics;
  }

  logMetrics(extraContext?: Record<string, unknown>) {
    const metrics = this.getMetrics();
    const formatted = Object.entries(metrics)
      .map(([k, v]) => `${k}=${v}ms`)
      .join(' | ');

    const contextStr = extraContext ? ` | ${JSON.stringify(extraContext)}` : '';
    const msg = `[${this.pipelineName}] Pipeline Metrics: ${formatted}${contextStr}`;

    if (this.logger) {
      this.logger.log(msg);
    }
  }
}
