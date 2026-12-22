import { chromium } from 'playwright-core';
import axe from 'axe-core';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { createServer } from '../server.mjs';

const inbox = await mkdtemp('.browser-inbox-');
const server = createServer({ CONTACT_DIR: inbox });
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = 'http://127.0.0.1:' + server.address().port;
const errors = [];
let browser;

async function audit(page, label) {
  await page.evaluate(axe.source);
  const result = await page.evaluate(async () => {
    const audit = await window.axe.run({
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return audit.violations.map((v) => [v.id, v.nodes.slice(0, 4).map((n) => [n.target, n.failureSummary])]);
  });
  if (result.length) errors.push([label, result]);
  else console.log('Accessibility scan passed', label);
}

async function checkSize(page, width) {
  await page.setViewportSize({ width, height: 850 });
  await page.evaluate(() => document.fonts.ready);
  const size = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    clippedTable: [...document.querySelectorAll('.table-area')].some(
      (el) => el.scrollWidth > el.clientWidth + 1,
    ),
    broken: [...document.images].filter((el) => el.complete && !el.naturalWidth).map((el) => el.src),
  }));
  if (size.page > width || size.clippedTable || size.broken.length) errors.push([page.url(), width, size]);
}
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/chromium' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('/api/contact')) errors.push([r.url(), r.status()]);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('422')) errors.push(msg.text());
  });
  const click = (selector) => page.locator(selector).first().click();

  for (const path of ['/', '/projects/store/', '/projects/payroll/']) {
    await page.goto(base + path);
    for (const width of [
      320, 360, 390, 412, 640, 740, 741, 768, 881, 901, 981, 1024, 1151, 1280, 1440, 1920,
    ]) {
      await checkSize(page, width);
      if (width === 390 || width === 1440) await audit(page, path + ' ' + width);
    }
    await page.evaluate(() =>
      Promise.all(
        [...document.images].map((img) => {
          img.loading = 'eager';
          return img.decode();
        }),
      ),
    );
    await checkSize(page, 1440);
  }
  console.log('Checked 3 pages at 16 viewport widths.');
  if (errors.length) console.log('Scan findings', JSON.stringify(errors, null, 2));

  await page.goto(base);
  assert.equal(await page.locator('h1').innerText(), 'LYHOR CHOENG');
  const noTarget = await page.evaluate(() =>
    [...document.links]
      .filter((link) => link.hash && !document.getElementById(link.hash.slice(1)))
      .map((a) => a.href),
  );
  assert.deepEqual(noTarget, []);
  const links = await page.evaluate(() => [
    ...new Set([...document.links].map((el) => el.href.split('#')[0])),
  ]);
  for (const href of links) assert.ok((await fetch(href)).ok, href);
  const [cv] = await Promise.all([page.waitForEvent('download'), click('[download]')]);
  assert.equal(cv.suggestedFilename(), 'LYHOR-CHOENG-CV.pdf');
  for (const id of ['skills', 'projects', 'about', 'experience', 'testimonials', 'home']) {
    await click('nav [href="#' + id + '"]');
    await page.waitForFunction((id) => document.querySelector('nav [aria-current]')?.hash === '#' + id, id);
    const box = await page.locator('#' + id).boundingBox();
    assert.ok(box.y >= 75 && box.y < 200, 'navigation to ' + id);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await click('.menu');
  assert.ok(await page.locator('nav').isVisible());
  await audit(page, 'open nav');
  await page.keyboard.press('Escape');
  assert.ok(!(await page.locator('nav').isVisible()));
  assert.equal(await page.evaluate(() => document.activeElement.className), 'menu');
  await click('.menu');
  await click('nav [href="#testimonials"]');
  assert.ok(!(await page.locator('nav').isVisible()));
  await click('[data-step="1"]');
  assert.match(await page.locator('figure:visible').innerText(), /Payroll coordinator/);
  await click('[data-step="-1"]');
  assert.match(await page.locator('figure:visible').innerText(), /Storefront tester/);
  await click('.dark');
  await page.fill('[name=name]', 'Browser Tester');
  await page.fill('[name=email]', 'hello@example.org');
  await page.fill('textarea', '   ');
  await click('[type=submit]');
  await page.waitForSelector('#form-status.error');
  assert.equal(await page.inputValue('[name=name]'), 'Browser Tester');
  await page.fill('textarea', 'Hello from the test suite.');
  await click('[type=submit]');
  await page.getByText('Thank you! Your message was received.').waitFor();
  assert.equal(await page.inputValue('textarea'), '');
  assert.equal(
    JSON.parse(await readFile(join(inbox, 'inbox.jsonl'), 'utf8')).message,
    'Hello from the test suite.',
  );
  console.log('Navigation, mobile menu, testimonial controls, PDF, contact validation and storage passed.');

  await click('footer a');
  await click('.cta .primary');
  await click('.store');
  await click('button[data-category="Lighting"]');
  assert.equal(await page.locator('article').count(), 3);
  await click('[data-add="brass"]');
  await audit(page, 'shopping bag');
  await click('dialog [data-add="brass"]');
  assert.match(await page.innerText('.total'), /370/);
  await page.keyboard.press('Escape');
  await page.reload();
  await click('#open-bag');
  assert.equal(await page.innerText('#count'), '2');
  await click('[data-remove="brass"]');
  assert.match(await page.innerText('.total'), /185/);
  await click('#checkout');
  assert.match(await page.innerText('.total'), /No order was placed/);
  assert.equal(await page.innerText('#count'), '0');
  await click('.continue');
  await click('.demo-bar a');
  await click('.payroll');
  await page.fill('[type=search]', 'ali');
  assert.equal(await page.locator('tbody tr').count(), 1);
  await click('[data-id="0"]');
  await audit(page, 'pay editor');
  await page.fill('[name=deduction]', '9000');
  assert.ok(!(await page.locator('form').evaluate((el) => el.checkValidity())));
  await page.fill('[name=deduction]', '800');
  await page.fill('[name=bonus]', '500.50');
  await click('form .action');
  assert.equal(await page.innerText('td strong'), '$6,100.50');
  assert.equal(await page.innerText('#net'), '$59,850.50');
  await page.selectOption('#month', '5');
  assert.notEqual(await page.innerText('#net'), '$59,850.50');
  await page.selectOption('#month', '11');
  const [csv] = await Promise.all([page.waitForEvent('download'), click('#export')]);
  const rows = (await readFile(await csv.path(), 'utf8')).split('\r\n');
  assert.equal(rows.length, 13);
  assert.match(rows[1], /Ali Patel,Engineering,6400.00,500.50,800.00,6100.50/);
  console.log(
    'Category filter, bag persistence, checkout, employee search, validation, calculations and CSV passed.',
  );
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
  await rm(inbox, { recursive: true, force: true });
}
