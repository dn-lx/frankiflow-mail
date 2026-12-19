"use client";

// The drop-down list of suggested contacts under a recipient field.
// Used by RecipientInput.

import type { Contact } from "@/lib/backend/types";
import styles from "./recipient-input.module.css";

interface RecipientSuggestionsProps {
  id: string;
  label: string;
  open: boolean;
  suggestions: Contact[];
  active: number;
  onChoose: (contact: Contact) => void;
  onHover: (index: number) => void;
}

export function RecipientSuggestions({
  id,
  label,
  open,
  suggestions,
  active,
  onChoose,
  onHover,
}: RecipientSuggestionsProps) {
  return (
    <ul
      id={id}
      role="listbox"
      aria-label={label}
      className={styles.listbox}
      hidden={!open}
    >
      {open &&
        suggestions.map((c, i) => (
          <li
            key={c.address}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            className={[styles.option, i === active && styles.optionActive]
              .filter(Boolean)
              .join(" ")}
            onMouseDown={(e) => {
              e.preventDefault();
              onChoose(c);
            }}
            onMouseMove={() => onHover(i)}
          >
            {c.name ? (
              <span className={styles.optionName}>{c.name}</span>
            ) : null}
            <span className={styles.optionAddress}>{c.address}</span>
          </li>
        ))}
    </ul>
  );
}
