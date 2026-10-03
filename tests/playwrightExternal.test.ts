import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import external from '../playwright.external.config';
import production from '../playwright.production.config';

it('keeps optional external books out of standard suites and uses an isolated non-reused production service', () => {
  expect(external.testDir).toBe('./tests/external');
  expect(external.testDir).not.toBe(production.testDir);
  expect(external.outputDir).toBe('./test-results-external');
  expect(external.outputDir).not.toBe(production.outputDir);
  expect(external.reporter).toEqual([['list']]);
  expect(external.projects).toEqual(production.projects);
  expect(external.use?.baseURL).toBe('http://127.0.0.1:4173');
  expect(external.webServer).toEqual(production.webServer);
  expect(Array.isArray(external.webServer)).toBe(false);
  expect(external.retries).toBe(0);
  expect(external.workers).toBe(3);
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  expect(pkg.scripts['test:e2e:external']).toBe('npm run build && playwright test --config=playwright.external.config.ts');
  expect(readFileSync(new URL('../.gitignore', import.meta.url), 'utf8').split('\n')).toContain('test-results-external/');
});
