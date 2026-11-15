// Live readers: tells the desktop's presence connection how far through this
// post you are, shows "2 others reading" in the status bar, and puts a mark
// for each of them beside the scrollbar at their place in the post.

import { getPresence, subscribeWhileOpen, type PresenceApi, type PresenceUser } from '../presence-client';
import { data, overlayRoot, readingProgress, scroller } from './shared';

const rail = document.getElementById('reader-rail')!;
const field = document.getElementById('st-readers')!;
const pathKey = (p: string | null | undefined) => (p ?? '').replace(/\/$/, '');
const me = pathKey(data.path);

function render(p: PresenceApi): void {
  const readers = p.others.filter(u => pathKey(u.path) === me);
  field.hidden = readers.length === 0;
  field.textContent = `${readers.length} other${readers.length === 1 ? '' : 's'} reading`;
  field.title = readers.map(u => u.name).join(', ');

  const ids = new Set(readers.map(u => u.id));
  rail.querySelectorAll<HTMLElement>('.rail-tick').forEach(t => { if (!ids.has(t.dataset.id!)) t.remove(); });
  readers.forEach((u: PresenceUser) => {
    let tick = rail.querySelector<HTMLElement>(`.rail-tick[data-id="${u.id}"]`);
    if (!tick) {
      tick = document.createElement('div');
      tick.className = 'rail-tick';
      tick.dataset.id = u.id;
      rail.appendChild(tick);
    }
    tick.style.background = u.color;
    tick.style.top = `${Math.round((u.pos ?? 0) * 100)}%`;
    tick.title = `${u.name} is here`;
  });
}

getPresence().then(p => {
  if (!p) return;
  let closed = false;
  const report = () => { if (!closed) p.setReading(data.path, readingProgress()); };
  subscribeWhileOpen(p, (e) => {
    if (e.t === 'status' && e.connected) report();
    if (['status', 'join', 'leave', 'rename', 'read'].includes(e.t)) render(p);
  });
  scroller.addEventListener('scroll', report, { passive: true });
  window.addEventListener('focus', report);

  // Closing this window: stop counting as a reader of this post. An iframe
  // window's page unloads; the page's own window is just removed, so watch
  // for that too.
  const stop = () => p.stopReading(data.path);
  window.addEventListener('pagehide', stop);
  const win = overlayRoot.closest('.w98-window');
  if (win?.parentElement && !document.documentElement.classList.contains('rsb-embedded')) {
    new MutationObserver((_, observer) => {
      if (win.isConnected) return;
      observer.disconnect();
      closed = true;
      stop();
    }).observe(win.parentElement, { childList: true });
  }
  report();
  render(p);
});
