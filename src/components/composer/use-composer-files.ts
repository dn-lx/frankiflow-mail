// Attaching, pasting and dropping files, with the size limits.
import { type DragEvent } from "react";
import {
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_INLINE_TOTAL_BYTES,
  MAX_TOTAL_BYTES,
  checkBatchLimits,
  inlineImageStats,
  type InlineStats,
  type LimitProblem,
} from "./limits.ts";
import { type RichEditorHandle } from "./rich-editor";
import type { ComposeAttachment, Recipient } from "./types";
import { formatSize } from "./composer-helpers";

// Numbers the attachments added in this browser tab, so each has a unique id.
let attachmentCounter = 0;
import type { TranslateVars, Lang } from "../../lib/i18n";
import type { RefObject, Dispatch, SetStateAction } from "react";

export function useComposerFiles({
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
}: {
  t: (key: string, vars?: TranslateVars | undefined) => string;
  lang: Lang;
  currentHtml: () => string;
  editor: RefObject<RichEditorHandle | null>;
  stateRef: RefObject<{
    mailboxId: string;
    to: Recipient[];
    cc: Recipient[];
    bcc: Recipient[];
    showCc: boolean;
    showBcc: boolean;
    subject: string;
    attachments: ComposeAttachment[];
  }>;
  setAttachError: Dispatch<SetStateAction<string>>;
  setAttachments: Dispatch<SetStateAction<ComposeAttachment[]>>;
  markChanged: () => void;
  dragging: boolean;
  setDragging: Dispatch<SetStateAction<boolean>>;
}) {
  /* ----- attachments ----- */

  const limitMessage = (problem: NonNullable<LimitProblem>): string => {
    if (problem.kind === "file")
      return t("composer.limit.file", {
        name: problem.name,
        max: formatSize(MAX_FILE_BYTES, lang),
      });
    if (problem.kind === "inlineFile")
      return t("composer.limit.inlineFile", {
        max: formatSize(MAX_FILE_BYTES, lang),
        size: formatSize(problem.bytes, lang),
      });
    if (problem.kind === "inlineTotal")
      return t("composer.limit.inlineTotal", {
        max: formatSize(MAX_INLINE_TOTAL_BYTES, lang),
        size: formatSize(problem.bytes, lang),
      });
    if (problem.kind === "count")
      return t("composer.limit.count", {
        max: MAX_FILES,
        count: problem.count,
      });
    return t("composer.limit.total", {
      max: formatSize(MAX_TOTAL_BYTES, lang),
      size: formatSize(problem.bytes, lang),
    });
  };

  /** Images in the text plus images of a paste that are still being read (both are sent as attachments). */
  const inlineNow = (): InlineStats => {
    const body = inlineImageStats(currentHtml());
    const pending = editor.current?.pendingInline() ?? {
      count: 0,
      bytes: 0,
      largest: 0,
    };
    return {
      count: body.count + pending.count,
      bytes: body.bytes + pending.bytes,
      largest: Math.max(body.largest ?? 0, pending.largest ?? 0),
    };
  };

  /**
   * A paste is accepted or rejected as a whole: its files and the images to inline must fit next to
   * the attachments (read from the ref, which addFiles updates synchronously), the images in the
   * text and the images of earlier pastes that are still being read.
   */
  const canPaste = (
    files: File[],
    images: File[],
    pending: InlineStats,
  ): boolean => {
    const body = inlineImageStats(currentHtml());
    const inline = {
      count: body.count + pending.count,
      bytes: body.bytes + pending.bytes,
      largest: Math.max(body.largest ?? 0, pending.largest ?? 0),
    };
    const named = (list: File[]) =>
      list.map((f) => ({ filename: f.name || "image", size: f.size }));
    const problem = checkBatchLimits(
      stateRef.current.attachments,
      inline,
      named(files),
      named(images),
    );
    if (!problem) return true;
    setAttachError(
      t("composer.limit.pasteRejected", { reason: limitMessage(problem) }),
    );
    return false;
  };

  const addFiles = (files: File[]) => {
    if (!files.length) return;
    const current = stateRef.current.attachments;
    const inline = inlineNow();
    let total = current.reduce((sum, a) => sum + a.size, 0) + inline.bytes;
    let count = current.length + inline.count;
    const accepted: ComposeAttachment[] = [];
    const errors: string[] = [];
    for (const f of files) {
      if (f.size > MAX_FILE_BYTES) {
        errors.push(
          t("composer.attach.fileTooBig", {
            name: f.name,
            max: formatSize(MAX_FILE_BYTES, lang),
          }),
        );
      } else if (count >= MAX_FILES) {
        errors.push(
          t("composer.attach.tooMany", { name: f.name, max: MAX_FILES }),
        );
      } else if (total + f.size > MAX_TOTAL_BYTES) {
        errors.push(
          t("composer.attach.totalTooBig", {
            name: f.name,
            max: formatSize(MAX_TOTAL_BYTES, lang),
          }),
        );
      } else {
        attachmentCounter += 1;
        accepted.push({
          id: `att-${attachmentCounter}`,
          filename: f.name || "file",
          contentType: f.type || "application/octet-stream",
          size: f.size,
          data: f,
        });
        total += f.size;
        count += 1;
      }
    }
    setAttachError(errors.join(" "));
    if (accepted.length) {
      const next = [...current, ...accepted];
      stateRef.current = { ...stateRef.current, attachments: next };
      setAttachments(next);
      markChanged();
    }
  };

  const removeAttachment = (id: string) => {
    const next = stateRef.current.attachments.filter((a) => a.id !== id);
    stateRef.current = { ...stateRef.current, attachments: next };
    setAttachments(next);
    setAttachError("");
    markChanged();
  };

  const onDragOver = (e: DragEvent<HTMLElement>) => {
    if (!Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (!dragging) setDragging(true);
  };
  const onDragLeave = (e: DragEvent<HTMLElement>) => {
    const next = e.relatedTarget as Node | null;
    if (!next || !e.currentTarget.contains(next)) setDragging(false);
  };
  const onDrop = (e: DragEvent<HTMLElement>) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    setDragging(false);
    addFiles(Array.from(e.dataTransfer.files));
  };

  return {
    inlineNow,
    limitMessage,
    onDragOver,
    onDragLeave,
    onDrop,
    addFiles,
    canPaste,
    removeAttachment,
  };
}
