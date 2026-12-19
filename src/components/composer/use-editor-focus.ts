"use client";

// Where the caret goes when the user enters the text box by mouse or keyboard:
// into their own text, not into signature or quote. Used by RichEditor.

import { useRef, useState, type MouseEvent, type RefObject } from "react";
import type { EditorSelection } from "./use-editor-selection";
import type { OwnArea } from "./use-own-area";

interface EditorFocus {
  focused: boolean;
  focusHandlers: {
    onPointerDown: () => void;
    onClick: (e: MouseEvent<HTMLDivElement>) => void;
    onFocus: () => void;
    onBlur: () => void;
  };
}

export function useEditorFocus(
  editorRef: RefObject<HTMLDivElement | null>,
  selection: EditorSelection,
  ownArea: OwnArea,
): EditorFocus {
  const [focused, setFocused] = useState(false);
  /** A pointer press started while the editor was not focused yet. */
  const pointerEntry = useRef(false);
  const pointerDown = useRef(false);

  const onPointerDown = () => {
    pointerDown.current = true;
    pointerEntry.current = document.activeElement !== editorRef.current;
  };

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const entering = pointerEntry.current;
    pointerEntry.current = false;
    pointerDown.current = false;
    const sel = document.getSelection();
    if (sel && sel.rangeCount && !sel.isCollapsed) return; // the user selected text
    // Clicking the empty area below the content, or entering the body by clicking
    // signature / quote: start in the user's own text instead.
    if (
      e.target === e.currentTarget ||
      (entering && !ownArea.selectionInOwnArea())
    ) {
      ownArea.placeCaretInOwnArea();
    }
  };

  const onFocus = () => {
    setFocused(true);
    if (selection.programmaticFocus.current || pointerDown.current) return;
    // Keyboard focus (Tab): the browser may restore an old caret; move it to the own text.
    window.requestAnimationFrame(() => {
      if (document.activeElement !== editorRef.current) return;
      const sel = document.getSelection();
      if (sel && sel.rangeCount && !sel.isCollapsed) return; // keep a deliberate selection
      if (!ownArea.selectionInOwnArea()) ownArea.placeCaretInOwnArea();
    });
  };

  const onBlur = () => {
    setFocused(false);
    pointerDown.current = false;
    const sel = document.getSelection();
    if (sel && sel.rangeCount && selection.insideEditor(sel.anchorNode)) {
      selection.lastRange.current = sel.getRangeAt(0).cloneRange();
    }
  };

  return {
    focused,
    focusHandlers: { onPointerDown, onClick, onFocus, onBlur },
  };
}
