import { composerBody, composerSubject, expect, openComposer, openThread, signInDemo, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await signInDemo(page);
});

test('demo AI generates an editable subject and body', async ({ page }) => {
  const composer = await openComposer(page);
  await composer.getByRole('button', { name: 'Mit KI schreiben' }).click();
  const panel = composer.getByRole('region', { name: 'Mit KI schreiben' });
  await panel.getByLabel('Was soll die E-Mail sagen?').fill('Angebot für eine Büroreinigung');
  await panel.getByRole('button', { name: 'Erstellen', exact: true }).click();
  const preview = panel.getByRole('group', { name: 'Vorschlag' });
  await expect(preview).toBeVisible();
  await preview.getByRole('checkbox', { name: 'Betreff übernehmen' }).check();
  await preview.getByRole('button', { name: 'Einfügen', exact: true }).click();

  await expect(composerSubject(composer)).toHaveValue('Angebot für eine Büroreinigung');
  await expect(composerBody(composer)).toContainText('Angebot für eine Büroreinigung');
  await composerSubject(composer).fill('Bearbeiteter Betreff');
  await composerBody(composer).fill('Bearbeiteter Nachrichtentext');
  await expect(composerSubject(composer)).toHaveValue('Bearbeiteter Betreff');
  await expect(composerBody(composer)).toContainText('Bearbeiteter Nachrichtentext');
});

test('demo translation can be hidden to show the original', async ({ page }) => {
  await openThread(page, 'Dringende Anfrage: Wohnungsreinigung in Sachsenhausen');
  // The open message (the list row also shows the start of the text as a preview).
  const message = page.locator('article[aria-label]').last();
  const original = 'Guten Tag liebes FrankiFlow-Team,';
  const translated = '[en] Guten Tag liebes FrankiFlow-Team,';
  await expect(message.getByText(original).first()).toBeVisible();

  // Pick English in the language menu; the demo backend prefixes the target language.
  await message.getByRole('button', { name: 'Übersetzungssprache wählen' }).click();
  await page.getByRole('menu').getByText('Englisch', { exact: true }).click();
  await expect(message.getByText('Übersetzt von Deutsch nach Englisch')).toBeVisible();
  await expect(message.getByText(translated).first()).toBeVisible();

  await message.getByRole('button', { name: 'Original anzeigen / Übersetzung ausblenden' }).click();
  await expect(message.getByText(translated)).toHaveCount(0);
  await expect(message.getByText(original).first()).toBeVisible();
});
