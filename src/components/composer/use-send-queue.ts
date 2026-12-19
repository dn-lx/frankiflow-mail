"use client";

// "Send with Undo": the mail waits a few seconds before it really goes, and the
// window comes back when sending fails or is undone. Used by ComposerProvider.

import { useCallback, useRef, type RefObject } from "react";
import type { MailBackend, SendResult } from "@/lib/backend/types";
import { describeError, formatFullDate } from "@/lib/i18n";
import type { useApp } from "../providers/app-provider";
import type { useToast } from "../ui/toast";
import type { SendRequest, WindowEntry } from "./types";

/** Latest values for stable callbacks. */
export interface ComposerLive {
  t: ReturnType<typeof useApp>["t"];
  lang: ReturnType<typeof useApp>["lang"];
  settings: ReturnType<typeof useApp>["settings"];
  compact: boolean;
  toast: ReturnType<typeof useToast>;
  backend: MailBackend;
}

interface PendingSend {
  timer: number | null;
  toastId: string;
  started: boolean;
  request: SendRequest;
}

interface UseSendQueueOptions {
  live: RefObject<ComposerLive>;
  windowsRef: RefObject<WindowEntry[]>;
  commit: (next: WindowEntry[]) => void;
  addWindow: (
    entry: Omit<WindowEntry, "key" | "view" | "focusToken">,
    draftId?: string,
  ) => void;
  draftIds: RefObject<Map<string, string>>;
  dirtyKeys: RefObject<Set<string>>;
  sentListeners: RefObject<Set<() => void>>;
}

export function useSendQueue({
  live,
  windowsRef,
  commit,
  addWindow,
  draftIds,
  dirtyKeys,
  sentListeners,
}: UseSendQueueOptions): {
  pending: RefObject<Map<string, PendingSend>>;
  onQueueSend: (key: string, request: SendRequest) => void;
} {
  const pending = useRef(new Map<string, PendingSend>());

  const reopen = useCallback(
    (request: SendRequest, error?: string) => {
      addWindow(
        {
          init: { mode: "draft", draftId: request.snapshot.draftId },
          snapshot: request.snapshot,
          error,
        },
        request.snapshot.draftId,
      );
    },
    [addWindow],
  );

  const sendErrorMessage = useCallback((error: string | undefined): string => {
    const { t: tr, lang: lg } = live.current;
    if (!error) return tr("composer.send.failed");
    if (error === "network:offline") return tr("composer.send.offline");
    if (error.startsWith("compose:invalid-recipient"))
      return tr("composer.validate.invalidGeneric");
    if (/^(auth|permission|network):/.test(error))
      return describeError(lg, new Error(error.replace(/:.*$/, ":")));
    return tr("composer.send.failed");
  }, []);

  const sendWarningMessage = useCallback((warning: string): string => {
    const { t: tr } = live.current;
    if (warning === "send:sent-status")
      return tr("composer.sent.warning.sent-status");
    if (warning === "send:cleanup") return tr("composer.sent.warning.cleanup");
    return tr("composer.sent.warning");
  }, []);

  // The real send, after the Undo time is over. An "unconfirmed" result is never retried.
  const fire = useCallback(
    async (key: string) => {
      const entry = pending.current.get(key);
      if (!entry || entry.started) return;
      entry.started = true;
      entry.timer = null;
      const { backend: b, toast: notify, t: tr, lang: lg } = live.current;
      let result: SendResult;
      try {
        result = await b.send(entry.request.draft);
      } catch (err) {
        result = {
          ok: false,
          error: err instanceof Error ? err.message : "send:failed",
        };
      }
      pending.current.delete(key);
      notify.dismiss(entry.toastId);
      const scheduledAt = entry.request.draft.scheduledAt;
      if (result.ok) {
        // The backend deleted the saved draft after the confirmed send: forget it locally and tell
        // subscribers (the shell reloads the Drafts count), also when a cleanup warning follows.
        const sentDraftId =
          entry.request.draft.id ?? entry.request.snapshot.draftId;
        if (sentDraftId) {
          for (const [k, id] of draftIds.current)
            if (id === sentDraftId) draftIds.current.delete(k);
        }
        for (const listener of sentListeners.current) {
          try {
            listener();
          } catch {
            // A failing subscriber must not hide the sent notice.
          }
        }
        notify({
          message: scheduledAt
            ? tr("composer.sent.scheduled", {
                when: formatFullDate(scheduledAt, lg),
              })
            : tr("composer.sent.ok"),
          tone: "success",
        });
        // Delivery is confirmed; a housekeeping problem is a notice, never an error or a reason to resend.
        if (result.warning)
          notify({
            message: sendWarningMessage(result.warning),
            duration: 10000,
          });
      } else if (result.error === "send:unconfirmed") {
        // Never resend automatically; the user must check Sent first.
        notify({
          message: tr("composer.send.unconfirmed"),
          tone: "error",
          duration: 0,
        });
      } else {
        const message = sendErrorMessage(result.error);
        notify({ message, tone: "error" });
        reopen(entry.request, message);
      }
    },
    [reopen, sendErrorMessage, sendWarningMessage],
  );

  const undo = useCallback(
    (key: string) => {
      const entry = pending.current.get(key);
      const { toast: notify, t: tr } = live.current;
      if (!entry) return;
      if (entry.started) {
        notify({ message: tr("composer.undoTooLate") });
        return;
      }
      if (entry.timer !== null) window.clearTimeout(entry.timer);
      pending.current.delete(key);
      notify.dismiss(entry.toastId);
      reopen(entry.request);
    },
    [reopen],
  );

  // Called when Send is pressed: closes the window at once and starts the Undo countdown.
  const onQueueSend = useCallback(
    (key: string, request: SendRequest) => {
      const { settings: s, toast: notify, t: tr } = live.current;
      draftIds.current.delete(key);
      dirtyKeys.current.delete(key);
      commit(windowsRef.current.filter((w) => w.key !== key));
      const sendKey = `send-${key}-${Date.now()}`;
      const seconds = s.undoSendSeconds;
      const scheduled = !!request.draft.scheduledAt;
      const entry: PendingSend = {
        timer: null,
        toastId: "",
        started: false,
        request,
      };
      pending.current.set(sendKey, entry);
      const message = scheduled
        ? tr("composer.sending.scheduled")
        : tr("composer.sending");
      if (seconds > 0) {
        entry.toastId = notify({
          message,
          actionLabel: tr("common.undo"),
          onAction: () => undo(sendKey),
          duration: 0,
        });
        entry.timer = window.setTimeout(
          () => void fire(sendKey),
          seconds * 1000,
        );
      } else {
        entry.toastId = notify({ message, duration: 0 });
        void fire(sendKey);
      }
    },
    [commit, fire, undo],
  );

  return { pending, onQueueSend };
}
