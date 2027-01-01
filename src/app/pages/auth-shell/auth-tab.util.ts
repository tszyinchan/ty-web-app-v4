import { Router } from '@angular/router';

export type AuthSlideDirection = 'left' | 'right' | 'none';

const AUTH_TAB_ORDER: Record<string, number> = {
  '/login': 0,
  '/register': 1,
};

export function stripAuthUrl(url: string): string {
  return url.split(/[?#]/)[0] || '/';
}

export function getAuthEntryDirection(
  router: Router,
  nextPath: '/login' | '/register',
): AuthSlideDirection {
  const prevUrl = router.lastSuccessfulNavigation?.finalUrl;
  if (!prevUrl) return 'none';
  const prevPath = stripAuthUrl(router.serializeUrl(prevUrl));
  const prevIdx = AUTH_TAB_ORDER[prevPath];
  const nextIdx = AUTH_TAB_ORDER[nextPath];
  if (prevIdx === undefined || nextIdx === undefined || prevIdx === nextIdx) {
    return 'none';
  }
  return nextIdx > prevIdx ? 'right' : 'left';
}
