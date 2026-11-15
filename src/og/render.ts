// Share images (og:image) drawn as a Win98 desktop: a document window with
// the post's title, image and byline, over the teal desktop and taskbar.
// Rendered at build time with satori (layout → SVG) and sharp (→ JPEG).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import satori from 'satori';
import sharp from 'sharp';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

export interface ShareCard {
  /** File name shown in the title bar, e.g. "panda-diplomacy.doc". */
  fileName: string;
  title: string;
  description?: string;
  byline?: string;
  /** Local path under public/ or an https URL. */
  image?: string;
  /** "doc" posts open in the Word-style window; "web" ones (interactive
   *  explainers) and the site card in a browser-style one; "app" is a
   *  program from the Programs folder. */
  kind: 'doc' | 'web' | 'app';
}

const ROOT = process.cwd();
const file = (...parts: string[]) => readFileSync(join(ROOT, ...parts));

// Arimo and Tinos: open fonts shaped like Arial and Times New Roman
const fonts = [
  { name: 'Arimo', weight: 400 as const, data: file('node_modules/@fontsource/arimo/files/arimo-latin-400-normal.woff') },
  { name: 'Arimo', weight: 700 as const, data: file('node_modules/@fontsource/arimo/files/arimo-latin-700-normal.woff') },
  { name: 'Tinos', weight: 700 as const, data: file('node_modules/@fontsource/tinos/files/tinos-latin-700-normal.woff') },
];

const dataUri = (buf: Buffer, type: string) => `data:${type};base64,${buf.toString('base64')}`;
const ICONS = {
  doc: dataUri(file('src/og/icons/notepad_file.png'), 'image/png'),
  web: dataUri(file('src/og/icons/html.png'), 'image/png'),
  app: dataUri(file('src/og/icons/executable.png'), 'image/png'),
  start: dataUri(file('src/og/icons/windows.png'), 'image/png'),
};

const MENUS = {
  doc: ['File', 'Edit', 'View', 'Insert', 'Format', 'Tools', 'Table', 'Window', 'Help'],
  web: ['File', 'Edit', 'View', 'Go', 'Favorites', 'Help'],
  app: ['File', 'Options', 'Help'],
};

// Win98 3D edges: light top-left, dark bottom-right (swap for sunken)
const raised = { borderTop: '3px solid #fff', borderLeft: '3px solid #fff', borderRight: '3px solid #404040', borderBottom: '3px solid #404040' };
const sunken = { borderTop: '3px solid #808080', borderLeft: '3px solid #808080', borderRight: '3px solid #fff', borderBottom: '3px solid #fff' };

type Style = Record<string, string | number>;
type Node = { type: string; props: { style?: Style; src?: string; width?: number; height?: number; children?: unknown } };

function h(type: string, style: Style, children?: unknown, attrs: Partial<Node['props']> = {}): Node {
  return { type, props: { style: { display: 'flex', ...style }, children, ...attrs } };
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max).replace(/\s+\S*$/, '') + '…';
}

/** Featured image as a cropped JPEG data URI, or null if it can't be had. */
async function loadImage(src: string | undefined, width: number, height: number): Promise<string | null> {
  if (!src) return null;
  try {
    const buf = /^https?:\/\//.test(src)
      ? Buffer.from(await (await fetch(src)).arrayBuffer())
      : file('public', src);
    const jpeg = await sharp(buf).resize(width * 2, height * 2, { fit: 'cover' }).jpeg({ quality: 82 }).toBuffer();
    return dataUri(jpeg, 'image/jpeg');
  } catch (err) {
    console.warn(`[og] couldn't load image ${src}:`, (err as Error).message);
    return null;
  }
}

function titleBarButton(glyph: Node): Node {
  return h('div', { width: 36, height: 32, marginLeft: 4, background: '#c0c0c0', ...raised, alignItems: 'center', justifyContent: 'center' }, glyph);
}

