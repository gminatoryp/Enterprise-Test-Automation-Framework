# Architecture

## Two separate things in one repository

| Part                   | Folder          | Role                                                                    |
| ---------------------- | --------------- | ----------------------------------------------------------------------- |
| Application under test | `app/`          | "Roster", a small user management system. Stands in for a real product. |
| Automation framework   | everything else | Tests Roster from the outside, through HTTP and a browser.              |

The framework never imports from `app/`. It knows only what a real client would know: URLs, labels on
the screen and the API contract. You could delete `app/` and point the tests at a deployed copy by
adding an entry to `config/environments.ts`.

Roster keeps its data in memory. Every start gives the same clean state and there is no database to
install. The cost is that it says nothing about database behavior.

## Layers

```mermaid
flowchart TD
  T["Tests<br/>tests/ui, tests/api, tests/negative, tests/regression"]
  F["Fixtures<br/>set up users and sessions, clean up afterwards"]
  P["Page objects<br/>pages/"]
  C["API clients<br/>api/clients/"]
  S["Contract checks<br/>api/schemas.ts, api/assertions.ts"]
  A["Roster web pages"]
  B["Roster REST API"]
  R["reports/results.json"]
  M["QA report scripts + requirement catalog"]
  T --> F
  F --> P --> A
  F --> C --> B
  T --> S
  A --> B
  T -. results .-> R --> M
```

| Layer        | Does                                           | Does not                              |
| ------------ | ---------------------------------------------- | ------------------------------------- |
| Tests        | State the behavior and assert it               | Contain locators or URLs for features |
| Fixtures     | Create data, sign in, delete data              | Assert product behavior               |
| Page objects | Hold locators and user actions                 | Assert                                |
| API clients  | Send requests and return raw responses         | Assert, or hide status codes          |
| Assertions   | Check status, content type and schema together | Know about specific features          |

The single exception is setup code. Creating a test user checks that it got a `201`, because a setup
failure should be reported as one and not as a confusing failure later.

## Follow one test from start to finish

`USER-UI-06 an administrator can edit a user` asks for two fixtures by naming them as parameters:
`userManagementPage` and `standardUser`.

1. `standardUser` asks `testUsers` to create a user. That calls the API as the administrator.
2. `beforeEach` calls `signInAs(environment.admin)`. This logs in through the API. The browser shares
   those cookies, so the page opens already signed in.
3. The test searches, edits and saves using the page object, then asserts on the row.
4. The code after `use()` in `testUsers` runs and deletes the user, whether the test passed or not.

## Design decisions

**Each test creates its own users.** Shared accounts are the usual reason that suites cannot run in
parallel. Names carry a random suffix, and tests search for their own user instead of assuming a
position in the list. The price is an extra API call or two per test.

**UI tests sign in through the API.** Only the login tests use the login form. This is faster, and a
broken login page fails the login tests rather than every UI test.

**One administrator session per worker.** Signing in once per worker process avoids repeated logins.
It is safe because no test signs that session out or edits that account. `NEG-10` tests self-lockout
and therefore creates an administrator of its own.

**The tests have their own copy of the contract.** `api/schemas.ts` duplicates knowledge that also
exists in the app. That is deliberate. If both shared one file, a mistake in it would be invisible.
The schemas are strict, so an unexpected field, such as a leaked password, fails the test.

**Retries diagnose; they do not forgive.** CI retries once to record a trace and to label a test as
flaky. `failOnFlakyTests` then fails the build anyway.

**Negative API tests have their own folder, negative UI tests do not.** Invalid payloads form one
coherent group. A failed login makes more sense beside a successful one. The `@negative` tag finds both.

**One browser.** Roster has no browser-specific code, so more browsers would multiply run time
without adding much information. Adding one is a new entry under `projects`.

## Deliberately left out

- **A base page class.** The pages share almost nothing. Inheritance would add a place to look.
- **Cucumber or another BDD layer.** Nobody outside engineering writes these tests.
- **A custom reporter.** The JSON output already has the data. A separate script is easier to test and
  can be re-run without running the tests again.
- **Path aliases.** Relative imports are longer, but need no extra configuration to understand.

## Dependencies

| Package                          | Why it is here                                                                                                       |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `@playwright/test`               | Test runner, browser control, API requests, reports. Pinned exactly because each version needs its matching browser. |
| `typescript`                     | Type checking. Kept on 6.0 because `typescript-eslint` does not support 7 yet.                                       |
| `zod`                            | Checks API responses in the tests, and validates input in the app.                                                   |
| `dotenv`                         | Reads `.env`.                                                                                                        |
| `tsx`                            | Runs TypeScript scripts and the app without a build step.                                                            |
| `express`                        | Serves the demo app.                                                                                                 |
| `eslint`, `prettier` and plugins | Code quality. The type-aware rules catch missing `await`.                                                            |
