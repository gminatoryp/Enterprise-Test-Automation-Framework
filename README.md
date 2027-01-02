# Enterprise Test Automation Framework

A scalable Playwright and TypeScript framework demonstrating UI automation, API testing, regression
validation, and CI/CD integration.

This is a portfolio project. It tests **Roster**, a small user management app included in the repository,
so everything runs on your machine with no outside services. It has not been used in production.

- [Portfolio page](docs/portfolio/index.html) (download or clone, then open in a browser)
- [Sample executive report](docs/sample-executive-qa-report.md)
- [Architecture](docs/architecture.md) · [Test strategy](docs/test-strategy.md) ·
  [Test plan](docs/test-plan.md) · [Test cases](docs/test-cases.md)
- [Automation standards](docs/automation-standards.md) · [CI/CD](docs/ci-cd.md) ·
  [Maintenance guide](docs/maintenance-guide.md)

**How it was made:** George Park directed the project and set its requirements. AI (Claude Code) wrote
the code and tests, and ran them.

## Technology

Playwright Test for browser and API automation, TypeScript in strict mode, Node.js 22, zod for API
contract checks, ESLint and Prettier, GitHub Actions. The demo app uses Express.

## Architecture

```mermaid
flowchart LR
  subgraph Framework
    T[Tests] --> F[Fixtures]
    F --> P[Page objects]
    F --> C[API clients]
  end
  subgraph "Application under test (app/)"
    W[Web pages] --> A[REST API]
  end
  P --> W
  C --> A
  T -. results .-> R[HTML, JSON and<br/>executive reports]
```

```text
app/                 Application under test. The framework never imports from here.
tests/
  ui/                Browser tests by feature
  api/               API tests by feature
  negative/          Invalid API requests
  regression/        Journeys that cross roles and layers
fixtures/            Test setup and cleanup
pages/               Page objects
api/                 API clients, endpoints, contract schemas, assertions
config/              Environments, and the requirement to test catalog
utils/               Test data, environment loading, logging
scripts/             Turn test results into reports
site-check/          A separate tool that checks any website
docs/                Strategy, standards, guides and the portfolio page
.github/workflows/   CI pipeline
```

## Install

