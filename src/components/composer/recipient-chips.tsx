"use client";

// The addresses of a recipient field as small chips that can be edited or removed.
// Used by RecipientInput.

import { emailProblem, formatAddress } from "@/lib/mail/addresses";
import { Icon } from "../ui/icon";
import type { Recipient } from "./types";
import styles from "./recipient-input.module.css";

interface RecipientChipsProps {
  /** Name of the field (To, Cc, Bcc) for the accessible list label. */
  label: string;
  value: Recipient[];
  /** Id of the hint that describes a chip with an invalid address. */
  invalidHintId: string;
  onEdit: (chip: Recipient) => void;
  onRemove: (id: string) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export function RecipientChips({
  label,
  value,
  invalidHintId,
  onEdit,
  onRemove,
  t,
}: RecipientChipsProps) {
  return (
    <ul
      role="list"
      className={styles.chips}
      aria-label={t("composer.recipient.listLabel", { field: label })}
    >
      {value.map((r) => {
        const problem = emailProblem(r.address);
        const shown = r.name ? r.name : r.address;
        return (
          <li
            key={r.id}
            className={[styles.chip, problem && styles.chipInvalid]
              .filter(Boolean)
              .join(" ")}
          >
            <button
              type="button"
              className={styles.chipLabel}
              title={
                problem
                  ? `${t("composer.recipient.invalidShort")}: ${t(`composer.email.${problem}`, { address: r.address })}`
                  : formatAddress(r)
              }
              aria-label={
                problem
                  ? t("composer.recipient.editInvalid", { address: r.address })
                  : t("composer.recipient.edit", { address: formatAddress(r) })
              }
              aria-describedby={problem ? invalidHintId : undefined}
              onClick={() => onEdit(r)}
            >
              {problem && <Icon name="alert" size={16} />}
              <span className={styles.chipText}>{shown}</span>
            </button>
            <button
              type="button"
              className={styles.chipRemove}
              aria-label={t("composer.recipient.remove", {
                address: r.address,
              })}
              title={t("composer.recipient.remove", { address: r.address })}
              onClick={() => onRemove(r.id)}
            >
              <Icon name="x" size={14} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
