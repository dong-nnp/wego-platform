export class RequestTimeoutError extends Error {
  constructor() {
    super('Máy chủ phản hồi quá lâu. Vui lòng kiểm tra kết nối và thử lại.');
    this.name = 'RequestTimeoutError';
  }
}

function abortError(): Error {
  const error = new Error('Yêu cầu đã được hủy.');
  error.name = 'AbortError';
  return error;
}

/** Bound the entire operation, including reading the response body. Never retry a POST here. */
export async function withRequestTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs = 30_000,
  externalSignal?: AbortSignal | null,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const aborted = new Promise<never>((_, reject) => {
    controller.signal.addEventListener(
      'abort',
      () => {
        reject(timedOut ? new RequestTimeoutError() : abortError());
      },
      { once: true },
    );
  });
  const cancel = () => controller.abort();
  externalSignal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(
    () => {
      timedOut = true;
      controller.abort();
    },
    Number.isFinite(timeoutMs) ? Math.max(1, timeoutMs) : 30_000,
  );

  try {
    if (externalSignal?.aborted) controller.abort();
    return await Promise.race([
      aborted,
      Promise.resolve().then(() => {
        if (controller.signal.aborted) throw abortError();
        return operation(controller.signal);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', cancel);
  }
}
