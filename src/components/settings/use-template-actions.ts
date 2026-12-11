// Creating, editing and deleting mail templates.
import { type FormEvent } from "react";
import type { Template } from "@/lib/backend/types";
import { sanitizeEditorHtml } from "./sanitize";
import "./strings";
import type { Dispatch, SetStateAction } from "react";
import type { TranslateVars } from "../../lib/i18n";
import type { MailBackend } from "../../lib/backend/types";
import type { ToastApi } from "../ui/toast";

export function useTemplateActions({
  setEditingTemplateId,
  setTplName,
  setTplSubject,
  setTplHtml,
  setTplDirty,
  setTplError,
  tplName,
  t,
  setSavingTemplate,
  tplHtml,
  backend,
  editingTemplateId,
  tplSubject,
  setTemplates,
  toast,
  deleteTarget,
  setDeletingTemplate,
  setDeleteTarget,
}: {
  setEditingTemplateId: Dispatch<SetStateAction<string | null>>;
  setTplName: Dispatch<SetStateAction<string>>;
  setTplSubject: Dispatch<SetStateAction<string>>;
  setTplHtml: Dispatch<SetStateAction<string>>;
  setTplDirty: Dispatch<SetStateAction<boolean>>;
  setTplError: Dispatch<SetStateAction<string | null>>;
  tplName: string;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  setSavingTemplate: Dispatch<SetStateAction<boolean>>;
  tplHtml: string;
  backend: MailBackend;
  editingTemplateId: string | null;
  tplSubject: string;
  setTemplates: Dispatch<SetStateAction<Template[]>>;
  toast: ToastApi;
  deleteTarget: Template | null;
  setDeletingTemplate: Dispatch<SetStateAction<boolean>>;
  setDeleteTarget: Dispatch<SetStateAction<Template | null>>;
}) {
  const handleStartNewTemplate = () => {
    setEditingTemplateId("new");
    setTplName("");
    setTplSubject("");
    setTplHtml("<p></p>");
    setTplDirty(false);
    setTplError(null);
  };

  const handleStartEditTemplate = (tpl: Template) => {
    setEditingTemplateId(tpl.id);
    setTplName(tpl.name);
    setTplSubject(tpl.subject);
    setTplHtml(tpl.html);
    setTplDirty(false);
    setTplError(null);
  };

  const handleCancelTemplateForm = () => {
    setEditingTemplateId(null);
    setTplDirty(false);
    setTplError(null);
  };

  const handleSaveTemplate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanName = tplName.trim();
    if (!cleanName) {
      setTplError(t("settings.templates.validationError"));
      return;
    }
    setSavingTemplate(true);
    setTplError(null);
    try {
      const cleanHtml = sanitizeEditorHtml(tplHtml);
      const saved = await backend.saveTemplate({
        id:
          editingTemplateId === "new" || !editingTemplateId
            ? ""
            : editingTemplateId,
        name: cleanName,
        subject: tplSubject.trim(),
        html: cleanHtml,
      });
      setTemplates((prev) => {
        const exists = prev.some((item) => item.id === saved.id);
        return exists
          ? prev.map((item) => (item.id === saved.id ? saved : item))
          : [...prev, saved];
      });
      setEditingTemplateId(null);
      setTplDirty(false);
      toast({
        message: t("settings.templates.savedToast", { name: saved.name }),
        tone: "success",
      });
    } catch {
      toast({ message: t("common.error"), tone: "error" });
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleConfirmDeleteTemplate = async () => {
    if (!deleteTarget) return;
    setDeletingTemplate(true);
    try {
      await backend.deleteTemplate(deleteTarget.id);
      setTemplates((prev) =>
        prev.filter((item) => item.id !== deleteTarget.id),
      );
      if (editingTemplateId === deleteTarget.id) {
        setEditingTemplateId(null);
        setTplDirty(false);
      }
      setDeleteTarget(null);
      toast({ message: t("settings.templates.deletedToast"), tone: "success" });
    } catch {
      toast({ message: t("common.error"), tone: "error" });
    } finally {
      setDeletingTemplate(false);
    }
  };

  return {
    handleStartNewTemplate,
    handleSaveTemplate,
    handleCancelTemplateForm,
    handleStartEditTemplate,
    handleConfirmDeleteTemplate,
  };
}
