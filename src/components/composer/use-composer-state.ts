// All the state and element references of one composer window.
import { useId, useRef, useState } from "react";
import { type RecipientInputHandle } from "./recipient-input";
import { type RichEditorHandle } from "./rich-editor";
import type { ComposeAttachment, ComposerSnapshot, Recipient } from "./types";
import { SaveStatus, ConfirmState } from "./composer-form-types";
import { useReplyContext } from "./use-reply-context";
import type { WindowEntry } from "./types";

export function useComposerState({
  initial,
  entry,
}: {
  initial: ComposerSnapshot;
  entry: WindowEntry;
}) {
  const [mailboxId, setMailboxId] = useState(initial.mailboxId);
  const [to, setTo] = useState<Recipient[]>(initial.to);
  const [cc, setCc] = useState<Recipient[]>(initial.cc);
  const [bcc, setBcc] = useState<Recipient[]>(initial.bcc);
  const [showCc, setShowCc] = useState(initial.showCc || initial.cc.length > 0);
  const [showBcc, setShowBcc] = useState(
    initial.showBcc || initial.bcc.length > 0,
  );
  const [subject, setSubject] = useState(initial.subject);
  const [attachments, setAttachments] = useState<ComposeAttachment[]>(
    initial.attachments,
  );
  const [status, setStatus] = useState<SaveStatus>(
    initial.draftId && !initial.dirty ? "saved" : "idle",
  );
  const [attachError, setAttachError] = useState("");
  const [sendError, setSendError] = useState(entry.error ?? "");
  /** Send was blocked by invalid recipients; the inline message stays until they are fixed. */
  const [invalidBlocked, setInvalidBlocked] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleValue, setScheduleValue] = useState("");
  const [scheduleError, setScheduleError] = useState("");
  const [sending, setSending] = useState(false);
  const [closing, setClosing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [translating, setTranslating] = useState(false);
  /** Language code waiting for "formatting and images will be removed" to be confirmed. */
  const [translateConfirm, setTranslateConfirm] = useState<string | null>(null);
  /** Language code of a translation that was not applied because the text changed meanwhile. */
  const [translateConflict, setTranslateConflict] = useState<string | null>(
    null,
  );
  const aiPanelId = useId();
  const aiTrigger = useRef<HTMLButtonElement>(null);
  const { replyContext } = useReplyContext({ initial, entry });

  const editor = useRef<RichEditorHandle>(null);
  const toHandle = useRef<RecipientInputHandle>(null);
  const ccHandle = useRef<RecipientInputHandle>(null);
  const bccHandle = useRef<RecipientInputHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const subjectId = useId();
  const fromId = useId();

  const draftIdRef = useRef<string | undefined>(initial.draftId);
  const inReplyTo = useRef<string | undefined>(initial.inReplyToMessageId);
  const lastHtml = useRef(initial.html);
  const versionRef = useRef(initial.dirty ? 1 : 0);
  const savedVersion = useRef(0);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<number | null>(null);
  const closedRef = useRef(false);
  const sendingRef = useRef(false);
  const reportedDirty = useRef(false);

  return {
    mailboxId,
    to,
    cc,
    bcc,
    showCc,
    showBcc,
    subject,
    attachments,
    reportedDirty,
    timer,
    editor,
    lastHtml,
    draftIdRef,
    inReplyTo,
    versionRef,
    setStatus,
    savedVersion,
    inFlight,
    closedRef,
    sendingRef,
    toHandle,
    setTo,
    setCc,
    setBcc,
    setSubject,
    setMailboxId,
    setAiOpen,
    aiTrigger,
    translating,
    setTranslateConflict,
    setTranslateConfirm,
    setTranslating,
    setAttachError,
    setAttachments,
    dragging,
    setDragging,
    closing,
    setClosing,
    setConfirm,
    setDiscarding,
    ccHandle,
    bccHandle,
    setSendError,
    setInvalidBlocked,
    setSending,
    setScheduleValue,
    setScheduleError,
    setScheduleOpen,
    scheduleValue,
    sending,
    invalidBlocked,
    status,
    setShowCc,
    setShowBcc,
    fromId,
    subjectId,
    aiOpen,
    aiPanelId,
    replyContext,
    translateConfirm,
    translateConflict,
    attachError,
    sendError,
    fileInput,
    confirm,
    discarding,
    scheduleOpen,
    scheduleError,
  };
}
