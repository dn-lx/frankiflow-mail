"use client";

// The files attached to the message.
import { Icon } from "../ui/icon";
import { IconButton } from "../ui/icon-button";
import type { ComposeAttachment } from "./types";
import styles from "./composer-attachments.module.css";
import { formatSize } from "./composer-helpers";
import { linkedFileIndexes } from "./limits.ts";
import type { TranslateVars, Lang } from "../../lib/i18n";

export function AttachmentList({
  t,
  attachments,
  lang,
  removeAttachment,
  inlineBytes = 0,
}: {
  t: (key: string, vars?: TranslateVars | undefined) => string;
  attachments: ComposeAttachment[];
  lang: Lang;
  removeAttachment: (id: string) => void;
  /** Decoded size of the images in the text: they use up room in the mail too. */
  inlineBytes?: number;
}) {
  // Files too large for the mail itself go out as download links: say so before sending.
  const linked = new Set(
    linkedFileIndexes(attachments, { bytes: inlineBytes }).map(
      (index) => attachments[index].id,
    ),
  );
  const linkedNames = attachments
    .filter((a) => linked.has(a.id))
    .map((a) => a.filename)
    .join(", ");
  return (
    <>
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
            {linked.has(a.id) && (
              <span className={styles.attachmentLink}>
                {t("composer.attach.linkTag")}
              </span>
            )}
            <IconButton
              icon="x"
              size="sm"
              label={t("composer.attach.remove", { name: a.filename })}
              onClick={() => removeAttachment(a.id)}
            />
          </li>
        ))}
      </ul>
      {linked.size > 0 && (
        <p role="status" className={styles.linkNotice}>
          {t("composer.attach.linkWarning", { names: linkedNames })}
        </p>
      )}
    </>
  );
}
