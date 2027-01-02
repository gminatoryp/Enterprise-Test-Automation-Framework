import { decide, type Decision, type Finding, type Severity, type SiteResult } from './findings';

const decisionText: Record<Decision, string> = {
  GO: 'The checks below found nothing that needs attention.',
  'CONDITIONAL GO':
    'Nothing blocks a release, but some items need an owner or a manual check first.',
  'NO-GO': 'At least one serious problem was found. Fix it before release.',
};

const severityText: Record<Severity, string> = {
  high: 'Serious: fix before release',
  medium: 'Needs an owner',
  low: 'Minor: fix when convenient',
};

/** Page text comes from the site being checked, so it must never be treated as HTML. */
export function escapeHtml(text: string): string {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return text.replace(/[&<>"']/g, (character) => entities[character] ?? character);
}

function image(data: string | undefined, alt: string) {
  return data ? `<img src="data:image/jpeg;base64,${data}" alt="${escapeHtml(alt)}">` : '';
}

export function list(items: string[], limit = 10) {
  const more = items.length > limit ? `<li>and ${items.length - limit} more</li>` : '';
  const shown = items.slice(0, limit).map((item) => `<li>${escapeHtml(item)}</li>`);
  return `<ul>${shown.join('')}${more}</ul>`;
}

export function findingHtml({ severity, title, details, pages, screenshot }: Finding) {
  return `<article class="${severity}">
  <p class="severity">${severityText[severity]}</p>
  <h3>${escapeHtml(title)}</h3>
  <h4>Details</h4><div class="code">${list(details)}</div>
  <h4>Found on</h4>${list(pages)}
  ${image(screenshot, `Screenshot: ${title}`)}
</article>`;
}

/** The page around every report: heading, decision, then whatever the check has to say. */
export function renderPage(heading: string, decision: Decision, summary: string, body: string) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(heading)}</title>
<style>
  body { max-width: 960px; margin: 0 auto; padding: 32px 20px 64px; color: #15181e; background: #fbfbfc;
    font: 16px/1.55 Inter, 'Segoe UI', system-ui, sans-serif; overflow-wrap: anywhere; }
  h1 { margin: 0; font-size: 1.7rem; } h2 { margin: 48px 0 12px; font-size: 1.3rem; }
  h3 { margin: 4px 0 12px; font-size: 1.1rem; } h4 { margin: 12px 0 4px; font-size: .9rem; color: #5b6472; }
  ul { margin: 0; padding-left: 20px; } img { max-width: 100%; border: 1px solid #e5e8ed; border-radius: 6px; }
  .decision { margin: 24px 0; padding: 20px 24px; border: 1px solid #e5e8ed; border-radius: 9px; background: #fff; }
  .decision strong { display: block; font-size: 1.9rem; }
  .GO strong { color: #0b7a4b; } .CONDITIONAL strong { color: #8a5300; } .NO-GO strong { color: #b00d28; }
  article { margin: 16px 0; padding: 20px 24px; border: 1px solid #e5e8ed; border-radius: 9px; background: #fff; }
  article img { margin-top: 16px; }
  .severity { margin: 0; font-size: .9rem; font-weight: 600; }
  .high .severity { color: #b00d28; } .medium .severity { color: #8a5300; } .low .severity { color: #5b6472; }
  .code { font: .85rem/1.5 ui-monospace, Consolas, monospace; }
  .shots { display: grid; grid-template-columns: 3.4fr 1fr; gap: 12px; align-items: start; }
</style>
</head>
<body>
<main>
<h1>${escapeHtml(heading)}</h1>
<p>${escapeHtml(summary)}</p>
<div class="decision ${decision}"><strong>${decision}</strong>${decisionText[decision]}</div>

${body}
</main>
</body>
</html>
`;
}

export function renderReport(result: SiteResult): string {
  const { startUrl, startedAt, seconds, pages, linksChecked, findings, unchecked } = result;
  const when = startedAt.toISOString().slice(0, 16).replace('T', ' ');

  return renderPage(
    `Site check: ${startUrl}`,
    decide(result),
    `${when} UTC. ${pages.length} ${pages.length === 1 ? 'page' : 'pages'} opened at desktop and phone size, ${linksChecked} links checked, in ${Math.round(seconds)} seconds.`,
    `<h2>Problems (${findings.length})</h2>
${findings.map(findingHtml).join('\n') || '<p>None found.</p>'}

<h2>Needs a person (${unchecked.length})</h2>
${unchecked.length > 0 ? list(unchecked, 50) : '<p>Nothing was left undecided.</p>'}

<h2>What this did not check</h2>
<ul>
<li>Whether features work, such as signing in, searching or paying. Those need tests written for this site.</li>
<li>Pages that need a sign-in, and links that could change something, such as "sign out" or "delete".</li>
<li>Most accessibility needs. Automated tools find only some problems, so also try a keyboard and a screen reader.</li>
<li>Speed, security, and browsers other than Chromium.</li>
</ul>

<h2>Pages opened</h2>
${pages
  .map(
    ({ url, title, desktop, phone }) => `<article><h3>${escapeHtml(title || 'No title')}</h3>
<p>${escapeHtml(url)}</p>
<div class="shots">${image(desktop, `${title} on a desktop`)}${image(phone, `${title} on a phone`)}</div></article>`,
  )
  .join('\n')}`,
  );
}
