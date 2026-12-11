'use client';

// The window around the compose form: title bar, minimise, full screen and close.

import { useId, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useApp } from '../providers/app-provider';
import { IconButton } from '../ui/icon-button';
import type { WindowView } from './types';
import styles from './composer.module.css';

/* ------------------------------------------------------------------ */
/* Frame                                                               */
/* ------------------------------------------------------------------ */

interface FrameProps {
  title: string;
  view: WindowView;
  phone: boolean;
  closing?: boolean;
  onToggleMinimize: () => void;
  onToggleExpand: () => void;
  onClose: () => void;
  onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void;
  onDragOver?: (e: DragEvent<HTMLElement>) => void;
  onDragLeave?: (e: DragEvent<HTMLElement>) => void;
  onDrop?: (e: DragEvent<HTMLElement>) => void;
  children: ReactNode;
}

// The window around the form: title bar with minimise, expand and close.
export function Frame({
  title,
  view,
  phone,
  closing,
  onToggleMinimize,
  onToggleExpand,
  onClose,
  onKeyDown,
  onDragOver,
  onDragLeave,
  onDrop,
  children,
}: FrameProps) {
  const { t } = useApp();
  const titleId = useId();
  const minimized = view === 'minimized';
  const expanded = view === 'expanded' && !phone;
  const cls = [
    styles.window,
    minimized && styles.windowMinimized,
    expanded && styles.windowExpanded,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <section
      className={cls}
      role="dialog"
      aria-modal={false}
      aria-labelledby={titleId}
      data-composer-window=""
      onKeyDown={(e) => {
        onKeyDown?.(e);
        // Keep the shell's single-key shortcuts away from the composer.
        e.stopPropagation();
      }}
      onDragOver={onDragOver}
      onDragEnter={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <header className={styles.titleBar}>
        <h2 id={titleId} className={styles.title}>
          <button
            type="button"
            className={styles.titleButton}
            onClick={onToggleMinimize}
            aria-expanded={!minimized}
            title={minimized ? t('composer.restore') : t('composer.minimize')}
          >
            {title}
          </button>
        </h2>
        <div className={styles.titleActions}>
          {/* Full screen (phones, tablets): minimising has no visible place to go, so it is only offered to restore. */}
          {(!phone || minimized) && (
            <IconButton
              icon="chevron-down"
              size="sm"
              className={[styles.headerButton, minimized && styles.flip].filter(Boolean).join(' ')}
              label={minimized ? t('composer.restore') : t('composer.minimize')}
              onClick={onToggleMinimize}
            />
          )}
          {!phone && (
            <IconButton
              icon={expanded ? 'minimize' : 'maximize'}
              size="sm"
              className={styles.headerButton}
              label={expanded ? t('composer.collapse') : t('composer.expand')}
              onClick={onToggleExpand}
            />
          )}
          <IconButton
            icon="x"
            size="sm"
            className={styles.headerButton}
            label={t('composer.closeSave')}
            loading={closing}
            onClick={onClose}
          />
        </div>
      </header>
      <div className={[styles.body, minimized && styles.bodyHidden].filter(Boolean).join(' ')}>{children}</div>
    </section>
  );
}
