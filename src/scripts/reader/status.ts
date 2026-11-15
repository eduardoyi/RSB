// Word 97 status bar: "Page 7 of 41 · 38% · 23 min left · 14,136 words",
// plus remembering where you stopped and offering to pick up from there.

import { body, contentEnd, data, readingProgress, scroller, showDialog, sourcesHeading, storageGet, storageSet } from './shared';

const PAGE_PX = 1056;          // a Letter page at 96 dpi
const WORDS_PER_MINUTE = 230;
const RESUME_MIN = 0.06;       // offer to resume past this far…
const RESUME_MAX = 0.94;       // …and before the end
const SAVE_EVERY_MS = 1500;
const STORAGE_KEY = 'rsb:reading:' + data.path;

const pageEl = document.getElementById('st-page')!;
const pctEl = document.getElementById('st-pct')!;
const leftEl = document.getElementById('st-left')!;
const wordsEl = document.getElementById('st-words')!;

/** Words in the post itself, not its Sources list or the boxes after it. */
function countWords(): number {
  let text = '';
  for (const node of body.children) {
    if (node === sourcesHeading) break;
    if (node.matches('.related-docs, .post-subscribe-section')) break;
    // The podcast player's inline script sits in the article too
    if (node.matches('script, style, .post-audio-player')) continue;
    text += ' ' + (node.textContent ?? '');
  }
  return (text.match(/\S+/g) ?? []).length;
}

const words = countWords();

function pages(): { page: number; total: number } {
  const total = Math.max(1, Math.ceil(contentEnd() / PAGE_PX));
  const page = Math.min(total, Math.floor((scroller.scrollTop + scroller.clientHeight / 3) / PAGE_PX) + 1);
  return { page, total };
}

function render(): void {
  const progress = readingProgress();
  const { page, total } = pages();
  pageEl.textContent = `Page ${page} of ${total}`;
  pctEl.textContent = `${Math.round(progress * 100)}%`;
  const minutesLeft = Math.ceil((words * (1 - progress)) / WORDS_PER_MINUTE);
  leftEl.textContent = progress >= 0.995 ? 'Finished' : `${minutesLeft} min left`;
  wordsEl.textContent = `${words.toLocaleString('en-US')} words`;
}

// Save position as a fraction of the whole document, so it survives a
// different font size or window width
let saveTimer = 0;
let scrolled = false;  // only touch the saved spot once this visit has moved
function save(): void {
  saveTimer = 0;
  if (!scrolled) return;
  const progress = readingProgress();
  if (progress > RESUME_MIN && progress < RESUME_MAX) {
    storageSet(STORAGE_KEY, { at: scroller.scrollTop / scroller.scrollHeight, progress, ts: Date.now() });
  } else {
    // Finished, or went back to the top: nothing to resume
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
  }
}

scroller.addEventListener('scroll', () => {
  render();
  scrolled = true;
  if (!saveTimer) saveTimer = window.setTimeout(save, SAVE_EVERY_MS);
}, { passive: true });
window.addEventListener('pagehide', save);
window.addEventListener('resize', render);
// Images loading in change the page count
body.querySelectorAll('img').forEach(img => img.addEventListener('load', render, { once: true }));

render();

// Came back to a long post: offer to continue where you stopped
const saved = storageGet<{ at?: number; progress?: number } | null>(STORAGE_KEY, null);
if (saved?.at && saved.progress && saved.progress > RESUME_MIN && saved.progress < RESUME_MAX && !location.hash) {
  const page = Math.floor((saved.at * scroller.scrollHeight) / PAGE_PX) + 1;
  const total = Math.max(1, Math.ceil(contentEnd() / PAGE_PX));
  const close = showDialog('Continue Reading', `
    <p><b>Welcome back.</b></p>
    <p>You stopped about ${Math.round(saved.progress * 100)}% of the way through, around page ${Math.min(page, total)} of ${total}.</p>
    <p>Do you want to continue where you left off?</p>`, [
    ['Continue', () => {
      close();
      scroller.scrollTop = saved.at! * scroller.scrollHeight;
    }],
    ['Start Over', () => {
      close();
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
    }],
  ], '/icons/win98/notepad_file.ico');
}
