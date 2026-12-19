// What AppShell's callbacks and key handler need to read at call time, and the
// id of the list they point at. Used by AppShell and its hooks.

import type { ThreadListData } from "@/components/list";
import type { MailView, ViewPatch } from "./view";

export const LIST_ID = "mail-list";

export interface ShellState {
  view: MailView;
  navigate: (patch: ViewPatch, opts?: { replace?: boolean }) => void;
  /** Ids of the listed threads, top to bottom. */
  order: string[];
  activeId?: string;
  selection: Set<string>;
  isPhone: boolean;
  data: ThreadListData;
  reading: boolean;
  drawerOpen: boolean;
  reloadCounts: () => void;
}
