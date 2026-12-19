"use client";

// Manages the writing windows (up to three) from anywhere in the app: open, minimise,
// close. Screens open a window with useComposer().open(). Draws ComposerWindow;
// "send with Undo" lives in use-send-queue.ts.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useApp } from "../providers/app-provider";
import { useToast } from "../ui/toast";
import { ComposerWindow } from "./composer-window";
import { measureMailPanes, useDockMaxWidth } from "./mail-panes";
import type { ComposeInit, WindowEntry, WindowView } from "./types";
import { useComposerResources } from "./use-composer-resources";
import { useMedia } from "./use-media";
import { useSendQueue, type ComposerLive } from "./use-send-queue";
import styles from "./composer.module.css";
import "./strings";

export interface ComposerApi {
  open: (init?: ComposeInit) => void;
  /**
   * Subscribes to confirmed sends (also those with a housekeeping warning), for example to reload
   * the folder counts so the sent draft leaves the Drafts count at once. Returns unsubscribe.
   */
  onSent: (listener: () => void) => () => void;
}

const MAX_WINDOWS = 3;

const ComposerContext = createContext<ComposerApi | null>(null);

const noop: ComposerApi = {
  open: () => undefined,
  onSent: () => () => undefined,
};

/** `{ open(init?), onSent(listener) }`. Outside a ComposerProvider it does nothing. */
export function useComposer(): ComposerApi {
  return useContext(ComposerContext) ?? noop;
}

let windowCounter = 0;

function isReplyOrForward(mode: ComposeInit["mode"]): boolean {
  return mode === "reply" || mode === "replyAll" || mode === "forward";
}

