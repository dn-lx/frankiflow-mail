import type { AiGenerateRequest, AiTranslateRequest } from './types.ts';

// Shared by the demo and live backends: the limits of the AI contract. Invalid input throws `ai:invalid`.
export const AI_LIMITS = { prompt: 2000, context: 8000, translate: 20000 } as const;
const TONES = new Set(['neutral', 'formal', 'friendly', 'concise']);
const LENGTHS = new Set(['short', 'medium', 'long']);
const LANGUAGE = /^[a-z]{2}$/;

function invalid(): Error { return new Error('ai:invalid'); }

function text(value: unknown, max: number): string {
  if (typeof value !== 'string' || value.length > max) throw invalid();
  return value;
}

export function validateGenerate(req: AiGenerateRequest): AiGenerateRequest {
  const prompt = typeof req?.prompt === 'string' ? req.prompt.trim() : '';
  if (!prompt || prompt.length > AI_LIMITS.prompt) throw invalid();
  if (!TONES.has(req.tone) || !LENGTHS.has(req.length) || !LANGUAGE.test(String(req.language))) throw invalid();
  const result: AiGenerateRequest = { prompt, tone: req.tone, length: req.length, language: req.language };
  if (req.reply !== undefined) {
    result.reply = { subject: text(req.reply?.subject, 998), text: text(req.reply?.text, AI_LIMITS.context) };
  }
  if (req.currentDraft !== undefined) result.currentDraft = text(req.currentDraft, AI_LIMITS.context);
  return result;
}

export function validateTranslate(req: AiTranslateRequest): AiTranslateRequest {
  const value = typeof req?.text === 'string' ? req.text : '';
  if (!value.trim() || value.length > AI_LIMITS.translate || !LANGUAGE.test(String(req.targetLanguage))) throw invalid();
  if (req.format !== undefined && req.format !== 'text' && req.format !== 'html') throw invalid();
  return { text: value, targetLanguage: req.targetLanguage, ...(req.format === 'html' ? { format: 'html' as const } : {}) };
}
