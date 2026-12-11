import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSerialQueue, guardRedirect, rollbackPatch } from '../src/components/providers/app-logic.ts';

const tokens = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../src/app/layout.tsx', import.meta.url), 'utf8');

/** Declarations of the first rule block matching `selector`, as sorted "prop: value" strings (comments dropped). */
function declarations(css: string, selector: RegExp): string[] {
  const match = new RegExp(`${selector.source}\\s*\\{([^}]*)\\}`).exec(css);
  assert.ok(match, `block ${selector} not found`);
  return match[1]!
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(';')
    .map((d) => d.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    .sort();
}

const names = (decls: string[]) => decls.map((d) => d.slice(0, d.indexOf(':')).trim());

describe('tokens.css dark palette', () => {
  const explicitDark = declarations(tokens, /:root\[data-theme="dark"\]/);
  const systemDark = declarations(tokens, /:root\[data-theme="system"\]/);
  const light = declarations(tokens, /:root/);

  it('explicit dark and system dark blocks are identical', () => {
    assert.deepEqual(systemDark, explicitDark);
  });

  it('the system dark block sits inside the prefers-color-scheme: dark media query', () => {
    assert.match(tokens, /@media \(prefers-color-scheme: dark\)\s*\{\s*:root\[data-theme="system"\]/);
  });

  it('every dark colour token also has a light default', () => {
    const lightNames = new Set(names(light));
    for (const name of names(explicitDark)) {
      if (name === 'color-scheme') continue;
      assert.ok(lightNames.has(name), `${name} has no light value`);
    }
  });

  it('defines paper and soft danger tokens in light and dark', () => {
    for (const block of [light, explicitDark]) {
      const set = new Set(names(block));
      for (const name of ['--color-paper', '--color-danger-soft-bg', '--color-danger-soft-hover', '--color-danger-soft-text', '--color-danger-soft-border']) {
        assert.ok(set.has(name), `${name} missing`);
      }
    }
  });
});

describe('layout: English default', () => {
  it('renders <html lang="en">', () => {
    assert.match(layout, /<html lang="en"/);
  });

  it('the boot script switches to German only for a stored "de"', () => {
    assert.match(layout, /if\(u\.language===\\`de\\`\)d\.lang=\\`de\\`/);
    assert.doesNotMatch(layout, /d\.lang=\\`en\\`/);
  });

  it('has an English metadata description', () => {
    const description = /description: '([^']*)'/.exec(layout)?.[1] ?? '';
    assert.ok(description.length > 0);
    assert.doesNotMatch(description, /[äöüß]|Postfach/);
  });
});

describe('guardRedirect (route guard)', () => {
  const base = { sessionChecked: true, signedIn: false };

  it('decides nothing before the backend mode is known', () => {
    assert.equal(guardRedirect({ ...base, path: '/demo-admin', mode: null }), null);
    assert.equal(guardRedirect({ ...base, path: '/mail', mode: null }), null);
  });

  it('keeps /demo-admin public in demo mode (hard load of /demo-admin/?demo=1)', () => {
    assert.equal(guardRedirect({ ...base, path: '/demo-admin', mode: 'demo' }), null);
  });

  it('sends signed-out users to login, except on public pages', () => {
    assert.equal(guardRedirect({ ...base, path: '/demo-admin', mode: 'live' }), '/login/');
    assert.equal(guardRedirect({ ...base, path: '/settings', mode: 'demo' }), '/login/');
    assert.equal(guardRedirect({ ...base, path: '/login', mode: 'live' }), null);
    assert.equal(guardRedirect({ ...base, path: '/', mode: 'live' }), null);
  });

  it('waits for the session check and sends signed-in users away from login', () => {
    assert.equal(guardRedirect({ path: '/mail', mode: 'live', sessionChecked: false, signedIn: false }), null);
    assert.equal(guardRedirect({ path: '/login', mode: 'demo', sessionChecked: true, signedIn: true }), '/mail/');
    assert.equal(guardRedirect({ path: '/mail', mode: 'demo', sessionChecked: true, signedIn: true }), null);
  });
});

describe('createSerialQueue (settings writes)', () => {
  const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it('runs writes in order, so an older slow write never lands after a newer one', async () => {
    const queue = createSerialQueue();
    const landed: string[] = [];
    const a = queue.run(async () => {
      await tick(20);
      landed.push('old');
    });
    const b = queue.run(async () => {
      landed.push('new');
    });
    assert.equal(queue.size, 2);
    await Promise.all([a, b]);
    assert.deepEqual(landed, ['old', 'new']);
    assert.equal(queue.size, 0);
  });

  it('a failed write rejects only its own caller and later writes still run', async () => {
    const queue = createSerialQueue();
    const failed = queue.run(async () => {
      throw new Error('boom');
    });
    const next = queue.run(async () => 'ok');
    await assert.rejects(failed, /boom/);
    assert.equal(await next, 'ok');
  });

  it('a write queued behind the initial push starts only after it settled', async () => {
    const queue = createSerialQueue();
    let pushDone = false;
    const push = queue.run(async () => {
      await tick(10);
      pushDone = true;
    });
    const later = queue.run(async () => pushDone);
    assert.equal(await later, true);
    await push;
  });
});

describe('rollbackPatch (failed optimistic settings)', () => {
  const confirmed = { theme: 'light', density: 'comfortable', language: 'en' };

  it('restores the confirmed value of each patched key', () => {
    const current = { ...confirmed, theme: 'dark', language: 'de' };
    assert.deepEqual(rollbackPatch(current, { theme: 'dark', language: 'de' }, confirmed), confirmed);
  });

  it('keeps a key that a newer change has set since', () => {
    const current = { ...confirmed, theme: 'system' };
    assert.equal(rollbackPatch(current, { theme: 'dark' }, confirmed), current);
  });

  it('leaves unpatched keys alone', () => {
    const current = { ...confirmed, theme: 'dark', density: 'compact' };
    assert.deepEqual(rollbackPatch(current, { theme: 'dark' }, confirmed), { ...confirmed, density: 'compact' });
  });
});
