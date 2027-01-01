import AxeBuilder from '@axe-core/playwright';
import type { Browser, Page } from '@playwright/test';
import type { PageVisit, Problem, Severity } from './findings';

const desktop = { width: 1280, height: 800 };
const phone = { width: 375, height: 760 };

const accessibilitySeverity: Record<string, Severity> = { critical: 'high', serious: 'medium' };

export interface Inspection {
  visit: PageVisit;
  problems: Problem[];
  links: string[];
  /** Set when the tool itself could not finish, which is not the site's fault. */
  unfinished?: string;
}

/** Opens one page at desktop and phone size. It looks and scrolls, and never clicks or types. */
export async function inspectPage(browser: Browser, url: string): Promise<Inspection> {
  const visit: PageVisit = { url, title: '' };
  const problems: Problem[] = [];
  const report = (severity: Severity, title: string, detail: string, screenshot?: string) =>
    problems.push({ severity, title, detail, page: url, screenshot });

  const context = await browser.newContext({ viewport: desktop, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    page.on('pageerror', (error) =>
      report('medium', 'The page has a script error', error.message.slice(0, 300)),
    );
    page.on('response', (response) => {
      const isOwn = new URL(response.url()).origin === new URL(url).origin;
      const isPageItself = response.request().isNavigationRequest();
      if (isOwn && !isPageItself && response.status() >= 400) {
        const what = response.request().resourceType();
        report(
          'medium',
          `A file failed to load: ${what}`,
          `${response.url()} (${response.status()})`,
        );
      }
    });

    const response = await page.goto(url, { timeout: 30_000 }).catch(() => null);
    if (!response?.ok()) {
      report(
        'high',
        'The page does not open',
        response ? `error ${response.status()}` : 'no answer',
      );
      return { visit, problems, links: [] };
    }
    await settle(page);
    visit.title = await page.title();
    visit.desktop = await capture(page);

    if (!visit.title.trim()) {
      report('medium', 'The page has no title', 'Browser tabs and search results show the title.');
    }
    for (const src of await findBrokenImages(page)) {
      report(
        'medium',
        'An image does not show',
        src,
        await captureElement(page, `img[src="${src}"]`),
      );
    }
    for (const id of await findDeadSectionLinks(page)) {
      report('low', 'A link jumps to a section that does not exist', `#${id}`);
    }
    await checkAccessibility(page, report);
    const links = await page.$$eval('a[href]', (anchors) =>
      anchors.map((a) => (a as HTMLAnchorElement).href).filter((href) => /^https?:/.test(href)),
    );

    await page.setViewportSize(phone);
    await settle(page);
    visit.phone = await capture(page);
    const overflow = await findSidewaysScroll(page);
    if (overflow) {
      const text = `${overflow.pixels} pixels too wide. Widest part: ${overflow.widest}`;
      report('medium', 'The page is too wide for a phone', text, visit.phone);
    }
    return { visit, problems, links };
  } catch (error) {
    const reason = error instanceof Error ? error.message.split('\n')[0] : String(error);
    return { visit, problems, links: [], unfinished: reason };
  } finally {
    await context.close();
  }
}

/** Waits for loading to finish, then scrolls through so that lazy content appears. */
async function settle(page: Page) {
  // Some pages never go quiet, for example with a live feed. Carry on after five seconds.
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => undefined);
  // At most 30 screens, so that a page with endless scrolling still finishes.
  for (let screen = 0; screen < 30; screen++) {
    const reachedEnd = await page.evaluate((index) => {
      window.scrollTo({ top: index * window.innerHeight, behavior: 'instant' });
      return window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
    }, screen);
    await page.waitForTimeout(100);
    if (reachedEnd) break;
  }
  await page.waitForTimeout(700);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(300);
}

function findBrokenImages(page: Page) {
  return page.$$eval('img[src]', (images) =>
    (images as HTMLImageElement[])
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.getAttribute('src') ?? ''),
  );
}

function findDeadSectionLinks(page: Page) {
  return page.$$eval('a[href^="#"]', (anchors) =>
    anchors
      .map((a) => decodeURIComponent(a.getAttribute('href')?.slice(1) ?? ''))
      // "#" and "#top" always work, and "#/path" is how some apps name their pages.
      .filter((id) => id && id !== 'top' && !/^[/!]/.test(id))
      .filter((id) => !document.getElementById(id) && !document.getElementsByName(id).length),
  );
}

function findSidewaysScroll(page: Page) {
  return page.evaluate(() => {
    // Try it, because a page can be wider than the screen and still hide the excess.
    window.scrollTo({ left: 10_000, behavior: 'instant' });
    const pixels = Math.round(window.scrollX);
    window.scrollTo({ left: 0, behavior: 'instant' });
    if (pixels < 2) return undefined;

    const [widest] = [...document.body.querySelectorAll('*')]
      .map((element) => ({ element, right: element.getBoundingClientRect().right }))
      .sort((a, b) => b.right - a.right);
    return { pixels, widest: widest?.element.outerHTML.slice(0, 120) ?? 'unknown' };
  });
}

async function checkAccessibility(
  page: Page,
  report: (severity: Severity, title: string, detail: string, screenshot?: string) => void,
) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  for (const { impact, help, nodes } of violations) {
    const severity = accessibilitySeverity[impact ?? ''] ?? 'low';
    const selector = nodes[0]?.target.length === 1 ? String(nodes[0].target[0]) : undefined;
    const screenshot = selector ? await captureElement(page, selector) : undefined;
    for (const node of nodes) {
      report(severity, `Accessibility: ${help}`, node.html.slice(0, 200), screenshot);
    }
  }
}

async function capture(page: Page) {
  const image = await page.screenshot({ type: 'jpeg', quality: 60 });
  return image.toString('base64');
}

/** The element with an outline around it, and some of the page for context. */
async function captureElement(page: Page, selector: string) {
  try {
    const element = page.locator(selector).first();
    await element.scrollIntoViewIfNeeded({ timeout: 2_000 });
    await element.evaluate((node) => {
      (node as HTMLElement).style.outline = '3px solid #c8102e';
    });
    const image = await capture(page);
    await element.evaluate((node) => {
      (node as HTMLElement).style.outline = '';
    });
    return image;
  } catch {
    // A hidden element cannot be photographed. The finding still says where it is.
    return undefined;
  }
}
