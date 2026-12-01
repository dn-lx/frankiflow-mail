// AI writing helpers shared by the reader and the composer. No JSX, no path aliases: tested directly in Node.

/** Output languages offered for AI drafts and translations (ISO 639-1 code, English and German name). */
export const AI_LANGUAGES: readonly { code: string; en: string; de: string }[] = [
  { code: 'en', en: 'English', de: 'Englisch' },
  { code: 'de', en: 'German', de: 'Deutsch' },
  { code: 'fr', en: 'French', de: 'Französisch' },
  { code: 'es', en: 'Spanish', de: 'Spanisch' },
  { code: 'it', en: 'Italian', de: 'Italienisch' },
  { code: 'nl', en: 'Dutch', de: 'Niederländisch' },
  { code: 'pl', en: 'Polish', de: 'Polnisch' },
  { code: 'tr', en: 'Turkish', de: 'Türkisch' },
  { code: 'pt', en: 'Portuguese', de: 'Portugiesisch' },
  { code: 'ru', en: 'Russian', de: 'Russisch' },
  { code: 'uk', en: 'Ukrainian', de: 'Ukrainisch' },
  { code: 'ar', en: 'Arabic', de: 'Arabisch' },
  { code: 'zh', en: 'Chinese', de: 'Chinesisch' },
  { code: 'ja', en: 'Japanese', de: 'Japanisch' },
];

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c);
}

/** Escapes plain text and wraps paragraphs in `<p>`: a newline becomes `<br>`, a blank line starts a new paragraph. */
export function textToHtml(text: string): string {
  return text.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/)
    .map(paragraph => paragraph.replace(/^\n+|\n+$/g, ''))
    .filter(paragraph => paragraph.trim().length > 0)
    .map(paragraph => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** The error an aborted AI call rejects with (`name` is 'AbortError', like fetch's). */
export function abortError(): Error {
  const error = new Error('ai:aborted');
  error.name = 'AbortError';
  return error;
}

/** True for an aborted AI call or an aborted fetch (DOMException 'AbortError'). */
export function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError';
}

/** Throws `abortError()` when the signal is already aborted. */
export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

/** Waits `ms` milliseconds; rejects with `abortError()` as soon as the signal aborts. */
export function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
