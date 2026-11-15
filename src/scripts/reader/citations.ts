// Citation tooltips: hovering (or tapping) a "[12]" shows source 12 in a
// yellow Win98 tooltip with a link to it. The links and source data are
// added at build time by rehypeCitations (astro.config.ts).

import { body, escapeHtml, overlayRoot, scroller } from './shared';

const SHOW_DELAY_MS = 150;
const HIDE_DELAY_MS = 250;

const cites = body.querySelectorAll<HTMLAnchorElement>('a.cite');

if (cites.length) {
  const tip = document.createElement('div');
  tip.className = 'cite-tip';
  tip.id = 'cite-tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  overlayRoot.appendChild(tip);

  let active: HTMLAnchorElement | null = null;
  let pinned = false;
  let showTimer = 0;
  let hideTimer = 0;

  function show(cite: HTMLAnchorElement): void {
    clearTimeout(hideTimer);
    if (active && active !== cite) active.removeAttribute('aria-expanded');
    active = cite;
    const num = (cite.textContent ?? '').replace(/\D/g, '');
    const title = cite.dataset.title || `Source ${num}`;
    const url = cite.dataset.url ?? '';
    let host = '';
    try { host = url ? new URL(url).hostname.replace(/^www\./, '') : ''; } catch {}
    tip.innerHTML =
      `<b>[${escapeHtml(num)}]</b> ` +
      (url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(title)}</a>` : escapeHtml(title)) +
      (host ? `<div class="cite-tip-host">${escapeHtml(host)}</div>` : '');
    cite.setAttribute('aria-describedby', 'cite-tip');
    cite.setAttribute('aria-expanded', 'true');
    tip.hidden = false;

    // Below the citation, or above it near the bottom of the screen
    const r = cite.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    const left = Math.max(4, Math.min(r.left, innerWidth - t.width - 4));
    const below = r.bottom + 4;
    tip.style.left = left + 'px';
    tip.style.top = (below + t.height > innerHeight - 4 ? r.top - t.height - 4 : below) + 'px';
  }

  function hide(): void {
    clearTimeout(showTimer);
    tip.hidden = true;
    pinned = false;
    active?.removeAttribute('aria-expanded');
    active = null;
  }

  function hideSoon(): void {
    if (pinned) return;
    clearTimeout(hideTimer);
    hideTimer = window.setTimeout(hide, HIDE_DELAY_MS);
  }

  body.addEventListener('mouseover', (e) => {
    const cite = (e.target as Element).closest<HTMLAnchorElement>('a.cite');
    if (!cite || pinned) return;
    clearTimeout(showTimer);
    showTimer = window.setTimeout(() => show(cite), SHOW_DELAY_MS);
  });
  body.addEventListener('mouseout', (e) => {
    if ((e.target as Element).closest('a.cite')) {
      clearTimeout(showTimer);
      hideSoon();
    }
  });
  tip.addEventListener('mouseenter', () => clearTimeout(hideTimer));
  tip.addEventListener('mouseleave', hideSoon);

  // Click or tap: keep the tooltip open instead of jumping to the list
  body.addEventListener('click', (e) => {
    const cite = (e.target as Element).closest<HTMLAnchorElement>('a.cite');
    if (!cite) return;
    e.preventDefault();
    if (pinned && active === cite) { hide(); return; }
    show(cite);
    pinned = true;
  });

  // Keyboard users get the tooltip on focus
  body.addEventListener('focusin', (e) => {
    const cite = (e.target as Element).closest<HTMLAnchorElement>('a.cite');
    if (cite) show(cite);
  });
  body.addEventListener('focusout', (e) => {
    if ((e.target as Element).closest('a.cite') && !tip.contains(e.relatedTarget as Node)) hideSoon();
  });

  document.addEventListener('pointerdown', (e) => {
    if (pinned && !tip.contains(e.target as Node) && !(e.target as Element).closest('a.cite')) hide();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  scroller.addEventListener('scroll', () => { if (!tip.hidden) hide(); }, { passive: true });
}
