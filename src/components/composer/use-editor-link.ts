"use client";

// State of the link dialog, and applying its result to the text box once the
// dialog has closed. Used by RichEditor; drawn by link-dialog.tsx.

import { useEffect, useRef, useState, type RefObject } from "react";
import { escapeHtml, normalizeLink } from "./html";
import type { EditorSelection } from "./use-editor-selection";

interface UseEditorLinkOptions {
  editorRef: RefObject<HTMLDivElement | null>;
  selection: EditorSelection;
  exec: (command: string, value?: string) => void;
  insertHtml: (html: string) => void;
  changed: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export interface EditorLink {
  isOpen: boolean;
  isEditing: boolean;
  needsText: boolean;
  url: string;
  text: string;
  error: string;
  open: () => void;
  changeUrl: (url: string) => void;
  changeText: (text: string) => void;
  submit: () => void;
  remove: () => void;
  cancel: () => void;
}

type PendingLink =
  { kind: "apply"; url: string; text: string } | { kind: "remove" };

export function useEditorLink({
  editorRef,
  selection,
  exec,
  insertHtml,
  changed,
  t,
}: UseEditorLinkOptions): EditorLink {
  const { lastRange, insideEditor } = selection;
  const [isOpen, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [isEditing, setEditing] = useState(false);
  const [needsText, setNeedsText] = useState(false);
  const linkAnchor = useRef<HTMLAnchorElement | null>(null);
  const pendingLink = useRef<PendingLink | null>(null);

  const enclosingAnchor = (): HTMLAnchorElement | null => {
    const range = lastRange.current;
    let n: Node | null = range ? range.startContainer : null;
    while (n && n !== editorRef.current) {
      if (n instanceof HTMLAnchorElement) return n;
      n = n.parentNode;
    }
    return null;
  };

  const open = () => {
    const anchor = enclosingAnchor();
    linkAnchor.current = anchor;
    const range = lastRange.current;
    const selected =
      range && insideEditor(range.startContainer) ? range.toString() : "";
    setEditing(!!anchor);
    setUrl(anchor ? (anchor.getAttribute("href") ?? "") : "");
    setText(anchor ? (anchor.textContent ?? "") : selected);
    setNeedsText(!anchor && !selected.trim());
    setError("");
    setOpen(true);
  };

  const changeUrl = (next: string) => {
    setUrl(next);
    setError("");
  };

  const submit = () => {
    const normalized = normalizeLink(url);
    if (!normalized) {
      setError(t("composer.link.invalid"));
      return;
    }
    pendingLink.current = { kind: "apply", url: normalized, text: text.trim() };
    setOpen(false);
  };

  const remove = () => {
    pendingLink.current = { kind: "remove" };
    setOpen(false);
  };

  const cancel = () => {
    pendingLink.current = null;
    setOpen(false);
  };

  // Apply after the modal is closed (the editor is inert while it is open).
  useEffect(() => {
    if (isOpen) return;
    const pending = pendingLink.current;
    if (!pending) return;
    pendingLink.current = null;
    const anchor = linkAnchor.current;
    linkAnchor.current = null;
    if (pending.kind === "remove") {
      if (anchor && anchor.isConnected) {
        const parent = anchor.parentNode;
        while (anchor.firstChild)
          parent?.insertBefore(anchor.firstChild, anchor);
        anchor.remove();
        changed();
      }
      return;
    }
    if (anchor && anchor.isConnected) {
      anchor.setAttribute("href", pending.url);
      if (pending.text && pending.text !== anchor.textContent)
        anchor.textContent = pending.text;
      changed();
      return;
    }
    const range = lastRange.current;
    const hasSelection =
      !!range && !range.collapsed && insideEditor(range.startContainer);
    if (hasSelection) {
      exec("createLink", pending.url);
    } else {
      const label = pending.text || pending.url.replace(/^mailto:/, "");
      insertHtml(
        `<a href="${escapeHtml(pending.url)}">${escapeHtml(label)}</a>&nbsp;`,
      );
    }
  }, [isOpen]);

  return {
    isOpen,
    isEditing,
    needsText,
    url,
    text,
    error,
    open,
    changeUrl,
    changeText: setText,
    submit,
    remove,
    cancel,
  };
}
