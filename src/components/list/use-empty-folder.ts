"use client";

// "Empty Spam" / "Empty Trash": the confirmation state and deleting every message
// in the folder, across all pages. Used by ThreadList.

import { useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { useToast } from "@/components/ui";
import type { Folder, ThreadSummary } from "@/lib/backend/types";
import { describeError } from "@/lib/i18n";
import type { ThreadListData } from "./use-thread-list";
import "./strings";

interface Options {
  folder: Folder;
  data: ThreadListData;
  onSelectionChange: (next: Set<string>) => void;
}

export function useEmptyFolder({ folder, data, onSelectionChange }: Options) {
  const { backend, t, lang } = useApp();
  const toast = useToast();
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [isEmptying, setEmptying] = useState(false);

  const listAllThreads = async (): Promise<ThreadSummary[]> => {
    const all: ThreadSummary[] = [];
    let before: string | undefined;
    for (;;) {
      const res = await backend.listThreads({
        mailboxId: data.query.mailboxId,
        folder,
        limit: 200,
        before,
      });
      all.push(...res.threads);
      if (!res.nextBefore || res.threads.length === 0) return all;
      before = res.nextBefore;
    }
  };

  const emptyCurrentFolder = async () => {
    if (folder !== "spam" && folder !== "trash") return;
    setEmptying(true);
    try {
      const allThreads = await listAllThreads();
      const msgs = (
        await Promise.all(allThreads.map((th) => backend.getThread(th.id)))
      ).flat();
      const targetIds = msgs
        .filter((m) => m.folder === folder)
        .map((m) => m.id);
      if (targetIds.length > 0) await backend.deleteForever(targetIds);
      setConfirmEmpty(false);
      onSelectionChange(new Set());
      toast({
        tone: "success",
        message: t(
          folder === "spam"
            ? "list.done.emptiedSpam"
            : "list.done.emptiedTrash",
        ),
      });
      await data.refresh().catch(() => undefined);
    } catch (err) {
      toast({
        tone: "error",
        message: t("list.actionFailed", { error: describeError(lang, err) }),
      });
    } finally {
      setEmptying(false);
    }
  };

  return { confirmEmpty, setConfirmEmpty, isEmptying, emptyCurrentFolder };
}
