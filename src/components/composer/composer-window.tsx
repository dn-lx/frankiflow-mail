'use client';

// One writing window: recipients, subject, text, attachments, signature, templates,
// AI help and "send later". It saves the draft automatically while you type.
// When you press Send it hands the mail to ComposerProvider.

import { useEffect, useState } from 'react';
import type { Mailbox, Message, Signature, Template } from '@/lib/backend/types';
import { formatFullDate } from '@/lib/i18n';
import { useApp } from '../providers/app-provider';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { Skeleton } from '../ui/skeleton';
import { htmlKit } from './html';
import { MAX_FILE_BYTES, MAX_FILES, MAX_TOTAL_BYTES } from './limits.ts';
import { buildSnapshot, loadDraftMessage } from './snapshot';
import type { ComposerSnapshot, SendRequest, WindowEntry, WindowView } from './types';
import styles from './composer.module.css';
import './strings';
import { ComposerForm } from './composer-form';
import { Frame } from './composer-frame';

export { formatSize } from './composer-helpers';

export { MAX_FILE_BYTES, MAX_FILES, MAX_TOTAL_BYTES };

export interface Resources {
  status: 'idle' | 'loading' | 'ready' | 'error';
  mailboxes: Mailbox[];
  signatures: Signature[];
  templates: Template[];
  /** Optional lists that failed to load (shown as a warning with Retry, not as empty). */
  failed?: ('signatures' | 'templates')[];
}

export interface ComposerWindowProps {
  entry: WindowEntry;
  resources: Resources;
  phone: boolean;
  onReloadResources: () => void;
  onView: (key: string, view: WindowView) => void;
  onClosed: (key: string) => void;
  onQueueSend: (key: string, request: SendRequest) => void;
  onDirty: (key: string, dirty: boolean) => void;
  onDraftId: (key: string, id: string) => void;
  onOpenDraft: (id: string) => void;
}

/* ------------------------------------------------------------------ */
/* Window: loads what it needs, then renders the form                  */
/* ------------------------------------------------------------------ */

// Loads what is needed (for example a saved draft) before the form is shown.
export function ComposerWindow(props: ComposerWindowProps) {
  const { entry, resources, phone, onReloadResources, onView, onClosed } = props;
  const { backend, t, lang } = useApp();
  const needsDraft = !entry.snapshot && entry.init.mode === 'draft' && !entry.init.message && !!entry.init.draftId;
  const [draftMessage, setDraftMessage] = useState<Message | undefined>(entry.init.message);
  const [draftState, setDraftState] = useState<'idle' | 'loading' | 'error'>(needsDraft ? 'loading' : 'idle');
  const [snapshot, setSnapshot] = useState<ComposerSnapshot | null>(entry.snapshot ?? null);
  const [noMailbox, setNoMailbox] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!needsDraft || !entry.init.draftId) return;
    let cancelled = false;
    setDraftState('loading');
    loadDraftMessage(backend, entry.init.draftId)
      .then((m) => {
        if (cancelled) return;
        setDraftMessage(m);
        setDraftState('idle');
      })
      .catch(() => {
        if (!cancelled) setDraftState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [backend, needsDraft, entry.init.draftId, attempt]);

  useEffect(() => {
    if (snapshot || resources.status !== 'ready' || draftState !== 'idle') return;
    if (needsDraft && !draftMessage) return;
    const built = buildSnapshot(entry.init, draftMessage, resources.mailboxes, resources.signatures, lang, t, {
      html: htmlKit(),
      formatDate: (iso) => formatFullDate(iso, lang),
    });
    if (built) setSnapshot(built);
    else setNoMailbox(true);
  }, [snapshot, resources, draftState, needsDraft, draftMessage, entry.init, lang, t]);

  if (snapshot) return <ComposerForm {...props} initial={snapshot} />;

  const toggleMinimize = () => onView(entry.key, entry.view === 'minimized' ? 'docked' : 'minimized');
  const toggleExpand = () => onView(entry.key, entry.view === 'expanded' ? 'docked' : 'expanded');
  const failed = resources.status === 'error' || draftState === 'error';

  return (
    <Frame
      title={t('composer.newMessage')}
      view={entry.view}
      phone={phone}
      onToggleMinimize={toggleMinimize}
      onToggleExpand={toggleExpand}
      onClose={() => onClosed(entry.key)}
    >
      {noMailbox ? (
        <div className={styles.stateBox}>
          <Icon name="alert" size={24} />
          <p>{t('composer.noMailbox')}</p>
        </div>
      ) : failed ? (
        <div className={styles.stateBox} role="alert">
          <Icon name="alert" size={24} />
          <p>{draftState === 'error' ? t('composer.draftLoadError') : t('composer.loadError')}</p>
          <Button
            icon="refresh"
            onClick={() => {
              if (resources.status === 'error') onReloadResources();
              if (draftState === 'error') setAttempt((a) => a + 1);
            }}
          >
            {t('common.retry')}
          </Button>
        </div>
      ) : (
        <div className={styles.skeletonBox} aria-busy="true" aria-label={t('common.loading')}>
          <Skeleton height={20} width="100%" />
          <Skeleton height={20} width="100%" />
          <Skeleton height={20} width="60%" />
          <Skeleton height={140} width="100%" />
        </div>
      )}
    </Frame>
  );
}
