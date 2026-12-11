'use client';

// Holds what every screen needs: the backend, who is signed in, the settings, the
// language and the theme. It also sends signed-out visitors to the sign-in page.
// Any component reads these with the useApp() hook.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getBackend, currentMode, type Mode } from '@/lib/backend';
import { SESSION_KEY as DEMO_SESSION_KEY, STATE_KEY as DEMO_STATE_KEY } from '@/lib/backend/demo/store';
import type { MailBackend, Settings, UserSession } from '@/lib/backend/types';
import { isLang, registerStrings, translate, type Lang, type TranslateVars } from '@/lib/i18n';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { Spinner } from '../ui/spinner';
import type { ToastFn } from '../ui/toast';
import { createSerialQueue, guardRedirect, rollbackPatch } from './app-logic';
import styles from './app-provider.module.css';

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  density: 'comfortable',
  readingPane: 'right',
  conversationView: true,
  loadRemoteImages: 'ask',
  undoSendSeconds: 5,
  language: 'en',
};

export interface AppContextValue {
  backend: MailBackend;
  session: UserSession | null;
  settings: Settings;
  /**
   * Merges, applies immediately, persists locally and (when signed in) to the backend. Never rejects:
   * resolves false when the change was not saved (the value is rolled back and an error toast is
   * shown, unless `silent`; then the caller reports it).
   */
  setSettings: (patch: Partial<Settings>, options?: SetSettingsOptions) => Promise<boolean>;
  mode: Mode;
  t: (key: string, vars?: TranslateVars) => string;
  lang: Lang;
  /** Re-reads the session (call after signIn/signOut). */
  refreshSession: () => Promise<UserSession | null>;
  /** True once the signed-in user's settings were loaded and any pending local change was pushed. */
  settingsLoaded: boolean;
  online: boolean;
}

export interface SetSettingsOptions {
  /** Do not show the error toast on failure (the caller shows its own error). */
  silent?: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

/** Filled by <AppToastBridge> (inside the ToastProvider), so the provider can show toasts. */
export const ToastSinkContext = createContext<MutableRefObject<ToastFn | null> | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}

/** Like useApp, but returns null outside the provider or while it is loading. */
export function useOptionalApp(): AppContextValue | null {
  return useContext(AppContext);
}

registerStrings({
  'app.resetDemo': { de: 'Demo-Daten zurücksetzen', en: 'Reset demo data' },
  'app.resetDemoHint': {
    de: 'Die Demo-Daten in diesem Browser sind eventuell beschädigt. Zurücksetzen stellt die Beispieldaten wieder her.',
    en: 'The demo data in this browser may be damaged. Resetting restores the sample data.',
  },
  'app.saveSettingsFailed': {
    de: 'Die Einstellung konnte nicht gespeichert werden.',
    en: 'The setting could not be saved.',
  },
  'app.settingsLoadError': {
    de: 'Deine Einstellungen konnten nicht geladen werden. Änderungen gelten vorerst nur auf diesem Gerät.',
    en: 'Your settings could not be loaded. Changes apply to this device only for now.',
  },
  'app.settingsNotLoaded': {
    de: 'Die Einstellungen sind nicht geladen. Die Änderung wird gespeichert, sobald sie geladen sind.',
    en: 'Settings are not loaded. The change is saved once they load.',
  },
});

/** Removes the demo backend's stored data and session, then reloads (load-error recovery). */
function resetDemoData(): void {
  try {
    window.localStorage.removeItem(DEMO_STATE_KEY);
    window.localStorage.removeItem(DEMO_SESSION_KEY);
  } catch {
    /* storage unavailable */
  }
  window.location.reload();
}

const UI_KEY = 'ffmail.ui';
type UiPrefs = Pick<Settings, 'theme' | 'density' | 'language'>;

interface StoredUi {
  prefs: Partial<UiPrefs>;
  /** True while a local change has not been confirmed by the backend (or was made signed out). */
  pending: boolean;
}

