"use client";

// The To, Cc and Bcc fields: typed addresses become small chips, and known contacts
// are suggested. Used by composer-fields.tsx.

import {
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import type { Contact, MailBackend } from "@/lib/backend/types";
import {
  emailProblem,
  parseAddressList,
  preferTypedAddress,
  splitAddressText,
} from "@/lib/mail/addresses";
import { RecipientChips } from "./recipient-chips";
import { RecipientSuggestions } from "./recipient-suggestions";
import type { Recipient } from "./types";
import { useContactSuggestions } from "./use-contact-suggestions";
import { useRecipientChips } from "./use-recipient-chips";
import fieldStyles from "./composer-fields.module.css";
import styles from "./recipient-input.module.css";

export interface RecipientInputHandle {
  /** Turns any typed text into chips and returns the resulting list. */
  commit(): Recipient[];
  focus(): void;
}

export interface RecipientInputProps {
  label: string;
  value: Recipient[];
  onChange: (next: Recipient[]) => void;
  backend: MailBackend;
  t: (key: string, vars?: Record<string, string | number>) => string;
  handleRef?: Ref<RecipientInputHandle>;
  /** Extra controls at the end of the row (Cc / Bcc links). */
  trailing?: ReactNode;
  /** Shown while there are no chips and nothing is typed. */
  placeholder?: string;
}

function hasOpenQuoteOrAngle(text: string): boolean {
  const quotes = (text.match(/"/g) ?? []).length;
  if (quotes % 2 === 1) return true;
  return text.lastIndexOf("<") > text.lastIndexOf(">");
}

export function RecipientInput({
  label,
  value,
  onChange,
  backend,
  t,
  handleRef,
  trailing,
  placeholder,
}: RecipientInputProps) {
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const valueRef = useRef(value);
  valueRef.current = value;
  const textRef = useRef(text);
  textRef.current = text;
  const focused = useRef(false);
  const baseId = useId();
  const inputId = `${baseId}-input`;
  const listId = `${baseId}-list`;
  const errorId = `${baseId}-error`;
  const labelId = `${baseId}-label`;
  const invalidHintId = `${baseId}-invalid`;

  const {
    suggestions,
    open,
    setOpen,
    active,
    setActive,
    navigated,
    closeList,
  } = useContactSuggestions({ text, backend, valueRef, focused });

  const {
    announcement,
    addParsed,
    commitText,
    addContact,
    choose,
    remove,
    edit,
  } = useRecipientChips({
    valueRef,
    textRef,
    inputRef,
    setText,
    onChange,
    closeList,
    t,
  });

  useImperativeHandle(
    handleRef,
    () => ({
      commit: () =>
        textRef.current.trim() ? commitText(textRef.current) : valueRef.current,
      focus: () => inputRef.current?.focus(),
    }),
    [commitText],
  );

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    navigated.current = false;
    if (/[,;\n]/.test(v) && !hasOpenQuoteOrAngle(v)) {
      const endsWithSep = /[,;\n]\s*$/.test(v);
      const parts = splitAddressText(v);
      if (endsWithSep || parts.length > 1) {
        const rest = endsWithSep ? "" : parts[parts.length - 1];
        const head = endsWithSep ? parts : parts.slice(0, -1);
        addParsed(parseAddressList(head.join(",")));
        setText(rest);
        textRef.current = rest;
        return;
      }
    }
    setText(v);
    textRef.current = v;
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text");
    if (!pasted || !(/[,;\n]/.test(pasted) || pasted.includes("@"))) return;
    e.preventDefault();
    // Replace the current selection (or insert at the caret) instead of appending.
    const current = textRef.current;
    const input = inputRef.current;
    const start = input?.selectionStart ?? current.length;
    const end = input?.selectionEnd ?? start;
    commitText(`${current.slice(0, start)}${pasted}${current.slice(end)}`);
  };

  /** The highlighted suggestion, unless the typed text already is (or looks like) an address. */
  const pickSuggestion = (): Contact | undefined => {
    if (!open || active < 0) return undefined;
    if (preferTypedAddress(textRef.current, navigated.current))
      return undefined;
    return suggestions[active];
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const count = suggestions.length;
    switch (e.key) {
      case "ArrowDown":
        if (!count) return;
        e.preventDefault();
        navigated.current = true;
        setOpen(true);
        setActive((a) => (a + 1) % count);
        return;
      case "ArrowUp":
        if (!count) return;
        e.preventDefault();
        navigated.current = true;
        setOpen(true);
        setActive((a) => (a <= 0 ? count - 1 : a - 1));
        return;
      case "Enter": {
        if (e.ctrlKey || e.metaKey) {
          // Send shortcut: commit first, then let it bubble to the window.
          if (textRef.current.trim()) commitText(textRef.current);
          return;
        }
        e.preventDefault();
        const pick = pickSuggestion();
        if (pick) choose(pick);
        else if (textRef.current.trim()) commitText(textRef.current);
        return;
      }
      case "Tab": {
        const pick = pickSuggestion();
        if (pick) {
          addContact(pick);
        } else if (textRef.current.trim()) {
          commitText(textRef.current);
        }
        return;
      }
      case "Escape":
        if (open) {
          e.preventDefault();
          e.stopPropagation();
          closeList();
        }
        return;
      case "Backspace":
        if (textRef.current === "" && valueRef.current.length) {
          e.preventDefault();
          const last = valueRef.current[valueRef.current.length - 1];
          remove(last.id);
        }
        return;
      default:
    }
  };

  const invalid = value.filter((r) => emailProblem(r.address) !== null);
  const activeId = open && active >= 0 ? `${listId}-${active}` : undefined;

  return (
    <div className={fieldStyles.recipientRow}>
      <div
        className={fieldStyles.fieldRow}
        role="group"
        aria-labelledby={labelId}
      >
        <label
          id={labelId}
          htmlFor={inputId}
          className={fieldStyles.fieldLabel}
        >
          {label}
        </label>
        <div
          className={styles.chipArea}
          onClick={(e) =>
            e.target === e.currentTarget && inputRef.current?.focus()
          }
        >
          {value.length > 0 && (
            <RecipientChips
              label={label}
              value={value}
              invalidHintId={invalidHintId}
              onEdit={edit}
              onRemove={remove}
              t={t}
            />
          )}
          <input
            ref={inputRef}
            id={inputId}
            className={fieldStyles.chipInput}
            type="text"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={activeId}
            aria-describedby={invalid.length ? errorId : undefined}
            aria-invalid={invalid.length ? true : undefined}
            value={text}
            placeholder={value.length ? undefined : placeholder}
            onChange={onInputChange}
            onPaste={onPaste}
            onKeyDown={onKeyDown}
            onFocus={() => {
              focused.current = true;
            }}
            onBlur={() => {
              focused.current = false;
              if (textRef.current.trim()) commitText(textRef.current);
              else closeList();
            }}
          />
        </div>
        {trailing}
        <RecipientSuggestions
          id={listId}
          label={t("composer.recipient.suggestions")}
          open={open}
          suggestions={suggestions}
          active={active}
          onChoose={choose}
          onHover={setActive}
        />
      </div>
      {invalid.length > 0 && (
        <p id={errorId} className={styles.fieldError}>
          {invalid
            .map((r) =>
              t(`composer.email.${emailProblem(r.address) ?? "invalid"}`, {
                address: r.address,
              }),
            )
            .join(" ")}
        </p>
      )}
      {invalid.length > 0 && (
        <span id={invalidHintId} className="sr-only">
          {t("composer.recipient.invalidShort")}
        </span>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
