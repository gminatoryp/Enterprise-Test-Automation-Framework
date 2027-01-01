# Test strategy

## Purpose

Give the team fast, trustworthy evidence about whether a change is safe to release. A test that
nobody trusts has no value, so reliability comes before the number of tests.

## What to automate

Automate a check when most of these are true:

- It protects something the business would notice losing.
- It will run many times.
- The expected result is clear enough for a script to judge.
- The feature is stable enough that the test will not be rewritten every week.

Good candidates here are sign-in, permissions, creating and deleting users, and validation rules.

## What stays manual

| Activity                                     | Why a person does it                                      |
| -------------------------------------------- | --------------------------------------------------------- |
| Exploratory testing                          | It finds the problems nobody thought to write a test for. |
| Usability                                    | A script cannot be confused or annoyed.                   |
| Accessibility with real assistive technology | A script sees that a label exists, not whether it helps.  |
| Visual design review                         | The pages are few and change rarely.                      |
| One-off or very slow checks                  | For example, waiting an hour for a session to expire.     |

`config/testCatalog.ts` records the planned manual checks and whether they have been run.

## Risk decides priority

Risk is the likelihood of a failure combined with the harm it would do.

| Risk   | Examples in Roster                                    | Approach                                                                        |
| ------ | ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| High   | Sign-in, permissions, session ending, account changes | Automate at API and UI level, including misuse. Tag the essentials `@critical`. |
| Medium | Search, profiles, validation messages, audit log      | Automate the main behavior, and edge cases at API level.                        |
| Low    | Layout on small screens                               | Manual review when it changes.                                                  |

## Which level to test at

Test at the lowest level that can show the problem. API tests here take milliseconds and pinpoint the
cause. UI tests are slower and have more reasons to fail. So rules such as "an email must be unique"
are tested through the API, and UI tests check that the screen presents the result properly.

Permissions are the exception and are tested at both levels. Hiding a button is a convenience.
Refusing the request is the actual security.

Unit tests belong to the developers of the application and are outside this framework. A real product
should have many more of them than of anything in this repository.

## Regression strategy

| Suite           | Contains                                          | When it runs                                    | On failure                |
| --------------- | ------------------------------------------------- | ----------------------------------------------- | ------------------------- |
| Smoke           | The few checks that show the app is worth testing | First, on every push and pull request to `main` | Regression does not start |
| Full regression | Every automated test                              | After smoke, and every night                    | The build fails           |
| Critical        | High-risk behavior and cross-role journeys        | On demand, for example before a hotfix          | No release                |

The full regression currently takes seconds, so there is no reason to run a subset on pull requests.
If it grew past about ten minutes, I would first split it across machines with Playwright's sharding.

## Release readiness

`npm run report:qa` applies these rules in order:

1. **NO-GO** if a critical or smoke test failed, a manual check failed, or the run itself broke.
2. **NOT ASSESSED** if any catalogd automated test did not run.
3. **CONDITIONAL GO** if another test failed or was flaky, a requirement has no test, or a manual
   check has not been done. Each condition needs an owner, or someone with authority to accept it.
4. **GO** otherwise.

The script recommends. A person decides, because only people know the deadline, the workaround and the
cost of waiting.

## Measures

| Measure             | Question                                  | Common misuse                                 |
| ------------------- | ----------------------------------------- | --------------------------------------------- |
| Pass rate           | Did the checks that ran succeed?          | "We are at 100%, so quality is high."         |
| Test coverage       | Which requirements have a test?           | Treating one shallow test as full coverage    |
| Automation coverage | How much of the test plan runs by itself? | Setting 100% as a goal                        |
| Product quality     | Is the product good for its users?        | Trying to read it from any of the three above |

Judging product quality also needs escaped defects, incidents, support requests and user feedback. This
project has no production users, so it reports none of those.

## Maintenance

- A failing test is fixed, or reported as a product defect, on the day it fails.
- A flaky test is treated as a defect. See the [maintenance guide](maintenance-guide.md).
- When a feature goes, its tests go in the same pull request.
- Each quarter, review tests that have never failed. Some guard something important; others can go.

## Return on investment

Automation pays off when:

```text
(manual time per run x number of runs)  >  time to build + time to maintain
```

An illustration with invented round numbers, not measurements: if a regression pass takes 6 hours by
hand and runs weekly, that is about 312 hours a year. If automating it takes 120 hours and upkeep
takes 2 hours a week, the first year costs 224 hours. It pays back within the year. Run the same pass
twice a year instead and it never does.

The larger benefit is usually earlier feedback, which this formula leaves out. To make the case in a
real organization, measure these before and after: time from commit to test result, defects found
before release compared with after, and hours spent on maintenance.
