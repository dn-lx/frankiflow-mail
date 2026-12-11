// Loads one conversation and works out what it contains (read state, folder, labels).
// Used by the thread reader.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ReadonlyURLSearchParams } from "next/navigation";
import { ToastApi } from "@/components/ui";
import type {
  Label,
  MailBackend,
  Mailbox,
  Message,
  Priority,
  Settings,
} from "@/lib/backend/types";
import { describeError, TranslateVars, Lang } from "@/lib/i18n";
import "./strings";
import { type ToolbarStage, computeToolbarStage } from "./toolbar-layout";

export function useThreadData({
  settings,
  threadId,
  backend,
  toast,
  lang,
  t,
  searchParams,
}: {
  settings: Settings;
  threadId: string;
  backend: MailBackend;
  toast: ToastApi;
  lang: Lang;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  searchParams: ReadonlyURLSearchParams;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingForever, setDeletingForever] = useState(false);
  const [cancellingScheduled, setCancellingScheduled] = useState(false);
  const [customSnoozeOpen, setCustomSnoozeOpen] = useState(false);
  const [toolbarStage, setToolbarStage] = useState<ToolbarStage>(4);
  const [isPhoneViewport, setIsPhoneViewport] = useState(false);
  const [showEarlier, setShowEarlier] = useState(false);
  const [expansion, setExpansion] = useState<{
    expanded: boolean;
    version: number;
  }>();
  const [firstUnread, setFirstUnread] = useState<string | null>(null);
  const [allowedImages, setAllowedImages] = useState<Set<string>>(
    () => new Set(),
  );
  const toolbarRef = useRef<HTMLDivElement>(null);
  const unreadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 699px)");
    const update = () => setIsPhoneViewport(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const showBackButton = isPhoneViewport || settings.readingPane === "off";

  // Thread id marked read (or being marked read); reset on failure so a later load retries.
  const markedReadThreadRef = useRef<string | null>(null);
  // Thread currently shown; responses for any other thread are stale and ignored.
  const activeThreadRef = useRef<string>(threadId);

  useEffect(() => {
    const el = toolbarRef.current;
    if (!el || typeof window === "undefined") return;
    const update = () => {
      const cw = el.clientWidth || window.innerWidth;
      const vw = window.innerWidth;
      setToolbarStage(computeToolbarStage(cw, vw));
    };
    update();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(update);
      ro.observe(el);
    }
    window.addEventListener("resize", update);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [loading, error, messages.length]);

  const markThreadRead = useCallback(
    async (requested: string, msgs: Message[], silent: boolean) => {
      if (markedReadThreadRef.current === requested) return;
      const unreadIds = msgs.filter((m) => !m.isRead).map((m) => m.id);
      if (unreadIds.length === 0) {
        markedReadThreadRef.current = requested;
        return;
      }
      markedReadThreadRef.current = requested;
      try {
        await backend.updateMessages(unreadIds, { isRead: true });
        if (activeThreadRef.current !== requested) return;
        setMessages((prev) =>
          prev.map((m) =>
            unreadIds.includes(m.id) ? { ...m, isRead: true } : m,
          ),
        );
      } catch (err) {
        if (markedReadThreadRef.current === requested)
          markedReadThreadRef.current = null;
        if (!silent && activeThreadRef.current === requested) {
          toast({ message: describeError(lang, err), tone: "error" });
        }
      }
    },
    [backend, lang, toast],
  );

  const loadThread = useCallback(
    async (silent = false) => {
      const requested = threadId;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      let msgs: Message[] = [];
      try {
        const [loaded, lbls, mbs] = await Promise.all([
          backend.getThread(requested),
          backend.listLabels(),
          backend.listMailboxes(),
        ]);
        if (activeThreadRef.current !== requested) return;
        msgs = loaded;
        if (!silent) {
          const index = loaded.findIndex((m) => !m.isRead);
          setFirstUnread(index >= 0 ? loaded[index]!.id : null);
          setShowEarlier(index > 0 && index < loaded.length - 2);
          setExpansion(undefined);
          setAllowedImages(new Set());
        }
        setMessages(loaded);
        setLabels(lbls);
        setMailboxes(mbs);
      } catch (err) {
        if (!silent && activeThreadRef.current === requested)
          setError(describeError(lang, err));
        return;
      } finally {
        if (!silent && activeThreadRef.current === requested) setLoading(false);
      }
      await markThreadRead(requested, msgs, silent);
    },
    [backend, threadId, lang, markThreadRead],
  );

  useEffect(() => {
    activeThreadRef.current = threadId;
    markedReadThreadRef.current = null;
    void loadThread(false);
  }, [threadId, loadThread]);

  useEffect(() => {
    return backend.onChange(() => {
      void loadThread(true);
    });
  }, [backend, loadThread]);

  useEffect(() => {
    if (!loading && firstUnread && unreadRef.current) {
      unreadRef.current.scrollIntoView({ block: "nearest" });
      setFirstUnread(null);
    }
  }, [loading, firstUnread, showEarlier, messages]);

  const latestMessage = messages[messages.length - 1];
  const allIds = useMemo(() => messages.map((m) => m.id), [messages]);
  const userAddresses = useMemo(
    () => mailboxes.map((m) => m.address),
    [mailboxes],
  );

  const subject =
    latestMessage?.subject || messages[0]?.subject || t("reader.noSubject");
  const isStarred = messages.some((m) => m.isStarred);
  const isPinned = messages.some((m) => m.isPinned);
  const priority: Priority = latestMessage?.priority ?? "normal";
  const viewFolder = searchParams.get("f");
  const isSpam =
    viewFolder === "spam" ||
    (!viewFolder &&
      messages.length > 0 &&
      messages.every((m) => m.folder === "spam"));
  const isTrash =
    viewFolder === "trash" ||
    (!viewFolder &&
      messages.length > 0 &&
      messages.every((m) => m.folder === "trash"));
  const allInTrashOrSpam = isTrash || isSpam;
  const isSnoozed =
    viewFolder === "snoozed" ||
    (!viewFolder &&
      messages.length > 0 &&
      messages.every((m) => m.folder === "snoozed"));
  const isScheduled =
    viewFolder === "scheduled" &&
    messages.some((m) => m.folder === "scheduled");

  const threadLabelIds = useMemo(() => {
    const set = new Set<string>();
    for (const m of messages) {
      for (const id of m.labelIds) set.add(id);
    }
    return set;
  }, [messages]);

  const threadLabels = useMemo(
    () => labels.filter((l) => threadLabelIds.has(l.id)),
    [labels, threadLabelIds],
  );

  return {
    isSnoozed,
    messages,
    isTrash,
    setConfirmDeleteOpen,
    deletingForever,
    setDeletingForever,
    cancellingScheduled,
    setCancellingScheduled,
    allIds,
    allInTrashOrSpam,
    isStarred,
    setMessages,
    isPinned,
    latestMessage,
    loadThread,
    threadLabelIds,
    subject,
    allowedImages,
    labels,
    toolbarStage,
    setCustomSnoozeOpen,
    isSpam,
    setShowEarlier,
    setExpansion,
    priority,
    loading,
    toolbarRef,
    showBackButton,
    error,
    threadLabels,
    isScheduled,
    showEarlier,
    firstUnread,
    unreadRef,
    userAddresses,
    expansion,
    setAllowedImages,
    customSnoozeOpen,
    confirmDeleteOpen,
  };
}
