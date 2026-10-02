import { expect, it } from 'vitest';
import development from '../playwright.config';
import production from '../playwright.production.config';
import { scripts } from '../package.json';

it('production uses the same test suite and browser projects as development', () => {
  expect(production.testDir).toBe(development.testDir);
  expect(production.projects).toEqual(development.projects);
  expect(production.testMatch).toBe(development.testMatch);
  expect(production.testIgnore).toBe(development.testIgnore);
  expect(production.use?.trace).toBe('retain-on-failure');
});

it('production isolates the server and result directory without automatic retries', () => {
  expect(production.use?.baseURL).toBe('http://127.0.0.1:4173');
  expect(production.webServer).toEqual({ command: 'npm run preview -- --port 4173 --strictPort', url: 'http://127.0.0.1:4173', reuseExistingServer: false });
  expect(production.outputDir).toBe('./test-results-production');
  expect(production.workers).toBe(6);
  expect(production.retries).toBe(0);
  expect(production.reporter).toContainEqual(['html', { outputFolder: './playwright-report-production', open: 'never' }]);
});

it('the public production command rebuilds before starting Playwright and supports forwarded filters', () => {
  expect(scripts['test:e2e:production']).toBe('npm run build && playwright test --config=playwright.production.config.ts');
});