You need [Node.js 22](https://nodejs.org) (22.13 or later) and Git.

```bash
git clone https://github.com/gminatoryp/Enterprise-Test-Automation-Framework.git
```

```bash
cd Enterprise-Test-Automation-Framework
```

```bash
npm ci
```

```bash
npx playwright install chromium
```

On Linux, add `--with-deps` to that command to install the system libraries the browser needs.

```bash
cp .env.example .env
```

On Windows Command Prompt, use `copy` in place of `cp`. The values in `.env.example` work as they are.

## Run

```bash
npm test
```

Playwright starts the app, runs every test and stops the app.

| Command                   | What it runs                                                           |
| ------------------------- | ---------------------------------------------------------------------- |
| `npm test`                | Everything                                                             |
| `npm run test:smoke`      | The few checks that show the app is worth testing                      |
| `npm run test:regression` | Full regression                                                        |
| `npm run test:ui`         | UI tests only                                                          |
| `npm run test:api`        | API tests only                                                         |
| `npm run test:negative`   | Tests that something wrong is refused                                  |
| `npm run test:critical`   | High-risk behavior and business journeys                               |
| `npm run test:headed`     | UI tests in a visible browser                                          |
| `npm run test:debug`      | Playwright's interactive mode. The best way to learn how a test works. |
| `npm run report:open`     | Opens the HTML report                                                  |
| `npm run report:qa`       | Writes the executive report and metrics from the last run              |
| `npm run docs:test-cases` | Rebuilds `docs/test-cases.md` after a full run                         |
| `npm run check`           | Linting, formatting and type checks                                    |
| `npm run format`          | Fixes formatting                                                       |
| `npm run app`             | Starts Roster at http://127.0.0.1:4300 to try by hand                  |

To run one test, use its ID: `npx playwright test --grep USER-UI-06`.

## Check any website

The tests above only work on Roster. The site check works on any website you own or have permission to test:

```bash
npm run check:site -- https://example.com
```

It opens up to 10 pages at desktop and phone size, follows links within the site and writes
`reports/site-check/<site>/report.html`. Add `--pages 25` to open more.

| Result         | When                                                                            |
| -------------- | ------------------------------------------------------------------------------- |
| NO-GO          | A page or internal link is broken, or there is a critical accessibility problem |
| CONDITIONAL GO | Something needs an owner, or a link or page has to be checked by a person       |
| GO             | Nothing was found. This does not prove that the site's features work.           |

It looks for broken links and images, script errors, missing titles and tab icons, pages too wide for a
phone, and accessibility problems (using axe). It never clicks, types or submits, and it skips links that
look like actions, such as "sign out" or "delete". The site's own scripts still run, so a visit may be
counted by its analytics. NO-GO ends with exit code 1, so a pipeline can stop on it.

`npm run test:site-check` tests the tool itself against a small website with a known set of problems.

## Check the security of any app

One command runs four free scanners on an app you own and writes one report. It needs
[Docker](https://www.docker.com/products/docker-desktop/), and the first run downloads several GB.

```bash
npm run check:security -- --code ../my-app --site https://example.com
```

Use `--code` for a project folder, `--site` for a running website, or both.
[security-check.md](docs/security-check.md) explains the results, false alarms and the automatic scans.

## Coverage

| Area            | UI                                                              | API                                                             |
| --------------- | --------------------------------------------------------------- | --------------------------------------------------------------- |
| Authentication  | Login, logout, registration, blocked pages                      | Tokens, logout, inactive accounts, registration                 |
| User management | List, search, filter, create, edit, delete, profile, validation | Read, create, update, delete, paging, filters                   |
| Roles           | Admin area, hidden controls, refused pages                      | Refused actions, self-promotion, missing and invalid tokens     |
| Invalid input   | Form messages, markup in names                                  | Missing fields, bad values, bad IDs, duplicates, malformed JSON |
| Journeys        | Joiner to leaver, role change, deactivation                     | Used for setup and to confirm results                           |

[test-cases.md](docs/test-cases.md) lists every case under the requirement it checks.

## Reports

Each run writes to `reports/`, which Git ignores:

| File                     | For                                               |
| ------------------------ | ------------------------------------------------- |
| `html/index.html`        | Engineers: every test, step, screenshot and trace |
| `results.json`           | Tools                                             |
| `qa-metrics.json`        | Dashboards, after `npm run report:qa`             |
| `executive-qa-report.md` | Managers, after `npm run report:qa`               |
| `artifacts/`             | Screenshots and traces of failures                |

The executive report keeps pass rate, test coverage, automation coverage and product quality apart,
because each answers a different question.

## CI/CD

GitHub Actions runs code checks, then smoke tests, then the full regression, on every push and pull
request to `main` and every night. Each stage starts only if the one before passed. Reports are saved
either way. Flaky tests fail the build. Details are in [ci-cd.md](docs/ci-cd.md).

## Example results

From the run behind the [sample report](docs/sample-executive-qa-report.md), on 1 January 2027 in a
Linux container with 4 parallel workers:

| Measure                  | Result                                                                      |
| ------------------------ | --------------------------------------------------------------------------- |
| Tests                    | 65 passed, 0 failed, 0 flaky, 0 skipped                                     |
| Duration                 | About 10 seconds                                                            |
| Requirements with a test | 12 of 13                                                                    |
| Planned cases automated  | 54 of 58                                                                    |
| Release readiness        | CONDITIONAL GO: one untested requirement and four manual checks outstanding |

Two further checks on the suite itself:

- **Stability:** repeated five times, 325 runs, no failures.
- **Sensitivity:** twelve defects were planted in the app one at a time. All twelve made tests fail.
  [See which tests caught what](docs/maintenance-guide.md#checking-that-the-tests-can-fail).

## Known limitations

- Roster is a demo with data in memory. Good results here do not predict results on a real product.
- Roster does not slow down repeated failed logins. That is a real gap, kept as `REQ-13` to show how the
  report treats an untested high-risk requirement.
- The four manual checks have not been carried out.
- Only Chromium is covered.
- There are no load, security-scanning, visual or automated accessibility tests.
- The response time check is a sanity limit on one request, not a performance test.
- The `staging` environment is an example with no server behind it.
- Reports and traces record typed values, including passwords. Use throwaway credentials only.

## Future improvements

1. Automated accessibility checks with axe, to support the manual ones.
2. Login throttling in Roster, with tests, to close `REQ-13`.
3. Firefox and WebKit in the nightly run.
4. A history of `qa-metrics.json`, to show trends instead of single runs.
5. A check of the app's API against an OpenAPI description.
