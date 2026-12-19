"use client";

// Keeps an own-text paragraph above signature and quote, with the placeholder and
// the caret in it; also sets the initial content. Used by RichEditor.

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type RefObject,
} from "react";
import {
  inOwnArea,
  isBlank,
  ownNodes,
  PLACEHOLDER_ATTR,
} from "./rich-editor-dom";

interface UseOwnAreaOptions {
  editorRef: RefObject<HTMLDivElement | null>;
  lastRange: RefObject<Range | null>;
  initialHtml: string;
  placeholder: string;
}

export interface OwnArea {
  syncOwnArea: (create?: boolean) => Node[];
  placeCaretInOwnArea: () => void;
  selectionInOwnArea: () => boolean;
}

export function useOwnArea({
  editorRef,
  lastRange,
  initialHtml,
  placeholder,
}: UseOwnAreaOptions): OwnArea {
  const placeholderRef = useRef(placeholder);
  placeholderRef.current = placeholder;

  /**
   * Makes sure there is an own-text block above signature / quote (creates an empty
   * paragraph when needed) and shows the placeholder on it while it is empty.
   */
  const syncOwnArea = useCallback((create = false): Node[] => {
    const el = editorRef.current;
    if (!el) return [];
    let own = ownNodes(el).filter(
      (n) =>
        n.nodeType === Node.ELEMENT_NODE || (n.textContent ?? "").trim() !== "",
    );
    if (!own.length) {
      // Only add a paragraph when asked (open / focus), never while the user is editing.
      if (!create) return own;
      const p = document.createElement("p");
      p.appendChild(document.createElement("br"));
      el.insertBefore(p, el.firstChild);
      own = [p];
    }
    const empty = own.every(isBlank);
    const first = own[0];
    el.querySelectorAll(`[${PLACEHOLDER_ATTR}]`).forEach((n) => {
      if (!empty || n !== first) n.removeAttribute(PLACEHOLDER_ATTR);
    });
    if (empty && first instanceof HTMLElement)
      first.setAttribute(PLACEHOLDER_ATTR, placeholderRef.current);
    return own;
  }, []);

  /** Puts the caret at the end of the user's own text (start of the empty first paragraph). */
  const placeCaretInOwnArea = useCallback(() => {
    const el = editorRef.current;
    const sel =
      typeof document !== "undefined" ? document.getSelection() : null;
    if (!el || !sel) return;
    const own = syncOwnArea(true);
    // Empty: the first paragraph (where the placeholder is); otherwise after the last own text.
    const target = own.every(isBlank) ? own[0] : own[own.length - 1];
    if (!target) return;
    const r = document.createRange();
    if (target.nodeType === Node.TEXT_NODE) {
      r.setStart(target, (target.textContent ?? "").length);
    } else if (target.nodeName === "BR") {
      r.setStartBefore(target);
    } else if (target.nodeName === "HR" || target.nodeName === "IMG") {
      r.setStartAfter(target);
    } else if (isBlank(target)) {
      r.setStart(target, 0);
    } else {
      r.selectNodeContents(target);
      r.collapse(false);
    }
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
    lastRange.current = r.cloneRange();
  }, [syncOwnArea]);

  const selectionInOwnArea = (): boolean => {
    const el = editorRef.current;
    const sel = document.getSelection();
    return !!el && !!sel && sel.rangeCount > 0 && inOwnArea(el, sel.anchorNode);
  };

  // Initial content only; afterwards the DOM is the source of truth.
  useLayoutEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.innerHTML = initialHtml || "<p><br></p>";
    syncOwnArea(true);
  }, []);

  // Language switch: update the placeholder text in place.
  useEffect(() => {
    syncOwnArea();
  }, [placeholder, syncOwnArea]);

  return { syncOwnArea, placeCaretInOwnArea, selectionInOwnArea };
}
