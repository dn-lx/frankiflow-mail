import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import DOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';
import { filterStyle } from '../src/lib/mail/safe-style.ts';
import { sanitizeEditorHtml, type PurifyLike } from '../src/components/settings/sanitize.ts';
import { createHtmlKit } from '../src/components/composer/html-core.ts';

describe('filterStyle', () => {
  it('keeps font size, colour and simple text styling', () => {
    assert.equal(filterStyle('font-size: x-large; color: #112233'), 'font-size: x-large; color: #112233');
    assert.equal(filterStyle('FONT-SIZE:14px;font-weight:bold'), 'font-size: 14px; font-weight: bold');
    assert.equal(filterStyle('color: rgb(32, 33, 36)'), 'color: rgb(32, 33, 36)');
  });

  it('drops everything else', () => {
    assert.equal(filterStyle('background: url(https://x/y.png)'), '');
    assert.equal(filterStyle('position: fixed; top: 0; font-size: 12px'), 'font-size: 12px');
    assert.equal(filterStyle('font-size: expression(alert(1))'), '');
    assert.equal(filterStyle('font-size: 9999px'), '');
    assert.equal(filterStyle('font-family: Arial, sans-serif; color: url(x)'), 'font-family: Arial, sans-serif');
  });
});

describe('style in signatures', () => {
  const win = new JSDOM('').window;
  const purify = DOMPurify(win) as unknown as PurifyLike;
  const kit = createHtmlKit({ win: win as unknown as Window & typeof globalThis, purify: purify as never });

  it('settings sanitizer keeps a font size and drops unsafe style', () => {
    const out = sanitizeEditorHtml('<p><span style="font-size: large; position: fixed">Hi</span></p>', purify);
    assert.equal(out.includes('font-size: large'), true);
    assert.equal(out.includes('position'), false);
  });

  it('composer keeps the size in a signature and in the composed body', () => {
    const html = '<p><span style="font-size: x-large; background: url(x)">Hi</span></p>';
    assert.equal(kit.signatureInner(html).includes('font-size: x-large'), true);
    assert.equal(kit.signatureInner(html).includes('background'), false);
    assert.equal(kit.cleanComposeHtml(html).includes('font-size: x-large'), true);
  });

  it('quoted mail and pasted text still lose style', () => {
    const html = '<p><span style="font-size: x-large">Hi</span></p>';
    assert.equal(kit.cleanPastedHtml(html).includes('style'), false);
  });
});
