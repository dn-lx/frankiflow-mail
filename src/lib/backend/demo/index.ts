// The DEMO backend: a pretend mail server that lives in the browser's local storage.
// It follows the same MailBackend interface as the live one, so the screens work
// without any server and no real mail is ever sent. Also used by the tests.

import type { Folder, MailBackend, Message, UserSession } from "../types.ts";
import {
  DEFAULT_SETTINGS,
  generateId,
  loadSession,
  resolveStorage,
  type DemoState,
  type DemoUserRecord,
} from "./store.ts";
import { escapeHtml } from "./message-helpers.ts";
import { createDemoContext } from "./context.ts";
import { authMethods } from "./auth-methods.ts";
import { threadMethods } from "./thread-methods.ts";
import { messageMethods } from "./message-methods.ts";
import { composeMethods } from "./compose-methods.ts";
import { preferenceMethods } from "./preference-methods.ts";
import { adminMethods } from "./admin-methods.ts";

// Builds the demo implementation of MailBackend. Tests pass their own storage in.
export function createDemoBackend(storage?: Storage): MailBackend {
  const store = resolveStorage(storage);
  const skipLatency = storage !== undefined;
  const listeners = new Set<() => void>();
  let schedulerTimer: ReturnType<typeof setInterval> | null = null;
  const {
    ensureState,
    maybeDelay,
    mutate,
    ensureStateUnlocked,
    notify,
    aiDelay,
  } = createDemoContext({ skipLatency, listeners, store });

  function requireUser(state: DemoState): {
    session: UserSession;
    user: DemoUserRecord;
  } {
    const session = loadSession(store);
    if (!session) {
      throw new Error("auth:required");
    }
    const user = state.users.find((u) => u.id === session.userId);
    if (!user) {
      throw new Error("auth:required");
    }
    return { session, user };
  }

  function getVisibleMailboxIds(
    state: DemoState,
    user: DemoUserRecord,
  ): Set<string> {
    const allowedAddrs = new Set(
      user.mailboxAddresses.map((a) => a.toLowerCase()),
    );
    const ids = new Set<string>();
    for (const mb of state.mailboxes) {
      if (allowedAddrs.has(mb.address.toLowerCase())) {
        ids.add(mb.id);
      }
    }
    return ids;
  }

  function ensureUserDefaults(state: DemoState, user: DemoUserRecord): void {
    if (!state.settingsByUser[user.id]) {
      state.settingsByUser[user.id] = { ...DEFAULT_SETTINGS };
    }
    if (!state.signaturesByUser[user.id]) {
      const visibleIds = getVisibleMailboxIds(state, user);
      state.signaturesByUser[user.id] = state.mailboxes
        .filter((mb) => visibleIds.has(mb.id))
        .map((mb) => ({
          id: generateId(),
          mailboxId: mb.id,
          html: `<p>Mit freundlichen Grüßen<br><strong>${escapeHtml(mb.displayName)}</strong><br>${escapeHtml(mb.address)}</p>`,
          isDefault: true,
        }));
    }
    if (!state.templatesByUser[user.id]) {
      const firstUserId = state.users[0]?.id;
      const baseTemplates = firstUserId
        ? (state.templatesByUser[firstUserId] ?? [])
        : [];
      state.templatesByUser[user.id] = baseTemplates.map((t) => ({
        ...t,
        id: generateId(),
      }));
    }
  }

  // One folder policy for lists and counts, matching the live backend:
  // `all` excludes spam, trash, drafts and scheduled; `starred` excludes trash and spam.
  function messageMatchesFolder(m: Message, folder: Folder): boolean {
    if (folder === "starred") {
      return m.isStarred && m.folder !== "trash" && m.folder !== "spam";
    }
    if (folder === "all") {
      return (
        m.folder !== "spam" &&
        m.folder !== "trash" &&
        m.folder !== "drafts" &&
        m.folder !== "scheduled"
      );
    }
    return m.folder === folder;
  }

  return {
    mode: "demo",
    ...authMethods({
      ensureState,
      store,
      maybeDelay,
      mutate,
      ensureStateUnlocked,
      notify,
    }),

    onChange(listener: () => void): () => void {
      listeners.add(listener);
      if (listeners.size === 1 && schedulerTimer === null) {
        schedulerTimer = setInterval(() => {
          mutate(() => ensureStateUnlocked()).catch(() => {});
        }, 30_000);
        if (
          typeof schedulerTimer === "object" &&
          schedulerTimer !== null &&
          "unref" in schedulerTimer &&
          typeof schedulerTimer.unref === "function"
        ) {
          schedulerTimer.unref();
        }
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && schedulerTimer !== null) {
          clearInterval(schedulerTimer);
          schedulerTimer = null;
        }
      };
    },
    ...threadMethods({
      ensureState,
      requireUser,
      getVisibleMailboxIds,
      maybeDelay,
      messageMatchesFolder,
    }),
    ...messageMethods({
      maybeDelay,
      mutate,
      ensureStateUnlocked,
      requireUser,
      getVisibleMailboxIds,
      store,
      notify,
      ensureState,
    }),
    ...composeMethods({
      aiDelay,
      ensureState,
      requireUser,
      maybeDelay,
      mutate,
      ensureStateUnlocked,
      getVisibleMailboxIds,
      store,
      notify,
    }),
    ...preferenceMethods({
      maybeDelay,
      ensureState,
      requireUser,
      getVisibleMailboxIds,
      ensureUserDefaults,
      mutate,
      ensureStateUnlocked,
      store,
      notify,
    }),
    ...adminMethods({
      maybeDelay,
      ensureState,
      mutate,
      ensureStateUnlocked,
      ensureUserDefaults,
      store,
      notify,
    }),
  };
}
