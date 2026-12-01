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
 * True when a plain-text translation would lose something: images and any formatting beyond
 * plain paragraphs and line breaks. Such text is translated as HTML (`prepareHtmlTranslation`);
 * only when that HTML is too long does the composer fall back to plain text and ask first.
 */
export function translationIsLossy(ownHtml: string, win: DomWindow): boolean {
  const body = parse(ownHtml, win).body;
  return Array.from(body.querySelectorAll('*')).some(
    (el) => !PLAIN_TAGS.has(el.tagName) || el.attributes.length > 0,
  );
}

/**
 * Stands in for an image while the HTML is translated; the translator keeps it as text. The tag
 * is random per translation, so text the user typed never matches a token.
 */
const imageToken = (tag: string, index: number) => `[[ff-img-${tag}-${index}]]`;
const imageTokenPattern = (tag: string) => new RegExp(String.raw`\[\[ff-img-${tag}-(\d+)\]\]`, 'g');

function randomTag(): string {
  return Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, '') || 'x';
}

export interface HtmlTranslationInput {
  /** The own HTML with every image replaced by a token. Sent with `format: 'html'`. */
  html: string;
  /** The original images (outer HTML), by token index. */
  images: string[];
  /** Random part of this translation's image tokens (a-z, 0-9). */
  tag: string;
}

/**
 * Prepares formatted own text for an HTML translation. Images are not sent (they can be large
 * data URLs and are not text); each becomes a token that `restoreHtmlTranslation` puts back.
 */
export function prepareHtmlTranslation(ownHtml: string, win: DomWindow, tagForTests?: string): HtmlTranslationInput {
  const body = parse(ownHtml, win).body;
  let tag = tagForTests ?? randomTag();
  while (body.textContent?.includes(`ff-img-${tag}-`)) tag = randomTag();
  const images: string[] = [];
  body.querySelectorAll('img').forEach((img) => {
    const token = body.ownerDocument.createTextNode(imageToken(tag, images.length));
    images.push(img.outerHTML);
    img.replaceWith(token);
  });
  return { html: body.innerHTML.trim(), images, tag };
}

/**
 * Puts the original images back into a translated (already sanitized) HTML body. Images the
 * translation added are dropped; images whose token went missing are kept at the end, so no
 * picture is lost.
 */
export function restoreHtmlTranslation(cleanHtml: string, input: Pick<HtmlTranslationInput, 'images' | 'tag'>, win: DomWindow): string {
  const { images } = input;
  const doc = parse(cleanHtml, win);
  doc.body.querySelectorAll('img').forEach((img) => img.remove());
  const imageNode = (index: number) => {
    const template = doc.createElement('template');
    template.innerHTML = images[index];
    return template.content;
  };
  const used = new Set<number>();
  const walker = doc.createTreeWalker(doc.body, 4 /* NodeFilter.SHOW_TEXT */);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const node of texts) {
    const value = node.nodeValue ?? '';
    const matches = Array.from(value.matchAll(imageTokenPattern(input.tag)));
    if (!matches.length) continue;
    const fragment = doc.createDocumentFragment();
    let last = 0;
    for (const match of matches) {
      const at = match.index ?? 0;
      fragment.append(value.slice(last, at));
      const index = Number(match[1]);
      if (index < images.length && !used.has(index)) {
        used.add(index);
        fragment.append(imageNode(index));
      }
      last = at + match[0].length;
    }
    fragment.append(value.slice(last));
    node.replaceWith(fragment);
  }
  images.forEach((_, index) => {
    if (used.has(index)) return;
    const p = doc.createElement('p');
    p.append(imageNode(index));
    doc.body.append(p);
  });
  return doc.body.innerHTML;
}

/**
 * Whether a finished translation may replace the user's text: only when their own text (without
 * signature and quote) is still exactly what was sent for translation. Otherwise the user kept
 * typing and their edits win.
 */
export function canApplyTranslation(startOwnHtml: string, currentHtml: string, win: DomWindow): boolean {
  return splitBody(currentHtml, win).own === startOwnHtml;
}
