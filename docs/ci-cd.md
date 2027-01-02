# CI/CD

```mermaid
flowchart LR
  E["Push or pull request to main<br/>Nightly at 02:17 UTC<br/>Manual start"] --> Q["Quality<br/>lint, format, types"]
  Q -->|pass| S["Smoke tests"]
  S -->|pass| R["Full regression"]
  S -.-> A1["smoke-reports"]
  R -.-> A2["regression-reports"]
```

| File                                     | Purpose                                                                |
| ---------------------------------------- | ---------------------------------------------------------------------- |
| `.github/workflows/playwright-tests.yml` | When to run, and in what order                                         |
| `.github/workflows/run-suite.yml`        | How to run one suite. Both test jobs call it, so the steps exist once. |
| `.github/workflows/security.yml`         | Security scans. See [security-check.md](security-check.md).            |
| `.github/dependabot.yml`                 | Weekly update pull requests for packages and workflow actions.         |

## Why this order

Each stage is slower than the one before and pointless if the one before failed. A formatting mistake
is reported without installing a browser. A broken login is reported by the smoke tests without
waiting for the full regression.

## What happens on failure

- The failing stage stops the later ones.
- The QA report and the upload still run, because that is when they are needed most.
- A failed test is retried once. The retry records a trace.
- A test that passes on retry still fails the build and is reported as flaky.
- A forgotten `test.only` fails the build.

## Finding the results

Open the run on the **Actions** tab. The summary page shows the executive report. Under **Artifacts**,
download `regression-reports`, unzip it, and open `html/index.html`. To view a trace:

```bash
npx playwright show-trace path/to/trace.zip
```

Artifacts are kept for 14 days.

## Secrets

None are needed. The app is created fresh on each runner, so the workflow generates a random
administrator password, masks it in the log and discards it with the runner. The workflow token can only
read the repository.

Testing a shared environment would need real secrets: add them under **Settings, Secrets and
variables, Actions**, and pass them to the "Run tests" step.

## Protecting main

GitHub will not block a merge by itself. Under **Settings, Rules**, add a rule for `main` that requires
pull requests and these status checks: `Lint, format and types`, `Smoke tests / smoke` and
`Full regression / regression`.

## Nightly runs

GitHub runs schedules only from the default branch, may start them late, and switches them off in
public repositories after 60 days without activity.
