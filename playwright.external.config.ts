import { defineConfig } from '@playwright/test';
import production from './playwright.production.config';

// Opt-in local books only. Keep book-containing artifacts away from regular reports.
export default defineConfig({
  ...production,
  testDir: './tests/external',
  outputDir: './test-results-external',
  reporter: [['list']],
  use: { ...production.use, actionTimeout: 15_000 },
  workers: 3,
  retries: 0,
});
