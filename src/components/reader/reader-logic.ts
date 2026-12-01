/**
 * Pure reader helpers. Plain `.ts` with relative imports (no JSX, no path aliases)
 * so unit tests can import it directly.
 */
import type { Lang, TranslateVars } from '../../lib/i18n.ts';
import { snoozePresets } from '../../lib/mail/threads.ts';

export interface SnoozeOption {
  id: 'later' | 'tomorrow' | 'weekend' | 'monday' | 'custom';
  label: string;
  /** Undefined for "custom" (opens the date picker). */
  date?: Date;
}

function timeOf(d: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', { hour: '2-digit', minute: '2-digit' }).format(d);
}

/**
 * Snooze options shared by the list and the reader: Later today (hidden once it
 * would fall after 21:00 or past midnight), Tomorrow, This weekend (Saturday
 * 08:00), Next Monday and Custom. Each label shows the option's own local time.
 */
export function buildSnoozeOptions(
  t: (key: string, vars?: TranslateVars) => string,
  lang: Lang,
  now: Date,
): SnoozeOption[] {
  const presets = snoozePresets(now);
  const daysUntilSaturday = (6 - now.getDay() + 7) % 7;
  const weekend = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilSaturday, 8);
  if (weekend <= now) weekend.setDate(weekend.getDate() + 7);
  const options: SnoozeOption[] = [];
  if (presets.laterToday) {
    options.push({ id: 'later', label: t('snooze.laterToday', { time: timeOf(presets.laterToday, lang) }), date: presets.laterToday });
  }
  options.push(
    { id: 'tomorrow', label: t('snooze.tomorrow', { time: timeOf(presets.tomorrow, lang) }), date: presets.tomorrow },
    { id: 'weekend', label: t('snooze.weekend', { time: timeOf(weekend, lang) }), date: weekend },
    { id: 'monday', label: t('snooze.nextMonday', { time: timeOf(presets.nextMonday, lang) }), date: presets.nextMonday },
    { id: 'custom', label: t('snooze.custom') },
  );
  return options;
}

/** Maximum characters sent to `aiTranslate` (backend contract: 1..20000). */
export const MAX_TRANSLATE_CHARS = 20000;

export interface TranslationInput {
  /** Trimmed text, cut to MAX_TRANSLATE_CHARS. Empty means nothing to translate. */
  text: string;
  /** True when the text was cut and only the first part is translated. */
  truncated: boolean;
}

export function prepareTranslationText(raw: string, max: number = MAX_TRANSLATE_CHARS): TranslationInput {
  const trimmed = raw.trim();
  if (trimmed.length <= max) return { text: trimmed, truncated: false };
  // Do not split a surrogate pair at the cut.
  const code = trimmed.charCodeAt(max - 1);
  const end = code >= 0xd800 && code <= 0xdbff ? max - 1 : max;
  return { text: trimmed.slice(0, end).trimEnd(), truncated: true };
}

/**
 * True when the translator reports the message is already in the target language
 * (`en-US` and `en` count as the same). The reader then says so instead of showing a copy.
 */
export function isSameLanguage(detected: string | undefined, target: string): boolean {
  if (!detected) return false;
  const base = (code: string) => code.trim().toLowerCase().split(/[-_]/)[0];
  return base(detected) !== '' && base(detected) === base(target);
}

/**
 * The primary toolbar action (and the `e` shortcut): Move to Inbox in the
 * Snoozed folder, Archive everywhere else.
 */
export function primaryMoveAction(isSnoozed: boolean): {
  folder: 'inbox' | 'archive';
  toastKey: string;
} {
  return isSnoozed
    ? { folder: 'inbox', toastKey: 'reader.toast.notSpam' }
    : { folder: 'archive', toastKey: 'reader.toast.archived' };
}
