"use client";

// A small formatted-text box for editing signatures and templates. Used by
// SettingsView. The writing window has a separate, larger editor.

import {
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useApp } from "@/components/providers/app-provider";
import { Button, IconButton } from "@/components/ui";
import type { IconName } from "@/components/ui/icon";
import buttonStyles from "@/components/ui/button.module.css";
import { SAFE_LINK_RE, sanitizeEditorHtml } from "./sanitize";
import "./strings";
import styles from "./settings-view.module.css";

export { sanitizeEditorHtml };

type FormatCommand =
  | "bold"
  | "italic"
  | "underline"
  | "insertUnorderedList"
  | "insertOrderedList"
  | "quote"
  | "removeFormat";

const INLINE_TOOLS: { cmd: FormatCommand; icon: IconName; labelKey: string }[] =
  [
    { cmd: "bold", icon: "bold", labelKey: "settings.editor.bold" },
    { cmd: "italic", icon: "italic", labelKey: "settings.editor.italic" },
    {
      cmd: "underline",
      icon: "underline",
      labelKey: "settings.editor.underline",
    },
    {
      cmd: "insertUnorderedList",
      icon: "list",
      labelKey: "settings.editor.bulleted",
    },
    {
      cmd: "insertOrderedList",
      icon: "list-ordered",
      labelKey: "settings.editor.numbered",
    },
  ];

/**
 * Replaces the children of an element with sanitized DOM nodes without using dangerouslySetInnerHTML.
 */
function populateEditorDom(el: HTMLDivElement, html: string): string {
  const clean = sanitizeEditorHtml(html);
  const doc = new DOMParser().parseFromString(clean, "text/html");
  const nodes = Array.from(doc.body.childNodes);
  el.replaceChildren(...nodes);
  return sanitizeEditorHtml(el.innerHTML);
}

export interface RichEditorProps {
  label: string;
  /** Key signifying which item is loaded (e.g. mailboxId or templateId). When this key changes, the DOM is reset to `value`. */
  contextKey: string;
  value: string;
  onChange: (nextHtml: string) => void;
  disabled?: boolean;
}

