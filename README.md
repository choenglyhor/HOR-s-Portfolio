# LYHOR CHOENG’s portfolio

A responsive, single-page portfolio and two interactive project demos. HTML, CSS and browser JavaScript are served by a small Node.js server. There are no production npm dependencies or separate build step.

## Run locally

Use Node.js 24 LTS or Node.js 22.14 and newer. From the folder that contains `package.json`, run

```sh
npm start
```

Visit [the portfolio](http://localhost:3000/), [the furniture store](http://localhost:3000/projects/store/) and [the payroll dashboard](http://localhost:3000/projects/payroll/). The server reads and compresses public assets on startup. Restart it after editing those files.

## Deploy

Use a Node.js host or the included Docker image with one running instance, persistent storage, and HTTPS at the domain root. The form posts to `/api/contact`, so a static file host alone cannot collect submissions.

1. Set `SITE_URL` to the final HTTPS origin, for example `https://portfolio.example`. The server creates the canonical URL, absolute social image URL, sitemap and sitemap entry in robots.txt from it. Without this value, deployment-specific metadata and the sitemap are omitted.
2. Set `CONTACT_DIR` to a writable persistent directory outside `public/`. Restrict access to its contents and use encrypted storage and backups for personal information.
3. Start with `npm start`. The service listens on `0.0.0.0` and uses `PORT` from the host, defaulting to 3000. Direct your HTTPS reverse proxy or platform to that port. Use `GET /` as the health check.
4. Check the public page, both demos, the CV, `/robots.txt` and `/sitemap.xml`. Send a controlled form submission and verify the inbox entry.

### Docker

For a server with a local HTTPS reverse proxy, replace the example origin and run

```sh
docker build -t lyhor-choeng-portfolio .
docker run -d --name lyhor-portfolio --restart unless-stopped \
  -p 127.0.0.1:3000:3000 \
  -e SITE_URL=https://portfolio.example \
  -v lyhor-inbox:/data \
  lyhor-choeng-portfolio
```

The image runs as the unprivileged Node user. It stores messages under `/data`. Keep the same volume when replacing the container. To view recent entries as an administrator, run `docker exec lyhor-portfolio tail -n 20 /data/inbox.jsonl` in a private terminal.

## Contact form

Each accepted message is written to `inbox.jsonl` before success is returned. Each line contains the UTC timestamp, name, reply email, and message as JSON. On a local installation with the defaults, read the file with `tail -n 20 data/inbox.jsonl`. The file is created on the first successful submission. No public inbox endpoint exists.

- Browser and server validation, a hidden spam field, a 64 KiB request limit, and a ten-request limit per ten minutes per socket address are included. A proxy can share one socket address across visitors. Account for this when setting up proxy rate limits for higher traffic.
- The server returns a failure when it cannot write to the inbox. The JavaScript form preserves the draft on failure. Native HTML submissions also work.
- For optional email notifications, set all three environment variables `RESEND_API_KEY`, `CONTACT_FROM` and `CONTACT_TO` with your host’s secret manager. Use a verified sender for `CONTACT_FROM` and Lyhor’s recipient address for `CONTACT_TO`. The provider receives the inquiry to deliver it. A notification failure leaves the message in the inbox and emits an error in the server log.
- The environment variable names are listed in `.env.example`. To use a local private `.env` file, run `node --env-file=.env server.mjs`. Keep real keys and message files out of the source tree and any shared archive.
- Decide how long inquiries are retained, which administrators have access, and which privacy disclosures are appropriate before accepting public traffic.

## Content to review before a public launch

- Edit `public/index.html` for the profile, technical skills, role and project descriptions. The supplied copy and project-based CV are illustrative. No employer, employment period or academic award has been asserted. The hero is an original illustrated character.
- Replace the three labeled sample quotes with approved testimonials and attribution. Replace `public/lyhor-choeng-cv.pdf` with Lyhor’s reviewed CV and contact information when available.
- The storefront uses local storage for the shopping bag. Checkout is simulated and takes no payment. The payroll demo uses fictional records, lets visitors edit bonuses and deductions, and exports CSV reports. Changes reset on reload.
- The demos live under `public/projects/`. If you switch to external projects, update the image links, demo links and experience links together. The project images are browser captures of the included demos.
- Responsive AVIF and WebP illustrations, project screenshots, SVG marks, fonts and the social sharing image are in `public/assets/`. The public pages load their assets locally. See [asset sources](licenses/ASSETS.md).

## Verification

```sh
npm test
npm ci
npm run test:browser
```

Server tests use the Node.js test runner. The browser suite uses Playwright Core, axe-core and a Chromium executable. The default executable is `/usr/bin/chromium`. Set `CHROME_PATH` to a different local Chromium or Chrome executable when needed. Test submissions use temporary local inboxes and email notifications are disabled. An expected storage failure in the server suite exercises the error response.

[Read the test summary](TESTING.md) for the checks performed on the packaged version.
