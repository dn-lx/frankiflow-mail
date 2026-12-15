// Style, theme, density and language are also kept in the browser, so they apply before
// sign-in and before the server answers. Used by useAppSettings.

import type { Settings } from "@/lib/backend/types";
import { isLang } from "@/lib/i18n";
import { isUiStyle } from "@/lib/ui-style";

const UI_KEY = "ffmail.ui";
export type UiPrefs = Pick<
  Settings,
  "style" | "theme" | "density" | "language"
>;

interface StoredUi {
  prefs: Partial<UiPrefs>;
  /** True while a local change has not been confirmed by the backend (or was made signed out). */
  pending: boolean;
}

export function readUi(): StoredUi {
  try {
    const raw = JSON.parse(
      window.localStorage.getItem(UI_KEY) ?? "{}",
    ) as Record<string, unknown>;
    const prefs: Partial<UiPrefs> = {};
    if (isUiStyle(raw.style)) prefs.style = raw.style;
    if (raw.theme === "light" || raw.theme === "dark" || raw.theme === "system")
      prefs.theme = raw.theme;
    if (raw.density === "comfortable" || raw.density === "compact")
      prefs.density = raw.density;
    if (isLang(raw.language)) prefs.language = raw.language;
    return { prefs, pending: raw.pending === true };
  } catch {
    return { prefs: {}, pending: false };
  }
}

export function writeUi(s: Settings, pending: boolean): void {
  try {
    const ui: UiPrefs & { pending?: true } = {
      style: s.style,
      theme: s.theme,
      density: s.density,
      language: s.language,
    };
    if (pending) ui.pending = true;
    window.localStorage.setItem(UI_KEY, JSON.stringify(ui));
  } catch {
    /* storage unavailable */
  }
}
