// What the user can do with an open conversation: move, delete, star, snooze, reply, print.
// Used by the thread reader.
import { SetStateAction, Dispatch, useCallback } from "react";
import { ComposerApi } from "@/components/composer";
import { ToastApi } from "@/components/ui";
import type {
  MailBackend,
  Message,
  Priority,
  Settings,
} from "@/lib/backend/types";
import { describeError, TranslateVars, Lang } from "@/lib/i18n";
import { cancelScheduledMessages } from "@/lib/mail/cancel-scheduled";
import "./strings";
import { useReplyActions } from "./use-reply-actions";

export function useReaderActions({
  isSnoozed,
  messages,
  backend,
  onRemoved,
  toast,
  t,
  lang,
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
  onBack,
  loadThread,
  threadLabelIds,
  composer,
  mailboxId,
  subject,
  settings,
  allowedImages,
}: {
  isSnoozed: boolean;
  messages: Message[];
  backend: MailBackend;
  onRemoved: () => void;
  toast: ToastApi;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  lang: Lang;
  isTrash: boolean;
  setConfirmDeleteOpen: Dispatch<SetStateAction<boolean>>;
  deletingForever: boolean;
  setDeletingForever: Dispatch<SetStateAction<boolean>>;
  cancellingScheduled: boolean;
  setCancellingScheduled: Dispatch<SetStateAction<boolean>>;
  allIds: string[];
  allInTrashOrSpam: boolean;
  isStarred: boolean;
  setMessages: Dispatch<SetStateAction<Message[]>>;
  isPinned: boolean;
  latestMessage: Message;
  onBack: () => void;
  loadThread: (silent?: boolean) => Promise<void>;
  threadLabelIds: Set<string>;
  composer: ComposerApi;
  mailboxId: string | undefined;
  subject: string;
  settings: Settings;
  allowedImages: Set<string>;
}) {
  const moveThread = useCallback(
    async (
      targetFolder: Message["folder"],
      toastKey: string,
      folderLabel?: string,
    ) => {
      const selected =
        isSnoozed && targetFolder === "inbox"
          ? messages.filter((m) => m.folder === "snoozed")
          : messages;
      if (selected.length === 0) return;
      const snapshot = selected.map((m) => ({
        id: m.id,
        folder: m.folder,
        snoozedUntil: m.snoozedUntil ?? null,
      }));
      try {
        await backend.updateMessages(
          selected.map((m) => m.id),
          { folder: targetFolder, snoozedUntil: null },
        );
        onRemoved();
        toast({
          message: folderLabel
            ? t(toastKey, { folder: folderLabel })
            : t(toastKey),
          tone: "info",
          actionLabel: t("common.undo"),
          onAction: () => {
            // Restore folder and snoozedUntil together, grouped by their pair.
            const groups = new Map<
              string,
              {
                folder: Message["folder"];
                snoozedUntil: string | null;
                ids: string[];
              }
            >();
            for (const s of snapshot) {
              const key = `${s.folder}\u0000${s.snoozedUntil ?? ""}`;
              const group = groups.get(key) ?? {
                folder: s.folder,
                snoozedUntil: s.snoozedUntil,
                ids: [],
              };
              group.ids.push(s.id);
              groups.set(key, group);
            }
            for (const g of groups.values()) {
              void backend
                .updateMessages(g.ids, {
                  folder: g.folder,
                  snoozedUntil: g.snoozedUntil,
                })
                .catch((err) => {
                  toast({ message: describeError(lang, err), tone: "error" });
                });
            }
          },
        });
      } catch (err) {
        toast({ message: describeError(lang, err), tone: "error" });
      }
    },
    [messages, backend, onRemoved, toast, t, lang, isSnoozed],
  );

  const handleDelete = useCallback(() => {
    if (isTrash) {
      setConfirmDeleteOpen(true);
    } else {
      void moveThread("trash", "reader.toast.deleted");
    }
  }, [isTrash, moveThread]);

  const handleConfirmDeleteForever = useCallback(async () => {
    const trashIds = messages
      .filter((m) => m.folder === "trash")
      .map((m) => m.id);
    if (trashIds.length === 0 || !isTrash || deletingForever) return;
    setDeletingForever(true);
    try {
      await backend.deleteForever(trashIds);
      setConfirmDeleteOpen(false);
      toast({ message: t("reader.toast.deletedForever"), tone: "info" });
      onRemoved();
    } catch (err) {
      toast({ message: describeError(lang, err), tone: "error" });
    } finally {
      setDeletingForever(false);
    }
  }, [messages, backend, toast, t, onRemoved, lang, isTrash, deletingForever]);

  /** Demo re-saves as a draft; live cancels at the provider. See `cancelScheduledMessages`. */
  const handleCancelScheduled = useCallback(async () => {
    if (cancellingScheduled) return;
    if (!messages.some((m) => m.folder === "scheduled")) return;
    setCancellingScheduled(true);
    try {
      await cancelScheduledMessages(backend, messages);
      toast({ message: t("reader.scheduledCancelled"), tone: "info" });
      onRemoved();
    } catch (err) {
      toast({ message: describeError(lang, err), tone: "error" });
    } finally {
      setCancellingScheduled(false);
    }
  }, [backend, cancellingScheduled, messages, toast, t, lang, onRemoved]);

  const handleToggleStar = useCallback(async () => {
    if (allIds.length === 0 || allInTrashOrSpam) return;
    const next = !isStarred;
    const previous = new Map(messages.map((m) => [m.id, m.isStarred]));
    setMessages((prev) => prev.map((m) => ({ ...m, isStarred: next })));
    try {
      await backend.updateMessages(allIds, { isStarred: next });
      toast({
        message: t(next ? "reader.toast.starred" : "reader.toast.unstarred"),
        tone: "info",
      });
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) => ({
          ...m,
          isStarred: previous.get(m.id) ?? m.isStarred,
        })),
      );
      toast({ message: describeError(lang, err), tone: "error" });
    }
  }, [allIds, messages, isStarred, backend, toast, t, lang, allInTrashOrSpam]);

  const handleTogglePin = useCallback(async () => {
    if (allIds.length === 0) return;
    const next = !isPinned;
    setMessages((prev) => prev.map((m) => ({ ...m, isPinned: next })));
    try {
      await backend.updateMessages(allIds, { isPinned: next });
      toast({
        message: t(next ? "reader.toast.pinned" : "reader.toast.unpinned"),
        tone: "info",
      });
    } catch (err) {
      setMessages((prev) => prev.map((m) => ({ ...m, isPinned: !next })));
      toast({ message: describeError(lang, err), tone: "error" });
    }
  }, [allIds, isPinned, backend, toast, t, lang]);

  const handlePriority = useCallback(
    async (next: Priority) => {
      if (allIds.length === 0) return;
      const previous = new Map(messages.map((m) => [m.id, m.priority]));
      setMessages((prev) => prev.map((m) => ({ ...m, priority: next })));
      try {
        await backend.updateMessages(allIds, { priority: next });
        toast({ message: t("reader.toast.priority"), tone: "info" });
      } catch (err) {
        setMessages((prev) =>
          prev.map((m) => ({
            ...m,
            priority: previous.get(m.id) ?? m.priority,
          })),
        );
        toast({ message: describeError(lang, err), tone: "error" });
      }
    },
    [allIds, messages, backend, toast, t, lang],
  );

  const handleMarkUnread = useCallback(async () => {
    if (!latestMessage) return;
    try {
      await backend.updateMessages([latestMessage.id], { isRead: false });
      toast({ message: t("reader.toast.markedUnread"), tone: "info" });
      onBack();
    } catch (err) {
      toast({ message: describeError(lang, err), tone: "error" });
    }
  }, [latestMessage, backend, toast, t, onBack, lang]);

  const handleSnooze = useCallback(
    async (isoUntil: string) => {
      if (allIds.length === 0) return;
      const snapshot = messages.map((m) => ({
        id: m.id,
        folder: m.folder,
        snoozedUntil: m.snoozedUntil ?? null,
      }));
      try {
        await backend.updateMessages(allIds, {
          folder: "snoozed",
          snoozedUntil: isoUntil,
        });
        onRemoved();
        toast({
          message: t("reader.toast.snoozed"),
          tone: "info",
          actionLabel: t("common.undo"),
          onAction: () => {
            const groups = new Map<
              string,
              {
                folder: Message["folder"];
                snoozedUntil: string | null;
                ids: string[];
              }
            >();
            for (const s of snapshot) {
              const key = `${s.folder}\u0000${s.snoozedUntil ?? ""}`;
              const group = groups.get(key) ?? {
                folder: s.folder,
                snoozedUntil: s.snoozedUntil,
                ids: [],
              };
              group.ids.push(s.id);
              groups.set(key, group);
            }
            void Promise.all(
              Array.from(groups.values(), (group) =>
                backend.updateMessages(group.ids, {
                  folder: group.folder,
                  snoozedUntil: group.snoozedUntil,
                }),
              ),
            )
              .then(() => loadThread(true))
              .catch((err) => {
                toast({ message: describeError(lang, err), tone: "error" });
              });
          },
        });
      } catch (err) {
        toast({ message: describeError(lang, err), tone: "error" });
      }
    },
    [allIds, messages, backend, onRemoved, toast, t, lang, loadThread],
  );

  const handleToggleLabel = useCallback(
    async (labelId: string) => {
      if (allIds.length === 0) return;
      const has = threadLabelIds.has(labelId);
      try {
        await backend.updateMessages(
          allIds,
          has ? { labelIdsRemove: [labelId] } : { labelIdsAdd: [labelId] },
        );
        setMessages((prev) =>
          prev.map((m) => ({
            ...m,
            labelIds: has
              ? m.labelIds.filter((id) => id !== labelId)
              : Array.from(new Set([...m.labelIds, labelId])),
          })),
        );
        toast({ message: t("reader.toast.labelsUpdated"), tone: "info" });
      } catch (err) {
        toast({ message: describeError(lang, err), tone: "error" });
      }
    },
    [allIds, threadLabelIds, backend, toast, t, lang],
  );
  const { handleReply, handleReplyAll, handleForward, handlePrint } =
    useReplyActions({
      composer,
      mailboxId,
      subject,
      messages,
      lang,
      t,
      settings,
      allowedImages,
      toast,
    });

  return {
    handleReply,
    handleReplyAll,
    handleForward,
    moveThread,
    handleDelete,
    handleToggleStar,
    handleToggleLabel,
    handleSnooze,
    handleMarkUnread,
    handleTogglePin,
    handlePriority,
    handlePrint,
    handleCancelScheduled,
    handleConfirmDeleteForever,
  };
}
