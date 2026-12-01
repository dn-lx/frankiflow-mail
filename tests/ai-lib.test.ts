import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { abortableDelay, abortError, AI_LANGUAGES, isAbortError, textToHtml, throwIfAborted } from '../src/lib/ai.ts';

describe('AI_LANGUAGES', () => {
  it('lists the fixed languages with English and German names', () => {
    assert.deepEqual(
      AI_LANGUAGES.map((l) => l.code),
      ['en', 'de', 'fr', 'es', 'it', 'nl', 'pl', 'tr', 'pt', 'ru', 'uk', 'ar', 'zh', 'ja']
    );
    for (const l of AI_LANGUAGES) {
      assert.match(l.code, /^[a-z]{2}$/);
      assert.ok(l.en.length > 0 && l.de.length > 0, l.code);
    }
    assert.equal(AI_LANGUAGES.find((l) => l.code === 'de')?.de, 'Deutsch');
  });
});

describe('textToHtml', () => {
  it('wraps paragraphs, keeps single newlines as <br>', () => {
    assert.equal(textToHtml('Hallo,\n\nZeile 1\nZeile 2\n\n\nGruß'), '<p>Hallo,</p><p>Zeile 1<br>Zeile 2</p><p>Gruß</p>');
  });

  it('escapes HTML', () => {
    assert.equal(
      textToHtml('<script>alert("x")</script> & \'y\''),
      '<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;</p>'
    );
  });

  it('handles CRLF, whitespace-only lines and empty input', () => {
    assert.equal(textToHtml('a\r\nb\r\n  \r\nc'), '<p>a<br>b</p><p>c</p>');
    assert.equal(textToHtml(''), '');
    assert.equal(textToHtml('\n\n'), '');
  });
});

describe('abort helpers', () => {
  it('abortError is recognised by isAbortError, like a fetch AbortError', () => {
    const err = abortError();
    assert.equal(err.name, 'AbortError');
    assert.equal(isAbortError(err), true);
    assert.equal(isAbortError(new DOMException('x', 'AbortError')), true);
    assert.equal(isAbortError(new Error('ai:failed')), false);
    assert.equal(isAbortError(null), false);
  });

  it('throwIfAborted throws only for an aborted signal', () => {
    throwIfAborted(undefined);
    const c = new AbortController();
    throwIfAborted(c.signal);
    c.abort();
    assert.throws(() => throwIfAborted(c.signal), (e: unknown) => isAbortError(e));
  });

  it('abortableDelay resolves after the delay and rejects when aborted', async () => {
    await abortableDelay(1);
    const c = new AbortController();
    const pending = abortableDelay(10_000, c.signal);
    c.abort();
    await assert.rejects(pending, (e: unknown) => isAbortError(e));
    await assert.rejects(abortableDelay(1, c.signal), (e: unknown) => isAbortError(e));
  });
});
