import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  testMatch: 'static-hosting.spec.js',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4174/StoryForge',
    trace: 'retain-on-failure',
  },
  projects: [{
    name: 'static-mobile-chromium',
    use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
  }],
  webServer: {
    command: 'python3 -m http.server 4174 --bind 127.0.0.1 --directory ..',
    url: 'http://127.0.0.1:4174/StoryForge/',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
