import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { describeError, registerStrings, translate, type Lang } from '../src/lib/i18n.ts';

const CODES = [
  'auth:invalid', 'auth:required', 'auth:not-authorized', 'auth:weak-password', 'auth:something-new',
  'network:offline', 'network:timeout',
  'permission:denied',
  'not-found',
  'db:42P01', 'db:unknown', 'db:PGRST204',
  'send:failed', 'send:unconfirmed', 'send:sent-status', 'send:cleanup',
  'compose:invalid-recipient',
  'mode:live-only',
  'invalid:schedule', 'invalid:folder', 'invalid:label', 'invalid:label-name', 'invalid:snoozed-until', 'invalid:other',
  'demo:user-exists', 'demo:invalid-user',
  'ai:invalid', 'ai:unavailable', 'ai:limit', 'ai:blocked', 'ai:failed',
];

describe('describeError', () => {
  for (const lang of ['en', 'de'] as Lang[]) {
    it(`maps every backend code to translated text (${lang})`, () => {
      const generic = translate(lang, 'common.error');
      for (const code of CODES) {
        const text = describeError(lang, new Error(code));
        assert.ok(text.length > 0, code);
        assert.equal(text.includes(code), false, `${code} leaks the raw code`);
        assert.doesNotMatch(text, /^[a-z]+:/, `${code} looks like a code`);
        assert.notEqual(text, generic, `${code} falls back to common.error`);
      }
    });
  }

  it('uses specific messages for the AI and send codes', () => {
    assert.equal(describeError('en', new Error('ai:limit')), translate('en', 'error.ai.limit'));
    assert.equal(describeError('de', 'ai:blocked'), translate('de', 'error.ai.blocked'));
    assert.match(describeError('en', new Error('send:unconfirmed')), /Sent/);
    assert.equal(describeError('en', new Error('invalid:schedule')), translate('en', 'error.invalid.schedule'));
    assert.equal(describeError('en', new Error('demo:user-exists')), translate('en', 'error.demo.userExists'));
  });

  it('maps each ai:* code to its own message', () => {
    for (const lang of ['en', 'de'] as Lang[]) {
      for (const name of ['invalid', 'unavailable', 'limit', 'blocked', 'failed']) {
        assert.equal(describeError(lang, new Error(`ai:${name}`)), translate(lang, `error.ai.${name}`));
      }
    }
  });

  it('maps invalid:label-name to its own message', () => {
    assert.equal(describeError('en', new Error('invalid:label-name')), 'Enter a label name.');
    assert.equal(describeError('de', new Error('invalid:label-name')), 'Gib einen Namen für das Label ein.');
  });

  it('uses common.error for unknown codes outside the wildcard families', () => {
    for (const code of ['ai:other', 'ai:', 'send:other', 'compose:other', 'mode:other', 'demo:other']) {
      assert.equal(describeError('en', new Error(code)), translate('en', 'common.error'), code);
    }
  });

  it('falls back to common.error for unknown codes, plain text and non-errors', () => {
    for (const value of [new Error('weird:code'), new Error('Something exploded at row 7'), 'constructor', '', null, 42, {}]) {
      assert.equal(describeError('en', value), translate('en', 'common.error'));
    }
  });

  it('does not show suffix text after a known prefix', () => {
    const text = describeError('en', new Error('auth: secret detail from the server'));
    assert.equal(text, translate('en', 'error.auth'));
  });
});

describe('translate', () => {
  it('falls back to English, then German, then the key', () => {
    registerStrings({
      'test.onlyEn': { de: '', en: 'English only' },
      'test.onlyDe': { de: 'Nur Deutsch', en: '' },
    });
    assert.equal(translate('de', 'test.onlyEn'), 'English only');
    assert.equal(translate('en', 'test.onlyDe'), 'Nur Deutsch');
    assert.equal(translate('en', 'test.missing'), 'test.missing');
  });

  it('fills placeholders', () => {
    registerStrings({ 'test.vars': { de: 'Hallo {name}', en: 'Hello {name} {other}' } });
    assert.equal(translate('en', 'test.vars', { name: 'Ana' }), 'Hello Ana {other}');
  });
});
