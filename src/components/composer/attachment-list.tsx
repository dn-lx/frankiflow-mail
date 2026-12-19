"use client";

// The files attached to the message.
import { Icon } from "../ui/icon";
import { IconButton } from "../ui/icon-button";
import type { ComposeAttachment } from "./types";
import styles from "./composer-attachments.module.css";
import { formatSize } from "./composer-helpers";
import type { TranslateVars, Lang } from "../../lib/i18n";

export function AttachmentList({
  t,
  attachments,
  lang,
  removeAttachment,
}: {
  t: (key: string, vars?: TranslateVars | undefined) => string;
  attachments: ComposeAttachment[];
  lang: Lang;
  removeAttachment: (id: string) => void;
}) {
  return (
    <ul
      role="list"
      className={styles.attachments}
      aria-label={t("composer.attach.list")}
    >
      {attachments.map((a) => (
        <li key={a.id} className={styles.attachment}>
          <Icon name="paperclip" size={16} />
          <span className={styles.attachmentName} title={a.filename}>
            {a.filename}
          </span>
          <span className={styles.attachmentSize}>
            {formatSize(a.size, lang)}
          </span>
          <IconButton
            icon="x"
            size="sm"
            label={t("composer.attach.remove", { name: a.filename })}
            onClick={() => removeAttachment(a.id)}
          />
        </li>
      ))}
    </ul>
  );
}
