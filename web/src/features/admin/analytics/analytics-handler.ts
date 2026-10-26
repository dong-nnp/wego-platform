import { validateRange, type AnalyticsRange, type AnalyticsResponse } from './analytics-model';

interface Dependencies {
  apiUrl: string;
  fetchSession: typeof fetch;
  loadReport: (range: AnalyticsRange) => Promise<AnalyticsResponse>;
}
const headers = {
  'Cache-Control': 'private, no-store',
  Vary: 'Authorization',
  'X-Content-Type-Options': 'nosniff',
};
function json(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers });
}

/** Testable request boundary: authenticate with BE before config, cache, or Google access. */
export function createAnalyticsHandler(deps: Dependencies) {
  return async function GET(request: Request): Promise<Response> {
    const authorization = request.headers.get('authorization');
    if (
      !authorization ||
      !/^Bearer [A-Za-z0-9._~-]+$/.test(authorization) ||
      authorization.length > 8192
    )
      return json({ message: 'Vui lòng đăng nhập quản trị viên.' }, 401);
    let sessionResponse: Response;
    try {
      sessionResponse = await deps.fetchSession(
        `${deps.apiUrl.replace(/\/+$/, '')}/api/v1/admin/me`,
        {
          headers: { Authorization: authorization },
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(6000)]),
        },
      );
    } catch {
      return json({ message: 'Chưa xác minh được phiên quản trị. Vui lòng thử lại.' }, 503);
    }
    if (sessionResponse.status === 401 || sessionResponse.status === 403)
      return json(
        { message: 'Phiên không hợp lệ hoặc không có quyền quản trị.' },
        sessionResponse.status,
      );
    if (!sessionResponse.ok) return json({ message: 'Chưa xác minh được phiên quản trị.' }, 503);
    const session: unknown = await sessionResponse.json().catch(() => null);
    if (
      !session ||
      typeof session !== 'object' ||
      !('role' in session) ||
      session.role !== 'ADMIN' ||
      !('status' in session) ||
      session.status !== 'ACTIVE'
    )
      return json({ message: 'Chỉ quản trị viên đang hoạt động được xem thống kê.' }, 403);
    const url = new URL(request.url);
    let range: AnalyticsRange;
    try {
      if (
        url.searchParams.getAll('from').length !== 1 ||
        url.searchParams.getAll('to').length !== 1
      )
        throw new Error('Vui lòng chọn ngày bắt đầu và kết thúc.');
      range = validateRange({
        from: url.searchParams.get('from')!,
        to: url.searchParams.get('to')!,
      });
    } catch (error) {
      return json(
        { message: error instanceof Error ? error.message : 'Khoảng ngày không hợp lệ.' },
        400,
      );
    }
    try {
      return json(await deps.loadReport(range));
    } catch (error) {
      const status =
        error &&
        typeof error === 'object' &&
        'status' in error &&
        typeof error.status === 'number' &&
        [429, 502, 503].includes(error.status)
          ? error.status
          : 502;
      // Loader only throws sanitized public errors; unknown failures must not expose credentials.
      const message =
        error instanceof Error && error.name === 'AnalyticsError' && 'status' in error
          ? error.message
          : 'Không tải được thống kê. Vui lòng thử lại sau.';
      return json({ message }, status);
    }
  };
}