export function ComposerProvider({ children }: { children: ReactNode }) {
  const { backend, t, lang, settings } = useApp();
  const toast = useToast();
  // Below 1024px (phones and tablets) the composer is a full-screen sheet, so it never
  // covers half of the mail being replied to. Keep in sync with Composer.module.css.
  const phone = useMedia("(max-width: 1023px)");
  const compact = phone;

  const [windows, setWindows] = useState<WindowEntry[]>([]);
  const windowsRef = useRef<WindowEntry[]>([]);

  const draftIds = useRef(new Map<string, string>());
  const dirtyKeys = useRef(new Set<string>());
  const sentListeners = useRef(new Set<() => void>());

  const onSent = useCallback((listener: () => void) => {
    sentListeners.current.add(listener);
    return () => {
      sentListeners.current.delete(listener);
    };
  }, []);

  // Latest values for stable callbacks.
  const live = useRef<ComposerLive>({
    t,
    lang,
    settings,
    compact,
    toast,
    backend,
  });
  live.current = { t, lang, settings, compact, toast, backend };

  const commit = useCallback((next: WindowEntry[]) => {
    windowsRef.current = next;
    setWindows(next);
  }, []);

  const { resources, loadResources } = useComposerResources(
    backend,
    windows.length,
  );
  const dockMaxWidth = useDockMaxWidth(phone, windows.length);

  /* ----- window management ----- */

  /** On small screens only one window is open at a time. */
  const withFocus = useCallback(
    (list: WindowEntry[], key: string): WindowEntry[] => {
      const { compact: isCompact } = live.current;
      return list.map((w) => {
        if (w.key === key)
          return {
            ...w,
            view: w.view === "minimized" ? "docked" : w.view,
            focusToken: w.focusToken + 1,
          };
        if (isCompact && w.view !== "minimized")
          return { ...w, view: "minimized" };
        return w;
      });
    },
    [],
  );

  const addWindow = useCallback(
    (
      entry: Omit<WindowEntry, "key" | "view" | "focusToken">,
      draftId?: string,
      initialView: WindowView = "docked",
    ) => {
      windowCounter += 1;
      const key = `composer-${windowCounter}`;
      if (draftId) draftIds.current.set(key, draftId);
      const next: WindowEntry = {
        ...entry,
        key,
        view: initialView,
        focusToken: 1,
      };
      const others = windowsRef.current.map((w) =>
        w.view === "expanded" ? { ...w, view: "docked" as const } : w,
      );
      commit(withFocus([...others, next], key));
    },
    [commit, withFocus],
  );

  // `open` reads the send queue, which needs `addWindow`.
  const { pending, onQueueSend } = useSendQueue({
    live,
    windowsRef,
    commit,
    addWindow,
    draftIds,
    dirtyKeys,
    sentListeners,
  });

  const open = useCallback(
    (init: ComposeInit = { mode: "new" }) => {
      const { t: tr, toast: notify, compact: isCompact } = live.current;
      const draftId =
        init.mode === "draft" ? (init.draftId ?? init.message?.id) : undefined;
      if (draftId) {
        for (const [key, id] of draftIds.current) {
          if (id === draftId && windowsRef.current.some((w) => w.key === key)) {
            commit(withFocus(windowsRef.current, key));
            return;
          }
        }
        // Covers both the undo countdown and a send that is already in flight.
        for (const p of pending.current.values()) {
          if (p.request.snapshot.draftId === draftId) {
            notify({ message: tr("composer.alreadySending") });
            return;
          }
        }
      }
      if (windowsRef.current.length >= MAX_WINDOWS) {
        notify({
          message: tr("composer.tooMany", { max: MAX_WINDOWS }),
          tone: "error",
        });
        return;
      }
      let initialView: WindowView = "docked";
      if (!isCompact && isReplyOrForward(init.mode)) {
        const { readerWidth } = measureMailPanes();
        if (readerWidth !== null && readerWidth < 900) initialView = "expanded";
      }
      addWindow(
        { init: { ...init, draftId: draftId ?? init.draftId } },
        draftId,
        initialView,
      );
    },
    [addWindow, commit, withFocus],
  );

  const onView = useCallback(
    (key: string, view: WindowView) => {
      let list = windowsRef.current;
      if (view === "docked" || view === "expanded") list = withFocus(list, key);
      commit(
        list.map((w) => {
          if (w.key === key) return { ...w, view };
          if (view === "expanded" && w.view === "expanded")
            return { ...w, view: "docked" };
          return w;
        }),
      );
    },
    [commit, withFocus],
  );

  const onClosed = useCallback(
    (key: string) => {
      draftIds.current.delete(key);
      dirtyKeys.current.delete(key);
      commit(windowsRef.current.filter((w) => w.key !== key));
    },
    [commit],
  );

  const onDirty = useCallback((key: string, dirty: boolean) => {
    if (dirty) dirtyKeys.current.add(key);
    else dirtyKeys.current.delete(key);
  }, []);

  const onDraftId = useCallback((key: string, id: string) => {
    draftIds.current.set(key, id);
  }, []);

  const onOpenDraft = useCallback(
    (id: string) => open({ mode: "draft", draftId: id }),
    [open],
  );

  /* ----- protect unsaved work on tab close ----- */

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyKeys.current.size === 0 && pending.current.size === 0) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  const api = useMemo<ComposerApi>(() => ({ open, onSent }), [open, onSent]);
  const expanded = !phone && windows.some((w) => w.view === "expanded");
  const dockStyle =
    !phone && dockMaxWidth !== null
      ? ({ "--composer-dock-max-width": `${dockMaxWidth}px` } as CSSProperties)
      : undefined;

  return (
    <ComposerContext.Provider value={api}>
      {children}
      {expanded && (
        <div
          className={styles.backdrop}
          aria-hidden="true"
          onClick={() => {
            const w = windowsRef.current.find((x) => x.view === "expanded");
            if (w) onView(w.key, "docked");
          }}
        />
      )}
      {windows.length > 0 && (
        <div
          className={styles.dock}
          style={dockStyle}
          aria-label={t("composer.region")}
          role="region"
        >
          {windows.map((w) => (
            <ComposerWindow
              key={w.key}
              entry={w}
              resources={resources}
              phone={phone}
              onReloadResources={() => void loadResources()}
              onView={onView}
              onClosed={onClosed}
              onQueueSend={onQueueSend}
              onDirty={onDirty}
              onDraftId={onDraftId}
              onOpenDraft={onOpenDraft}
            />
          ))}
        </div>
      )}
    </ComposerContext.Provider>
  );
}
