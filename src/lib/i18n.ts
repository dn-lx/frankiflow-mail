// UI strings and locale helpers. No JSX, no path aliases: tested directly in Node.

export type Lang = 'de' | 'en';
export type StringDict = Record<string, { de: string; en: string }>;
export type TranslateVars = Record<string, string | number>;

const strings = new Map<string, { de: string; en: string }>();

/** Adds (or overrides) keyed strings. Call at module level in `<area>/strings.ts`. */
export function registerStrings(dict: StringDict): void {
  for (const [key, value] of Object.entries(dict)) strings.set(key, value);
}

/** Looks up `key` in `lang` (falls back to English, then German, then the key) and fills `{name}` placeholders. */
export function translate(lang: Lang, key: string, vars?: TranslateVars): string {
  const entry = strings.get(key);
  const template = entry ? entry[lang] || entry.en || entry.de || key : key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
  );
}

export function isLang(value: unknown): value is Lang {
  return value === 'de' || value === 'en';
}

registerStrings({
  'app.name': { de: 'FrankiFlow Mail', en: 'FrankiFlow Mail' },
  'common.loading': { de: 'Wird geladen …', en: 'Loading …' },
  'common.retry': { de: 'Erneut versuchen', en: 'Try again' },
  'common.cancel': { de: 'Abbrechen', en: 'Cancel' },
  'common.save': { de: 'Speichern', en: 'Save' },
  'common.delete': { de: 'Löschen', en: 'Delete' },
  'common.undo': { de: 'Rückgängig', en: 'Undo' },
  'common.close': { de: 'Schließen', en: 'Close' },
  'common.more': { de: 'Weitere Aktionen', en: 'More actions' },
  'common.offline': {
    de: 'Keine Internetverbindung. Änderungen werden eventuell nicht gespeichert.',
    en: 'You are offline. Changes may not be saved.',
  },
  'common.error': { de: 'Etwas ist schiefgelaufen. Bitte versuche es erneut.', en: 'Something went wrong. Please try again.' },
  'common.notifications': { de: 'Benachrichtigungen', en: 'Notifications' },
  'app.loadError.title': { de: 'Die App konnte nicht geladen werden', en: 'The app could not be loaded' },
  'app.loadError.text': {
    de: 'Prüfe deine Internetverbindung und versuche es erneut.',
    en: 'Check your internet connection and try again.',
  },
  'demo.badge': { de: 'DEMO', en: 'DEMO' },
  'demo.badgeLabel': { de: 'Demo-Modus: keine echten E-Mails', en: 'Demo mode: no real email' },
  'auth.signOut': { de: 'Abmelden', en: 'Sign out' },
  'nav.settings': { de: 'Einstellungen', en: 'Settings' },
  'search.placeholder': { de: 'E-Mails durchsuchen', en: 'Search mail' },
  'error.auth': { de: 'Anmeldung fehlgeschlagen oder abgelaufen.', en: 'Sign-in failed or expired.' },
  'error.network': { de: 'Netzwerkfehler. Bitte prüfe deine Verbindung.', en: 'Network error. Please check your connection.' },
  'error.permission': { de: 'Dafür fehlt dir die Berechtigung.', en: 'You do not have permission to do that.' },
  'error.auth.invalid': { de: 'E-Mail-Adresse oder Passwort ist falsch.', en: 'The email address or password is incorrect.' },
  'error.auth.required': { de: 'Bitte melde dich erneut an.', en: 'Please sign in again.' },
  'error.auth.notAuthorized': {
    de: 'Dein Konto hat keinen Zugriff auf FrankiFlow Mail.',
    en: 'Your account does not have access to FrankiFlow Mail.',
  },
  'error.auth.weakPassword': { de: 'Das Passwort ist zu kurz.', en: 'The password is too short.' },
  'error.notFound': {
    de: 'Das Element wurde nicht gefunden. Es wurde eventuell gelöscht.',
    en: 'The item was not found. It may have been deleted.',
  },
  'error.db': {
    de: 'Die Daten konnten nicht geladen oder gespeichert werden. Bitte versuche es erneut.',
    en: 'The data could not be loaded or saved. Please try again.',
  },
  'error.send.failed': { de: 'Die E-Mail konnte nicht gesendet werden.', en: 'The email could not be sent.' },
  'error.send.unconfirmed': {
    de: 'Der Versand konnte nicht bestätigt werden. Prüfe zuerst „Gesendet“, bevor du die E-Mail erneut sendest.',
    en: 'Delivery could not be confirmed. Check Sent before you send the email again.',
  },
  'error.send.sentStatus': {
    de: 'Die E-Mail wurde gesendet, aber noch nicht unter „Gesendet“ abgelegt. Sende sie nicht erneut.',
    en: 'The email was sent but could not be filed in Sent yet. Do not send it again.',
  },
  'error.send.cleanup': {
    de: 'Die E-Mail wurde gesendet. Entwurf oder Kontakte konnten nicht aktualisiert werden.',
    en: 'The email was sent. The draft or contacts could not be updated.',
  },
  'error.send.notCancellable': {
    de: 'Der Versand läuft bereits oder ist erfolgt und kann nicht mehr abgebrochen werden.',
    en: 'This email is already being sent or was sent, so it can no longer be cancelled.',
  },
  'error.send.cancelFailed': {
    de: 'Der geplante Versand konnte nicht abgebrochen werden. Bitte versuche es erneut.',
    en: 'The scheduled send could not be cancelled. Please try again.',
  },
  'error.send.cancelUnsaved': {
    de: 'Der Versand wurde abgebrochen, die E-Mail konnte aber nicht in die Entwürfe verschoben werden. Sie wird nicht gesendet.',
    en: 'The send was cancelled, but the email could not be moved to Drafts. It will not be sent.',
  },
  'error.compose.invalidRecipient': {
    de: 'Bitte gib mindestens eine gültige E-Mail-Adresse ein.',
    en: 'Please enter at least one valid email address.',
  },
  'error.mode.liveOnly': { de: 'Das ist nur im Demo-Modus verfügbar.', en: 'This is only available in demo mode.' },
  'error.invalid': { de: 'Die Eingabe ist ungültig.', en: 'The input is invalid.' },
  'error.invalid.schedule': {
    de: 'Wähle einen Sendezeitpunkt mindestens eine Minute in der Zukunft.',
    en: 'Choose a send time at least one minute in the future.',
  },
  'error.invalid.snoozedUntil': { de: 'Wähle einen gültigen Zeitpunkt zum Zurückstellen.', en: 'Choose a valid snooze time.' },
  'error.invalid.label': { de: 'Dieses Label gibt es nicht mehr.', en: 'This label no longer exists.' },
  'error.invalid.labelName': { de: 'Gib einen Namen für das Label ein.', en: 'Enter a label name.' },
  'error.invalid.folder': { de: 'Dorthin kann das nicht verschoben werden.', en: 'This cannot be moved there.' },
  'error.demo.userExists': {
    de: 'Es gibt bereits einen Demo-Nutzer mit dieser E-Mail-Adresse.',
    en: 'A demo user with this email address already exists.',
  },
  'error.demo.invalidUser': {
    de: 'Bitte prüfe Name, E-Mail-Adresse, Rolle und Passwort (mindestens 8 Zeichen).',
    en: 'Please check the name, email address, role and password (at least 8 characters).',
  },
  'error.ai.invalid': {
    de: 'Die Eingabe für die KI ist leer oder zu lang.',
    en: 'The input for the AI is empty or too long.',
  },
  'error.ai.unavailable': {
    de: 'Die KI ist gerade nicht verfügbar. Bitte versuche es später erneut.',
    en: 'The AI is not available right now. Please try again later.',
  },
  'error.ai.limit': {
    de: 'Zu viele KI-Anfragen. Warte ein paar Minuten und versuche es dann erneut.',
    en: 'Too many AI requests. Wait a few minutes, then try again.',
  },
  'error.ai.blocked': {
    de: 'Die KI hat diese Anfrage aus Sicherheitsgründen abgelehnt. Formuliere sie bitte um.',
    en: 'The AI declined this request for safety reasons. Please rephrase it.',
  },
  'error.ai.failed': {
    de: 'Die KI konnte keine Antwort erstellen. Bitte versuche es erneut.',
    en: 'The AI could not produce a response. Please try again.',
  },
});

