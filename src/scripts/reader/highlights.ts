// Select text in a post to get a small toolbar: Highlight (a yellow marker,
// saved in this browser) and Share Quote (an image of the passage to post or
// copy). Clicking a highlight offers Remove Highlight.
//
// Highlights are stored as the text plus a little context on each side, and
// found again on the next visit by searching the post's text for them.

import { body, data, escapeHtml, openExternal, overlayRoot, scroller, showDialog, storageGet, storageSet } from './shared';
import { renderQuoteCard } from './quote-card';

interface Highlight {
  id: string;
  text: string;
  prefix: string;
  suffix: string;
}

const STORAGE_KEY = 'rsb:highlights:' + data.path;
const CONTEXT = 32;          // characters of context saved on each side
const MIN_CHARS = 3;
const MAX_CHARS = 1500;
const QUOTE_MAX = 400;
const NOT_THE_POST = '.related-docs, .post-subscribe-section, .post-audio-player';
// Selections may not start or end inside these
const OUTSIDE_CONTENT = `${NOT_THE_POST}, figcaption, pre`;

let highlights = storageGet<Highlight[]>(STORAGE_KEY, []);

// ── Finding text positions ─────────────────────────────────────────────────

function textNodes(): Text[] {
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
  return nodes;
}

/** Character offset of a DOM position within the post's text. */
function offsetOf(container: Node, offset: number): number {
  const r = document.createRange();
  r.setStart(body, 0);
  r.setEnd(container, offset);
  return r.toString().length;
}

/** Wrap the text between two character offsets in <mark>s. */
function wrap(start: number, end: number, id: string): void {
  let pos = 0;
  for (const node of textNodes()) {
    const len = node.data.length;
    const from = Math.max(start, pos), to = Math.min(end, pos + len);
    if (from < to) {
      let target = node;
      if (from > pos) target = target.splitText(from - pos);
      if (to < pos + len) target.splitText(to - from);
      // Whitespace between block elements (e.g. inside a list) stays bare
      if (target.data.trim()) {
        const mark = document.createElement('mark');
        mark.className = 'hl';
        mark.dataset.hl = id;
        mark.title = 'Click to remove or share this highlight';
        target.replaceWith(mark);
        mark.appendChild(target);
      }
    }
    pos += len;
    if (pos >= end) break;
  }
}

function unwrap(id: string): void {
  body.querySelectorAll<HTMLElement>(`mark.hl[data-hl="${id}"]`).forEach(mark => {
    const parent = mark.parentNode!;
    mark.replaceWith(...mark.childNodes);
    parent.normalize();
  });
}

function restore(): void {
  const full = body.textContent ?? '';
  for (const h of highlights) {
    let at = full.indexOf(h.prefix + h.text + h.suffix);
    if (at >= 0) at += h.prefix.length;
    else at = full.indexOf(h.text);
    if (at >= 0) wrap(at, at + h.text.length, h.id);
  }
}

// ── Selection toolbar ──────────────────────────────────────────────────────

const toolbar = document.createElement('div');
toolbar.className = 'sel-toolbar';
toolbar.setAttribute('role', 'toolbar');
toolbar.hidden = true;
overlayRoot.appendChild(toolbar);

function showToolbar(rect: DOMRect, buttons: [string, () => void][]): void {
  toolbar.replaceChildren(...buttons.map(([label, run]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    // Keep the selection while clicking
    b.addEventListener('pointerdown', e => e.preventDefault());
    b.addEventListener('click', () => { hideToolbar(); run(); });
    return b;
  }));
  toolbar.hidden = false;
  const t = toolbar.getBoundingClientRect();
  const left = Math.max(4, Math.min(rect.left + rect.width / 2 - t.width / 2, innerWidth - t.width - 4));
  const above = rect.top - t.height - 6;
  toolbar.style.left = left + 'px';
  toolbar.style.top = (above > 4 ? above : rect.bottom + 6) + 'px';
}

// The toolbar is showing Remove Highlight for a clicked highlight: there's
// no selection then, so selection checks mustn't hide it
let markMenu = false;

function hideToolbar(): void {
  toolbar.hidden = true;
  markMenu = false;
}

function showMarkMenu(mark: HTMLElement): void {
  const id = mark.dataset.hl!;
  const text = highlights.find(h => h.id === id)?.text ?? mark.textContent ?? '';
  showToolbar(mark.getBoundingClientRect(), [
    ['Remove Highlight', () => removeHighlight(id)],
    ['Share Quote', () => shareQuote(text)],
  ]);
  markMenu = true;
}

/** The current selection, if it's a usable passage of the post. */
function selectedPassage(): { range: Range; text: string } | null {
  const sel = getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const text = range.toString();
  if (text.trim().length < MIN_CHARS || text.length > MAX_CHARS) return null;
  const common = range.commonAncestorContainer;
  const el = common instanceof Element ? common : common.parentElement;
  if (!el || !body.contains(el) || el.closest(OUTSIDE_CONTENT)) return null;
  // A selection running on into the boxes after the post doesn't count either
  if ([...body.querySelectorAll(NOT_THE_POST)].some(n => range.intersectsNode(n))) return null;
  return { range, text };
}

