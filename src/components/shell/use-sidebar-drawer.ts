"use client";

// The sidebar as a drawer on tablet and phone: open state, focus and Escape.
// Used by AppShell.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

export function useSidebarDrawer(isDesktop: boolean) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const foldersButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (isDesktop) setDrawerOpen(false);
  }, [isDesktop]);
  useEffect(() => {
    if (!drawerOpen) return;
    const first = drawerRef.current?.querySelector<HTMLElement>(
      "button, a[href], select",
    );
    first?.focus();
  }, [drawerOpen]);
  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    // Back to whichever button opened it (top bar on tablet, bottom bar on phones).
    window.setTimeout(
      () => (menuButtonRef.current ?? foldersButtonRef.current)?.focus(),
      0,
    );
  }, []);
  const onDrawerKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape" && drawerOpen && !isDesktop && !e.defaultPrevented) {
      e.preventDefault();
      closeDrawer();
    }
  };

  return {
    drawerOpen,
    setDrawerOpen,
    drawerRef,
    menuButtonRef,
    foldersButtonRef,
    closeDrawer,
    onDrawerKeyDown,
  };
}
