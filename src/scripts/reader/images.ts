// Clicking a picture in a post opens it in the Image Viewer window
// (src/pages/image-viewer.astro), where it can be zoomed and panned.

import { body, data, openPage } from './shared';

function open(img: HTMLImageElement): void {
  const caption = img.closest('figure')?.querySelector('figcaption')?.textContent?.trim() || img.alt;
  const params = new URLSearchParams({ src: img.currentSrc || img.src, from: data.title });
  if (caption) params.set('caption', caption);
  openPage(`/image-viewer?${params}`);
}

body.querySelectorAll<HTMLImageElement>('img').forEach(img => {
  // Pictures that are already links keep doing what the link does
  if (img.closest('a, .related-docs')) return;
  img.classList.add('zoomable');
  img.tabIndex = 0;
  img.setAttribute('role', 'button');
  img.title = 'Open in Image Viewer';
  img.addEventListener('click', () => open(img));
  img.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open(img);
    }
  });
});
