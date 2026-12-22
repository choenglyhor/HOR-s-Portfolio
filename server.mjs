import http from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { appendFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('./public/', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
};

// Only known public files enter the static map. Submissions are never served.
function buildAssets(origin) {
  const assets = new Map();
  function add(path, data, type) {
    const headers = {
      'Content-Type': type,
      'Cache-Control': type.startsWith('text/html') ? 'no-cache' : 'public, max-age=3600, must-revalidate',
      ETag: 'W/"' + createHash('sha256').update(data).digest('hex').slice(0, 24) + '"',
      Vary: 'Accept-Encoding',
    };
    const file = { headers, data };
    if (/^text|svg|xml/.test(type) && data.length > 800) {
      file.br = brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } });
      file.gzip = gzipSync(data);
    }
    assets.set(path, file);
  }
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    const type = types[extname(entry.name)];
    if (!entry.isFile() || !type) continue;
    const fullPath = resolve(entry.parentPath, entry.name);
    const path = '/' + fullPath.slice(root.length).split(sep).join('/');
    let file = readFileSync(fullPath);
    if (path === '/index.html' && origin) {
      file = Buffer.from(
        file
          .toString()
          .replace(
            '<!-- deployment metadata -->',
            '<link rel="canonical" href="' +
              origin +
              '/">\n  <meta property="og:url" content="' +
              origin +
              '/">',
          )
          .replace('content="/assets/portfolio.jpg"', 'content="' + origin + '/assets/portfolio.jpg"'),
      );
    }
    add(path, file, type);
  }
  const robots =
    'User-agent: *\nAllow: /\nDisallow: /api/\n' + (origin ? 'Sitemap: ' + origin + '/sitemap.xml\n' : '');
  add('/robots.txt', Buffer.from(robots), 'text/plain; charset=utf-8');
  if (origin) {
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
      origin +
      '/</loc></url></urlset>';
    add('/sitemap.xml', Buffer.from(xml), 'application/xml');
  }
  return assets;
}

function serveAsset(req, res, path, assets) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
  if (!path.endsWith('/') && assets.has(path + '/index.html')) {
    return res.writeHead(308, { Location: path + '/' }).end();
  }
  const file = assets.get(path.endsWith('/') ? path + 'index.html' : path);
  if (!file) return res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Page not found.');
  if (req.headers['if-none-match'] === file.headers.ETag) return res.writeHead(304, file.headers).end();
  const accepted = (req.headers['accept-encoding'] || '').split(',').map((s) => s.trim());
  const encoding = ['br', 'gzip'].find((e) => file[e] && accepted.includes(e));
  if (encoding) res.setHeader('Content-Encoding', encoding);
  const body = encoding ? file[encoding] : file.data;
  res.writeHead(200, { ...file.headers, 'Content-Length': body.length });
  res.end(req.method === 'HEAD' ? undefined : body);
}

async function notify(entry, config) {
  if (!config.RESEND_API_KEY || !config.CONTACT_FROM || !config.CONTACT_TO) return;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + config.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: config.CONTACT_FROM,
      to: [config.CONTACT_TO],
      reply_to: entry.email,
      subject: 'New portfolio inquiry',
      text: entry.name + ' <' + entry.email + '>\n\n' + entry.message,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Mail provider rejected notification');
}

function contactHandler(config) {
  const directory = resolve(config.CONTACT_DIR || 'data');
  if ((directory + sep).startsWith(root)) throw new Error('CONTACT_DIR must be outside public/');
  const attempts = new Map();
  const cooldown = 600000;
  return async function contact(req, res) {
    const type = req.headers['content-type']?.split(';')[0].trim();
    const regularForm = type === 'application/x-www-form-urlencoded';
    res.setHeader('Cache-Control', 'no-store');
    function reply(status, message) {
      if (regularForm) {
        const title = status === 201 ? 'Message received' : 'Unable to send';
        const text = message || 'Thank you! Your message was received.';
        return res
          .writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(
            '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
              title +
              ' | LYHOR CHOENG</title><link rel="stylesheet" href="/styles.css?v=2"><main class="section wrap"><h1 class="reply">' +
              title +
              '</h1><p>' +
              text +
              '</p><a class="demo" href="/#contact">Return to portfolio</a></main></html>',
          );
      }
      res
        .writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
        .end(JSON.stringify(message ? { ok: false, error: message } : { ok: true }));
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return reply(405, 'Use the contact form to send a message.');
    }
    if (req.headers['sec-fetch-site'] === 'cross-site')
      return reply(403, 'Please send your message from this website.');
    if (type !== 'application/json' && !regularForm) return reply(415, 'Unsupported form format.');

    const ip = req.socket.remoteAddress;
    const time = Date.now();
    for (const [key, value] of attempts) if (time >= value.until) attempts.delete(key);
    if (!attempts.has(ip)) attempts.set(ip, { until: time + cooldown, count: 0 });
    if (++attempts.get(ip).count > 10) {
      res.setHeader('Retry-After', Math.ceil((attempts.get(ip).until - time) / 1000));
      return reply(429, 'Too many messages. Please try again in ten minutes.');
    }
    let length = 0;
    const chunks = [];
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 65536) return reply(413, 'Please shorten your message.');
      chunks.push(chunk);
    }
    let data;
    try {
      const text = Buffer.concat(chunks).toString('utf8');
      data = regularForm ? Object.fromEntries(new URLSearchParams(text)) : JSON.parse(text);
    } catch {
      return reply(400, 'Check your message and try again.');
    }
    const get = (key) => (typeof data?.[key] === 'string' ? data[key].trim() : '');
    const name = get('name'),
      email = get('email'),
      message = get('message');
    if (get('website')) return reply(400, 'Please leave the website field blank.');
    if (!name || name.length > 80 || /[\x00-\x1f]/.test(name)) return reply(422, 'Please enter your name.');
    if (email.length > 254 || !/^[^\s@<>\x00-\x1f]+@[^\s@<>\x00-\x1f]+\.[^\s@<>\x00-\x1f]+$/.test(email))
      return reply(422, 'Please enter a valid email address.');
    if (!message || message.length > 4000) return reply(422, 'Write a message of up to 4,000 characters.');
    const entry = { date: new Date().toISOString(), name, email, message };
    try {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await appendFile(resolve(directory, 'inbox.jsonl'), JSON.stringify(entry) + '\n', {
        mode: 0o600,
        flush: true,
      });
    } catch {
      console.error('Contact inbox write failed. Check storage permissions and free space.');
      return reply(503, 'Your message couldn’t be saved. Please try again later.');
    }
    reply(201);
    notify(entry, config).catch(() =>
      console.error('Notification failed. The inquiry is saved in the inbox.'),
    );
  };
}

export function createServer(config = process.env) {
  const origin = config.SITE_URL ? new URL(config.SITE_URL).origin : '';
  if (origin && !/^https?:\/\//.test(origin)) throw new Error('SITE_URL must be an HTTP(S) URL');
  const assets = buildAssets(origin);
  const contact = contactHandler(config);
  return http.createServer({ requestTimeout: 20000 }, async (req, res) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'",
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(),microphone=(),geolocation=()');
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      if (path === '/api/contact') return await contact(req, res);
      serveAsset(req, res, path, assets);
    } catch {
      if (!res.headersSent) res.writeHead(400);
      res.end();
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST || '0.0.0.0';
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, host, () =>
    console.log('Serving LYHOR CHOENG’s portfolio on ' + host + ':' + port),
  );
}
