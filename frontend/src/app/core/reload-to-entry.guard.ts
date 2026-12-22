import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

/**
 * Robel's gateway rule: reloading a public website page returns to the
 * entry/landing page at `/`.
 *
 * How it avoids loops and traps:
 * - The document URL captured when the app first loads decides. Reloading
 *   `/home`, `/services`, `/gallery`, `/workers`, or `/booking` redirects
 *   to `/` once.
 * - Reloading `/` itself stays on the entry page, and clicking
 *   Visit site / Book now afterwards works normally (the check is spent).
 * - A fresh deep link (not a reload) to a public page still opens that page.
 * - Owner login/dashboard routes do not use this guard, so reloading them
 *   keeps the owner where they are.
 */
const PUBLIC_PATHS = new Set(['/home', '/services', '/gallery', '/workers', '/booking']);
const initialPath = normalizePath(
  typeof location !== 'undefined' ? location.pathname : '/',
);
let initialCheckSpent = false;

function normalizePath(path: string): string {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, '');
  return clean === '' ? '/' : clean;
}

function documentWasReloaded(): boolean {
  try {
    const navigation = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (navigation) return navigation.type === 'reload';
  } catch {
    // Fall through to the legacy API below.
  }
  // Legacy fallback: 1 === TYPE_RELOAD.
  return (performance as Performance & { navigation?: { type?: number } })
    .navigation?.type === 1;
}

export const reloadToEntryGuard: CanActivateFn = () => {
  if (initialCheckSpent) return true;
  initialCheckSpent = true;

  if (PUBLIC_PATHS.has(initialPath) && documentWasReloaded()) {
    return inject(Router).createUrlTree(['/']);
  }
  return true;
};
