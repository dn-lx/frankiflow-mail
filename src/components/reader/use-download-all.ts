"use client";

// Downloads every attachment of one message, one after the other. The hook lives in
// MessageView so the busy state survives collapsing the message.

import { useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { useToast } from "@/components/ui";
import type { Message } from "@/lib/backend/types";
import { describeError } from "@/lib/i18n";
import { triggerDownload } from "./attachment-files";

const DOWNLOAD_ALL_DELAY_MS = 150;

export function useDownloadAll(message: Message): {
  downloadingAll: boolean;
  downloadAll: () => Promise<void>;
} {
  const { backend, lang } = useApp();
  const toast = useToast();
  const [downloadingAll, setDownloadingAll] = useState(false);

  const downloadAll = async () => {
    if (downloadingAll) return;
    setDownloadingAll(true);
    try {
      for (const [index, attachment] of message.attachments.entries()) {
        // Browsers drop rapid back-to-back downloads; space them out a little.
        if (index > 0)
          await new Promise((resolve) =>
            setTimeout(resolve, DOWNLOAD_ALL_DELAY_MS),
          );
        const url = await backend.attachmentUrl(attachment);
        triggerDownload(url, attachment.filename);
      }
    } catch (err) {
      toast({ message: describeError(lang, err), tone: "error" });
    } finally {
      setDownloadingAll(false);
    }
  };

  return { downloadingAll, downloadAll };
}
