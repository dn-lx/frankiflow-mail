"use client";

// Holds what every screen needs: the backend, who is signed in, the settings, the
// language and the theme. It also sends signed-out visitors to the sign-in page.
// Any component reads these with the useApp() hook.

import { useCallback, useEffect, useMemo, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Mode } from "@/lib/backend";
import { translate, type TranslateVars } from "@/lib/i18n";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { Spinner } from "../ui/spinner";
import {
  AppContext,
  ToastSinkContext,
  type AppContextValue,
} from "./app-context";
import { AppLoadError } from "./app-load-error";
import { guardRedirect } from "./app-logic";
import { useAppSettings } from "./use-app-settings";
import { useBackendSession } from "./use-backend-session";
import { useOnlineStatus } from "./use-online-status";
import styles from "./app-provider.module.css";
import "./app-strings";

export {
  DEFAULT_SETTINGS,
  ToastSinkContext,
  useApp,
  useOptionalApp,
  type AppContextValue,
  type SetSettingsOptions,
} from "./app-context";

function normalizePath(path: string | null): string {
  if (!path) return "/";
  const trimmed = path.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

// Loads the backend once, then keeps session and settings up to date for all children.
export function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = normalizePath(usePathname());

  const {
    backend,
    session,
    sessionRef,
    sessionChecked,
    loadError,
    load,
    refreshSession,
  } = useBackendSession();
  // Derived from the loaded backend (getBackend() picked it with currentMode(): ?demo=1, then the
  // stored mode). The route guard decides nothing before the backend is loaded (guardRedirect gets
  // null), so a hard load of /demo-admin/?demo=1 is never judged with the 'live' fallback.
  const loadedMode: Mode | null = backend?.mode ?? null;
  const mode: Mode = loadedMode ?? "live";
  const {
    settings,
    settingsRef,
    setSettings,
    settingsLoaded,
    settingsLoadError,
    reloadSettings,
    hydrateSettings,
    toastSink,
  } = useAppSettings({ backend, userId: session?.userId, sessionRef });
  const { online, bannerRef } = useOnlineStatus();

  const lang = settings.language;
  // Identity changes with the language (so memoised consumers recompute), but the lookup reads the
  // latest settings: a `t` captured before `await setSettings({ language })` already speaks the new language.
  const t = useCallback(
    (key: string, vars?: TranslateVars) =>
      translate(settingsRef.current.language ?? lang, key, vars),
    [lang, settingsRef],
  );

  // Load backend + session. Local UI prefs first so the loading screen uses the right language.
  useEffect(() => {
    hydrateSettings();
    void load();
  }, [hydrateSettings, load]);

  // Route guard. "/" redirects itself (app/page.tsx).
  const redirectTo = guardRedirect({
    path,
    mode: loadedMode,
    sessionChecked,
    signedIn: !!session,
  });
  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  const value = useMemo<AppContextValue | null>(
    () =>
      backend
        ? {
            backend,
            session,
            settings,
            setSettings,
            mode,
            t,
            lang,
            refreshSession,
            settingsLoaded,
            online,
          }
        : null,
    [
      backend,
      session,
      settings,
      setSettings,
      mode,
      t,
      lang,
      refreshSession,
      settingsLoaded,
      online,
    ],
  );

  let content: ReactNode;
  if (loadError) {
    content = <AppLoadError t={t} online={online} onRetry={load} />;
  } else if (!value || !sessionChecked || redirectTo) {
    content = (
      <main className={styles.center} aria-busy="true">
        <Spinner size="lg" label={t("common.loading")} />
      </main>
    );
  } else {
    content = children;
  }

  return (
    <AppContext.Provider value={loadError ? null : value}>
      <ToastSinkContext.Provider value={toastSink}>
        {/* Stable structure: the frame and app wrappers are neutral (display: contents) while online;
            offline they become a viewport-sized column, so the banner pushes the app down instead of
            covering it, and fixed-position app layouts are contained below the banner. */}
        <div className={online ? styles.frameOnline : styles.frameOffline}>
          {!online && (
            <div ref={bannerRef} className={styles.offline} role="status">
              <Icon name="alert" size={16} />
              <span>{t("common.offline")}</span>
            </div>
          )}
          <div className={online ? styles.appOnline : styles.appOffline}>
            {content}
          </div>
          {settingsLoadError && session && !loadError && (
            <div className={styles.settingsError} role="alert">
              <span>{t("app.settingsLoadError")}</span>
              <Button
                size="sm"
                variant="secondary"
                icon="refresh"
                onClick={reloadSettings}
              >
                {t("common.retry")}
              </Button>
            </div>
          )}
        </div>
      </ToastSinkContext.Provider>
    </AppContext.Provider>
  );
}
