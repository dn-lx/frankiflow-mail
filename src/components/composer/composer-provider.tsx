'use client';

// Manages the writing windows (up to three) from anywhere in the app: open, minimise,
// close. It also runs "send with Undo": the mail waits a few seconds before it really
// goes. Screens open a window with useComposer().open(). Draws ComposerWindow.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type { SendResult } from '@/lib/backend/types';
import { describeError, formatFullDate } from '@/lib/i18n';
import { useApp } from '../providers/app-provider';
import { useToast } from '../ui/toast';
import { ComposerWindow, type Resources } from './composer-window';
import type { ComposeInit, SendRequest, WindowEntry, WindowView } from './types';
import styles from './composer.module.css';
import './strings';

export interface ComposerApi {
  open: (init?: ComposeInit) => void;
  /**
   * Subscribes to confirmed sends (also those with a housekeeping warning), for example to reload
   * the folder counts so the sent draft leaves the Drafts count at once. Returns unsubscribe.
   */
  onSent: (listener: () => void) => () => void;
}

const MAX_WINDOWS = 3;

const ComposerContext = createContext<ComposerApi | null>(null);

const noop: ComposerApi = { open: () => undefined, onSent: () => () => undefined };

/** `{ open(init?), onSent(listener) }`. Outside a ComposerProvider it does nothing. */
export function useComposer(): ComposerApi {
  return useContext(ComposerContext) ?? noop;
}

function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return matches;
}

interface PendingSend {
  timer: number | null;
  toastId: string;
  started: boolean;
  request: SendRequest;
}

let windowCounter = 0;

function isReplyOrForward(mode: ComposeInit['mode']): boolean {
  return mode === 'reply' || mode === 'replyAll' || mode === 'forward';
}

function measureMailPanes(): { panes: Element | null; readerWidth: number | null; dockMaxWidth: number | null } {
  if (typeof document === 'undefined') return { panes: null, readerWidth: null, dockMaxWidth: null };
  const listEl = document.getElementById('mail-list');
  const listPane = listEl?.parentElement ?? null;
  const panes = listPane?.parentElement ?? null;
  if (!listPane || !panes) return { panes: null, readerWidth: null, dockMaxWidth: null };
  const readerPane = panes.lastElementChild;
  if (!readerPane || readerPane === listPane) return { panes, readerWidth: null, dockMaxWidth: null };
  const readerRect = readerPane.getBoundingClientRect();
  const listRect = listPane.getBoundingClientRect();
  const readerWidth = readerRect.width > 0 ? readerRect.width : null;
  const sideBySide = listRect.width > 0 && readerRect.width > 0 && readerRect.left >= listRect.right - 2;
  const dockMaxWidth = sideBySide ? Math.max(280, Math.floor(window.innerWidth - listRect.right - 24)) : null;
  return { panes, readerWidth, dockMaxWidth };
}