// Exact backend codes first, then a fallback for the wildcard families only (auth, network,
// permission, invalid, db). Other unknown codes, including unknown `ai:` codes, use common.error.
// Codes are never shown to the user.
const ERROR_KEYS: Record<string, string> = {
  'auth:invalid': 'error.auth.invalid',
  'auth:required': 'error.auth.required',
  'auth:not-authorized': 'error.auth.notAuthorized',
  'auth:weak-password': 'error.auth.weakPassword',
  'not-found': 'error.notFound',
  'send:failed': 'error.send.failed',
  'send:unconfirmed': 'error.send.unconfirmed',
  'send:sent-status': 'error.send.sentStatus',
  'send:cleanup': 'error.send.cleanup',
  'send:not-cancellable': 'error.send.notCancellable',
  'send:not-scheduled': 'error.send.notCancellable',
  'send:cancel-failed': 'error.send.cancelFailed',
  'send:cancel-unsaved': 'error.send.cancelUnsaved',
  'compose:invalid-recipient': 'error.compose.invalidRecipient',
  'mode:live-only': 'error.mode.liveOnly',
  'invalid:schedule': 'error.invalid.schedule',
  'invalid:snoozed-until': 'error.invalid.snoozedUntil',
  'invalid:label': 'error.invalid.label',
  'invalid:label-name': 'error.invalid.labelName',
  'invalid:folder': 'error.invalid.folder',
  'demo:user-exists': 'error.demo.userExists',
  'demo:invalid-user': 'error.demo.invalidUser',
  'ai:invalid': 'error.ai.invalid',
  'ai:unavailable': 'error.ai.unavailable',
  'ai:limit': 'error.ai.limit',
  'ai:blocked': 'error.ai.blocked',
  'ai:failed': 'error.ai.failed',
};
const PREFIX_KEYS: Record<string, string> = {
  auth: 'error.auth', network: 'error.network', permission: 'error.permission', invalid: 'error.invalid', db: 'error.db',
};

