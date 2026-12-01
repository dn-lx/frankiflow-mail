import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AI_LANGUAGES, textToHtml } from '../src/lib/ai.ts';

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
