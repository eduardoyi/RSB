import type { PostEntry } from './posts';

// "Related documents" at the end of a post: the posts whose wording is most
// alike, by TF-IDF cosine similarity over title, description and body.
// Computed at build time; with a dozen posts this takes milliseconds.

const STOPWORDS = new Set((
  'about above after again against all also and any are aren because been before being below between both but ' +
  'can cannot could did does doing down during each few for from further had has have having her here hers him ' +
  'his how into its itself just more most much must not now off once only other our ours out over own same she ' +
  'should some such than that the their theirs them then there these they this those through too under until ' +
  'very was were what when where which while who whom why will with would you your yours one two get got like ' +
  'make made really thing things way going even still well back know think want need see said says use used'
).split(' '));

function terms(text: string): string[] {
  return (text.toLowerCase().replace(/https?:\/\/\S+/g, ' ').match(/[a-z][a-z']{2,}/g) ?? [])
    .filter(w => !STOPWORDS.has(w));
}

function postText(post: PostEntry): string {
  // Standalone explainers keep their text in src/explainers/, not the body
  const body = post.data.layout === 'standalone' ? '' : (post.body ?? '').split(/^#{2,4}\s+Sources\s*$/m)[0];
  // Title and description count extra: they say what the post is about
  return [post.data.title, post.data.title, post.data.description, post.data.description, body].join(' ');
}

export function relatedPosts(post: PostEntry, all: PostEntry[], count = 3): PostEntry[] {
  const docs = all.map(p => {
    const tf = new Map<string, number>();
    for (const t of terms(postText(p))) tf.set(t, (tf.get(t) ?? 0) + 1);
    return { post: p, tf };
  });
  const df = new Map<string, number>();
  for (const { tf } of docs) for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = (t: string) => Math.log(docs.length / (df.get(t) ?? 1));

  const vectors = docs.map(({ post: p, tf }) => {
    const v = new Map<string, number>();
    let norm = 0;
    for (const [t, n] of tf) {
      const w = (1 + Math.log(n)) * idf(t);
      v.set(t, w);
      norm += w * w;
    }
    return { post: p, v, norm: Math.sqrt(norm) || 1 };
  });

  const me = vectors.find(x => x.post.id === post.id)!;
  return vectors
    .filter(x => x.post.id !== post.id)
    .map(x => {
      let dot = 0;
      for (const [t, w] of me.v) dot += w * (x.v.get(t) ?? 0);
      return { post: x.post, score: dot / (me.norm * x.norm) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map(x => x.post);
}
