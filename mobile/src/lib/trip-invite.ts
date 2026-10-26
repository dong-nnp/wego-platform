import type { Href } from 'expo-router';

const INVITE_TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Accept a BE-issued UUID, the app link, or an existing web invitation URL. */
export function parseTripInviteToken(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const value = input.trim();
  if (INVITE_TOKEN.test(value)) return value.toLowerCase();

  try {
    const url = new URL(value);
    let path: string;
    if (url.protocol === 'wego:' && url.hostname === 'join') {
      path = `/join${url.pathname}`;
    } else if (
      url.protocol === 'http:' ||
      url.protocol === 'https:' ||
      (url.protocol === 'wego:' && !url.hostname)
    ) {
      path = url.pathname;
    } else {
      return null;
    }
    const match = /^\/join\/([^/]+)\/?$/.exec(path);
    const token = match ? decodeURIComponent(match[1]) : '';
    return INVITE_TOKEN.test(token) ? token.toLowerCase() : null;
  } catch {
    return null;
  }
}

export function buildTripInviteLink(token: string): string {
  const normalized = parseTripInviteToken(token);
  if (!normalized) throw new Error('Mã lời mời không hợp lệ.');
  return `wego://join/${normalized}`;
}

/** Keep the invitation across email/Google sign-in and account registration. */
export function getPostAuthInviteHref(inviteToken: unknown): Href {
  const token = parseTripInviteToken(inviteToken);
  return token ? { pathname: '/join/[token]', params: { token } } : '/(main)/home';
}

/** Camera callbacks repeat for every frame. Accept one valid invitation per scan session. */
export function createTripInviteScanHandler(
  onInvite: (token: string) => void,
  onInvalid: () => void,
): (value: string) => void {
  let accepted = false;
  let lastInvalid: string | undefined;
  return (value) => {
    if (accepted) return;
    const token = parseTripInviteToken(value);
    if (!token) {
      if (value !== lastInvalid) onInvalid();
      lastInvalid = value;
      return;
    }
    accepted = true;
    onInvite(token);
  };
}
