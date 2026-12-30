import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
});

test('StoryForge mounts the mobile-first shell without browser errors', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await expect(page).toHaveTitle('StoryForge');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.getByRole('heading', { name: 'Good evening, writer.' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  await expect(pageErrors).toEqual([]);
});

test('main bottom tabs navigate between the four app destinations', async ({ page }) => {
  await page.goto('/');
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });

  await navigation.getByRole('button', { name: 'Library' }).click();
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();
  await expect(page.locator('#app')).toHaveAttribute('data-current-route', 'library');

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'AI' }).click();
  await expect(page.getByRole('heading', { name: 'Meet Vihaan.' })).toBeVisible();
  await expect(page.getByText('Modules 08–09 · Coming soon')).toBeVisible();

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Account' }).click();
  await expect(page.getByRole('heading', { name: 'Account & settings.' })).toBeVisible();
});

test('detail screens have back navigation and no duplicate bottom tabs', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Your book workspace/ }).click();
  await expect(page.getByRole('heading', { name: 'Your book title.' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByRole('heading', { name: 'Good evening, writer.' })).toBeVisible();
});

test('the mobile shell fits a phone viewport without horizontal overflow', async ({ page }) => {
  await page.goto('/');
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.querySelector('.app-shell').scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
  await expect(page.locator('.bottom-nav')).toBeInViewport();
});


test('supports deep links and browser history for detail screens', async ({ page }) => {
  await page.goto('/#library');
  await expect(page.locator('#app')).toHaveAttribute('data-current-route', 'library');
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();

  await page.getByRole('button', { name: /Book workspace/ }).click();
  await expect(page).toHaveURL(/#book-overview$/);
  await expect(page.getByRole('heading', { name: 'Your book title.' })).toBeVisible();

  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page).toHaveURL(/#library$/);
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();
});

test('module shell exposes a single navigation owner across primary destinations', async ({ page }) => {
  await page.goto('/');
  for (const tab of ['Library', 'AI', 'Account', 'Home']) {
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: tab }).click();
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(1);
    await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  }
});
