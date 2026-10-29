import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';
import development from './playwright.config';

const logFile = resolve(`local-evidence/render-warning-checks/${randomUUID()}.jsonl`);

export default defineConfig({
  testDir: './tests/diagnostics',
  fullyParallel: true,
  workers: 6,
  retries: 0,
  projects: development.projects,
  outputDir: './test-results-diagnostics',
  metadata: { renderWarningLog: logFile },
  use: { baseURL: 'http://127.0.0.1:5176', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run dev:diagnostics -- --port 5176 --strictPort',
    url: 'http://127.0.0.1:5176',
    reuseExistingServer: false,
    env: { EPUB_RENDER_DIAGNOSTICS_LOG: logFile },
  },
});
