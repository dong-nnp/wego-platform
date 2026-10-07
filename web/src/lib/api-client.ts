import { env } from './env';

const REQUEST_TIMEOUT_MS = 15_000;

export function createRequestSignal(signal?: AbortSignal | null): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
}

/** Hình dạng JSON lỗi mà `AllExceptionsFilter` bên api luôn trả về. */
export interface ApiErrorBody {
  statusCode: number;
  message: string | string[];
  error: string;
  path: string;
  timestamp: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody | null,
  ) {
    super(
      Array.isArray(body?.message) ? body.message.join(', ') : (body?.message ?? `HTTP ${status}`),
    );
    this.name = 'ApiError';
  }
}

/**
 * Fetch wrapper cho api.
 *
 * `path` bắt đầu bằng `/`. Route nghiệp vụ nằm dưới `/api/v1`, riêng health là
 * `/health` — nên truyền đường dẫn đầy đủ, ví dụ `apiFetch('/api/v1/booking')`.
 */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${env.apiUrl}${path}`, {
    ...init,
    signal: createRequestSignal(init?.signal),
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(response.status, body);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
