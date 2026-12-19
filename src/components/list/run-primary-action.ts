// Runs a folder's main row action (archive, restore, cancel a scheduled send) on
// threads. Used by the row buttons, the bulk bar and the "e" shortcut.

import type { Folder } from "@/lib/backend/types";
import type { PrimaryAction } from "./logic";
import type { ThreadActions } from "./use-thread-actions";

export function runPrimaryAction(
  actions: ThreadActions,
  folder: Folder,
  primary: PrimaryAction,
  ids: string[],
): void {
  if (primary.target === "archive") actions.archive(ids);
  else if (folder === "scheduled") actions.cancelScheduled(ids);
  else actions.move(ids, primary.target);
}
