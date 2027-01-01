import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { checkSite } from './checkSite';
import { decide, severities } from './findings';
import { renderReport } from './report';

const usage = `Usage: npm run check:site -- <web address> [--pages 10]
Example: npm run check:site -- https://example.com
Only check sites you own or have permission to test.`;

function readArguments() {
  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      options: { pages: { type: 'string', default: '10' } },
    });
    const url = new URL(positionals[0] ?? '');
    const maxPages = Number(values.pages);
    const valid = /^https?:$/.test(url.protocol) && Number.isInteger(maxPages) && maxPages > 0;
    return valid && positionals.length === 1 ? { url: url.href, maxPages } : undefined;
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

  const result = await checkSite(options.url, options.maxPages, console.log);
  const decision = decide(result);
  const folder = `reports/site-check/${new URL(result.startUrl).host.replace(':', '-')}`;
  mkdirSync(folder, { recursive: true });
  writeFileSync(`${folder}/report.html`, renderReport(result));

  console.log(`\n${decision}`);
  for (const severity of severities) {
    for (const finding of result.findings.filter((f) => f.severity === severity)) {
      console.log(`  ${severity.padEnd(6)} ${finding.title} (${finding.details.length})`);
    }
  }
  if (result.unchecked.length > 0)
    console.log(`  ${result.unchecked.length} need a person to check`);
  console.log(`\nReport: ${folder}/report.html`);

  // Lets a pipeline stop a release.
  if (decision === 'NO-GO') process.exitCode = 1;
}

main().catch((error: unknown) => {
  const reason = error instanceof Error ? error.message.split('\n')[0] : String(error);
  console.error(`The site could not be checked: ${reason}`);
  process.exitCode = 2;
});
