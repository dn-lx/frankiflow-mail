// Demo backend: signing in and out.
import type { MailBackend, UserSession } from "../types.ts";
import {
  hashPassword,
  loadSession,
  saveSession,
  saveState,
  verifyPassword,
  type DemoState,
} from "./store.ts";

export function authMethods({
  ensureState,
  store,
  maybeDelay,
  mutate,
  ensureStateUnlocked,
  notify,
}: {
  ensureState: () => Promise<DemoState>;
  store: Storage;
  maybeDelay: () => Promise<void>;
  mutate: <T>(fn: () => Promise<T>) => Promise<T>;
  ensureStateUnlocked: () => Promise<DemoState>;
  notify: () => void;
}): Pick<MailBackend, "getSession" | "signIn" | "signOut" | "changePassword"> {
  return {
    async getSession(): Promise<UserSession | null> {
      const state = await ensureState();
      const session = loadSession(store);
      if (!session) return null;
      const exists = state.users.some((u) => u.id === session.userId);
      if (!exists) {
        saveSession(store, null);
        return null;
      }
      return session;
    },
    async signIn(
      email: string,
      password: string,
    ): Promise<{ ok: boolean; error?: string }> {
      await maybeDelay();
      return mutate(async () => {
        const state = await ensureStateUnlocked();
        const normalized = email.trim().toLowerCase();
        const user = state.users.find(
          (u) => u.email.toLowerCase() === normalized,
        );
        if (!user) {
          return { ok: false, error: "auth:invalid" };
        }
        const ok = await verifyPassword(
          password,
          user.passwordSalt,
          user.passwordHash,
        );
        if (!ok) {
          return { ok: false, error: "auth:invalid" };
        }
        const session: UserSession = {
          userId: user.id,
          email: user.email,
          role: user.role,
          mode: "demo",
        };
        saveSession(store, session);
        notify();
        return { ok: true };
      });
    },
    async signOut(): Promise<void> {
      await maybeDelay();
      return mutate(async () => {
        saveSession(store, null);
        notify();
      });
    },
    async changePassword(
      newPassword: string,
    ): Promise<{ ok: boolean; error?: string }> {
      await maybeDelay();
      return mutate(async () => {
        if (!newPassword || newPassword.length < 8) {
          const preSession = loadSession(store);
          if (!preSession) {
            return { ok: false, error: "auth:required" };
          }
          return { ok: false, error: "auth:weak-password" };
        }
        const { salt, hash } = await hashPassword(newPassword);
        const state = await ensureStateUnlocked();
        const session = loadSession(store);
        const user = session
          ? state.users.find((u) => u.id === session.userId)
          : undefined;
        if (!session || !user) {
          return { ok: false, error: "auth:required" };
        }
        user.passwordSalt = salt;
        user.passwordHash = hash;
        saveState(store, state);
        return { ok: true };
      });
    },
  };
}
