"use client";

// Loads the backend once and keeps the session up to date. Used by AppProvider.

import { useCallback, useEffect, useRef, useState } from "react";
import { getBackend } from "@/lib/backend";
import type { MailBackend, UserSession } from "@/lib/backend/types";

function sameSession(a: UserSession | null, b: UserSession | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.userId === b.userId &&
    a.email === b.email &&
    a.role === b.role &&
    a.mode === b.mode
  );
}

export function useBackendSession() {
  const [backend, setBackend] = useState<MailBackend | null>(null);
  const [session, setSession] = useState<UserSession | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const b = await getBackend();
      const s = await b.getSession();
      setBackend(b);
      setSession(s);
      setSessionChecked(true);
    } catch {
      setLoadError(true);
    }
  }, []);

  const refreshSession = useCallback(async (): Promise<UserSession | null> => {
    if (!backend) return null;
    const s = await backend.getSession();
    if (!sameSession(sessionRef.current, s)) setSession(s);
    return s;
  }, [backend]);

  // Backend change events (realtime / demo updates, sign-in, sign-out).
  useEffect(() => {
    if (!backend) return;
    return backend.onChange(() => {
      refreshSession().catch(() => undefined);
    });
  }, [backend, refreshSession]);

  return {
    backend,
    session,
    sessionRef,
    sessionChecked,
    loadError,
    load,
    refreshSession,
  };
}
