// All the logic of one composer window; composer-form.tsx only draws it.
import { inlineImageStats } from "./limits";
import { useState, useRef, type KeyboardEvent } from "react";
import { isValidEmail } from "@/lib/mail/addresses";
import { useApp } from "../providers/app-provider";
import { useToast } from "../ui/toast";
import { sendableMailboxes } from "./snapshot";
import type { ComposerSnapshot } from "./types";
import { isDialogTarget } from "./composer-helpers";
import { useDraftAutosave } from "./use-draft-autosave";
import { useComposerAi } from "./use-composer-ai";
import { useComposerFiles } from "./use-composer-files";
import { useCloseActions } from "./use-close-actions";
import { useSendActions } from "./use-send-actions";
import { useFieldChanges } from "./use-field-changes";
import { useComposerMenus } from "./use-composer-menus";
import { useComposerState } from "./use-composer-state";
import { useStatusNode } from "./use-status-node";
import type { WindowEntry, SendRequest, WindowView } from "./types";
import type { Resources } from "./composer-window";

export function useComposerForm({
  entry,
  initial,
  resources,
  onDirty,
  onDraftId,
  onOpenDraft,
  onClosed,
  onQueueSend,
  onView,
}: {
  entry: WindowEntry;
  initial: ComposerSnapshot;
  resources: Resources;
  onDirty: (key: string, dirty: boolean) => void;
  onDraftId: (key: string, id: string) => void;
  onOpenDraft: (id: string) => void;
  onClosed: (key: string) => void;
  onQueueSend: (key: string, request: SendRequest) => void;
  onView: (key: string, view: WindowView) => void;
}) {
  const { backend, t, lang, online, mode } = useApp();
  const toast = useToast();
  const key = entry.key;
  const {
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
  } = useComposerState({ initial, entry });

  const state = {
    mailboxId,
    to,
    cc,
    bcc,
    showCc,
    showBcc,
    subject,
    attachments,
  };
  const [inlineBytes, setInlineBytes] = useState(() => inlineImageStats(initial.html).bytes);
  const stateRef = useRef(state);
  stateRef.current = state;
  /** Updates the latest-values ref synchronously, before the next render (save and send read it). */
  const patchState = (patch: Partial<typeof state>) => {
    stateRef.current = { ...stateRef.current, ...patch };
  };

  const sendable = sendableMailboxes(resources.mailboxes);
  const offlineLive = !online && mode === "live";
  const { markChanged, clearTimer, runSaveRef, setDirty, buildDraft } =
    useDraftAutosave({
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
    });
  const {
    changeSubject,
    insertTemplate,
    changeFrom,
    changeTo,
    changeCc,
    changeBcc,
    onEditorInput,
  } = useFieldChanges({
    patchState,
    setTo,
    markChanged,
    setCc,
    setBcc,
    setSubject,
    stateRef,
    setMailboxId,
    editor,
    resources,
    lastHtml,
  });
  const {
    currentHtml,
    applyAiDraft,
    closeAi,
    languageName,
    translateDraft,
    translateItems,
  } = useComposerAi({
    editor,
    lastHtml,
    stateRef,
    changeSubject,
    markChanged,
    toast,
    t,
    closedRef,
    setAiOpen,
    aiTrigger,
    lang,
    translating,
    setTranslateConflict,
    setTranslateConfirm,
    setTranslating,
    backend,
  });
  const {
    inlineNow,
    limitMessage,
    onDragOver,
    onDragLeave,
    onDrop,
    addFiles,
    canPaste,
    removeAttachment,
  } = useComposerFiles({
    t,
    lang,
    currentHtml,
    editor,
    stateRef,
    setAttachError,
    setAttachments,
    markChanged,
    dragging,
    setDragging,
  });
  const { close, discard, closeWithoutSaving } = useCloseActions({
    closing,
    clearTimer,
    versionRef,
    savedVersion,
    inFlight,
    setClosing,
    runSaveRef,
    setConfirm,
    draftIdRef,
    toast,
    t,
    onOpenDraft,
    closedRef,
    setDirty,
    onClosed,
    key,
    setDiscarding,
    backend,
  });
  const { scheduleItems, startSend, submitSchedule } = useSendActions({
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
  });
  const { templateItems, moreItems } = useComposerMenus({
    resources,
    insertTemplate,
    t,
    scheduleItems,
    sending,
    offlineLive,
  });

  const invalidList = invalidBlocked
    ? [...to, ...cc, ...bcc].filter((r) => !isValidEmail(r.address))
    : [];

  /* ----- keyboard ----- */

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (isDialogTarget(e.target)) return;
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void startSend();
    } else if (e.key === "Escape" && entry.view === "expanded") {
      e.preventDefault();
      onView(key, "docked");
    }
  };

  /* ----- render ----- */

  const title = subject.trim() || t("composer.newMessage");
  const sendDisabled = sending || offlineLive;
  const { statusNode } = useStatusNode({ translating, t, status, runSaveRef });

  return {
    showCc,
    t,
    patchState,
    setShowCc,
    ccHandle,
    showBcc,
    setShowBcc,
    bccHandle,
    title,
    closing,
    key,
    close,
    onKeyDown,
    onDragOver,
    onDragLeave,
    onDrop,
    offlineLive,
    fromId,
    mailboxId,
    changeFrom,
    sendable,
    to,
    changeTo,
    backend,
    toHandle,
    cc,
    changeCc,
    bcc,
    changeBcc,
    subjectId,
    subject,
    changeSubject,
    aiOpen,
    aiPanelId,
    replyContext,
    applyAiDraft,
    closeAi,
    translateConfirm,
    languageName,
    setTranslateConfirm,
    translating,
    online,
    translateDraft,
    translateConflict,
    setTranslateConflict,
    editor,
    inlineBytes,
    onEditorInput: () => {
      onEditorInput();
      setInlineBytes(inlineImageStats(lastHtml.current).bytes);
    },
    addFiles,
    canPaste,
    attachments,
    lang,
    removeAttachment,
    attachError,
    invalidList,
    sendError,
    setSendError,
    sending,
    sendDisabled,
    startSend,
    scheduleItems,
    fileInput,
    aiTrigger,
    setAiOpen,
    translateItems,
    templateItems,
    moreItems,
    statusNode,
    setConfirm,
    dragging,
    confirm,
    discarding,
    discard,
    closeWithoutSaving,
    scheduleOpen,
    setScheduleOpen,
    submitSchedule,
    scheduleValue,
    setScheduleValue,
    setScheduleError,
    scheduleError,
  };
}
