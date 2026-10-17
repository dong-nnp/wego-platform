import { router as expoRouter, type Href } from 'expo-router';

const NAVIGATION_LOCK_MS = 600;
let lockedUntil = 0;

function runGuarded(action: () => void) {
  const now = Date.now();
  if (now < lockedUntil) return;

  lockedUntil = now + NAVIGATION_LOCK_MS;
  try {
    action();
  } catch (error) {
    lockedUntil = 0;
    throw error;
  }
}

/**
 * App-wide navigation guard. `push` intentionally delegates to `navigate` so
 * repeated navigation to an existing route does not append another copy.
 */
export const router = {
  push(href: Href) {
    runGuarded(() => expoRouter.navigate(href));
  },
  navigate(href: Href) {
    runGuarded(() => expoRouter.navigate(href));
  },
  replace(href: Href) {
    runGuarded(() => expoRouter.replace(href));
  },
  back(fallbackHref: Href = '/(main)/home') {
    runGuarded(() => {
      if (expoRouter.canGoBack()) expoRouter.back();
      else expoRouter.replace(fallbackHref);
    });
  },
  canGoBack(): boolean {
    return expoRouter.canGoBack();
  },
} as const;
