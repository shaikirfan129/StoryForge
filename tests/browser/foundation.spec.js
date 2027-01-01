import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
});

async function openApp(page, path = '/') {
  await page.goto(path);
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
}

test('StoryForge mounts the mobile-first shell without browser errors', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await openApp(page);
  await expect(page).toHaveTitle('StoryForge');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.getByRole('heading', { name: 'Good evening, writer.' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  await expect(pageErrors).toEqual([]);
});

test('main bottom tabs navigate between the four app destinations', async ({ page }) => {
  await openApp(page);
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
  await openApp(page);
  await page.getByRole('button', { name: /Your book workspace/ }).click();
  await expect(page.getByRole('heading', { name: 'Your book workspace.' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByRole('heading', { name: 'Good evening, writer.' })).toBeVisible();
});

test('the mobile shell fits a phone viewport without horizontal overflow', async ({ page }) => {
  await openApp(page);
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.querySelector('.app-shell').scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
  await expect(page.locator('.bottom-nav')).toBeInViewport();
});


test('supports deep links and browser history for detail screens', async ({ page }) => {
  await openApp(page, '/#library');
  await expect(page.locator('#app')).toHaveAttribute('data-current-route', 'library');
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();

  await page.getByRole('button', { name: /Book workspace/ }).click();
  await expect(page).toHaveURL(/#book-overview$/);
  await expect(page.getByRole('heading', { name: 'Your book workspace.' })).toBeVisible();

  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page).toHaveURL(/#library$/);
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();
});

test('module shell exposes a single navigation owner across primary destinations', async ({ page }) => {
  await openApp(page);
  for (const tab of ['Library', 'AI', 'Account', 'Home']) {
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: tab }).click();
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(1);
    await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  }
});


test('feature modules can register their screens and open through central navigation', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async () => {
    const root = document.createElement('div');
    root.id = 'module-registration-test-root';
    document.body.append(root);
    const { bootstrap } = await import('/src/app/bootstrap.js');
    const runtime = bootstrap(root, {
      libraryModule: false,
      modules: [
        {
          id: 'module-03-library',
          name: 'Library',
          version: '1.0.0',
          screens: {
            library: ({ route }) => '<section><h1>Registered ' + route.title + '</h1></section>',
          },
        },
        {
          id: 'module-15-research',
          name: 'Research',
          version: '1.0.0',
          routes: [{ id: 'research-workspace', title: 'Research workspace', module: '15' }],
          screens: {
            'research-workspace': () => '<section><h1>Research workspace module</h1><button type="button" data-route="library">Open Library</button></section>',
          },
        },
      ],
    });
    const opened = runtime.navigation.navigate('research-workspace');
    return {
      opened,
      route: runtime.state.getSnapshot().route,
      heading: root.querySelector('h1')?.textContent,
      moduleCount: runtime.registry.listModules().length,
      duplicateNavigationBars: root.querySelectorAll('.bottom-nav').length,
    };
  });
  expect(result.opened).toBe(true);
  expect(result.route).toBe('research-workspace');
  expect(result.heading).toBe('Research workspace module');
  expect(result.moduleCount).toBe(3);
  expect(result.duplicateNavigationBars).toBe(0);

  await page.locator('#module-registration-test-root').getByRole('button', { name: 'Open Library' }).click();
  await expect(page.locator('#module-registration-test-root').getByRole('heading', { name: 'Registered Library' })).toBeVisible();
});

test('screen failures show a recovery screen and return to Home', async ({ page }) => {
  await openApp(page);
  await page.evaluate(async () => {
    const root = document.createElement('div');
    root.id = 'module-error-test-root';
    document.body.append(root);
    const { bootstrap } = await import('/src/app/bootstrap.js');
    const runtime = bootstrap(root, {
      modules: [{
        id: 'module-15-failing-screen',
        name: 'Failing screen',
        version: '1.0.0',
        routes: [{ id: 'failing-screen', title: 'Failing screen', module: '15' }],
        screens: { 'failing-screen': () => { throw new Error('Test screen failure'); } },
      }],
    });
    runtime.navigation.navigate('failing-screen');
  });
  const root = page.locator('#module-error-test-root');
  await expect(root.getByRole('heading', { name: 'We hit a problem.' })).toBeVisible();
  await expect(root.getByText('Test screen failure')).toBeVisible();
  await root.getByRole('button', { name: 'Return to Home' }).click();
  await expect(root.getByRole('heading', { name: 'Good evening, writer.' })).toBeVisible();
});

