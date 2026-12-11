"use client";

// The right column: shows the open conversation, its toolbar (reply, forward,
// archive, snooze, labels...) and the reading keyboard shortcuts. Opening a
// conversation marks it as read. Used by AppShell.

import { useSearchParams } from "next/navigation";
import { useComposer } from "@/components/composer";
import { CustomSnoozeDialog } from "@/components/list/snooze-menu";
import { useApp } from "@/components/providers/app-provider";
import {
  Button,
  Dialog,
  EmptyState,
  IconButton,
  Skeleton,
  useToast,
} from "@/components/ui";
import "./strings";
import styles from "./thread-reader.module.css";
import { useThreadData } from "./use-thread-data";
import { useReaderActions } from "./use-reader-actions";
import { useReaderShortcuts } from "./use-reader-shortcuts";
import { useReaderMenus } from "./use-reader-menus";
import { ReaderToolbar } from "./reader-toolbar";
import { ReaderSkeleton } from "./reader-skeleton";
import { ReaderMessages } from "./reader-messages";
import { PhoneReplyBar } from "./phone-reply-bar";

export interface ThreadReaderProps {
  threadId: string;
  mailboxId?: string;
  onBack: () => void;
  onNavigate: (dir: "next" | "prev") => void;
  onRemoved: () => void;
}

