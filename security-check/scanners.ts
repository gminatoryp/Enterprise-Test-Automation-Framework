import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { Problem, Severity } from '../site-check/findings';

/** Fixed versions, so a result only changes when the app does. Dependabot does not update these. */
const images = {
  gitleaks: 'zricethezav/gitleaks:v8.30.1',
  osv: 'ghcr.io/google/osv-scanner:v2.8.1',
  semgrep: 'semgrep/semgrep:1.190.0',
  zap: 'zaproxy/zap-stable:2.17.1',
};

export interface Reading {
  problems: Problem[];
  /** Things the scanner could not decide, so a person has to. */
  unchecked: string[];
}

export interface Scanner {
  name: string;
  looksFor: string;
  /** Everything after `docker run --rm`. */
  args: string[];
  /** Set when the scanner writes a file in /zap/wrk instead of printing its result. */
  outputFile?: string;
  /** Throws when the scanner failed or its output is not what was expected. */
  read(output: string, exitCode: number): Reading;
}

function expectExit(exitCode: number, allowed: number[]) {
  if (!allowed.includes(exitCode)) throw new Error(`it stopped with exit code ${exitCode}`);
}

const inProject = (path: string) => path.replace(/^\/src\//, '');

// The schemas list only what is used. Leaving out Gitleaks' Secret and Match drops the key itself.
const gitleaksSchema = z.array(
  z.object({
    Description: z.string(),
    File: z.string(),
    StartLine: z.number(),
    Commit: z.string().optional(),
  }),
);

const osvSchema = z.object({
  results: z.array(
    z.object({
      source: z.object({ path: z.string() }),
      packages: z.array(
        z.object({
          package: z.object({ name: z.string(), version: z.string() }),
          vulnerabilities: z.array(
            z.object({
              id: z.string(),
              summary: z.string().optional(),
              affected: z
                .array(
                  z.object({
                    package: z.object({ name: z.string() }).optional(),
                    ranges: z
                      .array(
                        z.object({ events: z.array(z.object({ fixed: z.string().optional() })) }),
                      )
                      .optional(),
                  }),
                )
                .optional(),
            }),
          ),
          groups: z.array(z.object({ max_severity: z.string().optional() })),
        }),
      ),
    }),
  ),
});

const semgrepSchema = z.object({
  results: z.array(
    z.object({
      check_id: z.string(),
      path: z.string(),
      start: z.object({ line: z.number() }),
      extra: z.object({
        message: z.string(),
        severity: z.string(),
        metadata: z.object({ confidence: z.string().optional() }),
      }),
    }),
  ),
  errors: z.array(z.object({ path: z.string().optional() })),
});

const zapSchema = z.object({
  site: z.array(
    z.object({
      alerts: z.array(
        z.object({
          alert: z.string(),
          riskcode: z.string(),
          confidence: z.string(),
          solution: z.string(),
          instances: z.array(z.object({ uri: z.string() })),
        }),
      ),
    }),
  ),
});

/** Uses the CVSS scale, where 7 and up is "high". No score means a person has to judge. */
function cvssSeverity(scores: (string | undefined)[]): Severity {
  const worst = Math.max(...scores.map((score) => Number(score ?? 0)));
  if (worst >= 7) return 'high';
  return worst >= 4 || worst === 0 ? 'medium' : 'low';
}

function semgrepSeverity(severity: string, confidence?: string): Severity {
  if (['INFO', 'LOW'].includes(severity)) return 'low';
  const serious = ['ERROR', 'HIGH', 'CRITICAL'].includes(severity);
  return serious && confidence === 'HIGH' ? 'high' : 'medium';
}

/** Scanners that read a project folder. Each gets a read-only view, so none can change the app. */
export function codeScanners(folder: string): Scanner[] {
  const mount = `--mount=type=bind,source=${folder},target=/src,readonly`;
  const gitleaksMode = existsSync(join(folder, '.git')) ? 'git' : 'dir';

  return [
    {
      name: 'Gitleaks',
      looksFor: 'Passwords and keys saved in the code or its history',
      args: [
        ...[mount, images.gitleaks, gitleaksMode, '/src', '--redact', '--no-banner'],
        // Finding a key must not look like a crash.
        ...['--exit-code=0', '--report-format=json', '--report-path=-'],
      ],
      read(output, exitCode) {
        expectExit(exitCode, [0]);
        const problems = gitleaksSchema.parse(JSON.parse(output)).map((leak): Problem => {
          const commit = leak.Commit ? ` (commit ${leak.Commit.slice(0, 12)})` : '';
          return {
            severity: 'high',
            title: 'A password or key may be exposed',
            detail: `${leak.Description} If it is real, replace it: deleting it is not enough.`,
            page: `${inProject(leak.File)}, line ${leak.StartLine}${commit}`,
          };
        });
        return { problems, unchecked: [] };
      },
    },
    {
      name: 'OSV-Scanner',
      looksFor: 'Packages with known vulnerabilities',
      args: [mount, images.osv, 'scan', 'source', '--recursive', '--format=json', '/src'],
      read(output, exitCode) {
        // 1: vulnerabilities found. 128: no package list found.
        expectExit(exitCode, [0, 1, 128]);
        if (exitCode === 128)
          return {
            problems: [],
            unchecked: [
              'No package list (such as package-lock.json), so packages were not checked',
            ],
          };
        const problems = osvSchema.parse(JSON.parse(output)).results.flatMap((result) =>
          result.packages.flatMap(({ package: { name, version }, vulnerabilities, groups }) => {
            const severity = cvssSeverity(groups.map((group) => group.max_severity));
            return vulnerabilities.map(({ id, summary, affected = [] }): Problem => {
              const fixes = affected
                .filter((entry) => entry.package?.name === name)
                .flatMap((entry) => entry.ranges ?? [])
                .flatMap((range) => range.events)
                .flatMap((event) => event.fixed ?? []);
              const fix = fixes.length
                ? `Fixed in ${[...new Set(fixes)].join(', ')}`
                : 'No fixed version listed';
              return {
                severity,
                title: `Vulnerable package: ${name} ${version}`,
                detail: `${id}: ${summary ?? 'No summary'}. ${fix}`,
                page: inProject(result.source.path),
              };
            });
          }),
        );
        return { problems, unchecked: [] };
      },
    },
    {
      name: 'Semgrep',
      looksFor: 'Unsafe code, such as injection',
      args: [
        ...[mount, images.semgrep, 'semgrep', 'scan', '--config=p/default'],
        ...['--json', '--quiet', '--metrics=off', '/src'],
      ],
      read(output, exitCode) {
        expectExit(exitCode, [0]);
        const { results, errors } = semgrepSchema.parse(JSON.parse(output));
        const unread = new Set(errors.map(({ path }) => inProject(path ?? 'part of the project')));
        return {
          problems: results.map(({ check_id, path, start, extra }) => ({
            severity: semgrepSeverity(extra.severity, extra.metadata.confidence),
            title: `Unsafe code: ${(check_id.split('.').at(-1) ?? check_id).replaceAll('-', ' ')}`,
            detail: extra.message,
            page: `${inProject(path)}, line ${start.line}`,
          })),
          unchecked: [...unread].map((path) => `Semgrep could not fully read ${path}`),
        };
      },
    },
  ];
}

/** Looks at a running site. Sends no attacks and, with these settings, no forms. */
export function siteScanner(
  address: string,
  platform: NodeJS.Platform = process.platform,
): Scanner {
  const url = new URL(address);
  const isLocal = ['localhost', '127.0.0.1'].includes(url.hostname);
  // Inside a container "localhost" is the container. Linux can share the computer's network;
  // Docker Desktop offers a special name instead.
  if (isLocal && platform !== 'linux') url.hostname = 'host.docker.internal';

  return {
    name: 'ZAP',
    looksFor: 'Weaknesses a visitor to the running site could see',
    outputFile: 'zap.json',
    args: [
      ...(isLocal && platform === 'linux' ? ['--network=host'] : []),
      ...[images.zap, 'zap-baseline.py', '-t', url.href, '-J', 'zap.json', '-I'],
      // ZAP fills in and submits forms by default, which could send a real message or order.
      // --autooff is needed too: without it ZAP ignores these settings.
      ...['--autooff', '-z', '-config spider.processform=false -config spider.postform=false'],
    ],
    read(output, exitCode) {
      expectExit(exitCode, [0]);
      const levels: Record<string, Severity> = { '3': 'high', '2': 'medium', '1': 'low' };
      const problems = zapSchema.parse(JSON.parse(output)).site.flatMap(({ alerts }) =>
        alerts.flatMap(({ alert, riskcode, confidence, solution, instances }) => {
          const severity = levels[riskcode];
          // Confidence 0 is ZAP's own mark for a false alarm.
          if (!severity || confidence === '0') return [];
          const detail = solution.replace(/<[^>]+>/g, ' ').trim();
          return instances.map(({ uri }): Problem => ({
            severity,
            title: alert,
            detail,
            page: uri,
          }));
        }),
      );
      return { problems, unchecked: [] };
    },
  };
}
