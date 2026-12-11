"use client";

// The whole settings screen: appearance, language, reading options, signatures,
// templates, labels and account. Used by app/settings/page.tsx.

import { useRouter } from "next/navigation";
import { useApp } from "@/components/providers/app-provider";
import { Button, Dialog, useToast } from "@/components/ui";
import { evaluatePasswordStrength } from "./sanitize";
import "./strings";
import styles from "./settings-view.module.css";
import { type SectionId, SECTIONS } from "./sections";
import { useSettingsData } from "./use-settings-data";
import { useUnsavedChangesGuard } from "./use-unsaved-changes-guard";
import { useSignatureActions } from "./use-signature-actions";
import { useTemplateActions } from "./use-template-actions";
import { useAccountActions } from "./use-account-actions";
import { AppearanceSection } from "./appearance-section";
import { ReadingSection } from "./reading-section";
import { SendingSection } from "./sending-section";
import { SignaturesSection } from "./signatures-section";
import { TemplatesSection } from "./templates-section";
import { AccountSection } from "./account-section";
import { ShortcutsSection } from "./shortcuts-section";
import { SettingsHeader } from "./settings-header";
import { LeaveDialog } from "./leave-dialog";

export { evaluatePasswordStrength };

// One component for all settings sections; activeSection decides which one is visible.
export function SettingsView() {
  const {
    backend,
    session,
    settings,
    setSettings,
    mode,
    t,
    lang,
    refreshSession,
  } = useApp();
  const toast = useToast();
  const router = useRouter();
  const {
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
  } = useSettingsData({ mode, session, router, backend, t });
  useUnsavedChangesGuard({
    hasUnsavedChanges,
    leavingRef,
    disarmingRef,
    guardArmedRef,
    setPendingExit,
    setLeaveDialogOpen,
    savedTimer,
    backFallbackTimer,
  });
  const {
    handleNavigateClick,
    handleImmediateSetting,
    activeSigDraft,
    updateActiveSignature,
    handleSaveSignature,
  } = useSignatureActions({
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
  });
  const {
    handleStartNewTemplate,
    handleSaveTemplate,
    handleCancelTemplateForm,
    handleStartEditTemplate,
    handleConfirmDeleteTemplate,
  } = useTemplateActions({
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
  });
  const { handleSignOutClick, handleChangePassword, performSignOut } =
    useAccountActions({
      setPasswordError,
      newPassword,
      minPasswordLength,
      t,
      mode,
      repeatPassword,
      setSavingPassword,
      backend,
      lang,
      toast,
      setNewPassword,
      setRepeatPassword,
      setSigningOut,
      refreshSession,
      router,
      hasUnsavedChanges,
      setPendingExit,
      setLeaveDialogOpen,
    });

  if (!session) {
    return null;
  }

  const jumpToSection = (id: SectionId) => {
    setActiveSection(id);
    const el = document.getElementById(`settings-section-${id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const strength = evaluatePasswordStrength(newPassword, minPasswordLength);

  return (
    <div className={styles.page}>
      <SettingsHeader
        handleNavigateClick={handleNavigateClick}
        t={t}
        hasUnsavedChanges={hasUnsavedChanges}
        savedFlash={savedFlash}
      />

      <div className={styles.layout}>
        <nav className={styles.sideNav} aria-label={t("settings.navLabel")}>
          <ul className={styles.navList} role="list">
            {SECTIONS.map((sec) => (
              <li key={sec.id}>
                <button
                  type="button"
                  className={[
                    styles.navBtn,
                    activeSection === sec.id && styles.navBtnActive,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  aria-current={activeSection === sec.id ? "true" : undefined}
                  onClick={() => jumpToSection(sec.id)}
                >
                  {t(sec.labelKey)}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <main className={styles.content}>
          {dataError && (
            <div className={styles.errorBanner} role="alert">
              <span>{dataError}</span>
              <Button
                variant="secondary"
                size="sm"
                icon="refresh"
                onClick={() => void loadAuxData()}
              >
                {t("common.retry")}
              </Button>
            </div>
          )}

          {/* 1. Appearance */}
          <AppearanceSection
            t={t}
            settings={settings}
            handleImmediateSetting={handleImmediateSetting}
          />

          {/* 2. Reading */}
          <ReadingSection
            t={t}
            settings={settings}
            handleImmediateSetting={handleImmediateSetting}
          />

          {/* 3. Sending */}
          <SendingSection
            t={t}
            settings={settings}
            handleImmediateSetting={handleImmediateSetting}
          />

          {/* 4. Signatures */}
          <SignaturesSection
            t={t}
            loadingData={loadingData}
            mailboxes={mailboxes}
            selectedMailboxId={selectedMailboxId}
            setSelectedMailboxId={setSelectedMailboxId}
            activeSigDraft={activeSigDraft}
            updateActiveSignature={updateActiveSignature}
            savingSignature={savingSignature}
            handleSaveSignature={handleSaveSignature}
          />

          {/* 5. Templates */}
          <TemplatesSection
            t={t}
            editingTemplateId={editingTemplateId}
            handleStartNewTemplate={handleStartNewTemplate}
            handleSaveTemplate={handleSaveTemplate}
            tplError={tplError}
            tplName={tplName}
            setTplName={setTplName}
            setTplDirty={setTplDirty}
            setTplError={setTplError}
            savingTemplate={savingTemplate}
            tplSubject={tplSubject}
            setTplSubject={setTplSubject}
            tplHtml={tplHtml}
            setTplHtml={setTplHtml}
            handleCancelTemplateForm={handleCancelTemplateForm}
            loadingData={loadingData}
            templates={templates}
            handleStartEditTemplate={handleStartEditTemplate}
            setDeleteTarget={setDeleteTarget}
          />

          {/* 6. Account */}
          <AccountSection
            t={t}
            signingOut={signingOut}
            handleSignOutClick={handleSignOutClick}
            session={session}
            mode={mode}
            handleNavigateClick={handleNavigateClick}
            handleChangePassword={handleChangePassword}
            minPasswordLength={minPasswordLength}
            passwordError={passwordError}
            newPassword={newPassword}
            setNewPassword={setNewPassword}
            setPasswordError={setPasswordError}
            savingPassword={savingPassword}
            repeatPassword={repeatPassword}
            setRepeatPassword={setRepeatPassword}
            strength={strength}
          />

          {/* 7. Keyboard shortcuts */}
          <ShortcutsSection t={t} />
        </main>
      </div>

      {/* Template delete confirmation dialog */}
      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={t("settings.templates.deleteConfirmTitle")}
        description={t("settings.templates.deleteConfirmText", {
          name: deleteTarget?.name ?? "",
        })}
        closeLabel={t("common.close")}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDeleteTarget(null)}
              disabled={deletingTemplate}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              className={styles.dangerBtn}
              loading={deletingTemplate}
              onClick={() => void handleConfirmDeleteTemplate()}
            >
              {t("common.delete")}
            </Button>
          </>
        }
      />

      {/* Leave with unsaved changes confirmation dialog */}
      <LeaveDialog
        leaveDialogOpen={leaveDialogOpen}
        setLeaveDialogOpen={setLeaveDialogOpen}
        setPendingExit={setPendingExit}
        t={t}
        pendingExit={pendingExit}
        performSignOut={performSignOut}
        leavingRef={leavingRef}
        backFallbackTimer={backFallbackTimer}
        router={router}
      />
    </div>
  );
}
