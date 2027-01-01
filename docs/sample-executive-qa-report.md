# Executive QA report

Run started 2027-01-01 03:41 UTC and took 10.0 seconds.

## Release readiness: CONDITIONAL GO

No critical check failed, but the items below need an owner or an accepted risk before release.

- No test covers REQ-13 (high risk): Repeated failed logins are slowed down or blocked
- Manual check outstanding: MAN-01 Leave a session idle for over an hour, then try to use it
- Manual check outstanding: MAN-02 Complete login, create user and delete user using only a keyboard
- Manual check outstanding: MAN-03 Repeat MAN-02 with a screen reader and note anything confusing
- Manual check outstanding: MAN-04 Review every page at phone width

## Test execution

| Group              | Total | Passed | Failed | Flaky | Skipped | Pass rate |
| ------------------ | ----: | -----: | -----: | ----: | ------: | --------: |
| All tests          |    65 |     65 |      0 |     0 |       0 |      100% |
| UI                 |    30 |     30 |      0 |     0 |       0 |      100% |
| API                |    35 |     35 |      0 |     0 |       0 |      100% |
| Smoke              |     9 |      9 |      0 |     0 |       0 |      100% |
| Full regression    |    65 |     65 |      0 |     0 |       0 |      100% |
| Critical workflows |    27 |     27 |      0 |     0 |       0 |      100% |
| Negative           |    35 |     35 |      0 |     0 |       0 |      100% |

Groups overlap: a smoke test is also a regression test, so the rows do not add up to the total.
A flaky test failed and then passed on retry. It is not counted as a pass.

## Failures by category

No failures in this run.

## What these numbers do and do not say

| Measure             | This run                       | Question it answers                           | What it cannot tell you                                             |
| ------------------- | ------------------------------ | --------------------------------------------- | ------------------------------------------------------------------- |
| Execution pass rate | 100%                           | Did the checks that ran succeed?              | Whether the right checks exist                                      |
| Test coverage       | 92.3% (12 of 13 requirements)  | Does each requirement have at least one test? | How thorough each test is, or whether it ran                        |
| Automation coverage | 93.1% (54 of 58 planned cases) | How much of the plan runs without a person?   | Whether the plan itself is sufficient                               |
| Product quality     | Not a single number            | Does the product serve its users well?        | Needs defect trends, production incidents and user feedback as well |

A 100% pass rate means every automated check passed. It does not mean the product has no defects.

## Gaps

- REQ-13 (high risk) has no test: Repeated failed logins are slowed down or blocked
- MAN-01 is manual and has not been run: Leave a session idle for over an hour, then try to use it
- MAN-02 is manual and has not been run: Complete login, create user and delete user using only a keyboard
- MAN-03 is manual and has not been run: Repeat MAN-02 with a screen reader and note anything confusing
- MAN-04 is manual and has not been run: Review every page at phone width
