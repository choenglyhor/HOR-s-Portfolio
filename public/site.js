document.body.classList.add('interactive');
document.querySelector('#year').textContent = new Date().getFullYear();

const nav = document.querySelector('#navigation');
const menu = document.querySelector('.menu');
const header = document.querySelector('.header');
const links = [...header.querySelectorAll('a:not(.brand)')];
const sections = links.map((link) => document.querySelector(link.hash));

function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  nav.classList.toggle('open', open);
  if (open) nav.querySelector('a').focus();
}

menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
document.addEventListener('click', (event) => {
  if (!menu.contains(event.target) && nav.classList.contains('open')) setMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});
header.addEventListener('focusout', (event) => {
  if (event.relatedTarget && !header.contains(event.relatedTarget)) setMenu(false);
});
matchMedia('(max-width:900px)').addEventListener('change', () => setMenu(false));

let active = -1;
function markSection() {
  const offset = header.offsetHeight + Math.min(80, innerHeight * 0.1);
  const atEnd = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const current = atEnd
    ? links.length - 1
    : Math.max(
        0,
        sections.findLastIndex((el) => el.getBoundingClientRect().top <= offset),
      );
  if (active !== current) {
    links[active]?.removeAttribute('aria-current');
    links[current].setAttribute('aria-current', 'location');
    active = current;
  }
}
addEventListener('scroll', markSection, { passive: true });
addEventListener('resize', markSection);
markSection();

const quotes = [...document.querySelectorAll('.quotes figure')];
let quoteIndex = 0;
function showQuote(step) {
  quoteIndex = (quoteIndex + step + quotes.length) % quotes.length;
  quotes.forEach((quote, index) => (quote.hidden = index !== quoteIndex));
}
document.querySelectorAll('.controls button').forEach((button) => {
  button.addEventListener('click', () => showQuote(Number(button.dataset.step)));
});
showQuote(0);

const form = document.querySelector('#contact form');
const statusText = document.querySelector('#form-status');
const submit = form.querySelector('button');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  statusText.classList.remove('error');
  statusText.textContent = 'Sending your message…';
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json();
    if (!response.ok || !result.ok) {
      statusText.classList.add('error');
      statusText.textContent = result.error || 'Couldn’t send your message. Please try again.';
      return;
    }
    form.reset();
    statusText.textContent = 'Thank you! Your message was received.';
  } catch {
    statusText.classList.add('error');
    statusText.textContent = 'Delivery couldn’t be confirmed. Check your connection and try again.';
  } finally {
    submit.disabled = false;
  }
});
