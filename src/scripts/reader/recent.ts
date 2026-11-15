// File menu: Word 97's numbered Recent Files list (the posts you opened last,
// topped up with the newest posts) and Close.

import { closeWindow, data, openPage, storageGet, storageSet } from './shared';

const STORAGE_KEY = 'rsb:recent-posts';
const KEEP = 8;
const SHOW = 4;

type Recent = { path: string; title: string };

// Remember this post as the most recent
const recent = [{ path: data.path, title: data.title }, ...storageGet<Recent[]>(STORAGE_KEY, []).filter(r => r.path !== data.path)]
  .slice(0, KEEP);
storageSet(STORAGE_KEY, recent);

const known = new Map(data.posts.map(p => [p.path, p]));
const list: Recent[] = [];
for (const r of [...recent.slice(1), ...data.posts]) {
  // Skip posts that no longer exist, duplicates and this one
  if (r.path === data.path || !known.has(r.path) || list.some(l => l.path === r.path)) continue;
  list.push(r);
  if (list.length === SHOW) break;
}

const end = document.getElementById('recent-files-end');
list.forEach((r, i) => {
  const li = document.createElement('li');
  const btn = document.createElement('button');
  btn.className = 'recent-file';
  btn.innerHTML = `<u>${i + 1}</u>`;
  btn.append(r.title);
  btn.title = r.title;
  // Interactive explainers are full pages: they replace the desktop
  btn.addEventListener('click', () => {
    if (known.get(r.path)?.standalone) window.top!.location.href = r.path;
    else openPage(r.path);
  });
  li.appendChild(btn);
  end?.before(li);
});
if (!list.length) end?.remove();

document.getElementById('btn-close-doc')?.addEventListener('click', closeWindow);
