"use client";

// Pasting into the text box: cleaned HTML or text, small images inline, other
// files as attachments. Used by RichEditor.

import { useRef, type ClipboardEvent, type RefObject } from "react";
import { cleanPastedHtml, escapeHtml, textToHtml } from "./html";
import { INLINE_IMAGE_LIMIT, type InlineStats } from "./limits.ts";

interface UseEditorPasteOptions {
  onFiles: (files: File[]) => void;
  canPaste?: (files: File[], images: File[], pending: InlineStats) => boolean;
  rememberSelection: () => void;
  insertHtml: (html: string) => void;
  changed: () => void;
}

interface EditorPaste {
  /** Images being read from a paste, not in the body yet. */
  pendingReads: RefObject<InlineStats>;
  onPaste: (e: ClipboardEvent<HTMLDivElement>) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("read"));
    reader.readAsDataURL(file);
  });
}

function isInlineImage(file: File): boolean {
  return (
    file.type.startsWith("image/") &&
    file.size <= INLINE_IMAGE_LIMIT &&
    /png|jpe?g|gif|webp/i.test(file.type)
  );
}

export function useEditorPaste({
  onFiles,
  canPaste,
  rememberSelection,
  insertHtml,
  changed,
}: UseEditorPasteOptions): EditorPaste {
  const pendingReads = useRef<InlineStats>({ count: 0, bytes: 0, largest: 0 });

  const inlineImages = (images: File[]) => {
    rememberSelection();
    const bytes = images.reduce((sum, f) => sum + f.size, 0);
    const pending = pendingReads.current;
    pendingReads.current = {
      count: pending.count + images.length,
      bytes: pending.bytes + bytes,
      largest: Math.max(pending.largest ?? 0, ...images.map((f) => f.size)),
    };
    void Promise.all(images.map(readFileAsDataUrl))
      .then((urls) => {
        const imgs = urls
          .filter((u) => u.startsWith("data:image/"))
          .map((u) => `<img src="${escapeHtml(u)}" alt="">`)
          .join("");
        if (imgs) insertHtml(cleanPastedHtml(imgs));
      })
      .catch(() => undefined)
      .finally(() => {
        const now = pendingReads.current;
        const count = Math.max(0, now.count - images.length);
        pendingReads.current = {
          count,
          bytes: Math.max(0, now.bytes - bytes),
          largest: count ? now.largest : 0,
        };
      });
  };

  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const dt = e.clipboardData;
    const html = dt.getData("text/html");
    const text = dt.getData("text/plain");
    const files = Array.from(dt.files ?? []);
    e.preventDefault();
    if (!html && !text && files.length) {
      const small = files.filter(isInlineImage);
      const rest = files.filter((f) => !small.includes(f));
      // One decision for the whole paste, before anything is attached or inserted.
      if (canPaste && !canPaste(rest, small, { ...pendingReads.current }))
        return;
      if (rest.length) onFiles(rest);
      if (small.length) inlineImages(small);
      return;
    }
    // Rich HTML that is stripped to nothing falls back to the plain text.
    const clean = (html ? cleanPastedHtml(html) : "") || textToHtml(text);
    if (!clean) return;
    document.execCommand("insertHTML", false, clean);
    changed();
  };

  return { pendingReads, onPaste };
}