// Theme, density and language are also kept in the browser, so they apply before
// sign-in and before the server answers.
function readUi(): StoredUi {
  try {
    const raw = JSON.parse(window.localStorage.getItem(UI_KEY) ?? '{}') as Record<string, unknown>;
    const prefs: Partial<UiPrefs> = {};
    if (raw.theme === 'light' || raw.theme === 'dark' || raw.theme === 'system') prefs.theme = raw.theme;
    if (raw.density === 'comfortable' || raw.density === 'compact') prefs.density = raw.density;
    if (isLang(raw.language)) prefs.language = raw.language;
    return { prefs, pending: raw.pending === true };
  } catch {
    return { prefs: {}, pending: false };
  }
}

function writeUi(s: Settings, pending: boolean): void {
  try {
    const ui: UiPrefs & { pending?: true } = { theme: s.theme, density: s.density, language: s.language };
    if (pending) ui.pending = true;
    window.localStorage.setItem(UI_KEY, JSON.stringify(ui));
  } catch {
    /* storage unavailable */
  }
}

function normalizePath(path: string | null): string {
  if (!path) return '/';
  const trimmed = path.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

function sameSession(a: UserSession | null, b: UserSession | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.userId === b.userId && a.email === b.email && a.role === b.role && a.mode === b.mode;
}

// Loads the backend once, then keeps session and settings up to date for all children.
export function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = normalizePath(usePathname());

  const [backend, setBackend] = useState<MailBackend | null>(null);
  // Derived from the loaded backend (getBackend() picked it with currentMode(): ?demo=1, then the
  // stored mode). The route guard decides nothing before the backend is loaded (guardRedirect gets
  // null), so a hard load of /demo-admin/?demo=1 is never judged with the 'live' fallback.
  const loadedMode: Mode | null = backend?.mode ?? null;
  const mode: Mode = loadedMode ?? 'live';
  const [session, setSession] = useState<UserSession | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [settingsLoadError, setSettingsLoadError] = useState(false);
  const [settingsReload, setSettingsReload] = useState(0);
  const [uiHydrated, setUiHydrated] = useState(false);
  const [online, setOnline] = useState(true);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const sessionRef = useRef(session);
  sessionRef.current = session;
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
  const bannerRef = useRef<HTMLDivElement>(null);

  const lang = settings.language;
  // Identity changes with the language (so memoised consumers recompute), but the lookup reads the
  // latest settings: a `t` captured before `await setSettings({ language })` already speaks the new language.
  const t = useCallback(
    (key: string, vars?: TranslateVars) => translate(settingsRef.current.language ?? lang, key, vars),
    [lang],
  );

  // Load backend + session. Local UI prefs first so the loading screen uses the right language.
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

  useEffect(() => {
    const { prefs } = readUi();
    if (Object.keys(prefs).length) {
      const next = { ...settingsRef.current, ...prefs };
      settingsRef.current = next;
      setSettingsState(next);
    }
    setUiHydrated(true);
    void load();
  }, [load]);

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
          const rolled = rollbackPatch(settingsRef.current, patch, confirmedRef.current);
          settingsRef.current = rolled;
          setSettingsState(rolled);
          // Not pending (unless later writes are queued): a later load must not keep re-pushing a
          // value the backend rejected.
          writeUi(rolled, queue.size > 1);
          if (!silent) {
            toastSink.current?.({ message: translate(rolled.language, 'app.saveSettingsFailed'), tone: 'error' });
          }
          return false;
        }
      });
    },
    [backend],
  );

  // Settings once signed in.
  const userId = session?.userId;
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
        // Local UI prefs that never reached the backend (changed signed out, or the page was left
        // before the save finished) and changes made while this load ran win over the stored
        // settings, then get pushed to the backend (load first, then save).
        const stored = readUi();
        const server: Settings = { ...DEFAULT_SETTINGS, ...s };
        const merged: Settings = {
          ...server,
          ...(stored.pending ? stored.prefs : {}),
          ...patchedSinceLoad.current,
        };
        const patch: Partial<Settings> = {};
        for (const k of Object.keys(merged) as (keyof Settings)[]) {
          if (merged[k] !== server[k]) (patch as Record<string, unknown>)[k] = merged[k];
        }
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

  // Apply theme, density and language to <html>. Skipped until the stored UI
  // prefs are applied, so DEFAULT_SETTINGS never override the boot script (theme flash).
  useEffect(() => {
    if (!uiHydrated) return;
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.dataset.density = settings.density;
    root.lang = settings.language;
  }, [uiHydrated, settings.theme, settings.density, settings.language]);

  const setSettings = useCallback(
    async (patch: Partial<Settings>, options?: SetSettingsOptions): Promise<boolean> => {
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
        toastSink.current?.({ message: translate(next.language, 'app.settingsNotLoaded'), tone: 'error' });
      }
      return false;
    },
    [backend, enqueueSave],
  );

  // Online / offline. Registered after hydration; reads the current state immediately so an
  // `offline` event fired before this effect ran is not missed. Trusts the event type, since
  // some engines update navigator.onLine later than they fire the event.
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    sync();
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener('pageshow', sync);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('pageshow', sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Expose the banner height as --offline-banner-height on <html> (0px when online).
  useLayoutEffect(() => {
    const el = bannerRef.current;
    const root = document.documentElement;
    if (online || !el) {
      root.style.removeProperty('--offline-banner-height');
      return;
    }
    const apply = () => root.style.setProperty('--offline-banner-height', `${Math.ceil(el.getBoundingClientRect().height)}px`);
    apply();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.removeProperty('--offline-banner-height');
    };
  }, [online]);

  // Route guard. "/" redirects itself (app/page.tsx).
  const redirectTo = guardRedirect({ path, mode: loadedMode, sessionChecked, signedIn: !!session });
  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  const value = useMemo<AppContextValue | null>(
    () =>
      backend
        ? { backend, session, settings, setSettings, mode, t, lang, refreshSession, settingsLoaded, online }
        : null,
    [backend, session, settings, setSettings, mode, t, lang, refreshSession, settingsLoaded, online],
  );

  let content: ReactNode;
  if (loadError) {
    // No backend was loaded, so ask the URL / stored mode directly.
    const demo = currentMode() === 'demo';
    content = (
      <main className={styles.center}>
        <div className={styles.errorCard} role="alert">
          <span className={styles.errorIcon}>
            <Icon name="alert" size={24} />
          </span>
          <h1 className={styles.errorTitle}>{t('app.loadError.title')}</h1>
          <p className={styles.errorText}>{t(online ? 'app.loadError.text' : 'common.offline')}</p>
          <div className={styles.errorActions}>
            <Button
              variant="primary"
              icon="refresh"
              loading={retrying}
              onClick={async () => {
                setRetrying(true);
                await load();
                setRetrying(false);
              }}
            >
              {t('common.retry')}
            </Button>
            {demo && (
              <Button variant="secondary" onClick={resetDemoData}>
                {t('app.resetDemo')}
              </Button>
            )}
          </div>
          {demo && <p className={styles.errorHint}>{t('app.resetDemoHint')}</p>}
        </div>
      </main>
    );
  } else if (!value || !sessionChecked || redirectTo) {
    content = (
      <main className={styles.center} aria-busy="true">
        <Spinner size="lg" label={t('common.loading')} />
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
            <span>{t('common.offline')}</span>
          </div>
        )}
        <div className={online ? styles.appOnline : styles.appOffline}>{content}</div>
        {settingsLoadError && session && !loadError && (
          <div className={styles.settingsError} role="alert">
            <span>{t('app.settingsLoadError')}</span>
            <Button size="sm" variant="secondary" icon="refresh" onClick={() => setSettingsReload((n) => n + 1)}>
              {t('common.retry')}
            </Button>
          </div>
        )}
      </div>
      </ToastSinkContext.Provider>
    </AppContext.Provider>
  );
}
