"use client";

// The heading above the conversation list and the browser tab title with the
// inbox unread count. Used by AppShell.

import { useEffect } from "react";
import { useApp } from "@/components/providers/app-provider";
import type { Label, Mailbox } from "@/lib/backend/types";
import type { MailView } from "./view";

interface Options {
  view: MailView;
  labels: Label[];
  mailboxes: Mailbox[] | null;
  mailboxId?: string;
  isPhone: boolean;
  inboxUnread: number;
}

export function useShellTitles({
  view,
  labels,
  mailboxes,
  mailboxId,
  isPhone,
  inboxUnread,
}: Options): {
  listTitle: string;
  listSubtitle: string | undefined;
} {
  const { t } = useApp();
  const labelName = view.labelId
    ? labels.find((l) => l.id === view.labelId)?.name
    : undefined;
  const folderName = labelName ?? t(`folder.${view.folder}`);
  let baseTitle = folderName;
  if (view.search)
    baseTitle = isPhone
      ? t("shell.search")
      : `${t("shell.search")} · ${folderName}`;
  const listTitle = view.filter
    ? `${baseTitle} · ${t(`list.filter.${view.filter}`)}`
    : baseTitle;

  const activeMailbox = mailboxId
    ? mailboxes?.find((m) => m.id === mailboxId)
    : undefined;
  const activeMailboxText = activeMailbox
    ? t("shell.activeMailbox", { mailbox: activeMailbox.address })
    : "";
  let listSubtitle = activeMailboxText || undefined;
  // On phones the search title hides the folder, so it moves to the second line.
  if (view.search && isPhone)
    listSubtitle = activeMailboxText
      ? `${folderName} · ${activeMailboxText}`
      : folderName;

  const docTitle =
    inboxUnread > 0
      ? t("shell.titleUnread", { count: inboxUnread, folder: folderName })
      : t("shell.title", { folder: folderName });
  useEffect(() => {
    // Next re-applies the static metadata title after client navigations and hydration,
    // which can land after this effect. Re-assert ours whenever <head> or <title> changes.
    const apply = () => {
      if (document.title !== docTitle) document.title = docTitle;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [docTitle]);

  return { listTitle, listSubtitle };
}
