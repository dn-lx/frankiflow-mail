// The earlier message the AI may read when writing a reply.
import { useState } from "react";
import { stripSubjectPrefixes } from "@/lib/mail/addresses";
import { quotedHtml } from "./ai-core.ts";
import { cleanHtml, htmlToText } from "./html";
import type { ComposerSnapshot } from "./types";
import type { WindowEntry } from "./types";

export function useReplyContext({
  initial,
  entry,
}: {
  initial: ComposerSnapshot;
  entry: WindowEntry;
}) {
  /** Thread the AI may use as context: the replied-to message, or the quote in a reopened reply draft. */
  const [replyContext] = useState<
    { subject: string; text: string } | undefined
  >(() => {
    if (!initial.inReplyToMessageId || typeof window === "undefined")
      return undefined;
    const m = entry.init.message;
    if (m && (entry.init.mode === "reply" || entry.init.mode === "replyAll")) {
      const text =
        m.textBody?.trim() || htmlToText(cleanHtml(m.htmlBody || ""));
      return text ? { subject: m.subject, text } : undefined;
    }
    const quote = quotedHtml(initial.html, window);
    const text = quote ? htmlToText(quote) : "";
    return text
      ? { subject: stripSubjectPrefixes(initial.subject), text }
      : undefined;
  });

  return {
    replyContext,
  };
}
