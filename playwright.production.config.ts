import { defineConfig } from '@playwright/test';
import development from './playwright.config';

// Keep the same browser projects and test suite, but never reuse a dev server
// or an unrelated process on the production port. The npm command builds first.
export default defineConfig({
  ...development,
  workers: 6,
  retries: 0,
  outputDir: './test-results-production',
  reporter: [['list'], ['html', { outputFolder: './playwright-report-production', open: 'never' }]],
  use: { ...development.use, baseURL: 'http://127.0.0.1:4173' },
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
  },
});
