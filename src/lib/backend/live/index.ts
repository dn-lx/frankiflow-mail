// The LIVE backend. Despite the folder name it talks to Neon (the old name stayed
// after the move to Neon). It reads and writes the database directly from the
// browser, where row level security limits what a user can touch, and calls the
// Netlify functions for sending and AI. Used through getBackend().

import type { Session } from "./session.ts";
import type { MailBackend, UserSession } from "../types.ts";
import { validateGenerate, validateTranslate } from "../ai-validate.ts";
import { db } from "./client.ts";
import { ATTACHMENT_BUCKET, CONFIG } from "./config.ts";
import { row, string, type Row } from "./map.ts";
import {
  offline,
  checked,
  readRow,
  TABLE,
  successful,
  errorFor,
  authFailure,
} from "./db-requests.ts";
import { createMailReaders } from "./mail-readers.ts";
import { createDraftStore } from "./draft-store.ts";
import { createMailSender } from "./mail-sender.ts";
import { createAiCaller } from "./ai-requests.ts";
import { messageMethods } from "./message-methods.ts";
import { preferenceMethods } from "./preference-methods.ts";
import {
  browserPushEnv,
  cleanupPushOnSignOut,
  type PushAuth,
  type PushEnv,
} from "../../phone-notifications.ts";

// The signed-in user and the access token for the phone notification calls (db.auth.getSession).
export async function phoneNotificationAuth(): Promise<PushAuth | null> {
  const data = await checked<{ session: Session | null }>(db.auth.getSession());
  return data.session
    ? { userId: data.session.user.id, token: data.session.access_token }
    : null;
}

// The browser side of phone notifications, used by the live settings screen.
export function phoneNotificationEnv(): PushEnv {
  return browserPushEnv(phoneNotificationAuth);
}

