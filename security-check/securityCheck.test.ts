import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { decide } from '../site-check/findings';
import { checkSecurity } from './checkSecurity';
import { renderReport } from './report';
import { codeScanners, siteScanner, type Scanner } from './scanners';

// Shortened copies of what the real tools print.
const gitleaksOutput = JSON.stringify([
  {
    RuleID: 'generic-api-key',
    Description: 'Detected a Generic API Key.',
    StartLine: 7,
    Match: "KEY = 'do-not-print-me'",
    Secret: 'do-not-print-me',
    File: 'config.js',
    Commit: 'eb76a27d1f1ff4359e235143c93f21938f171e11',
  },
]);

const osvOutput = JSON.stringify({
  results: [
    {
      source: { path: '/src/package-lock.json', type: 'lockfile' },
      packages: [
        {
          package: { name: 'lodash', version: '4.17.20', ecosystem: 'npm' },
          vulnerabilities: [
            {
              id: 'GHSA-1',
              summary: 'Command injection',
              affected: [
                {
                  package: { name: 'lodash' },
                  ranges: [{ events: [{ introduced: '0' }, { fixed: '4.17.21' }] }],
                },
              ],
            },
            { id: 'GHSA-2', summary: 'Slow pattern' },
          ],
          groups: [
            { ids: ['GHSA-1'], max_severity: '7.2' },
            { ids: ['GHSA-2'], max_severity: '5.3' },
          ],
        },
        {
          package: { name: 'unrated', version: '1.0.0', ecosystem: 'npm' },
          vulnerabilities: [{ id: 'GHSA-3' }],
          groups: [{ ids: ['GHSA-3'], max_severity: '' }],
        },
      ],
    },
  ],
});

const semgrepResult = (severity: string, confidence: string, path = '/src/app/a.js') => ({
  check_id: `javascript.rules.${severity}-${confidence}`.toLowerCase(),
  path,
  start: { line: 3 },
  extra: { message: 'Avoid eval.', severity, metadata: { confidence } },
});

const semgrepOutput = JSON.stringify({
  results: [
    semgrepResult('ERROR', 'HIGH'),
    semgrepResult('ERROR', 'LOW'),
    semgrepResult('WARNING', 'HIGH'),
    semgrepResult('INFO', 'HIGH'),
  ],
  errors: [{ level: 'warn', path: '/src/app/broken.js' }],
});

const alert = (name: string, riskcode: string, confidence = '2') => ({
  alert: name,
  riskcode,
  confidence,
  solution: '<p>Set the header.</p>',
  instances: [{ uri: 'http://127.0.0.1:4300/login' }],
});

const zapOutput = JSON.stringify({
  site: [
    {
      alerts: [
        alert('SQL Injection', '3'),
        alert('Missing header', '2'),
        alert('Cookie flag', '1'),
        alert('Just so you know', '0'),
        alert('Known false alarm', '3', '0'),
      ],
    },
  ],
});

function folder({ git = true } = {}) {
  const path = mkdtempSync(join(tmpdir(), 'security-check-'));
  if (git) mkdirSync(join(path, '.git'));
  return path;
}

function scanner(name: string, code = folder()): Scanner {
  const found = [...codeScanners(code), siteScanner('http://localhost:4300', 'linux')].find(
    (s) => s.name === name,
  );
  assert.ok(found);
  return found;
}

const titles = (found: Scanner, output: string, exitCode = 0) =>
  found.read(output, exitCode).problems.map((p) => `${p.severity}: ${p.title}`);

const quiet = () => undefined;

void test('a leaked key is serious, and its value never reaches the report', async () => {
  const result = await checkSecurity([scanner('Gitleaks')], 'app', quiet, () =>
    Promise.resolve({ exitCode: 0, output: gitleaksOutput }),
  );
  assert.equal(result.findings[0]?.severity, 'high');
  assert.deepEqual(result.findings[0]?.pages, ['config.js, line 7 (commit eb76a27d1f1f)']);
  assert.equal(decide(result), 'NO-GO');
  assert.ok(!renderReport(result).includes('do-not-print-me'));
});

