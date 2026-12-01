// Pure helpers for "Write with AI" and "Translate draft" in the composer. No React, no JSX,
// no path aliases: the DOM window is injected, so the code runs in the browser and in Node (jsdom).

import type { AiGenerateRequest, AiLength, AiTone } from '../../lib/backend/types.ts';

export const AI_PROMPT_MAX = 2000;
export const AI_CONTEXT_MAX = 8000;
export const AI_TRANSLATE_MAX = 20000;
export const AI_TONES: readonly AiTone[] = ['neutral', 'formal', 'friendly', 'concise'];
export const AI_LENGTHS: readonly AiLength[] = ['short', 'medium', 'long'];

/** Blocks that are not the user's own text: signature, quote header and quoted original. */
const MARKER_SELECTOR = '[data-ff-signature],[data-ff-quote-header],[data-ff-quote]';
const EMPTY_PARAGRAPH = '<p><br></p>';

type DomWindow = Window & typeof globalThis;

export interface BodyParts {
  /** The user's own text: every top-level node before the first signature / quote block. */
  own: string;
  /** Signature, quote header and quoted original (unchanged). */
  rest: string;
}

function parse(html: string, win: DomWindow): Document {
  return new win.DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
}

function isBlank(node: Node): boolean {
  if ((node.textContent ?? '').trim()) return false;
  return !(node.nodeType === 1 && (node as Element).querySelector('img,li,hr,table'));
}

function isMarker(node: Node): boolean {
  return node.nodeType === 1 && (node as Element).matches(MARKER_SELECTOR);
}

/** Splits composer HTML into the user's own text and the rest (signature, quote). */
export function splitBody(html: string, win: DomWindow): BodyParts {
  const doc = parse(html, win);
  const own = doc.createElement('div');
  const rest = doc.createElement('div');
  let inRest = false;
  for (const node of Array.from(doc.body.childNodes)) {
    if (!inRest && isMarker(node)) inRest = true;
    (inRest ? rest : own).appendChild(node);
  }
  return { own: own.innerHTML, rest: rest.innerHTML };
}

/** Inner HTML of the quoted original (`data-ff-quote`), or '' when there is none. */
export function quotedHtml(html: string, win: DomWindow): string {
  return parse(html, win).body.querySelector('[data-ff-quote]')?.innerHTML ?? '';
}

/** True when the HTML has no visible content (only empty paragraphs and line breaks). */
export function isBlankHtml(html: string, win: DomWindow): boolean {
  return isBlank(parse(html, win).body);
}

/** Replaces the user's own text with `ownHtml`; signature and quote stay. */
export function replaceOwn(html: string, ownHtml: string, win: DomWindow): string {
  const { rest } = splitBody(html, win);
  return (ownHtml || EMPTY_PARAGRAPH) + rest;
}

/** Adds `addHtml` at the end of the user's own text, before signature and quote. Trailing empty lines are dropped. */
export function appendOwn(html: string, addHtml: string, win: DomWindow): string {
  const { own, rest } = splitBody(html, win);
  const doc = parse(own, win);
  const nodes = Array.from(doc.body.childNodes);
  while (nodes.length && isBlank(nodes[nodes.length - 1])) nodes.pop()?.remove();
  const kept = nodes.length ? doc.body.innerHTML : '';
  return kept + (addHtml || EMPTY_PARAGRAPH) + rest;
}

export interface GenerateInput {
  prompt: string;
  tone: AiTone;
  length: AiLength;
  language: string;
  /** Thread context, only when the user allowed it. */
  reply?: { subject: string; text: string };
}

/** The request for backend.aiGenerate: trimmed prompt, context cut to 8000 characters. */
export function buildGenerateRequest(input: GenerateInput): AiGenerateRequest {
  const req: AiGenerateRequest = {
    prompt: input.prompt.trim().slice(0, AI_PROMPT_MAX),
    tone: input.tone,
    length: input.length,
    language: input.language,
  };
  if (input.reply && input.reply.text.trim()) {
    req.reply = { subject: input.reply.subject, text: input.reply.text.trim().slice(0, AI_CONTEXT_MAX) };
  }
  return req;
}

/** Subject after Insert / Replace: the AI subject only when the current one is empty or the user asked for it. */
export function nextSubject(current: string, aiSubject: string, useSubject: boolean): string {
  const proposed = aiSubject.trim();
  if (!proposed) return current;
  return useSubject || !current.trim() ? proposed : current;
}

const PLAIN_TAGS = new Set(['P', 'BR', 'DIV']);

/**
 * True when translating would lose something: the translation comes back as plain text, so
 * images and any formatting beyond plain paragraphs and line breaks would be removed.
 */
export function translationIsLossy(ownHtml: string, win: DomWindow): boolean {
  const body = parse(ownHtml, win).body;
  return Array.from(body.querySelectorAll('*')).some(
    (el) => !PLAIN_TAGS.has(el.tagName) || el.attributes.length > 0,
  );
}

/**
 * Whether a finished translation may replace the user's text: only when their own text (without
 * signature and quote) is still exactly what was sent for translation. Otherwise the user kept
 * typing and their edits win.
 */
export function canApplyTranslation(startOwnHtml: string, currentHtml: string, win: DomWindow): boolean {
  return splitBody(currentHtml, win).own === startOwnHtml;
}
