import { mapConcurrent, PipelineTimer } from './concurrency.util';

describe('concurrency.util', () => {
  describe('mapConcurrent', () => {
    it('should return empty array when input is empty', async () => {
      const res = await mapConcurrent([], 3, async (x) => x);
      expect(res).toEqual([]);
    });

    it('should maintain original order and limit concurrency', async () => {
      let activeCount = 0;
      let maxActiveCount = 0;
      const items = [10, 20, 30, 40, 50];

      const res = await mapConcurrent(items, 2, async (item) => {
        activeCount++;
        maxActiveCount = Math.max(maxActiveCount, activeCount);
        // Simulate async delay
        await new Promise((resolve) => setTimeout(resolve, 10));
        activeCount--;
        return item * 2;
      });

      expect(maxActiveCount).toBeLessThanOrEqual(2);
      expect(res.map((r) => (r.status === 'fulfilled' ? r.value : null))).toEqual([
        20, 40, 60, 80, 100,
      ]);
    });

    it('should handle rejected promises gracefully using PromiseSettledResult', async () => {
      const items = ['a', 'b', 'c'];
      const res = await mapConcurrent(items, 2, async (item) => {
        if (item === 'b') {
          throw new Error('fail b');
        }
        return `ok_${item}`;
      });

      expect(res[0]).toEqual({ status: 'fulfilled', value: 'ok_a' });
      expect(res[1].status).toBe('rejected');
      expect((res[1] as PromiseRejectedResult).reason.message).toBe('fail b');
      expect(res[2]).toEqual({ status: 'fulfilled', value: 'ok_c' });
    });
  });

  describe('PipelineTimer', () => {
    it('should measure step latency and total duration', async () => {
      const timer = new PipelineTimer('TestPipeline');
      timer.start('step1');
      await new Promise((resolve) => setTimeout(resolve, 15));
      const d1 = timer.end('step1');

      expect(d1).toBeGreaterThanOrEqual(10);
      const metrics = timer.getMetrics();
      expect(metrics.step1).toBe(d1);
      expect(metrics.t_total).toBeGreaterThanOrEqual(d1);
    });
  });
});
