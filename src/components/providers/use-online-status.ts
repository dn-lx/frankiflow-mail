"use client";

// Whether the browser is online, and the height of the offline banner for layouts.
// Used by AppProvider.

import { useEffect, useLayoutEffect, useRef, useState } from "react";

export function useOnlineStatus() {
  const [online, setOnline] = useState(true);
  const bannerRef = useRef<HTMLDivElement>(null);

  // Registered after hydration; reads the current state immediately so an `offline` event fired
  // before this effect ran is not missed. Trusts the event type, since some engines update
  // navigator.onLine later than they fire the event.
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    sync();
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // Expose the banner height as --offline-banner-height on <html> (0px when online).
  useLayoutEffect(() => {
    const el = bannerRef.current;
    const root = document.documentElement;
    if (online || !el) {
      root.style.removeProperty("--offline-banner-height");
      return;
    }
    const apply = () =>
      root.style.setProperty(
        "--offline-banner-height",
        `${Math.ceil(el.getBoundingClientRect().height)}px`,
      );
    apply();
    const ro =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(apply);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.removeProperty("--offline-banner-height");
    };
  }, [online]);

  return { online, bannerRef };
}
