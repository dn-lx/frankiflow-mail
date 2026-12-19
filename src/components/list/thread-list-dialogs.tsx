"use client";

// The two confirmations of the list: delete selected threads forever, and empty
// Spam or Trash. Used by ThreadList.

import { useApp } from "@/components/providers/app-provider";
import { Button, Dialog } from "@/components/ui";
import "./strings";

interface DeleteForeverDialogProps {
  count: number;
  onClose: () => void;
  onConfirm: () => void;
}

export function DeleteForeverDialog({
  count,
  onClose,
  onConfirm,
}: DeleteForeverDialogProps) {
  const { t } = useApp();
  return (
    <Dialog
      open
      onClose={onClose}
      title={t("list.deleteForeverTitle")}
      description={t("list.deleteForeverText", { count })}
      size="sm"
      closeLabel={t("common.close")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="danger" icon="trash" autoFocus onClick={onConfirm}>
            {t("list.deleteForever")}
          </Button>
        </>
      }
    />
  );
}

interface EmptyFolderDialogProps {
  folder: "spam" | "trash";
  isEmptying: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function EmptyFolderDialog({
  folder,
  isEmptying,
  onClose,
  onConfirm,
}: EmptyFolderDialogProps) {
  const { t } = useApp();
  return (
    <Dialog
      open
      onClose={() => {
        if (!isEmptying) onClose();
      }}
      title={t(
        folder === "spam" ? "list.emptySpamTitle" : "list.emptyTrashTitle",
      )}
      description={t(
        folder === "spam" ? "list.emptySpamText" : "list.emptyTrashText",
      )}
      size="sm"
      closeLabel={t("common.close")}
      footer={
        <>
          <Button variant="ghost" disabled={isEmptying} onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="danger"
            icon="trash"
            loading={isEmptying}
            autoFocus
            onClick={onConfirm}
          >
            {t(folder === "spam" ? "list.emptySpam" : "list.emptyTrash")}
          </Button>
        </>
      }
    />
  );
}
