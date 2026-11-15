// Word 97's Document Map: a pane listing the post's headings, with the
// section you're reading highlighted. View > Document Map toggles it; the
// choice is remembered. On by default in wide windows for posts with a few
// sections.

import { body, offsetIn, scroller, storageGet, storageSet } from './shared';

const PREF_KEY = 'rsb:docmap';
const MIN_WIDTH = 860;          // narrower windows: off unless asked for
const MAX_HIDE_WIDTH = 600;     // narrower than this: never
const MIN_HEADINGS = 3;

const pane = document.getElementById('doc-map')!;
const list = document.getElementById('doc-map-list')!;
const toggle = document.getElementById('btn-doc-map') as HTMLButtonElement | null;

const headings = [...body.querySelectorAll<HTMLElement>('h2, h3')]
  .filter(h => !h.closest('.related-docs, .post-subscribe-section'));

const items = headings.map(h => {
  const li = document.createElement('li');
  li.className = h.tagName === 'H3' ? 'level-3' : 'level-2';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = h.textContent ?? '';
  btn.addEventListener('click', () => {
    scroller.scrollTo({ top: offsetIn(h) - 12, behavior: 'smooth' });
  });
  li.appendChild(btn);
  list.appendChild(li);
  return btn;
});

// Heading positions, re-measured when the document changes size rather than
// read from the layout on every scroll event
let tops: number[] = [];
function measure(): void {
  tops = headings.map(offsetIn);
}

let current = -1;
function highlightCurrent(): void {
  if (pane.hidden) return;
  const y = scroller.scrollTop + 80;
  let i = -1;
  for (let k = 0; k < tops.length; k++) {
    if (tops[k] <= y) i = k;
    else break;
  }
  if (i === current) return;
  items[current]?.removeAttribute('aria-current');
  current = i;
  const btn = items[i];
  if (!btn) return;
  btn.setAttribute('aria-current', 'true');
  // Keep the highlighted entry in view without scrolling the page
  const top = btn.offsetTop, bottom = top + btn.offsetHeight;
  if (top < list.scrollTop) list.scrollTop = top - 8;
  else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight + 8;
}

/** The post window's width (the page's own window can be much narrower
 *  than the browser). */
const main = pane.parentElement!;
function wanted(): boolean {
  const width = main.clientWidth;
  if (headings.length === 0 || width < MAX_HIDE_WIDTH) return false;
  const pref = storageGet<'on' | 'off' | null>(PREF_KEY, null);
  if (pref) return pref === 'on';
  return width >= MIN_WIDTH && headings.length >= MIN_HEADINGS;
}

function apply(): void {
  const show = wanted();
  pane.hidden = !show;
  toggle?.setAttribute('aria-checked', String(show));
  if (toggle) toggle.disabled = headings.length === 0;
  current = -1;
  measure();
  highlightCurrent();
}

toggle?.addEventListener('click', () => {
  storageSet(PREF_KEY, pane.hidden ? 'on' : 'off');
  apply();
});

scroller.addEventListener('scroll', highlightCurrent, { passive: true });
// Window resized (dragging its edge doesn't fire a window resize event)
let lastWidth = 0;
new ResizeObserver(() => {
  if (main.clientWidth !== lastWidth) { lastWidth = main.clientWidth; apply(); }
}).observe(main);
new ResizeObserver(() => { measure(); highlightCurrent(); }).observe(body);
apply();
