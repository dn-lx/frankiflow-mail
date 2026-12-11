// Keeps the browser's Back button from leaving settings with unsaved changes.

/** history.state key of the entry that guards unsaved changes against browser Back. */
const GUARD_KEY = 'ffSettingsGuard';

export function isGuardState(state: unknown): boolean {
  return !!(state && typeof state === 'object' && (state as Record<string, unknown>)[GUARD_KEY]);
}

/** Pushes the guard entry (same URL, keeps the router's state so Next.js handles it). */
export function pushGuardEntry(): void {
  window.history.pushState({ ...(window.history.state ?? {}), [GUARD_KEY]: true }, '', window.location.href);
}