export function ThreadReader({
  threadId,
  mailboxId,
  onBack,
  onNavigate,
  onRemoved,
}: ThreadReaderProps) {
  const { backend, settings, lang, t } = useApp();
  const searchParams = useSearchParams();
  const composer = useComposer();
  const toast = useToast();
  const {
    isSnoozed,
    messages,
    isTrash,
    setConfirmDeleteOpen,
    deletingForever,
    setDeletingForever,
    cancellingScheduled,
    setCancellingScheduled,
    allIds,
    allInTrashOrSpam,
    isStarred,
    setMessages,
    isPinned,
    latestMessage,
    loadThread,
    threadLabelIds,
    subject,
    allowedImages,
    labels,
    toolbarStage,
    setCustomSnoozeOpen,
    isSpam,
    setShowEarlier,
    setExpansion,
    priority,
    loading,
    toolbarRef,
    showBackButton,
    error,
    threadLabels,
    isScheduled,
    showEarlier,
    firstUnread,
    unreadRef,
    userAddresses,
    expansion,
    setAllowedImages,
    customSnoozeOpen,
    confirmDeleteOpen,
  } = useThreadData({
    settings,
    threadId,
    backend,
    toast,
    lang,
    t,
    searchParams,
  });
  const {
    handleReply,
    handleReplyAll,
    handleForward,
    moveThread,
    handleDelete,
    handleToggleStar,
    handleToggleLabel,
    handleSnooze,
    handleMarkUnread,
    handleTogglePin,
    handlePriority,
    handlePrint,
    handleCancelScheduled,
    handleConfirmDeleteForever,
  } = useReaderActions({
    isSnoozed,
    messages,
    backend,
    onRemoved,
    toast,
    t,
    lang,
    isTrash,
    setConfirmDeleteOpen,
    deletingForever,
    setDeletingForever,
    cancellingScheduled,
    setCancellingScheduled,
    allIds,
    allInTrashOrSpam,
    isStarred,
    setMessages,
    isPinned,
    latestMessage,
    onBack,
    loadThread,
    threadLabelIds,
    composer,
    mailboxId,
    subject,
    settings,
    allowedImages,
  });
  useReaderShortcuts({
    latestMessage,
    handleReply,
    handleReplyAll,
    handleForward,
    isSnoozed,
    moveThread,
    handleDelete,
    allInTrashOrSpam,
    handleToggleStar,
  });
  const {
    showSnoozeInline,
    showUnreadInline,
    showSpamInline,
    showMoveAndLabelsInline,
    moveItems,
    labelItems,
    moreItems,
  } = useReaderMenus({
    t,
    moveThread,
    labels,
    threadLabelIds,
    handleToggleLabel,
    toolbarStage,
    lang,
    handleSnooze,
    setCustomSnoozeOpen,
    handleMarkUnread,
    isSpam,
    messages,
    setShowEarlier,
    setExpansion,
    isPinned,
    handleTogglePin,
    priority,
    handlePriority,
    handlePrint,
    onNavigate,
  });

  if (loading) {
    return (
      <section
        className={styles.root}
        aria-busy="true"
        aria-label={t("common.loading")}
      >
        <div className={styles.toolbar} ref={toolbarRef}>
          {showBackButton && (
            <IconButton
              icon="chevron-left"
              label={t("reader.back")}
              onClick={onBack}
            />
          )}
          <Skeleton width={180} height={24} />
        </div>
        <ReaderSkeleton />
      </section>
    );
  }

  if (error) {
    return (
      <section className={styles.root}>
        <div className={styles.toolbar} ref={toolbarRef}>
          {showBackButton && (
            <IconButton
              icon="chevron-left"
              label={t("reader.back")}
              onClick={onBack}
            />
          )}
        </div>
        <div className={styles.stateCenter}>
          <EmptyState
            icon="alert"
            title={t("reader.loadError.title")}
            text={error}
            action={
              <Button
                variant="primary"
                icon="refresh"
                onClick={() => void loadThread(false)}
              >
                {t("common.retry")}
              </Button>
            }
          />
        </div>
      </section>
    );
  }

  if (messages.length === 0) {
    return (
      <section className={styles.root}>
        <div className={styles.toolbar} ref={toolbarRef}>
          {showBackButton && (
            <IconButton
              icon="chevron-left"
              label={t("reader.back")}
              onClick={onBack}
            />
          )}
        </div>
        <div className={styles.stateCenter}>
          <EmptyState
            icon="inbox"
            title={t("reader.notFound.title")}
            text={t("reader.notFound.text")}
            action={
              <Button variant="secondary" icon="chevron-left" onClick={onBack}>
                {t("reader.back")}
              </Button>
            }
          />
        </div>
      </section>
    );
  }

  return (
    <section className={styles.root} aria-label={subject}>
      <ReaderToolbar
        toolbarRef={toolbarRef}
        t={t}
        showBackButton={showBackButton}
        onBack={onBack}
        isSnoozed={isSnoozed}
        moveThread={moveThread}
        isTrash={isTrash}
        handleDelete={handleDelete}
        allInTrashOrSpam={allInTrashOrSpam}
        isStarred={isStarred}
        handleToggleStar={handleToggleStar}
        showSnoozeInline={showSnoozeInline}
        handleSnooze={handleSnooze}
        showUnreadInline={showUnreadInline}
        handleMarkUnread={handleMarkUnread}
        showSpamInline={showSpamInline}
        isSpam={isSpam}
        showMoveAndLabelsInline={showMoveAndLabelsInline}
        moveItems={moveItems}
        labels={labels}
        labelItems={labelItems}
        moreItems={moreItems}
      />

      <ReaderMessages
        isSpam={isSpam}
        t={t}
        moveThread={moveThread}
        handleDelete={handleDelete}
        subject={subject}
        messages={messages}
        priority={priority}
        threadLabels={threadLabels}
        isScheduled={isScheduled}
        cancellingScheduled={cancellingScheduled}
        handleCancelScheduled={handleCancelScheduled}
        showEarlier={showEarlier}
        setShowEarlier={setShowEarlier}
        firstUnread={firstUnread}
        unreadRef={unreadRef}
        userAddresses={userAddresses}
        expansion={expansion}
        allowedImages={allowedImages}
        setAllowedImages={setAllowedImages}
        handleReply={handleReply}
        handleReplyAll={handleReplyAll}
        handleForward={handleForward}
        latestMessage={latestMessage}
      />

      {latestMessage && (
        <PhoneReplyBar
          t={t}
          handleReply={handleReply}
          latestMessage={latestMessage}
          handleReplyAll={handleReplyAll}
          handleForward={handleForward}
        />
      )}

      {customSnoozeOpen && (
        <CustomSnoozeDialog
          onClose={() => setCustomSnoozeOpen(false)}
          onPick={(iso) => {
            setCustomSnoozeOpen(false);
            void handleSnooze(iso);
          }}
        />
      )}

      <Dialog
        open={confirmDeleteOpen}
        onClose={() => {
          if (!deletingForever) setConfirmDeleteOpen(false);
        }}
        title={t("reader.confirmDeleteTitle")}
        description={t("reader.confirmDeleteText")}
        size="sm"
        closeLabel={t("common.close")}
        footer={
          <>
            <Button
              variant="secondary"
              disabled={deletingForever}
              onClick={() => setConfirmDeleteOpen(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              autoFocus
              loading={deletingForever}
              onClick={() => void handleConfirmDeleteForever()}
            >
              {t("reader.deleteForever")}
            </Button>
          </>
        }
      />
    </section>
  );
}
