import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { decide, severities } from '../site-check/findings';
import { checkSecurity } from './checkSecurity';
import { isDockerRunning } from './docker';
import { renderReport } from './report';
import { codeScanners, siteScanner } from './scanners';

const usage = `Usage: npm run check:security -- [--code <project folder>] [--site <web address>]
Example: npm run check:security -- --code ../my-app --site https://example.com
Give at least one. Only check apps you own or have permission to test.`;

function readArguments() {
  try {
    const { values } = parseArgs({
      options: { code: { type: 'string' }, site: { type: 'string' } },
    });
    const code = values.code ? resolve(values.code) : undefined;
    const site = values.site ? new URL(values.site) : undefined;
    if (!code && !site) return undefined;
    if (code && !statSync(code).isDirectory()) return undefined;
    if (site && !/^https?:$/.test(site.protocol)) return undefined;
    return { code, site };
  } catch {
    return undefined;
  }
}

async function main() {
  const options = readArguments();
  if (!options) {
    console.error(usage);
    process.exitCode = 2;
    return;
  }
  if (!(await isDockerRunning())) {
    console.error('Docker is not running. Install or start Docker Desktop, then try again.');
    process.exitCode = 2;
    return;
  }

  const { code, site } = options;
  const names = [code && basename(code), site?.host].filter((name) => name !== undefined);
  const scanners = [...(code ? codeScanners(code) : []), ...(site ? [siteScanner(site.href)] : [])];
  console.log(`Running ${scanners.map((s) => s.name).join(', ')}.`);
  console.log('The first run downloads the scanners (several GB), so it can take a while.');

  const result = await checkSecurity(scanners, names.join(' and '), console.log);
  const decision = decide(result);
  const folder = `reports/security-check/${names.join('-').replace(/[^\w.-]/g, '-')}`;
  mkdirSync(folder, { recursive: true });
  writeFileSync(`${folder}/report.html`, renderReport(result));

  console.log(`\n${decision}`);
  for (const severity of severities) {
    for (const finding of result.findings.filter((f) => f.severity === severity)) {
      console.log(`  ${severity.padEnd(6)} ${finding.title} (${finding.pages.length})`);
    }
  }
  for (const item of result.unchecked) console.log(`  check  ${item}`);
  console.log(`\nReport: ${folder}/report.html`);

  // Lets a pipeline stop a release, and stops it from passing when a scanner broke.
  if (decision === 'NO-GO') process.exitCode = 1;
  else if (result.failed.length > 0) process.exitCode = 2;
}

main().catch((error: unknown) => {
  console.error(
    `The check could not run: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 2;
});
