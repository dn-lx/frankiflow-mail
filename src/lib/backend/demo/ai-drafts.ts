// The ready-made texts the demo returns instead of calling an AI.

import type { AiDraft, AiGenerateRequest, AiTone } from '../types.ts';

const AI_TONE_TEXT: Record<AiTone, { en: string; de: string }> = {
  neutral: { en: 'Here is a short summary of the request', de: 'Hier eine kurze Zusammenfassung des Anliegens' },
  formal: { en: 'Please allow us to address the following matter', de: 'Gestatten Sie uns, auf folgendes Anliegen einzugehen' },
  friendly: { en: 'Thanks so much for getting in touch', de: 'Vielen Dank, dass du dich meldest' },
  concise: { en: 'In brief', de: 'Kurz gesagt' },
};

/** Deterministic demo draft: greeting, 1–3 paragraphs that restate the prompt, sign-off. */
export function demoDraft(req: AiGenerateRequest): AiDraft {
  const de = req.language === 'de';
  const prompt = req.prompt.replace(/\s+/g, ' ').trim();
  const subject = req.reply
    ? `Re: ${req.reply.subject.replace(/^\s*((re|aw|antw)\s*:\s*)+/i, '').trim()}`
    : (prompt.charAt(0).toUpperCase() + prompt.slice(1)).slice(0, 60);
  const greeting =
    req.tone === 'formal'
      ? de ? 'Sehr geehrte Damen und Herren,' : 'Dear Sir or Madam,'
      : req.tone === 'friendly'
        ? de ? 'Hallo,' : 'Hi,'
        : de ? 'Guten Tag,' : 'Hello,';
  const signOff =
    req.tone === 'formal'
      ? de ? 'Mit freundlichen Grüßen' : 'Yours sincerely'
      : req.tone === 'friendly'
        ? de ? 'Viele Grüße' : 'Best wishes'
        : de ? 'Beste Grüße' : 'Kind regards';
  const lead = AI_TONE_TEXT[req.tone][de ? 'de' : 'en'];
  const paragraphs = [
    `${lead}: ${prompt}`,
    de
      ? 'Wir kümmern uns darum und melden uns mit allen Details.'
      : 'We will take care of it and get back to you with all the details.',
    de
      ? 'Falls du noch Fragen hast, antworte einfach auf diese E-Mail.'
      : 'If you have any questions, simply reply to this email.',
  ].slice(0, req.length === 'short' ? 1 : req.length === 'medium' ? 2 : 3);
  return { subject, text: [greeting, ...paragraphs, signOff].join('\n\n') };
}
