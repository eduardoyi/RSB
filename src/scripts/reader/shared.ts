// Shared bits for the post reader (Word 97 window): page data, the document
// elements, a small Win98 dialog, and opening other windows.

export interface ReaderData {
  path: string;   // "/post/<slug>"
  title: string;
  posts: { path: string; title: string; standalone: boolean }[];  // all posts, newest first
}

export const data: ReaderData = JSON.parse(document.getElementById('reader-data')?.textContent ?? '{}');
export const body = document.querySelector<HTMLElement>('.document-body')!;
export const scroller = document.getElementById('document-wrapper')!;

/** Where floating bits (tooltips, the selection toolbar) go: inside the
 *  post's window, so they stack with it rather than under or over others. */
export const overlayRoot = body.closest<HTMLElement>('.w98-window') ?? document.body;

const embedded = document.documentElement.classList.contains('rsb-embedded');

/** The post's "Sources" heading, if it cites any. */
export const sourcesHeading = [...body.querySelectorAll<HTMLElement>('h2, h3, h4')]
  .find(h => (h.textContent ?? '').trim().toLowerCase() === 'sources') ?? null;

/** Open a site page as a desktop window (or navigate, on phones). */
export function openPage(path: string): void {
  const shell = (embedded ? window.parent : window).__rsbShell;
  if (shell) shell.open(path);
  else location.href = path;
}

/** Open another site in a new tab, through the desktop's dial-up dialog. */
export function openExternal(url: string): void {
  const shell = (embedded ? window.parent : window).__rsbShell;
  if (shell) shell.openExternal(url);
  else window.open(url, '_blank', 'noopener');
}

/** Close this post's window, via its title-bar Close button. */
export function closeWindow(): void {
  document.querySelector<HTMLButtonElement>('.w98-window > .window > .title-bar [aria-label="Close"]')?.click();
}

export function storageGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

export function storageSet(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

/** How far through the post's text (up to the Sources list) the reader is. */
export function readingProgress(): number {
  const end = contentEnd();
  const max = Math.max(1, end - scroller.clientHeight);
  return Math.min(1, Math.max(0, scroller.scrollTop / max));
}

/** Scroll offset where the reading text ends: the Sources heading, the
 *  related documents, or the newsletter box, whichever comes first. */
export function contentEnd(): number {
  if (endCache < 0) {
    const marker = sourcesHeading
      ?? body.querySelector<HTMLElement>('.related-docs')
      ?? body.querySelector<HTMLElement>('.post-subscribe-section');
    endCache = marker ? offsetIn(marker) : scroller.scrollHeight;
  }
  return Math.min(endCache, scroller.scrollHeight);
}

// Measured once and again whenever the document changes size (images
// loading, font size, window width), not on every scroll event
let endCache = -1;
new ResizeObserver(() => { endCache = -1; }).observe(body);

/** An element's offset from the top of the scrolling document. */
export function offsetIn(el: HTMLElement): number {
  return el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
}

const dialogEl = document.getElementById('doc-dialog')!;

/** A Win98 dialog over the document. Buttons are [label, onClick]; the first
 *  is the default. Returns a function that closes it. */
export function showDialog(title: string, content: Node | string, buttons: [string, () => void][], icon?: string): () => void {
  dialogEl.replaceChildren();
  const box = document.createElement('div');
  box.className = 'doc-dialog-box';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', title);

  const bar = document.createElement('div');
  bar.className = 'doc-dialog-title';
  bar.textContent = title;

  const main = document.createElement('div');
  main.className = 'doc-dialog-body';
  if (icon) {
    const img = document.createElement('img');
    img.className = 'doc-dialog-icon';
    img.src = icon;
    img.alt = '';
    main.appendChild(img);
  }
  const text = document.createElement('div');
  if (typeof content === 'string') text.innerHTML = content;
  else text.appendChild(content);
  main.appendChild(text);

  const row = document.createElement('div');
  row.className = 'doc-dialog-buttons';
  const close = () => {
    dialogEl.hidden = true;
    dialogEl.replaceChildren();
    document.removeEventListener('keydown', onKey);
  };
  buttons.forEach(([label, run]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.addEventListener('click', run);
    row.appendChild(btn);
  });
  function onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') close();
  }
  document.addEventListener('keydown', onKey);

  box.append(bar, main, row);
  dialogEl.appendChild(box);
  dialogEl.hidden = false;
  (row.firstElementChild as HTMLButtonElement | null)?.focus();
  return close;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
}