/**
 * Turns a backend error code (an Error message or string such as `auth:required`,
 * `db:42P01` or `ai:limit`) into a translated message. Unknown codes and plain
 * messages fall back to `common.error`; raw codes are never shown.
 */
export function describeError(lang: Lang, err: unknown): string {
  const raw = (err instanceof Error ? err.message : typeof err === 'string' ? err : '').trim();
  const prefix = /^([a-z]+):/.exec(raw)?.[1] ?? '';
  const key = Object.hasOwn(ERROR_KEYS, raw) ? ERROR_KEYS[raw]
    : Object.hasOwn(PREFIX_KEYS, prefix) ? PREFIX_KEYS[prefix] : 'common.error';
  return translate(lang, key);
}

function locale(lang: Lang): string {
  return lang === 'de' ? 'de-DE' : 'en-GB';
}

function parse(iso: string): Date | null {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** List column: time today, day + month this year, otherwise a short date. */
export function formatListTime(iso: string, lang: Lang, now: Date = new Date()): string {
  const d = parse(iso);
  if (!d) return '';
  const loc = locale(lang);
  const sameDay =
    d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  if (sameDay) return new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit' }).format(d);
  if (d.getFullYear() === now.getFullYear()) {
    return new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short' }).format(d);
  }
  return new Intl.DateTimeFormat(loc, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

/** Reader header: full weekday, date and time. */
export function formatFullDate(iso: string, lang: Lang): string {
  const d = parse(iso);
  if (!d) return '';
  return new Intl.DateTimeFormat(locale(lang), {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}
