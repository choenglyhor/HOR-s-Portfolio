import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from '../server.mjs';

const inbox = await mkdtemp('.test-inbox-');
const file = join(inbox, 'inbox.jsonl');
const server = createServer({ CONTACT_DIR: inbox, SITE_URL: 'https://portfolio.example' });
let base;
before(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  server.close();
  await rm(inbox, { recursive: true, force: true });
});
const message = { name: 'Tester', email: 'test@example.org', message: '  A message.\nNext line.  ' };
function send(data, headers = {}) {
  return fetch(base + '/api/contact', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(data),
  });
}

test('page metadata, structured data, share image and sitemap use the public origin', async () => {
  const page = await fetch(base);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /rel="canonical" href="https:\/\/portfolio.example\/"/);
  assert.match(html, /https:\/\/portfolio.example\/assets\/portfolio.jpg/);
  const schema = JSON.parse(html.match(/application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(schema.mainEntity.name, 'LYHOR CHOENG');
  const sitemap = await fetch(base + '/sitemap.xml');
  assert.match(await sitemap.text(), /<loc>https:\/\/portfolio.example\/<\/loc>/);
  const robots = await fetch(base + '/robots.txt');
  assert.match(await robots.text(), /Sitemap: https:\/\/portfolio.example\/sitemap.xml/);
});
test('public assets, PDF and project routes load, support caching and compressed text', async () => {
  for (const path of [
    '/projects/store/',
    '/projects/payroll/',
    '/assets/portfolio.jpg',
    '/lyhor-choeng-cv.pdf',
  ]) {
    const res = await fetch(base + path);
    assert.equal(res.status, 200);
    if (path.endsWith('.pdf'))
      assert.equal(
        Buffer.from(await res.arrayBuffer())
          .subarray(0, 4)
          .toString(),
        '%PDF',
      );
  }
  const css = await fetch(base + '/styles.css', { headers: { 'Accept-Encoding': 'br' } });
  assert.equal(css.headers.get('content-encoding'), 'br');
  assert.ok(css.headers.get('content-security-policy'));
  const cached = await fetch(base + '/styles.css', { headers: { 'If-None-Match': css.headers.get('etag') } });
  assert.equal(cached.status, 304);
  assert.equal((await fetch(base + '/projects/payroll', { redirect: 'manual' })).status, 308);
});
test('invalid requests are rejected and do not create messages', async () => {
  assert.equal((await fetch(base + '/api/contact')).status, 405);
  assert.equal((await send(message, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await send(message, { 'content-type': 'text/plain' })).status, 415);
  for (const change of [
    { name: ' ' },
    { email: 'bad@address' },
    { message: ' ' },
    { message: 'x'.repeat(4001) },
  ]) {
    assert.equal((await send({ ...message, ...change })).status, 422);
  }
  assert.equal((await send({ ...message, website: 'bot' })).status, 400);
  await assert.rejects(stat(file), { code: 'ENOENT' });
});
test('JSON messages are stored privately and escaped to a single line', async () => {
  const response = await send(message);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true });
  const text = await readFile(file, 'utf8');
  assert.equal(text.trim().split('\n').length, 1);
  assert.equal(JSON.parse(text).message, message.message.trim());
  assert.equal((await stat(file)).mode & 0o777, 0o600);
  for (const path of ['/' + file, '/data/inbox.jsonl', '/server.mjs', '/.env']) {
    assert.equal((await fetch(base + path)).status, 404);
  }
});
test('native HTML submissions work without JavaScript', async () => {
  const response = await fetch(base + '/api/contact', { method: 'POST', body: new URLSearchParams(message) });
  assert.equal(response.status, 201);
  assert.match(await response.text(), /Thank you/);
  assert.equal((await readFile(file, 'utf8')).trim().split('\n').length, 2);
});
test('message bursts are limited', async () => {
  let response;
  for (let i = 0; i <= 10; i++) {
    response = await send({});
    if (response.status === 429) break;
  }
  assert.equal(response.status, 429);
  assert.ok(Number(response.headers.get('retry-after')) > 0);
});
test('public inbox directories are prohibited and storage failures are reported', async () => {
  assert.throws(() => createServer({ CONTACT_DIR: 'public/data' }), /outside public/);
  const invalid = createServer({ CONTACT_DIR: file });
  await new Promise((done) => invalid.listen(0, '127.0.0.1', done));
  try {
    const res = await fetch('http://127.0.0.1:' + invalid.address().port + '/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(message),
    });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).ok, false);
  } finally {
    invalid.close();
  }
});