test('offline lifecycle displays a notice without replacing the current screen', async ({ page }) => {
  await openApp(page);
  await page.context().setOffline(true);
  await expect(page.locator('.offline-notice')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Good evening, writer.' })).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.locator('.offline-notice')).toHaveCount(0);
});


test('deep-linked chapters can step back through their declared parents', async ({ page }) => {
  await page.goto('/#chapters');
  await expect(page.locator('#app')).toHaveAttribute('data-current-route', 'chapters');
  await expect(page.getByRole('heading', { name: 'No book selected.' })).toBeVisible();

  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page).toHaveURL(/#book-overview$/);
  await expect(page.getByRole('heading', { name: 'Your book workspace.' })).toBeVisible();

  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page).toHaveURL(/#library$/);
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();
});


test('feature modules can register after bootstrap and open through the same runtime', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async () => {
    const root = document.createElement('div');
    root.id = 'late-module-test-root';
    document.body.append(root);
    const { bootstrap } = await import('/src/app/bootstrap.js');
    const runtime = bootstrap(root);
    runtime.registry.registerModule({
      id: 'module-15-research',
      name: 'Research',
      version: '1.0.0',
      routes: [{ id: 'research-late', title: 'Research' }],
      screens: { 'research-late': () => '<section><h1>Late registered screen</h1></section>' },
    });
    const opened = runtime.navigation.navigate('research-late');
    return {
      opened,
      route: runtime.state.getSnapshot().route,
      title: root.querySelector('h1')?.textContent,
    };
  });
  expect(result).toEqual({
    opened: true,
    route: 'research-late',
    title: 'Late registered screen',
  });
});

test('loading and empty states render through the central shell', async ({ page }) => {
  await openApp(page);
  await page.evaluate(async () => {
    const root = document.createElement('div');
    root.id = 'app-state-test-root';
    document.body.append(root);
    const { bootstrap } = await import('/src/app/bootstrap.js');
    const runtime = bootstrap(root);
    window.__storyForgeStateTestRuntime = runtime;
    runtime.state.setStatus('loading');
  });
  const root = page.locator('#app-state-test-root');
  await expect(root.getByRole('heading', { name: 'Opening your workspace…' })).toBeVisible();
  await page.evaluate(() => {
    const runtime = window.__storyForgeStateTestRuntime;
    runtime.state.setStatus('ready');
    runtime.navigation.navigate('library');
  });
  await expect(root.getByRole('heading', { name: 'Your library.' })).toBeVisible();
});


test('bootstrap is idempotent per root and runtime destruction permits a clean remount', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async () => {
    const root = document.createElement('div');
    root.id = 'bootstrap-lifecycle-test-root';
    document.body.append(root);
    const { bootstrap } = await import('/src/app/bootstrap.js');
    const first = bootstrap(root);
    const second = bootstrap(root);
    const sameRuntime = first === second;
    first.destroy();
    const cleaned = root.dataset.shellMounted === undefined && root.childElementCount === 0;
    const third = bootstrap(root);
    const remounted = third !== first && root.dataset.shellMounted === 'true';
    third.destroy();
    return { sameRuntime, cleaned, remounted, finalClean: root.dataset.shellMounted === undefined };
  });
  expect(result).toEqual({
    sameRuntime: true,
    cleaned: true,
    remounted: true,
    finalClean: true,
  });
});


test('book, chapter and supporting-tool screens share the same navigation controller', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: /Your book workspace/ }).click();
  await expect(page.getByRole('heading', { name: 'Your book workspace.' })).toBeVisible();
  await page.getByRole('button', { name: 'Open Library' }).click();
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();

  await page.getByRole('button', { name: /New book/ }).click();
  const form = page.locator('form[data-module-form="library-book"]');
  await form.locator('[name="title"]').fill('Foundation Book');
  await form.locator('[name="author"]').fill('Foundation Author');
  await form.getByRole('button', { name: 'Create book' }).click();
  await page.getByRole('button', { name: 'Open Foundation Book' }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Foundation Book');

  await page.getByRole('button', { name: /Chapters/ }).click();
  await expect(page.getByRole('heading', { name: 'Foundation Book · Chapters' })).toBeVisible();

  await page.getByRole('button', { name: /New chapter/ }).click();
  const chapterForm = page.locator('form[data-module-form="new-chapter"]');
  await chapterForm.locator('[name="title"]').fill('Foundation Chapter');
  await chapterForm.getByRole('button', { name: 'Create chapter' }).click();
  await expect(page.locator('.writing-editor__identity h1')).toHaveText('Foundation Chapter');
  await page.getByRole('button', { name: /Chapters/ }).click();
  await expect(page.getByRole('heading', { name: 'Foundation Book · Chapters' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.locator('.writing-editor__identity h1')).toHaveText('Foundation Chapter');
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByRole('heading', { name: 'Foundation Book · Chapters' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Foundation Book');

  await page.getByRole('button', { name: /Story Bible/ }).click();
  await expect(page.getByRole('heading', { name: 'Foundation Book · Story Bible' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Foundation Book');

  await page.getByRole('button', { name: /Notes/ }).click();
  await expect(page.getByRole('heading', { name: 'Notes.' })).toBeVisible();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
});
