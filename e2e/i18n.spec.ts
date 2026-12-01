import { DEMO_EMAIL, DEMO_PASSWORD, expect, test } from './fixtures';

test.use({ uiLanguage: null });

test('English is the default from login through the demo inbox', async ({ page, context }) => {
  expect((await context.storageState()).origins).toEqual([]);
  await page.goto('/login/?demo=1');

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Sign in to FrankiFlow Mail' })).toBeVisible();
  await page.getByLabel('Email address').fill(DEMO_EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.locator('#mail-list-title')).toHaveText('Inbox');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('switching to German persists across reload', async ({ page }) => {
  await page.goto('/login/?demo=1');
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'DE', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bei FrankiFlow Mail anmelden' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Bei FrankiFlow Mail anmelden' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.getByLabel('E-Mail-Adresse')).toBeVisible();
});
