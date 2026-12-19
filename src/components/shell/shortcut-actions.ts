// What each mail screen keyboard shortcut does, without the event wiring.
// Used by useShellShortcuts.

import type { Dispatch, SetStateAction } from "react";
import {
  focusThreadRow,
  primaryActionFor,
  type ThreadActions,
} from "@/components/list";
import type { BackendMode } from "@/components/list/logic";
import { runPrimaryAction } from "@/components/list/run-primary-action";
import type { Folder, ThreadSummary } from "@/lib/backend/types";
import { neighbourId } from "@/lib/mail/threads";
import type { ShellState } from "./shell-state";

const G_TARGETS: Record<string, Folder> = {
  i: "inbox",
  s: "starred",
  d: "drafts",
  t: "sent",
};

export interface ShortcutHandlers {
  mode: BackendMode;
  actions: ThreadActions;
  backToList: () => void;
  compose: () => void;
  focusSearch: () => void;
  navigateThread: (dir: "next" | "prev") => void;
  openThread: (thread: ThreadSummary) => void;
  setActiveId: (id: string) => void;
  setSelection: Dispatch<SetStateAction<Set<string>>>;
  openHelp: () => void;
}

// Single-letter shortcuts must not fire while the user is typing.
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  )
    return true;
  if (target instanceof HTMLInputElement) {
    return ![
      "checkbox",
      "radio",
      "button",
      "submit",
      "reset",
      "range",
      "color",
    ].includes(target.type);
  }
  return false;
}

function isInteractive(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    !!target.closest(
      'a[href], button, input, select, textarea, [role="menuitem"], [role="separator"]',
    )
  );
}

/** True for keys that belong to a text field, menu or dialog, not to the mail screen. */
export function isShortcutBlocked(e: KeyboardEvent): boolean {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return true;
  if (isTypingTarget(e.target)) return true;
  if (
    e.target instanceof HTMLElement &&
    e.target.closest(
      '[role="menu"], dialog, [role="dialog"][aria-modal="true"]',
    )
  )
    return true;
  return !!document.querySelector(
    'dialog[open], [role="dialog"][aria-modal="true"]',
  );
}

/** The key after "g": jumps to a folder. */
export function runGoToShortcut(e: KeyboardEvent, state: ShellState): void {
  const folder = G_TARGETS[e.key];
  if (!folder) return;
  e.preventDefault();
  state.navigate({ folder, labelId: null, search: null, threadId: null });
}

// j / k: moves the open thread while reading, otherwise the focused row.
function step(
  dir: "next" | "prev",
  state: ShellState,
  handlers: ShortcutHandlers,
): void {
  if (state.reading) {
    handlers.navigateThread(dir);
    return;
  }
  const from =
    state.activeId && state.order.includes(state.activeId)
      ? state.activeId
      : undefined;
  const id = neighbourId(state.order, from, dir);
  if (!id) return;
  handlers.setActiveId(id);
  focusThreadRow(id);
  if (
    dir === "next" &&
    state.order.indexOf(id) >= state.order.length - 3 &&
    state.data.hasMore
  )
    state.data.loadMore();
}

function activeRowId(state: ShellState): string | undefined {
  return state.activeId && state.order.includes(state.activeId)
    ? state.activeId
    : state.order[0];
}

/** Shortcuts that work everywhere on the screen. Returns false if the key is not one of them. */
export function runScreenShortcut(
  e: KeyboardEvent,
  state: ShellState,
  handlers: ShortcutHandlers,
): boolean {
  switch (e.key) {
    case "j":
    case "k":
      e.preventDefault();
      step(e.key === "j" ? "next" : "prev", state, handlers);
      return true;
    case "Enter":
      if (isInteractive(e.target)) return true;
    // falls through
    case "o": {
      const active = activeRowId(state);
      const thread = state.data.threads.find((th) => th.id === active);
      if (thread) {
        e.preventDefault();
        handlers.openThread(thread);
      }
      return true;
    }
    case "x": {
      const id = activeRowId(state);
      if (!id) return true;
      e.preventDefault();
      handlers.setSelection((selection) => {
        const next = new Set(selection);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      return true;
    }
    case "u":
      if (state.view.threadId) {
        e.preventDefault();
        handlers.backToList();
      }
      return true;
    case "c":
      e.preventDefault();
      handlers.compose();
      return true;
    case "/":
      e.preventDefault();
      handlers.focusSearch();
      return true;
    case "?":
      e.preventDefault();
      handlers.openHelp();
      return true;
    case "Escape":
      if (state.selection.size > 0) {
        e.preventDefault();
        handlers.setSelection(new Set());
      }
      return true;
    default:
      return false;
  }
}

/** e, # and s on the selected rows (or the focused one). Only used while no thread is open. */
export function runListShortcut(
  e: KeyboardEvent,
  state: ShellState,
  handlers: ShortcutHandlers,
): void {
  const { actions, setSelection } = handlers;
  const active = activeRowId(state);
  let ids: string[] = active ? [active] : [];
  if (state.selection.size > 0)
    ids = state.order.filter((id) => state.selection.has(id));
  if (ids.length === 0) return;

  if (e.key === "e") {
    e.preventDefault();
    const primary = primaryActionFor(state.view.folder, handlers.mode);
    if (!primary) return;
    setSelection(new Set());
    runPrimaryAction(actions, state.view.folder, primary, ids);
  } else if (e.key === "#") {
    if (state.view.folder === "trash") return; // permanent delete only via the confirm dialog
    e.preventDefault();
    setSelection(new Set());
    actions.trash(ids);
  } else if (e.key === "s") {
    e.preventDefault();
    const threads = state.data.threads.filter((th) => ids.includes(th.id));
    actions.setStarred(
      ids,
      threads.some((th) => !th.isStarred),
    );
  }
}