export async function renderShareCard(card: ShareCard): Promise<Buffer> {
  const IMG_W = 420;
  const IMG_H = 330;
  const image = await loadImage(card.image, IMG_W, IMG_H);

  const title = clip(card.title, 110);
  const titleSize = title.length <= 34 ? 64 : title.length <= 60 ? 54 : 44;

  // Satori doesn't clamp lines, so estimate how many lines the title takes
  // (bold serif ≈ 0.52em per character) and give the description whatever
  // height is left on the page, so a long title never pushes it off the card.
  const TEXT_WIDTH = image ? 560 : 1000;
  const PAGE_HEIGHT = 340;
  const BYLINE_HEIGHT = card.byline ? 46 : 0;
  const titleLines = Math.ceil(title.length / (TEXT_WIDTH / (0.52 * titleSize)));
  const descLines = Math.min(4, Math.floor((PAGE_HEIGHT - titleLines * titleSize * 1.08 - BYLINE_HEIGHT - 18) / 34));
  const description = card.description && descLines > 0
    ? clip(card.description, Math.floor(descLines * (TEXT_WIDTH / (0.5 * 25))))
    : '';

  const titleBar = h('div', {
    height: 48, alignItems: 'center', padding: '0 6px 0 10px',
    backgroundImage: 'linear-gradient(90deg, #000080, #1084d0)',
  }, [
    h('img', { width: 32, height: 32, marginRight: 10 }, undefined, { src: ICONS[card.kind], width: 32, height: 32 }),
    h('div', { flex: 1, color: '#fff', fontSize: 26, fontWeight: 700, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }, `${card.fileName} - Real Serious Business`),
    titleBarButton(h('div', { width: 14, height: 4, background: '#000', marginTop: 12 })),
    titleBarButton(h('div', { width: 18, height: 16, border: '2px solid #000', borderTop: '5px solid #000' })),
    titleBarButton(h('div', { fontSize: 28, fontWeight: 700, color: '#000', marginTop: -4 }, '×')),
  ]);

  const menuBar = h('div', { height: 40, alignItems: 'center', padding: '0 6px', fontSize: 22, color: '#000' },
    MENUS[card.kind].map(m => h('div', { padding: '0 12px' }, m)));

  const text = h('div', { flex: 1, minWidth: 0, flexDirection: 'column', justifyContent: 'center', paddingRight: image ? 36 : 0 }, [
    h('div', { fontFamily: 'Tinos', fontWeight: 700, fontSize: titleSize, lineHeight: 1.08, color: '#000' }, title),
    ...(description ? [h('div', { marginTop: 18, fontSize: 25, lineHeight: 1.35, color: '#444' }, description)] : []),
    ...(card.byline ? [h('div', { marginTop: 22, fontSize: 21, color: '#808080' }, card.byline)] : []),
  ]);

  // The document: a white page inside a sunken frame
  const page = h('div', { flex: 1, margin: '0 6px 6px', background: '#fff', ...sunken, padding: '30px 40px', alignItems: 'center', overflow: 'hidden' }, [
    text,
    ...(image ? [h('img', { width: IMG_W, height: IMG_H, border: '1px solid #808080' }, undefined, { src: image, width: IMG_W, height: IMG_H })] : []),
  ]);

  const windowEl = h('div', { flex: 1, flexDirection: 'column', background: '#c0c0c0', ...raised, padding: 3 }, [titleBar, menuBar, page]);

  const taskbar = h('div', {
    height: 58, alignItems: 'center', padding: '0 8px', background: '#c0c0c0', borderTop: '3px solid #fff', fontSize: 22,
  }, [
    h('div', { height: 44, alignItems: 'center', padding: '0 14px 0 10px', ...raised, fontWeight: 700 }, [
      h('img', { width: 28, height: 28, marginRight: 8 }, undefined, { src: ICONS.start, width: 28, height: 28 }),
      'Start',
    ]),
    // The open document's taskbar button, pressed in
    h('div', { width: 440, height: 44, alignItems: 'center', marginLeft: 10, padding: '0 10px', background: '#dfdfdf', ...sunken, overflow: 'hidden' }, [
      h('img', { width: 24, height: 24, marginRight: 8 }, undefined, { src: ICONS[card.kind], width: 24, height: 24 }),
      h('div', { flex: 1, fontWeight: 700, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }, card.title),
    ]),
    h('div', { flex: 1 }),
    h('div', { height: 44, alignItems: 'center', padding: '0 16px', borderTop: '2px solid #808080', borderLeft: '2px solid #808080', borderRight: '2px solid #fff', borderBottom: '2px solid #fff' }, 'realseriousbusiness.com'),
  ]);

  const svg = await satori(
    h('div', { width: OG_WIDTH, height: OG_HEIGHT, flexDirection: 'column', background: '#008080', fontFamily: 'Arimo' }, [
      // Fixed height so the window can never push the taskbar off the card
      h('div', { height: OG_HEIGHT - 58, padding: '28px 44px 26px', overflow: 'hidden' }, windowEl),
      taskbar,
    ]) as never,
    { width: OG_WIDTH, height: OG_HEIGHT, fonts },
  );
  return sharp(Buffer.from(svg)).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}