// Builds the object that implements MailBackend. Everything below shares its private state.
export function createLiveBackend(): MailBackend {
  const listeners = new Set<() => void>();
  let pollTimer: ReturnType<typeof setInterval> | undefined;
  let generation = 0;
  let authSubscription: { unsubscribe(): void } | undefined;

  function notify(): void {
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        /* One consumer must not break other subscriptions. */
      }
    }
  }

  function stopPolling(): void {
    if (pollTimer !== undefined) clearInterval(pollTimer);
    pollTimer = undefined;
  }

  function startPolling(): void {
    if (!listeners.size || pollTimer !== undefined) return;
    pollTimer = setInterval(() => {
      // Consumers refresh their current query on this invalidation, not the entire mailbox.
      if (
        listeners.size &&
        document.visibilityState === "visible" &&
        !offline()
      )
        notify();
    }, 10_000);
  }

  function stopTransport(): void {
    generation++;
    stopPolling();
  }

  // A correct password is not enough: the person must also be listed as active in the mail
  // users table. Anyone else is signed out again.
  async function sessionWithAccess(): Promise<{
    session: Session;
    user: UserSession;
  } | null> {
    const data = await checked<{ session: Session | null }>(
      db.auth.getSession(),
    );
    const session = data.session;
    if (!session) return null;
    const profile = await readRow(
      db
        .from(TABLE.users)
        .select("user_id,email,role,active")
        .eq("user_id", session.user.id)
        .maybeSingle(),
    );
    if (!profile || profile.active !== true) {
      stopTransport();
      // The brief deliberately requires the send function's stricter access check at login.
      try {
        await successful(db.auth.signOut({ scope: "local" }));
      } finally {
        throw new Error("auth:not-authorized");
      }
    }
    return {
      session,
      user: {
        userId: session.user.id,
        email: session.user.email || string(profile.email),
        role: profile.role === "admin" ? "admin" : "member",
        mode: "live",
      },
    };
  }

  async function requireSession() {
    const result = await sessionWithAccess();
    if (!result) throw new Error("auth:required");
    return result;
  }

  // Neon has no change feed, so a signed-in page is refreshed by polling.
  async function connect(): Promise<void> {
    stopTransport();
    const current = generation;
    if (!listeners.size) return;
    startPolling();
    try {
      const auth = await sessionWithAccess();
      if (current === generation && !auth) stopPolling();
    } catch {
      /* Keep polling; the next refresh reports the problem. */
    }
  }

  function visible(): void {
    if (document.visibilityState === "visible" && !offline()) notify();
  }
  function online(): void {
    visible();
    if (pollTimer === undefined) void connect();
  }
  const {
    storedBlobs,
    storedCopies,
    storedAttachment,
    removeDraftFiles,
    mailboxesFor,
    draftContext,
    threadForParent,
    filePayload,
    serialized,
    hydrate,
  } = createMailReaders();
  const { removeDraft, saveDraftNow } = createDraftStore({
    storedBlobs,
    storedCopies,
    storedAttachment,
    removeDraftFiles,
    requireSession,
    mailboxesFor,
    draftContext,
    threadForParent,
    notify,
  });
  const { send } = createMailSender({
    requireSession,
    mailboxesFor,
    draftContext,
    filePayload,
    serialized,
    removeDraft,
    notify,
  });
  const { callAi } = createAiCaller({ requireSession });

  const backend: MailBackend = {
    mode: "live",
    async getSession() {
      return (await sessionWithAccess())?.user ?? null;
    },
    async signIn(email, password) {
      try {
        if (offline()) return { ok: false, error: "network:offline" };
        try {
          window.localStorage.setItem(
            "ffmail-last-login",
            email.trim().toLowerCase(),
          );
        } catch {
          /* Optional login prefill. */
        }
        const result = await db.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (result.error)
          return { ok: false, error: authFailure(result.error) };
        await requireSession();
        notify();
        return { ok: true };
      } catch (error) {
        return { ok: false, error: errorFor(error, "auth:invalid").message };
      }
    },
    async signOut() {
      stopTransport();
      // This device stops receiving this user's notifications while the token still works.
      await cleanupPushOnSignOut(phoneNotificationEnv());
      await successful(db.auth.signOut());
      notify();
    },
    async changePassword(newPassword) {
      try {
        await requireSession();
        if (newPassword.length < 12)
          return { ok: false, error: "auth:invalid" };
        // Neon Auth cannot set a password for a signed-in user without the current one.
        return { ok: false, error: "auth:invalid" };
      } catch (error) {
        return { ok: false, error: errorFor(error, "auth:invalid").message };
      }
    },
    onChange(listener) {
      listeners.add(listener);
      if (listeners.size === 1) {
        document.addEventListener("visibilitychange", visible);
        window.addEventListener("online", online);
        authSubscription = db.auth.onAuthStateChange(() => {
          // Never await Auth methods from inside the Auth callback (it holds an SDK lock).
          stopTransport();
          queueMicrotask(() => {
            if (listeners.size) {
              notify();
              void connect();
            }
          });
        }).data.subscription;
        void connect();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size) return;
        stopTransport();
        authSubscription?.unsubscribe();
        authSubscription = undefined;
        document.removeEventListener("visibilitychange", visible);
        window.removeEventListener("online", online);
      };
    },
    async listMailboxes() {
      return mailboxesFor((await requireSession()).user.userId);
    },
    ...messageMethods({ requireSession, mailboxesFor, hydrate, notify }),
    ...preferenceMethods({ requireSession, notify }),
    async aiGenerate(req, signal) {
      const payload = await callAi(
        { action: "generate", ...validateGenerate(req) },
        signal,
      );
      const { subject, text } = payload;
      if (typeof subject !== "string" || typeof text !== "string")
        throw new Error("ai:failed");
      return { subject, text };
    },
    async aiTranslate(req, signal) {
      const payload = await callAi(
        { action: "translate", ...validateTranslate(req) },
        signal,
      );
      const { text } = payload;
      if (typeof text !== "string") throw new Error("ai:failed");
      const detected = string(payload.detectedLanguage);
      return { text, ...(detected ? { detectedLanguage: detected } : {}) };
    },
    saveDraft(draft) {
      return serialized(() => saveDraftNow(draft));
    },
    async deleteDraft(id) {
      await requireSession();
      if (!(await serialized(() => removeDraft(id))))
        throw new Error("not-found");
      notify();
    },
    send,
    async cancelScheduled(messageId) {
      if (offline()) throw new Error("network:offline");
      const auth = await requireSession();
      let response: Response;
      try {
        response = await fetch(CONFIG.sendFunctionUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${auth.session.access_token}`,
          },
          body: JSON.stringify({
            action: "cancel-scheduled",
            message_id: messageId,
          }),
        });
      } catch {
        throw new Error("send:cancel-failed");
      }
      let payload: Row = {};
      try {
        payload = row(JSON.parse(await response.text()));
      } catch {
        /* handled by the status below */
      }
      if (response.ok && payload.ok === true) {
        notify();
        if (payload.warning === "send:cancel-unsaved")
          throw new Error("send:cancel-unsaved");
        return;
      }
      const code = string(payload.error);
      throw new Error(
        response.status === 401
          ? "auth:required"
          : response.status === 403
            ? "permission:denied"
            : response.status === 404
              ? "not-found"
              : code === "send:not-cancellable" || code === "send:not-scheduled"
                ? code
                : "send:cancel-failed",
      );
    },
    async attachmentUrl(attachment) {
      await requireSession();
      const file = await storedAttachment(attachment);
      const storagePath = string(file.storage_path);
      if (!storagePath) throw new Error("not-found");
      const signed = await checked(
        db.storage
          .from(ATTACHMENT_BUCKET)
          .createSignedUrl(storagePath, 60),
      );
      if (!signed?.signedUrl) throw new Error("not-found");
      return signed.signedUrl;
    },
    async listDemoUsers() {
      throw new Error("mode:live-only");
    },
    async createDemoUser() {
      throw new Error("mode:live-only");
    },
    async resetDemo() {
      throw new Error("mode:live-only");
    },
  };
  return backend;
}
