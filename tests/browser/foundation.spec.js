import { test, expect } from '@playwright/test';

test('StoryForge foundation starts successfully', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await expect(page).toHaveTitle('StoryForge');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.getByRole('heading', { name: 'StoryForge' })).toBeVisible();
  await expect(page.locator('#startup-message')).toContainText('Foundation ready');
  expect(pageErrors).toEqual([]);
});
