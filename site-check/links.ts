import type { APIRequestContext } from '@playwright/test';

export type LinkStatus =
  | { kind: 'ok'; isPage: boolean }
  | { kind: 'broken'; reason: string }
  | { kind: 'unknown'; reason: string };

/** Opening one of these could change something, and this tool must only ever look. */
const actionWords =
  /(log|sign)[-_]?(out|off)|delete|remove|unsubscribe|cancel|checkout|add[-_]to[-_]cart/i;

export function isSafeToOpen(url: string): boolean {
  const { protocol, pathname, search } = new URL(url);
  return /^https?:$/.test(protocol) && !actionWords.test(pathname + search);
}

/** Drops the #section, which does not change which page is loaded. */
export function pageAddress(url: string): string {
  const address = new URL(url);
  address.hash = '';
  return address.href;
}

export async function checkLink(request: APIRequestContext, url: string): Promise<LinkStatus> {
  try {
    let response = await request.head(url, { timeout: 10_000 });
    // Some servers do not support HEAD, so confirm any bad answer with a normal request.
    if (!response.ok()) response = await request.get(url, { timeout: 15_000 });

    const status = response.status();
    if (response.ok()) {
      return { kind: 'ok', isPage: /html/.test(response.headers()['content-type'] ?? '') };
    }
    if (status === 404 || status === 410 || status >= 500) {
      return { kind: 'broken', reason: `error ${status}` };
    }
    // Many sites refuse automated visitors (401, 403, 429, 999). That is not a broken link.
    return { kind: 'unknown', reason: `the site answered ${status}` };
  } catch {
    return { kind: 'unknown', reason: 'no answer' };
  }
}
