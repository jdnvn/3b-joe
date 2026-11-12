import { useEffect, useState } from 'react';
import Markdown from 'react-markdown';

const config = (window as any).__APP_CONFIG__;
type Post = { id: string; title: string; slug: string; content: string; published: boolean; createdAt: number };
const readHash = () => {
  try { return decodeURIComponent(window.location.hash.slice(1)); }
  catch { return window.location.hash.slice(1); }
};
const postLink = (post: Post) => `#${encodeURIComponent(post.slug)}`;
const dateLabel = (post: Post) => new Date(post.createdAt).toLocaleDateString(undefined, { timeZone: 'UTC' });
const dateValue = (post: Post) => new Date(post.createdAt).toISOString().slice(0, 10);

export default function App() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [slug, setSlug] = useState(readHash);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${config.api}?action=list`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
          throw Error('Posts are unavailable. The API currently requires space access.');
        }
        const data = await response.json();
        if (!Array.isArray(data)) throw Error('Could not load posts.');
        return data;
      })
      .then(data => setPosts(data.filter((post: Post) => post.published)
        .sort((a: Post, b: Post) => b.createdAt - a.createdAt || a.slug.localeCompare(b.slug))))
      .catch(error => { if (!controller.signal.aborted) setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const change = () => setSlug(readHash());
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);

  useEffect(() => {
    if (loading) return;
    const frame = requestAnimationFrame(() => {
      if (slug) document.getElementById(slug)?.scrollIntoView({ block: 'start' });
      else window.scrollTo(0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [loading, slug]);

  const reading = Boolean(slug);
  const found = posts.some(post => post.slug === slug);

  return <main className="blog">
    <header className="blog-header">
      <h1 className="site-name"><a href={config.home}>Joe Donovan</a></h1>
      {reading && <a className="index-link" href="#">All posts</a>}
    </header>
    {loading ? <p role="status">Loading...</p>
      : error ? <p role="alert">{error}</p>
      : !posts.length ? <p>No posts yet.</p>
      : !reading ? <ul className="post-index" aria-label="Posts">
        {posts.map(post => <li key={post.id}>
          <a href={postLink(post)}>{post.title}</a>
          <time className="date" dateTime={dateValue(post)}>{dateLabel(post)}</time>
        </li>)}
      </ul>
      : !found ? <p>Post not found. <a href="#">All posts</a></p>
      : <>
        {posts.map(post => <article key={post.id} id={post.slug} className="feed-post">
          <h2 className="post-title"><a href={postLink(post)}>{post.title}</a></h2>
          <time className="date" dateTime={dateValue(post)}>{dateLabel(post)}</time>
          <div className="markdown"><Markdown components={{
            img: ({ node, ...props }) => <img {...props} loading="lazy" decoding="async" />
          }}>{post.content}</Markdown></div>
        </article>)}
        <footer className="feed-footer"><a href="#">All posts</a></footer>
      </>}
  </main>;
}
