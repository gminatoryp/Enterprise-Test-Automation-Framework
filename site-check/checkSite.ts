import { chromium, type APIRequestContext, type Page } from '@playwright/test';
import { groupProblems, type PageVisit, type Problem, type SiteResult } from './findings';
import { inspectPage } from './inspectPage';
import { checkLink, isSafeToOpen, pageAddress, type LinkStatus } from './links';

const maxLinks = 300;
const linksAtOnce = 5;

/** Visits pages one at a time, starting at startUrl and following links on the same site. */
export async function checkSite(
  startUrl: string,
  maxPages: number,
  log: (message: string) => void = () => undefined,
): Promise<SiteResult> {
  const startedAt = new Date();
  const pages: PageVisit[] = [];
  const problems: Problem[] = [];
  const unchecked: string[] = [];
  const browser = await chromium.launch();

  try {
    const context = await browser.newContext();

    // The address may redirect, for example to www. The site is wherever it ends up.
    const firstPage = await context.newPage();
    await firstPage.goto(startUrl, { timeout: 30_000 });
    const start = pageAddress(firstPage.url());
    const { origin } = new URL(start);
    const icon = await findMissingIcon(context.request, firstPage);
    if (icon) problems.push(icon);
    await firstPage.close();

    const queue = [start];
    const seen = new Set(queue);
    let linksChecked = 0;

    while (queue.length > 0 && pages.length < maxPages) {
      const url = queue.shift()!;
      log(`Page ${pages.length + 1}: ${url}`);
      const { visit, problems: pageProblems, links, unfinished } = await inspectPage(browser, url);
      pages.push(visit);
      problems.push(...pageProblems);
      if (unfinished) unchecked.push(`The tool could not finish ${url}: ${unfinished}`);

      const newLinks = [...new Set(links.map(pageAddress))].filter(
        (link) => !seen.has(link) && isSafeToOpen(link),
      );
      for (const link of newLinks) seen.add(link);

      const toCheck = newLinks.slice(0, maxLinks - linksChecked);
      linksChecked += toCheck.length;
      if (toCheck.length < newLinks.length) {
        unchecked.push(`${newLinks.length - toCheck.length} links on ${url}: link limit reached`);
      }

      for (const { link, status } of await checkLinks(context.request, toCheck)) {
        const isOwn = new URL(link).origin === origin;
        if (status.kind === 'ok') {
          if (isOwn && status.isPage) queue.push(link);
        } else if (status.kind === 'unknown') {
          unchecked.push(`Open this link yourself: ${link} (${status.reason})`);
        } else {
          problems.push({
            severity: isOwn ? 'high' : 'medium',
            title: isOwn
              ? 'A link leads to a broken page on this site'
              : 'A link to another site is broken',
            detail: `${link} (${status.reason})`,
            page: url,
          });
        }
      }
    }
    if (queue.length > 0) {
      unchecked.push(`${queue.length} more pages: page limit of ${maxPages} reached`);
    }

    return {
      startUrl: start,
      startedAt,
      seconds: (Date.now() - startedAt.getTime()) / 1000,
      pages,
      linksChecked,
      findings: groupProblems(problems),
      unchecked,
    };
  } finally {
    await browser.close();
  }
}

/** A few at a time, to be a considerate visitor. */
async function checkLinks(request: APIRequestContext, links: string[]) {
  const results: { link: string; status: LinkStatus }[] = [];
  for (let i = 0; i < links.length; i += linksAtOnce) {
    const batch = links.slice(i, i + linksAtOnce);
    results.push(
      ...(await Promise.all(
        batch.map(async (link) => ({ link, status: await checkLink(request, link) })),
      )),
    );
  }
  return results;
}

async function findMissingIcon(
  request: APIRequestContext,
  page: Page,
): Promise<Problem | undefined> {
  const iconLink = page.locator('link[rel~="icon"]').first();
  const href = (await iconLink.count()) > 0 ? await iconLink.getAttribute('href') : null;
  const address = new URL(href ?? '/favicon.ico', page.url());
  // An icon written directly into the page needs no download.
  if (address.protocol === 'data:') return undefined;
  const status = await checkLink(request, address.href);
  if (status.kind !== 'broken') return undefined;
  return {
    severity: 'low',
    title: 'The browser tab icon is missing',
    detail: `${address.href} (${status.reason})`,
    page: pageAddress(page.url()),
  };
}
