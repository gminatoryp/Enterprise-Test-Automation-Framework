# Security check

Runs free security scanners on an app you own or have permission to test, and writes one report.

```bash
npm run check:security -- --code ../my-app
npm run check:security -- --site https://example.com
npm run check:security -- --code ../my-app --site http://localhost:3000
```

The report is saved in `reports/security-check/<name>/report.html`.

| Scanner     | Needs    | Looks for                                               |
| ----------- | -------- | ------------------------------------------------------- |
| Gitleaks    | `--code` | Passwords and keys saved in the code or its git history |
| OSV-Scanner | `--code` | Packages with known vulnerabilities                     |
| Semgrep     | `--code` | Unsafe code, such as injection                          |
| ZAP         | `--site` | Weaknesses a visitor to the running site could see      |

## Results

| Result         | When                                                                                                         | Exit code |
| -------------- | ------------------------------------------------------------------------------------------------------------ | --------- |
| NO-GO          | A possible leaked key, a package vulnerability scored 7 or more, a confident code error, or a high site risk | 1         |
| CONDITIONAL GO | Something smaller needs an owner, or something could not be checked                                          | 0         |
| GO             | Nothing was found. This does not prove the app is safe.                                                      | 0         |

If a scanner does not finish, the report names it, the result is never GO, and the exit code is 2 (or 1
when another scanner found a serious problem). A pipeline therefore fails when a scanner breaks.

## What it does to your app

- The project folder is read-only to the scanners. Nothing is fixed or changed.
- Keys that are found are never printed or saved in the report. Only their location is.
- OSV-Scanner sends package names and versions to osv.dev. Semgrep downloads its rules; usage statistics
  are turned off. Your code stays on your computer.
- ZAP follows links and reads pages. It sends no attacks. Form submission, which ZAP does by default, is
  turned off so that a live site receives no fake messages or sign-ups. Opening a link can still have an
  effect if a site is built that way.

## False alarms

Check the finding first. To accept it:

- **Gitleaks:** add its fingerprint to `.gitleaksignore` in the scanned project. This repository has an example.
  To see fingerprints, run `docker run --rm -v "<project folder>:/src" zricethezav/gitleaks:v8.30.1 git /src --redact -v`.
- **Semgrep:** add `// nosemgrep: <rule>` to the line, with the reason.
- **OSV-Scanner:** add the ID and a reason to `osv-scanner.toml` beside the package list.

If a key is real, replace it where it was issued. Deleting it from the code is not enough.

## On GitHub

`.github/workflows/security.yml` scans this repository on every pull request and push to `main`, and every
night. It runs the same command on the code and on Roster, and CodeQL as a deeper code check. CodeQL results
are under **Security, Code scanning**. The other reports are under **Artifacts** on the run.

This repository is public, so its run logs and reports are too. Check private apps from your own computer.

Dependabot opens weekly update pull requests. For alerts about vulnerable packages, turn on **Dependabot alerts**
and **Dependabot security updates** under **Settings, Advanced Security**. Scanner versions are fixed in
`security-check/scanners.ts` and have to be raised by hand.

## Not covered

- Whether one user can see or change another user's data. Test this yourself.
- Pages behind a sign-in, and anything that needs a form.
- Settings in other services. For Supabase, use its Security Advisor.
- In a git project, keys in files that are not committed yet.
