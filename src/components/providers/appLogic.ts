/** Pure helpers for AppProvider (no React, no DOM), covered by tests/app-logic.test.ts. */

export type GuardMode = 'demo' | 'live';

export interface GuardInput {
  /** Normalised path without a trailing slash ("/" for the root). */
  path: string;
  /** The backend's mode, or null while the backend is not loaded yet. */
  mode: GuardMode | null;
  /** True once the session was read from the loaded backend. */
  sessionChecked: boolean;
  signedIn: boolean;
}

/**
 * Where the route guard sends the user, or null to stay. Decides nothing until the backend
 * (and with it the real mode) is loaded, so a hard load of /demo-admin/?demo=1 is never
 * redirected with a default mode. "/" redirects itself (app/page.tsx).
 */
export function guardRedirect({ path, mode, sessionChecked, signedIn }: GuardInput): string | null {
  if (mode === null || !sessionChecked || path === '/') return null;
  const isPublic = path === '/login' || (mode === 'demo' && path === '/demo-admin');
  if (!signedIn && !isPublic) return '/login/';
  if (signedIn && path === '/login') return '/mail/';
  return null;
}

/**
 * Runs async tasks one after another, in the order they were queued. A failed task does not
 * stop later ones; each caller gets its own task's result or error.
 */
export function createSerialQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  let pending = 0;
  return {
    run<T>(task: () => Promise<T>): Promise<T> {
      pending++;
      const result = tail.then(task, task);
      tail = result.then(
        () => undefined,
        () => undefined,
      );
      return result.finally(() => {
        pending--;
      });
    },
    /** Tasks queued or running. */
    get size(): number {
      return pending;
    },
  };
}

export type SerialQueue = ReturnType<typeof createSerialQueue>;

/**
 * Rolls back a failed optimistic patch: each patched key that still holds the value the patch
 * set goes back to the last confirmed value. Keys changed again since (a newer patch) are kept.
 */
export function rollbackPatch<T extends object>(current: T, patch: Partial<T>, confirmed: T): T {
  const next = { ...current };
  let changed = false;
  for (const key of Object.keys(patch) as (keyof T)[]) {
    if (current[key] === patch[key] && current[key] !== confirmed[key]) {
      next[key] = confirmed[key];
      changed = true;
    }
  }
  return changed ? next : current;
}
