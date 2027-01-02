import { decide } from '../site-check/findings';
import { escapeHtml, findingHtml, list, renderPage } from '../site-check/report';
import type { SecurityResult } from './checkSecurity';

export function renderReport(result: SecurityResult): string {
  const { target, startedAt, seconds, scanners, findings, unchecked } = result;
  const when = startedAt.toISOString().slice(0, 16).replace('T', ' ');

  return renderPage(
    `Security check: ${target}`,
    decide(result),
    `${when} UTC. ${scanners.length} ${scanners.length === 1 ? 'scanner' : 'scanners'} run in ${Math.round(seconds)} seconds.`,
    `<h2>Problems (${findings.length})</h2>
${findings.map(findingHtml).join('\n') || '<p>None found.</p>'}

<h2>Needs a person (${unchecked.length})</h2>
${unchecked.length > 0 ? list(unchecked, 50) : '<p>Nothing was left undecided.</p>'}

<h2>What was run</h2>
<ul>${scanners.map((s) => `<li>${escapeHtml(s.name)}: ${escapeHtml(s.looksFor)}</li>`).join('')}</ul>

<h2>What this did not check</h2>
<ul>
<li>Whether one user can see or change another user's data. Scanners miss this, so test it yourself.</li>
<li>Pages that need a sign-in, and anything behind a form.</li>
<li>Settings in other services, such as Supabase row level security.</li>
<li>Files that are not committed yet, when looking for passwords and keys in a git project.</li>
</ul>`,
  );
}
