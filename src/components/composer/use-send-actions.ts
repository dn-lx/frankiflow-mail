// Checking, sending and scheduling the message.
import type { OutgoingAttachment, AttachmentMeta } from "@/lib/backend/types";
import { isValidEmail } from "@/lib/mail/addresses";
import { type MenuItem } from "../ui/menu";
import { ownText } from "./html";
import { checkAttachmentLimits } from "./limits.ts";
import { type RecipientInputHandle } from "./recipient-input";
import { type RichEditorHandle } from "./rich-editor";
import type { ComposeAttachment, ComposerSnapshot, Recipient } from "./types";
import {
  ATTACHMENT_WORDS,
  nextAt,
  nextMonday,
  toLocalInput,
} from "./composer-helpers";
import { ConfirmState } from "./composer-form-types";
import type { RefObject, Dispatch, SetStateAction } from "react";
import type { TranslateVars } from "../../lib/i18n";
import type { InlineStats, LimitProblem } from "./limits";
import type { SendRequest } from "./types";

export function useSendActions({
  toHandle,
  stateRef,
  ccHandle,
  bccHandle,
  sendingRef,
  closedRef,
  offlineLive,
  setSendError,
  t,
  setInvalidBlocked,
  inlineNow,
  limitMessage,
  editor,
  lastHtml,
  setConfirm,
  setSending,
  clearTimer,
  versionRef,
  savedVersion,
  inFlight,
  runSaveRef,
  buildDraft,
  draftIdRef,
  inReplyTo,
  setDirty,
  onQueueSend,
  key,
  setScheduleValue,
  setScheduleError,
  setScheduleOpen,
  scheduleValue,
}: {
  toHandle: RefObject<RecipientInputHandle | null>;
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
  ccHandle: RefObject<RecipientInputHandle | null>;
  bccHandle: RefObject<RecipientInputHandle | null>;
  sendingRef: RefObject<boolean>;
  closedRef: RefObject<boolean>;
  offlineLive: boolean;
  setSendError: Dispatch<SetStateAction<string>>;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  setInvalidBlocked: Dispatch<SetStateAction<boolean>>;
  inlineNow: () => InlineStats;
  limitMessage: (problem: NonNullable<LimitProblem>) => string;
  editor: RefObject<RichEditorHandle | null>;
  lastHtml: RefObject<string>;
  setConfirm: Dispatch<SetStateAction<ConfirmState>>;
  setSending: Dispatch<SetStateAction<boolean>>;
  clearTimer: () => void;
  versionRef: RefObject<number>;
  savedVersion: RefObject<number>;
  inFlight: RefObject<Promise<boolean> | null>;
  runSaveRef: RefObject<() => Promise<boolean>>;
  buildDraft: (
    overrides?:
      | Partial<{
          mailboxId: string;
          to: Recipient[];
          cc: Recipient[];
          bcc: Recipient[];
          showCc: boolean;
          showBcc: boolean;
          subject: string;
          attachments: ComposeAttachment[];
        }>
      | undefined,
  ) => {
    html: string;
    draft: {
      id: string | undefined;
      mailboxId: string;
      to: string[];
      cc: string[];
      bcc: string[];
      subject: string;
      html: string;
      text: string;
      inReplyToMessageId: string | undefined;
      attachments: (OutgoingAttachment | AttachmentMeta)[];
    };
  };
  draftIdRef: RefObject<string | undefined>;
  inReplyTo: RefObject<string | undefined>;
  setDirty: (dirty: boolean) => void;
  onQueueSend: (key: string, request: SendRequest) => void;
  key: string;
  setScheduleValue: Dispatch<SetStateAction<string>>;
  setScheduleError: Dispatch<SetStateAction<string>>;
  setScheduleOpen: Dispatch<SetStateAction<boolean>>;
  scheduleValue: string;
}) {
  /* ----- send ----- */

  const commitRecipients = () => ({
    to: toHandle.current?.commit() ?? stateRef.current.to,
    cc: ccHandle.current?.commit() ?? stateRef.current.cc,
    bcc: bccHandle.current?.commit() ?? stateRef.current.bcc,
  });

  const startSend = async (scheduledAt?: string, skipWarnings = false) => {
    if (sendingRef.current || closedRef.current) return;
    if (offlineLive) {
      setSendError(t("composer.send.offline"));
      return;
    }
    const lists = commitRecipients();
    if (!lists.to.length) {
      setSendError(t("composer.validate.noRecipient"));
      toHandle.current?.focus();
      return;
    }
    const invalid = [...lists.to, ...lists.cc, ...lists.bcc].filter(
      (r) => !isValidEmail(r.address),
    );
    if (invalid.length) {
      // Shown inline above the footer for as long as invalid chips remain.
      setSendError("");
      setInvalidBlocked(true);
      return;
    }
    setInvalidBlocked(false);
    // The whole set counts: files carried over from a draft or a forward, new files and images in the text.
    const limitProblem = checkAttachmentLimits(
      stateRef.current.attachments,
      inlineNow(),
    );
    if (limitProblem) {
      setSendError(limitMessage(limitProblem));
      return;
    }
    if (!skipWarnings) {
      const warnings: string[] = [];
      if (!stateRef.current.subject.trim())
        warnings.push(t("composer.warn.noSubject"));
      const html = editor.current?.getHtml() ?? lastHtml.current;
      if (
        !stateRef.current.attachments.length &&
        ATTACHMENT_WORDS.test(ownText(html))
      ) {
        warnings.push(t("composer.warn.noAttachment"));
      }
      if (warnings.length) {
        setConfirm({ kind: "warn", warnings, scheduledAt });
        return;
      }
    }
    sendingRef.current = true;
    setSending(true);
    setSendError("");
    clearTimer();
    // Store the latest content first, so nothing is lost if the tab closes during the undo delay.
    stateRef.current = { ...stateRef.current, ...lists };
    if (versionRef.current !== savedVersion.current || inFlight.current)
      await runSaveRef.current();
    const { draft, html } = buildDraft(lists);
    const s = stateRef.current;
    const snapshot: ComposerSnapshot = {
      draftId: draftIdRef.current,
      mailboxId: s.mailboxId,
      to: lists.to,
      cc: lists.cc,
      bcc: lists.bcc,
      showCc: s.showCc || lists.cc.length > 0,
      showBcc: s.showBcc || lists.bcc.length > 0,
      subject: s.subject,
      html,
      attachments: s.attachments,
      inReplyToMessageId: inReplyTo.current,
      dirty: versionRef.current !== savedVersion.current,
    };
    closedRef.current = true;
    setDirty(false);
    onQueueSend(key, {
      snapshot,
      draft: {
        ...draft,
        id: draftIdRef.current,
        ...(scheduledAt ? { scheduledAt } : {}),
      },
    });
  };

  const scheduleItems: MenuItem[] = [
    {
      id: "tomorrow",
      label: t("composer.schedule.tomorrow"),
      icon: "clock",
      onSelect: () => void startSend(nextAt(1, 8).toISOString()),
    },
    {
      id: "monday",
      label: t("composer.schedule.monday"),
      icon: "clock",
      onSelect: () => void startSend(nextMonday().toISOString()),
    },
    { id: "sep", separator: true },
    {
      id: "custom",
      label: t("composer.schedule.custom"),
      icon: "edit",
      onSelect: () => {
        setScheduleValue(toLocalInput(nextAt(1, 8)));
        setScheduleError("");
        setScheduleOpen(true);
      },
    },
  ];

  const submitSchedule = () => {
    const d = new Date(scheduleValue);
    if (!scheduleValue || Number.isNaN(d.getTime())) {
      setScheduleError(t("composer.schedule.invalid"));
      return;
    }
    if (d.getTime() < Date.now() + 2 * 60 * 1000) {
      setScheduleError(t("composer.schedule.tooSoon"));
      return;
    }
    setScheduleOpen(false);
    void startSend(d.toISOString());
  };

  return {
    scheduleItems,
    startSend,
    submitSchedule,
  };
}
