"use client";

// The dialog to add, change or remove a link. Used by RichEditor.

import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { TextField } from "../ui/text-field";
import type { EditorLink } from "./use-editor-link";
import styles from "./composer-dialogs.module.css";

interface LinkDialogProps {
  link: EditorLink;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export function LinkDialog({ link, t }: LinkDialogProps) {
  return (
    <Dialog
      open={link.isOpen}
      onClose={link.cancel}
      title={
        link.isEditing ? t("composer.link.editTitle") : t("composer.link.title")
      }
      closeLabel={t("common.close")}
      size="sm"
      footer={
        <>
          {link.isEditing && (
            <Button variant="ghost" onClick={link.remove}>
              {t("composer.link.remove")}
            </Button>
          )}
          <Button onClick={link.cancel}>{t("common.cancel")}</Button>
          <Button variant="primary" onClick={link.submit}>
            {t("composer.link.apply")}
          </Button>
        </>
      }
    >
      <form
        className={styles.dialogForm}
        onSubmit={(e) => {
          e.preventDefault();
          link.submit();
        }}
      >
        <TextField
          label={t("composer.link.url")}
          value={link.url}
          onChange={(e) => link.changeUrl(e.target.value)}
          placeholder="https://"
          inputMode="url"
          autoFocus
          error={link.error || undefined}
        />
        {(link.needsText || link.isEditing) && (
          <TextField
            label={t("composer.link.text")}
            value={link.text}
            onChange={(e) => link.changeText(e.target.value)}
          />
        )}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialog>
  );
}