export function ComposerProvider({ children }: { children: ReactNode }) {
  const { backend, t, lang, settings } = useApp();
  const toast = useToast();
  // Below 1024px (phones and tablets) the composer is a full-screen sheet, so it never
  // covers half of the mail being replied to. Keep in sync with Composer.module.css.
  const phone = useMedia('(max-width: 1023px)');
  const compact = phone;

  const [windows, setWindows] = useState<WindowEntry[]>([]);
  const [dockMaxWidth, setDockMaxWidth] = useState<number | null>(null);
  const windowsRef = useRef<WindowEntry[]>([]);
  const [resources, setResources] = useState<Resources>({ status: 'idle', mailboxes: [], signatures: [], templates: [] });

  const draftIds = useRef(new Map<string, string>());
  const dirtyKeys = useRef(new Set<string>());
  const pending = useRef(new Map<string, PendingSend>());
  const sentListeners = useRef(new Set<() => void>());

  const onSent = useCallback((listener: () => void) => {
    sentListeners.current.add(listener);
    return () => {
      sentListeners.current.delete(listener);
    };
  }, []);

  // Latest values for stable callbacks.
  const live = useRef({ t, lang, settings, compact, toast, backend });
  live.current = { t, lang, settings, compact, toast, backend };

  const commit = useCallback((next: WindowEntry[]) => {
    windowsRef.current = next;
    setWindows(next);
  }, []);

  /* ----- shared data (mailboxes, signatures, templates) ----- */

  const loadResources = useCallback(async () => {
    setResources((r) => ({ ...r, status: 'loading' }));
    try {
      // Signatures and templates are optional: a failure is shown as a warning with Retry,
      // not treated as "there are none".
      const [mailboxes, signatures, templates] = await Promise.all([
        backend.listMailboxes(),
        backend.listSignatures().then((list) => ({ ok: true as const, list }), () => ({ ok: false as const, list: [] })),
        backend.listTemplates().then((list) => ({ ok: true as const, list }), () => ({ ok: false as const, list: [] })),
      ]);
      setResources({
        status: 'ready',
        mailboxes,
        signatures: signatures.list,
        templates: templates.list,
        failed: [...(signatures.ok ? [] : ['signatures' as const]), ...(templates.ok ? [] : ['templates' as const])],
      });
    } catch {
      setResources((r) => ({ ...r, status: 'error' }));
    }
  }, [backend]);

  useEffect(() => {
    if (windows.length > 0 && resources.status === 'idle') void loadResources();
  }, [windows.length, resources.status, loadResources]);

  /* ----- window management ----- */

  /** On small screens only one window is open at a time. */
  const withFocus = useCallback((list: WindowEntry[], key: string): WindowEntry[] => {
    const { compact: isCompact } = live.current;
    return list.map((w) => {
      if (w.key === key) return { ...w, view: w.view === 'minimized' ? 'docked' : w.view, focusToken: w.focusToken + 1 };
      if (isCompact && w.view !== 'minimized') return { ...w, view: 'minimized' };
      return w;
    });
  }, []);

  const addWindow = useCallback(
    (entry: Omit<WindowEntry, 'key' | 'view' | 'focusToken'>, draftId?: string, initialView: WindowView = 'docked') => {
      windowCounter += 1;
      const key = `composer-${windowCounter}`;
      if (draftId) draftIds.current.set(key, draftId);
      const next: WindowEntry = { ...entry, key, view: initialView, focusToken: 1 };
      const others = windowsRef.current.map((w) =>
        w.view === 'expanded' ? { ...w, view: 'docked' as const } : w,
      );
      commit(withFocus([...others, next], key));
    },
    [commit, withFocus],
  );

  const open = useCallback(
    (init: ComposeInit = { mode: 'new' }) => {
      const { t: tr, toast: notify, compact: isCompact } = live.current;
      const draftId = init.mode === 'draft' ? init.draftId ?? init.message?.id : undefined;
      if (draftId) {
        for (const [key, id] of draftIds.current) {
          if (id === draftId && windowsRef.current.some((w) => w.key === key)) {
            commit(withFocus(windowsRef.current, key));
            return;
          }
        }
        // Covers both the undo countdown and a send that is already in flight.
        for (const p of pending.current.values()) {
          if (p.request.snapshot.draftId === draftId) {
            notify({ message: tr('composer.alreadySending') });
            return;
          }
        }
      }
      if (windowsRef.current.length >= MAX_WINDOWS) {
        notify({ message: tr('composer.tooMany', { max: MAX_WINDOWS }), tone: 'error' });
        return;
      }
      let initialView: WindowView = 'docked';
      if (!isCompact && isReplyOrForward(init.mode)) {
        const { readerWidth } = measureMailPanes();
        if (readerWidth !== null && readerWidth < 900) initialView = 'expanded';
      }
      addWindow({ init: { ...init, draftId: draftId ?? init.draftId } }, draftId, initialView);
    },
    [addWindow, commit, withFocus],
  );

  const onView = useCallback(
    (key: string, view: WindowView) => {
      let list = windowsRef.current;
      if (view === 'docked' || view === 'expanded') list = withFocus(list, key);
      commit(
        list.map((w) => {
          if (w.key === key) return { ...w, view };
          if (view === 'expanded' && w.view === 'expanded') return { ...w, view: 'docked' };
          return w;
        }),
      );
    },
    [commit, withFocus],
  );

  const onClosed = useCallback(
    (key: string) => {
      draftIds.current.delete(key);
      dirtyKeys.current.delete(key);
      commit(windowsRef.current.filter((w) => w.key !== key));
    },
    [commit],
  );

  const onDirty = useCallback((key: string, dirty: boolean) => {
    if (dirty) dirtyKeys.current.add(key);
    else dirtyKeys.current.delete(key);
  }, []);

  const onDraftId = useCallback((key: string, id: string) => {
    draftIds.current.set(key, id);
  }, []);

  const onOpenDraft = useCallback((id: string) => open({ mode: 'draft', draftId: id }), [open]);

  /* ----- sending with undo ----- */

  const reopen = useCallback(
    (request: SendRequest, error?: string) => {
      addWindow(
        { init: { mode: 'draft', draftId: request.snapshot.draftId }, snapshot: request.snapshot, error },
        request.snapshot.draftId,
      );
    },
    [addWindow],
  );

  const sendErrorMessage = useCallback((error: string | undefined): string => {
    const { t: tr, lang: lg } = live.current;
    if (!error) return tr('composer.send.failed');
    if (error === 'network:offline') return tr('composer.send.offline');
    if (error.startsWith('compose:invalid-recipient')) return tr('composer.validate.invalidGeneric');
    if (/^(auth|permission|network):/.test(error)) return describeError(lg, new Error(error.replace(/:.*$/, ':')));
    return tr('composer.send.failed');
  }, []);

  const sendWarningMessage = useCallback((warning: string): string => {
    const { t: tr } = live.current;
    if (warning === 'send:sent-status') return tr('composer.sent.warning.sent-status');
    if (warning === 'send:cleanup') return tr('composer.sent.warning.cleanup');
    return tr('composer.sent.warning');
  }, []);

  // The real send, after the Undo time is over. An "unconfirmed" result is never retried.
  const fire = useCallback(
    async (key: string) => {
      const entry = pending.current.get(key);
      if (!entry || entry.started) return;
      entry.started = true;
      entry.timer = null;
      const { backend: b, toast: notify, t: tr, lang: lg } = live.current;
      let result: SendResult;
      try {
        result = await b.send(entry.request.draft);
      } catch (err) {
        result = { ok: false, error: err instanceof Error ? err.message : 'send:failed' };
      }
      pending.current.delete(key);
      notify.dismiss(entry.toastId);
      const scheduledAt = entry.request.draft.scheduledAt;
      if (result.ok) {
        // The backend deleted the saved draft after the confirmed send: forget it locally and tell
        // subscribers (the shell reloads the Drafts count), also when a cleanup warning follows.
        const sentDraftId = entry.request.draft.id ?? entry.request.snapshot.draftId;
        if (sentDraftId) {
          for (const [k, id] of draftIds.current) if (id === sentDraftId) draftIds.current.delete(k);
        }
        for (const listener of sentListeners.current) {
          try {
            listener();
          } catch {
            // A failing subscriber must not hide the sent notice.
          }
        }
        notify({
          message: scheduledAt
            ? tr('composer.sent.scheduled', { when: formatFullDate(scheduledAt, lg) })
            : tr('composer.sent.ok'),
          tone: 'success',
        });
        // Delivery is confirmed; a housekeeping problem is a notice, never an error or a reason to resend.
        if (result.warning) notify({ message: sendWarningMessage(result.warning), duration: 10000 });
      } else if (result.error === 'send:unconfirmed') {
        // Never resend automatically; the user must check Sent first.
        notify({ message: tr('composer.send.unconfirmed'), tone: 'error', duration: 0 });
      } else {
        const message = sendErrorMessage(result.error);
        notify({ message, tone: 'error' });
        reopen(entry.request, message);
      }
    },
    [reopen, sendErrorMessage, sendWarningMessage],
  );

  const undo = useCallback(
    (key: string) => {
      const entry = pending.current.get(key);
      const { toast: notify, t: tr } = live.current;
      if (!entry) return;
      if (entry.started) {
        notify({ message: tr('composer.undoTooLate') });
        return;
      }
      if (entry.timer !== null) window.clearTimeout(entry.timer);
      pending.current.delete(key);
      notify.dismiss(entry.toastId);
      reopen(entry.request);
    },
    [reopen],
  );

  // Called when Send is pressed: closes the window at once and starts the Undo countdown.
  const onQueueSend = useCallback(
    (key: string, request: SendRequest) => {
      const { settings: s, toast: notify, t: tr } = live.current;
      draftIds.current.delete(key);
      dirtyKeys.current.delete(key);
      commit(windowsRef.current.filter((w) => w.key !== key));
      const sendKey = `send-${key}-${Date.now()}`;
      const seconds = s.undoSendSeconds;
      const scheduled = !!request.draft.scheduledAt;
      const entry: PendingSend = { timer: null, toastId: '', started: false, request };
      pending.current.set(sendKey, entry);
      const message = scheduled ? tr('composer.sending.scheduled') : tr('composer.sending');
      if (seconds > 0) {
        entry.toastId = notify({
          message,
          actionLabel: tr('common.undo'),
          onAction: () => undo(sendKey),
          duration: 0,
        });
        entry.timer = window.setTimeout(() => void fire(sendKey), seconds * 1000);
      } else {
        entry.toastId = notify({ message, duration: 0 });
        void fire(sendKey);
      }
    },
    [commit, fire, undo],
  );

  /* ----- protect unsaved work on tab close ----- */

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyKeys.current.size === 0 && pending.current.size === 0) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  useEffect(() => {
    if (phone || windows.length === 0) {
      setDockMaxWidth(null);
      return;
    }
    const update = () => setDockMaxWidth(measureMailPanes().dockMaxWidth);
    update();
    const { panes } = measureMailPanes();
    const ro = panes && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    if (ro && panes) ro.observe(panes);
    window.addEventListener('resize', update);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [phone, windows.length]);

  const api = useMemo<ComposerApi>(() => ({ open, onSent }), [open, onSent]);
  const expanded = !phone && windows.some((w) => w.view === 'expanded');
  const dockStyle =
    !phone && dockMaxWidth !== null
      ? ({ '--composer-dock-max-width': `${dockMaxWidth}px` } as CSSProperties)
      : undefined;

  return (
    <ComposerContext.Provider value={api}>
      {children}
      {expanded && (
        <div
          className={styles.backdrop}
          aria-hidden="true"
          onClick={() => {
            const w = windowsRef.current.find((x) => x.view === 'expanded');
            if (w) onView(w.key, 'docked');
          }}
        />
      )}
      {windows.length > 0 && (
        <div className={styles.dock} style={dockStyle} aria-label={t('composer.region')} role="region">
          {windows.map((w) => (
            <ComposerWindow
              key={w.key}
              entry={w}
              resources={resources}
              phone={phone}
              onReloadResources={() => void loadResources()}
              onView={onView}
              onClosed={onClosed}
              onQueueSend={onQueueSend}
              onDirty={onDirty}
              onDraftId={onDraftId}
              onOpenDraft={onOpenDraft}
            />
          ))}
        </div>
      )}
    </ComposerContext.Provider>
  );
}
