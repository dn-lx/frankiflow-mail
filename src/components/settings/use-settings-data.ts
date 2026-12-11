// State of the settings screen, and loading of mailboxes, signatures and templates.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Mailbox, Template } from "@/lib/backend/types";
import { escapeHtml, passwordMinLength } from "./sanitize";
import "./strings";
import { type SectionId, type SignatureDraft } from "./sections";
import type { Mode } from "../../lib/backend";
import type { UserSession, MailBackend } from "../../lib/backend/types";
import type { TranslateVars } from "../../lib/i18n";
import { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

export function useSettingsData({
  mode,
  session,
  router,
  backend,
  t,
}: {
  mode: Mode;
  session: UserSession | null;
  router: AppRouterInstance;
  backend: MailBackend;
  t: (key: string, vars?: TranslateVars | undefined) => string;
}) {
  const [activeSection, setActiveSection] = useState<SectionId>("appearance");
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  // Mailboxes & signatures state
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);
  const [selectedMailboxId, setSelectedMailboxId] = useState<string>("");
  const [sigDrafts, setSigDrafts] = useState<Record<string, SignatureDraft>>(
    {},
  );
  const [savingSignature, setSavingSignature] = useState(false);

  // Templates state
  const [templates, setTemplates] = useState<Template[]>([]);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(
    null,
  ); // 'new' or template.id
  const [tplName, setTplName] = useState("");
  const [tplSubject, setTplSubject] = useState("");
  const [tplHtml, setTplHtml] = useState("");
  const [tplDirty, setTplDirty] = useState(false);
  const [tplError, setTplError] = useState<string | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Template | null>(null);
  const [deletingTemplate, setDeletingTemplate] = useState(false);

  // Password change state
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Unsaved changes leave confirmation dialog
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [pendingExit, setPendingExit] = useState<
    | { type: "href"; href: string }
    | { type: "signout" }
    | { type: "back" }
    | null
  >(null);
  /** Set once the user chose to leave, so the unload / Back guards stand down. */
  const leavingRef = useRef(false);
  const backFallbackTimer = useRef<number | undefined>(undefined);
  /** True while this page has its (single) Back-guard history entry on top. */
  const guardArmedRef = useRef(false);
  /** True while history.back() removes the guard entry after the form became clean. */
  const disarmingRef = useRef(false);

  // Short "Saved" status after an instant setting change.
  const [savedFlash, setSavedFlash] = useState(false);
  const savedTimer = useRef<number | undefined>(undefined);

  const minPasswordLength = passwordMinLength(mode);

  const loadAuxData = useCallback(async () => {
    if (!session) {
      setLoadingData(false);
      router.replace("/login/");
      return;
    }
    setLoadingData(true);
    setDataError(null);
    try {
      const [mbs, sigs, tpls] = await Promise.all([
        backend.listMailboxes(),
        backend.listSignatures(),
        backend.listTemplates(),
      ]);
      setMailboxes(mbs);
      setTemplates(tpls);

      const draftsMap: Record<string, SignatureDraft> = {};
      for (const mb of mbs) {
        const ownMatch = sigs.find((s) => s.mailboxId === mb.id);
        const match =
          ownMatch ??
          (mb.isPrimary ? sigs.find((s) => !s.mailboxId) : undefined);
        draftsMap[mb.id] = {
          id: ownMatch?.id ?? "",
          mailboxId: mb.id,
          html:
            match?.html ??
            `<p>${escapeHtml(t("settings.signatures.defaultGreeting"))}<br><strong>${escapeHtml(mb.displayName)}</strong></p>`,
          isDefault: match ? match.isDefault : true,
          dirty: false,
        };
      }
      setSigDrafts(draftsMap);
      setSelectedMailboxId((prev) =>
        prev && mbs.some((m) => m.id === prev) ? prev : (mbs[0]?.id ?? ""),
      );
    } catch {
      setDataError(t("settings.loadError"));
    } finally {
      setLoadingData(false);
    }
  }, [backend, router, session, t]);

  useEffect(() => {
    void loadAuxData();
  }, [loadAuxData]);

  const hasDirtySignature = useMemo(
    () => Object.values(sigDrafts).some((d) => d.dirty),
    [sigDrafts],
  );
  const hasDirtyPassword = newPassword.length > 0 || repeatPassword.length > 0;
  const hasUnsavedChanges =
    hasDirtySignature ||
    (editingTemplateId !== null && tplDirty) ||
    hasDirtyPassword;

  return {
    hasUnsavedChanges,
    leavingRef,
    disarmingRef,
    guardArmedRef,
    setPendingExit,
    setLeaveDialogOpen,
    savedTimer,
    backFallbackTimer,
    setSavedFlash,
    selectedMailboxId,
    sigDrafts,
    setSigDrafts,
    setSavingSignature,
    setEditingTemplateId,
    setTplName,
    setTplSubject,
    setTplHtml,
    setTplDirty,
    setTplError,
    tplName,
    setSavingTemplate,
    tplHtml,
    editingTemplateId,
    tplSubject,
    setTemplates,
    deleteTarget,
    setDeletingTemplate,
    setDeleteTarget,
    setPasswordError,
    newPassword,
    minPasswordLength,
    repeatPassword,
    setSavingPassword,
    setNewPassword,
    setRepeatPassword,
    setSigningOut,
    setActiveSection,
    savedFlash,
    activeSection,
    dataError,
    loadAuxData,
    loadingData,
    mailboxes,
    setSelectedMailboxId,
    savingSignature,
    tplError,
    savingTemplate,
    templates,
    signingOut,
    passwordError,
    savingPassword,
    deletingTemplate,
    leaveDialogOpen,
    pendingExit,
  };
}
