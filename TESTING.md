# Verification summary

## Automated checks

- All seven Node.js server tests passed. Coverage includes metadata and the sitemap for a configured domain, project routes and download, compression and caching, input rejection, file permissions, inaccessible private paths, form submissions with and without JavaScript, rate limiting, and a simulated storage failure.
- The Chromium suite checked the home page and both demos at widths of 320, 360, 390, 412, 640, 740, 741, 768, 881, 901, 981, 1024, 1151, 1280, 1440 and 1920 pixels. No horizontal page overflow, clipped data table or broken images were detected.
- Browser checks covered section links, mobile navigation and Escape handling, the testimonial carousel, the CV download, validation errors, form recovery and storage, product filters, cart persistence, checkout, employee search, payroll calculations, invalid deductions, changing pay periods and exported CSV contents.
- Nine automated axe-core scans found no violations of the selected WCAG A and AA rules. The scans covered each page at two viewport widths, the open mobile menu, shopping bag and pay editor. A manual assistive technology review and physical device testing remain outside these automated checks.
- The Docker image built successfully. A local container served the portfolio, project pages, AVIF hero and sitemap, and saved a sample message in its mounted data directory. External email delivery was not enabled.

## Mobile Lighthouse

Lighthouse 13.9.1 ran in headless Chromium against the local Node.js preview with simulated mobile conditions.

| Category | Score |
| --- | ---: |
| Performance | 100 |
| Accessibility | 100 |
| Best practices | 100 |
| SEO | 100 |

The measured first contentful paint was 0.8 s and largest contentful paint was 1.7 s. Total blocking time was 30 ms, cumulative layout shift was 0, and total transfer was 153 KiB. Results vary by host, network, browser and device. Retest after changing images or deploying to the public domain.
