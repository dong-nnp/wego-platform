/** Return queries only trigger server verification; they never grant credits. */
export function isPaymentReturnUrl(url: string, transactionCode: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.searchParams.get('orderCode') === transactionCode &&
      ['PAID', 'CANCELLED', 'PENDING'].includes(parsed.searchParams.get('status') ?? '')
    );
  } catch {
    return false;
  }
}

export function parsePaymentId(value: string | string[] | undefined): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
