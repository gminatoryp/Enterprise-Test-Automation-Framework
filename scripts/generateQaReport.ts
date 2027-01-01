import { appendFileSync, writeFileSync } from 'node:fs';
import { requirements } from '../config/testCatalog';
import {
  assessRelease,
  catalogMismatches,
  countBy,
  coverage,
  failureCategory,
  totals,
  type Totals,
} from './metrics';
import { readResults } from './results';

/**
 * Turns reports/results.json into two files:
 *   reports/qa-metrics.json         numbers for dashboards and trend tracking
 *   reports/executive-qa-report.md  the same numbers explained for managers
 */
const { tests, startedAt, wallClockMs, runErrors } = readResults();
const tagged = (tag: string) => tests.filter((test) => test.tags.includes(tag));

const overall = totals(tests);
const groups = {
  UI: totals(tagged('ui')),
  API: totals(tagged('api')),
  Smoke: totals(tagged('smoke')),
  'Full regression': totals(tagged('regression')),
  'Critical workflows': totals(tagged('critical')),
  Negative: totals(tagged('negative')),
};
const problems = tests.filter((test) => ['failed', 'flaky'].includes(test.outcome));
const failuresByCategory = countBy(problems, failureCategory);
const cover = coverage(requirements);
const release = assessRelease({ tests, requirements, runErrors });
const seconds = (wallClockMs / 1000).toFixed(1);

writeFileSync(
  'reports/qa-metrics.json',
  JSON.stringify(
    {
      startedAt,
      durationSeconds: Number(seconds),
      overall,
      groups,
      failuresByCategory,
      coverage: cover,
      release,
    },
    null,
    2,
  ),
);

const rate = (value: number | null) => (value === null ? 'n/a' : `${value}%`);
const list = (items: string[]) => items.map((item) => `- ${item}`).join('\n');
const row = ([name, t]: [string, Totals]) =>
  `| ${name} | ${t.total} | ${t.passed} | ${t.failed} | ${t.flaky} | ${t.skipped} | ${rate(t.passRate)} |`;

const headline = {
  GO: 'All checks passed, automated and manual. Nothing found here should delay a release.',
  'CONDITIONAL GO':
    'No critical check failed, but the items below need an owner or an accepted risk before release.',
  'NO-GO': 'At least one check that protects essential business functions failed. Do not release.',
  'NOT ASSESSED': 'Only part of the suite ran, so this run cannot support a release decision.',
}[release.decision];

const markdown = `# Executive QA report

Run started ${startedAt.toISOString().slice(0, 16).replace('T', ' ')} UTC and took ${seconds} seconds.

## Release readiness: ${release.decision}

${headline}

${list(release.reasons)}

## Test execution

| Group | Total | Passed | Failed | Flaky | Skipped | Pass rate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
${[['All tests', overall] as [string, Totals], ...Object.entries(groups)].map(row).join('\n')}

Groups overlap: a smoke test is also a regression test, so the rows do not add up to the total.
A flaky test failed and then passed on retry. It is not counted as a pass.

## Failures by category

${problems.length === 0 ? 'No failures in this run.' : list(Object.entries(failuresByCategory).map(([name, count]) => `${name}: ${count}`))}
${problems.length === 0 ? '' : `\n${list(problems.map((test) => `${test.title} (${test.outcome}, ${failureCategory(test)})`))}\n`}
## What these numbers do and do not say

| Measure | This run | Question it answers | What it cannot tell you |
| --- | --- | --- | --- |
| Execution pass rate | ${rate(overall.passRate)} | Did the checks that ran succeed? | Whether the right checks exist |
| Test coverage | ${rate(cover.testCoverage)} (${cover.requirementsCovered} of ${cover.requirements} requirements) | Does each requirement have at least one test? | How thorough each test is, or whether it ran |
| Automation coverage | ${rate(cover.automationCoverage)} (${cover.automatedCases} of ${cover.automatedCases + cover.manualCases} planned cases) | How much of the plan runs without a person? | Whether the plan itself is sufficient |
| Product quality | Not a single number | Does the product serve its users well? | Needs defect trends, production incidents and user feedback as well |

A 100% pass rate means every automated check passed. It does not mean the product has no defects.

## Gaps

${cover.uncovered.length === 0 ? 'Every requirement has at least one planned test.' : list(cover.uncovered.map((r) => `${r.id} (${r.risk} risk) has no test: ${r.title}`))}
${cover.manualNotPassed.length === 0 ? '' : list(cover.manualNotPassed.map((m) => `${m.id} is manual and ${m.result === 'failed' ? 'failed' : 'has not been run'}: ${m.title}`))}
`;
writeFileSync('reports/executive-qa-report.md', markdown);

// GitHub shows this file on the workflow run's summary page.
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);

console.log(`Release readiness: ${release.decision}`);
console.log(
  `${overall.passed} passed, ${overall.failed} failed, ${overall.flaky} flaky, ${overall.skipped} skipped`,
);
console.log('Wrote reports/executive-qa-report.md and reports/qa-metrics.json');

const unlisted = catalogMismatches(tests, requirements);
if (unlisted.length > 0) {
  console.error(`These tests are missing from config/testCatalog.ts:\n${list(unlisted)}`);
  process.exitCode = 1;
}