export function RichEditor({
  label,
  contextKey,
  value,
  onChange,
  disabled = false,
}: RichEditorProps) {
  const { t } = useApp();
  const labelId = useId();
  const editorRef = useRef<HTMLDivElement | null>(null);
  const loadedContextRef = useRef<string>("");
  const lastEmittedRef = useRef<string>(value);
  const savedRangeRef = useRef<Range | null>(null);

  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("https://");
  const [linkError, setLinkError] = useState<string | null>(null);

  // Sync initial value or when contextKey changes (e.g. switching mailbox or template)
  // without resetting the DOM while the user is typing.
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (
      loadedContextRef.current !== contextKey ||
      (value !== lastEmittedRef.current && document.activeElement !== el)
    ) {
      const normalized = populateEditorDom(el, value);
      loadedContextRef.current = contextKey;
      lastEmittedRef.current = normalized;
    }
  }, [contextKey, value]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const sanitized = sanitizeEditorHtml(el.innerHTML);
    if (sanitized === lastEmittedRef.current) return;
    lastEmittedRef.current = sanitized;
    onChange(sanitized);
  };

  const saveSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (editorRef.current?.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const restoreSelection = () => {
    const range = savedRangeRef.current;
    if (!range) return;
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(range);
  };

  const applyFormat = (cmd: FormatCommand) => {
    const el = editorRef.current;
    if (!el || disabled) return;
    el.focus();
    restoreSelection();
    try {
      document.execCommand("styleWithCSS", false, "false");
    } catch {
      /* not supported */
    }
    try {
      if (cmd === "quote") {
        const anchor = window.getSelection()?.anchorNode ?? null;
        const node = anchor instanceof Element ? anchor : anchor?.parentElement;
        const quote = node?.closest("blockquote");
        const inQuote = !!quote && el.contains(quote);
        document.execCommand(
          "formatBlock",
          false,
          inQuote ? "<p>" : "<blockquote>",
        );
      } else {
        document.execCommand(cmd, false);
      }
    } catch {
      /* fallback if execCommand is unsupported */
    }
    saveSelection();
    emitChange();
  };

  /** Sets the size of the selected text (or of what is typed next) as inline CSS. */
  const applyFontSize = (size: string) => {
    const el = editorRef.current;
    if (!el || disabled || !size) return;
    el.focus();
    restoreSelection();
    try {
      document.execCommand("styleWithCSS", false, "true");
      document.execCommand("fontSize", false, size);
      document.execCommand("styleWithCSS", false, "false");
    } catch {
      /* not supported */
    }
    saveSelection();
    emitChange();
  };

  const keepSelection = (e: ReactMouseEvent) => {
    e.preventDefault();
    saveSelection();
  };

  const handleOpenLinkBar = () => {
    saveSelection();
    setLinkError(null);
    setLinkUrl("https://");
    setLinkOpen((prev) => !prev);
  };

  const handleInsertLink = () => {
    const trimmed = linkUrl.trim();
    if (!SAFE_LINK_RE.test(trimmed)) {
      setLinkError(t("settings.editor.linkInvalid"));
      return;
    }
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    restoreSelection();

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      const anchor = document.createElement("a");
      anchor.href = trimmed;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      if (range.collapsed) {
        anchor.textContent = trimmed;
        range.insertNode(anchor);
      } else {
        const contents = range.extractContents();
        anchor.appendChild(contents);
        range.insertNode(anchor);
      }
    } else {
      const anchor = document.createElement("a");
      anchor.href = trimmed;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.textContent = trimmed;
      el.appendChild(anchor);
    }

    setLinkOpen(false);
    setLinkError(null);
    emitChange();
  };

  return (
    <div className={styles.editorWrapper}>
      <span id={labelId} className={styles.editorLabel}>
        {label}
      </span>

      <div className={styles.editorBox}>
        <div className={styles.editorToolbar} role="toolbar" aria-label={label}>
          {INLINE_TOOLS.map((tool) => (
            <IconButton
              key={tool.cmd}
              icon={tool.icon}
              label={t(tool.labelKey)}
              size="sm"
              className={styles.toolbarBtn}
              disabled={disabled}
              onMouseDown={keepSelection}
              onClick={() => applyFormat(tool.cmd)}
            />
          ))}
          <select
            className={styles.toolbarSelect}
            aria-label={t("settings.editor.fontSize")}
            title={t("settings.editor.fontSize")}
            value=""
            disabled={disabled}
            onMouseDown={saveSelection}
            onChange={(e) => applyFontSize(e.target.value)}
          >
            <option value="" disabled>
              {t("settings.editor.fontSize")}
            </option>
            <option value="2">{t("settings.editor.sizeSmall")}</option>
            <option value="3">{t("settings.editor.sizeNormal")}</option>
            <option value="4">{t("settings.editor.sizeLarge")}</option>
            <option value="5">{t("settings.editor.sizeXLarge")}</option>
          </select>
          <IconButton
            icon="link"
            label={t("settings.editor.link")}
            size="sm"
            className={styles.toolbarBtn}
            pressed={linkOpen}
            disabled={disabled}
            onMouseDown={keepSelection}
            onClick={handleOpenLinkBar}
          />
          <IconButton
            icon="quote"
            label={t("settings.editor.quote")}
            size="sm"
            className={styles.toolbarBtn}
            disabled={disabled}
            onMouseDown={keepSelection}
            onClick={() => applyFormat("quote")}
          />
          <button
            type="button"
            className={[
              buttonStyles.button,
              buttonStyles.iconButton,
              buttonStyles.ghost,
              buttonStyles.sm,
              styles.toolbarBtn,
            ].join(" ")}
            data-variant="ghost"
            aria-label={t("settings.editor.clear")}
            title={t("settings.editor.clear")}
            disabled={disabled}
            onMouseDown={keepSelection}
            onClick={() => applyFormat("removeFormat")}
          >
            <svg
              width={16}
              height={16}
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
          </button>
        </div>

        {linkOpen && (
          <div className={styles.linkBar}>
            <input
              type="url"
              className={styles.linkInput}
              aria-label={t("settings.editor.linkUrlLabel")}
              placeholder={t("settings.editor.linkUrlPlaceholder")}
              value={linkUrl}
              onChange={(e) => {
                setLinkUrl(e.target.value);
                if (linkError) setLinkError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleInsertLink();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setLinkOpen(false);
                }
              }}
            />
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleInsertLink}
            >
              {t("settings.editor.linkInsert")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setLinkOpen(false)}
            >
              {t("common.cancel")}
            </Button>
            {linkError && (
              <span className={styles.linkError} role="alert">
                {linkError}
              </span>
            )}
          </div>
        )}

        <div
          ref={editorRef}
          className={styles.editorSurface}
          contentEditable={!disabled}
          role="textbox"
          aria-multiline="true"
          aria-labelledby={labelId}
          suppressContentEditableWarning
          onInput={emitChange}
          onKeyUp={saveSelection}
          onMouseUp={saveSelection}
          onBlur={() => {
            saveSelection();
            emitChange();
          }}
        />
      </div>
    </div>
  );
}
