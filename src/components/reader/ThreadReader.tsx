'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useComposer } from '@/components/composer';
import { SnoozeMenu, buildSnoozeOptions, CustomSnoozeDialog } from '@/components/list/SnoozeMenu';
import { useApp } from '@/components/providers/AppProvider';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  Icon,
  IconButton,
  Menu,
  Skeleton,
  useToast,
  type MenuItem,
} from '@/components/ui';
import buttonStyles from '@/components/ui/Button.module.css';
import type { Label, Mailbox, Message, Priority } from '@/lib/backend/types';
import { describeError } from '@/lib/i18n';
import { MessageView } from './MessageView';
import { openPrintView } from './printThread';
import { primaryMoveAction } from './reader-logic';
import './strings';
import styles from './ThreadReader.module.css';

export interface ThreadReaderProps {
  threadId: string;
  mailboxId?: string;
  onBack: () => void;
  onNavigate: (dir: 'next' | 'prev') => void;
  onRemoved: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

/**
 * Toolbar visibility stage based on container width and viewport width:
 * - stage 0 (phone < 600px viewport or very narrow container < 360px):
 *   Back, Archive, Delete, Star + "⋮"
 * - stage 1 (360..439px container): + Snooze
 * - stage 2 (440..519px container): + Mark unread
 * - stage 3 (520..599px container): + Spam
 * - stage 4 (>= 600px container): + Move & Labels (all actions fit)
 */
type ToolbarStage = 0 | 1 | 2 | 3 | 4;

function computeToolbarStage(containerWidth: number, viewportWidth: number): ToolbarStage {
  if (viewportWidth < 600 || containerWidth < 360) return 0;
  if (containerWidth < 440) return 1;
  if (containerWidth < 520) return 2;
  if (containerWidth < 600) return 3;
  return 4;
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

  const [messages, setMessages] = useState<Message[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingForever, setDeletingForever] = useState(false);
  const [cancellingScheduled, setCancellingScheduled] = useState(false);
  const [customSnoozeOpen, setCustomSnoozeOpen] = useState(false);
  const [toolbarStage, setToolbarStage] = useState<ToolbarStage>(4);
  const [isPhoneViewport, setIsPhoneViewport] = useState(false);
  const [showEarlier, setShowEarlier] = useState(false);
  const [expansion, setExpansion] = useState<{ expanded: boolean; version: number }>();
  const [firstUnread, setFirstUnread] = useState<string | null>(null);
  const [allowedImages, setAllowedImages] = useState<Set<string>>(() => new Set());
  const toolbarRef = useRef<HTMLDivElement>(null);
  const unreadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 699px)');
    const update = () => setIsPhoneViewport(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const showBackButton = isPhoneViewport || settings.readingPane === 'off';

  // Thread id marked read (or being marked read); reset on failure so a later load retries.
  const markedReadThreadRef = useRef<string | null>(null);
  // Thread currently shown; responses for any other thread are stale and ignored.
  const activeThreadRef = useRef<string>(threadId);

  useEffect(() => {
    const el = toolbarRef.current;
    if (!el || typeof window === 'undefined') return;
    const update = () => {
      const cw = el.clientWidth || window.innerWidth;
      const vw = window.innerWidth;
      setToolbarStage(computeToolbarStage(cw, vw));
    };
    update();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(update);
      ro.observe(el);
    }
    window.addEventListener('resize', update);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [loading, error, messages.length]);

  const markThreadRead = useCallback(
    async (requested: string, msgs: Message[], silent: boolean) => {
      if (markedReadThreadRef.current === requested) return;
      const unreadIds = msgs.filter((m) => !m.isRead).map((m) => m.id);
      if (unreadIds.length === 0) {
        markedReadThreadRef.current = requested;
        return;
      }
      markedReadThreadRef.current = requested;
      try {
        await backend.updateMessages(unreadIds, { isRead: true });
        if (activeThreadRef.current !== requested) return;
        setMessages((prev) =>
          prev.map((m) => (unreadIds.includes(m.id) ? { ...m, isRead: true } : m)),
        );
      } catch (err) {
        if (markedReadThreadRef.current === requested) markedReadThreadRef.current = null;
        if (!silent && activeThreadRef.current === requested) {
          toast({ message: describeError(lang, err), tone: 'error' });
        }
      }
    },
    [backend, lang, toast],
  );

  const loadThread = useCallback(
    async (silent = false) => {
      const requested = threadId;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      let msgs: Message[] = [];
      try {
        const [loaded, lbls, mbs] = await Promise.all([
          backend.getThread(requested),
          backend.listLabels(),
          backend.listMailboxes(),
        ]);
        if (activeThreadRef.current !== requested) return;
        msgs = loaded;
        if (!silent) {
          const index = loaded.findIndex((m) => !m.isRead);
          setFirstUnread(index >= 0 ? loaded[index]!.id : null);
          setShowEarlier(index > 0 && index < loaded.length - 2);
          setExpansion(undefined);
          setAllowedImages(new Set());
        }
        setMessages(loaded);
        setLabels(lbls);
        setMailboxes(mbs);
      } catch (err) {
        if (!silent && activeThreadRef.current === requested) setError(describeError(lang, err));
        return;
      } finally {
        if (!silent && activeThreadRef.current === requested) setLoading(false);
      }
      await markThreadRead(requested, msgs, silent);
    },
    [backend, threadId, lang, markThreadRead],
  );

  useEffect(() => {
    activeThreadRef.current = threadId;
    markedReadThreadRef.current = null;
    void loadThread(false);
  }, [threadId, loadThread]);

  useEffect(() => {
    return backend.onChange(() => {
      void loadThread(true);
    });
  }, [backend, loadThread]);

  useEffect(() => {
    if (!loading && firstUnread && unreadRef.current) {
      unreadRef.current.scrollIntoView({ block: 'nearest' });
      setFirstUnread(null);
    }
  }, [loading, firstUnread, showEarlier, messages]);

  const latestMessage = messages[messages.length - 1];
  const allIds = useMemo(() => messages.map((m) => m.id), [messages]);
  const userAddresses = useMemo(() => mailboxes.map((m) => m.address), [mailboxes]);

  const subject = latestMessage?.subject || messages[0]?.subject || t('reader.noSubject');
  const isStarred = messages.some((m) => m.isStarred);
  const isPinned = messages.some((m) => m.isPinned);
  const priority: Priority = latestMessage?.priority ?? 'normal';
  const viewFolder = searchParams.get('f');
  const isSpam = viewFolder === 'spam' || (!viewFolder && messages.length > 0 && messages.every((m) => m.folder === 'spam'));
  const isTrash = viewFolder === 'trash' || (!viewFolder && messages.length > 0 && messages.every((m) => m.folder === 'trash'));
  const allInTrashOrSpam = isTrash || isSpam;
  const isSnoozed = viewFolder === 'snoozed' || (!viewFolder && messages.length > 0 && messages.every((m) => m.folder === 'snoozed'));
  const isScheduled = viewFolder === 'scheduled' && messages.some((m) => m.folder === 'scheduled');

  const threadLabelIds = useMemo(() => {
    const set = new Set<string>();
    for (const m of messages) {
      for (const id of m.labelIds) set.add(id);
    }
    return set;
  }, [messages]);

  const threadLabels = useMemo(
    () => labels.filter((l) => threadLabelIds.has(l.id)),
    [labels, threadLabelIds],
  );

  const moveThread = useCallback(
    async (targetFolder: Message['folder'], toastKey: string, folderLabel?: string) => {
      const selected = isSnoozed && targetFolder === 'inbox'
        ? messages.filter((m) => m.folder === 'snoozed')
        : messages;
      if (selected.length === 0) return;
      const snapshot = selected.map((m) => ({
        id: m.id,
        folder: m.folder,
        snoozedUntil: m.snoozedUntil ?? null,
      }));
      try {
        await backend.updateMessages(selected.map((m) => m.id), { folder: targetFolder, snoozedUntil: null });
        onRemoved();
        toast({
          message: folderLabel ? t(toastKey, { folder: folderLabel }) : t(toastKey),
          tone: 'info',
          actionLabel: t('common.undo'),
          onAction: () => {
            // Restore folder and snoozedUntil together, grouped by their pair.
            const groups = new Map<
              string,
              { folder: Message['folder']; snoozedUntil: string | null; ids: string[] }
            >();
            for (const s of snapshot) {
              const key = `${s.folder}\u0000${s.snoozedUntil ?? ''}`;
              const group = groups.get(key) ?? {
                folder: s.folder,
                snoozedUntil: s.snoozedUntil,
                ids: [],
              };
              group.ids.push(s.id);
              groups.set(key, group);
            }
            for (const g of groups.values()) {
              void backend
                .updateMessages(g.ids, { folder: g.folder, snoozedUntil: g.snoozedUntil })
                .catch((err) => {
                  toast({ message: describeError(lang, err), tone: 'error' });
                });
            }
          },
        });
      } catch (err) {
        toast({ message: describeError(lang, err), tone: 'error' });
      }
    },
    [messages, backend, onRemoved, toast, t, lang, isSnoozed],
  );

  const handleDelete = useCallback(() => {
    if (isTrash) {
      setConfirmDeleteOpen(true);
    } else {
      void moveThread('trash', 'reader.toast.deleted');
    }
  }, [isTrash, moveThread]);

  const handleConfirmDeleteForever = useCallback(async () => {
    const trashIds = messages.filter((m) => m.folder === 'trash').map((m) => m.id);
    if (trashIds.length === 0 || !isTrash || deletingForever) return;
    setDeletingForever(true);
    try {
      await backend.deleteForever(trashIds);
      setConfirmDeleteOpen(false);
      toast({ message: t('reader.toast.deletedForever'), tone: 'info' });
      onRemoved();
    } catch (err) {
      toast({ message: describeError(lang, err), tone: 'error' });
    } finally {
      setDeletingForever(false);
    }
  }, [messages, backend, toast, t, onRemoved, lang, isTrash, deletingForever]);

  /**
   * Demo only: live sends are already handed to the provider and cannot be cancelled yet.
   * `MessagePatch` has no scheduled-time field and the demo backend only lets drafts
   * into Drafts, so each scheduled message is re-saved as a new draft (without a
   * scheduled time) and the scheduled copy is removed (trash, then delete forever).
   */
  const handleCancelScheduled = useCallback(async () => {
    if (backend.mode === 'live' || cancellingScheduled) return;
    const scheduled = messages.filter((m) => m.folder === 'scheduled');
    if (scheduled.length === 0) return;
    setCancellingScheduled(true);
    try {
      for (const m of scheduled) {
        await backend.saveDraft({
          mailboxId: m.mailboxId,
          to: m.to,
          cc: m.cc,
          bcc: m.bcc,
          subject: m.subject,
          html: m.htmlBody,
          text: m.textBody,
          inReplyToMessageId: m.inReplyTo,
          attachments: m.attachments,
        });
      }
      const ids = scheduled.map((m) => m.id);
      await backend.updateMessages(ids, { folder: 'trash' });
      await backend.deleteForever(ids);
      toast({ message: t('reader.scheduledCancelled'), tone: 'info' });
      onRemoved();
    } catch (err) {
      toast({ message: describeError(lang, err), tone: 'error' });
    } finally {
      setCancellingScheduled(false);
    }
  }, [backend, cancellingScheduled, messages, toast, t, lang, onRemoved]);

  const handleToggleStar = useCallback(async () => {
    if (allIds.length === 0 || allInTrashOrSpam) return;
    const next = !isStarred;
    const previous = new Map(messages.map((m) => [m.id, m.isStarred]));
    setMessages((prev) => prev.map((m) => ({ ...m, isStarred: next })));
    try {
      await backend.updateMessages(allIds, { isStarred: next });
      toast({
        message: t(next ? 'reader.toast.starred' : 'reader.toast.unstarred'),
        tone: 'info',
      });
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) => ({ ...m, isStarred: previous.get(m.id) ?? m.isStarred })),
      );
      toast({ message: describeError(lang, err), tone: 'error' });
    }
  }, [allIds, messages, isStarred, backend, toast, t, lang, allInTrashOrSpam]);

  const handleTogglePin = useCallback(async () => {
    if (allIds.length === 0) return;
    const next = !isPinned;
    setMessages((prev) => prev.map((m) => ({ ...m, isPinned: next })));
    try {
      await backend.updateMessages(allIds, { isPinned: next });
      toast({
        message: t(next ? 'reader.toast.pinned' : 'reader.toast.unpinned'),
        tone: 'info',
      });
    } catch (err) {
      setMessages((prev) => prev.map((m) => ({ ...m, isPinned: !next })));
      toast({ message: describeError(lang, err), tone: 'error' });
    }
  }, [allIds, isPinned, backend, toast, t, lang]);

  const handlePriority = useCallback(
    async (next: Priority) => {
      if (allIds.length === 0) return;
      const previous = new Map(messages.map((m) => [m.id, m.priority]));
      setMessages((prev) => prev.map((m) => ({ ...m, priority: next })));
      try {
        await backend.updateMessages(allIds, { priority: next });
        toast({ message: t('reader.toast.priority'), tone: 'info' });
      } catch (err) {
        setMessages((prev) =>
          prev.map((m) => ({ ...m, priority: previous.get(m.id) ?? m.priority })),
        );
        toast({ message: describeError(lang, err), tone: 'error' });
      }
    },
    [allIds, messages, backend, toast, t, lang],
  );

  const handleMarkUnread = useCallback(async () => {
    if (!latestMessage) return;
    try {
      await backend.updateMessages([latestMessage.id], { isRead: false });
      toast({ message: t('reader.toast.markedUnread'), tone: 'info' });
      onBack();
    } catch (err) {
      toast({ message: describeError(lang, err), tone: 'error' });
    }
  }, [latestMessage, backend, toast, t, onBack, lang]);

  const handleSnooze = useCallback(
    async (isoUntil: string) => {
      if (allIds.length === 0) return;
      const snapshot = messages.map((m) => ({
        id: m.id,
        folder: m.folder,
        snoozedUntil: m.snoozedUntil ?? null,
      }));
      try {
        await backend.updateMessages(allIds, { folder: 'snoozed', snoozedUntil: isoUntil });
        onRemoved();
        toast({
          message: t('reader.toast.snoozed'),
          tone: 'info',
          actionLabel: t('common.undo'),
          onAction: () => {
            const groups = new Map<string, { folder: Message['folder']; snoozedUntil: string | null; ids: string[] }>();
            for (const s of snapshot) {
              const key = `${s.folder}\u0000${s.snoozedUntil ?? ''}`;
              const group = groups.get(key) ?? { folder: s.folder, snoozedUntil: s.snoozedUntil, ids: [] };
              group.ids.push(s.id);
              groups.set(key, group);
            }
            void Promise.all(Array.from(groups.values(), (group) =>
              backend.updateMessages(group.ids, { folder: group.folder, snoozedUntil: group.snoozedUntil }),
            )).then(() => loadThread(true)).catch((err) => {
              toast({ message: describeError(lang, err), tone: 'error' });
            });
          },
        });
      } catch (err) {
        toast({ message: describeError(lang, err), tone: 'error' });
      }
    },
    [allIds, messages, backend, onRemoved, toast, t, lang, loadThread],
  );

  const handleToggleLabel = useCallback(
    async (labelId: string) => {
      if (allIds.length === 0) return;
      const has = threadLabelIds.has(labelId);
      try {
        await backend.updateMessages(
          allIds,
          has ? { labelIdsRemove: [labelId] } : { labelIdsAdd: [labelId] },
        );
        setMessages((prev) =>
          prev.map((m) => ({
            ...m,
            labelIds: has
              ? m.labelIds.filter((id) => id !== labelId)
              : Array.from(new Set([...m.labelIds, labelId])),
          })),
        );
        toast({ message: t('reader.toast.labelsUpdated'), tone: 'info' });
      } catch (err) {
        toast({ message: describeError(lang, err), tone: 'error' });
      }
    },
    [allIds, threadLabelIds, backend, toast, t, lang],
  );

  const handleReply = useCallback(
    (msg: Message) => {
      composer.open({ mode: 'reply', message: msg, mailboxId: mailboxId ?? msg.mailboxId });
    },
    [composer, mailboxId],
  );

  const handleReplyAll = useCallback(
    (msg: Message) => {
      composer.open({ mode: 'replyAll', message: msg, mailboxId: mailboxId ?? msg.mailboxId });
    },
    [composer, mailboxId],
  );

  const handleForward = useCallback(
    (msg: Message) => {
      composer.open({ mode: 'forward', message: msg, mailboxId: mailboxId ?? msg.mailboxId });
    },
    [composer, mailboxId],
  );

  const handlePrint = useCallback(() => {
    try {
      const ok = openPrintView(
        subject,
        messages,
        lang,
        t,
        settings.loadRemoteImages === 'always',
        allowedImages,
        () => toast({ message: t('reader.toast.printBlocked'), tone: 'error' }),
      );
      if (!ok) toast({ message: t('reader.toast.printBlocked'), tone: 'error' });
    } catch (err) {
      toast({ message: describeError(lang, err), tone: 'error' });
    }
  }, [subject, messages, lang, t, settings.loadRemoteImages, toast, allowedImages]);

  // Reader keyboard shortcuts: r, a, f, e, #, s
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;
      if (document.querySelector('dialog[open], [role="menu"], [role="dialog"][aria-modal="true"]')) return;
      if (e.target instanceof Element && e.target.closest('#mail-list, #mail-sidebar')) return;
      if (!latestMessage) return;

      switch (e.key) {
        case 'r':
          e.preventDefault();
          handleReply(latestMessage);
          break;
        case 'a':
          e.preventDefault();
          handleReplyAll(latestMessage);
          break;
        case 'f':
          e.preventDefault();
          handleForward(latestMessage);
          break;
        case 'e': {
          // Same action as the primary toolbar button (Move to Inbox in Snoozed).
          e.preventDefault();
          const primary = primaryMoveAction(isSnoozed);
          void moveThread(primary.folder, primary.toastKey);
          break;
        }
        case '#':
          e.preventDefault();
          handleDelete();
          break;
        case 's':
          if (allInTrashOrSpam) break;
          e.preventDefault();
          void handleToggleStar();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    latestMessage,
    handleReply,
    handleReplyAll,
    handleForward,
    moveThread,
    handleDelete,
    handleToggleStar,
    allInTrashOrSpam,
    isSnoozed,
  ]);

  const moveItems: MenuItem[] = useMemo(
    () => [
      {
        id: 'move-inbox',
        label: t('reader.folder.inbox'),
        icon: 'inbox',
        onSelect: () => void moveThread('inbox', 'reader.toast.moved', t('reader.folder.inbox')),
      },
      {
        id: 'move-archive',
        label: t('reader.folder.archive'),
        icon: 'archive',
        onSelect: () => void moveThread('archive', 'reader.toast.moved', t('reader.folder.archive')),
      },
      {
        id: 'move-spam',
        label: t('reader.folder.spam'),
        icon: 'alert',
        onSelect: () => void moveThread('spam', 'reader.toast.moved', t('reader.folder.spam')),
      },
      {
        id: 'move-trash',
        label: t('reader.folder.trash'),
        icon: 'trash',
        danger: true,
        onSelect: () => void moveThread('trash', 'reader.toast.moved', t('reader.folder.trash')),
      },
    ],
    [moveThread, t],
  );

  const labelItems: MenuItem[] = useMemo(
    () =>
      labels.map((l) => ({
        id: `label-${l.id}`,
        label: l.name,
        checked: threadLabelIds.has(l.id),
        onSelect: () => void handleToggleLabel(l.id),
      })),
    [labels, threadLabelIds, handleToggleLabel],
  );

  const showSnoozeInline = toolbarStage >= 1;
  const showUnreadInline = toolbarStage >= 2;
  const showSpamInline = toolbarStage >= 3;
  const showMoveAndLabelsInline = toolbarStage >= 4;

  const moreItems: MenuItem[] = useMemo(() => {
    const items: MenuItem[] = [];

    // Overflowed primary/secondary toolbar actions in priority order:
    // snooze, mark unread, spam, move/label
    if (!showSnoozeInline) {
      for (const option of buildSnoozeOptions(t, lang, new Date())) {
        items.push({
          id: `ov-snooze-${option.id}`,
          icon: option.date ? 'alarm' : 'edit',
          label: `${t('reader.snooze')}: ${option.label}`,
          onSelect: () => option.date ? void handleSnooze(option.date.toISOString()) : setCustomSnoozeOpen(true),
        });
      }
    }

    if (!showUnreadInline) {
      items.push({
        id: 'unread',
        label: t('reader.markUnread'),
        onSelect: () => void handleMarkUnread(),
      });
    }

    if (!showSpamInline) {
      items.push({
        id: 'ov-spam',
        icon: 'alert',
        label: t(isSpam ? 'reader.notSpam' : 'reader.spam'),
        onSelect: () =>
          void moveThread(
            isSpam ? 'inbox' : 'spam',
            isSpam ? 'reader.toast.notSpam' : 'reader.toast.spam',
          ),
      });
    }

    if (!showMoveAndLabelsInline) {
      if (items.length > 0) items.push({ id: 'sep-ov-move', separator: true });
      for (const m of moveItems) {
        if ('separator' in m) continue;
        items.push({
          ...m,
          id: `ov-${m.id}`,
          label: `${t('reader.move')}: ${m.label}`,
        });
      }
      if (labelItems.length > 0) {
        items.push({ id: 'sep-ov-labels', separator: true });
        for (const l of labelItems) {
          if ('separator' in l) continue;
          items.push({
            ...l,
            id: `ov-${l.id}`,
            icon: 'tag',
          });
        }
      }
    }

    if (items.length > 0) {
      items.push({ id: 'sep-ov-end', separator: true });
    }

    items.push(
      {
        id: 'expand-all',
        label: t('reader.expandAll'),
        disabled: messages.length < 2,
        onSelect: () => {
          setShowEarlier(true);
          setExpansion((prev) => ({ expanded: true, version: (prev?.version ?? 0) + 1 }));
        },
      },
      {
        id: 'collapse-all',
        label: t('reader.collapseAll'),
        disabled: messages.length < 2,
        onSelect: () => {
          setShowEarlier(false);
          setExpansion((prev) => ({ expanded: false, version: (prev?.version ?? 0) + 1 }));
        },
      },
      {
        id: 'pin',
        label: t(isPinned ? 'reader.unpin' : 'reader.pin'),
        icon: 'pin',
        checked: isPinned,
        onSelect: () => void handleTogglePin(),
      },
      {
        id: 'prio-high',
        label: t('reader.priority.high'),
        checked: priority === 'high',
        onSelect: () => void handlePriority('high'),
      },
      {
        id: 'prio-normal',
        label: t('reader.priority.normal'),
        checked: priority === 'normal',
        onSelect: () => void handlePriority('normal'),
      },
      {
        id: 'prio-low',
        label: t('reader.priority.low'),
        checked: priority === 'low',
        onSelect: () => void handlePriority('low'),
      },
      { id: 'sep-1', separator: true },
    );

    if (showUnreadInline) {
      items.push({
        id: 'unread',
        label: t('reader.markUnread'),
        onSelect: () => void handleMarkUnread(),
      });
    }

    items.push(
      {
        id: 'print',
        label: t('reader.print'),
        icon: 'file',
        onSelect: handlePrint,
      },
      { id: 'sep-2', separator: true },
      {
        id: 'prev',
        label: t('reader.prev'),
        icon: 'chevron-left',
        shortcut: 'k',
        onSelect: () => onNavigate('prev'),
      },
      {
        id: 'next',
        label: t('reader.next'),
        icon: 'chevron-right',
        shortcut: 'j',
        onSelect: () => onNavigate('next'),
      },
    );

    return items;
  }, [
    showSnoozeInline,
    showUnreadInline,
    showSpamInline,
    showMoveAndLabelsInline,
    t,
    lang,
    handleSnooze,
    handleMarkUnread,
    isSpam,
    moveThread,
    moveItems,
    labelItems,
    isPinned,
    handleTogglePin,
    priority,
    handlePriority,
    handlePrint,
    onNavigate,
    messages.length,
  ]);

  if (loading) {
    return (
      <section className={styles.root} aria-busy="true" aria-label={t('common.loading')}>
        <div className={styles.toolbar} ref={toolbarRef}>
          {showBackButton && <IconButton icon="chevron-left" label={t('reader.back')} onClick={onBack} />}
          <Skeleton width={180} height={24} />
        </div>
        <div className={styles.scrollBody}>
          <div className={styles.skeletonHeader}>
            <Skeleton width="65%" height={28} />
            <Skeleton width={100} height={20} />
          </div>
          <div className={styles.skeletonCard}>
            <Skeleton lines={4} height={16} />
          </div>
          <div className={styles.skeletonCard}>
            <Skeleton lines={3} height={16} />
          </div>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className={styles.root}>
        <div className={styles.toolbar} ref={toolbarRef}>
          {showBackButton && <IconButton icon="chevron-left" label={t('reader.back')} onClick={onBack} />}
        </div>
        <div className={styles.stateCenter}>
          <EmptyState
            icon="alert"
            title={t('reader.loadError.title')}
            text={error}
            action={
              <Button variant="primary" icon="refresh" onClick={() => void loadThread(false)}>
                {t('common.retry')}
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
          {showBackButton && <IconButton icon="chevron-left" label={t('reader.back')} onClick={onBack} />}
        </div>
        <div className={styles.stateCenter}>
          <EmptyState
            icon="inbox"
            title={t('reader.notFound.title')}
            text={t('reader.notFound.text')}
            action={
              <Button variant="secondary" icon="chevron-left" onClick={onBack}>
                {t('reader.back')}
              </Button>
            }
          />
        </div>
      </section>
    );
  }

  return (
    <section className={styles.root} aria-label={subject}>
      <header className={styles.toolbar} ref={toolbarRef} role="toolbar" aria-label={t('reader.toolbar')}>
        <div className={styles.toolbarGroup}>
          {showBackButton && <IconButton icon="chevron-left" label={t('reader.back')} onClick={onBack} />}
          <IconButton
            icon={isSnoozed ? 'inbox' : 'archive'}
            label={`${t(isSnoozed ? 'reader.moveInbox' : 'reader.archive')} (e)`}
            onClick={() => {
              const primary = primaryMoveAction(isSnoozed);
              void moveThread(primary.folder, primary.toastKey);
            }}
          />
          <IconButton
            icon="trash"
            label={
              isTrash
                ? `${t('reader.deleteForever')} (#)`
                : `${t('reader.delete')} (#)`
            }
            onClick={handleDelete}
          />
          {!allInTrashOrSpam && <IconButton
            icon={isStarred ? 'star-filled' : 'star'}
            label={`${t(isStarred ? 'reader.unstar' : 'reader.star')} (s)`}
            pressed={isStarred}
            onClick={() => void handleToggleStar()}
          />}
          {showSnoozeInline && (
            <>
              <span className={styles.divider} aria-hidden="true" />
              <SnoozeMenu onPick={(iso) => void handleSnooze(iso)} />
            </>
          )}
          {showUnreadInline && (
            <button
              type="button"
              className={[buttonStyles.button, buttonStyles.iconButton, buttonStyles.ghost, buttonStyles.md].join(' ')}
              aria-label={t('reader.markUnread')}
              title={t('reader.markUnread')}
              onClick={() => void handleMarkUnread()}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <path d="m3 6 9 7 9-7" />
                <circle cx="19" cy="5" r="3" fill="currentColor" />
              </svg>
            </button>
          )}
          {showSpamInline && (
            <IconButton
              icon="alert"
              label={t(isSpam ? 'reader.notSpam' : 'reader.spam')}
              onClick={() =>
                void moveThread(
                  isSpam ? 'inbox' : 'spam',
                  isSpam ? 'reader.toast.notSpam' : 'reader.toast.spam',
                )
              }
            />
          )}
          {showMoveAndLabelsInline && (
            <>
              <span className={styles.divider} aria-hidden="true" />
              <Menu label={t('reader.move')} icon="inbox" items={moveItems} />
              {labels.length > 0 && (
                <Menu label={t('reader.labels')} icon="tag" items={labelItems} />
              )}
            </>
          )}
        </div>
        <div className={styles.toolbarGroup}>
          <Menu label={t('reader.more')} icon="more" items={moreItems} />
        </div>
      </header>

      <div className={styles.scrollBody}>
        {isSpam && (
          <div className={styles.spamBanner} role="alert">
            <div className={styles.spamBannerText}>
              <Icon name="alert" size={20} />
              <span>{t('reader.spamBanner')}</span>
            </div>
            <div className={styles.spamBannerActions}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void moveThread('inbox', 'reader.toast.notSpam')}
              >
                {t('reader.notSpam')}
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleDelete}
              >
                {t('reader.delete')}
              </Button>
            </div>
          </div>
        )}

        <div className={styles.threadHeader}>
          <h1 className={styles.subject}>{subject}</h1>
          <div className={styles.badges}>
            <Badge tone="neutral">
              {messages.length === 1
                ? t('reader.messageCountOne')
                : t('reader.messageCount', { count: messages.length })}
            </Badge>
            {priority === 'high' && <Badge tone="danger">{t('reader.priority.high')}</Badge>}
            {threadLabels.map((lbl) => (
              <Badge key={lbl.id} color={lbl.color}>
                {lbl.name}
              </Badge>
            ))}
          </div>
        </div>

        {isScheduled && backend.mode !== 'live' && (
          <Button variant="secondary" icon="x" loading={cancellingScheduled} onClick={() => void handleCancelScheduled()}>
            {t('reader.cancelScheduled')}
          </Button>
        )}

        <div className={styles.messages}>
          {messages.map((msg, idx) => {
            const hidden = messages.length > 3 && idx > 0 && idx < messages.length - 2 && !showEarlier;
            if (hidden) return idx === 1 ? (
              <button key="earlier" type="button" className={styles.earlier} onClick={() => setShowEarlier(true)}>
                {t('reader.earlierMessages', { count: messages.length - 3 })}
              </button>
            ) : null;
            return (
            <div key={msg.id} ref={msg.id === firstUnread ? unreadRef : undefined}>
            <MessageView
              message={msg}
              defaultExpanded={idx === messages.length - 1 || msg.id === firstUnread}
              isLatest={idx === messages.length - 1}
              canCollapse={messages.length > 1}
              userAddresses={userAddresses}
              expansion={expansion}
              allowImagesLocal={allowedImages.has(msg.id)}
              onAllowImages={(id) => setAllowedImages((prev) => new Set(prev).add(id))}
              onReply={handleReply}
              onReplyAll={handleReplyAll}
              onForward={handleForward}
            />
            </div>
          ); })}
        </div>

        {latestMessage && (
          <div className={styles.desktopReplyBar}>
            <Button variant="secondary" icon="reply" onClick={() => handleReply(latestMessage)}>
              {t('reader.reply')}
            </Button>
            <Button variant="secondary" icon="reply-all" onClick={() => handleReplyAll(latestMessage)}>
              {t('reader.replyAll')}
            </Button>
            <Button variant="secondary" icon="forward" onClick={() => handleForward(latestMessage)}>
              {t('reader.forward')}
            </Button>
          </div>
        )}
      </div>

      {latestMessage && (
        <div className={styles.phoneBottomBar} role="toolbar" aria-label={t('reader.replyToolbar')}>
          <button
            type="button"
            className={styles.phoneAction}
            aria-label={t('reader.reply')}
            onClick={() => handleReply(latestMessage)}
          >
            <Icon name="reply" size={20} />
            <span className={styles.phoneActionLabel}>{t('reader.reply')}</span>
          </button>
          <button
            type="button"
            className={styles.phoneAction}
            aria-label={t('reader.replyAll')}
            onClick={() => handleReplyAll(latestMessage)}
          >
            <Icon name="reply-all" size={20} />
            <span className={styles.phoneActionLabel}>{t('reader.replyAllShort')}</span>
          </button>
          <button
            type="button"
            className={styles.phoneAction}
            aria-label={t('reader.forward')}
            onClick={() => handleForward(latestMessage)}
          >
            <Icon name="forward" size={20} />
            <span className={styles.phoneActionLabel}>{t('reader.forward')}</span>
          </button>
        </div>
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
        onClose={() => { if (!deletingForever) setConfirmDeleteOpen(false); }}
        title={t('reader.confirmDeleteTitle')}
        description={t('reader.confirmDeleteText')}
        size="sm"
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="secondary" disabled={deletingForever} onClick={() => setConfirmDeleteOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              autoFocus
              loading={deletingForever}
              onClick={() => void handleConfirmDeleteForever()}
            >
              {t('reader.deleteForever')}
            </Button>
          </>
        }
      />
    </section>
  );
}
