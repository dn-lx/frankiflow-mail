"use client";

// The compose form itself: recipients, subject, text, attachments, saving and sending.

import { Icon } from "../ui/icon";
import { IconButton } from "../ui/icon-button";
import { AiPanel } from "./ai-panel";
import { RichEditor } from "./rich-editor";
import type { ComposerSnapshot } from "./types";
import styles from "./composer.module.css";
import type { ComposerWindowProps } from "./composer-window";
import { Frame } from "./composer-frame";
import { ComposerFields } from "./composer-fields";
import { ComposerFooter } from "./composer-footer";
import { SendWarningDialog } from "./send-warning-dialog";
import { ScheduleDialog } from "./schedule-dialog";
import { CcLinks } from "./cc-links";
import { ResourcesNotice } from "./resources-notice";
import { TranslateConfirmNotice } from "./translate-confirm-notice";
import { TranslateConflictNotice } from "./translate-conflict-notice";
import { AttachmentList } from "./attachment-list";
import { DiscardDialog } from "./discard-dialog";
import { UnsavedDialog } from "./unsaved-dialog";
import { useComposerForm } from "./use-composer-form";

// The form itself with all its state: typing, autosave, files, AI and sending.
export function ComposerForm({
  entry,
  resources,
  phone,
  initial,
  onReloadResources,
  onView,
  onClosed,
  onQueueSend,
  onDirty,
  onDraftId,
  onOpenDraft,
}: ComposerWindowProps & { initial: ComposerSnapshot }) {
  const {
    showCc,
    t,
    patchState,
    setShowCc,
    ccHandle,
    showBcc,
    setShowBcc,
    bccHandle,
    title,
    closing,
    key,
    close,
    onKeyDown,
    onDragOver,
    onDragLeave,
    onDrop,
    offlineLive,
    fromId,
    mailboxId,
    changeFrom,
    sendable,
    to,
    changeTo,
    backend,
    toHandle,
    cc,
    changeCc,
    bcc,
    changeBcc,
    subjectId,
    subject,
    changeSubject,
    aiOpen,
    aiPanelId,
    replyContext,
    applyAiDraft,
    closeAi,
    translateConfirm,
    languageName,
    setTranslateConfirm,
    translating,
    online,
    translateDraft,
    translateConflict,
    setTranslateConflict,
    editor,
    onEditorInput,
    inlineBytes,
    addFiles,
    canPaste,
    attachments,
    lang,
    removeAttachment,
    attachError,
    invalidList,
    sendError,
    setSendError,
    sending,
    sendDisabled,
    startSend,
    scheduleItems,
    fileInput,
    aiTrigger,
    setAiOpen,
    translateItems,
    templateItems,
    moreItems,
    statusNode,
    setConfirm,
    dragging,
    confirm,
    discarding,
    discard,
    closeWithoutSaving,
    scheduleOpen,
    setScheduleOpen,
    submitSchedule,
    scheduleValue,
    setScheduleValue,
    setScheduleError,
    scheduleError,
  } = useComposerForm({
    entry,
    initial,
    resources,
    onDirty,
    onDraftId,
    onOpenDraft,
    onClosed,
    onQueueSend,
    onView,
  });

  const ccLinks = (
    <CcLinks
      showCc={showCc}
      t={t}
      patchState={patchState}
      setShowCc={setShowCc}
      ccHandle={ccHandle}
      showBcc={showBcc}
      setShowBcc={setShowBcc}
      bccHandle={bccHandle}
    />
  );

  return (
    <Frame
      title={title}
      view={entry.view}
      phone={phone}
      closing={closing}
      onToggleMinimize={() =>
        onView(key, entry.view === "minimized" ? "docked" : "minimized")
      }
      onToggleExpand={() =>
        onView(key, entry.view === "expanded" ? "docked" : "expanded")
      }
      onClose={() => void close()}
      onKeyDown={onKeyDown}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {offlineLive && (
        <div className={styles.notice} role="status">
          <Icon name="alert" size={16} />
          <span>{t("composer.offline")}</span>
        </div>
      )}
      {resources.failed && resources.failed.length > 0 && (
        <ResourcesNotice
          t={t}
          resources={resources}
          onReloadResources={onReloadResources}
        />
      )}
      <div className={styles.scroll}>
        <ComposerFields
          fromId={fromId}
          t={t}
          mailboxId={mailboxId}
          changeFrom={changeFrom}
          sendable={sendable}
          to={to}
          changeTo={changeTo}
          backend={backend}
          toHandle={toHandle}
          showCc={showCc}
          showBcc={showBcc}
          ccLinks={ccLinks}
          cc={cc}
          changeCc={changeCc}
          ccHandle={ccHandle}
          bcc={bcc}
          changeBcc={changeBcc}
          bccHandle={bccHandle}
          subjectId={subjectId}
          subject={subject}
          changeSubject={changeSubject}
        />

        {aiOpen && (
          <AiPanel
            id={aiPanelId}
            replyContext={replyContext}
            onInsert={(draft, useSubject) =>
              applyAiDraft(draft, useSubject, "insert")
            }
            onReplace={(draft, useSubject) =>
              applyAiDraft(draft, useSubject, "replace")
            }
            onClose={() => closeAi("trigger")}
          />
        )}

        {translateConfirm && (
          <TranslateConfirmNotice
            t={t}
            languageName={languageName}
            translateConfirm={translateConfirm}
            setTranslateConfirm={setTranslateConfirm}
            translating={translating}
            online={online}
            translateDraft={translateDraft}
          />
        )}
        {translateConflict && (
          <TranslateConflictNotice
            t={t}
            translating={translating}
            online={online}
            translateDraft={translateDraft}
            translateConflict={translateConflict}
            setTranslateConflict={setTranslateConflict}
          />
        )}

        <RichEditor
          handleRef={editor}
          initialHtml={initial.html}
          label={t("composer.body")}
          placeholder={t("composer.bodyPlaceholder")}
          onInput={onEditorInput}
          onFiles={addFiles}
          canPaste={canPaste}
          t={t}
        />

        {attachments.length > 0 && (
          <AttachmentList
            inlineBytes={inlineBytes}
            t={t}
            attachments={attachments}
            lang={lang}
            removeAttachment={removeAttachment}
          />
        )}
        {attachError && (
          <p className={styles.attachError} role="alert">
            {attachError}
          </p>
        )}
      </div>

      {invalidList.length > 0 && (
        <div
          className={[styles.alert, styles.footerAlert].join(" ")}
          role="alert"
        >
          <Icon name="alert" size={16} />
          <span className={styles.alertText}>
            {t("composer.validate.invalid", {
              list: invalidList.map((r) => r.address).join(", "),
            })}
          </span>
        </div>
      )}
      {sendError && (
        <div
          className={[styles.alert, styles.footerAlert].join(" ")}
          role="alert"
        >
          <Icon name="alert" size={16} />
          <span className={styles.alertText}>{sendError}</span>
          <IconButton
            icon="x"
            size="sm"
            label={t("common.close")}
            onClick={() => setSendError("")}
          />
        </div>
      )}
      <ComposerFooter
        sending={sending}
        sendDisabled={sendDisabled}
        t={t}
        startSend={startSend}
        scheduleItems={scheduleItems}
        fileInput={fileInput}
        aiTrigger={aiTrigger}
        aiOpen={aiOpen}
        aiPanelId={aiPanelId}
        closeAi={closeAi}
        setAiOpen={setAiOpen}
        translateItems={translateItems}
        translating={translating}
        online={online}
        addFiles={addFiles}
        templateItems={templateItems}
        moreItems={moreItems}
        statusNode={statusNode}
        setConfirm={setConfirm}
      />

      {dragging && (
        <div className={styles.dropOverlay} aria-hidden="true">
          <Icon name="paperclip" size={28} />
          <span>{t("composer.attach.drop")}</span>
        </div>
      )}

      <DiscardDialog
        confirm={confirm}
        setConfirm={setConfirm}
        t={t}
        discarding={discarding}
        discard={discard}
      />
      <UnsavedDialog
        confirm={confirm}
        setConfirm={setConfirm}
        t={t}
        closeWithoutSaving={closeWithoutSaving}
      />
      <SendWarningDialog
        confirm={confirm}
        setConfirm={setConfirm}
        t={t}
        startSend={startSend}
      />
      <ScheduleDialog
        scheduleOpen={scheduleOpen}
        setScheduleOpen={setScheduleOpen}
        t={t}
        submitSchedule={submitSchedule}
        scheduleValue={scheduleValue}
        setScheduleValue={setScheduleValue}
        setScheduleError={setScheduleError}
        scheduleError={scheduleError}
        lang={lang}
      />
    </Frame>
  );
}
