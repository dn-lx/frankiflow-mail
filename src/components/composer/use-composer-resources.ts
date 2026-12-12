"use client";

// Loads mailboxes, signatures and templates once the first writing window opens.
// Used by ComposerProvider.

import { useCallback, useEffect, useState } from "react";
import type { MailBackend } from "@/lib/backend/types";
import type { Resources } from "./composer-window";

export function useComposerResources(
  backend: MailBackend,
  windowCount: number,
): { resources: Resources; loadResources: () => Promise<void> } {
  const [resources, setResources] = useState<Resources>({
    status: "idle",
    mailboxes: [],
    signatures: [],
    templates: [],
  });

  const loadResources = useCallback(async () => {
    setResources((r) => ({ ...r, status: "loading" }));
    try {
      // Signatures and templates are optional: a failure is shown as a warning with Retry,
      // not treated as "there are none".
      const [mailboxes, signatures, templates] = await Promise.all([
        backend.listMailboxes(),
        backend.listSignatures().then(
          (list) => ({ ok: true as const, list }),
          () => ({ ok: false as const, list: [] }),
        ),
        backend.listTemplates().then(
          (list) => ({ ok: true as const, list }),
          () => ({ ok: false as const, list: [] }),
        ),
      ]);
      setResources({
        status: "ready",
        mailboxes,
        signatures: signatures.list,
        templates: templates.list,
        failed: [
          ...(signatures.ok ? [] : ["signatures" as const]),
          ...(templates.ok ? [] : ["templates" as const]),
        ],
      });
    } catch {
      setResources((r) => ({ ...r, status: "error" }));
    }
  }, [backend]);

  useEffect(() => {
    if (windowCount > 0 && resources.status === "idle") void loadResources();
  }, [windowCount, resources.status, loadResources]);

  return { resources, loadResources };
}