function addHighlight(range: Range, text: string): void {
  const start = offsetOf(range.startContainer, range.startOffset);
  const end = start + text.length;
  const full = body.textContent ?? '';
  const h: Highlight = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    text,
    prefix: full.slice(Math.max(0, start - CONTEXT), start),
    suffix: full.slice(end, end + CONTEXT),
  };
  wrap(start, end, h.id);
  highlights.push(h);
  storageSet(STORAGE_KEY, highlights);
  getSelection()?.removeAllRanges();
}

function removeHighlight(id: string): void {
  unwrap(id);
  highlights = highlights.filter(h => h.id !== id);
  storageSet(STORAGE_KEY, highlights);
}

function check(): void {
  const passage = selectedPassage();
  if (!passage) {
    if (!markMenu) hideToolbar();
    return;
  }
  showToolbar(passage.range.getBoundingClientRect(), [
    ['Highlight', () => addHighlight(passage.range, passage.text)],
    ['Share Quote', () => shareQuote(passage.text)],
  ]);
}

let checkTimer = 0;
const checkSoon = (delay = 10) => { clearTimeout(checkTimer); checkTimer = window.setTimeout(check, delay); };
document.addEventListener('mouseup', (e) => {
  if (toolbar.contains(e.target as Node)) return;
  // A click (not a drag) on a highlight: offer to remove or share it
  const mark = (e.target as Element).closest?.<HTMLElement>('mark.hl');
  if (mark && getSelection()?.isCollapsed) {
    clearTimeout(checkTimer);
    showMarkMenu(mark);
    return;
  }
  checkSoon();
});
// Clicking anywhere else closes the highlight menu
document.addEventListener('pointerdown', (e) => {
  if (markMenu && !toolbar.contains(e.target as Node)) hideToolbar();
});
document.addEventListener('keyup', (e) => { if (e.shiftKey || e.key === 'Shift') checkSoon(); });
// Touch selection handles only report through selectionchange
document.addEventListener('selectionchange', () => {
  if (matchMedia('(pointer: coarse)').matches) checkSoon(400);
  else if (getSelection()?.isCollapsed && !toolbar.matches(':hover') && !markMenu) hideToolbar();
});
scroller.addEventListener('scroll', hideToolbar, { passive: true });


// ── Share Quote ────────────────────────────────────────────────────────────

/** Link to the post that scrolls to the passage where browsers support it. */
function quoteLink(text: string): string {
  const words = text.trim().split(/\s+/);
  const enc = (s: string) => encodeURIComponent(s).replace(/-/g, '%2D');
  const fragment = words.length > 8
    ? `${enc(words.slice(0, 4).join(' '))},${enc(words.slice(-4).join(' '))}`
    : enc(words.join(' '));
  return `${location.origin}${data.path}/#:~:text=${fragment}`;
}

async function shareQuote(raw: string): Promise<void> {
  // Citation markers like "[12]" are clutter in a shared quote
  const quote = raw.replace(/\s*\[\d+\]/g, '').replace(/\s+/g, ' ').trim();
  const clipped = quote.length > QUOTE_MAX ? quote.slice(0, QUOTE_MAX).replace(/\s+\S*$/, '') + '…' : quote;
  const link = quoteLink(quote);
  getSelection()?.removeAllRanges();

  let blob: Blob;
  try {
    blob = await renderQuoteCard(clipped, data.title);
  } catch {
    const closeError = showDialog('Share Quote', 'Sorry, the quote image could not be made.', [['OK', () => closeError()]]);
    return;
  }
  const file = new File([blob], 'quote.png', { type: 'image/png' });
  const imgUrl = URL.createObjectURL(blob);
  const text = `“${clipped}” — ${data.title}`;

  const content = document.createElement('div');
  content.innerHTML = `<img class="quote-preview" src="${imgUrl}" alt="${escapeHtml(text)}" />`;

  const buttons: [string, () => void][] = [];
  if (navigator.canShare?.({ files: [file] })) {
    buttons.push(['Share…', () => {
      navigator.share({ files: [file], text, url: link }).catch(() => {});
    }]);
  }
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    buttons.push(['Copy Image', async () => {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        content.querySelector('.quote-status')?.remove();
        content.insertAdjacentHTML('beforeend', '<p class="quote-status">Copied. Paste it anywhere.</p>');
      } catch {}
    }]);
  }
  buttons.push(['Download', () => {
    const a = document.createElement('a');
    a.href = imgUrl;
    a.download = 'quote.png';
    a.click();
  }]);
  buttons.push(['Post on X', () => {
    openExternal(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`);
  }]);
  buttons.push(['Close', () => { close(); URL.revokeObjectURL(imgUrl); }]);

  const close = showDialog('Share Quote', content, buttons);
}

restore();
