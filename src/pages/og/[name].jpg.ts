// Share images, written at build time: /og/<post-slug>.jpg for each post,
// /og/program-<id>.jpg for each program, and /og/site.jpg for every other
// page (see src/og/render.ts).

import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import { getPublishedPosts } from '../../utils/posts';
import { renderShareCard, type ShareCard } from '../../og/render';

const SITE_CARD = 'site';

export const getStaticPaths = (async () => {
  const posts = await getPublishedPosts();
  const cards: { params: { name: string }; props: { card: ShareCard } }[] = posts.map(post => {
    const slug = post.data.slug || post.id;
    const standalone = post.data.layout === 'standalone';
    const date = post.data.date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    return {
      params: { name: slug },
      props: {
        card: {
          fileName: `${slug}.${standalone ? 'htm' : 'doc'}`,
          title: post.data.title,
          description: post.data.description,
          byline: `${date} — by ${post.data.author || 'Eduardo Yi'}`,
          image: post.data.featured_image,
          kind: standalone ? 'web' : 'doc',
        },
      },
    };
  });
  for (const prog of await getCollection('programs')) {
    cards.push({
      params: { name: `program-${prog.data.id}` },
      props: {
        card: {
          fileName: `${prog.data.id}.exe`,
          title: prog.data.title,
          description: prog.data.description,
          byline: `Version ${prog.data.version}`,
          image: prog.data.launcher_image ?? prog.data.splash_image,
          kind: 'app',
        },
      },
    });
  }
  cards.push({
    params: { name: SITE_CARD },
    props: {
      card: {
        fileName: 'welcome.htm',
        title: 'Real Serious Business',
        description: 'A personal blog by Eduardo Yi, running on a Windows 98 desktop. Essays, games, and a live chat with whoever else is here.',
        image: '/rsb-pixel-min.png',
        kind: 'web',
      },
    },
  });
  return cards;
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const jpeg = await renderShareCard((props as { card: ShareCard }).card);
  return new Response(new Uint8Array(jpeg), { headers: { 'Content-Type': 'image/jpeg' } });
};
