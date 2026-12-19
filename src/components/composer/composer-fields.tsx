"use client";

// The From, To, Cc, Bcc and Subject fields.
import { Select } from "../ui/select";
import { RecipientInput, type RecipientInputHandle } from "./recipient-input";
import type { Recipient } from "./types";
import styles from "./composer-fields.module.css";
import type { TranslateVars } from "../../lib/i18n";
import type { Mailbox, MailBackend } from "../../lib/backend/types";
import type { RefObject, JSX } from "react";

export function ComposerFields({
  fromId,
  t,
  mailboxId,
  changeFrom,
  sendable,
  to,
  changeTo,
  backend,
  toHandle,
  showCc,
  showBcc,
  ccLinks,
  cc,
  changeCc,
  ccHandle,
  bcc,
  changeBcc,
  bccHandle,
  subjectId,
  subject,
  changeSubject,
}: {
  fromId: string;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  mailboxId: string;
  changeFrom: (id: string) => void;
  sendable: Mailbox[];
  to: Recipient[];
  changeTo: (next: Recipient[]) => void;
  backend: MailBackend;
  toHandle: RefObject<RecipientInputHandle | null>;
  showCc: boolean;
  showBcc: boolean;
  ccLinks: JSX.Element;
  cc: Recipient[];
  changeCc: (next: Recipient[]) => void;
  ccHandle: RefObject<RecipientInputHandle | null>;
  bcc: Recipient[];
  changeBcc: (next: Recipient[]) => void;
  bccHandle: RefObject<RecipientInputHandle | null>;
  subjectId: string;
  subject: string;
  changeSubject: (next: string) => void;
}) {
  return (
    <div className={styles.fields}>
      <div className={styles.fieldRow}>
        <label htmlFor={fromId} className={styles.fieldLabel}>
          {t("composer.from")}
        </label>
        <div className={styles.fromWrap}>
          <Select
            id={fromId}
            label={t("composer.from")}
            hideLabel
            value={mailboxId}
            onChange={(e) => changeFrom(e.target.value)}
            options={sendable.map((m) => ({
              value: m.id,
              label: m.displayName
                ? `${m.displayName} <${m.address}>`
                : m.address,
            }))}
          />
        </div>
      </div>
      <RecipientInput
        label={t("composer.to")}
        value={to}
        onChange={changeTo}
        backend={backend}
        t={t}
        handleRef={toHandle}
        trailing={showCc && showBcc ? undefined : ccLinks}
        placeholder={t("composer.toPlaceholder")}
      />
      {showCc && (
        <RecipientInput
          label="Cc"
          value={cc}
          onChange={changeCc}
          backend={backend}
          t={t}
          handleRef={ccHandle}
        />
      )}
      {showBcc && (
        <RecipientInput
          label="Bcc"
          value={bcc}
          onChange={changeBcc}
          backend={backend}
          t={t}
          handleRef={bccHandle}
        />
      )}
      <div className={styles.fieldRow}>
        <label htmlFor={subjectId} className={styles.fieldLabel}>
          {t("composer.subject")}
        </label>
        <input
          id={subjectId}
          className={styles.subjectInput}
          type="text"
          placeholder={t("composer.subjectPlaceholder")}
          value={subject}
          maxLength={998}
          onChange={(e) => changeSubject(e.target.value)}
        />
      </div>
    </div>
  );
}
