import type { Requirement } from '../config/testCatalog';
import type { TestResult } from './results';

export interface Totals {
  total: number;
  passed: number;
  failed: number;
  flaky: number;
  skipped: number;
  /** Passed first time, as a share of the tests that ran. Null when nothing ran. */
  passRate: number | null;
}

const percent = (part: number, whole: number) =>
  whole === 0 ? null : Math.round((part / whole) * 1000) / 10;

export function totals(tests: TestResult[]): Totals {
  const count = (outcome: TestResult['outcome']) =>
    tests.filter((test) => test.outcome === outcome).length;
  const passed = count('passed');
  const skipped = count('skipped');
  return {
    total: tests.length,
    passed,
    failed: count('failed'),
    flaky: count('flaky'),
    skipped,
    // Flaky tests are not counted as passes: they failed at least once.
    passRate: percent(passed, tests.length - skipped),
  };
}

/** A first guess at where to look, based on the error text. A person confirms the cause. */
export function failureCategory(test: TestResult): string {
  const message = test.errorMessage;
  if (/ECONNREFUSED|ENOTFOUND|ERR_CONNECTION|socket hang up/i.test(message)) {
    return 'Environment: app unreachable';
  }
  if (/does not match the contract/i.test(message)) return 'API contract changed';
  if (/Unexpected status/i.test(message)) return 'Unexpected API status';
  if (/Cleanup failed/i.test(message)) return 'Test data cleanup';
  if (/expect\(/.test(message)) return 'Behavior differs from expectation';
  if (/timeout/i.test(message)) return 'Element missing or not usable';
  return 'Other';
}

export function countBy<T>(items: T[], key: (item: T) => string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) counts[key(item)] = (counts[key(item)] ?? 0) + 1;
  return counts;
}

export function coverage(requirements: Requirement[]) {
  const automated = requirements.filter((r) => r.automated.length > 0);
  const covered = requirements.filter((r) => r.automated.length > 0 || r.manual?.length);
  const automatedCases = requirements.flatMap((r) => r.automated).length;
  const manualCases = requirements.flatMap((r) => r.manual ?? []);
  return {
    requirements: requirements.length,
    /** Test coverage: requirements with at least one test of any kind. */
    requirementsCovered: covered.length,
    testCoverage: percent(covered.length, requirements.length),
    /** Automation coverage: how many of the planned test cases are automated. */
    automatedCases,
    manualCases: manualCases.length,
    automationCoverage: percent(automatedCases, automatedCases + manualCases.length),
    requirementsWithAutomation: automated.length,
    uncovered: requirements.filter((r) => !covered.includes(r)),
    manualNotPassed: manualCases.filter((manual) => manual.result !== 'passed'),
  };
}

export type Decision = 'GO' | 'CONDITIONAL GO' | 'NO-GO' | 'NOT ASSESSED';

/** Release rules, in order of severity. docs/test-strategy.md explains the reasoning. */
export function assessRelease(input: {
  tests: TestResult[];
  requirements: Requirement[];
  runErrors: string[];
}): { decision: Decision; reasons: string[] } {
  const { tests, requirements, runErrors } = input;
  const blocking = tests.filter(
    (t) => t.outcome === 'failed' && (t.tags.includes('critical') || t.tags.includes('smoke')),
  );
  const { uncovered, manualNotPassed } = coverage(requirements);
  const failedManual = manualNotPassed.filter((manual) => manual.result === 'failed');

  const blockers = [
    ...runErrors.map((error) => `The run itself failed: ${error.split('\n')[0]}`),
    ...blocking.map((t) => `Critical or smoke test failed: ${t.title}`),
    ...failedManual.map((manual) => `Manual check failed: ${manual.id} ${manual.title}`),
  ];
  if (blockers.length > 0) return { decision: 'NO-GO', reasons: blockers };

  const executed = new Set(tests.filter((t) => t.outcome !== 'skipped').map((t) => t.caseId));
  const notRun = requirements.flatMap((r) => r.automated).filter((id) => !executed.has(id));
  if (notRun.length > 0) {
    return {
      decision: 'NOT ASSESSED',
      reasons: [`${notRun.length} automated cases did not run. Assess a full regression run.`],
    };
  }

  const conditions = [
    ...tests
      .filter((t) => t.outcome === 'failed')
      .map((t) => `Non-critical test failed and needs triage: ${t.title}`),
    ...tests
      .filter((t) => t.outcome === 'flaky')
      .map((t) => `Flaky test needs a root cause: ${t.title}`),
    ...uncovered.map((r) => `No test covers ${r.id} (${r.risk} risk): ${r.title}`),
    ...manualNotPassed.map((manual) => `Manual check outstanding: ${manual.id} ${manual.title}`),
  ];
  return conditions.length > 0
    ? { decision: 'CONDITIONAL GO', reasons: conditions }
    : { decision: 'GO', reasons: ['Every automated and manual check passed.'] };
}

/** Case IDs that exist only in the catalog, or only in the tests. */
export function catalogMismatches(tests: TestResult[], requirements: Requirement[]) {
  const catalogd = new Set(requirements.flatMap((r) => r.automated));
  const unlisted = tests.filter((test) => !catalogd.has(test.caseId)).map((test) => test.title);
  return [...new Set(unlisted)];
}
