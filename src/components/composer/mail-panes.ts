"use client";

// Measures the mail list and reader, so writing windows can stay over the reader
// instead of covering the list. Used by ComposerProvider.

import { useEffect, useState } from "react";

export function measureMailPanes(): {
  panes: Element | null;
  readerWidth: number | null;
  dockMaxWidth: number | null;
} {
  if (typeof document === "undefined")
    return { panes: null, readerWidth: null, dockMaxWidth: null };
  const listEl = document.getElementById("mail-list");
  const listPane = listEl?.parentElement ?? null;
  const panes = listPane?.parentElement ?? null;
  if (!listPane || !panes)
    return { panes: null, readerWidth: null, dockMaxWidth: null };
  const readerPane = panes.lastElementChild;
  if (!readerPane || readerPane === listPane)
    return { panes, readerWidth: null, dockMaxWidth: null };
  const readerRect = readerPane.getBoundingClientRect();
  const listRect = listPane.getBoundingClientRect();
  const readerWidth = readerRect.width > 0 ? readerRect.width : null;
  const sideBySide =
    listRect.width > 0 &&
    readerRect.width > 0 &&
    readerRect.left >= listRect.right - 2;
  const dockMaxWidth = sideBySide
    ? Math.max(280, Math.floor(window.innerWidth - listRect.right - 24))
    : null;
  return { panes, readerWidth, dockMaxWidth };
}

/** Widest the dock of writing windows may be; null when there is no limit. */
export function useDockMaxWidth(
  phone: boolean,
  windowCount: number,
): number | null {
  const [dockMaxWidth, setDockMaxWidth] = useState<number | null>(null);

  useEffect(() => {
    if (phone || windowCount === 0) {
      setDockMaxWidth(null);
      return;
    }
    const update = () => setDockMaxWidth(measureMailPanes().dockMaxWidth);
    update();
    const { panes } = measureMailPanes();
    const ro =
      panes && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(update)
        : null;
    if (ro && panes) ro.observe(panes);
    window.addEventListener("resize", update);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [phone, windowCount]);

  return dockMaxWidth;
}
