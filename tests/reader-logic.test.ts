import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TRANSLATE_CHARS,
  buildSnoozeOptions,
  isSameLanguage,
  prepareTranslationText,
  primaryMoveAction,
} from '../src/components/reader/reader-logic.ts';

// Echoes key and vars so labels can be checked without the string table.
const t = (key: string, vars?: Record<string, string | number>) =>
  vars && 'time' in vars ? `${key}|${vars.time}` : key;

function local(y: number, m: number, d: number, h: number, min = 0): Date {
  return new Date(y, m - 1, d, h, min, 0, 0);
}

describe('buildSnoozeOptions', () => {
  it('lists later today, tomorrow, weekend, next Monday and custom in order', () => {
    // Wednesday 2026-12-02 10:15
    const options = buildSnoozeOptions(t, 'en', local(2026, 12, 2, 10, 15));
    assert.deepEqual(options.map((o) => o.id), ['later', 'tomorrow', 'weekend', 'monday', 'custom']);
    assert.equal(options.at(-1)!.date, undefined);
    assert.equal(options.at(-1)!.label, 'snooze.custom');
  });

  it('computes the preset dates', () => {
    const now = local(2026, 12, 2, 10, 15); // Wednesday
    const byId = Object.fromEntries(buildSnoozeOptions(t, 'en', now).map((o) => [o.id, o.date]));
    assert.deepEqual(byId.later, local(2026, 12, 2, 14)); // +3h rounded up to the hour
    assert.deepEqual(byId.tomorrow, local(2026, 12, 3, 8));
    assert.deepEqual(byId.weekend, local(2026, 12, 5, 8)); // Saturday
    assert.deepEqual(byId.monday, local(2026, 12, 7, 8));
  });

  it('labels show each option\'s own time, not a hardcoded 08:00', () => {
    const options = buildSnoozeOptions(t, 'en', local(2026, 12, 2, 10, 15));
    const later = options.find((o) => o.id === 'later')!;
    assert.equal(later.label, 'snooze.laterToday|14:00');
    assert.ok(!later.label.includes('08:00'));
    assert.equal(options.find((o) => o.id === 'tomorrow')!.label, 'snooze.tomorrow|08:00');

    const evening = buildSnoozeOptions(t, 'de', local(2026, 12, 2, 16, 30));
    assert.equal(evening.find((o) => o.id === 'later')!.label, 'snooze.laterToday|20:00');
  });

  it('hides later today once it would fall after 21:00', () => {
    const lateIds = buildSnoozeOptions(t, 'en', local(2026, 12, 2, 18, 30)).map((o) => o.id);
    assert.ok(!lateIds.includes('later'));
    assert.deepEqual(lateIds, ['tomorrow', 'weekend', 'monday', 'custom']);
    // 18:00 exactly -> 21:00 is still offered.
    const edge = buildSnoozeOptions(t, 'en', local(2026, 12, 2, 18, 0));
    assert.deepEqual(edge.find((o) => o.id === 'later')?.date, local(2026, 12, 2, 21));
  });

  it('weekend moves to next Saturday once Saturday 08:00 has passed', () => {
    const sat = buildSnoozeOptions(t, 'en', local(2026, 12, 5, 9));
    assert.deepEqual(sat.find((o) => o.id === 'weekend')!.date, local(2026, 12, 12, 8));
    const satEarly = buildSnoozeOptions(t, 'en', local(2026, 12, 5, 7));
    assert.deepEqual(satEarly.find((o) => o.id === 'weekend')!.date, local(2026, 12, 5, 8));
  });

  it('every dated option lies in the future', () => {
    const now = local(2026, 12, 6, 23, 59); // Sunday night
    for (const o of buildSnoozeOptions(t, 'en', now)) {
      if (o.date) assert.ok(o.date.getTime() > now.getTime(), o.id);
    }
  });
});

describe('prepareTranslationText', () => {
  it('trims and reports empty text', () => {
    assert.deepEqual(prepareTranslationText('  \n\t '), { text: '', truncated: false });
    assert.deepEqual(prepareTranslationText('  Hallo  '), { text: 'Hallo', truncated: false });
  });

  it('keeps text up to the limit unchanged', () => {
    const text = 'a'.repeat(MAX_TRANSLATE_CHARS);
    assert.deepEqual(prepareTranslationText(text), { text, truncated: false });
    assert.equal(MAX_TRANSLATE_CHARS, 20000);
  });

  it('cuts longer text to the limit and flags it', () => {
    const result = prepareTranslationText(`  ${'b'.repeat(MAX_TRANSLATE_CHARS + 50)}  `);
    assert.equal(result.truncated, true);
    assert.equal(result.text.length, MAX_TRANSLATE_CHARS);
  });

  it('never splits a surrogate pair at the cut', () => {
    const result = prepareTranslationText(`abc😀def`, 4);
    assert.equal(result.truncated, true);
    assert.equal(result.text, 'abc');
  });
});

describe('primaryMoveAction', () => {
  it('moves to inbox in the Snoozed folder', () => {
    assert.deepEqual(primaryMoveAction(true), { folder: 'inbox', toastKey: 'reader.toast.notSpam' });
  });

  it('archives everywhere else', () => {
    assert.deepEqual(primaryMoveAction(false), { folder: 'archive', toastKey: 'reader.toast.archived' });
  });
});

describe('isSameLanguage', () => {
  it('matches the base language, ignoring case and region', () => {
    assert.equal(isSameLanguage('en', 'en'), true);
    assert.equal(isSameLanguage('EN-us', 'en'), true);
    assert.equal(isSameLanguage('de_AT', 'de'), true);
  });

  it('is false for another language or no detection', () => {
    assert.equal(isSameLanguage('de', 'en'), false);
    assert.equal(isSameLanguage(undefined, 'en'), false);
    assert.equal(isSameLanguage('', 'en'), false);
  });
});
