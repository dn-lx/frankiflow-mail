// Types of the list actions, and two small rules about the sidebar counts. Used by
// useThreadActions and its hooks.

import type { Folder, Label, Priority } from "@/lib/backend/types";
import { isConcreteFolder, type ConcreteFolder } from "@/lib/mail/threads";
import type { ThreadListData } from "./use-thread-list";

export interface ThreadActions {
  archive: (ids: readonly string[]) => void;
  trash: (ids: readonly string[]) => void;
  spam: (ids: readonly string[]) => void;
  move: (ids: readonly string[], folder: ConcreteFolder) => void;
  snooze: (ids: readonly string[], isoUntil: string) => void;
  setRead: (ids: readonly string[], read: boolean) => void;
  setStarred: (ids: readonly string[], starred: boolean) => void;
  setPinned: (ids: readonly string[], pinned: boolean) => void;
  setPriority: (ids: readonly string[], priority: Priority) => void;
  setLabel: (ids: readonly string[], labelId: string, add: boolean) => void;
  deleteForever: (ids: readonly string[]) => Promise<void>;
  /** Demo only: scheduled messages of these threads go back to Drafts (no-op in live mode). */
  cancelScheduled: (ids: readonly string[]) => void;
}

export interface ThreadActionOptions {
  data: ThreadListData;
  folder: Folder;
  labelId?: string;
  labels: Label[];
  /** Called synchronously before threads disappear from the current view. */
  onRemoved: (ids: readonly string[]) => void;
  /** Optimistic change of the sidebar unread counts (applied right away). */
  onCountsDelta?: (delta: CountDelta) => void;
  /** Called after every write (and undo) so the sidebar counts can refresh without delay. */
  onWritten?: () => void;
}

export type CountDelta = Partial<Record<Folder, number>>;

/** Folders whose sidebar count is an unread count (drafts / scheduled show totals). */
export function unreadCounted(f: Folder): boolean {
  return isConcreteFolder(f) && f !== "drafts" && f !== "scheduled";
}

/** The change that takes `delta` back. */
export function invertDelta(delta: CountDelta): CountDelta {
  const back: CountDelta = {};
  for (const [folder, value] of Object.entries(delta) as [Folder, number][])
    back[folder] = -value;
  return back;
}
