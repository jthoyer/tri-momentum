'use strict';
// v2 schedule home screen (v2/index.html), driven in a real browser.
//
// Serves the shipped v2/index.html over http. The Apps Script call is answered
// by Playwright's router with synthetic events, and the clock is fixed to
// Sunday 6 December 2026, 15:25 in Sydney. No test hook lives in the page.

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');
const { ROOT, chromiumPath } = require('./lib/app');

const PAGE = path.join(ROOT, 'v2', 'index.html');
const SCRIPT = /script\.google\.com\/macros\/.*\/exec/;

const EVENTS = [
  { title: 'Bike tune-up day', allDay: true, start: '2026-12-06', end: '2026-12-07' },
  { title: 'REHAB: easy walk', allDay: false, start: '2026-12-06T05:45', end: '2026-12-06T07:30' },
  { title: 'Mobility & Rehab', allDay: false, start: '2026-12-06T08:00', end: '2026-12-06T08:25' },
  { title: 'Swim: GYM', allDay: false, start: '2026-12-06T17:00', end: '2026-12-06T17:25' },
  { title: 'Swim: Long swim', allDay: false, start: '2026-12-07T05:30', end: '2026-12-07T06:30' },
  { title: 'REHAB BIKE: easy spin', allDay: false, start: '2026-12-07T12:00', end: '2026-12-07T13:00' },
  { title: 'RUN: <b>10km</b>', allDay: false, start: '2026-12-08T12:00', end: '2026-12-08T13:20' },
];

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const rel = req.url.split('?')[0];
      if (rel === '/v2/' || rel === '/v2/index.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(fs.readFileSync(PAGE));
        return;
      }
      res.writeHead(404);
      res.end();
    });
    server.listen(0, '127.0.0.1', () =>
      resolve({
        url: 'http://127.0.0.1:' + server.address().port + '/v2/',
        close: () => new Promise((r) => server.close(r)),
      })
    );
  });
}

describe('v2 schedule', { concurrency: false }, () => {
  let server, browser;
  before(async () => {
    server = await serve();
    browser = await chromium.launch({ executablePath: chromiumPath() });
  });
  after(async () => {
    await browser.close();
    await server.close();
  });

  // reply: a function (route) => void for the Apps Script request.
  async function open(reply, { width = 390 } = {}) {
    const ctx = await browser.newContext({
      viewport: { width, height: 844 },
      timezoneId: 'Australia/Sydney',
      reducedMotion: 'reduce',
    });
    const page = await ctx.newPage();
    const errors = [];
    const requests = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.clock.setFixedTime(new Date('2026-12-06T15:25:00+11:00'));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await page.route(SCRIPT, (route) => {
      requests.push(route.request().url());
      return reply(route);
    });
    await page.goto(server.url);
    await page.waitForSelector('main[aria-busy="false"]');
    return { ctx, page, errors, requests };
  }
  const ok = (events) => (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, events }) });

  test('asks the script for the Movement calendar, two weeks from today', async () => {
    const { ctx, page, errors, requests } = await open(ok(EVENTS));
    await page.waitForSelector('.row');
    assert.match(requests[0], /movement=1&from=2026-12-06&to=2026-12-19/);
    assert.strictEqual(await page.textContent('#month'), 'December');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  test('renders today as a timeline with a now line in the right place', async () => {
    const { ctx, page } = await open(ok(EVENTS));
    await page.waitForSelector('.row');
    const today = page.locator('[data-today]');
    assert.match(await today.locator('h2').textContent(), /^Today/);
    assert.match(await today.locator('.allday').textContent(), /All day\s*Bike tune-up day/);
    const items = await today.locator('.rows > li').evaluateAll((els) =>
      els.map((el) => (el.classList.contains('now') ? 'NOW ' + el.getAttribute('aria-label') : el.querySelector('.time').firstChild.textContent + (el.classList.contains('past') ? ' past' : '')))
    );
    assert.deepStrictEqual(items, ['05:45 past', '08:00 past', 'NOW Now, 15:25', '17:00']);
    assert.match(await today.locator('.day-total').textContent(), /2h35 planned/);
    await ctx.close();
  });

  test('colours each session by the first discipline word in its title', async () => {
    const { ctx, page } = await open(ok(EVENTS));
    await page.waitForSelector('.row');
    const map = await page.locator('.row').evaluateAll((els) =>
      els.map((el) => [el.querySelector('.card-title').textContent, el.style.getPropertyValue('--c')])
    );
    const byTitle = Object.fromEntries(map);
    assert.strictEqual(byTitle['REHAB: easy walk'], 'var(--brick)');
    assert.strictEqual(byTitle['Swim: GYM'], 'var(--swim)');
    assert.strictEqual(byTitle['REHAB BIKE: easy spin'], 'var(--brick)');
    assert.strictEqual(byTitle['RUN: <b>10km</b>'], 'var(--run)');
    await ctx.close();
  });

  test('prints titles as text, never markup', async () => {
    const { ctx, page } = await open(ok(EVENTS));
    await page.waitForSelector('.row');
    assert.strictEqual(await page.locator('.card-title b').count(), 0);
    await ctx.close();
  });

  test('skips empty days but keeps today', async () => {
    const { ctx, page } = await open(ok([{ title: 'Swim', allDay: false, start: '2026-12-09T05:30', end: '2026-12-09T06:30' }]));
    await page.waitForSelector('.row');
    const heads = await page.locator('.day h2').allTextContents();
    assert.deepStrictEqual(heads.map((h) => h.replace(/,.*/, '')), ['Today', 'Wednesday']);
    assert.match(await page.locator('[data-today] .nothing').textContent(), /Nothing planned today/);
    await ctx.close();
  });

  test('says when the calendar is not connected yet', async () => {
    const { ctx, page } = await open((route) =>
      route.fulfill({ status: 200, contentType: 'text/plain', body: 'TRI Momentum training log endpoint is live.' })
    );
    assert.match(await page.locator('main').textContent(), /isn’t connected yet/);
    await ctx.close();
  });

  test('falls back to the saved copy when the network fails', async () => {
    const { ctx, page } = await open(ok(EVENTS));
    await page.waitForSelector('.row');
    await page.unroute(SCRIPT);
    await page.route(SCRIPT, (r) => r.abort());
    await page.reload();
    await page.waitForSelector('main[aria-busy="false"] .notice');
    await page.waitForFunction(() => /Couldn’t reach your calendar/.test(document.querySelector('main').textContent));
    assert.ok((await page.locator('.row').count()) > 0, 'saved sessions still show');
    await ctx.close();
  });

  test('Show the next two weeks widens the range', async () => {
    const { ctx, page, requests } = await open(ok(EVENTS));
    await page.waitForSelector('#more');
    await page.click('#more');
    await page.waitForFunction(() => document.querySelector('main').getAttribute('aria-busy') === 'false');
    await page.waitForTimeout(200);
    assert.match(requests[requests.length - 1], /from=2026-12-06&to=2027-01-02/);
    await ctx.close();
  });

  test('fits a 320px screen and keeps 44px targets', async () => {
    const { ctx, page } = await open(ok(EVENTS), { width: 320 });
    await page.waitForSelector('.row');
    assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    for (const sel of ['#today-btn', '#more']) {
      const box = await page.locator(sel).boundingBox();
      assert.ok(box.height >= 44 && box.width >= 44, sel + ' is at least 44px');
    }
    await ctx.close();
  });
});
