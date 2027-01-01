# Test plan: Roster

## Scope

**In scope:** authentication, registration, user management, profiles, role-based access, the
administration area, API contract and input validation.

**Out of scope:** load and stress testing, penetration testing, browsers other than Chromium, native
mobile, and database behavior (Roster has no database).

## Approach

| Type                | Location                                         | Tool                           |
| ------------------- | ------------------------------------------------ | ------------------------------ |
| UI                  | `tests/ui`                                       | Playwright with Chromium       |
| API                 | `tests/api`                                      | Playwright `APIRequestContext` |
| Negative API        | `tests/negative`                                 | Playwright `APIRequestContext` |
| Cross-role journeys | `tests/regression`                               | Both                           |
| Manual              | `config/testCatalog.ts`, entries starting `MAN-` | A person                       |

The full list, grouped by requirement, is in [test-cases.md](test-cases.md).

## Environments

| Name      | Address                                        | Data                                            |
| --------- | ---------------------------------------------- | ----------------------------------------------- |
| `local`   | `http://127.0.0.1:4300`, started by Playwright | In memory, reset on every start                 |
| `staging` | From `STAGING_BASE_URL`                        | Example entry only. No such environment exists. |

CI uses `local` inside the GitHub runner.

## Test data

- The app creates one administrator from environment variables, and six fictional people.
- Tests create every other user they need, named `qa-` plus a random suffix, and delete them afterwards.
- No real personal data is used. Addresses end in `example.com`, which is reserved for examples.

## Entry and exit criteria

**Start when** linting, formatting and type checks pass, and the app answers on `/api/health`.

**Finish when** the full regression has run, every failure has been triaged, and the release readiness
result has been reviewed by a person.

## Risks to testing

| Risk                                        | Response                                                                                                                            |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Tests pass while checking nothing           | Defects are planted to confirm that tests fail. See the [maintenance guide](maintenance-guide.md#checking-that-the-tests-can-fail). |
| Parallel tests interfere                    | Unique data per test                                                                                                                |
| The catalog drifts from the tests           | `report:qa` exits with an error for unlisted tests                                                                                  |
| The demo app is simpler than a real product | Stated as a limitation. Results here do not predict results elsewhere.                                                              |