void test('Gitleaks reads the history of a git project, and the files of any other folder', () => {
  assert.ok(scanner('Gitleaks').args.includes('git'));
  assert.ok(scanner('Gitleaks', folder({ git: false })).args.includes('dir'));
});

void test('a vulnerable package is rated by its worst problem and names the fixed version', () => {
  const { problems } = scanner('OSV-Scanner').read(osvOutput, 1);
  assert.deepEqual(
    problems.map((p) => `${p.severity}: ${p.title}: ${p.detail}`),
    [
      'high: Vulnerable package: lodash 4.17.20: GHSA-1: Command injection. Fixed in 4.17.21',
      'high: Vulnerable package: lodash 4.17.20: GHSA-2: Slow pattern. No fixed version listed',
      'medium: Vulnerable package: unrated 1.0.0: GHSA-3: No summary. No fixed version listed',
    ],
  );
  assert.equal(problems[0]?.page, 'package-lock.json');
});

void test('a project with no package list is left for a person, not called safe', () => {
  const { problems, unchecked } = scanner('OSV-Scanner').read('', 128);
  assert.deepEqual(problems, []);
  assert.equal(unchecked.length, 1);
});

void test('unsafe code is serious only when Semgrep is confident about it', () => {
  assert.deepEqual(titles(scanner('Semgrep'), semgrepOutput), [
    'high: Unsafe code: error high',
    'medium: Unsafe code: error low',
    'medium: Unsafe code: warning high',
    'low: Unsafe code: info high',
  ]);
  const { problems, unchecked } = scanner('Semgrep').read(semgrepOutput, 0);
  assert.equal(problems[0]?.page, 'app/a.js, line 3');
  assert.deepEqual(unchecked, ['Semgrep could not fully read app/broken.js']);
});

void test('site alerts keep their risk; notes and false alarms are dropped', () => {
  assert.deepEqual(titles(scanner('ZAP'), zapOutput), [
    'high: SQL Injection',
    'medium: Missing header',
    'low: Cookie flag',
  ]);
  assert.equal(scanner('ZAP').read(zapOutput, 0).problems[0]?.detail, 'Set the header.');
});

void test('the site scan never fills in or submits forms', () => {
  const args = scanner('ZAP').args.join(' ');
  assert.match(args, /spider\.processform=false/);
  assert.match(args, /spider\.postform=false/);
  assert.match(args, /--autooff/);
});

void test('a site on this computer is reachable from inside Docker on every system', () => {
  assert.ok(siteScanner('http://localhost:4300/', 'linux').args.includes('--network=host'));
  const args = siteScanner('http://localhost:4300/', 'win32').args;
  assert.equal(args[args.indexOf('-t') + 1], 'http://host.docker.internal:4300/');
});

void test('a scanner that fails is reported and never counted as a pass', async () => {
  for (const reply of [
    { exitCode: 127, output: '{"results":[]}' },
    { exitCode: 0, output: 'not json' },
    { exitCode: 0, output: '{}' },
  ]) {
    for (const name of ['Gitleaks', 'OSV-Scanner', 'Semgrep', 'ZAP']) {
      const result = await checkSecurity([scanner(name)], 'app', quiet, () =>
        Promise.resolve(reply),
      );
      assert.deepEqual(result.failed, [name], `${name} ${JSON.stringify(reply)}`);
      assert.notEqual(decide(result), 'GO');
    }
  }
});

void test('one failed scanner does not lose what the others found', async () => {
  const result = await checkSecurity(
    [scanner('Gitleaks'), scanner('ZAP')],
    'app',
    quiet,
    ({ name }) =>
      name === 'ZAP'
        ? Promise.reject(new Error('no network'))
        : Promise.resolve({ exitCode: 0, output: gitleaksOutput }),
  );
  assert.equal(result.findings.length, 1);
  assert.deepEqual(result.failed, ['ZAP']);
  assert.match(renderReport(result), /ZAP did not finish: no network/);
});

void test('a clean result is GO, and the report escapes text from the scanned app', async () => {
  const clean = await checkSecurity([scanner('Gitleaks')], '<b>app</b>', quiet, () =>
    Promise.resolve({ exitCode: 0, output: '[]' }),
  );
  assert.equal(decide(clean), 'GO');
  assert.ok(!renderReport(clean).includes('<b>app</b>'));
});
