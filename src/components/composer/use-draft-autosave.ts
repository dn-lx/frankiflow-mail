// Saves the draft automatically and keeps track of unsaved changes.
import { useCallback, useEffect, useRef } from "react";
import type { OutgoingAttachment, AttachmentMeta } from "@/lib/backend/types";
import { cleanComposeHtml, htmlToText } from "./html";
import { type RecipientInputHandle } from "./recipient-input";
import { type RichEditorHandle } from "./rich-editor";
import type { ComposeAttachment, ComposerSnapshot, Recipient } from "./types";
import { AUTOSAVE_MS } from "./composer-helpers";
import { SaveStatus } from "./composer-form-types";
import type { RefObject, Dispatch, SetStateAction } from "react";
import type { MailBackend } from "../../lib/backend/types";
import type { WindowEntry } from "./types";

export function useDraftAutosave({
  reportedDirty,
  onDirty,
  key,
  timer,
  state,
  stateRef,
  editor,
  lastHtml,
  draftIdRef,
  inReplyTo,
  versionRef,
  setStatus,
  backend,
  onDraftId,
  savedVersion,
  inFlight,
  closedRef,
  sendingRef,
  initial,
  entry,
  toHandle,
}: {
  reportedDirty: RefObject<boolean>;
  onDirty: (key: string, dirty: boolean) => void;
  key: string;
  timer: RefObject<number | null>;
  state: {
    mailboxId: string;
    to: Recipient[];
    cc: Recipient[];
    bcc: Recipient[];
    showCc: boolean;
    showBcc: boolean;
    subject: string;
    attachments: ComposeAttachment[];
  };
  stateRef: RefObject<{
    mailboxId: string;
    to: Recipient[];
    cc: Recipient[];
    bcc: Recipient[];
    showCc: boolean;
    showBcc: boolean;
    subject: string;
    attachments: ComposeAttachment[];
  }>;
  editor: RefObject<RichEditorHandle | null>;
  lastHtml: RefObject<string>;
  draftIdRef: RefObject<string | undefined>;
  inReplyTo: RefObject<string | undefined>;
  versionRef: RefObject<number>;
  setStatus: Dispatch<SetStateAction<SaveStatus>>;
  backend: MailBackend;
  onDraftId: (key: string, id: string) => void;
  savedVersion: RefObject<number>;
  inFlight: RefObject<Promise<boolean> | null>;
  closedRef: RefObject<boolean>;
  sendingRef: RefObject<boolean>;
  initial: ComposerSnapshot;
  entry: WindowEntry;
  toHandle: RefObject<RecipientInputHandle | null>;
}) {
  /* ----- saving ----- */

  const setDirty = useCallback(
    (dirty: boolean) => {
      if (reportedDirty.current === dirty) return;
      reportedDirty.current = dirty;
      onDirty(key, dirty);
    },
    [key, onDirty],
  );

  const clearTimer = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const buildDraft = (overrides?: Partial<typeof state>) => {
    const s = { ...stateRef.current, ...overrides };
    const rawHtml = editor.current
      ? editor.current.getHtml()
      : lastHtml.current;
    lastHtml.current = rawHtml;
    const html = cleanComposeHtml(rawHtml);
    const files: (OutgoingAttachment | AttachmentMeta)[] = s.attachments.map(
      (a) =>
        a.meta
          ? a.meta
          : {
              filename: a.filename,
              contentType: a.contentType,
              size: a.size,
              data: a.data as Blob,
            },
    );
    return {
      html,
      draft: {
        id: draftIdRef.current,
        mailboxId: s.mailboxId,
        to: s.to.map((r) => r.address),
        cc: s.cc.map((r) => r.address),
        bcc: s.bcc.map((r) => r.address),
        subject: s.subject.trim(),
        html,
        text: htmlToText(html),
        inReplyToMessageId: inReplyTo.current,
        attachments: files,
      },
    };
  };

  const doSave = async (): Promise<boolean> => {
    const version = versionRef.current;
    setStatus("saving");
    try {
      const { draft } = buildDraft();
      const { id } = await backend.saveDraft(draft);
      if (draftIdRef.current !== id) {
        draftIdRef.current = id;
        onDraftId(key, id);
      }
      savedVersion.current = Math.max(savedVersion.current, version);
      if (versionRef.current === savedVersion.current) {
        setStatus("saved");
        setDirty(false);
      } else {
        setStatus("idle");
      }
      return true;
    } catch {
      setStatus("error");
      return false;
    }
  };

  /** Saves if there are unsaved changes. Never runs two saves at once for this draft. */
  const runSave = async (): Promise<boolean> => {
    if (inFlight.current) await inFlight.current;
    if (closedRef.current && !sendingRef.current) return true;
    if (versionRef.current === savedVersion.current) return true;
    if (inFlight.current) return runSaveRef.current();
    const p = doSave();
    inFlight.current = p;
    try {
      return await p;
    } finally {
      if (inFlight.current === p) inFlight.current = null;
    }
  };
  const runSaveRef = useRef(runSave);
  runSaveRef.current = runSave;

  const markChanged = () => {
    versionRef.current += 1;
    setDirty(true);
    setStatus((s) => (s === "saving" ? s : "idle"));
    clearTimer();
    timer.current = window.setTimeout(() => {
      timer.current = null;
      void runSaveRef.current();
    }, AUTOSAVE_MS);
  };

  // Restored content that was never saved counts as a change.
  useEffect(() => {
    if (initial.dirty) {
      setDirty(true);
      timer.current = window.setTimeout(() => {
        timer.current = null;
        void runSaveRef.current();
      }, AUTOSAVE_MS);
    }
    return () => {
      clearTimer();
      // Navigating away: keep the work (best effort; the window is gone).
      if (!closedRef.current && versionRef.current !== savedVersion.current)
        void runSaveRef.current();
    };
  }, []);

  // Minimising saves.
  useEffect(() => {
    if (
      entry.view === "minimized" &&
      versionRef.current !== savedVersion.current
    ) {
      clearTimer();
      void runSaveRef.current();
    }
  }, [entry.view]);

  /* ----- focus ----- */

  useEffect(() => {
    if (entry.view === "minimized") return;
    const id = window.requestAnimationFrame(() => {
      if (!stateRef.current.to.length) toHandle.current?.focus();
      else editor.current?.focusStart();
    });
    return () => window.cancelAnimationFrame(id);
  }, [entry.focusToken]);

  return {
    markChanged,
    clearTimer,
    runSaveRef,
    setDirty,
    buildDraft,
  };
}
