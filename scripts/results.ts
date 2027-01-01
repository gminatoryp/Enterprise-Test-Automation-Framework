import type { JSONReport, JSONReportSuite } from '@playwright/test/reporter';
import { existsSync, readFileSync } from 'node:fs';

export const RESULTS_FILE = 'reports/results.json';

export type Outcome = 'passed' | 'failed' | 'flaky' | 'skipped';

export interface TestResult {
  /** The ID at the start of the title, for example AUTH-UI-01. */
  caseId: string;
  title: string;
  file: string;
  tags: string[];
  outcome: Outcome;
  durationMs: number;
  errorMessage: string;
}

const outcomes: Record<string, Outcome> = {
  expected: 'passed',
  unexpected: 'failed',
  flaky: 'flaky',
  skipped: 'skipped',
};

function collect(suite: JSONReportSuite): TestResult[] {
  const own = suite.specs.flatMap((spec) =>
    spec.tests.map((test): TestResult => {
      const failed = test.results.find((result) => result.error);
      return {
        caseId: /^[A-Z]+(?:-[A-Z]+)?-\d+/.exec(spec.title)?.[0] ?? '',
        title: spec.title,
        file: spec.file,
        tags: spec.tags.map((tag) => tag.replace(/^@/, '')),
        outcome: outcomes[test.status] ?? 'failed',
        durationMs: test.results.reduce((sum, result) => sum + result.duration, 0),
        errorMessage: stripColors(failed?.error?.message ?? ''),
      };
    }),
  );
  return [...own, ...(suite.suites ?? []).flatMap(collect)];
}

function stripColors(text: string): string {
  return text.replaceAll(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), '');
}

export function readResults() {
  if (!existsSync(RESULTS_FILE)) {
    throw new Error(`${RESULTS_FILE} does not exist. Run the tests first, for example: npm test`);
  }
  const report = JSON.parse(readFileSync(RESULTS_FILE, 'utf8')) as JSONReport;
  return {
    tests: report.suites.flatMap(collect),
    startedAt: new Date(report.stats.startTime),
    wallClockMs: report.stats.duration,
    /** Problems outside any test, such as the app failing to start. */
    runErrors: report.errors.map((error) => stripColors(error.message ?? 'Unknown error')),
  };
}
