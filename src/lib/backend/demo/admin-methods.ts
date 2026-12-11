// Demo backend: managing demo users and resetting the demo data.
import type { DemoUser, MailBackend } from "../types.ts";
import { clearAttachmentUrlCache } from "./attachments.ts";
import { createSeedState } from "./seed.ts";
import {
  generateId,
  hashPassword,
  saveSession,
  saveState,
  type DemoState,
  type DemoUserRecord,
} from "./store.ts";
import { EMAIL_RE } from "./constants.ts";

export function adminMethods({
  maybeDelay,
  ensureState,
  mutate,
  ensureStateUnlocked,
  ensureUserDefaults,
  store,
  notify,
}: {
  maybeDelay: () => Promise<void>;
  ensureState: () => Promise<DemoState>;
  mutate: <T>(fn: () => Promise<T>) => Promise<T>;
  ensureStateUnlocked: () => Promise<DemoState>;
  ensureUserDefaults: (state: DemoState, user: DemoUserRecord) => void;
  store: Storage;
  notify: () => void;
}): Pick<MailBackend, "listDemoUsers" | "createDemoUser" | "resetDemo"> {
  return {
    async listDemoUsers(): Promise<DemoUser[]> {
      await maybeDelay();
      const state = await ensureState();
      return state.users.map((u) => ({
        email: u.email,
        name: u.name,
        role: u.role,
        mailboxAddresses: [...u.mailboxAddresses],
      }));
    },
    async createDemoUser(u: DemoUser & { password: string }): Promise<void> {
      await maybeDelay();
      return mutate(async () => {
        const email = u.email.trim();
        const name = u.name.trim();
        if (
          !EMAIL_RE.test(email) ||
          name.length === 0 ||
          u.password.length < 8 ||
          (u.role !== "admin" && u.role !== "member")
        ) {
          throw new Error("demo:invalid-user");
        }

        const parsedAddresses: string[] = [];
        for (const rawAddr of u.mailboxAddresses) {
          const addr = rawAddr.trim().toLowerCase();
          if (!EMAIL_RE.test(addr)) {
            throw new Error("demo:invalid-user");
          }
          parsedAddresses.push(addr);
        }

        const { salt: passwordSalt, hash: passwordHash } = await hashPassword(
          u.password,
        );
        const state = await ensureStateUnlocked();

        const exists = state.users.some(
          (existing) => existing.email.toLowerCase() === email.toLowerCase(),
        );
        if (exists) {
          throw new Error("demo:user-exists");
        }

        for (const addr of parsedAddresses) {
          const mbExists = state.mailboxes.some(
            (mb) => mb.address.toLowerCase() === addr,
          );
          if (!mbExists) {
            state.mailboxes.push({
              id: `mb-${generateId()}`,
              address: addr,
              displayName: name,
              isPrimary: false,
              canSend: true,
            });
          }
        }

        const newUser: DemoUserRecord = {
          id: `user-${generateId()}`,
          email,
          name,
          role: u.role,
          mailboxAddresses: parsedAddresses,
          passwordSalt,
          passwordHash,
        };

        state.users.push(newUser);
        ensureUserDefaults(state, newUser);
        saveState(store, state);
        notify();
      });
    },
    async resetDemo(): Promise<void> {
      await maybeDelay();
      return mutate(async () => {
        const fresh = await createSeedState();
        clearAttachmentUrlCache();
        saveState(store, fresh);
        saveSession(store, null);
        notify();
      });
    },
  };
}
