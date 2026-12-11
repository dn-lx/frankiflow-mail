// Asks before the user leaves (reload, close, Back) with unsaved changes.
import { useEffect, useRef } from "react";
import "./strings";
import { pushGuardEntry, isGuardState } from "./history-guard";
import type { RefObject, Dispatch, SetStateAction } from "react";

export function useUnsavedChangesGuard({
  hasUnsavedChanges,
  leavingRef,
  disarmingRef,
  guardArmedRef,
  setPendingExit,
  setLeaveDialogOpen,
  savedTimer,
  backFallbackTimer,
}: {
  hasUnsavedChanges: boolean;
  leavingRef: RefObject<boolean>;
  disarmingRef: RefObject<boolean>;
  guardArmedRef: RefObject<boolean>;
  setPendingExit: Dispatch<
    SetStateAction<
      | { type: "href"; href: string }
      | { type: "signout" }
      | { type: "back" }
      | null
    >
  >;
  setLeaveDialogOpen: Dispatch<SetStateAction<boolean>>;
  savedTimer: RefObject<number | undefined>;
  backFallbackTimer: RefObject<number | undefined>;
}) {
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (leavingRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Browser Back: while there are unsaved changes, one guard history entry sits on top of this page.
  // Going back from it lands on this page again (same URL); the guard is re-armed and the leave
  // dialog asks first. "Discard" then goes back past both entries. Once the form is clean again
  // (saved or discarded), the guard entry is removed, so Back leaves the page at once.
  const dirtyRef = useRef(hasUnsavedChanges);
  dirtyRef.current = hasUnsavedChanges;
  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      if (disarmingRef.current) {
        // The guard entry is gone. If the form got dirty again meanwhile, put one back silently.
        disarmingRef.current = false;
        if (dirtyRef.current && !leavingRef.current) {
          pushGuardEntry();
          guardArmedRef.current = true;
        }
        return;
      }
      if (!guardArmedRef.current || leavingRef.current || isGuardState(e.state))
        return;
      pushGuardEntry();
      setPendingExit({ type: "back" });
      setLeaveDialogOpen(true);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (leavingRef.current || disarmingRef.current) return;
    if (hasUnsavedChanges) {
      if (guardArmedRef.current) return;
      if (!isGuardState(window.history.state)) pushGuardEntry();
      guardArmedRef.current = true;
    } else if (guardArmedRef.current) {
      guardArmedRef.current = false;
      if (isGuardState(window.history.state)) {
        disarmingRef.current = true;
        window.history.back();
      }
    }
  }, [hasUnsavedChanges]);

  useEffect(
    () => () => {
      window.clearTimeout(savedTimer.current);
      window.clearTimeout(backFallbackTimer.current);
    },
    [],
  );
}
