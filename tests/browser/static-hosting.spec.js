import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
});

test('raw static hosting loads every app module and mounts the Home screen', async ({ page }) => {
  const pageErrors = [];
  const failedRequests = [];
  const assetResponses = [];
  const providerRequests = [];

  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('request', request => {
    if (/openrouter\.ai/i.test(request.url())) providerRequests.push(request.url());
  });
  page.on('requestfailed', request => failedRequests.push({
    url: request.url(),
    error: request.failure()?.errorText,
  }));
  page.on('response', response => {
    if (/\.(?:js|css)(?:\?|$)/.test(response.url())) {
      assetResponses.push({ url: response.url(), status: response.status() });
    }
  });

  const response = await page.goto('/StoryForge/');
  expect(response?.status()).toBe(200);
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.getByRole('heading', { name: 'Good evening, writer.' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();

  expect(pageErrors).toEqual([]);
  expect(failedRequests).toEqual([]);
  expect(providerRequests).toEqual([]);
  expect(assetResponses.length).toBeGreaterThan(2);
  expect(assetResponses.every(asset => asset.status === 200)).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/main.js?'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/styles/base.css?'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/modules/library/library-module.js?v=20270102-module03-cover-upload-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/modules/book-overview/book-overview-module.js?v=20270102-module10-writing-activity-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/modules/edition-management/edition-management-module.js?v=20270102-module08-vihaan-ai-4'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/modules/writing/writing-module.js?v=20270102-module09-audit-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/modules/writing-activity/writing-activity-module.js?v=20270102-module10-activity-dates-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/modules/story-bible/story-bible-module.js?v=20270102-module10-writing-activity-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/modules/story-bible/story-bible-maintenance-module.js?v=20270102-module09-audit-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/modules/notes/notes-module.js?v=20270102-module11-notes-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/ai/prompt-manager.js?v=20270102-module09-story-bible-maintenance-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/ai/index.js?v=20270102-module09-audit-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/ai/context-manager.js?v=20270102-module09-audit-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/app/bootstrap.js?v=20270102-module10-activity-dates-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/storage/index.js?v=20270102-module10-writing-activity-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/storage/constants.js?v=20270102-module10-writing-activity-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/storage/database.js?v=20270102-module10-writing-activity-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/storage/storage-service.js?v=20270102-module10-writing-activity-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/storage/validation.js?v=20270102-module10-writing-activity-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/storage/backup.js?v=20270102-module10-writing-activity-1'))).toBe(true);
  expect(assetResponses.some(asset => asset.url.includes('/src/app/routes.js?v=20270102-module10-writing-activity-1'))).toBe(true);
});

test('raw static hosting supports primary tabs and deep-linked detail recovery', async ({ page }) => {
  await page.goto('/StoryForge/#library');
  await expect(page.locator('#app')).toHaveAttribute('data-current-route', 'library');
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();

  await page.getByRole('button', { name: /Book workspace/ }).click();
  await expect(page.getByRole('heading', { name: 'Your book workspace.' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page).toHaveURL(/#library$/);
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'AI' }).click();
  await expect(page.getByRole('heading', { name: 'Meet Vihaan.' })).toBeVisible();
});


test('module load failures replace the startup placeholder with a recovery screen', async ({ page }) => {
  await page.route('**/src/app/bootstrap.js*', route => route.abort());
  await page.goto('/StoryForge/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'error');
  await expect(page.getByRole('heading', { name: 'StoryForge could not start.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});


test('entry module download failures replace the original startup placeholder', async ({ page }) => {
  await page.route('**/src/main.js*', route => route.abort());
  await page.goto('/StoryForge/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'error');
  await expect(page.getByRole('heading', { name: 'StoryForge could not load.' })).toBeVisible();
  await expect(page.getByText(/could not download or execute/i)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload StoryForge' })).toBeVisible();
});

test('startup watchdog replaces a stalled entry module with a recoverable message', async ({ page }) => {
  await page.clock.install();
  await page.route('**/src/main.js*', route => route.fulfill({
    status: 200,
    contentType: 'text/javascript',
    body: '// Simulate a module file that downloads but never starts StoryForge.',
  }));
  await page.goto('/StoryForge/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'starting');
  await page.clock.runFor(20_100);
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'error');
  await expect(page.getByRole('heading', { name: 'StoryForge could not load.' })).toBeVisible();
  await expect(page.getByText(/did not finish loading after 20 seconds/i)).toBeVisible();
});

test('asynchronous storage initialization failures replace a deep-link spinner with a recovery screen', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      configurable: true,
      get() { return null; },
    });
  });

  await page.goto('/StoryForge/#chapters');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'error', { timeout: 15000 });
  await expect(page.getByRole('heading', { name: 'StoryForge could not start.' })).toBeVisible();
  await expect(page.getByText(/IndexedDB is not available in this browser/i)).toBeVisible();
});
