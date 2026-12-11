// Keyboard shortcuts for the open conversation.
import { useEffect } from "react";
import { primaryMoveAction } from "./reader-logic";
import "./strings";
import { isEditableTarget } from "./toolbar-layout";
import { Message } from "@/lib/backend/types";

export function useReaderShortcuts({
  latestMessage,
  handleReply,
  handleReplyAll,
  handleForward,
  isSnoozed,
  moveThread,
  handleDelete,
  allInTrashOrSpam,
  handleToggleStar,
}: {
  latestMessage: Message;
  handleReply: (msg: Message) => void;
  handleReplyAll: (msg: Message) => void;
  handleForward: (msg: Message) => void;
  isSnoozed: boolean;
  moveThread: (
    targetFolder:
      | "snoozed"
      | "inbox"
      | "sent"
      | "drafts"
      | "scheduled"
      | "archive"
      | "spam"
      | "trash",
    toastKey: string,
    folderLabel?: string | undefined,
  ) => Promise<void>;
  handleDelete: () => void;
  allInTrashOrSpam: boolean;
  handleToggleStar: () => Promise<void>;
}) {
  // Reader keyboard shortcuts: r, a, f, e, #, s
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;
      if (
        document.querySelector(
          'dialog[open], [role="menu"], [role="dialog"][aria-modal="true"]',
        )
      )
        return;
      if (
        e.target instanceof Element &&
        e.target.closest("#mail-list, #mail-sidebar")
      )
        return;
      if (!latestMessage) return;

      switch (e.key) {
        case "r":
          e.preventDefault();
          handleReply(latestMessage);
          break;
        case "a":
          e.preventDefault();
          handleReplyAll(latestMessage);
          break;
        case "f":
          e.preventDefault();
          handleForward(latestMessage);
          break;
        case "e": {
          // Same action as the primary toolbar button (Move to Inbox in Snoozed).
          e.preventDefault();
          const primary = primaryMoveAction(isSnoozed);
          void moveThread(primary.folder, primary.toastKey);
          break;
        }
        case "#":
          e.preventDefault();
          handleDelete();
          break;
        case "s":
          if (allInTrashOrSpam) break;
          e.preventDefault();
          void handleToggleStar();
          break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    latestMessage,
    handleReply,
    handleReplyAll,
    handleForward,
    moveThread,
    handleDelete,
    handleToggleStar,
    allInTrashOrSpam,
    isSnoozed,
  ]);
}
