import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cleanPreview } from '../src/lib/backend/supabase/map.ts';

describe('cleanPreview', () => {
  it('leaves plain text alone', () => {
    assert.equal(cleanPreview('Guten Tag, danke.'), 'Guten Tag, danke.');
  });
  it('turns an HTML preview into plain text', () => {
    const html = '<table border="0" style="background-color: #f4f4"><style>a{}</style><tr><td>Hallo&nbsp;Welt &amp; Co</td></tr></table>';
    assert.equal(cleanPreview(html), 'Hallo Welt & Co');
  });
  it('copes with a preview cut off inside a tag', () => {
    assert.equal(cleanPreview('Text <table border="0" cellpad'), 'Text');
  });
});
