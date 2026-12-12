"use client";

// Changing the chips of a recipient field: add, edit, remove, and turning typed text
// into chips. Used by RecipientInput.

import { useCallback, useState, type RefObject } from "react";
import type { Contact } from "@/lib/backend/types";
import {
  formatAddress,
  parseAddressList,
  type ParsedAddress,
} from "@/lib/mail/addresses";
import { newRecipientId } from "./recipients.ts";
import type { Recipient } from "./types";

interface UseRecipientChipsOptions {
  valueRef: RefObject<Recipient[]>;
  textRef: RefObject<string>;
  inputRef: RefObject<HTMLInputElement | null>;
  setText: (text: string) => void;
  onChange: (next: Recipient[]) => void;
  closeList: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export function useRecipientChips({
  valueRef,
  textRef,
  inputRef,
  setText,
  onChange,
  closeList,
  t,
}: UseRecipientChipsOptions): {
  announcement: string;
  addParsed: (parsed: ParsedAddress[]) => Recipient[];
  commitText: (raw: string) => Recipient[];
  addContact: (contact: Contact) => void;
  choose: (contact: Contact) => void;
  remove: (id: string) => void;
  edit: (chip: Recipient) => void;
} {
  /** Read by screen readers after a chip was removed. */
  const [announcement, setAnnouncement] = useState("");

  const addParsed = useCallback(
    (parsed: ParsedAddress[]): Recipient[] => {
      const base = valueRef.current;
      const keys = new Set(base.map((r) => r.address.toLowerCase()));
      const next = [...base];
      for (const p of parsed) {
        const key = p.address.toLowerCase();
        if (!p.address || keys.has(key)) continue;
        keys.add(key);
        next.push({ id: newRecipientId(), address: p.address, name: p.name });
      }
      if (next.length !== base.length) {
        valueRef.current = next;
        onChange(next);
      }
      return next;
    },
    [onChange],
  );

  const commitText = useCallback(
    (raw: string): Recipient[] => {
      setText("");
      textRef.current = "";
      closeList();
      const parsed = parseAddressList(raw);
      if (!parsed.length) return valueRef.current;
      return addParsed(parsed);
    },
    [addParsed, closeList],
  );

  const addContact = (contact: Contact) => {
    setText("");
    textRef.current = "";
    closeList();
    addParsed([
      { name: contact.name, address: contact.address, raw: contact.address },
    ]);
  };

  const choose = (contact: Contact) => {
    addContact(contact);
    inputRef.current?.focus();
  };

  const remove = (id: string, refocus = true) => {
    const chip = valueRef.current.find((r) => r.id === id);
    const next = valueRef.current.filter((r) => r.id !== id);
    valueRef.current = next;
    onChange(next);
    if (chip)
      setAnnouncement(
        t("composer.recipient.removed", { address: chip.address }),
      );
    if (refocus) inputRef.current?.focus();
  };

  const edit = (chip: Recipient) => {
    const pending = textRef.current.trim();
    if (pending) commitText(pending);
    const next = valueRef.current.filter((r) => r.id !== chip.id);
    valueRef.current = next;
    onChange(next);
    const formatted = formatAddress(chip);
    setText(formatted);
    textRef.current = formatted;
    window.requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(formatted.length, formatted.length);
    });
  };

  return {
    announcement,
    addParsed,
    commitText,
    addContact,
    choose,
    remove,
    edit,
  };
}
