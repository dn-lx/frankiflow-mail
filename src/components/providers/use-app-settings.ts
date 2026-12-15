"use client";

// The settings: applied at once, kept in the browser, loaded from and saved to the
// backend in order. Used by AppProvider.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import type { MailBackend, Settings, UserSession } from "@/lib/backend/types";
import { translate } from "@/lib/i18n";
import { effectiveTheme } from "@/lib/ui-style";
import type { ToastFn } from "../ui/toast";
import { DEFAULT_SETTINGS, type SetSettingsOptions } from "./app-context";
import { createSerialQueue, rollbackPatch } from "./app-logic";
import { readUi, writeUi } from "./ui-prefs";

interface Options {
  backend: MailBackend | null;
  userId: string | undefined;
  sessionRef: MutableRefObject<UserSession | null>;
}

/**
 * The stored settings with what has not reached them yet: local UI prefs that never got to the
 * backend (changed signed out, or the page was left before the save finished) and changes made
 * while the load ran. `patch` is what then has to be pushed.
 */
function mergeLoaded(
  server: Settings,
  patched: Partial<Settings>,
): { merged: Settings; patch: Partial<Settings> } {
  const stored = readUi();
  const merged: Settings = {
    ...server,
    ...(stored.pending ? stored.prefs : {}),
    ...patched,
  };
  const patch: Partial<Settings> = {};
  for (const k of Object.keys(merged) as (keyof Settings)[]) {
    if (merged[k] !== server[k])
      (patch as Record<string, unknown>)[k] = merged[k];
  }
  return { merged, patch };
}

export function useAppSettings({ backend, userId, sessionRef }: Options) {
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [settingsLoadError, setSettingsLoadError] = useState(false);
  const [settingsReload, setSettingsReload] = useState(0);
  const [uiHydrated, setUiHydrated] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  /** Settings the user changed since the current backend load started (they win over the load result). */
  const patchedSinceLoad = useRef<Partial<Settings>>({});
  /** Settings writes run one after another, so an older write never lands after a newer one. */
  const saveQueue = useRef(createSerialQueue());
  /** Last settings the backend confirmed (loaded or saved); failed writes roll back to these. */
  const confirmedRef = useRef<Settings>(DEFAULT_SETTINGS);
  /**
   * True once the signed-in user's settings were loaded and merged. Before that (still loading, or
   * the load failed) setSettings only applies locally; the next successful load merges and pushes.
   */
  const settingsMergedRef = useRef(false);
  const settingsLoadErrorRef = useRef(false);
  settingsLoadErrorRef.current = settingsLoadError;
  const toastSink = useRef<ToastFn | null>(null);

  /** Applies the UI prefs stored in this browser, before the backend answers. */
  const hydrateSettings = useCallback(() => {
    const { prefs } = readUi();
    if (Object.keys(prefs).length) {
      const next = { ...settingsRef.current, ...prefs };
      settingsRef.current = next;
      setSettingsState(next);
    }
    setUiHydrated(true);
  }, []);

  const reloadSettings = useCallback(() => setSettingsReload((n) => n + 1), []);

  /**
   * Queues a full-settings write of the latest local settings (read when the write runs). On
   * failure the keys of `patch` roll back to the last confirmed values and, unless silent, an
   * error toast shows. Never rejects.
   */
  const enqueueSave = useCallback(
    (patch: Partial<Settings>, silent = false): Promise<boolean> => {
      if (!backend) return Promise.resolve(false);
      const queue = saveQueue.current;
      return queue.run(async () => {
        const snapshot = settingsRef.current;
        try {
          await backend.saveSettings(snapshot);
          confirmedRef.current = snapshot;
          // Last queued write: nothing local is waiting for the backend any more.
          if (queue.size === 1) writeUi(settingsRef.current, false);
          return true;
        } catch {
          const rolled = rollbackPatch(
            settingsRef.current,
            patch,
            confirmedRef.current,
          );
          settingsRef.current = rolled;
          setSettingsState(rolled);
          // Not pending (unless later writes are queued): a later load must not keep re-pushing a
          // value the backend rejected.
          writeUi(rolled, queue.size > 1);
          if (!silent) {
            toastSink.current?.({
              message: translate(rolled.language, "app.saveSettingsFailed"),
              tone: "error",
            });
          }
          return false;
        }
      });
    },
    [backend],
  );

  // Settings once signed in.
  useEffect(() => {
    setSettingsLoaded(false);
    setSettingsLoadError(false);
    settingsMergedRef.current = false;
    if (!backend || !userId) return;
    let cancelled = false;
    patchedSinceLoad.current = {};
    backend.getSettings().then(
      async (s) => {
        if (cancelled) return;
        // Load first, then save: the merged result is pushed to the backend.
        const server: Settings = { ...DEFAULT_SETTINGS, ...s };
        const { merged, patch } = mergeLoaded(server, patchedSinceLoad.current);
        confirmedRef.current = server;
        settingsRef.current = merged;
        setSettingsState(merged);
        // From here on setSettings queues its writes, behind this push.
        settingsMergedRef.current = true;
        if (Object.keys(patch).length) {
          writeUi(merged, true);
          await enqueueSave(patch);
        } else {
          writeUi(merged, false);
        }
        // Loaded only once the initial push settled.
        if (!cancelled) setSettingsLoaded(true);
      },
      () => {
        // Not loaded: no full-settings write may overwrite the stored settings with defaults.
        if (!cancelled) setSettingsLoadError(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [backend, userId, settingsReload, enqueueSave]);

  // Apply style, theme, density and language to <html>. Skipped until the stored UI
  // prefs are applied, so DEFAULT_SETTINGS never override the boot script (theme flash).
  useEffect(() => {
    if (!uiHydrated) return;
    const root = document.documentElement;
    root.dataset.style = settings.style;
    root.dataset.theme = effectiveTheme(settings);
    root.dataset.density = settings.density;
    root.lang = settings.language;
  }, [
    uiHydrated,
    settings.style,
    settings.theme,
    settings.density,
    settings.language,
  ]);

  const setSettings = useCallback(
    async (
      patch: Partial<Settings>,
      options?: SetSettingsOptions,
    ): Promise<boolean> => {
      const next = { ...settingsRef.current, ...patch };
      settingsRef.current = next;
      patchedSinceLoad.current = { ...patchedSinceLoad.current, ...patch };
      setSettingsState(next);
      // Marked pending until the backend confirms, so a reload before the save lands keeps the choice.
      writeUi(next, true);
      if (!backend || !sessionRef.current) return true; // signed out: local only
      if (settingsMergedRef.current) return enqueueSave(patch, options?.silent);
      // Still loading: the load merges this patch (patchedSinceLoad) and pushes it.
      if (!settingsLoadErrorRef.current) return true;
      // The load failed: kept locally (pending) until a retry loads and merges the settings.
      if (!options?.silent) {
        toastSink.current?.({
          message: translate(next.language, "app.settingsNotLoaded"),
          tone: "error",
        });
      }
      return false;
    },
    [backend, enqueueSave, sessionRef],
  );

  return {
    settings,
    settingsRef,
    setSettings,
    settingsLoaded,
    settingsLoadError,
    reloadSettings,
    hydrateSettings,
    toastSink,
  };
}
