# Maintenance guide

## When a test fails

1. Run `npm run report:open` and read the error. Assertions say what was expected.
2. For a UI test, open the trace from the report. It shows the page before and after every step.
3. Run that test alone: `npx playwright test --grep USER-UI-06`.
4. Decide which of these it is:

| Cause           | Typical sign                                           | Action                                                  |
| --------------- | ------------------------------------------------------ | ------------------------------------------------------- |
| Product defect  | The app really behaves wrongly when you try it by hand | Report it. Leave the test alone.                        |
| Intended change | The requirement changed                                | Update the test in the same pull request as the change. |
| Test defect     | The app is right and the test is wrong                 | Fix the test.                                           |
| Environment     | Many unrelated failures, "app unreachable"             | Fix the environment and run again.                      |

The QA report suggests a category from the error text. Treat it as a hint.

## Common changes

**A label or button was renamed.** Change the locator in the page object. Nothing else should need it.

**The API gained a field.** Many tests fail with "does not match the contract". If the field is intended,
add it to `api/schemas.ts`. Because setup also checks the contract, one change can fail many tests at once.

**Add a test.** Pick the next ID, write the test, watch it fail by breaking the app or the expectation,
add the ID to `config/testCatalog.ts`, then run `npm test` and `npm run docs:test-cases`.

**Upgrade Playwright.**

```bash
npm install --save-dev --save-exact @playwright/test@latest
```

```bash
npx playwright install chromium
```

## Flaky tests

A flaky test passes and fails without any change. To look for one, repeat it:

```bash
npx playwright test --grep USER-UI-02 --repeat-each=20
```

No flaky tests were seen in this project: the full suite was repeated five times, 325 test runs, with no
failures. That is modest evidence from one machine, not proof. These are the causes that were designed
against, and where to look first if one appears:

| Root cause                               | Where it could happen here                      | What prevents it                                 |
| ---------------------------------------- | ----------------------------------------------- | ------------------------------------------------ |
| Shared data                              | Two tests use the same user                     | Random names, and each test finds its own row    |
| Checking before the page is ready        | `RBAC-UI-03` asserts that buttons are absent    | It waits for the user's row first                |
| Responses arriving out of order          | Typing in the search box sends several requests | The app draws only the newest response           |
| A form filled in by both script and test | The profile form loads its values late          | Tests wait for the loaded value before typing    |
| Missing `await`                          | Anywhere                                        | A lint rule reports it                           |
| Bounded history                          | The audit log keeps 200 entries                 | Tests read it straight after creating their user |
| Slow machine                             | `USER-API-01` checks response time              | A generous budget, in `config/environments.ts`   |

Do not raise retries or add a pause. Both hide the cause. If a flaky test must stop blocking people
today, tag it `test.fixme` with a link to an issue and a date, and remove the lint exception with it.

## Checking that the tests can fail

A green suite is only meaningful if it turns red for real defects. Twelve defects were planted in copies
of the app, one at a time, and the full suite was run against each. All twelve were caught.

| Planted defect                          | Caught by                                    |
| --------------------------------------- | -------------------------------------------- |
| Create response includes the password   | 36 cases, through the strict contract        |
| Standard users can delete accounts      | RBAC-API-02                                  |
| Standard users can promote themselves   | RBAC-API-03                                  |
| Logout leaves the token working         | AUTH-API-04                                  |
| Deactivated users keep their sessions   | FLOW-03                                      |
| Status filter does nothing              | USER-API-03, USER-UI-03                      |
| Names are rendered as HTML              | USER-UI-09                                   |
| Create shows success but saves nothing  | FLOW-01, USER-UI-05, USER-UI-08              |
| Admin page is served to everyone        | FLOW-02, RBAC-UI-04                          |
| Delete skips the confirmation           | FLOW-01, USER-UI-07                          |
| Unknown usernames get their own message | AUTH-API-02, AUTH-UI-02, AUTH-UI-03, FLOW-01 |
| Paging is off by one                    | 11 cases                                     |

Two lessons. The logout defect was invisible in the browser, because the cookie was cleared anyway; only
the API test noticed that the token still worked. Several permission defects were caught by exactly one
test, so those tests deserve particular care.

These defects were chosen by hand, so this shows that the tests can detect realistic problems. It does
not show that they detect all of them.
