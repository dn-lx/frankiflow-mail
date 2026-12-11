// The list of settings sections and keyboard shortcuts.

export type SectionId =
  | 'appearance'
  | 'reading'
  | 'sending'
  | 'signatures'
  | 'templates'
  | 'account'
  | 'shortcuts';

export interface SignatureDraft {
  id: string;
  mailboxId: string;
  html: string;
  isDefault: boolean;
  dirty: boolean;
}

export const SECTIONS: { id: SectionId; labelKey: string }[] = [
  { id: 'appearance', labelKey: 'settings.section.appearance' },
  { id: 'reading', labelKey: 'settings.section.reading' },
  { id: 'sending', labelKey: 'settings.section.sending' },
  { id: 'signatures', labelKey: 'settings.section.signatures' },
  { id: 'templates', labelKey: 'settings.section.templates' },
  { id: 'account', labelKey: 'settings.section.account' },
  { id: 'shortcuts', labelKey: 'settings.section.shortcuts' },
];

export const SHORTCUTS_LIST: { keys: string[]; labelKey: string }[] = [
  { keys: ['j', 'k'], labelKey: 'settings.shortcuts.nextPrev' },
  { keys: ['Enter'], labelKey: 'settings.shortcuts.open' },
  { keys: ['u'], labelKey: 'settings.shortcuts.back' },
  { keys: ['c'], labelKey: 'settings.shortcuts.compose' },
  { keys: ['/'], labelKey: 'settings.shortcuts.search' },
  { keys: ['e'], labelKey: 'settings.shortcuts.archive' },
  { keys: ['#'], labelKey: 'settings.shortcuts.delete' },
  { keys: ['s'], labelKey: 'settings.shortcuts.star' },
  { keys: ['r'], labelKey: 'settings.shortcuts.reply' },
  { keys: ['a'], labelKey: 'settings.shortcuts.replyAll' },
  { keys: ['f'], labelKey: 'settings.shortcuts.forward' },
  { keys: ['?'], labelKey: 'settings.shortcuts.help' },
  { keys: ['Ctrl/⌘', 'Enter'], labelKey: 'settings.shortcuts.send' },
];

export function stripHtmlPreview(html: string): string {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length > 120 ? `${text.slice(0, 117)}…` : text;
}
