"use client";

// Loads the demo users and the mailbox addresses they use. Used by DemoAdminView.

import { useCallback, useEffect, useMemo, useState } from "react";
import type { DemoUser } from "@/lib/backend/types";
import { useApp } from "@/components/providers/app-provider";

const SEED_MAILBOX_ADDRESSES = ["info@frankiflow.de", "team@frankiflow.de"];

export function useDemoUsers() {
  const { backend, mode } = useApp();

  const [users, setUsers] = useState<DemoUser[]>([]);
  const [loading, setLoading] = useState(mode === "demo");
  // A flag, not a message: the text is translated at render time, so loadUsers does not depend on `t`.
  const [loadError, setLoadError] = useState(false);

  const loadUsers = useCallback(async () => {
    if (mode !== "demo") return;
    setLoading(true);
    setLoadError(false);
    try {
      const list = await backend.listDemoUsers();
      setUsers(list);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [backend, mode]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const availableMailboxes = useMemo(() => {
    const set = new Set<string>(SEED_MAILBOX_ADDRESSES);
    for (const u of users) {
      for (const addr of u.mailboxAddresses) {
        if (addr) set.add(addr.toLowerCase());
      }
    }
    return Array.from(set);
  }, [users]);

  return {
    users,
    setUsers,
    loading,
    loadError,
    setLoadError,
    loadUsers,
    availableMailboxes,
  };
}

export type DemoUsers = ReturnType<typeof useDemoUsers>;
