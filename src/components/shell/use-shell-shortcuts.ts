"use client";

// Global keyboard shortcuts of the mail screen (the reader handles r a f e # s
// while a thread is open). Used by AppShell.

import { useEffect, type MutableRefObject } from "react";
import type { ShellState } from "./shell-state";
import {
  isShortcutBlocked,
  runGoToShortcut,
  runListShortcut,
  runScreenShortcut,
  type ShortcutHandlers,
} from "./shortcut-actions";

const G_TIMEOUT_MS = 1500;

export function useShellShortcuts(
  stateRef: MutableRefObject<ShellState>,
  {
    mode,
    actions,
    backToList,
    compose,
    focusSearch,
    navigateThread,
    openThread,
    setActiveId,
    setSelection,
    openHelp,
  }: ShortcutHandlers,
): void {
  useEffect(() => {
    const handlers = {
      mode,
      actions,
      backToList,
      compose,
      focusSearch,
      navigateThread,
      openThread,
      setActiveId,
      setSelection,
      openHelp,
    };
    let gPending = false;
    let gTimer: number | undefined;
    const onKey = (e: KeyboardEvent) => {
      if (isShortcutBlocked(e)) return;
      const state = stateRef.current;
      if (state.drawerOpen) return;

      if (gPending) {
        gPending = false;
        window.clearTimeout(gTimer);
        runGoToShortcut(e, state);
        return;
      }
      if (e.key === "g") {
        gPending = true;
        gTimer = window.setTimeout(() => {
          gPending = false;
        }, G_TIMEOUT_MS);
        return;
      }
      if (runScreenShortcut(e, state, handlers)) return;
      // The reader owns the list keys while a thread is open.
      if (!state.reading) runListShortcut(e, state, handlers);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(gTimer);
      window.removeEventListener("keydown", onKey);
    };
  }, [
    stateRef,
    mode,
    actions,
    backToList,
    compose,
    focusSearch,
    navigateThread,
    openThread,
    setActiveId,
    setSelection,
    openHelp,
  ]);
}
