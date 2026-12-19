"use client";

// The formatting toolbar above the text box, with arrow-key navigation between
// its buttons. Used by RichEditor.

import { useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "../ui/icon";
import { TOOLS, type ToolButton } from "./editor-tools";
import styles from "./rich-editor.module.css";

interface EditorToolbarProps {
  active: Record<string, boolean>;
  /** The text box has focus: shows the accent line. */
  focused: boolean;
  onRunTool: (tool: ToolButton) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const isMac = () =>
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Inline SVG for "clear formatting" (a T with a slash); decorative, the button has a label. */
function ClearFormatIcon() {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 5h12M11 5l-3 14M4 4l16 16" />
    </svg>
  );
}

export function EditorToolbar({
  active,
  focused,
  onRunTool,
  t,
}: EditorToolbarProps) {
  const [focusIndex, setFocusIndex] = useState(0);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const mod = isMac() ? "⌘" : "Strg+";

  const onToolbarKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = TOOLS.length;
    let next = -1;
    if (e.key === "ArrowRight") next = (focusIndex + 1) % n;
    else if (e.key === "ArrowLeft") next = (focusIndex - 1 + n) % n;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    if (next < 0) return;
    e.preventDefault();
    setFocusIndex(next);
    toolbarRef.current
      ?.querySelectorAll<HTMLButtonElement>("button")
      [next]?.focus();
  };

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label={t("composer.toolbar")}
      className={[styles.toolbar, focused && styles.toolbarFocused]
        .filter(Boolean)
        .join(" ")}
      onKeyDown={onToolbarKeyDown}
    >
      {TOOLS.map((tool, i) => {
        const name = t(tool.labelKey);
        const tip = tool.shortcut ? `${name} (${mod}${tool.shortcut})` : name;
        const pressable = tool.command || tool.id === "quote";
        return (
          <button
            key={tool.id}
            type="button"
            className={styles.toolButton}
            tabIndex={i === focusIndex ? 0 : -1}
            aria-label={name}
            title={tip}
            aria-pressed={pressable ? !!active[tool.id] : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onFocus={() => setFocusIndex(i)}
            onClick={() => onRunTool(tool)}
          >
            {tool.icon ? (
              <Icon name={tool.icon} size={18} />
            ) : (
              <ClearFormatIcon />
            )}
          </button>
        );
      })}
    </div>
  );
}
