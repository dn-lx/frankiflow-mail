"use client";

// What every list action needs: the backend, the latest list state, toasts and the
// sidebar counts. Used by useThreadActions.

import { useCallback, useMemo, useRef, type MutableRefObject } from "react";
import { useApp } from "@/components/providers/app-provider";
import { useToast } from "@/components/ui";
import type { MailBackend, Message } from "@/lib/backend/types";
import { describeError, type Lang, type TranslateVars } from "@/lib/i18n";
import type { CountDelta, ThreadActionOptions } from "./thread-action-types";
import "./strings";

type Latest = ThreadActionOptions & {
  t: (key: string, vars?: TranslateVars) => string;
  lang: Lang;
};

export interface ActionContext {
  backend: MailBackend;
  toast: ReturnType<typeof useToast>;
  ref: MutableRefObject<Latest>;
  written: () => void;
  countDelta: (delta: CountDelta) => void;
  unreadOf: (ids: readonly string[]) => number;
  countText: (n: number) => string;
  fail: (err: unknown, key?: "list.actionFailed" | "list.undoFailed") => void;
  loadThreads: (ids: readonly string[]) => Promise<Message[]>;
}

export function useActionContext(options: ThreadActionOptions): ActionContext {
  const { backend, t, lang } = useApp();
  const toast = useToast();

  // Keep the latest values without re-creating the action functions.
  const ref = useRef<Latest>({ ...options, t, lang });
  ref.current = { ...options, t, lang };

  const written = useCallback(() => ref.current.onWritten?.(), []);
  const countDelta = useCallback((delta: CountDelta) => {
    if (Object.values(delta).some((v) => v)) ref.current.onCountsDelta?.(delta);
  }, []);
  const unreadOf = useCallback((ids: readonly string[]) => {
    const set = new Set(ids);
    return ref.current.data.threads.reduce(
      (n, th) => (set.has(th.id) ? n + th.unreadCount : n),
      0,
    );
  }, []);

  const countText = useCallback(
    (n: number) =>
      n === 1
        ? ref.current.t("list.conversation")
        : ref.current.t("list.conversations", { count: n }),
    [],
  );

  const fail = useCallback(
    (
      err: unknown,
      key: "list.actionFailed" | "list.undoFailed" = "list.actionFailed",
    ) => {
      toast({
        tone: "error",
        message: ref.current.t(key, {
          error: describeError(ref.current.lang, err),
        }),
      });
    },
    [toast],
  );

  const loadThreads = useCallback(
    async (ids: readonly string[]) =>
      (await Promise.all(ids.map((id) => backend.getThread(id)))).flat(),
    [backend],
  );

  return useMemo(
    () => ({
      backend,
      toast,
      ref,
      written,
      countDelta,
      unreadOf,
      countText,
      fail,
      loadThreads,
    }),
    [
      backend,
      toast,
      written,
      countDelta,
      unreadOf,
      countText,
      fail,
      loadThreads,
    ],
  );
}
