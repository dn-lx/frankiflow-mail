// Dates, file sizes and other small helpers of the compose window.

export const AUTOSAVE_MS = 3000;
export const ATTACHMENT_WORDS = /anhang|angehängt|attached|attachment/i;

export function formatSize(bytes: number, lang: 'de' | 'en'): string {
  const loc = lang === 'de' ? 'de-DE' : 'en-GB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${new Intl.NumberFormat(loc, { maximumFractionDigits: 0 }).format(bytes / 1024)} KB`;
  return `${new Intl.NumberFormat(loc, { maximumFractionDigits: 1 }).format(bytes / (1024 * 1024))} MB`;
}

export function nextAt(days: number, hour: number, from = new Date()): Date {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d;
}

export function nextMonday(from = new Date()): Date {
  const day = from.getDay(); // 0 Sun .. 6 Sat
  const add = ((8 - day) % 7) || 7;
  return nextAt(add, 8, from);
}

export function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function isDialogTarget(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('dialog');
}
