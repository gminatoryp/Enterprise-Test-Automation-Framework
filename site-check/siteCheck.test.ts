import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { checkSite } from './checkSite';
import { decide, type SiteResult } from './findings';
import { isSafeToOpen } from './links';
import { renderReport } from './report';

const page = (title: string, body: string, head = '') =>
  `<!doctype html><html lang="en"><head><title>${title}</title><meta name="viewport" content="width=device-width">
   ${head}</head><body><main><h1>Test page</h1>${body}</main></body></html>`;

/** A small website with one of every problem the tool claims to find, and a healthy one. */
const sites: Record<string, string> = {
  '/good': page('Good', '<a href="/good/two">Second page</a>', '<link rel="icon" href="data:,">'),
  '/good/two': page('Two', '<p id="a">Text</p><a href="#a">Jump</a>'),

  '/bad': page(
    'Bad <script>alert(1)</script>'.replaceAll('<', '&lt;'),
    `<a href="/missing">Broken link</a> <a href="/bad/wide">Wide</a> <a href="#nowhere">Jump</a>
     <a href="/bad/sign-out">Sign out</a> <img src="/missing.png" alt="Lost">
     <p style="color:#ccc;background:#fff">Hard to read</p>
     <input type="text"> <script>undefinedFunction()</script>`,
  ),
  '/bad/wide': page('', '<div style="width:900px">Too wide</div>'),
};

const requests: string[] = [];
let server: Server;
let good: SiteResult;
let bad: SiteResult;

before(async () => {
  server = createServer((request, response) => {
    requests.push(`${request.method} ${request.url}`);
    const html = sites[request.url ?? ''];
    response.writeHead(html ? 200 : 404, { 'content-type': 'text/html' });
    response.end(html ?? 'Not found');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  [good, bad] = await Promise.all([checkSite(`${origin}/good`, 5), checkSite(`${origin}/bad`, 5)]);
});

after(() => server.close());

void test('a healthy site gets GO with no findings', () => {
  assert.deepEqual(good.findings, []);
  assert.deepEqual(good.unchecked, []);
  assert.equal(good.pages.length, 2);
  assert.equal(decide(good), 'GO');
});

void test('every planted problem is found, with the right severity', () => {
  const found = bad.findings.map((f) => `${f.severity}: ${f.title}`).sort();
  assert.deepEqual(found, [
    'high: A link leads to a broken page on this site',
    'high: Accessibility: Form elements must have labels',
    'low: A link jumps to a section that does not exist',
    'low: The browser tab icon is missing',
    'medium: A file failed to load: image',
    'medium: Accessibility: Documents must have <title> element to aid in navigation',
    'medium: Accessibility: Elements must meet minimum color contrast ratio thresholds',
    'medium: An image does not show',
    'medium: The page has a script error',
    'medium: The page has no title',
    'medium: The page is too wide for a phone',
  ]);
  assert.equal(decide(bad), 'NO-GO');
});

void test('it only reads: no sign-out link is opened and nothing is submitted', () => {
  assert.ok(!requests.some((request) => request.includes('sign-out')));
  assert.ok(requests.every((request) => /^(GET|HEAD) /.test(request)));
  assert.equal(isSafeToOpen('https://example.com/users/delete?id=1'), false);
  assert.equal(isSafeToOpen('https://example.com/about'), true);
});

void test('the page limit is respected and reported', async () => {
  const limited = await checkSite(good.startUrl, 1);
  assert.equal(limited.pages.length, 1);
  assert.match(limited.unchecked.join(), /1 more pages/);
  assert.equal(decide(limited), 'CONDITIONAL GO');
});

void test('text from the checked site cannot run in the report', () => {
  const html = renderReport(bad);
  assert.ok(html.includes('&lt;script&gt;alert(1)'));
  assert.ok(!html.includes('<script'));
});
