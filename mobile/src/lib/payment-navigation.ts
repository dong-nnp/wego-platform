/** A callback opens server verification; URL parameters never grant credits. */
export function isPaymentReturnUrl(
  url: string,
  transactionCode: string,
  configuredUrls: (string | null | undefined)[] = [],
): boolean {
  try {
    const parsed = new URL(url);
    if (
      parsed.username ||
      parsed.password ||
      parsed.searchParams.getAll('orderCode').length !== 1 ||
      parsed.searchParams.getAll('status').length !== 1 ||
      parsed.searchParams.get('orderCode') !== transactionCode ||
      !['PAID', 'CANCELLED', 'PENDING', 'PROCESSING'].includes(
        parsed.searchParams.get('status') ?? '',
      )
    )
      return false;
    const path = parsed.pathname.replace(/\/+$/, '');
    const configured = configuredUrls.filter((value): value is string => Boolean(value));
    if (configured.length)
      return configured.some((value) => {
        const expected = new URL(value);
        return (
          !expected.username &&
          !expected.password &&
          parsed.protocol === expected.protocol &&
          parsed.host === expected.host &&
          path === expected.pathname.replace(/\/+$/, '')
        );
      });
    // Older API responses did not include configured callback URLs.
    return (
      (parsed.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname) &&
        ['/payment/success', '/payment/cancel'].includes(path)) ||
      (parsed.protocol === 'wego:' &&
        ((parsed.host === 'payment-result' && !path) ||
          (!parsed.host && path === '/payment-result')))
    );
  } catch {
    return false;
  }
}

export function formatPaymentDeadline(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function parsePaymentId(value: string | string[] | undefined): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
