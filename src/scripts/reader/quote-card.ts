// "Share quote" image: the selected passage in a Win98 Notepad window on the
// teal desktop, matching the site's share images (src/og/). Drawn on a
// canvas in the browser, 1200×630 like a link preview.

const W = 1200;
const H = 630;
const TASKBAR = 58;
const SERIF = "'Times New Roman', Times, Georgia, serif";
const SANS = 'Arial, Helvetica, sans-serif';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Win98 3D edge: light top-left, dark bottom-right (or the reverse). */
function bevel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, sunken = false): void {
  const [light, dark] = sunken ? ['#808080', '#ffffff'] : ['#ffffff', '#404040'];
  ctx.fillStyle = light;
  ctx.fillRect(x, y, w, 3);
  ctx.fillRect(x, y, 3, h);
  ctx.fillStyle = dark;
  ctx.fillRect(x, y + h - 3, w, 3);
  ctx.fillRect(x + w - 3, y, 3, h);
}

/** Break text into lines that fit `width` at the context's current font. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  while (text && ctx.measureText(text + '…').width > width) text = text.slice(0, -1);
  return text.trimEnd() + '…';
}

export async function renderQuoteCard(quote: string, postTitle: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const [docIcon, startIcon] = await Promise.all([
    loadImage('/icons/win98/notepad_file.ico'),
    loadImage('/icons/win98/windows.ico'),
  ]);
  ctx.imageSmoothingEnabled = false;

  // Desktop
  ctx.fillStyle = '#008080';
  ctx.fillRect(0, 0, W, H);

  // Window
  const wx = 60, wy = 34, ww = W - 120, wh = H - TASKBAR - 34 - 30;
  ctx.fillStyle = '#c0c0c0';
  ctx.fillRect(wx, wy, ww, wh);
  bevel(ctx, wx, wy, ww, wh);

  // Title bar
  const tx = wx + 6, ty = wy + 6, tw = ww - 12, th = 44;
  const grad = ctx.createLinearGradient(tx, 0, tx + tw, 0);
  grad.addColorStop(0, '#000080');
  grad.addColorStop(1, '#1084d0');
  ctx.fillStyle = grad;
  ctx.fillRect(tx, ty, tw, th);
  if (docIcon) ctx.drawImage(docIcon, tx + 8, ty + 6, 32, 32);
  ctx.fillStyle = '#fff';
  ctx.font = `bold 24px ${SANS}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('Quote.txt - Notepad', tx + 50, ty + th / 2 + 1);
  // Minimize / maximize / close
  for (let i = 0; i < 3; i++) {
    const bx = tx + tw - 4 - (3 - i) * 40, by = ty + 7;
    ctx.fillStyle = '#c0c0c0';
    ctx.fillRect(bx, by, 36, 30);
    bevel(ctx, bx, by, 36, 30);
    ctx.fillStyle = '#000';
    if (i === 0) ctx.fillRect(bx + 11, by + 19, 13, 4);
    if (i === 1) { ctx.fillRect(bx + 9, by + 7, 18, 4); ctx.fillRect(bx + 9, by + 7, 2, 15); ctx.fillRect(bx + 25, by + 7, 2, 15); ctx.fillRect(bx + 9, by + 21, 18, 2); }
    if (i === 2) { ctx.font = `bold 26px ${SANS}`; ctx.fillText('×', bx + 10, by + 15); }
  }

  // Menu bar
  ctx.fillStyle = '#000';
  ctx.font = `21px ${SANS}`;
  let mx = tx + 8;
  for (const m of ['File', 'Edit', 'Search', 'Help']) {
    ctx.fillText(m, mx, ty + th + 22);
    mx += ctx.measureText(m).width + 26;
  }

  // Page
  const px = tx, py = ty + th + 44, pw = tw, ph = wy + wh - 6 - py;
  ctx.fillStyle = '#fff';
  ctx.fillRect(px, py, pw, ph);
  bevel(ctx, px, py, pw, ph, true);

  // Quote: the largest size (44px down to 26px) whose lines fit the page
  const padX = 48, padTop = 34, footer = 58;
  const textW = pw - padX * 2;
  const maxH = ph - padTop - footer;
  const text = `“${quote.trim()}”`;
  let size = 44, lines: string[] = [];
  for (; ; size -= 2) {
    ctx.font = `${size}px ${SERIF}`;
    lines = wrap(ctx, text, textW);
    if (lines.length * size * 1.3 <= maxH || size <= 26) break;
  }
  // Still too long at the smallest size: cut it off with "…”"
  const maxLines = Math.max(1, Math.floor(maxH / (size * 1.3)));
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(last + '…”').width > textW) last = last.slice(0, -1);
    lines[maxLines - 1] = last.trimEnd() + '…”';
  }
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, px + padX, py + padTop + i * size * 1.3));

  // Attribution
  ctx.fillStyle = '#555';
  ctx.font = `italic 22px ${SERIF}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(fitText(ctx, `— ${postTitle}`, textW), px + padX, py + ph - 24);

  // Taskbar
  const by = H - TASKBAR;
  ctx.fillStyle = '#c0c0c0';
  ctx.fillRect(0, by, W, TASKBAR);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, by, W, 3);
  ctx.fillStyle = '#c0c0c0';
  ctx.fillRect(8, by + 8, 124, 42);
  bevel(ctx, 8, by + 8, 124, 42);
  if (startIcon) ctx.drawImage(startIcon, 18, by + 15, 28, 28);
  ctx.fillStyle = '#000';
  ctx.font = `bold 22px ${SANS}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('Start', 54, by + 30);
  ctx.font = `22px ${SANS}`;
  const tray = 'realseriousbusiness.com';
  const trayW = ctx.measureText(tray).width + 32;
  bevel(ctx, W - trayW - 8, by + 8, trayW, 42, true);
  ctx.fillStyle = '#000';
  ctx.fillText(tray, W - trayW + 8, by + 30);

  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not draw the quote'))), 'image/png'));
}
