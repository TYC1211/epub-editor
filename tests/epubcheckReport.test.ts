import { expect, it } from 'vitest';
import { diagnostics, type CheckReport } from './external/epubcheckReport';

const report: CheckReport = { checker: { nFatal: 0, nError: 1, nWarning: 0, checkerVersion: '5.4.0' }, messages: [
  { ID: 'RSC-005', severity: 'ERROR', message: 'ARIA attribute rejected', additionalLocations: 0,
    locations: [{ path: 'toc.xhtml', line: 7, column: 76 }, { path: 'toc.xhtml', line: 74, column: 79 }] },
] };
it('retains all grouped diagnostic locations instead of interpreting JSON nError as the number of locations', () => {
  expect(diagnostics(report)[0].locations).toHaveLength(2);
  const changed = structuredClone(report); changed.messages[0].locations[1].column++;
  expect(diagnostics(changed)).not.toEqual(diagnostics(report));
});
it('ignores checker paths and timestamps but preserves severity and diagnostic text', () => {
  expect(diagnostics({ ...report, checker: { ...report.checker, checkerVersion: 'other' } })).toEqual(diagnostics(report));
  for (const field of ['severity', 'message'] as const) {
    const changed = structuredClone(report); changed.messages[0][field] = 'changed';
    expect(diagnostics(changed)).not.toEqual(diagnostics(report));
  }
});
it('refuses incomplete diagnostic location reports rather than silently accepting equal truncated messages', () => {
  const truncated = structuredClone(report); truncated.messages[0].additionalLocations = 1;
  expect(() => diagnostics(truncated)).toThrow('诊断位置被截断');
});
