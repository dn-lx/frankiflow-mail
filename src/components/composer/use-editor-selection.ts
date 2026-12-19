"use client";

// Remembers the caret of the text box, so toolbar and dialogs can return to it,
// and tracks which formats are active there. Used by RichEditor.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { TOOLS } from "./editor-tools";

export interface EditorSelection {
  lastRange: RefObject<Range | null>;
  /** Focus that comes from our own code (toolbar commands), not from the user entering the body. */
  programmaticFocus: RefObject<boolean>;
  /** Pressed state per tool id. */
  active: Record<string, boolean>;
  insideEditor: (node: Node | null) => boolean;
  updateActive: () => void;
  rememberSelection: () => void;
  focusProgrammatically: (el: HTMLElement) => void;
  restoreSelection: () => void;
}

export function useEditorSelection(
  editorRef: RefObject<HTMLDivElement | null>,
): EditorSelection {
  const lastRange = useRef<Range | null>(null);
  const [active, setActive] = useState<Record<string, boolean>>({});
  const programmaticFocus = useRef(false);

  const insideEditor = (node: Node | null) =>
    !!node && !!editorRef.current && editorRef.current.contains(node);

  const updateActive = useCallback(() => {
    if (typeof document === "undefined") return;
    const sel = document.getSelection();
    if (!sel || !insideEditor(sel.anchorNode)) return;
    const next: Record<string, boolean> = {};
    for (const tool of TOOLS) {
      if (!tool.command) continue;
      try {
        next[tool.id] = document.queryCommandState(tool.command);
      } catch {
        next[tool.id] = false;
      }
    }
    let n: Node | null = sel.anchorNode;
    while (n && n !== editorRef.current) {
      if (n instanceof HTMLElement && n.tagName === "BLOCKQUOTE")
        next.quote = true;
      if (n instanceof HTMLElement && n.tagName === "A") next.link = true;
      n = n.parentNode;
    }
    setActive((prev) => {
      const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
      for (const k of keys) if (!!prev[k] !== !!next[k]) return next;
      return prev;
    });
  }, []);

  useEffect(() => {
    const onSelection = () => {
      const sel = document.getSelection();
      if (sel && sel.rangeCount && insideEditor(sel.anchorNode)) {
        lastRange.current = sel.getRangeAt(0).cloneRange();
        updateActive();
      }
    };
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
  }, [updateActive]);

  const rememberSelection = () => {
    const sel = document.getSelection();
    if (sel && sel.rangeCount)
      lastRange.current = sel.getRangeAt(0).cloneRange();
  };

  const focusProgrammatically = (el: HTMLElement) => {
    programmaticFocus.current = true;
    try {
      el.focus({ preventScroll: true });
    } finally {
      programmaticFocus.current = false;
    }
  };

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    if (document.activeElement !== el) focusProgrammatically(el);
    const sel = document.getSelection();
    if (!sel) return;
    const range = lastRange.current;
    if (range && insideEditor(range.startContainer)) {
      sel.removeAllRanges();
      sel.addRange(range);
    } else if (!sel.rangeCount || !insideEditor(sel.anchorNode)) {
      const r = document.createRange();
      r.setStart(el, 0);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    }
  };

  return {
    lastRange,
    programmaticFocus,
    active,
    insideEditor,
    updateActive,
    rememberSelection,
    focusProgrammatically,
    restoreSelection,
  };
}
