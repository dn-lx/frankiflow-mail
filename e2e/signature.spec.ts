import { composerBody, expect, openComposer, signInDemo, test, toasts } from './fixtures';

test('Signatur: Text und Logo bleiben nach Speichern, Wechsel und Neuladen erhalten', async ({ page }) => {
  await signInDemo(page);
  await page.goto('/settings/');
  await expect(page.getByRole('heading', { level: 1, name: 'Einstellungen' })).toBeVisible();

  const editor = page.getByRole('textbox', { name: 'Signaturtext' });
  await expect(editor).toBeVisible();
  const mailboxSelect = page.getByLabel('Postfach auswählen');
  const first = await mailboxSelect.inputValue();

  // A logo, as pasted from another mail client (inline image, so no network request).
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  await editor.evaluate((el, src) => {
    el.insertAdjacentHTML('afterbegin', `<img src="${src}" alt="Logo" width="96" height="96">`);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, png);

  for (const n of [1, 2]) {
    await editor.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(` Persist${n}`);
    await page.getByRole('button', { name: 'Signatur speichern' }).click();
    await expect(toasts(page).getByText('Signatur gespeichert.').first()).toBeVisible();
  }
  await expect(editor).toContainText('Persist1 Persist2');
  await expect(editor.locator('img[alt="Logo"]')).toHaveAttribute('width', '96');

  // Switch mailbox and back.
  const other = await mailboxSelect.locator('option').evaluateAll(
    (os, f) => (os as HTMLOptionElement[]).map((o) => o.value).find((v) => v !== f) ?? '', first);
  await mailboxSelect.selectOption(other);
  await mailboxSelect.selectOption(first);
  await expect(editor).toContainText('Persist1 Persist2');
  await expect(editor.locator('img[alt="Logo"]')).toHaveCount(1);

  await page.reload();
  const reloaded = page.getByRole('textbox', { name: 'Signaturtext' });
  await expect(reloaded).toContainText('Persist1 Persist2');
  await expect(reloaded.locator('img[alt="Logo"]')).toHaveAttribute('width', '96');
});

test('Signatur: Schriftgröße lässt sich ändern und bleibt gespeichert', async ({ page }) => {
  await signInDemo(page);
  await page.goto('/settings/');
  const editor = page.getByRole('textbox', { name: 'Signaturtext' });
  await expect(editor).toBeVisible();

  await editor.click();
  await page.keyboard.press('Control+A');
  await page.getByLabel('Schriftgröße').selectOption('5');
  await expect(editor.locator('[style*="font-size"]').first()).toBeVisible();
  await page.getByRole('button', { name: 'Signatur speichern' }).click();
  await expect(toasts(page).getByText('Signatur gespeichert.').first()).toBeVisible();

  await page.reload();
  const reloaded = page.getByRole('textbox', { name: 'Signaturtext' });
  await expect(reloaded.locator('[style*="font-size"]').first()).toBeVisible();

  await page.goto('/mail/');
  const composer = await openComposer(page);
  await expect(composerBody(composer).locator('[data-ff-signature] [style*="font-size"]').first()).toBeAttached();
});

test('Signatur: ohne Standard-Schalter wird sie nicht in neue Nachrichten eingefügt', async ({ page }) => {
  await signInDemo(page);
  await page.goto('/mail/');
  const withSig = await openComposer(page);
  await expect(composerBody(withSig).locator('[data-ff-signature]')).toContainText('Grüßen');
  await page.keyboard.press('Escape');

  await page.goto('/settings/');
  const mailbox = await page.getByLabel('Postfach auswählen').inputValue();
  expect(mailbox).not.toBe('');
  await page.getByRole('switch', { name: /Standard-Signatur/ }).click();
  await page.getByRole('button', { name: 'Signatur speichern' }).click();
  await expect(toasts(page).getByText('Signatur gespeichert.').first()).toBeVisible();

  await page.goto('/mail/');
  const without = await openComposer(page);
  await expect(composerBody(without)).toBeVisible();
  await expect(composerBody(without).locator('[data-ff-signature]')).toContainText(/^$/);
});
