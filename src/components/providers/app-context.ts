"use client";

// The context AppProvider fills, its types, the default settings and the hooks that
// read it. Import these through app-provider.

import { createContext, useContext, type MutableRefObject } from "react";
import type { Mode } from "@/lib/backend";
import type { MailBackend, Settings, UserSession } from "@/lib/backend/types";
import type { Lang, TranslateVars } from "@/lib/i18n";
import type { ToastFn } from "../ui/toast";

export const DEFAULT_SETTINGS: Settings = {
  style: "taunus",
  theme: "system",
  density: "comfortable",
  readingPane: "right",
  conversationView: true,
  loadRemoteImages: "ask",
  undoSendSeconds: 5,
  language: "en",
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
  setSettings: (
    patch: Partial<Settings>,
    options?: SetSettingsOptions,
  ) => Promise<boolean>;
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

export const AppContext = createContext<AppContextValue | null>(null);

/** Filled by <AppToastBridge> (inside the ToastProvider), so the provider can show toasts. */
export const ToastSinkContext =
  createContext<MutableRefObject<ToastFn | null> | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}

/** Like useApp, but returns null outside the provider or while it is loading. */
export function useOptionalApp(): AppContextValue | null {
  return useContext(AppContext);
}
