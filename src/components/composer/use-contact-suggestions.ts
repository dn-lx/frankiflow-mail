"use client";

// Contact suggestions for what is typed in a recipient field, and which one is
// highlighted. Used by RecipientInput.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import type { Contact, MailBackend } from "@/lib/backend/types";
import type { Recipient } from "./types";

interface UseContactSuggestionsOptions {
  text: string;
  backend: MailBackend;
  /** Chips already in the field: those contacts are not suggested again. */
  valueRef: RefObject<Recipient[]>;
  /** The list only opens while the input has focus. */
  focused: RefObject<boolean>;
}

export interface ContactSuggestions {
  suggestions: Contact[];
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  active: number;
  setActive: Dispatch<SetStateAction<number>>;
  /** The user moved through the suggestions with the arrow keys since the last edit. */
  navigated: RefObject<boolean>;
  closeList: () => void;
}

export function useContactSuggestions({
  text,
  backend,
  valueRef,
  focused,
}: UseContactSuggestionsOptions): ContactSuggestions {
  const [suggestions, setSuggestions] = useState<Contact[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const navigated = useRef(false);
  const seq = useRef(0);

  const closeList = useCallback(() => {
    seq.current += 1;
    navigated.current = false;
    setOpen(false);
    setActive(-1);
    setSuggestions([]);
  }, []);

  // Debounced; stale responses are ignored.
  useEffect(() => {
    const q = text.trim();
    if (!q || /[,;]/.test(q)) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    const my = ++seq.current;
    const timer = window.setTimeout(() => {
      backend
        .suggestContacts(q)
        .then((list) => {
          if (my !== seq.current) return;
          const have = new Set(
            valueRef.current.map((r) => r.address.toLowerCase()),
          );
          const filtered = list
            .filter((c) => !have.has(c.address.toLowerCase()))
            .slice(0, 8);
          setSuggestions(filtered);
          setOpen(filtered.length > 0 && focused.current);
          setActive(filtered.length > 0 && !q.includes("@") ? 0 : -1);
        })
        .catch(() => {
          if (my !== seq.current) return;
          setSuggestions([]);
          setOpen(false);
        });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [text, backend]);

  return {
    suggestions,
    open,
    setOpen,
    active,
    setActive,
    navigated,
    closeList,
  };
}
