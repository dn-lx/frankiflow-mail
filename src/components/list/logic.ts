// Pure logic helpers for the thread list. No JSX, no path aliases (tested in Node).

import type { Folder, ThreadSummary } from '../../lib/backend/types.ts';

export type ConcreteFolder = Exclude<Folder, 'starred' | 'all'>;
export type PrimaryActionIcon = 'inbox' | 'archive' | 'x';

export const MOVE_TARGETS: readonly ConcreteFolder[] = ['inbox', 'archive'];
export const MAX_FILTER_AUTOLOAD = 250;

/** "Delete forever" exists only in Trash; Delete in Spam moves to Trash. */
export function isDeleteForever(folder: Folder): boolean {
  return folder === 'trash';
}

export type BackendMode = 'demo' | 'live';
export interface PrimaryAction { target: ConcreteFolder; labelKey: string; icon: PrimaryActionIcon }

/**
 * "Cancel scheduled send" (back to Drafts) in the Scheduled folder. Live mode cancels at the
 * provider (send-mail `cancel-scheduled`); `mode` stays a parameter for callers and tests.
 */
export function canCancelScheduled(folder: Folder, _mode: BackendMode): boolean {
  return folder === 'scheduled';
}

/**
 * Where the row's primary action goes in a folder, and how it is labelled.
 * With a mode, returns null when no primary action is offered (Scheduled in live mode).
 * Without a mode (shell keyboard shortcut), demo semantics apply; useThreadActions
 * refuses to cancel a scheduled send in live mode.
 */
export function primaryActionFor(folder: Folder): PrimaryAction;
export function primaryActionFor(folder: Folder, mode: BackendMode): PrimaryAction | null;
export function primaryActionFor(folder: Folder, mode: BackendMode = 'demo'): PrimaryAction | null {
  if (folder === 'trash') return { target: 'inbox', labelKey: 'list.restore', icon: 'inbox' };
  if (folder === 'spam') return { target: 'inbox', labelKey: 'list.notSpam', icon: 'inbox' };
  if (folder === 'archive' || folder === 'snoozed') return { target: 'inbox', labelKey: 'list.moveTo', icon: 'inbox' };
  if (folder === 'scheduled') {
    return canCancelScheduled(folder, mode) ? { target: 'drafts', labelKey: 'list.cancelScheduled', icon: 'x' } : null;
  }
  return { target: 'archive', labelKey: 'list.archive', icon: 'archive' };
}

/** Star is hidden in Spam and Trash. */
export function hidesStar(folder: Folder): boolean {
  return folder === 'spam' || folder === 'trash';
}

export function canEmptyFolder(
  folder: Folder,
  opts: { labelId?: string; search?: string; filter?: unknown; count: number },
): boolean {
  return (folder === 'spam' || folder === 'trash') && !opts.labelId && !opts.search && !opts.filter && opts.count > 0;
}

export function shouldAutoLoadFiltered(opts: {
  filter?: unknown;
  status: string;
  filteredCount: number;
  loadedCount: number;
  hasMore: boolean;
  loadingMore: boolean;
  loadMoreFailed: boolean;
  maxLoaded?: number;
}): boolean {
  return (
    Boolean(opts.filter) &&
    opts.status === 'ready' &&
    opts.filteredCount === 0 &&
    opts.hasMore &&
    !opts.loadingMore &&
    !opts.loadMoreFailed &&
    opts.loadedCount < (opts.maxLoaded ?? MAX_FILTER_AUTOLOAD)
  );
}

export function bulkSelectionState(
  selected: readonly Pick<ThreadSummary, 'unreadCount' | 'isPinned' | 'priority'>[],
): { anyUnread: boolean; allPinned: boolean; allImportant: boolean } {
  return {
    anyUnread: selected.some((th) => th.unreadCount > 0),
    allPinned: selected.length > 0 && selected.every((th) => th.isPinned),
    allImportant: selected.length > 0 && selected.every((th) => th.priority === 'high'),
  };
}
