// Composer AI helpers: splitting the body from signature and quote, Insert / Replace,
// the generate request and the subject rule. Runs in Node with jsdom.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jsdom from 'jsdom';
import {
  AI_CONTEXT_MAX,
  AI_PROMPT_MAX,
  appendOwn,
  buildGenerateRequest,
  canApplyTranslation,
  isBlankHtml,
  nextSubject,
  quotedHtml,
  replaceOwn,
  splitBody,
  translationIsLossy,
} from '../src/components/composer/ai-core.ts';

const { JSDOM } = jsdom;
const win = new JSDOM('').window as unknown as Window & typeof globalThis;

const SIG = '<div data-ff-signature=""><p>--&nbsp;</p><p>Gruss</p></div>';
const QUOTE = '<p data-ff-quote-header="">Am Montag schrieb Kunde:</p><blockquote data-ff-quote=""><p>Alt</p></blockquote>';

describe('splitBody', () => {
  it('separates own text from signature and quote', () => {
    const parts = splitBody(`<p>Hallo</p><p>Text</p>${SIG}${QUOTE}`, win);
    assert.equal(parts.own, '<p>Hallo</p><p>Text</p>');
    assert.ok(parts.rest.startsWith('<div data-ff-signature'));
    assert.ok(parts.rest.includes('data-ff-quote'));
  });

  it('treats a body without markers as own text only', () => {
    assert.deepEqual(splitBody('<p>Nur Text</p>', win), { own: '<p>Nur Text</p>', rest: '' });
  });

  it('stops at a quote when there is no signature', () => {
    const parts = splitBody(`<p>Antwort</p>${QUOTE}`, win);
    assert.equal(parts.own, '<p>Antwort</p>');
    assert.ok(parts.rest.startsWith('<p data-ff-quote-header'));
  });

  it('finds the quoted original', () => {
    assert.equal(quotedHtml(`<p>x</p>${QUOTE}`, win), '<p>Alt</p>');
    assert.equal(quotedHtml('<p>x</p>', win), '');
  });

  it('recognises empty own text', () => {
    assert.equal(isBlankHtml('<p><br></p>', win), true);
    assert.equal(isBlankHtml('<p>a</p>', win), false);
  });
});

describe('replaceOwn and appendOwn', () => {
  it('Replace keeps signature and quote', () => {
    const out = replaceOwn(`<p>Alt</p>${SIG}${QUOTE}`, '<p>Neu</p>', win);
    assert.equal(out, `<p>Neu</p>${SIG}${QUOTE}`);
  });

  it('Replace with nothing leaves an empty paragraph above the signature', () => {
    assert.equal(replaceOwn(`<p>Alt</p>${SIG}`, '', win), `<p><br></p>${SIG}`);
  });

  it('Insert adds after the own text and before the signature, dropping trailing empty lines', () => {
    const out = appendOwn(`<p>Hallo</p><p><br></p>${SIG}`, '<p>KI</p>', win);
    assert.equal(out, `<p>Hallo</p><p>KI</p>${SIG}`);
  });

  it('Insert into an empty body fills the first paragraph', () => {
    assert.equal(appendOwn(`<p><br></p>${SIG}`, '<p>KI</p>', win), `<p>KI</p>${SIG}`);
  });
});

describe('buildGenerateRequest', () => {
  it('trims the prompt and leaves context out unless given', () => {
    const req = buildGenerateRequest({ prompt: '  Angebot  ', tone: 'formal', length: 'short', language: 'de' });
    assert.deepEqual(req, { prompt: 'Angebot', tone: 'formal', length: 'short', language: 'de' });
  });

  it('cuts prompt and thread context to their limits', () => {
    const req = buildGenerateRequest({
      prompt: 'p'.repeat(AI_PROMPT_MAX + 50),
      tone: 'neutral',
      length: 'medium',
      language: 'en',
      reply: { subject: 'Angebot', text: 'x'.repeat(AI_CONTEXT_MAX + 100) },
    });
    assert.equal(req.prompt.length, AI_PROMPT_MAX);
    assert.equal(req.reply?.subject, 'Angebot');
    assert.equal(req.reply?.text.length, AI_CONTEXT_MAX);
  });

  it('drops empty thread context', () => {
    const req = buildGenerateRequest({ prompt: 'x', tone: 'neutral', length: 'long', language: 'en', reply: { subject: 's', text: '  ' } });
    assert.equal(req.reply, undefined);
  });
});

describe('nextSubject', () => {
  it('fills an empty subject', () => {
    assert.equal(nextSubject('', 'Angebot', false), 'Angebot');
  });

  it('keeps an existing subject unless the user asks for the AI one', () => {
    assert.equal(nextSubject('AW: Termin', 'Re: Termin', false), 'AW: Termin');
    assert.equal(nextSubject('AW: Termin', 'Re: Termin', true), 'Re: Termin');
  });

  it('never replaces with an empty AI subject', () => {
    assert.equal(nextSubject('Alt', '  ', true), 'Alt');
  });
});

describe('translate draft', () => {
  it('applies the result only when the own text is unchanged', () => {
    const start = splitBody(`<p>Hallo</p>${SIG}`, win).own;
    assert.equal(canApplyTranslation(start, `<p>Hallo</p>${SIG}`, win), true);
    // A changed signature (other sender) does not block it: only the user's own text counts.
    assert.equal(canApplyTranslation(start, `<p>Hallo</p><div data-ff-signature=""><p>Neu</p></div>`, win), true);
    assert.equal(canApplyTranslation(start, `<p>Hallo Welt</p>${SIG}`, win), false);
  });

  it('treats plain paragraphs and line breaks as lossless', () => {
    assert.equal(translationIsLossy('<p>Hallo<br>Welt</p><p><br></p><div>x</div>', win), false);
  });

  it('flags images and formatting as lossy', () => {
    assert.equal(translationIsLossy('<p>Hi <b>du</b></p>', win), true);
    assert.equal(translationIsLossy('<p><img src="data:image/png;base64,QUJD"></p>', win), true);
    assert.equal(translationIsLossy('<ul><li>a</li></ul>', win), true);
    assert.equal(translationIsLossy('<p><a href="https://x.de">x</a></p>', win), true);
    assert.equal(translationIsLossy('<p style="color:red">x</p>', win), true);
  });
});
