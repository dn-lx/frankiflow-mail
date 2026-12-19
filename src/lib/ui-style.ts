// The four looks of the app. Used wherever a stored style is read or applied.

import type { Settings, UiStyle } from './backend/types';

/** In the order the settings page shows them; the default comes first. */
export const UI_STYLES: readonly UiStyle[] = ['taunus', 'mist', 'evening', 'glass'];

export function isUiStyle(value: unknown): value is UiStyle {
  return typeof value === 'string' && (UI_STYLES as readonly string[]).includes(value);
}

/** Evening is dark in itself, so the light / dark choice only counts for the other styles. */
export function effectiveTheme({ style, theme }: Pick<Settings, 'style' | 'theme'>): Settings['theme'] {
  return style === 'evening' ? 'dark' : theme;
}
