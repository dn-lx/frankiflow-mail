// Saving instant settings and signatures.
import { type MouseEvent } from "react";
import type { Settings, Signature } from "@/lib/backend/types";
import { translate } from "@/lib/i18n";
import { sanitizeEditorHtml } from "./sanitize";
import "./strings";
import { type SignatureDraft } from "./sections";
import type { Dispatch, SetStateAction, RefObject } from "react";
import type { Lang, TranslateVars } from "../../lib/i18n";
import type { SetSettingsOptions } from "../providers/app-provider";
import type { ToastApi } from "../ui/toast";
import type { MailBackend } from "../../lib/backend/types";

export function useSignatureActions({
  hasUnsavedChanges,
  setPendingExit,
  setLeaveDialogOpen,
  lang,
  setSettings,
  toast,
  setSavedFlash,
  savedTimer,
  selectedMailboxId,
  sigDrafts,
  setSigDrafts,
  setSavingSignature,
  backend,
  t,
}: {
  hasUnsavedChanges: boolean;
  setPendingExit: Dispatch<
    SetStateAction<
      | { type: "href"; href: string }
      | { type: "signout" }
      | { type: "back" }
      | null
    >
  >;
  setLeaveDialogOpen: Dispatch<SetStateAction<boolean>>;
  lang: Lang;
  setSettings: (
    patch: Partial<Settings>,
    options?: SetSettingsOptions | undefined,
  ) => Promise<boolean>;
  toast: ToastApi;
  setSavedFlash: Dispatch<SetStateAction<boolean>>;
  savedTimer: RefObject<number | undefined>;
  selectedMailboxId: string;
  sigDrafts: Record<string, SignatureDraft>;
  setSigDrafts: Dispatch<SetStateAction<Record<string, SignatureDraft>>>;
  setSavingSignature: Dispatch<SetStateAction<boolean>>;
  backend: MailBackend;
  t: (key: string, vars?: TranslateVars | undefined) => string;
}) {
  const handleNavigateClick = (
    e: MouseEvent<HTMLAnchorElement>,
    href: string,
  ) => {
    if (hasUnsavedChanges) {
      e.preventDefault();
      setPendingExit({ type: "href", href });
      setLeaveDialogOpen(true);
    }
  };

  const handleImmediateSetting = async (patch: Partial<Settings>) => {
    const nextLang = patch.language ?? lang;
    // Never rejects; on failure the provider rolled the value back and showed an error toast.
    const saved = await setSettings(patch);
    if (!saved) return;
    toast({
      message: translate(nextLang, "settings.savedToast"),
      tone: "success",
    });
    setSavedFlash(true);
    window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setSavedFlash(false), 2000);
  };

  const activeSigDraft = selectedMailboxId
    ? sigDrafts[selectedMailboxId]
    : undefined;

  const updateActiveSignature = (
    patch: Partial<Pick<SignatureDraft, "html" | "isDefault">>,
  ) => {
    if (!selectedMailboxId) return;
    setSigDrafts((prev) => {
      const current = prev[selectedMailboxId];
      if (!current) return prev;
      return {
        ...prev,
        [selectedMailboxId]: {
          ...current,
          ...patch,
          dirty: true,
        },
      };
    });
  };

  const handleSaveSignature = async () => {
    if (!activeSigDraft) return;
    setSavingSignature(true);
    try {
      const cleanHtml = sanitizeEditorHtml(activeSigDraft.html);
      const toSave: Signature = {
        id: activeSigDraft.id,
        mailboxId: activeSigDraft.mailboxId,
        html: cleanHtml,
        isDefault: activeSigDraft.isDefault,
      };
      await backend.saveSignature(toSave);
      const freshSigs = await backend.listSignatures();
      const savedMatch = freshSigs.find(
        (s) => s.mailboxId === activeSigDraft.mailboxId,
      );
      setSigDrafts((prev) => ({
        ...prev,
        [activeSigDraft.mailboxId]: {
          id: savedMatch?.id ?? activeSigDraft.id,
          mailboxId: activeSigDraft.mailboxId,
          html: cleanHtml,
          isDefault: activeSigDraft.isDefault,
          dirty: false,
        },
      }));
      toast({ message: t("settings.signatures.savedToast"), tone: "success" });
    } catch {
      toast({ message: t("common.error"), tone: "error" });
    } finally {
      setSavingSignature(false);
    }
  };

  return {
    handleNavigateClick,
    handleImmediateSetting,
    activeSigDraft,
    updateActiveSignature,
    handleSaveSignature,
  };
}
