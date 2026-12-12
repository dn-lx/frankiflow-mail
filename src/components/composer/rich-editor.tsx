"use client";

// The text box of the writing window, with bold, lists, links and pasted images.
// Used by ComposerWindow. (Settings has its own, smaller editor.)

import {
  useImperativeHandle,
  useRef,
  type KeyboardEvent,
  type Ref,
} from "react";
import { EditorToolbar } from "./editor-toolbar";
import { SHORTCUT_COMMANDS, type ToolButton } from "./editor-tools";
import { signatureInner } from "./html";
import type { InlineStats } from "./limits.ts";
import { LinkDialog } from "./link-dialog";
import { useEditorFocus } from "./use-editor-focus";
import { useEditorLink } from "./use-editor-link";
import { useEditorPaste } from "./use-editor-paste";
import { useEditorSelection } from "./use-editor-selection";
import { useOwnArea } from "./use-own-area";
import styles from "./rich-editor.module.css";

export interface RichEditorHandle {
  getHtml(): string;
  /** Replaces the content of the signature block (if any). */
  setSignature(signatureHtml: string | undefined): void;
  /** Inserts HTML at the last caret position (or at the top). */
  insertHtml(html: string): void;
  /** Focuses the editor with the caret in the user's own text, above signature and quote. */
  focusStart(): void;
  /** Replaces the whole content (already sanitized HTML). Does not call onInput. */
  setHtml(html: string): void;
  /** Pasted images that are still being read and will be inlined shortly (count and bytes). */
  pendingInline(): InlineStats;
}

export interface RichEditorProps {
  initialHtml: string;
  label: string;
  /** Shown in the empty first paragraph above the signature. */
  placeholder: string;
  onInput: () => void;
  /** Image files pasted that are too big to inline, or other pasted files. */
  onFiles: (files: File[]) => void;
  /**
   * Asked once per paste with every pasted file: `files` become attachments, `images` are inlined
   * (they count toward the attachment limits too), `pending` are images of earlier pastes that are
   * still being read. False rejects the whole paste: nothing is attached or inserted.
   */
  canPaste?: (files: File[], images: File[], pending: InlineStats) => boolean;
  t: (key: string, vars?: Record<string, string | number>) => string;
  handleRef?: Ref<RichEditorHandle>;
}

export function RichEditor({
  initialHtml,
  label,
  placeholder,
  onInput,
  onFiles,
  canPaste,
  t,
  handleRef,
}: RichEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;
  const selection = useEditorSelection(editorRef);
  const {
    lastRange,
    active,
    updateActive,
    rememberSelection,
    focusProgrammatically,
    restoreSelection,
  } = selection;
  const ownArea = useOwnArea({
    editorRef,
    lastRange,
    initialHtml,
    placeholder,
  });
  const { syncOwnArea, placeCaretInOwnArea } = ownArea;
  const { focused, focusHandlers } = useEditorFocus(
    editorRef,
    selection,
    ownArea,
  );

  const changed = () => {
    syncOwnArea();
    onInputRef.current();
    updateActive();
  };

  const exec = (command: string, value?: string) => {
    restoreSelection();
    try {
      document.execCommand("styleWithCSS", false, "false");
    } catch {
      /* not supported */
    }
    document.execCommand(command, false, value);
    changed();
  };

  const insertHtml = (html: string) => {
    restoreSelection();
    document.execCommand("insertHTML", false, html);
    changed();
  };

  const link = useEditorLink({
    editorRef,
    selection,
    exec,
    insertHtml,
    changed,
    t,
  });
  const { pendingReads, onPaste } = useEditorPaste({
    onFiles,
    canPaste,
    rememberSelection,
    insertHtml,
    changed,
  });

  useImperativeHandle(
    handleRef,
    () => ({
      // The placeholder attribute is display-only; keep it out of saved HTML.
      getHtml: () =>
        (editorRef.current?.innerHTML ?? "").replace(
          /\sdata-ff-placeholder="[^"]*"/g,
          "",
        ),
      pendingInline: () => ({ ...pendingReads.current }),
      setSignature: (signatureHtml) => {
        const block = editorRef.current?.querySelector("[data-ff-signature]");
        if (block) block.innerHTML = signatureInner(signatureHtml);
        syncOwnArea();
      },
      insertHtml,
      focusStart: () => {
        const el = editorRef.current;
        if (!el) return;
        focusProgrammatically(el);
        placeCaretInOwnArea();
        const sel = document.getSelection();
        const node = sel && sel.rangeCount ? sel.anchorNode : null;
        const block = node instanceof Element ? node : node?.parentElement;
        block?.scrollIntoView?.({ block: "nearest" });
      },
      setHtml: (html) => {
        const el = editorRef.current;
        if (!el) return;
        el.innerHTML = html || "<p><br></p>";
        lastRange.current = null;
        syncOwnArea(true);
      },
    }),
    [],
  );

  const toggleQuote = () => {
    restoreSelection();
    const inQuote = !!active.quote;
    document.execCommand(
      "formatBlock",
      false,
      inQuote ? "<p>" : "<blockquote>",
    );
    changed();
  };

  const runTool = (tool: ToolButton) => {
    if (tool.command) exec(tool.command);
    else if (tool.id === "link") link.open();
    else if (tool.id === "quote") toggleQuote();
    else if (tool.id === "clear") exec("removeFormat");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const modKey = e.ctrlKey || e.metaKey;
    if (!modKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const command = SHORTCUT_COMMANDS[k];
    if (command) {
      e.preventDefault();
      exec(command);
    } else if (k === "k") {
      e.preventDefault();
      e.stopPropagation();
      rememberSelection();
      link.open();
    }
  };

  return (
    <div className={styles.editorWrap}>
      <EditorToolbar
        active={active}
        focused={focused}
        onRunTool={runTool}
        t={t}
      />
      <div
        ref={editorRef}
        className={styles.editor}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        aria-placeholder={placeholder}
        spellCheck
        onInput={changed}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        {...focusHandlers}
      />
      <LinkDialog link={link} t={t} />
    </div>
  );
}
